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
import ShuffleRoundedIcon from "@mui/icons-material/ShuffleRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CloseIcon from "@mui/icons-material/Close";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import BackupRoundedIcon from "@mui/icons-material/BackupRounded";
import PersonRemoveRoundedIcon from "@mui/icons-material/PersonRemoveRounded";
import HourglassBottomRoundedIcon from "@mui/icons-material/HourglassBottomRounded";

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
  advanceTimeOnAllTokenStatuses,
  rollD20WithBonus,
} from "../helpers/characterSheetBridge";
import {
  DEFAULT_COLLAB_STATE,
  RoomCollabState,
  parseCollabState,
  saveCollabState,
  advanceCollabClock,
  openCenteredSubModal,
} from "../helpers/roomCollabStore";
import {
  COMBAT_EVENTS_META_KEY,
  CombatEventEntry,
  TurnSnapshot,
  buildUnifiedEntries,
  stepCombatTurnFromScene,
  saveManualTokenOrder,
} from "../helpers/turnEngine";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { EnvIcon } from "../components/EnvIcon";
import { BACKUP_MODAL_ID } from "../modals/BackupModal";
import { RANDOM_PICK_MODAL_ID } from "../helpers/randomPickerStore";
import {
  getSoundMuted,
  setSoundMuted,
  getSoundVolume,
  setSoundVolume,
  playClickSound,
  playTurnSound,
  unlockTurnAudio,
} from "../helpers/sound";

const CUSTOM_STATUSES_KEY = getPluginId("customStatuses");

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

  const [listView, setListView] = useState<"combat" | "daily">("daily");
  
  const [initiativeItems, setInitiativeItems] = useState<InitiativeItem[]>([]);
  const [dailyItems, setDailyItems] = useState<InitiativeItem[]>([]);
  const [sheetMap, setSheetMap] = useState<Record<string, CharacterSheetSnapshot>>({});
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [combatEvents, setCombatEvents] = useState<CombatEventEntry[]>([]);
  const [collabState, setCollabState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [roundCount, setRoundCount] = useState(1);

  const [autoFollow, setAutoFollow] = useState<boolean>(() => getCameraAutoFollow());
  const [muted, setMuted] = useState<boolean>(() => getSoundMuted());
  const [volume, setVolume] = useState<number>(() => getSoundVolume());
  const [groupRollMode, setGroupRollMode] = useState<boolean>(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [eventModalOpen, setEventModalOpen] = useState<boolean>(false);
  const [eventNameDraft, setEventNameDraft] = useState<string>("巢穴動作");
  const [eventCountDraft, setEventCountDraft] = useState<number>(20);
  const [eventDurDraft, setEventDurDraft] = useState<number>(-1);
  const [confirmClear, setConfirmClear] = useState(false);
  const [undoStack, setUndoStack] = useState<TurnSnapshot[]>([]);

  // Drag reorder state for GM manual initiative ordering
  const [draggedTokenId, setDraggedTokenId] = useState<string | null>(null);
  const [dragOverTokenId, setDragOverTokenId] = useState<string | null>(null);

  const selection = useSelection();
  const prevHashRef = useRef<string>("");
  const tipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const itemsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const initializedViewRef = useRef<boolean>(false);
  const prevCombatCountRef = useRef<number>(0);
  const prevHasActiveTurnRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (tipTimeoutRef.current) clearTimeout(tipTimeoutRef.current);
      Object.values(countTimersRef.current).forEach((t) => clearTimeout(t));
      countTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const handleSceneMetadataChange = (sceneMetadata: Metadata) => {
      setRoundCount((prev) => readNumberFromMetadata(sceneMetadata, ROUND_COUNT_METADATA_ID, prev));
      const evts = sceneMetadata[COMBAT_EVENTS_META_KEY] as CombatEventEntry[] | undefined;
      setCombatEvents(Array.isArray(evts) ? evts : []);
    };
    OBR.scene.getMetadata().then(handleSceneMetadataChange);
    return OBR.scene.onMetadataChange(handleSceneMetadataChange);
  }, []);

  useEffect(() => {
    const handleRoomMetadataChange = (roomMetadata: Metadata) => {
      setSortAscending((prev) => readBooleanFromMetadata(roomMetadata, SORT_ASCENDING_METADATA_ID, prev));
      setAdvancedControls((prev) => readBooleanFromMetadata(roomMetadata, ADVANCED_CONTROLS_METADATA_ID, prev));
      setDisplayRound((prev) => readBooleanFromMetadata(roomMetadata, DISPLAY_ROUND_METADATA_ID, prev));
      setDisableNotifications((prev) => readBooleanFromMetadata(roomMetadata, DISABLE_NOTIFICATION_METADATA_ID, prev));
      setSelectActiveItem((prev) => readNumberFromMetadata(roomMetadata, SELECT_ACTIVE_ITEM_METADATA_ID, prev));
      setCollabState(parseCollabState(roomMetadata));
      const custom = roomMetadata[CUSTOM_STATUSES_KEY] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    };
    OBR.room.getMetadata().then(handleRoomMetadataChange);
    return OBR.room.onMetadataChange(handleRoomMetadataChange);
  }, []);

  // Parse scene items with 120ms debounce so rapid map dragging stays smooth
  useEffect(() => {
    const processItems = (items: Item[]) => {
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

      const hasActiveTurn = Boolean(currentActiveItem);
      if (!initializedViewRef.current) {
        initializedViewRef.current = true;
        setListView(combatList.length > 0 && hasActiveTurn ? "combat" : "daily");
      } else {
        if (
          (prevCombatCountRef.current === 0 && combatList.length > 0) ||
          (!prevHasActiveTurnRef.current && hasActiveTurn)
        ) {
          setListView("combat");
        } else if (prevCombatCountRef.current > 0 && combatList.length === 0) {
          setListView("daily");
        }
      }
      prevCombatCountRef.current = combatList.length;
      prevHasActiveTurnRef.current = hasActiveTurn;
    };

    OBR.scene.items.getItems().then(processItems);
    const unsub = OBR.scene.items.onChange((items) => {
      if (itemsDebounceRef.current) clearTimeout(itemsDebounceRef.current);
      itemsDebounceRef.current = setTimeout(() => processItems(items), 120);
    });

    return () => {
      unsub();
      if (itemsDebounceRef.current) clearTimeout(itemsDebounceRef.current);
    };
  }, [role]);

  const order = useOrder();
  const sortedTokens = sortFromOrder(initiativeItems, order);
  const unifiedEntries = buildUnifiedEntries(sortedTokens, combatEvents, sortAscending);

  // Identify active entry and next on-deck token for player prep highlight
  const activeEntryIdx = unifiedEntries.findIndex((e) =>
    e.kind === "token" ? e.token.active : e.event.active
  );
  const activeEntryKey =
    activeEntryIdx !== -1
      ? unifiedEntries[activeEntryIdx].kind === "token"
        ? `tok-${(unifiedEntries[activeEntryIdx] as any).token.id}`
        : `evt-${(unifiedEntries[activeEntryIdx] as any).event.id}`
      : null;

  const onDeckTokenId = (() => {
    if (activeEntryIdx === -1 || unifiedEntries.length < 2) return null;
    for (let step = 1; step < unifiedEntries.length; step++) {
      const candidate = unifiedEntries[(activeEntryIdx + step) % unifiedEntries.length];
      if (candidate.kind === "token") return candidate.token.id;
    }
    return null;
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

  // One-click remove downed non-party enemies from combat list
  async function handleRemoveDownedEnemies() {
    if (role !== "GM") return;
    playClickSound();
    const downedEnemyIds = sortedTokens
      .filter((t) => {
        const snap = sheetMap[t.id];
        if (!snap?.hasSheet || snap.maxHp <= 0) return false;
        const isParty = snap.sheetPermission === "edit" || snap.sheetCategory === "player";
        return !isParty && snap.hp <= 0;
      })
      .map((t) => t.id);

    setMenuAnchorEl(null);
    if (downedEnemyIds.length === 0) {
      OBR.notification.show("目前先攻列中沒有血量歸零的敵人", "INFO").catch(() => {});
      return;
    }

    await OBR.scene.items.updateItems(downedEnemyIds, (items) => {
      for (const i of items) {
        delete i.metadata[getPluginId("metadata")];
      }
    });
    OBR.notification.show(`已移出 ${downedEnemyIds.length} 個倒下敵人`, "SUCCESS").catch(() => {});
  }

  // End combat, preserve long-term statuses, and seamlessly advance world clock minutes
  async function handleClearInitiative() {
    if (role === "PLAYER") return;
    playClickSound();
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }

    const combatMinutes = roundCount > 1 ? Math.max(1, Math.ceil((roundCount * 6) / 60)) : 0;

    const items = await OBR.scene.items.getItems();
    const updates = items.filter((i) => i.metadata[getPluginId("metadata")]);
    await OBR.scene.items.updateItems(updates, (itemsToUpdate) => {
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

    if (combatMinutes > 0) {
      const { nextState } = advanceCollabClock(collabState, combatMinutes);
      setCollabState(nextState);
      await saveCollabState(nextState);
      await advanceTimeOnAllTokenStatuses(combatMinutes);
    }


    await saveCombatEvents([]);
    updateRoundCount(1, setRoundCount);
    removeLabel();
    setUndoStack([]);
    setConfirmClear(false);
    setMenuAnchorEl(null);
    OBR.notification
      .show(
        combatMinutes > 0
          ? `戰鬥結束，共 ${roundCount} 輪，已保留長效狀態並推進 ${combatMinutes} 分鐘`
          : `戰鬥結束，已保留長效狀態`,
        "INFO"
      )
      .catch(() => {});
  }

  async function handleDirectionClick(next = true) {
    if (role === "PLAYER" || unifiedEntries.length === 0) return;
    playClickSound();
    const snap = await stepCombatTurnFromScene(next, setRoundCount);
    if (snap) {
      setUndoStack((prev) => [...prev.slice(-2), snap]);
    }
  }

  async function handleJumpToFirst() {
    if (role === "PLAYER" || unifiedEntries.length === 0) return;
    const first = unifiedEntries[0];
    const now = Date.now();
    const activeTokenId = first.kind === "token" ? first.token.id : null;

    if (activeTokenId) {
      if (selectActiveItem === 1) selectItem(activeTokenId);
      if (selectActiveItem === 2) labelItem(activeTokenId);
    }

    const nextEvents = combatEvents.map((ev) => {
      const isNowActive = first.kind === "event" && first.event.id === ev.id;
      const updated: CombatEventEntry = {
        id: ev.id,
        name: ev.name,
        count: ev.count,
        duration: ev.duration,
        active: isNowActive,
      };
      if (isNowActive) updated.lastActiveTime = now;
      else if (ev.lastActiveTime !== undefined) updated.lastActiveTime = ev.lastActiveTime;
      return updated;
    });
    await saveCombatEvents(nextEvents);

    if (sortedTokens.length > 0) {
      await OBR.scene.items.updateItems(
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
            }
          }
        }
      );
    }
  }

  function handleResetInitiative() {
    if (role === "PLAYER") return;
    playClickSound();
    handleJumpToFirst();
  }

  function handleSortClick() {
    if (role === "PLAYER") return;
    playClickSound();
    sortList(initiativeItems, sortAscending);
    handleJumpToFirst();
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

  async function handleToggleStatusTickMode() {
    if (role !== "GM") return;
    playClickSound();
    const nextState: RoomCollabState = {
      ...collabState,
      perTurnStatusTick: !collabState.perTurnStatusTick,
    };
    setCollabState(nextState);
    await saveCollabState(nextState);
  }

  async function handleDropReorderTokens(fromId: string, toId: string) {
    if (role !== "GM" || fromId === toId) return;
    const ids = sortedTokens.map((t) => t.id);
    const fromIdx = ids.indexOf(fromId);
    const toIdx = ids.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    playClickSound();
    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    await saveManualTokenOrder(nextIds);
  }

  function handleInitiativeCountChange(id: string, newCount: string) {
    if (role === "PLAYER") return;
    setInitiativeItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, count: newCount } : item))
    );
    if (countTimersRef.current[id]) clearTimeout(countTimersRef.current[id]);
    countTimersRef.current[id] = setTimeout(() => {
      delete countTimersRef.current[id];
      OBR.scene.items.updateItems([id], (items) => {
        for (const item of items) {
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) metadata.count = newCount;
        }
      });
    }, 240);
  }
  async function handleInitiativeCountCommit(id: string, finalCount: string) {
    if (role === "PLAYER") return;
    if (countTimersRef.current[id]) {
      clearTimeout(countTimersRef.current[id]);
      delete countTimersRef.current[id];
    }
    await OBR.scene.items.updateItems([id], (items) => {
      for (const item of items) {
        const metadata = item.metadata[getPluginId("metadata")];
        if (isMetadata(metadata)) metadata.count = finalCount;
      }
    });
    const newVal = parseFloat(finalCount) || 0;
    const others = sortedTokens.filter((t) => t.id !== id);
    const insertIdx = others.findIndex((t) => {
      const otherVal = parseFloat(t.count) || 0;
      return sortAscending ? otherVal > newVal : otherVal < newVal;
    });
    const nextIds = others.map((t) => t.id);
    if (insertIdx === -1) nextIds.push(id);
    else nextIds.splice(insertIdx, 0, id);
    await saveManualTokenOrder(nextIds);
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
          label={showingDaily ? "日常" : "戰鬥"}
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

              <FloatingHoverCard cardWidth={145} content="從玩家小隊隨機抽取成員">
                <IconButton
                  size="small"
                  onClick={() => {
                    playClickSound();
                    openCenteredSubModal(RANDOM_PICK_MODAL_ID, "randompicker=true", 420, 460);
                  }}
                  sx={{ color: "#38bdf8", "&:hover": { bgcolor: "rgba(56,189,248,0.16)" } }}
                >
                  <ShuffleRoundedIcon fontSize="small" />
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

              <FloatingHoverCard cardWidth={120} content="依先攻排序並回到首位">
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
            bgcolor: themeIsDark ? "#25293e" : "#ffffff",
            color: themeIsDark ? "white" : "#0f172a",
            borderRadius: 3,
            border: themeIsDark ? "1px solid rgba(255,255,255,0.12)" : "1px solid rgba(15,23,42,0.12)",
            p: 1,
            minWidth: 225,
            boxShadow: 12,
          },
        }}
      >
        <Stack spacing={0.5}>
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
              color: autoFollow ? "#bb99ff" : themeIsDark ? "rgba(255,255,255,0.55)" : "rgba(15,23,42,0.55)",
              "&:hover": { bgcolor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)" },
            }}
          >
            鏡頭跟隨：{autoFollow ? "開" : "關"}
          </Button>

          {/* Compact independent volume slider */}
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.75}
            sx={{
              px: 1,
              py: 0.4,
              borderRadius: 2,
              bgcolor: themeIsDark ? "rgba(0,0,0,0.2)" : "rgba(15,23,42,0.04)",
            }}
          >
            <IconButton
              size="small"
              onClick={() => {
                const nextMuted = !muted;
                setMuted(nextMuted);
                setSoundMuted(nextMuted);
                if (!nextMuted && volume <= 0) {
                  setVolume(0.7);
                  setSoundVolume(0.7);
                }
                if (!nextMuted) playClickSound();
              }}
              sx={{ p: 0.25, color: muted ? "rgba(148,163,184,0.6)" : "#38bdf8" }}
            >
              {muted ? <VolumeOffRoundedIcon fontSize="small" /> : <VolumeUpRoundedIcon fontSize="small" />}
            </IconButton>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={muted ? 0 : volume}
              onChange={(e) => {
                const nextVal = parseFloat(e.target.value);
                setVolume(nextVal);
                setSoundVolume(nextVal);
                setMuted(nextVal <= 0);
                setSoundMuted(nextVal <= 0);
              }}
              onMouseUp={() => playClickSound()}
              className="flex-1 accent-[#bb99ff] cursor-pointer h-1"
            />
            <Typography sx={{ fontSize: 10, fontFamily: "monospace", fontWeight: "bold", width: 28, textAlign: "right" }}>
              {muted ? "0%" : `${Math.round(volume * 100)}%`}
            </Typography>
          </Stack>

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
              color: themeIsDark ? "#fcd34d" : "#d97706",
              "&:hover": { bgcolor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)" },
            }}
          >
            冒險小提示
          </Button>

          {role === "GM" && (
            <>
              <Divider sx={{ borderColor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.1)", my: 0.4 }} />

              <Button
                size="small"
                fullWidth
                startIcon={<HourglassBottomRoundedIcon fontSize="small" />}
                onClick={handleToggleStatusTickMode}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 2,
                  fontSize: 12,
                  fontWeight: "bold",
                  color: collabState.perTurnStatusTick ? "#34d399" : "#93c5fd",
                  "&:hover": { bgcolor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)" },
                }}
              >
                狀態扣除：{collabState.perTurnStatusTick ? "個人回合結束" : "整輪結束"}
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
                  color: groupRollMode ? "#fcd34d" : themeIsDark ? "rgba(255,255,255,0.78)" : "#334155",
                  "&:hover": { bgcolor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)" },
                }}
              >
                批次模式：{groupRollMode ? "同組共用" : "各自擲骰"}
              </Button>

              <Button
                size="small"
                fullWidth
                startIcon={<PersonRemoveRoundedIcon fontSize="small" />}
                onClick={handleRemoveDownedEnemies}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 2,
                  fontSize: 12,
                  fontWeight: "bold",
                  color: "#fb923c",
                  "&:hover": { bgcolor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)" },
                }}
              >
                移出已倒下敵人
              </Button>

              <Button
                size="small"
                fullWidth
                startIcon={<BackupRoundedIcon fontSize="small" />}
                onClick={() => {
                  playClickSound();
                  setMenuAnchorEl(null);
                  openCenteredSubModal(BACKUP_MODAL_ID, "backup=true", 540, 520);
                }}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 2,
                  fontSize: 12,
                  fontWeight: "bold",
                  color: "#38bdf8",
                  "&:hover": { bgcolor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)" },
                }}
              >
                備份與還原中心
              </Button>

              <Divider sx={{ borderColor: themeIsDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.1)", my: 0.4 }} />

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

      {/* Auto-scrolling and drag-sortable character list */}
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
              框選地圖棋子點選上方骰子即刻進入先攻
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
                const isMeOnDeck = Boolean(boundTokenId && boundTokenId === item.id && onDeckTokenId === item.id);

                return (
                  <div
                    key={rowKey}
                    ref={(el) => {
                      rowRefs.current[rowKey] = el;
                    }}
                    draggable={role === "GM"}
                    onDragStart={(e) => {
                      if (role !== "GM") return;
                      setDraggedTokenId(item.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", item.id);
                    }}
                    onDragOver={(e) => {
                      if (role !== "GM" || !draggedTokenId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverTokenId !== item.id) setDragOverTokenId(item.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTokenId === item.id) setDragOverTokenId(null);
                    }}
                    onDrop={(e) => {
                      if (role !== "GM") return;
                      e.preventDefault();
                      const fromId = draggedTokenId;
                      setDraggedTokenId(null);
                      setDragOverTokenId(null);
                      if (fromId && fromId !== item.id) {
                        handleDropReorderTokens(fromId, item.id);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedTokenId(null);
                      setDragOverTokenId(null);
                    }}
                  >
                    <InitiativeListItem
                      item={item}
                      sheetInfo={sheetMap[item.id]}
                      customStatuses={customStatuses}
                      isBoundCharacter={boundTokenId === item.id}
                      isOnDeck={isMeOnDeck}
                      isDragging={draggedTokenId === item.id}
                      isDropTarget={dragOverTokenId === item.id && draggedTokenId !== null && draggedTokenId !== item.id}
                      onCountChange={(newCount) => handleInitiativeCountChange(item.id, newCount)}
                      onCountCommit={(finalCount) => handleInitiativeCountCommit(item.id, finalCount)}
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