import OBR from "@owlbear-rodeo/sdk";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { getPluginId } from "../helpers/getPluginId";
import { playClickSound } from "../helpers/sound";

export const STATUS_WORKSHOP_MODAL_ID = getPluginId("status-workshop");

export async function openStatusWorkshopModal(tokenId?: string): Promise<void> {
  playClickSound();
  const [vw, vh] = await Promise.all([
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
  ]);
  const width = Math.min(780, Math.max(560, Math.floor(vw * 0.84)));
  const height = Math.min(600, Math.max(460, Math.floor(vh * 0.82)));
  const query = tokenId ? `?tokenId=${encodeURIComponent(tokenId)}` : "";

  await OBR.modal.open({
    id: STATUS_WORKSHOP_MODAL_ID,
    url: `/src/settings/settings.html${query}`,
    width,
    height,
    fullScreen: false,
  });
}

export default function SettingsButton() {
  return (
    <Tooltip title="戰場狀態工坊">
      <IconButton
        size="small"
        onClick={() => openStatusWorkshopModal()}
        sx={{ color: "#bb99ff" }}
      >
        <TuneRoundedIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}