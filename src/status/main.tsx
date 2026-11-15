import React from "react";
import ReactDOM from "react-dom/client";
import { PluginGate } from "../components/PluginGate";
import { PluginThemeProvider } from "../components/PluginThemeProvider";
import StatusApp from "./StatusApp";
import "../index.css";
import "../action/style.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginGate>
      <PluginThemeProvider>
        <StatusApp />
      </PluginThemeProvider>
    </PluginGate>
  </React.StrictMode>,
);