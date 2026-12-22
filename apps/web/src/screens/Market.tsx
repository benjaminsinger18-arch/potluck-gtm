import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Copy, Download, PieChart, RefreshCw, Sparkles } from "lucide-react";
import { channelsFor, getCategory, parseMarket, roundCount, shareFor, sizeMarket, type Channel, type MarketQuery, type MarketSize } from "@potluck/core";
import { MARKET_HOSTS, busiestMonth, fetchBase, type SourceContext } from "@potluck/sources";
import { useWs } from "@/lib/store";
import { sourceCache } from "@/lib/vault";
import { withFeature } from "@/lib/egress";
import { aiChannels, aiReady, aiShare } from "@/lib/marketAi";
import { session, type MarketSession } from "@/lib/session";
import { go } from "@/lib/router";
import { cn, download } from "@/lib/utils";
import { Card, Chip, Empty, Input, SectionTitle } from "@/components/ui";
import { ShimmerButton } from "@/components/watermelon/shimmer-button";
import { toast } from "@/components/watermelon/toast";
import { TurnOn } from "./Find";

const EXAMPLES = ["Pet owners in New England", "Homeowners over $100k in Ohio", "Dentists in Texas", "Runners near Boston, MA"];
const pct = (n: number) => String(Math.round(n * 1000) / 10);
const range = (a: number, b: number) => (roundCount(a) === roundCount(b) ? roundCount(a) : `${roundCount(a)} – ${roundCount(b)}`);
/** What the base counts, in one word. */
const unitOf = (q: MarketQuery) => (q.country ? "people" : q.category ? q.category.label.toLowerCase() : q.segment?.unit ?? "households");
const num = (s: string) => { const n = Number(s); return s.trim() !== "" && Number.isFinite(n) && n > 0 && n <= 100 ? n / 100 : null; };

/** Plain-text summary for Copy and Download. */
export function marketMarkdown(m: MarketSession, size: MarketSize | null, channels: Channel[]): string {
  const { q, base } = m, src = q.segment?.share?.sources ?? [];
  return [
    `# ${q.text}`, "",
    size ? `**${range(size.low, size.high)} ${unitOf(q)}** in ${base.area ?? q.label}` : `Base: ${roundCount(base.rows.reduce((n, r) => n + r.value, 0))} ${unitOf(q)} in ${base.area ?? q.label}. Share not set.`, "",
    `- Base: ${base.rows.reduce((n, r) => n + r.value, 0).toLocaleString("en-US")} (${base.source}, ${base.year}): ${base.url}`,
    ...(size && (m.origin !== "source" || src.length) ? [`- Share: ${m.low}% to ${m.high}% (${m.origin === "source" ? "published US national figures" : m.origin === "ai" ? "AI guess" : "your number"})`] : []),
    ...(m.origin === "source" ? src.map((s) => `  - ${s.label}, ${s.year}: ${s.url}`) : []),
    ...(base.assumed ? ["- Estimate: filters were combined as if unrelated"] : []),
    ...base.ignored.map((k) => `- Not counted: ${k}`), "",
    "## Reach them", ...channels.map((c, i) => `${i + 1}. **${c.name}**: ${c.why}. ${c.first}.`), "",
  ].join("\n");
}

export function Market() {
  const { ws, update, note } = useWs();
  const kept = session.market;
  const [text, setText] = useState(kept?.text ?? "");
  const [m, setM] = useState(kept);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askOn, setAskOn] = useState(false);
  const [going, setGoing] = useState("");
  const [more, setMore] = useState(false);
  const [tailored, setTailored] = useState<Channel[] | null>(null);
  const [thinking, setThinking] = useState<"" | "share" | "channels">("");
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => { session.market = m; }, [m]);

  const size = useCallback(async (t: string) => {
    setError("");
    if (!t.trim()) { setError("Describe your customers"); return; }
    if (!ws.finders.includes("market")) { setAskOn(true); return; }
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    setBusy(true); setTailored(null); setMore(false);
    const ctx: SourceContext = { fetch: window.fetch.bind(window), cache: sourceCache, signal: ctl.signal };
    try {
      const q = parseMarket(t);
      const [base, month] = await withFeature("market", () => Promise.all([
        fetchBase(q, ctx),
        q.segment?.article ? busiestMonth(q.segment.article, ctx).catch(() => null) : null,
      ]));
      if (ctl.signal.aborted) return;
      void sourceCache.flush().catch(() => undefined);
      const s = shareFor(q);
      setM({ text: t, q, base, low: s ? pct(s.low) : "", high: s ? pct(s.high) : "", origin: s ? "source" : "none", month });
    } catch (e) {
      if (ctl.signal.aborted) return;
      const msg = (e as Error).message;
      setM(null); setError(/^(Place not found|No data)/.test(msg) ? msg : "No answer. Try again");
    } finally { if (run.current === ctl) { run.current = null; setBusy(false); } }
  }, [ws.finders]);

  // The new hosts are allowed once the workspace has updated, so ask on the next tick.
  useEffect(() => {
    if (!going || !ws.finders.includes("market")) return;
    const t = setTimeout(() => { setGoing(""); void size(going); }, 0);
    return () => clearTimeout(t);
  }, [going, ws.finders, size]);

  const lo = m ? num(m.low) : null, hi = m ? num(m.high) : null;
  const result = useMemo(() => (m && lo !== null && hi !== null ? sizeMarket(m.base.rows, { low: lo, high: hi }) : null), [m, lo, hi]);
  const channels = useMemo(() => tailored ?? (m ? channelsFor(m.q) : []), [m, tailored]);
  const total = m?.base.rows.reduce((n, r) => n + r.value, 0) ?? 0;
  const direct = !!m && m.origin === "source" && !m.q.segment?.share;
  const places = result?.byState ?? [];
  const top = places[0]?.high || 1;
  const serves = m ? (m.q.category ? [m.q.category] : (m.q.segment?.serves ?? []).flatMap((id) => getCategory(id) ?? [])) : [];
  const edit = (k: "low" | "high", v: string) => setM((x) => x && { ...x, [k]: v, origin: "you" });

  const guess = async () => {
    if (!m) return;
    setThinking("share");
    try {
      const g = await aiShare(ws, m.text, unitOf(m.q));
      if (g) setM((x) => (x?.text === m.text ? { ...x, low: String(g.low), high: String(g.high), origin: "ai" } : x));
      else toast("No guess", "info");
    } catch (e) { toast((e as Error).message, "err"); } finally { setThinking(""); }
  };
  const tailor = async () => {
    if (!m) return;
    setThinking("channels");
    try { const c = await aiChannels(ws, m.q, channelsFor(m.q)); if (session.market?.text === m.text) setTailored(c); }
    catch (e) { toast((e as Error).message, "err"); } finally { setThinking(""); }
  };
  const target = (label: string) => { session.prefill = { what: label, where: m?.q.place ?? "" }; go("find"); };
  const submit = (e: FormEvent) => { e.preventDefault(); void size(text); };

  return (
    <div>
      <SectionTitle title="Market" doc="market" />
      <Card className="mb-6">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
          <Input aria-label="Customers and place" placeholder="Pet owners in New England" value={text} onChange={(e) => setText(e.target.value)} className="text-base" />
          <ShimmerButton type="submit" disabled={busy}>{busy ? <RefreshCw size={16} className="animate-spin" /> : <PieChart size={16} />} Size it</ShimmerButton>
        </form>
        {error && <p role="alert" className="mt-3 text-sm font-medium text-flesh">{error}</p>}
      </Card>
      <TurnOn open={askOn} onClose={() => setAskOn(false)} hosts={[...new Set(MARKET_HOSTS)]}
        onOk={() => { update((w) => ({ ...w, finders: [...new Set([...w.finders, "market"])] })); note("Market sources turned on", "decision"); setAskOn(false); setGoing(text); }} />

      {!m && !busy && <Empty icon={<PieChart size={22} />} title="How big is it?" action={
        <div className="flex flex-wrap justify-center gap-1.5">{EXAMPLES.map((x) => <button key={x} type="button" onClick={() => { setText(x); void size(x); }} className="rounded-full border border-line bg-ink-2 px-3 py-1 text-xs font-semibold text-mute hover:text-fg">{x}</button>)}</div>} />}

      {m && (
        <div className={cn("grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]", busy && "pointer-events-none opacity-50")} aria-busy={busy}>
          <div className="min-w-0 space-y-6">
            <Card>
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip>{m.base.area ?? m.q.label}</Chip>
                {result && !direct && <Chip className="bg-lime text-seed">{m.origin === "ai" ? "AI guess" : m.origin === "you" ? "Your estimate" : "Estimate"}</Chip>}
                {m.base.ignored.map((k) => <Chip key={k} className="bg-peach/12 text-peach">{k[0]!.toUpperCase() + k.slice(1)} not counted</Chip>)}
              </div>
              <div data-testid="market-size" aria-live="polite" className="mt-3 font-display text-4xl font-bold tracking-tight tabular-nums text-balance sm:text-5xl">{result ? range(result.low, result.high) : "?"}</div>
              <div className="mt-1 text-sm text-mute">{unitOf(m.q)}</div>

              <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="font-semibold">{direct ? "Counted" : m.q.country ? "All people" : m.q.segment?.unit === "people" ? "People" : "Households"}</dt>
                  <dd className="text-right"><span className="font-mono font-bold tabular-nums">{total.toLocaleString("en-US")}</span> <Src href={m.base.url}>{m.base.source} {m.base.year}</Src></dd>
                </div>
                {!direct && (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    <dt className="font-semibold">Share</dt>
                    <dd className="flex flex-wrap items-center justify-end gap-2">
                      {m.origin === "none" && aiReady(ws) && <ShimmerButton size="sm" variant="ghost" onClick={() => void guess()} disabled={!!thinking}><Sparkles size={13} /> {thinking === "share" ? "Thinking" : "Guess"}</ShimmerButton>}
                      <Pct label="Lowest share" value={m.low} bad={m.low !== "" && lo === null} onChange={(v) => edit("low", v)} /><span className="text-mute">to</span><Pct label="Highest share" value={m.high} bad={m.high !== "" && hi === null} onChange={(v) => edit("high", v)} />
                    </dd>
                    {m.origin === "source" && <dd className="flex w-full flex-wrap justify-end gap-x-3">{m.q.segment?.share?.sources.map((s) => <Src key={s.label} href={s.url}>{s.label} {s.year}</Src>)}</dd>}
                  </div>
                )}
                {m.base.assumed && <div className="flex items-center justify-between py-3"><dt className="font-semibold">Combined filters</dt><dd className="text-mute">Assumed unrelated</dd></div>}
                {m.month && <div className="flex items-center justify-between py-3"><dt className="font-semibold">Busiest month</dt><dd>{m.month} <Src href={`https://pageviews.wmcloud.org/?project=en.wikipedia.org&pages=${m.q.segment!.article}`}>Wikipedia, worldwide</Src></dd></div>}
              </dl>
            </Card>

            {places.length > 1 && (
              <Card>
                <h2 className="mb-3 font-display text-lg font-bold">By state</h2>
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
            <Card>
              <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Reach them</h2>
                {aiReady(ws) && <ShimmerButton size="sm" variant="ghost" onClick={() => void tailor()} disabled={!!thinking}><Sparkles size={13} /> {thinking === "channels" ? "Thinking" : "Tailor"}</ShimmerButton>}</div>
              <ol className="divide-y divide-line">
                {channels.map((c, i) => (
                  <li key={c.name} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-rind/12 font-display text-sm font-bold text-rind">{i + 1}</span>
                    <div className="min-w-0"><div className="font-semibold">{c.name}</div><div className="text-xs text-mute">{c.why}</div><div className="mt-1 text-sm">{c.first}</div></div>
                  </li>
                ))}
              </ol>
            </Card>
            {serves.length > 0 && !m.q.country && (
              <Card>
                <h2 className="mb-3 font-display text-lg font-bold">Find targets</h2>
                <div className="flex flex-wrap gap-2">{serves.map((c) => <ShimmerButton key={c.id} size="sm" variant="ghost" onClick={() => target(c.label)}>{c.label} <ArrowRight size={13} /></ShimmerButton>)}</div>
              </Card>
            )}
            <div className="flex gap-2">
              <ShimmerButton size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(marketMarkdown(m, result, channels)).then(() => toast("Copied"), () => toast("Copy failed", "err")); }}><Copy size={14} /> Copy</ShimmerButton>
              <ShimmerButton size="sm" variant="ghost" onClick={() => download("market.md", marketMarkdown(m, result, channels), "text/markdown")}><Download size={14} /> Download</ShimmerButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const Src = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer noopener" className="text-xs whitespace-nowrap text-mute underline decoration-line underline-offset-2 hover:text-rind">{children}</a>;

function Pct({ label, value, onChange, bad }: { label: string; value: string; onChange: (v: string) => void; bad: boolean }) {
  return <span className="relative inline-block"><Input aria-label={label} aria-invalid={bad} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))} className={cn("w-20 py-1.5 pr-6 text-right tabular-nums", bad && "border-flesh")} /><span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-mute">%</span></span>;
}
