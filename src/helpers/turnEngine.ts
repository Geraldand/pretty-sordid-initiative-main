import OBR, { isImage, Metadata } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";
import { isPlainObject } from "./isPlainObject";
import { sortFromOrder } from "../classicInitiative/sceneOrder";
import { InitiativeItem, TokenStatus, cleanTokenStatus } from "../components/InitiativeItem";
import {
  DEFAULT_TURN_ECONOMY,
  TurnEconomyState,
  StatusExpiryEntry,
  broadcastStatusExpiryEvents,
} from "./characterSheetBridge";
import { parseCollabState } from "./roomCollabStore";
import { labelItem, selectItem } from "./findItem";
import {
  ADVANCED_CONTROLS_METADATA_ID,
  DISPLAY_ROUND_METADATA_ID,
  ROUND_COUNT_METADATA_ID,
  SELECT_ACTIVE_ITEM_METADATA_ID,
  SORT_ASCENDING_METADATA_ID,
  readBooleanFromMetadata,
  readNumberFromMetadata,
  updateRoundCount,
} from "./metadataHelpers";
import { broadcastRoundChangeEventMessage } from "./broadcastRoundImplementation";

export const COMBAT_EVENTS_META_KEY = getPluginId("combatEvents");

export interface CombatEventEntry {
  id: string;
  name: string;
  count: number;
  duration: number;
  active: boolean;
  lastActiveTime?: number;
}

export interface TurnSnapshot {
  roundCount: number;
  events: CombatEventEntry[];
  tokens: Array<{
    id: string;
    active: boolean;
    statuses: TokenStatus[];
  }>;
}

export type UnifiedTurnEntry =
  | { kind: "token"; countNum: number; token: InitiativeItem }
  | { kind: "event"; countNum: number; event: CombatEventEntry };

interface InitiativeMeta {
  count: string;
  active: boolean;
  statuses?: TokenStatus[];
  lastActiveTime?: number;
  turnEconomy?: TurnEconomyState;
}

function isInitMeta(metadata: unknown): metadata is InitiativeMeta {
  return (
    isPlainObject(metadata) &&
    typeof metadata.count === "string" &&
    typeof metadata.active === "boolean"
  );
}

// Merge ordered tokens with lair events while strictly preserving manual token drag order
export function buildUnifiedEntries(
  orderedTokens: InitiativeItem[],
  combatEvents: CombatEventEntry[],
  sortAscending: boolean
): UnifiedTurnEntry[] {
  const result: UnifiedTurnEntry[] = orderedTokens.map((token) => ({
    kind: "token",
    countNum: parseFloat(token.count) || 0,
    token,
  }));

  if (combatEvents.length === 0) return result;

  const sortedEvents = [...combatEvents].sort((a, b) =>
    sortAscending ? a.count - b.count : b.count - a.count
  );

  for (const event of sortedEvents) {
    const insertIdx = result.findIndex((entry) => {
      if (entry.kind !== "token") return false;
      return sortAscending ? entry.countNum > event.count : entry.countNum < event.count;
    });
    const node: UnifiedTurnEntry = { kind: "event", countNum: event.count, event };
    if (insertIdx === -1) result.push(node);
    else result.splice(insertIdx, 0, node);
  }

  return result;
}

// Execute a single turn step from either the sidebar or the top persistent turn bar
export async function stepCombatTurnFromScene(
  next: boolean,
  onRoundUpdated?: (round: number) => void
): Promise<TurnSnapshot | null> {
  const [items, sceneMeta, roomMeta] = await Promise.all([
    OBR.scene.items.getItems(),
    OBR.scene.getMetadata(),
    OBR.room.getMetadata(),
  ]);

  const pluginId = getPluginId("metadata");
  const rawTokens: InitiativeItem[] = [];
  for (const item of items) {
    if (!isImage(item)) continue;
    const meta = item.metadata[pluginId];
    if (isInitMeta(meta)) {
      rawTokens.push({
        id: item.id,
        count: meta.count,
        url: item.image.url,
        name: (item as any).text?.plainText || item.name,
        active: meta.active,
        visible: item.visible,
        ready: true,
        group: 0,
        groupIndex: 0,
        statuses: Array.isArray(meta.statuses) ? meta.statuses : [],
      });
    }
  }

  const orderObj = (sceneMeta[getPluginId("order")] as Record<string, string>) || {};
  const sortedTokens = sortFromOrder(rawTokens, orderObj);
  const combatEvents = Array.isArray(sceneMeta[COMBAT_EVENTS_META_KEY])
    ? (sceneMeta[COMBAT_EVENTS_META_KEY] as CombatEventEntry[])
    : [];

  const sortAscending = readBooleanFromMetadata(roomMeta, SORT_ASCENDING_METADATA_ID, false);
  const advancedControls = readBooleanFromMetadata(roomMeta, ADVANCED_CONTROLS_METADATA_ID, true);
  const displayRound = readBooleanFromMetadata(roomMeta, DISPLAY_ROUND_METADATA_ID, true);
  const selectActiveItem = readNumberFromMetadata(roomMeta, SELECT_ACTIVE_ITEM_METADATA_ID, 0);
  const roundCount = readNumberFromMetadata(sceneMeta, ROUND_COUNT_METADATA_ID, 1);
  const collab = parseCollabState(roomMeta);
  const perTurnTick = collab.perTurnStatusTick;

  const unified = buildUnifiedEntries(sortedTokens, combatEvents, sortAscending);
  if (unified.length === 0) return null;

  const snapshot: TurnSnapshot = {
    roundCount,
    events: combatEvents.map((e) => ({ ...e })),
    tokens: sortedTokens.map((t) => ({
      id: t.id,
      active: t.active,
      statuses: (t.statuses || []).map((s) => ({ ...s })),
    })),
  };

  const curIndex = unified.findIndex((entry) =>
    entry.kind === "token" ? entry.token.active : entry.event.active
  );
  const leavingEntry = curIndex !== -1 ? unified[curIndex] : null;

  let newIndex = (curIndex === -1 ? 0 : curIndex) + (next ? 1 : -1);
  let wrappedForward = false;

  if (newIndex < 0) {
    newIndex = unified.length - 1;
    if (roundCount > 1 && advancedControls && displayRound) {
      const prevRound = roundCount - 1;
      updateRoundCount(prevRound, () => {});
      onRoundUpdated?.(prevRound);
      broadcastRoundChangeEventMessage(prevRound);
    }
  } else if (newIndex >= unified.length) {
    newIndex = 0;
    wrappedForward = true;
    if (advancedControls && displayRound) {
      const nextRound = roundCount + 1;
      updateRoundCount(nextRound, () => {});
      onRoundUpdated?.(nextRound);
      broadcastRoundChangeEventMessage(nextRound);
    } else {
      broadcastRoundChangeEventMessage(null);
    }
  }

  const target = unified[newIndex];
  const now = Date.now();
  const expiredNotices: string[] = [];
  const expiredEntries: StatusExpiryEntry[] = [];

  const nextEvents = combatEvents
    .map((ev) => {
      const tickEvent = wrappedForward && ev.duration > 0;
      const nextDur = tickEvent ? ev.duration - 1 : ev.duration;
      if (tickEvent && nextDur === 0) {
        expiredNotices.push(`事件：${ev.name}`);
      }
      const isNowActive = target.kind === "event" && target.event.id === ev.id;
      const updated: CombatEventEntry = {
        id: ev.id,
        name: ev.name,
        count: ev.count,
        duration: nextDur,
        active: isNowActive,
      };
      if (isNowActive) updated.lastActiveTime = now;
      else if (ev.lastActiveTime !== undefined) updated.lastActiveTime = ev.lastActiveTime;
      return updated;
    })
    .filter((ev) => ev.duration !== 0);

  await OBR.scene.setMetadata({ [COMBAT_EVENTS_META_KEY]: nextEvents });

  const activeTokenId = target.kind === "token" ? target.token.id : null;
  const leavingTokenId =
    next && perTurnTick && leavingEntry?.kind === "token" ? leavingEntry.token.id : null;

  if (activeTokenId) {
    if (selectActiveItem === 1) selectItem(activeTokenId);
    if (selectActiveItem === 2) labelItem(activeTokenId);
  }

  if (sortedTokens.length > 0) {
    await OBR.scene.items.updateItems(
      sortedTokens.map((t) => t.id),
      (draftItems) => {
        for (const item of draftItems) {
          const metadata = item.metadata[pluginId] as any;
          if (!isInitMeta(metadata)) continue;

          const isNowActive = item.id === activeTokenId;
          metadata.active = isNowActive;
          if (isNowActive) {
            metadata.lastActiveTime = now;
            metadata.turnEconomy = { ...DEFAULT_TURN_ECONOMY };
          }

          const shouldTickThisToken = perTurnTick
            ? item.id === leavingTokenId
            : wrappedForward;

          if (shouldTickThisToken && Array.isArray(metadata.statuses)) {
            const actorName = (item as any).text?.plainText || item.name || "單位";
            const kept: TokenStatus[] = [];
            const expiredOnThisToken: string[] = [];
            for (const st of metadata.statuses as TokenStatus[]) {
              if ((st.unit || "round") === "round" && st.duration > 0) {
                const nextDur = st.duration - 1;
                if (nextDur <= 0) {
                  expiredNotices.push(`${actorName} 的 ${st.name}`);
                  expiredOnThisToken.push(st.name);
                } else {
                  kept.push(cleanTokenStatus({ ...st, duration: nextDur }));
                }
              } else if (st.duration !== 0) {
                kept.push(cleanTokenStatus(st));
              }
            }
            if (expiredOnThisToken.length > 0) {
              expiredEntries.push({
                tokenId: item.id,
                tokenName: actorName,
                statuses: expiredOnThisToken,
                reason: "round",
              });
            }
            metadata.statuses = kept;
          }
        }
      }
    );
  }

  if (expiredEntries.length > 0) {
    await broadcastStatusExpiryEvents(expiredEntries);
  }
  if (expiredNotices.length > 0) {
    OBR.notification.show(`狀態到期：${expiredNotices.join("、")}`, "INFO").catch(() => {});
  }

  return snapshot;
}

export async function saveManualTokenOrder(orderedIds: string[]): Promise<void> {
  const order: Record<number, string> = {};
  orderedIds.forEach((id, idx) => {
    order[idx] = id;
  });
  await OBR.scene.setMetadata({ [getPluginId("order")]: order });
}

export function extractCombatEventsFromSceneMeta(meta: Metadata): CombatEventEntry[] {
  const evts = meta[COMBAT_EVENTS_META_KEY] as CombatEventEntry[] | undefined;
  return Array.isArray(evts) ? evts : [];
}