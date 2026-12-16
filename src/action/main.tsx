import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { PluginGate } from "../components/PluginGate";
import { PluginThemeProvider } from "../components/PluginThemeProvider";
import "../tailwind.css";
import "../index.css";
import "./style.css";

const params = new URLSearchParams(window.location.search);
const isToast = params.get("toast") === "true";
const isTip = params.get("tip") === "true";
const isStatusExpiry = params.get("statusexpiry") === "true";
const isReturnBar = params.get("returnbar") === "true";
const isInspect = params.get("inspect") === "true";
const isTime = params.get("time") === "true";
const isSlideshow = params.get("slideshow") === "true";
const isMapTheater = params.get("maptheater") === "true";
const isBackup = params.get("backup") === "true";
const isRandomPicker = params.get("randompicker") === "true";
const isRandomPick = params.get("randompick") === "true";

const loadApp = () => import("./App").then((m) => ({ default: m.App }));
const loadTurnToast = () => import("../hud/TurnToast").then((m) => ({ default: m.TurnToast }));
const loadTipToast = () => import("../hud/TipToast").then((m) => ({ default: m.TipToast }));
const loadStatusExpiryToast = () =>
  import("../hud/StatusExpiryToast").then((m) => ({ default: m.StatusExpiryToast }));
const loadTheaterReturnBar = () =>
  import("../hud/TheaterReturnBar").then((m) => ({ default: m.TheaterReturnBar }));
const loadUnitInspectModal = () =>
  import("../modals/UnitInspectModal").then((m) => ({ default: m.UnitInspectModal }));
const loadTimeCommandModal = () =>
  import("../modals/TimeCommandModal").then((m) => ({ default: m.TimeCommandModal }));
const loadSlideshowModal = () =>
  import("../modals/SlideshowModal").then((m) => ({ default: m.SlideshowModal }));
const loadMapTheaterModal = () =>
  import("../modals/MapTheaterModal").then((m) => ({ default: m.MapTheaterModal }));
const loadBackupModal = () =>
  import("../modals/BackupModal").then((m) => ({ default: m.BackupModal }));
const loadRandomPickerModal = () =>
  import("../modals/RandomPickerModal").then((m) => ({ default: m.RandomPickerModal }));
const loadRandomPickToast = () =>
  import("../hud/RandomPickToast").then((m) => ({ default: m.RandomPickToast }));

// Kick off the active route chunk download in parallel with OBR.onReady() handshake
if (isToast) loadTurnToast();
else if (isTip) loadTipToast();
else if (isStatusExpiry) loadStatusExpiryToast();
else if (isReturnBar) loadTheaterReturnBar();
else if (isInspect) loadUnitInspectModal();
else if (isTime) loadTimeCommandModal();
else if (isSlideshow) loadSlideshowModal();
else if (isMapTheater) loadMapTheaterModal();
else if (isBackup) loadBackupModal();
else if (isRandomPicker) loadRandomPickerModal();
else if (isRandomPick) loadRandomPickToast();
else loadApp();

const App = lazy(loadApp);
const TurnToast = lazy(loadTurnToast);
const TipToast = lazy(loadTipToast);
const StatusExpiryToast = lazy(loadStatusExpiryToast);
const TheaterReturnBar = lazy(loadTheaterReturnBar);
const UnitInspectModal = lazy(loadUnitInspectModal);
const TimeCommandModal = lazy(loadTimeCommandModal);
const SlideshowModal = lazy(loadSlideshowModal);
const MapTheaterModal = lazy(loadMapTheaterModal);
const BackupModal = lazy(loadBackupModal);
const RandomPickerModal = lazy(loadRandomPickerModal);
const RandomPickToast = lazy(loadRandomPickToast);

function renderRouteView() {
  if (isToast) return <TurnToast />;
  if (isTip) return <TipToast />;
  if (isStatusExpiry) return <StatusExpiryToast />;
  if (isReturnBar) return <TheaterReturnBar />;
  if (isInspect) return <UnitInspectModal />;
  if (isTime) return <TimeCommandModal />;
  if (isSlideshow) return <SlideshowModal />;
  if (isMapTheater) return <MapTheaterModal />;
  if (isBackup) return <BackupModal />;
  if (isRandomPicker) return <RandomPickerModal />;
  if (isRandomPick) return <RandomPickToast />;
  return <App />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginGate>
      <PluginThemeProvider>
        <Suspense
          fallback={
            <div
              style={{
                width: "100%",
                height: "100%",
                background: "#222639",
              }}
            />
          }
        >
          {renderRouteView()}
        </Suspense>
      </PluginThemeProvider>
    </PluginGate>
  </React.StrictMode>
);
