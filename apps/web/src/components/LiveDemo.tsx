import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Pause, Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** What a scene can do in the window. Everything goes through the same buttons and boxes you would use. */
interface Hand {
  press: (find: () => Element | undefined, at?: { x: number; y: number }) => Promise<void>;
  point: (find: () => Element | undefined) => Promise<void>;
  type: (find: () => Element | undefined, text: string) => Promise<void>;
  scroll: (box: () => Element | undefined, to: number) => Promise<void>;
  rest: (ms: number) => Promise<void>;
  /** The visible elements that match, by what they say. */
  see: (css: string, says?: RegExp) => Element | undefined;
}

const nav = (h: Hand, name: string) => h.press(() => h.see("nav button", new RegExp(`^${name}`)));
/** The parts of the demo. Each starts from its own page, so you can jump to any of them. */
export const SCENES: { name: string; says: string; from: string; play: (h: Hand) => Promise<void> }[] = [
  { name: "Find", says: "Type who you sell to and where.", from: "dashboard", play: async (h) => {
    await h.rest(900); await nav(h, "Find");
    const box = (i: number) => () => [...(h.see("main form")?.querySelectorAll("input") ?? [])][i];
    await h.type(box(0), "Community banks"); await h.type(box(1), "Kansas");
    await h.press(() => h.see("main form button", /^Find/)); await h.rest(1500);
    await h.press(() => h.see("main thead input[type=checkbox]") ?? h.see("main tbody input[type=checkbox]")); await h.rest(700);
    await h.press(() => h.see("button", /^Add to Prospects/)); await h.rest(900);
  } },
  { name: "Rank", says: "Best ones on top, with the reasons.", from: "find", play: async (h) => {
    await nav(h, "Prospects"); await h.rest(700);
    await h.press(() => h.see("tbody tr", /Prairie Junction/), { x: 0.3, y: 0.3 }); await h.rest(1100);
    const panel = () => h.see("[role=dialog]");
    await h.scroll(panel, 330); await h.rest(1500); await h.scroll(panel, 760); await h.rest(1300);
    await h.press(() => h.see("[role=dialog] [aria-label=Close]"));
  } },
  { name: "Write", says: "Your email, already written.", from: "prospects", play: async (h) => {
    await nav(h, "Drafts"); await h.rest(600);
    await h.press(() => h.see("main button", /^Prairie Junction/)); await h.rest(700);
    await h.point(() => h.see("main textarea")); await h.rest(2000);
    await h.press(() => h.see("main button", /^Mark sent/)); await h.rest(1200);
  } },
  { name: "Track", says: "Who answered, and who to call again.", from: "drafts", play: async (h) => {
    await h.press(() => h.see("main [role=tab]", /^Call script/)); await h.rest(500);
    await h.press(() => h.see("main button", /^Brazos Bend/)); await h.rest(700);
    await h.press(() => h.see("main button", /^Answered/)); await h.rest(1300);
    await nav(h, "Dashboard"); await h.rest(500);
    const calls = () => h.see("main h2, main h3", /^Calls and messages/), page = () => h.see("main");
    const top = () => { const c = calls(), m = page(); return c && m ? c.getBoundingClientRect().top - m.getBoundingClientRect().top + m.scrollTop - 120 : 0; };
    await h.scroll(page, top()); await h.point(calls); await h.rest(2200);
  } },
];

class Stopped extends Error {}

/** Potluck itself, running on the sample in a window, with a mouse that uses it. Nothing in it is saved or sent. */
export function LiveDemo() {
  const still = useReducedMotion(), box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), mouse = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(!still), [seen, setSeen] = useState(false), [scene, setScene] = useState(0), [run, setRun] = useState(0), [ready, setReady] = useState(false);
  const [size, setSize] = useState({ w: 1200, h: 750, k: 0.8 });
  const go = useRef(false); go.current = playing && seen;

  // On a phone the window is a phone too: a shrunken desktop can't be read.
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => { const room = el.clientWidth, phone = room < 560, w = phone ? 390 : 1200, h = phone ? 640 : 750; setSize({ w, h, k: room / w }); };
    fit(); const r = new ResizeObserver(fit); r.observe(el); return () => r.disconnect();
  }, []);
  // Out of sight, it waits.
  useEffect(() => {
    const el = box.current; if (!el) return;
    let near = false; const set = () => setSeen(near && !document.hidden);
    const o = new IntersectionObserver(([e]) => { near = !!e?.isIntersecting; set(); }, { threshold: 0.3 });
    o.observe(el); document.addEventListener("visibilitychange", set);
    return () => { o.disconnect(); document.removeEventListener("visibilitychange", set); };
  }, []);

  const play = useCallback(async (from: number, gone: () => boolean) => {
    const w = frame.current?.contentWindow, dot = mouse.current; if (!w || !dot) return;
    const d = w.document;
    const rest = async (ms: number) => { let left = ms; while (left > 0) { await new Promise((r) => setTimeout(r, 40)); if (gone()) throw new Stopped(); if (go.current) left -= 40; } };
    const see: Hand["see"] = (css, says) => [...d.querySelectorAll(css)].find((e) => e.getClientRects().length > 0 && (!says || says.test((e.textContent ?? "").trim()) || says.test(e.getAttribute("aria-label") ?? "")));
    // Screens load and slide in, so look for a moment before giving up on a step.
    const wait = async (find: () => Element | undefined) => { for (let i = 0; i < 60; i++) { const e = find(); if (e) { await rest(120); return find() ?? e; } await rest(50); } return undefined; };
    const slide = async (el: Element, to: number) => { const a = el.scrollTop, end = Math.max(0, Math.min(to, el.scrollHeight - el.clientHeight)); for (let i = 1; i <= 24; i++) { const t = i / 24; el.scrollTop = a + (end - a) * (t * t * (3 - 2 * t)); await rest(20); } };
    const at = { x: 0, y: 0 };
    const move = async (x: number, y: number) => {
      const ms = still ? 0 : Math.min(950, 320 + Math.hypot(x - at.x, y - at.y) * 0.8);
      dot.style.transitionDuration = `${ms}ms`; dot.style.transform = `translate(${x}px, ${y}px)`; at.x = x; at.y = y; await rest(ms + 90);
    };
    const reach = async (find: () => Element | undefined, p = { x: 0.5, y: 0.55 }) => {
      let e = await wait(find); if (!e) return undefined;
      const main = e.closest("main"), r0 = e.getBoundingClientRect(), low = main ? main.getBoundingClientRect().bottom : w.innerHeight;
      if (main && (r0.bottom > low - 20 || r0.top < 60)) { await slide(main, main.scrollTop + r0.top - w.innerHeight * 0.4); e = find() ?? e; }
      const r = e.getBoundingClientRect(); await move(r.left + r.width * p.x, r.top + r.height * p.y);
      return find() ?? e;
    };
    const press: Hand["press"] = async (find, p) => {
      const e = await reach(find, p); if (!e) return;
      dot.dataset.down = "1"; await rest(130); (e as HTMLElement).click(); await rest(120); delete dot.dataset.down; await rest(260);
    };
    const type: Hand["type"] = async (find, text) => {
      const e = await reach(find) as HTMLInputElement | undefined; if (!e) return;
      const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e) as object, "value")?.set;
      for (let i = 0; i <= text.length; i++) { set?.call(find() ?? e, text.slice(0, i)); (find() ?? e).dispatchEvent(new Event("input", { bubbles: true })); await rest(48); }
      await rest(200);
    };
    const hand: Hand = { press, type, rest, see, point: async (f) => { await reach(f); }, scroll: async (b, to) => { const e = await wait(b); if (e) await slide(e, to); } };
    try {
      await move(w.innerWidth * 0.6, w.innerHeight * 0.55);
      for (let i = from; i < SCENES.length; i++) { setScene(i); await SCENES[i]!.play(hand); }
      // Around again, on a fresh sample.
      setReady(false); setScene(0); w.location.reload();
    } catch (e) { if (!(e instanceof Stopped)) setPlaying(false); }
  }, [still]);

  // The sample opens on its Dashboard by itself. It never takes the keyboard from the page around it, and needs no second "all made up" bar.
  const loaded = () => {
    const f = frame.current?.contentWindow as (Window & typeof globalThis) | null | undefined; if (!f) return;
    f.HTMLElement.prototype.focus = () => undefined;
    f.document.head.append(Object.assign(f.document.createElement("style"), { textContent: "[role=note]{display:none!important}" }));
    let n = 0; const t = setInterval(() => { const d = frame.current?.contentDocument; if (d?.querySelector("main") || n++ > 100) { clearInterval(t); setReady(!!d?.querySelector("main")); } }, 100);
  };
  const start = useRef(0);
  useEffect(() => {
    if (!ready) return;
    let gone = false; const from = start.current; start.current = 0;
    void play(from, () => gone);
    return () => { gone = true; };
  }, [ready, run, play]);
  const jump = (i: number) => { const w = frame.current?.contentWindow; if (!w || !ready) return; w.location.hash = `/${SCENES[i]!.from}`; start.current = i; setScene(i); setPlaying(true); setRun((n) => n + 1); };

  const url = `${location.pathname}?demo#demo`;
  return (
    <section aria-label="Live demo" className="band mb-8 overflow-hidden rounded-2xl p-3 sm:p-6">
      <p className="sr-only">Potluck running on made-up companies: a search, the ranked list, a finished email and a logged call.</p>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:gap-x-1 sm:mb-5">
        <div role="group" aria-label="Parts of the demo" className="flex gap-1 max-sm:gap-0">{SCENES.map((s, i) => <button key={s.name} type="button" aria-pressed={scene === i} onClick={() => jump(i)} className={cn("rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors max-sm:px-2", scene === i ? "bg-ink-3 text-rind" : "text-mute hover:text-fg")}>{s.name}</button>)}</div>
        <p className="text-sm text-mute max-sm:order-last max-sm:w-full" aria-hidden>{SCENES[scene]!.says}</p>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)} className="grid size-9 place-items-center rounded-lg text-mute hover:bg-ink-3 hover:text-fg">{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}</button>
          <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-(--btn) px-3 text-sm font-semibold text-(--on-btn)">Try it <ExternalLink size={14} className="max-sm:hidden" aria-hidden /></a>
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-line shadow-2xl">
        <div className="flex items-center gap-1.5 border-b border-line bg-ink-2 px-4 py-2.5" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="size-2.5 rounded-full bg-line" />)}<span className="mx-auto rounded-md bg-ink-3 px-3 py-0.5 text-xs text-mute">{location.host}</span><span className="w-9" /></div>
        <div ref={box} className="relative overflow-hidden bg-ink" style={{ height: size.h * size.k }}>
          <div className="absolute top-0 left-0 origin-top-left" style={{ width: size.w, height: size.h, transform: `scale(${size.k})` }}>
            <iframe ref={frame} src={url} onLoad={loaded} title="Potluck with sample data" inert tabIndex={-1} className={cn("pointer-events-none size-full border-0 transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")} />
            <div ref={mouse} aria-hidden className="demo-mouse pointer-events-none absolute top-0 left-0" style={{ transform: `translate(${size.w * 0.6}px, ${size.h * 0.55}px)` }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="#111827" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round"><path d="M4 2.5 20 11l-7 2-3.4 6.6z" /></svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
