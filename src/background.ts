import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";

import { getPluginId } from "./helpers/getPluginId";
import { isPlainObject } from "./helpers/isPlainObject";
import { focusItem } from "./helpers/findItem";
import {
  extractCharacterSnapshot,
  clearLinkedConcentrationStatuses,
} from "./helpers/characterSheetBridge";
import { getBoundTokenId, parseCollabState } from "./helpers/roomCollabStore";
import { CustomStatusDef } from "./helpers/statusConfig";
import { syncMapStatusBadges } from "./helpers/mapStatusBadges";
import {
  SLIDESHOW_MODAL_ID,
  subscribeSlideshowBroadcast,
  saveUnlockedChapterForPlayer,
  savePlayerLibrary,
  saveLiveSession,
} from "./helpers/slideshowStore";
import { playSwitchSound, playTurnSound } from "./helpers/sound";

const TOAST_ID = getPluginId("turn-toast");
const COMBAT_EVENTS_META_KEY = getPluginId("combatEvents");

let lastActiveKey: string | null = null;
let lastActiveTime: number | undefined = undefined;
let currentRole: "GM" | "PLAYER" = "PLAYER";
let currentPlayerId = "";
let initiativeWriteQueue: Promise<void> = Promise.resolve();
const prevConcentratingIds = new Set<string>();
let showMapBadgesEnabled = false;
let roomCustomStatuses: CustomStatusDef[] = [];
let badgeSyncTimer: ReturnType<typeof setTimeout> | null = null;
interface ActiveMeta {
  active: boolean;
  lastActiveTime?: number;
}

interface CombatEventMeta {
  id: string;
  name: string;
  active: boolean;
  lastActiveTime?: number;
}

function isMetadata(metadata: unknown): metadata is ActiveMeta {
  return isPlainObject(metadata) && typeof metadata.active === "boolean";
}

function openPersistentTurnBanner() {
  OBR.popover
    .open({
      id: TOAST_ID,
      url: "/src/action/action.html?toast=true",
      height: 82,
      width: 520,
      disableClickAway: true,
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
    })
    .catch(() => {});
}

OBR.onReady(() => {
  const applyRoomBadgeSettings = (roomMeta: Record<string, any>) => {
    const collab = parseCollabState(roomMeta);
    showMapBadgesEnabled = collab.showMapBadges;
    const custom = roomMeta[getPluginId("customStatuses")] as CustomStatusDef[] | undefined;
    roomCustomStatuses = Array.isArray(custom) ? custom : [];
    if (currentRole === "GM") {
      OBR.scene.items.getItems().then((items) => {
        syncMapStatusBadges(items, showMapBadgesEnabled, roomCustomStatuses);
      });
    }
  };
  OBR.room.getMetadata().then(applyRoomBadgeSettings);
  OBR.room.onMetadataChange(applyRoomBadgeSettings);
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

  // Receive DM slideshow presentations and manual public library sync
  subscribeSlideshowBroadcast(async (payload) => {
    if (!payload || !payload.type || currentRole === "GM") return;

    if (payload.type === "SLIDESHOW_SYNC_LIBRARY" && Array.isArray(payload.chapters)) {
      savePlayerLibrary(payload.chapters);
      return;
    }

    const targets: string[] = Array.isArray(payload.targetPlayerIds) ? payload.targetPlayerIds : ["ALL"];
    const isTargeted = targets.includes("ALL") || targets.includes(currentPlayerId);
    if (!isTargeted) return;

    if (payload.type === "SLIDESHOW_PRESENT" && payload.chapter) {
      playSwitchSound();
      if (payload.chapter.unlocked) {
        saveUnlockedChapterForPlayer(payload.chapter);
      }
      saveLiveSession({
        chapter: payload.chapter,
        slideIndex: Number(payload.slideIndex) || 0,
        targetPlayerIds: targets,
        presenterId: "GM",
      });

      const [vw, vh] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
      const width = Math.min(960, Math.max(560, Math.floor(vw * 0.9)));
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

  // Watch scene metadata for active lair or timed combat events
  OBR.scene.onMetadataChange((sceneMeta) => {
    const events = sceneMeta[COMBAT_EVENTS_META_KEY] as CombatEventMeta[] | undefined;
    if (!Array.isArray(events)) return;
    const activeEvent = events.find((e) => e.active);
    if (!activeEvent) return;

    const key = `event:${activeEvent.id}`;
    const isKeyChanged = key !== lastActiveKey;
    const isTimeChanged =
      activeEvent.lastActiveTime !== undefined && activeEvent.lastActiveTime !== lastActiveTime;

    if (isKeyChanged || isTimeChanged) {
      lastActiveKey = key;
      lastActiveTime = activeEvent.lastActiveTime;
      playTurnSound();
      openPersistentTurnBanner();
    }
  });

  // Watch scene items for active turns and automatic concentration cascade cleanup
  OBR.scene.items.onChange(async (items: Item[]) => {
    // Cascade-clear linked statuses automatically on GM client when concentration ends or caster drops
    if (currentRole === "GM") {
      const currentConcIds = new Set<string>();
      for (const item of items) {
        if (!isImage(item)) continue;
        const snap = extractCharacterSnapshot(item);
        const initMeta = item.metadata[getPluginId("metadata")] as { statuses?: any[] } | undefined;
        const hasStatusConc = Array.isArray(initMeta?.statuses)
          ? initMeta!.statuses.some((s) => (s.name === "專注" || s.isConcentration) && s.duration !== 0)
          : false;
        const isAlive = !snap.hasSheet || snap.maxHp <= 0 || snap.hp > 0;
        if ((snap.concentratingSpell || hasStatusConc) && isAlive) {
          currentConcIds.add(item.id);
        }
      }

      for (const oldId of Array.from(prevConcentratingIds)) {
        if (!currentConcIds.has(oldId)) {
          prevConcentratingIds.delete(oldId);
          const cleared = await clearLinkedConcentrationStatuses(oldId);
          if (cleared > 0) {
            OBR.notification.show(`施法者專注中斷，已自動解除 ${cleared} 項關聯狀態`, "INFO").catch(() => {});
          }
        }
      }
      if (badgeSyncTimer) clearTimeout(badgeSyncTimer);
      badgeSyncTimer = setTimeout(() => {
        syncMapStatusBadges(items, showMapBadgesEnabled, roomCustomStatuses);
      }, 180);
      for (const id of currentConcIds) {
        prevConcentratingIds.add(id);
      }
    }

    const activeItem = items.find((item) => {
      const meta = item.metadata[getPluginId("metadata")];
      return meta && isMetadata(meta) && meta.active;
    });

    if (!activeItem) {
      const sceneMeta = await OBR.scene.getMetadata();
      const events = sceneMeta[COMBAT_EVENTS_META_KEY] as CombatEventMeta[] | undefined;
      const hasActiveEvent = Array.isArray(events) && events.some((e) => e.active);
      if (!hasActiveEvent) {
        lastActiveKey = null;
        lastActiveTime = undefined;
        OBR.popover.close(TOAST_ID).catch(() => {});
      }
      return;
    }

    const meta = activeItem.metadata[getPluginId("metadata")];
    const itemLastActiveTime = isMetadata(meta) ? meta.lastActiveTime : undefined;
    const key = `token:${activeItem.id}`;

    const isKeyChanged = key !== lastActiveKey;
    const isTimeChanged = itemLastActiveTime !== undefined && itemLastActiveTime !== lastActiveTime;

    if (isKeyChanged || isTimeChanged) {
      lastActiveKey = key;
      lastActiveTime = itemLastActiveTime;

      focusItem(activeItem.id, false).catch(() => {});
      openPersistentTurnBanner();

      // Trigger dedicated personal turn alert when bound player token becomes active
      const myTokenId = getBoundTokenId();
      if (myTokenId && myTokenId === activeItem.id) {
        playTurnSound();
        const actorName = (activeItem as any).text?.plainText || activeItem.name || "你的角色";
        OBR.notification.show(`輪到你了！${actorName} 的回合開始`, "SUCCESS").catch(() => {});
      }
    }
  });
});