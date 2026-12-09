import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { installEgressGuard } from "./lib/egress";
import { applyTheme, isDark } from "./lib/theme";
import { bridgeToken } from "./lib/bridge";

applyTheme(isDark());
// Save the CLI bridge token from the opening URL before any navigation drops it, then clean the URL.
if (bridgeToken() && /[?&]bridge=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search + "#/");

installEgressGuard();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
