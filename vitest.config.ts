import { defineConfig } from "vitest/config";
export default defineConfig({ resolve: { alias: { "@": new URL("./apps/web/src", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1") } }, define: { __RELAY__: "true", __RESET__: "false" },
  test: { include: ["tests/unit/**/*.test.ts"] } });
