// Bundle the CLI into one dependency-free file and copy the web build next to it.
import { build } from "esbuild";
import { cp, rm, readFile, chmod } from "node:fs/promises";

const pkg = JSON.parse(await readFile(new URL("./package.json", import.meta.url), "utf8"));
await rm(new URL("./dist", import.meta.url), { recursive: true, force: true });
await build({
  entryPoints: ["src/bin.ts"],
  outfile: "dist/potluck.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  banner: { js: "#!/usr/bin/env node" },
  define: { __VERSION__: JSON.stringify(pkg.version) },
  legalComments: "none",
});
await chmod("dist/potluck.js", 0o755);
await rm(new URL("./web", import.meta.url), { recursive: true, force: true });
await cp(new URL("../../apps/web/dist", import.meta.url), new URL("./web", import.meta.url), { recursive: true });
await cp(new URL("../../README.md", import.meta.url), new URL("./README.md", import.meta.url));
await cp(new URL("../../LICENSE", import.meta.url), new URL("./LICENSE", import.meta.url));
console.log("Built dist/potluck.js and copied web/");
