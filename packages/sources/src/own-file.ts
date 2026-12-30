import type { SourceContext } from "./types";

const files = new Map<string, Promise<unknown>>();
/** A public list that comes with the app, so nobody is told which company you look up in it. */
export function ownFile<T>(ctx: SourceContext, name: string): Promise<T> {
  const page = "location" in globalThis;
  let f = files.get(name);
  // In the browser it is the app's own file, whichever way the source itself is asked.
  if (!f) files.set(name, f = (page ? globalThis.fetch(`/${name}`) : ctx.fetch(`https://potluck-gtm.vercel.app/${name}`)).then(async (r) => {
    if (!r.ok) throw new Error("A list that comes with Potluck didn't load");
    return (await r.json()) as unknown;
  }).catch((e: unknown) => { files.delete(name); throw e; }));
  return f as Promise<T>;
}
