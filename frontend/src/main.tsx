import React from "react";
import ReactDOM from "react-dom/client";

import { initTheme } from "@shared/ui/theme";

import App from "./App";
import { initErrorTracking } from "./errorTracking";
// Inter is self-hosted: no request to a font service.
import "@fontsource-variable/inter/opsz.css";
import "./index.css";

initTheme();
void initErrorTracking();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
