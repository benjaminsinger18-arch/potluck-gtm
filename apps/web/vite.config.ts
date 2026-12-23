import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { cspFor } from "./csp.ts";

/** Strict Content-Security-Policy in production builds (dev needs inline scripts for hot reload). */
function csp(): Plugin {
  return {
    name: "potluck-csp",
    apply: "build",
    transformIndexHtml: (html) => html.replace("<!--CSP-->", `<meta http-equiv="Content-Security-Policy" content="${cspFor()}" />`),
  };
}

// base "./" so the same build works on GitHub Pages (any repo name) and from the local CLI.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), csp()],
  define: { __RELAY__: JSON.stringify(process.env.POTLUCK_RELAY === "1" || !!process.env.VERCEL), __RESET__: JSON.stringify(process.env.POTLUCK_RESET === "1" || !!(process.env.VERCEL && process.env.SMTP_USER && process.env.SMTP_PASS)) },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { sourcemap: false, chunkSizeWarningLimit: 1500 },
});
