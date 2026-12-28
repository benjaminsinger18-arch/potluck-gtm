import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Copy, Download, ExternalLink, PieChart, RefreshCw } from "lucide-react";
import { matchCategory, countOnly, getCategory, roundCount, sizeMarket, totalUnit, unitOf, type MarketSize, type MarketQuery } from "@potluck/core";
import { createProvider, presetFor } from "@potluck/ai";
import { MARKET_HOSTS, answerMarket, type SourceContext } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { allowHost, withFeature } from "@/lib/egress";
import { aiReady, keyOk } from "@/lib/marketAi";
import { marketAi } from "@/lib/ai";
import { session, type MarketSession } from "@/lib/session";
import { go } from "@/lib/router";
import { cn, download, today } from "@/lib/utils";
import { Card, Chip, Empty, Input, KeyInput, SectionTitle } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";
import { TurnOn } from "@/components/TurnOn";

const EXAMPLES = ["Pet owners in New England", "Homeowners over $100k in Ohio", "Dentists in Texas", "Runners near Boston, MA"];
const range = (a: number, b: number) => (roundCount(a) === roundCount(b) ? roundCount(a) : `${roundCount(a)} – ${roundCount(b)}`);
/** A found share keeps three figures, so 0.057% doesn't round to 0.1%. */
const pctText = (n: number) => String(Number(n.toPrecision(3)));
const sumOf = (rows: { value: number }[]) => rows.reduce((n, r) => n + r.value, 0);
const num = (s: string) => { const n = Number(s); return s.trim() !== "" && Number.isFinite(n) && n > 0 && n <= 100 ? n / 100 : null; };

/** Plain-text summary for Copy and Download. */
export function marketMarkdown(m: MarketSession, size: MarketSize | null): string {
  const { q, base } = m, src = q.segment?.share?.sources ?? [], channels = m.tips;
  return [
    `# ${q.text}`, "",
    size ? `**${range(size.low, size.high)} ${unitOf(q)}** in ${base.area ?? q.label}` : `Base: ${roundCount(base.rows.reduce((n, r) => n + r.value, 0))} ${unitOf(q)} in ${base.area ?? q.label}. Share not set.`, "",
    `- Base: ${base.rows.reduce((n, r) => n + r.value, 0).toLocaleString("en-US")} (${base.source}${base.year ? `, ${base.year}` : ""}): ${base.url}`,
    ...(size && (m.origin !== "source" || src.length) ? [`- ${countOnly(q) ? "Number" : `Share: ${m.low}% to ${m.high}%`} (${m.origin === "source" ? "published US national figures" : m.origin === "ai" ? (m.found?.checked ? `published figure${m.found.broad ? " for a wider group, so at most" : ""}` : "AI guess") : "your number"})`] : []),
    ...(m.origin === "source" ? src.map((s) => `  - ${s.label}, ${s.year}: ${s.url}`) : []),
    ...(m.origin === "ai" && m.found?.source ? [`  - ${m.found.source.label}: ${m.found.source.url}`] : []),
    ...(base.assumed ? ["- Estimate: filters were combined as if unrelated"] : []),
    ...base.ignored.map((k) => `- Not counted: ${k}`), "",
    ...(channels.length ? ["## Reach them", ...channels.map((c, i) => `${i + 1}. **${c.name}**: ${[c.why, c.first].filter(Boolean).map((x) => x.replace(/\.$/, "")).join(". ")}.${c.url ? ` ${c.url}` : ""}`), ""] : []),
  ].join("\n");
}

/** The words Potluck didn't know, the way you wrote them ("zorbers", not the trimmed "zorber" it matches with). */
const asTyped = (q: MarketQuery) => (q.loose ?? "").split(" ").map((w) => q.text.split(/[\s,]+/).find((t) => t.toLowerCase().startsWith(w)) ?? w).join(" ");

export function Market() {
  const { ws, update, note } = useWs();
  // This visit's answer, else the one saved before a reload.
  const kept = session.market ?? (Array.isArray(ws.market?.base?.rows) && Array.isArray(ws.market.tips) && ws.market.q ? ws.market : null);
  const [text, setText] = useState(kept?.text ?? "");
  const [m, setM] = useState(kept);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askOn, setAskOn] = useState(false);
  const [going, setGoing] = useState("");
  const [more, setMore] = useState(false);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => {
    session.market = m;
    if (m && !m.checking) update((w) => (w.market === m ? w : { ...w, market: m }));
  }, [m, update]);

  const ready = aiReady(ws);
  const size = useCallback(async (t: string) => {
    setError("");
    if (!t.trim()) { setError("Describe your customers"); return; }
    if (!ws.finders.includes("market")) { setAskOn(true); return; }
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    setBusy(true); setMore(false);
    const ctx: SourceContext = { fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal };
    let shown = false; // once this run has shown a count, a share marked "you" was typed while it waited
    try {
      await answerMarket(t, ready ? marketAi(ws, ctl.signal) : null, ctx, (a) => {
        if (ctl.signal.aborted) return;
        setBusy(false);
        if (a.issue) setError(a.issue.startsWith("Free AI") ? a.issue : `AI: ${a.issue}`);
        const origin = a.from === "web" ? "ai" as const : a.from === "guess" ? "ai" as const : a.from;
        const typed = shown; shown = true;
        setM((x) => {
          const mine = typed && x?.origin === "you"; // it wins
          return { text: t, q: a.q, base: a.base, tips: a.tips, checking: a.checking, ...(a.found && !mine ? { found: a.found } : {}),
            ...(mine ? { low: x.low, high: x.high, origin: x.origin } : { low: a.share ? pctText(a.share.low * 100) : "", high: a.share ? pctText(a.share.high * 100) : "", origin }) };
        });
      });
      void sourceCache.flush().catch(() => undefined);
    } catch (e) {
      if (ctl.signal.aborted) return;
      const msg = (e as Error).message;
      setM((x) => (x?.text === t ? { ...x, checking: false } : null)); // the same question keeps its last answer
      setError(/^(Place not found|No data|Who are|Rate limited|Free AI|Invalid key|Blocked)/.test(msg) ? msg : "No answer. Try again");
    } finally { if (run.current === ctl) { run.current = null; setBusy(false); } }
  }, [ws, ready]);

  // The new hosts are allowed once the workspace has updated, so ask on the next tick.
  useEffect(() => {
    if (!going || !ws.finders.includes("market")) return;
    const t = setTimeout(() => { setGoing(""); void size(going); }, 0);
    return () => clearTimeout(t);
  }, [going, ws.finders, size]);

  // Connecting an AI answers the market on screen again. So does coming back before the web check finished.
  const was = useRef(ready && !kept?.checking);
  useEffect(() => {
    if (ready && !was.current && m) void size(m.text);
    was.current = ready;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const lo = m ? num(m.low) : null, hi = m ? num(m.high) : null;
  const result = useMemo(() => (m && lo !== null && hi !== null ? sizeMarket(m.base.rows, { low: lo, high: hi }) : null), [m, lo, hi]);
  const total = m ? sumOf(m.base.rows) : 0;
  const direct = !!m && m.origin === "source" && !m.q.segment?.share;
  const only = !!m && countOnly(m.q);
  const channels = m?.tips ?? [];
  const places = result?.byState ?? [];
  const top = places[0]?.high || 1;
  const serves = m && !m.q.abroad ? (m.q.category ? [m.q.category] : (m.q.segment?.serves ?? []).flatMap((id) => getCategory(id) ?? [])) : [];
  const edit = (k: "low" | "high", v: string) => setM((x) => x && { ...x, [k]: v, origin: "you" });

  // Your own kinds of customer first, when we can count them.
  const kinds = [...new Set(ws.who.filter((x) => x.on).flatMap((x) => matchCategory(x.label).hit?.label ?? []))];
  // Your own kinds of customer in a few places. The general ones are only for when Potluck doesn't know yours.
  const examples = kinds.length ? ["Texas", "Ohio", "New England", "California"].map((at, i) => `${kinds[i % kinds.length]} in ${at}`) : EXAMPLES;
  const target = (label: string) => { session.prefill = { what: label, where: m?.q.place ?? "", ...(m && !m.q.place && m.q.states.length === 1 ? { state: m.q.label } : {}) }; go("find"); };
  const submit = (e: FormEvent) => { e.preventDefault(); void size(text); };

  return (
    <div>
      <SectionTitle title="Market" doc="market" />
      <Card className="mb-6">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
          <Input aria-label="Customers and place" placeholder={examples[0]} value={text} onChange={(e) => setText(e.target.value)} className="text-base" />
          <ShimmerButton type="submit" disabled={busy}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <PieChart size={16} />} Count them</ShimmerButton>
        </form>
        {error && <p role="alert" className="mt-3 text-sm font-medium text-flesh">{error}</p>}
      </Card>
      <TurnOn open={askOn} onClose={() => setAskOn(false)} hosts={[...new Set(MARKET_HOSTS)]}
        onOk={() => { update((w) => ({ ...w, finders: [...new Set([...w.finders, "market"])] })); note("Market sources turned on", "decision"); setAskOn(false); setGoing(text); }} />

      {!m && !busy && <Empty icon={<PieChart size={22} />} title="How big is it?" action={
        <div className="flex flex-wrap justify-center gap-1.5">{examples.map((x) => <button key={x} type="button" onClick={() => { setText(x); void size(x); }} className="rounded-full border border-line bg-ink-2 px-3 py-1 text-xs font-semibold text-mute hover:text-fg">{x}</button>)}</div>} />}

      {busy && !m && <div role="status" aria-label="Searching" className="grid animate-pulse gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"><div className="panel h-64 rounded-2xl" /><div className="panel h-64 rounded-2xl" /></div>}

      {m && (
        <div className={cn("grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]", busy && "pointer-events-none opacity-50")} aria-busy={busy}>
          <div className="min-w-0 space-y-6">
            <Card>
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip>{m.base.area ?? m.q.label}</Chip>
                {result && !direct && <Chip className="bg-lime text-seed">{m.origin === "ai" && !m.found?.checked ? "AI guess" : m.origin === "you" ? "Your estimate" : "Estimate"}</Chip>}
                {m.origin === "ai" && m.found?.broad && <Chip className="bg-peach/12 text-peach">At most</Chip>}
                {m.q.loose && m.origin !== "you" && <Chip className="bg-peach/12 text-peach">“{asTyped(m.q)}” not counted</Chip>}
                {!only && m.base.ignored.filter((k) => k === "income above $200k" || !m.q.country || m.q[k]).map((k) => <Chip key={k} className="bg-peach/12 text-peach">{k[0]!.toUpperCase() + k.slice(1)} not counted</Chip>)}
              </div>
              <div data-testid="market-size" aria-live="polite" className="mt-3 font-display text-4xl font-bold tracking-tight tabular-nums text-balance sm:text-5xl">
                {result ? range(result.low, result.high) : roundCount(total)}
              </div>
              {m.q.loose && m.origin !== "you" && (!m.q.segment && !m.q.category && !result
                ? <p className="mt-2 text-sm text-peach">Potluck didn't know “{asTyped(m.q)}”, so this is everyone. Type what share of them you mean below{ready ? "" : ", or connect a free AI to estimate it"}.</p>
                : m.q.label === "US" && !m.q.place && !m.q.country && <p className="mt-2 text-sm text-peach">Potluck didn't know “{asTyped(m.q)}”, so this is the whole US. For a place, write it like “in Austin, TX”.</p>)}
              <div className="mt-1 text-sm text-mute">{result ? unitOf(m.q) : `${totalUnit(m.q)} in total`}</div>
              {m.origin === "ai" && m.found?.why && <p className="mt-3 text-sm">{m.found.why}</p>}

              <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="font-semibold">{direct ? "Counted" : m.q.country ? "All people" : m.q.category ? "All" : unitOf(m.q) === "businesses" ? "Businesses" : unitOf(m.q) === "people" ? "People" : "Households"}</dt>
                  <dd className="text-right"><span className="font-mono font-bold tabular-nums">{total.toLocaleString("en-US")}</span> <Src href={m.base.url}>{m.base.source}{m.base.year ? ` ${m.base.year}` : ""}</Src></dd>
                </div>
                {!direct && !only && (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    <dt className="font-semibold">Share</dt>
                    <dd className="flex flex-wrap items-center justify-end gap-2">
                      <Pct label="Lowest share" value={m.low} bad={m.low !== "" && lo === null} onChange={(v) => edit("low", v)} /><span className="text-mute">to</span><Pct label="Highest share" value={m.high} bad={m.high !== "" && hi === null} onChange={(v) => edit("high", v)} />
                    </dd>
                    {m.origin === "ai" && m.found?.source && <dd className="flex w-full justify-end"><Src href={m.found.source.url}>{m.found.source.label}</Src></dd>}
                    {m.origin === "source" && <dd className="flex w-full flex-wrap justify-end gap-x-3">{m.q.segment?.share?.sources.map((s) => <Src key={s.label} href={s.url}>{s.label} {s.year}</Src>)}</dd>}
                  </div>
                )}
                {m.base.assumed && <div className="flex items-center justify-between py-3"><dt className="font-semibold">Combined filters</dt><dd className="text-mute">Assumed unrelated</dd></div>}
              </dl>
            </Card>

            {places.length > 1 && (
              <Card>
                <h2 className="mb-3 font-display text-lg font-bold">{m.q.counties ? "By county" : "By state"}</h2>
                <ul className="space-y-2.5">
                  {places.slice(0, more ? undefined : 8).map((p) => (
                    <li key={p.state} className="text-sm">
                      <div className="flex justify-between gap-3"><span className="truncate">{p.name}</span><span className="shrink-0 font-mono font-semibold tabular-nums">{range(p.low, p.high)}</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-3"><div className="h-full rounded-full bg-rind transition-[width]" style={{ width: `${(p.high / top) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
                {places.length > 8 && <button type="button" onClick={() => setMore((x) => !x)} className="mt-3 text-xs font-semibold text-rind hover:underline">{more ? "Top 8" : `All ${places.length}`}</button>}
              </Card>
            )}
          </div>

          <div className="min-w-0 space-y-6">
            {!ready && <Connect />}
            {channels.length > 0 && (
              <Card>
                <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Reach them</h2>
                  {m.checking && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-mute"><RefreshCw size={12} className="animate-spin" /> Checking the web</span>}</div>
                <ol className="divide-y divide-line">
                  {channels.map((c, i) => (
                    <li key={c.name} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-rind/12 font-display text-sm font-bold text-rind">{i + 1}</span>
                      <div className="min-w-0">
                        <div className="font-semibold break-words">{c.url ? <a href={c.url} target="_blank" rel="noreferrer noopener" className="hover:text-rind hover:underline">{c.name} <ExternalLink size={12} className="inline text-mute" /></a> : c.name}</div>
                        <div className="text-xs text-mute">{c.why}</div><div className="mt-1 text-sm">{c.first}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
            {serves.length > 0 && !m.q.country && (
              <Card>
                <h2 className="mb-3 font-display text-lg font-bold">Find targets</h2>
                <div className="flex flex-wrap gap-2">{serves.map((c) => <ShimmerButton key={c.id} size="sm" variant="ghost" onClick={() => target(c.label)}>{c.label} <ArrowRight size={13} /></ShimmerButton>)}</div>
              </Card>
            )}
            <div className="flex gap-2">
              <ShimmerButton size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(marketMarkdown(m, result)).then(() => toast("Copied"), () => toast("Copy failed", "err")); }}><Copy size={14} /> Copy</ShimmerButton>
              <ShimmerButton size="sm" variant="ghost" onClick={() => download("market.md", marketMarkdown(m, result), "text/markdown")}><Download size={14} /> Download</ShimmerButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Paste a free key once, and Market looks things up from then on. */
function Connect() {
  const { update, note } = useWs();
  const p = presetFor("groq");
  const [key, setKey] = useState("");
  const [state, setState] = useState<"" | "busy" | string>("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ai = { kind: "groq" as const, apiKey: key.trim(), model: p.defaultModel };
    if (!keyOk(ai)) { setState(`Starts with ${p.keyStart}`); return; }
    setState("busy");
    allowHost(p.hosts[0]!);
    try {
      await withFeature("ai:groq", () => createProvider(ai)!.models());
      update((w) => ({ ...w, ai: { ...ai, verified: today() } }));
      note("AI provider set to Groq", "decision");
    } catch (err) { setState((err as Error).message); }
  };
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Connect free AI</h2>
        <a href={p.keyUrl} target="_blank" rel="noreferrer noopener" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-rind hover:underline">Get a free Groq key <ExternalLink size={12} /></a></div>
      <form onSubmit={(e) => void save(e)} className="flex gap-2">
        <KeyInput aria-label="Groq key" placeholder="gsk_…" value={key} onChange={(e) => { setKey(e.target.value); setState(""); }} />
        <ShimmerButton type="submit" disabled={state === "busy"}>{state === "busy" && <RefreshCw size={14} className="animate-spin" />} Connect</ShimmerButton>
      </form>
      {state && state !== "busy" && <p role="alert" className="mt-2 text-sm text-flesh">{state}</p>}
    </Card>
  );
}

const Src = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer noopener" className="text-xs whitespace-nowrap text-mute underline decoration-line underline-offset-2 hover:text-rind">{children}</a>;

function Pct({ label, value, onChange, bad }: { label: string; value: string; onChange: (v: string) => void; bad: boolean }) {
  return <span className="relative inline-block"><Input aria-label={label} aria-invalid={bad} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))} className={cn("w-20 py-1.5 pr-6 text-right tabular-nums", bad && "border-flesh")} /><span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-mute">%</span></span>;
}
