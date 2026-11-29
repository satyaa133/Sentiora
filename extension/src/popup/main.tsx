import React from "react";
import ReactDOM from "react-dom/client";

import { initTheme } from "@shared/ui/theme";

// Inter is self-hosted: no request to a font service.
import "@fontsource-variable/inter/opsz.css";
import "./index.css";
import { initErrorTracking } from "../shared/errorTracking";
import App from "./App";
import PopupBoundary from "./PopupBoundary";

initTheme();
initErrorTracking("popup");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PopupBoundary>
      <App />
    </PopupBoundary>
  </React.StrictMode>,
);
