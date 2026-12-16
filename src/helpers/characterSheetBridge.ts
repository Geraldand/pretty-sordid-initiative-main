import OBR, { Item } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";
import { TokenStatus } from "../components/InitiativeItem";

const SHEET_META_ID = "com.yourname.character-sheet-extension/metadata";
const SHEET_SPELLS_ID = "com.yourname.character-sheet-extension/spells";
const SHEET_ACTIONS_ID = "com.yourname.character-sheet-extension/actions";
const SHEET_TRACKERS_ID = "com.yourname.character-sheet-extension/trackers";
const SHEET_SLOTS_ID = "com.yourname.character-sheet-extension/spellSlots";
export const SHEET_REST_CHANNEL = "com.yourname.character-sheet-extension/rest-events";
export const STATUS_EXPIRY_CHANNEL = "com.pretty-initiative/status-events";
const STATUS_EXPIRY_STORAGE_KEY = "pretty-sordid-initiative/latest-status-expiry";

export interface StatusExpiryEntry {
  tokenId: string;
  tokenName: string;
  statuses: string[];
  reason: "round" | "time" | "concentration" | "removed";
}

export function storeLatestStatusExpiry(entries: StatusExpiryEntry[]): void {
  try {
    localStorage.setItem(
      STATUS_EXPIRY_STORAGE_KEY,
      JSON.stringify({ ts: Date.now(), entries })
    );
  } catch {
    // Ignore storage errors
  }
}

export function readLatestStatusExpiry(): StatusExpiryEntry[] {
  try {
    const raw = localStorage.getItem(STATUS_EXPIRY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

export async function broadcastStatusExpiryEvents(entries: StatusExpiryEntry[]): Promise<void> {
  const cleaned = entries.filter((e) => e.tokenId && e.statuses.length > 0);
  if (cleaned.length === 0) return;
  try {
    await OBR.broadcast.sendMessage(
      STATUS_EXPIRY_CHANNEL,
      { type: "STATUS_EXPIRED", entries: cleaned, ts: Date.now() },
      { destination: "ALL" }
    );
  } catch {
    // Ignore broadcast failure
  }
}

export async function applyStatusTempHpIfNeeded(
  tokenIds: string[],
  tempHp: number | undefined,
  statusName: string
): Promise<void> {
  const gain = Math.round(Number(tempHp) || 0);
  if (gain <= 0 || tokenIds.length === 0) return;
  await OBR.scene.items.updateItems(tokenIds, (items) => {
    for (const item of items) {
      const meta = (item.metadata[SHEET_META_ID] as Record<string, any>) || {};
      const curTemp = Number(meta["temporary health"] ?? meta.tempHealth ?? 0);
      if (gain >= curTemp) {
        meta["temporary health"] = gain;
        meta.tempHpSource = statusName;
        item.metadata[SHEET_META_ID] = meta;
      }
    }
  });
}

export async function recoverCharacterFromDeathSaveNat20(tokenId: string): Promise<void> {
  await OBR.scene.items.updateItems([tokenId], (items) => {
    if (items.length === 0) return;
    const meta = (items[0].metadata[SHEET_META_ID] as Record<string, any>) || {};
    meta["health"] = 1;
    meta.deathSaves = { successes: 0, failures: 0 };
    items[0].metadata[SHEET_META_ID] = meta;
  });
}

export interface TurnEconomyState {
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  movement: boolean;
  readyNote?: string;
}

export const DEFAULT_TURN_ECONOMY: TurnEconomyState = {
  action: true,
  bonus: true,
  reaction: true,
  movement: true,
  readyNote: "",
};

export interface CharacterSheetSnapshot {
  hasSheet: boolean;
  hp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  level: number;
  profBonus: number;
  exhaustion: number;
  hitDiceType: string;
  currentHitDice: number;
  heroicInspiration: boolean;
  sheetCategory: string;
  sheetPermission: "edit" | "readonly" | "name_only" | "hidden";
  deathSaves: { successes: number; failures: number };
  conditionImmunities: string[];
  activeFormName: string | null;
  activeSpellBuffs: string[];
  concentratingSpell: { id: string; name: string; castLevel?: number } | null;
  initiativeBonus: number;
  conSaveBonus: number;
  passivePerception: number;
  skillBonuses: Record<string, number>;
  saveBonuses: Record<string, number>;
}

function getAbilityMod(score: number): number {
  return Math.floor(((Number(score) || 10) - 10) / 2);
}

function getProfBonus(level: number): number {
  const safeLvl = Math.max(1, Number(level) || 1);
  return Math.ceil(safeLvl / 4) + 1;
}

const MAX_SAFE_SHEET_ENTRY_BYTES = 11000;
const utf8Encoder = new TextEncoder();

interface SheetChunkMarker {
  __chunked: true;
  count: number;
  id?: string;
}

function getUtf8ByteLength(str: string): number {
  return utf8Encoder.encode(str).length;
}

function isSheetChunkMarker(value: unknown): value is SheetChunkMarker {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<string, unknown>).__chunked === true &&
    typeof (value as Record<string, unknown>).count === "number"
  );
}

// Split a serialized string into UTF-8 byte-safe chunks without breaking surrogate pairs
function splitStringByUtf8Bytes(str: string, maxBytes: number): string[] {
  if (getUtf8ByteLength(str) <= maxBytes) return [str];
  const chunks: string[] = [];
  let offset = 0;
  const approxChars = Math.max(256, Math.floor(maxBytes / 3));

  while (offset < str.length) {
    let end = Math.min(str.length, offset + approxChars);
    if (end < str.length) {
      const code = str.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) end -= 1;
    }

    let slice = str.slice(offset, end);
    while (getUtf8ByteLength(slice) > maxBytes && end > offset + 1) {
      end = offset + Math.max(1, Math.floor((end - offset) * 0.75));
      if (end < str.length) {
        const code = str.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) end -= 1;
      }
      slice = str.slice(offset, end);
    }

    chunks.push(slice);
    offset = end;
  }

  return chunks;
}

function clearSheetChunkParts(metadata: Record<string, any>, baseKey: string): void {
  const partPrefix = `${baseKey}_p`;
  for (const key of Object.keys(metadata)) {
    if (key.startsWith(partPrefix) && /^\d+$/.test(key.slice(partPrefix.length))) {
      delete metadata[key];
    }
  }
}

function readChunkedSheetValue<T = any>(
  metadata: Record<string, any> | undefined,
  baseKey: string
): T | undefined {
  if (!metadata || typeof metadata !== "object") return undefined;
  const raw = metadata[baseKey];
  if (raw === undefined) return undefined;
  if (!isSheetChunkMarker(raw)) return raw as T;

  const parts: string[] = [];
  for (let i = 0; i < raw.count; i++) {
    const part = metadata[`${baseKey}_p${i}`];
    if (typeof part !== "string") return undefined;
    parts.push(part);
  }
  try {
    return JSON.parse(parts.join("")) as T;
  } catch {
    return undefined;
  }
}

function writeChunkedSheetValue(
  metadata: Record<string, any>,
  baseKey: string,
  value: unknown,
  maxBytes = MAX_SAFE_SHEET_ENTRY_BYTES
): void {
  clearSheetChunkParts(metadata, baseKey);
  if (value === undefined) {
    delete metadata[baseKey];
    return;
  }

  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    delete metadata[baseKey];
    return;
  }

  if (getUtf8ByteLength(serialized) <= maxBytes) {
    metadata[baseKey] = value;
    return;
  }

  const chunks = splitStringByUtf8Bytes(serialized, maxBytes);
  const marker: SheetChunkMarker = {
    __chunked: true,
    count: chunks.length,
    ...(typeof value === "object" && value !== null && typeof (value as any).id === "string"
      ? { id: (value as any).id }
      : {}),
  };
  metadata[baseKey] = marker;
  chunks.forEach((chunk, idx) => {
    metadata[`${baseKey}_p${idx}`] = chunk;
  });
}

function readSheetArray(metadata: Record<string, any>, baseKey: string): any[] {
  const rawArr = Array.isArray(metadata[baseKey]) ? (metadata[baseKey] as any[]) : [];
  const seen = new Set<string>();
  const merged: any[] = [];
  for (const entry of rawArr) {
    if (!entry || !entry.id || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const flat = readChunkedSheetValue<Record<string, any>>(metadata, `${baseKey}_${entry.id}`);
    merged.push(flat ? { ...entry, ...flat } : entry);
  }
  return merged;
}

export function getFuzzyHealthStatus(hp: number, maxHp: number): { label: string; color: string } {
  if (maxHp <= 0) return { label: "狀態未知", color: "#9ca3af" };
  const ratio = hp / maxHp;
  if (ratio >= 1) return { label: "毫髮無傷", color: "#34d399" };
  if (ratio >= 0.75) return { label: "輕微擦傷", color: "#a3e635" };
  if (ratio >= 0.5) return { label: "受傷流血", color: "#facc15" };
  if (ratio >= 0.25) return { label: "傷痕累累", color: "#fb923c" };
  if (ratio > 0) return { label: "垂死邊緣", color: "#f87171" };
  return { label: "失去意識", color: "#94a3b8" };
}

export function extractCharacterSnapshot(item: Item): CharacterSheetSnapshot {
  const metadata = (item.metadata || {}) as Record<string, any>;
  const rawMeta = (metadata[SHEET_META_ID] as Record<string, any>) || null;

  if (!rawMeta) {
    return {
      hasSheet: false,
      hp: 0,
      maxHp: 0,
      tempHp: 0,
      ac: 10,
      level: 1,
      profBonus: 2,
      exhaustion: 0,
      hitDiceType: "d8",
      currentHitDice: 1,
      heroicInspiration: false,
      sheetCategory: "uncategorized",
      sheetPermission: "edit",
      deathSaves: { successes: 0, failures: 0 },
      conditionImmunities: [],
      activeFormName: null,
      activeSpellBuffs: [],
      concentratingSpell: null,
      initiativeBonus: 0,
      conSaveBonus: 0,
      passivePerception: 10,
      skillBonuses: { perception: 0, stealth: 0, investigation: 0, insight: 0, athletics: 0, acrobatics: 0 },
      saveBonuses: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    };
  }

  const abilities = rawMeta.abilities || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const saves = rawMeta.saves || {};
  const skills = rawMeta.skills || {};
  const traits = rawMeta.characterTraits || {};
  const level = Number(rawMeta.level) || 1;
  const profBonus = getProfBonus(level);
  const exhaustion = Math.max(0, Math.min(6, Number(rawMeta.exhaustion) || 0));
  const exhaustionPenalty = exhaustion * 2;

  // Read exact metadata keys defined in itemMetadataIds.ts
  const hp = Number(rawMeta["health"] ?? rawMeta["hit points"] ?? 0);
  const maxHp = Number(rawMeta["max health"] ?? rawMeta.maxHealth ?? rawMeta["max hit points"] ?? 0);
  const tempHp = Number(rawMeta["temporary health"] ?? rawMeta.tempHealth ?? rawMeta["temporary hit points"] ?? 0);
  const baseAc = Number(rawMeta["armor class"] ?? rawMeta.armorClass ?? 10);
  const heroicInspiration = Boolean(rawMeta.heroicInspiration);
  const sheetCategory = String(rawMeta.sheetCategory || "uncategorized");
  const sheetPermission = (rawMeta.sheetPermission || "edit") as CharacterSheetSnapshot["sheetPermission"];
  const deathSaves = rawMeta.deathSaves || { successes: 0, failures: 0 };
  const hitDiceType = String(rawMeta.hitDiceType || "d8");
  const currentHitDice =
    rawMeta.currentHitDice !== undefined ? Number(rawMeta.currentHitDice) : level;
  const spells = readSheetArray(metadata, SHEET_SPELLS_ID);
  const actions = readSheetArray(metadata, SHEET_ACTIONS_ID);

  const conc = spells.find((s) => s.isConcentration && s.isConcentrating);
  const concentratingSpell = conc
    ? { id: conc.id, name: conc.name || "未命名法術", castLevel: conc.activeCastLevel }
    : null;

  const activeSpellBuffs = spells
    .filter((s) => !s.isConcentration && s.isBuffActive && s.name)
    .map((s) => String(s.name));

  let activeFormName: string | null = null;
  let activeFormCfg: any = null;
  const formConditionImmunities: string[] = [];

  for (const act of actions) {
    if (act.hasFormSwitch && act.isFormActive) {
      const configs =
        Array.isArray(act.formConfigs) && act.formConfigs.length > 0
          ? act.formConfigs
          : act.formConfig
          ? [act.formConfig]
          : [];
      const activeCfg = configs.find((c: any) => c.id === act.activeFormId) || configs[0];
      activeFormCfg = activeCfg || null;
      activeFormName = activeCfg?.formName || act.name || "變身中";
      if (Array.isArray(activeCfg?.conditionImmunities)) {
        formConditionImmunities.push(...activeCfg.conditionImmunities);
      }
      break;
    }
  }

  let effectiveAc = baseAc;
  if (activeFormCfg && activeFormCfg.acMode === "override" && activeFormCfg.acValue !== undefined) {
    effectiveAc = Number(activeFormCfg.acValue) || baseAc;
  } else if (activeFormCfg && activeFormCfg.acMode === "bonus" && activeFormCfg.acValue) {
    effectiveAc += Number(activeFormCfg.acValue) || 0;
  }

  const conditionImmunities = Array.from(
    new Set([
      ...(Array.isArray(traits.conditionImmunities) ? traits.conditionImmunities : []),
      ...formConditionImmunities,
    ])
  );

  let initExtra = 0;
  let allSavesExtra = 0;
  let allSkillsExtra = 0;
  const specificSaveExtra: Record<string, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const specificSkillExtra: Record<string, number> = {};

  const applyBonuses = (bonuses: any[]) => {
    for (const rule of bonuses) {
      const val = Number(rule.value) || 0;
      if (rule.target === "ac") effectiveAc += val;
      else if (rule.target === "initiative") initExtra += val;
      else if (rule.target === "all_saves") allSavesExtra += val;
      else if (rule.target === "all_skills") allSkillsExtra += val;
      else if (rule.target === "skill" && rule.skillKey) {
        specificSkillExtra[rule.skillKey] = (specificSkillExtra[rule.skillKey] || 0) + val;
      } else if (typeof rule.target === "string" && rule.target.endsWith("_save")) {
        const ab = rule.target.replace("_save", "");
        if (specificSaveExtra[ab] !== undefined) specificSaveExtra[ab] += val;
      }
    }
  };

  for (const act of actions) {
    const isActActive = act.hasFormSwitch ? Boolean(act.isFormActive) : act.isPassiveActive !== false;
    if (isActActive && Array.isArray(act.passiveBonuses)) {
      applyBonuses(act.passiveBonuses);
    }
  }
  for (const sp of spells) {
    const active = sp.isConcentration ? Boolean(sp.isConcentrating) : Boolean(sp.isBuffActive);
    if (active && Array.isArray(sp.passiveBonuses)) {
      applyBonuses(sp.passiveBonuses);
    }
  }

  // Include active timed status AC modifiers so displayed AC matches actual Character Sheet AC
  const initMeta = metadata[getPluginId("metadata")] as { statuses?: TokenStatus[] } | undefined;
  if (Array.isArray(initMeta?.statuses)) {
    for (const st of initMeta.statuses) {
      if (st.duration === 0) continue;
      const acMod = Number(st.effects?.acMod);
      if (Number.isFinite(acMod) && acMod !== 0) {
        effectiveAc += acMod;
      }
    }
  }
  const ac = effectiveAc;

  const saveBonuses: Record<string, number> = {};
  for (const ab of ["str", "dex", "con", "int", "wis", "cha"]) {
    saveBonuses[ab] =
      getAbilityMod(abilities[ab]) +
      (saves[ab] ? profBonus : 0) +
      allSavesExtra +
      (specificSaveExtra[ab] || 0) -
      exhaustionPenalty;
  }

  const skillAbilityMap: Record<string, string> = {
    perception: "wis",
    insight: "wis",
    survival: "wis",
    stealth: "dex",
    acrobatics: "dex",
    sleightOfHand: "dex",
    investigation: "int",
    arcana: "int",
    history: "int",
    nature: "int",
    athletics: "str",
    persuasion: "cha",
    deception: "cha",
    intimidation: "cha",
  };

  const skillBonuses: Record<string, number> = {};
  for (const [sk, ab] of Object.entries(skillAbilityMap)) {
    const profMult = Number(skills[sk]) || 0;
    skillBonuses[sk] =
      getAbilityMod(abilities[ab]) +
      profMult * profBonus +
      allSkillsExtra +
      (specificSkillExtra[sk] || 0) -
      exhaustionPenalty;
  }

  const initiativeBonus = getAbilityMod(abilities.dex) + initExtra - exhaustionPenalty;
  const passivePerception = 10 + (skillBonuses.perception || 0);

  return {
    hasSheet: true,
    hp,
    maxHp,
    tempHp,
    ac,
    level,
    profBonus,
    exhaustion,
    hitDiceType,
    currentHitDice,
    heroicInspiration,
    sheetCategory,
    sheetPermission,
    deathSaves,
    conditionImmunities,
    activeFormName,
    activeSpellBuffs,
    concentratingSpell,
    initiativeBonus,
    conSaveBonus: saveBonuses.con,
    passivePerception,
    skillBonuses,
    saveBonuses,
  };
}

// Remove all battlefield statuses linked to a specific caster when concentration ends
export async function clearLinkedConcentrationStatuses(casterId: string): Promise<number> {
  if (!casterId) return 0;
  const initKey = getPluginId("metadata");
  const allItems = await OBR.scene.items.getItems();
  const affectedIds: string[] = [];
  const expiryByToken: StatusExpiryEntry[] = [];
  let removedTotal = 0;

  for (const item of allItems) {
    const meta = item.metadata[initKey] as { statuses?: TokenStatus[] } | undefined;
    if (!meta || !Array.isArray(meta.statuses)) continue;
    const linkedStatuses = meta.statuses.filter((s) => s.linkedCasterId === casterId);
    if (linkedStatuses.length > 0) {
      affectedIds.push(item.id);
      removedTotal += linkedStatuses.length;
      expiryByToken.push({
        tokenId: item.id,
        tokenName: (item as any).text?.plainText || item.name || "單位",
        statuses: linkedStatuses.map((s) => s.name),
        reason: "concentration",
      });
    }
  }

  if (affectedIds.length === 0) return 0;

  try {
    await OBR.scene.items.updateItems(affectedIds, (items) => {
      for (const item of items) {
        const meta = item.metadata[initKey] as { statuses?: TokenStatus[] } | undefined;
        if (!meta || !Array.isArray(meta.statuses)) continue;
        meta.statuses = meta.statuses.filter((s) => s.linkedCasterId !== casterId);
      }
    });
    await broadcastStatusExpiryEvents(expiryByToken);
    return removedTotal;
  } catch {
    return 0;
  }
}

export async function clearCharacterConcentration(tokenId: string): Promise<number> {
  await OBR.scene.items.updateItems([tokenId], (items) => {
    if (items.length === 0) return;
    const item = items[0];
    const meta = item.metadata as Record<string, any>;
    const spells = readSheetArray(meta, SHEET_SPELLS_ID);
    const stubs: Array<{ id: string }> = [];
    for (const sp of spells) {
      const updated = sp.isConcentrating ? { ...sp, isConcentrating: false } : sp;
      if (updated.activeCastLevel !== undefined && !updated.isConcentrating && !updated.isBuffActive) {
        delete updated.activeCastLevel;
      }
      writeChunkedSheetValue(meta, `${SHEET_SPELLS_ID}_${updated.id}`, updated);
      stubs.push({ id: updated.id });
    }
    meta[SHEET_SPELLS_ID] = stubs;
  });

  return clearLinkedConcentrationStatuses(tokenId);
}

export async function updateCharacterDeathSaves(
  tokenId: string,
  deathSaves: { successes: number; failures: number }
): Promise<void> {
  await OBR.scene.items.updateItems([tokenId], (items) => {
    if (items.length === 0) return;
    const meta = (items[0].metadata[SHEET_META_ID] as Record<string, any>) || {};
    meta.deathSaves = deathSaves;
    items[0].metadata[SHEET_META_ID] = meta;
  });
}

export async function updateCharacterExhaustion(tokenIds: string[], level: number): Promise<void> {
  if (tokenIds.length === 0) return;
  const clamped = Math.max(0, Math.min(6, Math.round(level)));
  await OBR.scene.items.updateItems(tokenIds, (items) => {
    for (const item of items) {
      const meta = (item.metadata[SHEET_META_ID] as Record<string, any>) || {};
      meta.exhaustion = clamped;
      item.metadata[SHEET_META_ID] = meta;
    }
  });
}

export async function advanceTimeOnAllTokenStatuses(minutes: number): Promise<string[]> {
  if (minutes <= 0) return [];
  const initKey = getPluginId("metadata");
  const allItems = await OBR.scene.items.getItems();
  const affectedIds: string[] = [];
  const expiredNotices: string[] = [];
  const expiryEntries: StatusExpiryEntry[] = [];

  for (const item of allItems) {
    const meta = item.metadata[initKey] as { statuses?: TokenStatus[] } | undefined;
    if (!meta || !Array.isArray(meta.statuses)) continue;
    const hasTimedStatus = meta.statuses.some((s) => s.duration > 0);
    if (hasTimedStatus) affectedIds.push(item.id);
  }

  if (affectedIds.length === 0) return [];

  await OBR.scene.items.updateItems(affectedIds, (items) => {
    for (const item of items) {
      const meta = item.metadata[initKey] as { statuses?: TokenStatus[] } | undefined;
      if (!meta || !Array.isArray(meta.statuses)) continue;
      const actorName = (item as any).text?.plainText || item.name || "單位";
      const kept: TokenStatus[] = [];
      const expiredOnThisToken: string[] = [];

      for (const st of meta.statuses) {
        if (st.duration > 0) {
          const rawUnit = String(st.unit || "round");
          if (rawUnit === "minute" || rawUnit === "minutes") {
            const nextDur = st.duration - minutes;
            if (nextDur <= 0) {
              expiredNotices.push(`${actorName} 的 ${st.name}`);
              expiredOnThisToken.push(st.name);
            } else {
              kept.push({ ...st, unit: "minute", duration: nextDur });
            }
          } else if (rawUnit === "hour" || rawUnit === "hours") {
            const remMin = st.duration * 60 - minutes;
            if (remMin <= 0) {
              expiredNotices.push(`${actorName} 的 ${st.name}`);
              expiredOnThisToken.push(st.name);
            } else if (remMin % 60 === 0) {
              kept.push({ ...st, unit: "hour" as any, duration: remMin / 60 });
            } else {
              kept.push({ ...st, unit: "minute", duration: remMin });
            }
          } else {
            // D&D 5e: 1 minute = 10 rounds
            const nextRounds = st.duration - minutes * 10;
            if (nextRounds <= 0) {
              expiredNotices.push(`${actorName} 的 ${st.name}`);
              expiredOnThisToken.push(st.name);
            } else {
              kept.push({ ...st, duration: nextRounds });
            }
          }
        } else {
          kept.push(st);
        }
      }
      if (expiredOnThisToken.length > 0) {
        expiryEntries.push({
          tokenId: item.id,
          tokenName: actorName,
          statuses: expiredOnThisToken,
          reason: "time",
        });
      }
      meta.statuses = kept;
    }
  });

  if (expiryEntries.length > 0) {
    await broadcastStatusExpiryEvents(expiryEntries);
  }

  return expiredNotices;
}

// Execute short or long rest across party tokens and broadcast to character sheet extension
export async function executePartyRest(
  restKind: "short" | "long",
  targetTokenIds: string[]
): Promise<void> {
  if (targetTokenIds.length === 0) return;

  await OBR.scene.items.updateItems(targetTokenIds, (items) => {
    for (const rawItem of items) {
      const item = rawItem as any;
      const meta = (item.metadata[SHEET_META_ID] as Record<string, any>) || {};
      const level = Math.max(1, Number(meta.level) || 1);
      const profBonus = getProfBonus(level);
      const maxHp = Number(meta["max health"] ?? meta.maxHealth ?? 0);

      if (restKind === "long") {
        if (maxHp > 0) meta["health"] = maxHp;
        meta["temporary health"] = 0;
        meta.deathSaves = { successes: 0, failures: 0 };
        meta.currentHitDice = level;
        if (typeof meta.exhaustion === "number" && meta.exhaustion > 0) {
          meta.exhaustion = Math.max(0, meta.exhaustion - 1);
        }

        if (meta.formImageBackup) {
          if (meta.formImageBackup.image) item.image = { ...meta.formImageBackup.image };
          if (meta.formImageBackup.grid) item.grid = { ...meta.formImageBackup.grid };
          if (meta.formImageBackup.scale) item.scale = { ...meta.formImageBackup.scale };
          delete meta.formImageBackup;
        }

        // Restore spell slots on long rest without duplicating them into the main metadata key
        const slots = item.metadata[SHEET_SLOTS_ID] || meta[SHEET_SLOTS_ID];
        if (slots && typeof slots === "object") {
          const resetSlots: Record<string, any> = {};
          for (const [lvlKey, slotObj] of Object.entries(slots)) {
            if (slotObj && typeof slotObj === "object") {
              const restored = { ...(slotObj as any), current: (slotObj as any).max ?? 0, used: 0 };
              resetSlots[lvlKey] = restored;
              if (item.metadata[`${SHEET_SLOTS_ID}_${lvlKey}`] !== undefined) {
                item.metadata[`${SHEET_SLOTS_ID}_${lvlKey}`] = restored;
              }
            }
          }
          if (item.metadata[SHEET_SLOTS_ID] !== undefined) {
            item.metadata[SHEET_SLOTS_ID] = resetSlots;
            if (meta[SHEET_SLOTS_ID] !== undefined) delete meta[SHEET_SLOTS_ID];
          } else {
            meta[SHEET_SLOTS_ID] = resetSlots;
          }
        }
      }

      item.metadata[SHEET_META_ID] = meta;

      // Reset action rest charges while preserving chunked entries safely under 16KB
      const rawActions = Array.isArray(item.metadata[SHEET_ACTIONS_ID])
        ? [...(item.metadata[SHEET_ACTIONS_ID] as any[])]
        : [];
      const actionStubs: Array<{ id: string }> = [];
      for (const entry of rawActions) {
        if (!entry || !entry.id) continue;
        actionStubs.push({ id: entry.id });
        const flatKey = `${SHEET_ACTIONS_ID}_${entry.id}`;
        const flatVal = readChunkedSheetValue<Record<string, any>>(item.metadata, flatKey);
        const merged = flatVal ? { ...entry, ...flatVal } : entry;
        let changed = false;
        const updated = { ...merged };

        if (updated.hasRestTracker) {
          const shouldReset =
            restKind === "long" ||
            (restKind === "short" && (updated.restType || "short") === "short");
          if (shouldReset) {
            const maxUses =
              updated.restMaxMode === "pb"
                ? profBonus
                : Math.max(1, Number(updated.restMax) || 1);
            updated.isRestUsed = false;
            updated.restCurrent = maxUses;
            changed = true;
          }
        }

        if (restKind === "long" && updated.isFormActive) {
          updated.isFormActive = false;
          updated.activeFormId = "";
          changed = true;
        }

        if (changed) {
          writeChunkedSheetValue(item.metadata, flatKey, updated);
        }
      }
      item.metadata[SHEET_ACTIONS_ID] = actionStubs;

      // Reset custom trackers while preserving chunked entries safely under 16KB
      const rawTrackers = Array.isArray(item.metadata[SHEET_TRACKERS_ID])
        ? [...(item.metadata[SHEET_TRACKERS_ID] as any[])]
        : [];
      const trackerStubs: Array<{ id: string }> = [];
      for (const entry of rawTrackers) {
        if (!entry || !entry.id) continue;
        trackerStubs.push({ id: entry.id });
        const flatKey = `${SHEET_TRACKERS_ID}_${entry.id}`;
        const flatVal = readChunkedSheetValue<Record<string, any>>(item.metadata, flatKey);
        const merged = flatVal ? { ...entry, ...flatVal } : entry;
        const shouldReset =
          (restKind === "long" && (merged.restType === "short" || merged.restType === "long")) ||
          (restKind === "short" && merged.restType === "short");
        if (shouldReset && !merged.linkedItemId) {
          const updated = { ...merged, current: merged.max };
          writeChunkedSheetValue(item.metadata, flatKey, updated);
        }
      }
      item.metadata[SHEET_TRACKERS_ID] = trackerStubs;
    }
  });

  await OBR.broadcast.sendMessage(
    SHEET_REST_CHANNEL,
    {
      type: "PARTY_REST",
      restType: restKind,
      targetTokenIds,
      timestamp: Date.now(),
    },
    { destination: "ALL" }
  );
}

export function rollD20WithBonus(bonus: number): { raw: number; total: number } {
  const raw = Math.floor(Math.random() * 20) + 1;
  return { raw, total: raw + bonus };
}