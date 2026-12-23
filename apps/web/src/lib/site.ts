/** Company websites don't answer browsers, so Potluck's server reads the page and passes it on. */
export const siteFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input));
  const r = await window.fetch("/api/site", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domain: u.hostname, path: u.pathname.slice(1) }), signal: init?.signal });
  if (!r.ok) return new Response("", { status: r.status });
  const { text } = (await r.json()) as { text: string | null };
  return new Response(text ?? "", { status: text === null ? 404 : 200 });
}) as typeof fetch;
