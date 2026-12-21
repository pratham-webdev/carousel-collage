import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./app/App";
import "./fonts/uiFonts";
import "./styles.css";
import { initTheme } from "./ui/theme";

initTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Test hooks for browser tests and benchmarks: only with ?debug in the URL.
if (new URLSearchParams(location.search).has("debug")) void import("./debug");

// Service worker: precaches the app shell so repeat launches work offline.
registerSW({ immediate: true });
