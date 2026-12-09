import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { installEgressGuard } from "./lib/egress";
import { applyTheme, isDark } from "./lib/theme";

applyTheme(isDark());

installEgressGuard();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
