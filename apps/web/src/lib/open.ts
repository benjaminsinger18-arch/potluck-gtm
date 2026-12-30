/** Registers that don't answer web pages. Potluck's server asks them and passes the answer on. */
export const openFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const r = await window.fetch("/api/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: String(input) }), signal: init?.signal });
  if (r.status === 429) throw Object.assign(new Error("Too many lookups. Wait an hour."), { name: "LimitError" });
  return r;
}) as typeof fetch;
