import { useEffect, useState, useRef } from "react";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import SkipPreviousRoundedIcon from "@mui/icons-material/SkipPreviousRounded";
import SkipNextRounded from "@mui/icons-material/SkipNextRounded";
import TipsAndUpdatesRoundedIcon from "@mui/icons-material/TipsAndUpdatesRounded";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffRoundedIcon from "@mui/icons-material/VideocamOffRounded";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import VolumeOffRoundedIcon from "@mui/icons-material/VolumeOffRounded";
import CasinoRoundedIcon from "@mui/icons-material/CasinoRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CloseIcon from "@mui/icons-material/Close";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import LensBlurRoundedIcon from "@mui/icons-material/LensBlurRounded";

import Stack from "@mui/material/Stack";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import Box from "@mui/material/Box";
import Icon from "@mui/material/Icon";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Popover from "@mui/material/Popover";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material";

import OBR, { isImage, Item, Metadata } from "@owlbear-rodeo/sdk";

import { InitiativeItem, TokenStatus, cleanTokenStatus } from "../components/InitiativeItem";
import { InitiativeListItem } from "./InitiativeListItem";
import { CustomStatusDef } from "../helpers/statusConfig";
import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, sortList, useOrder } from "./sceneOrder";
import {
  labelItem,
  selectItem,
  removeLabel,
  getCameraAutoFollow,
  setCameraAutoFollow,
} from "../helpers/findItem";
import {
  ADVANCED_CONTROLS_METADATA_ID,
  DISABLE_NOTIFICATION_METADATA_ID,
  DISPLAY_ROUND_METADATA_ID,
  readBooleanFromMetadata,
  readNumberFromMetadata,
  ROUND_COUNT_METADATA_ID,
  SELECT_ACTIVE_ITEM_METADATA_ID,
  SORT_ASCENDING_METADATA_ID,
  updateRoundCount,
} from "../helpers/metadataHelpers";
import SortAscendingIcon from "../assets/SortAscendingIcon";
import SortDescendingIcon from "../assets/SortDescendingIcon";
import SettingsButton from "../settings/SettingsButton";
import useSelection from "../helpers/useSelection";
import HeightMonitor from "../components/HeightMonitor";
import { RoundControl } from "../components/RoundControl";
import { broadcastRoundChangeEventMessage } from "../helpers/broadcastRoundImplementation";
import {
  extractCharacterSnapshot,
  CharacterSheetSnapshot,
  TurnEconomyState,
  DEFAULT_TURN_ECONOMY,
  rollD20WithBonus,
} from "../helpers/characterSheetBridge";
import {
  DEFAULT_COLLAB_STATE,
  RoomCollabState,
  parseCollabState,
  saveCollabState,
} from "../helpers/roomCollabStore";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { EnvIcon } from "../components/EnvIcon";
import {
  getSoundMuted,
  setSoundMuted,
  playClickSound,
  playTurnSound,
  unlockTurnAudio,
} from "../helpers/sound";

const COMBAT_EVENTS_META_KEY = getPluginId("combatEvents");
const CUSTOM_STATUSES_KEY = getPluginId("customStatuses");

interface CombatEventEntry {
  id: string;
  name: string;
  count: number;
  duration: number;
  active: boolean;
  lastActiveTime?: number;
}

interface TurnSnapshot {
  roundCount: number;
  events: CombatEventEntry[];
  tokens: Array<{
    id: string;
    active: boolean;
    statuses: TokenStatus[];
  }>;
}

interface InitiativeMetaShape {
  count: string;
  active: boolean;
  statuses?: TokenStatus[];
  turnEconomy?: TurnEconomyState;
  lastActiveTime?: number;
}

function isMetadata(metadata: unknown): metadata is InitiativeMetaShape {
  return (
    isPlainObject(metadata) &&
    typeof metadata.count === "string" &&
    typeof metadata.active === "boolean"
  );
}

let globalLastActiveId: string | null = null;
let globalLastPlayTime = 0;

export function InitiativeTracker({
  role,
  boundTokenId,
}: {
  role: "PLAYER" | "GM";
  boundTokenId?: string | null;
}) {
  const [selectActiveItem, setSelectActiveItem] = useState(0);
  const [sortAscending, setSortAscending] = useState(false);
  const [advancedControls, setAdvancedControls] = useState(true);
  const [displayRound, setDisplayRound] = useState(true);
  const [disableNotifications, setDisableNotifications] = useState(false);

  const [listView, setListView] = useState<"combat" | "daily">("combat");
  const [initiativeItems, setInitiativeItems] = useState<InitiativeItem[]>([]);
  const [dailyItems, setDailyItems] = useState<InitiativeItem[]>([]);
  const [sheetMap, setSheetMap] = useState<Record<string, CharacterSheetSnapshot>>({});
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [combatEvents, setCombatEvents] = useState<CombatEventEntry[]>([]);
  const [collabState, setCollabState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [roundCount, setRoundCount] = useState(1);

  const [autoFollow, setAutoFollow] = useState<boolean>(() => getCameraAutoFollow());
  const [muted, setMuted] = useState<boolean>(() => getSoundMuted());
  const [groupRollMode, setGroupRollMode] = useState<boolean>(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [eventModalOpen, setEventModalOpen] = useState<boolean>(false);
  const [eventNameDraft, setEventNameDraft] = useState<string>("巢穴動作");
  const [eventCountDraft, setEventCountDraft] = useState<number>(20);
  const [eventDurDraft, setEventDurDraft] = useState<number>(-1);
  const [confirmClear, setConfirmClear] = useState(false);
  const [undoStack, setUndoStack] = useState<TurnSnapshot[]>([]);

  const selection = useSelection();
  const prevHashRef = useRef<string>("");
  const tipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const handleSceneMetadataChange = (sceneMetadata: Metadata) => {
      setRoundCount(readNumberFromMetadata(sceneMetadata, ROUND_COUNT_METADATA_ID, roundCount));
      const evts = sceneMetadata[COMBAT_EVENTS_META_KEY] as CombatEventEntry[] | undefined;
      setCombatEvents(Array.isArray(evts) ? evts : []);
    };
    OBR.scene.getMetadata().then(handleSceneMetadataChange);
    return OBR.scene.onMetadataChange(handleSceneMetadataChange);
  }, []);

  useEffect(() => {
    const handleRoomMetadataChange = (roomMetadata: Metadata) => {
      setSortAscending(readBooleanFromMetadata(roomMetadata, SORT_ASCENDING_METADATA_ID, sortAscending));
      setAdvancedControls(readBooleanFromMetadata(roomMetadata, ADVANCED_CONTROLS_METADATA_ID, advancedControls));
      setDisplayRound(readBooleanFromMetadata(roomMetadata, DISPLAY_ROUND_METADATA_ID, displayRound));
      setDisableNotifications(readBooleanFromMetadata(roomMetadata, DISABLE_NOTIFICATION_METADATA_ID, disableNotifications));
      setSelectActiveItem(readNumberFromMetadata(roomMetadata, SELECT_ACTIVE_ITEM_METADATA_ID, selectActiveItem));
      setCollabState(parseCollabState(roomMetadata));
      const custom = roomMetadata[CUSTOM_STATUSES_KEY] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    };
    OBR.room.getMetadata().then(handleRoomMetadataChange);
    return OBR.room.onMetadataChange(handleRoomMetadataChange);
  }, []);

  useEffect(() => {
    const handleItemsChange = async (items: Item[]) => {
      const combatList: InitiativeItem[] = [];
      const partyCandidates: Array<{ entry: InitiativeItem; isPlayerCat: boolean }> = [];
      const nextSheets: Record<string, CharacterSheetSnapshot> = {};
      let currentActiveItem: Item | null = null;
      const pluginId = getPluginId("metadata");

      for (const item of items) {
        if (!isImage(item)) continue;
        const metadata = item.metadata[pluginId] as any;
        const isCharOrMount = item.layer === "CHARACTER" || item.layer === "MOUNT";

        if (metadata && isMetadata(metadata)) {
          const snap = extractCharacterSnapshot(item);
          nextSheets[item.id] = snap;
          combatList.push({
            id: item.id,
            count: metadata.count,
            url: item.image.url,
            name: (item as any).text?.plainText || item.name,
            active: metadata.active,
            visible: item.visible,
            ready: true,
            group: 0,
            groupIndex: 0,
            statuses: Array.isArray(metadata.statuses) ? metadata.statuses : [],
          });
          if (metadata.active) currentActiveItem = item;
        }

        // Daily mode strictly collects the adventuring party from character sheet category
        if (isCharOrMount) {
          const rawMeta = (item.metadata || {}) as Record<string, any>;
          if (Object.keys(rawMeta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
          const snap = nextSheets[item.id] || extractCharacterSnapshot(item);
          nextSheets[item.id] = snap;
          if (!snap.hasSheet || snap.sheetPermission !== "edit") continue;

          const statuses: TokenStatus[] = Array.isArray(metadata?.statuses)
            ? metadata.statuses.filter((s: TokenStatus) => s.duration !== 0)
            : [];

          partyCandidates.push({
            isPlayerCat: snap.sheetCategory === "player",
            entry: {
              id: item.id,
              count: metadata?.count || "0",
              url: item.image.url,
              name: (item as any).text?.plainText || item.name,
              active: false,
              visible: item.visible,
              ready: true,
              group: 0,
              groupIndex: 0,
              statuses,
            },
          });
        }
      }

      const hasExplicitParty = partyCandidates.some((c) => c.isPlayerCat);
      const ongoingDailyList = (
        hasExplicitParty ? partyCandidates.filter((c) => c.isPlayerCat) : partyCandidates
      ).map((c) => c.entry);

      const hash = JSON.stringify({ combatList, ongoingDailyList, nextSheets });
      if (prevHashRef.current === hash) return;
      prevHashRef.current = hash;

      if (currentActiveItem) {
        const now = Date.now();
        if (
          globalLastActiveId !== null &&
          globalLastActiveId !== currentActiveItem.id &&
          now - globalLastPlayTime > 500
        ) {
          globalLastPlayTime = now;
          playTurnSound();
        }
        globalLastActiveId = currentActiveItem.id;
      }

      setInitiativeItems(combatList);
      setDailyItems(ongoingDailyList);
      setSheetMap(nextSheets);
    };

    OBR.scene.items.getItems().then(handleItemsChange);
    return OBR.scene.items.onChange(handleItemsChange);
  }, [role]);

  const order = useOrder();
  const sortedTokens = sortFromOrder(initiativeItems, order);

  type UnifiedEntry =
    | { kind: "token"; countNum: number; token: InitiativeItem }
    | { kind: "event"; countNum: number; event: CombatEventEntry };

  const unifiedEntries: UnifiedEntry[] = [
    ...sortedTokens.map((token) => ({
      kind: "token" as const,
      countNum: parseFloat(token.count) || 0,
      token,
    })),
    ...combatEvents.map((event) => ({
      kind: "event" as const,
      countNum: event.count,
      event,
    })),
  ].sort((a, b) => (sortAscending ? a.countNum - b.countNum : b.countNum - a.countNum));

  // Automatically scroll sidebar so active turn stays centered in view
  const activeEntryKey = (() => {
    const active = unifiedEntries.find((e) =>
      e.kind === "token" ? e.token.active : e.event.active
    );
    if (!active) return null;
    return active.kind === "token" ? `tok-${active.token.id}` : `evt-${active.event.id}`;
  })();

  useEffect(() => {
    if (listView !== "combat" || !activeEntryKey) return;
    const el = rowRefs.current[activeEntryKey];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeEntryKey, listView]);

  const saveCombatEvents = async (nextEvents: CombatEventEntry[]) => {
    setCombatEvents(nextEvents);
    await OBR.scene.setMetadata({ [COMBAT_EVENTS_META_KEY]: nextEvents });
  };

  const removeEnvRule = async (ruleId: string, ruleLabel: string) => {
    if (role !== "GM") return;
    playClickSound();
    const next = {
      ...collabState,
      envRules: collabState.envRules.filter((r) => r.id !== ruleId && r.label !== ruleLabel),
    };
    setCollabState(next);
    await saveCollabState(next);
  };

  async function handleBatchRollSelected() {
    if (role !== "GM") return;
    playClickSound();
    const sel = await OBR.player.getSelection();
    if (!sel || sel.length === 0) {
      OBR.notification.show("請先在地圖上框選要加入先攻的棋子", "INFO").catch(() => {});
      return;
    }

    const items = await OBR.scene.items.getItems(sel);
    const targets = items.filter(
      (i) => isImage(i) && (i.layer === "CHARACTER" || i.layer === "MOUNT")
    );
    if (targets.length === 0) return;

    const sharedRolls: Record<string, number> = {};
    await OBR.scene.items.updateItems(targets, (draftItems) => {
      for (const item of draftItems) {
        const snap = extractCharacterSnapshot(item);
        const key = (item as any).text?.plainText || item.name || item.id;
        let rolledTotal: number;
        if (groupRollMode) {
          if (sharedRolls[key] === undefined) {
            sharedRolls[key] = rollD20WithBonus(snap.initiativeBonus).total;
          }
          rolledTotal = sharedRolls[key];
        } else {
          rolledTotal = rollD20WithBonus(snap.initiativeBonus).total;
        }
        const existing = (item.metadata[getPluginId("metadata")] as Record<string, any>) || {};
        item.metadata[getPluginId("metadata")] = {
          active: false,
          ready: true,
          group: 1,
          groupIndex: -1,
          ...existing,
          count: String(rolledTotal),
        };
      }
    });

    setListView("combat");
    OBR.notification.show(`已將 ${targets.length} 個單位擲先攻並加入清單`, "SUCCESS").catch(() => {});
  }

  function handleClearInitiative() {
    if (role === "PLAYER") return;
    playClickSound();
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }

    OBR.scene.items.getItems().then((items) => {
      const updates = items.filter((i) => i.metadata[getPluginId("metadata")]);
      OBR.scene.items.updateItems(updates, (itemsToUpdate) => {
        for (const i of itemsToUpdate) {
          const meta = i.metadata[getPluginId("metadata")] as any;
          const preservedStatuses: TokenStatus[] = Array.isArray(meta?.statuses)
            ? meta.statuses
                .filter((s: TokenStatus) => s.duration < 0 || s.unit === "minute")
                .map(cleanTokenStatus)
            : [];
          if (preservedStatuses.length > 0) {
            i.metadata[getPluginId("metadata")] = { statuses: preservedStatuses };
          } else {
            delete i.metadata[getPluginId("metadata")];
          }
        }
      });
    });
    saveCombatEvents([]);
    updateRoundCount(1, setRoundCount);
    removeLabel();
    setUndoStack([]);
    setConfirmClear(false);
    setMenuAnchorEl(null);
    OBR.notification.show(`戰鬥結束，共進行 ${roundCount} 輪，已保留長效狀態`, "INFO").catch(() => {});
  }

  function applyTurnTransition(targetIndex: number, shouldDecrement: boolean) {
    if (unifiedEntries.length === 0) return;

    // Record pre-transition snapshot so accidental turn skips can be undone
    const snapshot: TurnSnapshot = {
      roundCount,
      events: combatEvents.map((e) => ({ ...e })),
      tokens: sortedTokens.map((t) => ({
        id: t.id,
        active: t.active,
        statuses: (t.statuses || []).map((s) => ({ ...s })),
      })),
    };
    setUndoStack((prev) => [...prev.slice(-2), snapshot]);

    const safeIdx = ((targetIndex % unifiedEntries.length) + unifiedEntries.length) % unifiedEntries.length;
    const target = unifiedEntries[safeIdx];
    const now = Date.now();

    const nextEvents = combatEvents
      .map((ev) => {
        const nextDur = shouldDecrement && ev.duration > 0 ? ev.duration - 1 : ev.duration;
        const isNowActive = target.kind === "event" && target.event.id === ev.id;
        const updated: CombatEventEntry = {
          id: ev.id,
          name: ev.name,
          count: ev.count,
          duration: nextDur,
          active: isNowActive,
        };
        if (isNowActive) {
          updated.lastActiveTime = now;
        } else if (ev.lastActiveTime !== undefined) {
          updated.lastActiveTime = ev.lastActiveTime;
        }
        return updated;
      })
      .filter((ev) => ev.duration !== 0);

    saveCombatEvents(nextEvents);

    const activeTokenId = target.kind === "token" ? target.token.id : null;
    if (activeTokenId) {
      if (selectActiveItem === 1 && role === "GM") selectItem(activeTokenId);
      if (selectActiveItem === 2) labelItem(activeTokenId);
    }

    OBR.scene.items.updateItems(
      sortedTokens.map((t) => t.id),
      (items) => {
        for (const item of items) {
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            const isNowActive = item.id === activeTokenId;
            metadata.active = isNowActive;
            if (isNowActive) {
              metadata.lastActiveTime = now;
              metadata.turnEconomy = { ...DEFAULT_TURN_ECONOMY };
            }
            if (shouldDecrement && Array.isArray(metadata.statuses)) {
              metadata.statuses = metadata.statuses
                .map((status) =>
                  (status.unit || "round") === "round" && status.duration > 0
                    ? { ...status, duration: status.duration - 1 }
                    : status
                )
                .filter((status) => status.duration !== 0)
                .map(cleanTokenStatus);
            }
          }
        }
      }
    );
  }

  async function handleUndoTurnTransition() {
    if (role !== "GM" || undoStack.length === 0) return;
    playClickSound();
    const snap = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    updateRoundCount(snap.roundCount, setRoundCount);
    broadcastRoundChangeEventMessage(snap.roundCount);
    await saveCombatEvents(snap.events);

    const tokenIds = snap.tokens.map((t) => t.id);
    if (tokenIds.length > 0) {
      await OBR.scene.items.updateItems(tokenIds, (items) => {
        for (const item of items) {
          const saved = snap.tokens.find((t) => t.id === item.id);
          const meta = item.metadata[getPluginId("metadata")];
          if (saved && isMetadata(meta)) {
            meta.active = saved.active;
            meta.statuses = saved.statuses.map(cleanTokenStatus);
            if (saved.active) {
              meta.lastActiveTime = Date.now();
            }
          }
        }
      });
    }

    OBR.notification.show(`已復原至第 ${snap.roundCount} 輪前一步狀態`, "INFO").catch(() => {});
  }

  async function handleToggleMapBadges() {
    if (role !== "GM") return;
    playClickSound();
    const nextState: RoomCollabState = {
      ...collabState,
      showMapBadges: !collabState.showMapBadges,
    };
    setCollabState(nextState);
    await saveCollabState(nextState);
  }

  function handleResetInitiative() {
    if (role === "PLAYER") return;
    playClickSound();
    applyTurnTransition(0, false);
  }

  function handleSortClick() {
    if (role === "PLAYER") return;
    playClickSound();
    sortList(initiativeItems, sortAscending);
    applyTurnTransition(0, false);
  }

  function handleDirectionClick(next = true) {
    if (role === "PLAYER" || unifiedEntries.length === 0) return;
    playClickSound();
    const curIndex = unifiedEntries.findIndex((entry) =>
      entry.kind === "token" ? entry.token.active : entry.event.active
    );
    let newIndex = (curIndex === -1 ? 0 : curIndex) + (next ? 1 : -1);
    let shouldDecrement = false;

    if (newIndex < 0) {
      newIndex = unifiedEntries.length - 1;
      if (roundCount > 1 && advancedControls && displayRound) {
        const nextRound = roundCount - 1;
        updateRoundCount(nextRound, setRoundCount);
        broadcastRoundChangeEventMessage(nextRound);
      }
    } else if (newIndex >= unifiedEntries.length) {
      newIndex = 0;
      shouldDecrement = true;
      if (advancedControls && displayRound) {
        const nextRound = roundCount + 1;
        updateRoundCount(nextRound, setRoundCount);
        broadcastRoundChangeEventMessage(nextRound);
      } else {
        broadcastRoundChangeEventMessage(null);
      }
    }

    applyTurnTransition(newIndex, shouldDecrement);
  }

  function handleInitiativeCountChange(id: string, newCount: string) {
    if (role === "PLAYER") return;
    setInitiativeItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, count: newCount } : item))
    );
    OBR.scene.items.updateItems([id], (items) => {
      for (const item of items) {
        const metadata = item.metadata[getPluginId("metadata")];
        if (isMetadata(metadata)) metadata.count = newCount;
      }
    });
  }

  function handleAddCombatEvent() {
    if (role !== "GM" || !eventNameDraft.trim()) return;
    playClickSound();
    const newEvt: CombatEventEntry = {
      id: Date.now().toString(36),
      name: eventNameDraft.trim(),
      count: eventCountDraft,
      duration: eventDurDraft,
      active: false,
    };
    saveCombatEvents([...combatEvents, newEvt]);
    setEventModalOpen(false);
    setEventNameDraft("巢穴動作");
  }

  function showTipToast() {
    playClickSound();
    unlockTurnAudio();
    setMenuAnchorEl(null);
    if (tipTimeoutRef.current) clearTimeout(tipTimeoutRef.current);

    OBR.popover
      .open({
        id: getPluginId("tip-toast"),
        url: `/src/action/action.html?tip=true&t=${Date.now()}`,
        height: 165,
        width: 390,
        disableClickAway: true,
        anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
        transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      })
      .catch(() => {});

    tipTimeoutRef.current = setTimeout(() => {
      OBR.popover.close(getPluginId("tip-toast")).catch(() => {});
    }, 15000);
  }

  const themeIsDark = useTheme().palette.mode === "dark";
  const showingDaily = listView === "daily";

  return (
    <Box sx={{ position: "relative", height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Single compact toolbar */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 1.5, pb: 0.75, borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
      >
        <Chip
          size="small"
          label={showingDaily ? "日常小隊" : "戰鬥"}
          onClick={() => {
            playClickSound();
            setListView((p) => (p === "combat" ? "daily" : "combat"));
          }}
          sx={{
            height: 24,
            fontSize: 11,
            fontWeight: 900,
            bgcolor: showingDaily ? "rgba(52,211,153,0.22)" : "rgba(187,153,255,0.22)",
            color: showingDaily ? "#34d399" : "#bb99ff",
            "&:hover": {
              bgcolor: showingDaily ? "rgba(52,211,153,0.34)" : "rgba(187,153,255,0.34)",
            },
            flexShrink: 0,
          }}
        />

        <Stack direction="row" alignItems="center" spacing={0.25} sx={{ flexShrink: 0 }}>
          {role === "GM" && (
            <>
              {undoStack.length > 0 && (
                <FloatingHoverCard
                  cardWidth={155}
                  content={`復原上一步切回合與狀態，可還原 ${undoStack.length} 步`}
                >
                  <IconButton
                    size="small"
                    onClick={handleUndoTurnTransition}
                    sx={{ color: "#34d399", "&:hover": { bgcolor: "rgba(52,211,153,0.16)" } }}
                  >
                    <UndoRoundedIcon fontSize="small" />
                  </IconButton>
                </FloatingHoverCard>
              )}

              <FloatingHoverCard
                cardWidth={170}
                content={`框選地圖棋子一鍵擲先攻，目前模式：${groupRollMode ? "同組共用" : "各自擲骰"}`}
              >
                <IconButton
                  size="small"
                  onClick={handleBatchRollSelected}
                  sx={{ color: "#bb99ff", "&:hover": { bgcolor: "rgba(187,153,255,0.16)" } }}
                >
                  <CasinoRoundedIcon fontSize="small" />
                </IconButton>
              </FloatingHoverCard>

              <FloatingHoverCard cardWidth={130} content="新增巢穴與環境事件">
                <IconButton
                  size="small"
                  onClick={() => {
                    playClickSound();
                    setEventModalOpen(true);
                  }}
                  sx={{ color: "#fbbf24", "&:hover": { bgcolor: "rgba(251,191,36,0.16)" } }}
                >
                  <BoltRoundedIcon fontSize="small" />
                </IconButton>
              </FloatingHoverCard>

              <SettingsButton />

              <FloatingHoverCard cardWidth={120} content="排序並回到首位">
                <IconButton size="small" onClick={handleSortClick} sx={{ "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>
                  <Icon>
                    {sortAscending ? (
                      <SortAscendingIcon darkMode={themeIsDark} />
                    ) : (
                      <SortDescendingIcon darkMode={themeIsDark} />
                    )}
                  </Icon>
                </IconButton>
              </FloatingHoverCard>
            </>
          )}

          <IconButton
            size="small"
            onClick={(e) => {
              playClickSound();
              setMenuAnchorEl(e.currentTarget);
            }}
            sx={{ color: "rgba(255,255,255,0.78)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}
          >
            <MoreVertRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      {/* Dedicated transparent wrapping row for all active environment icons */}
      {collabState.envRules.length > 0 && (
        <Stack
          direction="row"
          spacing={0.6}
          flexWrap="wrap"
          useFlexGap
          sx={{
            px: 1.5,
            py: 0.75,
            borderBottom: "1px solid rgba(255,255,255,0.07)",
            flexShrink: 0,
          }}
        >
          {collabState.envRules.map((rule) => {
            const color =
              rule.tone === "danger"
                ? "#fb7185"
                : rule.tone === "warn"
                ? "#fbbf24"
                : rule.tone === "buff"
                ? "#34d399"
                : "#38bdf8";
            return (
              <FloatingHoverCard
                key={`${rule.id}-${rule.label}`}
                cardWidth={210}
                content={
                  <Box>
                    <Typography sx={{ fontSize: 12, fontWeight: 900, color }}>{rule.label}</Typography>
                    <Typography sx={{ fontSize: 11, color: "#cbd5e1", mt: 0.25 }}>
                      {rule.detail || "場景環境效果作用中"}
                    </Typography>
                    {role === "GM" && (
                      <Typography sx={{ fontSize: 10, color: "#fda4af", mt: 0.5, fontWeight: "bold" }}>
                        點擊此圖標可立即關閉
                      </Typography>
                    )}
                  </Box>
                }
              >
                <Box
                  onClick={() => removeEnvRule(rule.id, rule.label)}
                  sx={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: role === "GM" ? "pointer" : "default",
                    bgcolor: `${color}24`,
                    border: `1px solid ${color}60`,
                    color,
                    transition: "all 0.14s",
                    "&:hover":
                      role === "GM"
                        ? { bgcolor: "rgba(244,63,94,0.35)", borderColor: "#fb7185", color: "#fda4af" }
                        : {},
                  }}
                >
                  <EnvIcon iconKey={rule.iconKey} size={15} />
                </Box>
              </FloatingHoverCard>
            );
          })}
        </Stack>
      )}

      {/* Overflow settings popover */}
      <Popover
        open={Boolean(menuAnchorEl)}
        anchorEl={menuAnchorEl}
        onClose={() => {
          setMenuAnchorEl(null);
          setConfirmClear(false);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        PaperProps={{
          sx: {
            bgcolor: "#25293e",
            color: "white",
            borderRadius: 3,
            border: "1px solid rgba(255,255,255,0.12)",
            p: 0.75,
            minWidth: 185,
            boxShadow: 12,
          },
        }}
      >
        <Stack spacing={0.4}>
          <Button
            size="small"
            fullWidth
            startIcon={autoFollow ? <VideocamRoundedIcon fontSize="small" /> : <VideocamOffRoundedIcon fontSize="small" />}
            onClick={() => {
              playClickSound();
              const next = !autoFollow;
              setAutoFollow(next);
              setCameraAutoFollow(next);
            }}
            sx={{
              justifyContent: "flex-start",
              borderRadius: 2,
              fontSize: 12,
              fontWeight: "bold",
              color: autoFollow ? "#bb99ff" : "rgba(255,255,255,0.55)",
              "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
            }}
          >
            鏡頭跟隨：{autoFollow ? "開" : "關"}
          </Button>

          <Button
            size="small"
            fullWidth
            startIcon={muted ? <VolumeOffRoundedIcon fontSize="small" /> : <VolumeUpRoundedIcon fontSize="small" />}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundMuted(next);
              if (!next) playClickSound();
            }}
            sx={{
              justifyContent: "flex-start",
              borderRadius: 2,
              fontSize: 12,
              fontWeight: "bold",
              color: muted ? "rgba(255,255,255,0.55)" : "#7dd3fc",
              "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
            }}
          >
            介面音效：{muted ? "靜音" : "開啟"}
          </Button>

          <Button
            size="small"
            fullWidth
            startIcon={<TipsAndUpdatesRoundedIcon fontSize="small" />}
            onClick={showTipToast}
            sx={{
              justifyContent: "flex-start",
              borderRadius: 2,
              fontSize: 12,
              fontWeight: "bold",
              color: "#fcd34d",
              "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
            }}
          >
            冒險小提示
          </Button>

          {role === "GM" && (
            <>
              <Divider sx={{ borderColor: "rgba(255,255,255,0.08)", my: 0.4 }} />
              <Button
                size="small"
                fullWidth
                startIcon={<LensBlurRoundedIcon fontSize="small" />}
                onClick={handleToggleMapBadges}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 2,
                  fontSize: 12,
                  fontWeight: "bold",
                  color: collabState.showMapBadges ? "#34d399" : "rgba(255,255,255,0.68)",
                  "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
                }}
              >
                地圖狀態圓點：{collabState.showMapBadges ? "開" : "關"}
              </Button>

              <Button
                size="small"
                fullWidth
                startIcon={<GroupsRoundedIcon fontSize="small" />}
                onClick={() => {
                  playClickSound();
                  setGroupRollMode((p) => !p);
                }}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 2,
                  fontSize: 12,
                  fontWeight: "bold",
                  color: groupRollMode ? "#fcd34d" : "rgba(255,255,255,0.78)",
                  "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
                }}
              >
                批次模式：{groupRollMode ? "同組共用" : "各自擲骰"}
              </Button>

              <Button
                size="small"
                fullWidth
                startIcon={<DeleteSweepRoundedIcon fontSize="small" />}
                onClick={handleClearInitiative}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 2,
                  fontSize: 12,
                  fontWeight: "bold",
                  color: confirmClear ? "#fbbf24" : "#fb7185",
                  bgcolor: confirmClear ? "rgba(251,191,36,0.16)" : "transparent",
                  "&:hover": { bgcolor: "rgba(244,63,94,0.16)" },
                }}
              >
                {confirmClear ? "再點一次結束戰鬥" : "結束戰鬥並清空"}
              </Button>
            </>
          )}
        </Stack>
      </Popover>

      {/* Auto-scrolling character list */}
      <Box sx={{ flex: 1, overflowY: "auto", pt: 0.9 }}>
        <HeightMonitor
          onChange={(height) => {
            const extraChrome =
              112 +
              (collabState.envRules.length > 0 ? 40 : 0) +
              (!showingDaily && advancedControls ? 58 : 0);
            const calculatedHeight = Math.min(680, Math.max(250, extraChrome + height));
            OBR.action.setHeight(calculatedHeight);
          }}
        >
          {showingDaily ? (
            dailyItems.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.4)", py: 6 }}>
                場景中尚未偵測到冒險小隊角色
              </Typography>
            ) : (
              <List disablePadding>
                {dailyItems.map((item) => (
                  <InitiativeListItem
                    key={item.id}
                    item={item}
                    sheetInfo={sheetMap[item.id]}
                    customStatuses={customStatuses}
                    isBoundCharacter={boundTokenId === item.id}
                    isDailyRow={true}
                    showHidden={role === "GM"}
                    selected={selection.includes(item.id)}
                    role={role}
                  />
                ))}
              </List>
            )
          ) : unifiedEntries.length === 0 ? (
            <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.4)", py: 6 }}>
              框選地圖棋子點選上方骰子即刻開戰
            </Typography>
          ) : (
            <List disablePadding>
              {unifiedEntries.map((entry) => {
                if (entry.kind === "event") {
                  const ev = entry.event;
                  const rowKey = `evt-${ev.id}`;
                  return (
                    <Box
                      key={rowKey}
                      ref={(el: HTMLDivElement | null) => {
                        rowRefs.current[rowKey] = el;
                      }}
                      sx={{
                        mx: 1.25,
                        mb: 0.75,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        px: 1.4,
                        py: 0.85,
                        borderRadius: 3,
                        bgcolor: ev.active ? "rgba(251,191,36,0.2)" : "rgba(251,191,36,0.08)",
                        border: ev.active ? "1.5px solid #fbbf24" : "1px solid rgba(251,191,36,0.32)",
                      }}
                    >
                      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
                        <BoltRoundedIcon sx={{ fontSize: 17, color: "#fbbf24" }} />
                        <Typography sx={{ fontSize: 13, fontWeight: "bold", color: "#fde68a" }} noWrap>
                          {ev.name}
                        </Typography>
                        <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.55)", flexShrink: 0 }}>
                          {ev.duration < 0 ? "每輪" : `${ev.duration}輪`}
                        </Typography>
                      </Stack>
                      <Stack direction="row" alignItems="center" spacing={0.5}>
                        <Typography sx={{ fontSize: 14, fontWeight: 900, fontFamily: "monospace", color: "#fcd34d" }}>
                          {ev.count}
                        </Typography>
                        {role === "GM" && (
                          <IconButton
                            size="small"
                            onClick={() => {
                              playClickSound();
                              saveCombatEvents(combatEvents.filter((x) => x.id !== ev.id));
                            }}
                            sx={{ p: 0.25, color: "rgba(255,255,255,0.45)", "&:hover": { color: "#f87171" } }}
                          >
                            <CloseIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                        )}
                      </Stack>
                    </Box>
                  );
                }

                const item = entry.token;
                const rowKey = `tok-${item.id}`;
                return (
                  <div
                    key={rowKey}
                    ref={(el) => {
                      rowRefs.current[rowKey] = el;
                    }}
                  >
                    <InitiativeListItem
                      item={item}
                      sheetInfo={sheetMap[item.id]}
                      customStatuses={customStatuses}
                      isBoundCharacter={boundTokenId === item.id}
                      onCountChange={(newCount) => handleInitiativeCountChange(item.id, newCount)}
                      showHidden={role === "GM"}
                      selected={selection.includes(item.id)}
                      role={role}
                    />
                  </div>
                );
              })}
            </List>
          )}
        </HeightMonitor>
      </Box>

      {/* Bottom round controller */}
      {!showingDaily && advancedControls && (
        <Box sx={{ p: 1, display: "flex", justifyContent: "center", borderTop: "1px solid rgba(255,255,255,0.06)", flexShrink: 0 }}>
          <Box
            sx={{
              outline: 1,
              outlineStyle: "solid",
              outlineColor: "rgba(255,255,255,0.12)",
              bgcolor: "rgba(0,0,0,0.22)",
              borderRadius: 9999,
              display: "inline-flex",
            }}
          >
            <IconButton
              aria-label="previous"
              onClick={() => handleDirectionClick(false)}
              disabled={role === "PLAYER" || unifiedEntries.length === 0}
            >
              <SkipPreviousRoundedIcon />
            </IconButton>
            {displayRound && (
              <RoundControl
                playerRole={role}
                roundCount={roundCount}
                setRoundCount={setRoundCount}
                disableNotifications={disableNotifications}
                onResetInitiative={handleResetInitiative}
              />
            )}
            <IconButton
              aria-label="next"
              onClick={() => handleDirectionClick(true)}
              disabled={role === "PLAYER" || unifiedEntries.length === 0}
            >
              <SkipNextRounded />
            </IconButton>
          </Box>
        </Box>
      )}

      {/* Lair event creation modal */}
      {role === "GM" && eventModalOpen && (
        <Box
          onClick={() => setEventModalOpen(false)}
          sx={{
            position: "fixed",
            inset: 0,
            zIndex: 120,
            bgcolor: "rgba(15, 18, 30, 0.78)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
          }}
        >
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{
              width: "100%",
              maxWidth: 300,
              borderRadius: 4,
              bgcolor: "#262b40",
              border: "1px solid rgba(251,191,36,0.35)",
              p: 2,
              boxShadow: 12,
            }}
          >
            <Stack spacing={1.5}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Stack direction="row" alignItems="center" spacing={0.75}>
                  <BoltRoundedIcon sx={{ fontSize: 18, color: "#fbbf24" }} />
                  <Typography sx={{ fontSize: 14, fontWeight: "bold", color: "white" }}>
                    巢穴與環境事件
                  </Typography>
                </Stack>
                <IconButton size="small" onClick={() => setEventModalOpen(false)} sx={{ color: "rgba(255,255,255,0.5)" }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>

              <input
                type="text"
                value={eventNameDraft}
                onChange={(e) => setEventNameDraft(e.target.value)}
                placeholder="例如：巢穴動作"
                className="w-full rounded-full bg-black/35 border border-white/15 px-3.5 py-2 text-xs font-bold text-white outline-none focus:border-amber-400"
              />

              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ bgcolor: "rgba(0,0,0,0.25)", px: 1.5, py: 0.75, borderRadius: 99 }}>
                <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "#fcd34d" }}>先攻順位</Typography>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Button size="small" onClick={() => { playClickSound(); setEventCountDraft((v) => v - 1); }} sx={{ minWidth: 26, color: "white", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>-</Button>
                  <Typography sx={{ fontSize: 13, fontWeight: 900, fontFamily: "monospace", minWidth: 24, textAlign: "center" }}>{eventCountDraft}</Typography>
                  <Button size="small" onClick={() => { playClickSound(); setEventCountDraft((v) => v + 1); }} sx={{ minWidth: 26, color: "white", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>+</Button>
                </Stack>
              </Stack>

              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ bgcolor: "rgba(0,0,0,0.25)", px: 1.5, py: 0.75, borderRadius: 99 }}>
                <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "#7dd3fc" }}>持續輪數</Typography>
                <Stack direction="row" alignItems="center" spacing={0.75}>
                  <Button
                    size="small"
                    onClick={() => {
                      playClickSound();
                      setEventDurDraft((v) => (v < 0 ? 3 : -1));
                    }}
                    sx={{
                      borderRadius: 99,
                      fontSize: 11,
                      fontWeight: "bold",
                      minWidth: 46,
                      bgcolor: "rgba(255,255,255,0.08)",
                      color: eventDurDraft < 0 ? "#34d399" : "#7dd3fc",
                      "&:hover": { bgcolor: "rgba(255,255,255,0.16)" },
                    }}
                  >
                    {eventDurDraft < 0 ? "常駐" : `${eventDurDraft} 輪`}
                  </Button>
                  {eventDurDraft > 0 && (
                    <>
                      <Button size="small" onClick={() => { playClickSound(); setEventDurDraft((v) => Math.max(1, v - 1)); }} sx={{ minWidth: 24, p: 0, color: "white" }}>-</Button>
                      <Button size="small" onClick={() => { playClickSound(); setEventDurDraft((v) => v + 1); }} sx={{ minWidth: 24, p: 0, color: "white" }}>+</Button>
                    </>
                  )}
                </Stack>
              </Stack>

              <Button
                fullWidth
                size="small"
                onClick={handleAddCombatEvent}
                disabled={!eventNameDraft.trim()}
                sx={{
                  borderRadius: 99,
                  py: 0.85,
                  bgcolor: "#fbbf24",
                  color: "#0f172a",
                  fontWeight: 900,
                  fontSize: 12,
                  "&:hover": { bgcolor: "#fcd34d" },
                }}
              >
                加入先攻列
              </Button>
            </Stack>
          </Box>
        </Box>
      )}
    </Box>
  );
}