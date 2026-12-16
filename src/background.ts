import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./helpers/getPluginId";
import { isPlainObject } from "./helpers/isPlainObject";
import { focusItem } from "./helpers/findItem";
import {
  extractCharacterSnapshot,
  clearLinkedConcentrationStatuses,
  STATUS_EXPIRY_CHANNEL,
  StatusExpiryEntry,
  storeLatestStatusExpiry,
} from "./helpers/characterSheetBridge";
import { STATUS_EXPIRY_TOAST_ID } from "./hud/StatusExpiryToast";
import {
  RANDOM_PICK_CHANNEL,
  RANDOM_PICK_TOAST_ID,
  RandomPickPayload,
  storeLatestRandomPick,
} from "./helpers/randomPickerStore";
import { handleSetRoundNumberMessage } from "./helpers/broadcastRoundImplementation";
import { updateRoundCount } from "./helpers/metadataHelpers";
import { getBoundTokenId } from "./helpers/roomCollabStore";
import {
  SLIDESHOW_MODAL_ID,
  MAP_THEATER_MODAL_ID,
  THEATER_LOCK_CHANNEL_NAME,
  THEATER_RETURN_BAR_ID,
  LiveTheaterBeacon,
  subscribeSlideshowBroadcast,
  sendSlideshowBroadcast,
  loadChaptersFromIDB,
  saveUnlockedChapterForPlayer,
  savePlayerLibrary,
  saveLiveSession,
  loadLiveSession,
  loadMapTheaterCache,
  parseLiveTheaterBeacon,
  setLiveTheaterBeacon,
  openAdaptiveTheaterModal,
  openTheaterReturnBar,
} from "./helpers/slideshowStore";
import { playSwitchSound, playTurnSound, playHealingSound } from "./helpers/sound";
const ROOM_BOOT_ID_KEY = "pretty-sordid-initiative/room-boot-id";

// Generate a fresh session boot token on every room entry or page reload
try {
  sessionStorage.setItem(
    ROOM_BOOT_ID_KEY,
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
} catch {
  // Ignore storage errors
}
const TOAST_ID = getPluginId("turn-toast");
const COMBAT_EVENTS_META_KEY = getPluginId("combatEvents");

let lastActiveKey: string | null = null;
let lastActiveTime: number | undefined = undefined;
let currentRole: "GM" | "PLAYER" = "PLAYER";
let currentPlayerId = "";
let initiativeWriteQueue: Promise<void> = Promise.resolve();
let concCheckTimer: ReturnType<typeof setTimeout> | null = null;
const prevConcentratingMap = new Map<string, string>();
let hasSeededConcentration = false;

// Force-lock, temporary release, and refresh-recovery state for active theater broadcasts
let activeBeacon: LiveTheaterBeacon | null = null;
let lastModalHeartbeat = 0;
let reopenLockTimer: ReturnType<typeof setTimeout> | null = null;
let lockWatchInterval: ReturnType<typeof setInterval> | null = null;
let lastOpenedBeaconStamp = 0;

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

function isBeaconTargetedAtMe(beacon: LiveTheaterBeacon | null): boolean {
  if (!beacon || !beacon.active || currentRole === "GM") return false;
  const targets = Array.isArray(beacon.targetPlayerIds) ? beacon.targetPlayerIds : ["ALL"];
  return targets.includes("ALL") || (Boolean(currentPlayerId) && targets.includes(currentPlayerId));
}

function isPausedForMe(beacon: LiveTheaterBeacon | null): boolean {
  if (!beacon || !currentPlayerId) return false;
  const paused = Array.isArray(beacon.pausedPlayerIds) ? beacon.pausedPlayerIds : [];
  return paused.includes("ALL") || paused.includes(currentPlayerId);
}

function isStrictlyLockedForMe(beacon: LiveTheaterBeacon | null): boolean {
  return isBeaconTargetedAtMe(beacon) && !isPausedForMe(beacon);
}

function openReturnBarPopover() {
  openTheaterReturnBar("player").catch(() => {});
}

async function openLockedTheaterForBeacon(beacon: LiveTheaterBeacon): Promise<void> {
  OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
  if (beacon.mode === "map") {
    await openAdaptiveTheaterModal(MAP_THEATER_MODAL_ID, "maptheater=true&role=player");
  } else {
    await openAdaptiveTheaterModal(SLIDESHOW_MODAL_ID, "slideshow=true&mode=live");
  }
  lastModalHeartbeat = Date.now();
}

function stopLockWatch() {
  if (reopenLockTimer) {
    clearTimeout(reopenLockTimer);
    reopenLockTimer = null;
  }
  if (lockWatchInterval) {
    clearInterval(lockWatchInterval);
    lockWatchInterval = null;
  }
}

function startLockWatch() {
  if (lockWatchInterval) return;
  lockWatchInterval = setInterval(() => {
    if (!isStrictlyLockedForMe(activeBeacon)) {
      stopLockWatch();
      return;
    }
    if (Date.now() - lastModalHeartbeat > 2200 && activeBeacon) {
      openLockedTheaterForBeacon(activeBeacon).catch(() => {});
    }
  }, 1500);
}

function openPersistentTurnBanner() {
  OBR.popover
    .open({
      id: TOAST_ID,
      url: "/src/action/action.html?toast=true",
      height: 82,
      width: 560,
      disableClickAway: true,
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
    })
    .catch(() => {});
}

// Track active concentration spells and statuses so ending or switching spells clears linked targets
async function syncConcentrationCascade(items: Item[], seedOnly = false): Promise<void> {
  const currentMap = new Map<string, string>();

  for (const item of items) {
    if (!isImage(item)) continue;
    const snap = extractCharacterSnapshot(item);
    const initMeta = item.metadata[getPluginId("metadata")] as { statuses?: any[] } | undefined;
    const hasStatusConc = Array.isArray(initMeta?.statuses)
      ? initMeta!.statuses.some((s) => (s.name === "專注" || s.isConcentration) && s.duration !== 0)
      : false;
    const isAlive = !snap.hasSheet || snap.maxHp <= 0 || snap.hp > 0;

    if (!isAlive) continue;

    if (snap.concentratingSpell) {
      currentMap.set(item.id, `spell:${snap.concentratingSpell.id}`);
    } else if (hasStatusConc) {
      currentMap.set(item.id, "status:conc");
    }
  }

  if (!seedOnly && hasSeededConcentration) {
    for (const [oldId, oldSig] of Array.from(prevConcentratingMap.entries())) {
      const nextSig = currentMap.get(oldId);
      const ended = !nextSig;
      const switchedSpell =
        oldSig.startsWith("spell:") && nextSig?.startsWith("spell:") && nextSig !== oldSig;

      if (ended || switchedSpell) {
        const cleared = await clearLinkedConcentrationStatuses(oldId);
        if (cleared > 0) {
          OBR.notification
            .show(`施法者專注結束，已同步解除 ${cleared} 項關聯狀態`, "INFO")
            .catch(() => {});
        }
      }
    }
  }

  prevConcentratingMap.clear();
  for (const [id, sig] of currentMap.entries()) {
    prevConcentratingMap.set(id, sig);
  }
  hasSeededConcentration = true;
}

OBR.onReady(() => {
  try {
    const lockChannel = new BroadcastChannel(THEATER_LOCK_CHANNEL_NAME);
    lockChannel.onmessage = (event) => {
      const msg = event.data as { type?: string; mode?: string } | undefined;
      if (!msg || !msg.type) return;
      if (msg.type === "HEARTBEAT") {
        lastModalHeartbeat = Date.now();
      } else if (msg.type === "CLOSED") {
        if (isStrictlyLockedForMe(activeBeacon) && activeBeacon) {
          if (reopenLockTimer) clearTimeout(reopenLockTimer);
          const targetBeacon = activeBeacon;
          reopenLockTimer = setTimeout(() => {
            if (isStrictlyLockedForMe(activeBeacon)) {
              openLockedTheaterForBeacon(targetBeacon).catch(() => {});
            }
          }, 140);
        }
      }
    };
  } catch {
    // Interval fallback handles recovery if BroadcastChannel is unavailable
  }

  const applyTheaterBeacon = async (roomMeta: Record<string, any>) => {
    const nextBeacon = parseLiveTheaterBeacon(roomMeta);
    if (currentRole === "GM" && !nextBeacon) {
      OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
    }
    const wasTargeted = isBeaconTargetedAtMe(activeBeacon);
    const wasLocked = isStrictlyLockedForMe(activeBeacon);
    activeBeacon = nextBeacon;
    const nowTargeted = isBeaconTargetedAtMe(nextBeacon);
    const nowPaused = isPausedForMe(nextBeacon);
    const nowLocked = isStrictlyLockedForMe(nextBeacon);

    if (nowTargeted && nowPaused) {
      // Player is temporarily released by DM to roll dice or check character sheet
      stopLockWatch();
      lastModalHeartbeat = 0;
      OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
      OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
      openReturnBarPopover();
      return;
    }

    if (nowLocked && nextBeacon) {
      OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      startLockWatch();
      const shouldTriggerOpen =
        !wasLocked ||
        nextBeacon.updatedAt !== lastOpenedBeaconStamp ||
        Date.now() - lastModalHeartbeat > 2200;

      if (shouldTriggerOpen) {
        lastOpenedBeaconStamp = nextBeacon.updatedAt;
        if (nextBeacon.mode === "slideshow") {
          const cached = loadLiveSession();
          if (!cached || (nextBeacon.chapterId && cached.chapter.id !== nextBeacon.chapterId)) {
            sendSlideshowBroadcast({
              type: "SLIDESHOW_REQUEST_LIVE_STATE",
              requesterId: currentPlayerId,
            }).catch(() => {});
          } else if (nextBeacon.slideIndex !== undefined && cached.slideIndex !== nextBeacon.slideIndex) {
            saveLiveSession({ ...cached, slideIndex: nextBeacon.slideIndex });
          }
        } else if (nextBeacon.mode === "map") {
          sendSlideshowBroadcast({
            type: "MAP_THEATER_REQUEST_STATE",
            requesterId: currentPlayerId,
          }).catch(() => {});
        }
        await openLockedTheaterForBeacon(nextBeacon).catch(() => {});
      }
    } else if (wasTargeted && !nowTargeted) {
      stopLockWatch();
      lastOpenedBeaconStamp = 0;
      saveLiveSession(null);
      OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
      OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
    }
  };

  const seedInitialSceneState = async () => {
    const ready = await OBR.scene.isReady();
    if (!ready) {
      prevConcentratingMap.clear();
      hasSeededConcentration = false;
      return;
    }
    const items = await OBR.scene.items.getItems();
    await syncConcentrationCascade(items, true);

    if (currentRole === "GM") {
      const badgeKey = getPluginId("statusBadge");
      const leftoverIds = items
        .filter((i) => i.metadata && i.metadata[badgeKey] !== undefined)
        .map((i) => i.id);
      if (leftoverIds.length > 0) {
        await OBR.scene.items.deleteItems(leftoverIds).catch(() => {});
      }
    }
  };

  Promise.all([OBR.player.getRole(), OBR.player.getId(), OBR.room.getMetadata()]).then(
    ([role, pid, roomMeta]) => {
      currentRole = role;
      currentPlayerId = pid;
      seedInitialSceneState();
      applyTheaterBeacon(roomMeta);

      if (role === "PLAYER") {
        sendSlideshowBroadcast({
          type: "SLIDESHOW_REQUEST_LIBRARY",
          requesterId: pid,
        }).catch(() => {});
      }
    }
  );

  OBR.room.onMetadataChange((roomMeta) => {
    applyTheaterBeacon(roomMeta);
  });

  OBR.scene.onReadyChange(() => {
    prevConcentratingMap.clear();
    hasSeededConcentration = false;
    seedInitialSceneState();
  });

  OBR.player.onChange((player) => {
    currentRole = player.role;
    currentPlayerId = player.id;
  });

  // Centralized round-number sync handler (avoids duplicate writes across sub-modals)
  handleSetRoundNumberMessage((data) => {
    if (currentRole === "GM") {
      updateRoundCount(data.roundNumber, () => {});
    }
  });

  // Open non-dismissible (except X button) right-sidebar roulette popover for everyone on random pick
  OBR.broadcast.onMessage(RANDOM_PICK_CHANNEL, (event) => {
    const msg = event.data as { type?: string; payload?: RandomPickPayload } | undefined;
    if (!msg || msg.type !== "RANDOM_PICK_START" || !msg.payload) return;

    storeLatestRandomPick(msg.payload);
    const candCount = msg.payload.candidates?.length || 0;
    const drawCount = msg.payload.drawCount || 1;
    const extraAvatarRows = candCount > 7 ? 38 : 0;
    const extraWinnerHeight = drawCount > 2 ? 32 : 0;
    const popHeight = Math.min(310, 212 + extraAvatarRows + extraWinnerHeight);

    OBR.popover
      .open({
        id: RANDOM_PICK_TOAST_ID,
        url: "/src/action/action.html?randompick=true",
        width: 326,
        height: popHeight,
        disableClickAway: true,
        hidePaper: true,
        anchorOrigin: { horizontal: "RIGHT", vertical: "TOP" },
        transformOrigin: { horizontal: "RIGHT", vertical: "TOP" },
      })
      .catch(() => {});
  });

  // Notify player with a compact right-sidebar toast when any status on their bound character expires
  OBR.broadcast.onMessage(STATUS_EXPIRY_CHANNEL, (event) => {
    const payload = event.data as { type?: string; entries?: StatusExpiryEntry[] } | undefined;
    if (!payload || payload.type !== "STATUS_EXPIRED" || !Array.isArray(payload.entries)) return;
    if (currentRole === "GM") return;

    const myTokenId = getBoundTokenId();
    if (!myTokenId) return;

    const matched = payload.entries.filter((e) => e && e.tokenId === myTokenId && e.statuses.length > 0);
    if (matched.length === 0) return;

    storeLatestStatusExpiry(matched);
    playSwitchSound();
    OBR.popover
      .open({
        id: STATUS_EXPIRY_TOAST_ID,
        url: "/src/action/action.html?statusexpiry=true",
        width: 312,
        height: 112,
        disableClickAway: true,
        hidePaper: true,
        anchorOrigin: { horizontal: "RIGHT", vertical: "TOP" },
        transformOrigin: { horizontal: "RIGHT", vertical: "TOP" },
      })
      .catch(() => {});
  });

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

  // Handle slideshow, rest audio, live recovery, and player return requests
  subscribeSlideshowBroadcast(async (payload) => {
    if (!payload || !payload.type) return;

    // Play rest healing chime on all player clients when GM completes short or long rest
    if (payload.type === "REST_TIME_SOUND") {
      if (currentRole !== "GM") {
        playHealingSound();
        if (typeof payload.label === "string" && payload.label) {
          OBR.notification.show(payload.label, "INFO").catch(() => {});
        }
      }
      return;
    }

    if (currentRole === "GM") {
      if (payload.type === "THEATER_PLAYER_RETURN" && typeof payload.playerId === "string") {
        const roomMeta = await OBR.room.getMetadata();
        const beacon = parseLiveTheaterBeacon(roomMeta);
        if (!beacon || !beacon.active) return;
        const currentPaused = Array.isArray(beacon.pausedPlayerIds) ? beacon.pausedPlayerIds : [];
        let nextPaused: string[];
        if (currentPaused.includes("ALL")) {
          const players = await OBR.party.getPlayers();
          nextPaused = players.map((p) => p.id).filter((id) => id !== payload.playerId);
        } else {
          nextPaused = currentPaused.filter((id) => id !== payload.playerId);
        }
        await setLiveTheaterBeacon({
          ...beacon,
          pausedPlayerIds: nextPaused,
          updatedAt: Date.now(),
        });
        return;
      }

      if (payload.type === "SLIDESHOW_REQUEST_LIBRARY") {
        const chapters = await loadChaptersFromIDB(true);
        const publicOnly = chapters.filter((c) => c.unlocked);
        if (publicOnly.length > 0) {
          await sendSlideshowBroadcast(
            {
              type: "SLIDESHOW_SYNC_LIBRARY",
              chapters: publicOnly,
              targetPlayerIds: payload.requesterId ? [payload.requesterId] : ["ALL"],
            },
            "REMOTE"
          );
        }
        return;
      }

      if (payload.type === "SLIDESHOW_REQUEST_LIVE_STATE") {
        const roomMeta = await OBR.room.getMetadata();
        const beacon = parseLiveTheaterBeacon(roomMeta);
        if (!beacon || beacon.mode !== "slideshow") return;

        let live = loadLiveSession();
        if (!live && beacon.chapterId) {
          const allChapters = await loadChaptersFromIDB(true);
          const found = allChapters.find((c) => c.id === beacon.chapterId);
          if (found) {
            live = {
              chapter: found,
              slideIndex: beacon.slideIndex || 0,
              targetPlayerIds: beacon.targetPlayerIds,
              presenterId: currentPlayerId,
            };
          }
        }
        if (live) {
          await sendSlideshowBroadcast({
            type: "SLIDESHOW_PRESENT",
            chapter: live.chapter,
            slideIndex: beacon.slideIndex ?? live.slideIndex ?? 0,
            targetPlayerIds: payload.requesterId ? [payload.requesterId] : live.targetPlayerIds,
          });
        }
        return;
      }

      if (payload.type === "MAP_THEATER_REQUEST_STATE") {
        const cachedMap = loadMapTheaterCache();
        if (cachedMap) {
          await sendSlideshowBroadcast({
            type: "MAP_THEATER_SYNC",
            state: cachedMap,
            targetPlayerIds: payload.requesterId ? [payload.requesterId] : ["ALL"],
          });
        }
        return;
      }
      return;
    }

    const targets: string[] = Array.isArray(payload.targetPlayerIds) ? payload.targetPlayerIds : ["ALL"];
    const isTargeted = targets.includes("ALL") || targets.includes(currentPlayerId);
    if (!isTargeted) return;

    if (payload.type === "SLIDESHOW_SYNC_LIBRARY" && Array.isArray(payload.chapters)) {
      savePlayerLibrary(payload.chapters);
      return;
    }

    if (payload.type === "SLIDESHOW_PRESENT" && payload.chapter) {
      if (isPausedForMe(activeBeacon)) return;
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

      await openAdaptiveTheaterModal(SLIDESHOW_MODAL_ID, "slideshow=true&mode=live");
      lastModalHeartbeat = Date.now();
    } else if (payload.type === "SLIDESHOW_CLOSE") {
      stopLockWatch();
      saveLiveSession(null);
      OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
    } else if (payload.type === "MAP_THEATER_CLOSE") {
      stopLockWatch();
      OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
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

  // Watch scene items for active turns and throttled concentration cascade cleanup
  OBR.scene.items.onChange(async (items: Item[]) => {
    if (currentRole === "GM") {
      if (concCheckTimer) clearTimeout(concCheckTimer);
      concCheckTimer = setTimeout(() => {
        syncConcentrationCascade(items, false);
      }, 150);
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

      const myTokenId = getBoundTokenId();
      if (myTokenId && myTokenId === activeItem.id) {
        playTurnSound();
        const actorName = (activeItem as any).text?.plainText || activeItem.name || "你的角色";
        OBR.notification.show(`輪到你了！${actorName} 的回合開始`, "SUCCESS").catch(() => {});
      }
    }
  });
});