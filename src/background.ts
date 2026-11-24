import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./helpers/getPluginId";
import { isPlainObject } from "./helpers/isPlainObject";
import { focusItem } from "./helpers/findItem";
import {
  SLIDESHOW_MODAL_ID,
  subscribeSlideshowBroadcast,
  saveUnlockedChapterForPlayer,
  saveLiveSession,
} from "./helpers/slideshowStore";
import { playSwitchSound } from "./helpers/sound";

const TOAST_ID = getPluginId("turn-toast");
let lastActiveId: string | null = null;
let lastActiveTime: number | undefined = undefined;
let currentRole: "GM" | "PLAYER" = "PLAYER";
let currentPlayerId = "";
let initiativeWriteQueue: Promise<void> = Promise.resolve();

function isMetadata(metadata: unknown): metadata is { active: boolean; lastActiveTime?: number } {
  return isPlainObject(metadata) && typeof metadata.active === "boolean";
}

OBR.onReady(() => {
  Promise.all([OBR.player.getRole(), OBR.player.getId()]).then(([role, pid]) => {
    currentRole = role;
    currentPlayerId = pid;
  });

  OBR.player.onChange((player) => {
    currentRole = player.role;
    currentPlayerId = player.id;
  });

  // Record dice initiative broadcasts sequentially in background
  OBR.broadcast.onMessage("rodeo.owlbear.dice/initiative-result", (event) => {
    if (currentRole !== "GM") return;
    const payload = event.data as { tokenId?: string; total?: number } | undefined;
    if (!payload || !payload.tokenId || payload.total === undefined) return;

    const targetTokenId = payload.tokenId;
    const totalCount = String(payload.total);

    initiativeWriteQueue = initiativeWriteQueue
      .then(async () => {
        await OBR.scene.items.updateItems([targetTokenId], (items) => {
          for (const item of items) {
            const existing = (item.metadata[getPluginId("metadata")] as Record<string, any>) || {};
            item.metadata[getPluginId("metadata")] = {
              active: false,
              ready: true,
              group: 0,
              groupIndex: -1,
              ...existing,
              count: totalCount,
            };
          }
        });
      })
      .catch((err) => {
        console.error("Failed to record initiative roll", err);
      });
  });

  // Receive DM slideshow presentations and play switch sound on target clients
  subscribeSlideshowBroadcast(async (payload) => {
    if (!payload || !payload.type || currentRole === "GM") return;

    const targets: string[] = Array.isArray(payload.targetPlayerIds) ? payload.targetPlayerIds : ["ALL"];
    const isTargeted = targets.includes("ALL") || targets.includes(currentPlayerId);
    if (!isTargeted) return;

    if (payload.type === "SLIDESHOW_PRESENT" && payload.chapter) {
      playSwitchSound();
      saveUnlockedChapterForPlayer(payload.chapter);
      saveLiveSession({
        chapter: payload.chapter,
        slideIndex: Number(payload.slideIndex) || 0,
        targetPlayerIds: targets,
        presenterId: "GM",
      });

      const [vw, vh] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
      const width = Math.min(920, Math.max(540, Math.floor(vw * 0.88)));
      const height = Math.min(680, Math.max(460, Math.floor(vh * 0.86)));

      await OBR.modal.open({
        id: SLIDESHOW_MODAL_ID,
        url: "/src/action/action.html?slideshow=true&mode=live",
        width,
        height,
        fullScreen: false,
      });
    } else if (payload.type === "SLIDESHOW_CLOSE") {
      saveLiveSession(null);
      OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
    }
  });

  OBR.scene.items.onChange((items) => {
    const activeItem = items.find((item) => {
      const meta = item.metadata[getPluginId("metadata")];
      return meta && isMetadata(meta) && meta.active;
    });

    if (!activeItem) {
      lastActiveId = null;
      lastActiveTime = undefined;
      OBR.popover.close(TOAST_ID).catch(() => {});
      return;
    }

    const meta = activeItem.metadata[getPluginId("metadata")];
    const itemLastActiveTime = isMetadata(meta) ? meta.lastActiveTime : undefined;

    const isIdChanged = activeItem.id !== lastActiveId;
    const isTimeChanged = itemLastActiveTime !== undefined && itemLastActiveTime !== lastActiveTime;

    if (isIdChanged || isTimeChanged) {
      lastActiveId = activeItem.id;
      lastActiveTime = itemLastActiveTime;

      focusItem(activeItem.id, false).catch(() => {});

      // Keep persistent turn bar open until next turn change or combat ends
      OBR.popover
        .open({
          id: TOAST_ID,
          url: "/src/action/action.html?toast=true",
          height: 86,
          width: 520,
          disableClickAway: true,
          anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
          transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
        })
        .catch(() => {});
    }
  });
});