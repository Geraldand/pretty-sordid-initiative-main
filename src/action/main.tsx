import React from "react";
import ReactDOM from "react-dom/client";
import OBR from "@owlbear-rodeo/sdk";
import { App } from "./App";
import { TurnToast } from "../hud/TurnToast";
import { TipToast } from "../hud/TipToast";
import { TheaterReturnBar } from "../hud/TheaterReturnBar";
import { UnitInspectModal } from "../modals/UnitInspectModal";
import { TimeCommandModal } from "../modals/TimeCommandModal";
import { SlideshowModal } from "../modals/SlideshowModal";
import { MapTheaterModal } from "../modals/MapTheaterModal";
import { BackupModal } from "../modals/BackupModal";
import { PluginGate } from "../components/PluginGate";
import { PluginThemeProvider } from "../components/PluginThemeProvider";
import "../index.css";
import "./style.css";
import { handleSetRoundNumberMessage } from "../helpers/broadcastRoundImplementation";
import { updateRoundCount } from "../helpers/metadataHelpers";

const params = new URLSearchParams(window.location.search);
const isToast = params.get("toast") === "true";
const isTip = params.get("tip") === "true";
const isReturnBar = params.get("returnbar") === "true";
const isInspect = params.get("inspect") === "true";
const isTime = params.get("time") === "true";
const isSlideshow = params.get("slideshow") === "true";
const isMapTheater = params.get("maptheater") === "true";
const isBackup = params.get("backup") === "true";

OBR.onReady(() => {
  handleSetRoundNumberMessage((data) => {
    updateRoundCount(data.roundNumber, () => {});
  });
});

function renderRouteView() {
  if (isToast) return <TurnToast />;
  if (isTip) return <TipToast />;
  if (isReturnBar) return <TheaterReturnBar />;
  if (isInspect) return <UnitInspectModal />;
  if (isTime) return <TimeCommandModal />;
  if (isSlideshow) return <SlideshowModal />;
  if (isMapTheater) return <MapTheaterModal />;
  if (isBackup) return <BackupModal />;
  return <App />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginGate>
      <PluginThemeProvider>{renderRouteView()}</PluginThemeProvider>
    </PluginGate>
  </React.StrictMode>
);