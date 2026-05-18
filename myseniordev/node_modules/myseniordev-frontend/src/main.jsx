import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";

const globalCss = `
  :root {
    --bg-primary: #080d14;
    --bg-secondary: #0f1724;
    --bg-panel: #141f2e;
    --border: rgba(56, 139, 253, 0.15);
    --accent: #388bfd;
    --accent-glow: rgba(56, 139, 253, 0.3);
    --text-primary: #e6edf3;
    --text-secondary: #7d8590;
    --red: #f85149;
    --yellow: #d29922;
    --green: #3fb950;
  }

  * { box-sizing: border-box; }

  html, body {
    height: 100%;
    margin: 0;
    background: var(--bg-primary);
    color: var(--text-primary);
    font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  }

  ::selection {
    background: rgba(56, 139, 253, 0.35);
  }

  a { color: var(--accent); }
`;

const styleEl = document.createElement("style");
styleEl.setAttribute("data-myseniordev", "global");
styleEl.textContent = globalCss;
document.head.appendChild(styleEl);

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

