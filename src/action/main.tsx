import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { TurnToast } from "../hud/TurnToast";
import { TipToast } from "../hud/TipToast"; // Add this line
import { PluginGate } from "../components/PluginGate";
import { PluginThemeProvider } from "../components/PluginThemeProvider";
import "../index.css";
import "./style.css";
import { handleSetRoundNumberMessage } from "../helpers/broadcastRoundImplementation";
import { updateRoundCount } from "../helpers/metadataHelpers";
import OBR from "@owlbear-rodeo/sdk";

const isToast = new URLSearchParams(window.location.search).get("toast") === "true";
const isTip = new URLSearchParams(window.location.search).get("tip") === "true"; // Add this line

OBR.onReady(() => {
  handleSetRoundNumberMessage((data) => {
    updateRoundCount(data.roundNumber, () => {});
  });
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginGate>
      <PluginThemeProvider>
        {isToast ? <TurnToast /> : isTip ? <TipToast /> : <App />}
      </PluginThemeProvider>
    </PluginGate>
  </React.StrictMode>,
);