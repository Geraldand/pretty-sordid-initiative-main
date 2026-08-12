import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { TurnToast } from "../hud/TurnToast"; // 引入新的 Toast
import { PluginGate } from "../components/PluginGate";
import { PluginThemeProvider } from "../components/PluginThemeProvider";
import "../index.css";
import "./style.css";
import { handleSetRoundNumberMessage } from "../helpers/broadcastRoundImplementation";
import { updateRoundCount } from "../helpers/metadataHelpers";
import OBR from "@owlbear-rodeo/sdk";

// 判斷是否為快閃卡片
const isToast = new URLSearchParams(window.location.search).get("toast") === "true";

OBR.onReady(() => {
  handleSetRoundNumberMessage((data) => {
    updateRoundCount(data.roundNumber, () => {});
  });
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginGate>
      <PluginThemeProvider>
        {isToast ? <TurnToast /> : <App />} {/* 替換成 TurnToast */}
      </PluginThemeProvider>
    </PluginGate>
  </React.StrictMode>,
);