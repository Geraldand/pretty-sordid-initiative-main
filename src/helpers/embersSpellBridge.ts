// src/helpers/embersSpellBridge.ts
import OBR, { Image as ObrImage, Item, isImage } from "@owlbear-rodeo/sdk";
import { MapSpellTarget } from "./slideshowStore";

export const EMBERS_APP_KEY = "eu.armindo.embers";
export const EMBERS_THEATER_BRIDGE_CHANNEL = `${EMBERS_APP_KEY}/theater-bridge`;
export const EMBERS_EFFECT_META_KEY = `${EMBERS_APP_KEY}/effect-id`;
export const EMBERS_SPELL_META_KEY = `${EMBERS_APP_KEY}/spell-id`;
export const EMBERS_TARGET_HIGHLIGHT_KEY = `${EMBERS_APP_KEY}/target-highlight`;

export interface EmbersBridgeSpellEntry {
  instanceId: string;
  baseSpellId: string;
  name: string;
  thumbnailUrl: string;
  parameters: Record<string, unknown>;
  minTargets: number;
  maxTargets?: number;
  replicate: string;
  isCustom: boolean;
  tokenCategory?: "action" | "spell";
}

export interface EmbersBridgeSpellGroup {
  name: string;
  spells: EmbersBridgeSpellEntry[];
}

export interface EmbersCatalogData {
  groups: EmbersBridgeSpellGroup[];
  allSpells: EmbersBridgeSpellEntry[];
  assetLocation: string;
}

export interface EmbersVisualMotionConfig {
  mode?: "none" | "linear" | "arc" | "boomerang" | "orbit";
  arcHeight?: number;
  orbitRadius?: number;
  orbitTurns?: number;
  spinSpeed?: number;
  scaleMode?: "none" | "pop_in" | "shrink_out" | "pulse" | "expand" | "custom_ramp";
  startScale?: number;
  endScale?: number;
  shakeIntensity?: number;
  orientToPath?: boolean;
  reverse?: boolean;
  easing?: "LINEAR" | "EASE_IN" | "EASE_OUT" | "EASE_IN_OUT";
}

export interface EmbersVisualSpawnItem {
  id: string;
  url: string;
  mime: string;
  width: number;
  height: number;
  dpi: number;
  offsetX: number;
  offsetY: number;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  zIndex: number;
}

export interface EmbersVisualSpawnPacket {
  spawnId: string;
  durationMs: number;
  dpi: number;
  motion?: EmbersVisualMotionConfig;
  pathSource?: { x: number; y: number };
  pathDestination?: { x: number; y: number };
  items: EmbersVisualSpawnItem[];
}

// Check whether an OBR scene item is a persistent Embers visual effect
export function isEmbersVisualItem(item: Item): item is ObrImage {
  if (!isImage(item)) return false;
  if (item.id.startsWith("embers-copy-")) return false;
  const meta = (item.metadata || {}) as Record<string, unknown>;
  if (meta[EMBERS_TARGET_HIGHLIGHT_KEY] !== undefined) return false;
  return meta[EMBERS_EFFECT_META_KEY] !== undefined || meta[EMBERS_SPELL_META_KEY] !== undefined;
}

// Subscribe to timed visual effect spawn packets pushed by Embers on this client
export function subscribeEmbersVisualSpawns(
  onSpawn: (packet: EmbersVisualSpawnPacket) => void
): () => void {
  return OBR.broadcast.onMessage(EMBERS_THEATER_BRIDGE_CHANNEL, (msg) => {
    const data = msg.data as Record<string, any> | undefined;
    if (!data || data.type !== "EFFECT_VISUAL_SPAWN") return;
    if (typeof data.spawnId !== "string" || !Array.isArray(data.items) || data.items.length === 0) {
      return;
    }
    onSpawn({
      spawnId: data.spawnId,
      durationMs: Math.max(150, Number(data.durationMs) || 1500),
      dpi: Number(data.dpi) || 150,
      motion: data.motion,
      pathSource: data.pathSource,
      pathDestination: data.pathDestination,
      items: data.items,
    });
  });
}

// Fetch live spellbook groups and all built-in/custom spells directly from Embers
export function fetchEmbersCatalog(timeoutMs = 2600): Promise<EmbersCatalogData | null> {
  return new Promise((resolve) => {
    const requestId = `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    let settled = false;
    const chunkBuffers: Record<string, { chunks: string[]; received: number; total: number }> = {};

    const finish = (result: EmbersCatalogData | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      unsub();
      resolve(result);
    };

    const unsub = OBR.broadcast.onMessage(EMBERS_THEATER_BRIDGE_CHANNEL, (msg) => {
      const data = msg.data as Record<string, any> | undefined;
      if (!data || data.type !== "CATALOG_RESPONSE" || data.requestId !== requestId) return;

      if (data.__single && typeof data.data === "string") {
        try {
          const parsed = JSON.parse(data.data) as EmbersCatalogData;
          finish({
            groups: Array.isArray(parsed.groups) ? parsed.groups : [],
            allSpells: Array.isArray(parsed.allSpells) ? parsed.allSpells : [],
            assetLocation: typeof parsed.assetLocation === "string" ? parsed.assetLocation : "",
          });
        } catch {
          finish(null);
        }
        return;
      }

      if (data.__isChunk && typeof data.messageId === "string") {
        const { messageId, index, total, chunk } = data;
        if (!chunkBuffers[messageId]) {
          chunkBuffers[messageId] = { chunks: new Array(total), received: 0, total };
        }
        const entry = chunkBuffers[messageId];
        if (entry.chunks[index] === undefined) {
          entry.chunks[index] = chunk;
          entry.received += 1;
        }
        if (entry.received < entry.total) return;

        const joined = entry.chunks.join("");
        delete chunkBuffers[messageId];
        try {
          const parsed = JSON.parse(joined) as EmbersCatalogData;
          finish({
            groups: Array.isArray(parsed.groups) ? parsed.groups : [],
            allSpells: Array.isArray(parsed.allSpells) ? parsed.allSpells : [],
            assetLocation: typeof parsed.assetLocation === "string" ? parsed.assetLocation : "",
          });
        } catch {
          finish(null);
        }
      }
    });

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    OBR.broadcast
      .sendMessage(
        EMBERS_THEATER_BRIDGE_CHANNEL,
        { type: "GET_CATALOG", requestId },
        { destination: "LOCAL" }
      )
      .catch(() => finish(null));
  });
}

// Request Embers to cast a full blueprint spell with explicit world targets
export function castEmbersSpell(
  spellId: string,
  targets: MapSpellTarget[],
  parameters?: Record<string, unknown>,
  timeoutMs = 2500
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const requestId = `cast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    let settled = false;

    const finish = (result: { ok: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      unsub();
      resolve(result);
    };

    const unsub = OBR.broadcast.onMessage(EMBERS_THEATER_BRIDGE_CHANNEL, (msg) => {
      const data = msg.data as Record<string, any> | undefined;
      if (!data || data.type !== "CAST_RESULT" || data.requestId !== requestId) return;
      finish({ ok: Boolean(data.ok), error: typeof data.error === "string" ? data.error : undefined });
    });

    const timer = window.setTimeout(
      () => finish({ ok: false, error: "未收到 Embers 回應，請確認房間已啟用 Embers 擴充" }),
      timeoutMs
    );

    OBR.broadcast
      .sendMessage(
        EMBERS_THEATER_BRIDGE_CHANNEL,
        {
          type: "CAST_SPELL",
          requestId,
          spellId,
          targets,
          parameters: parameters || {},
        },
        { destination: "LOCAL" }
      )
      .catch(() => finish({ ok: false, error: "無法傳送施法指令至 Embers" }));
  });
}

// Request Embers to cleanly destroy and remove all persistent running spells on the scene
export async function clearEmbersRunningSpells(): Promise<void> {
  await OBR.broadcast.sendMessage(
    EMBERS_THEATER_BRIDGE_CHANNEL,
    { type: "CLEAR_RUNNING_SPELLS" },
    { destination: "LOCAL" }
  );
}

// Extract Embers spells and actions bound to a selected token's character sheet metadata
export function extractTokenEmbersSpells(
  item: ObrImage | null,
  allSpells: EmbersBridgeSpellEntry[]
): EmbersBridgeSpellEntry[] {
  if (!item) return [];
  const spellMap = new Map(allSpells.map((s) => [s.baseSpellId, s]));
  const collected = new Map<string, EmbersBridgeSpellEntry>();

  const collectEntry = (entry: any, defaultKind: "action" | "spell") => {
    if (!entry) return;
    const embersId =
      typeof entry === "string"
        ? entry.trim()
        : typeof entry.embersId === "string"
        ? entry.embersId.trim()
        : "";
    if (!embersId) return;

    const def = spellMap.get(embersId);
    if (!def) return;

    const name = entry.name || entry.title || entry.label || def.name;
    const params =
      (entry.embersVariants && typeof entry.embersVariants === "object" && entry.embersVariants) ||
      (entry.variants && typeof entry.variants === "object" && entry.variants) ||
      {};
    const isAction =
      entry.type &&
      ["action", "bonus_action", "reaction", "free_action", "feature"].includes(entry.type);
    const kind: "action" | "spell" = isAction ? "action" : defaultKind;
    const uniqueKey = entry.id || `${kind}-${embersId}-${name}`;

    collected.set(uniqueKey, {
      instanceId: uniqueKey,
      baseSpellId: embersId,
      name,
      thumbnailUrl: def.thumbnailUrl,
      parameters: params,
      minTargets: def.minTargets,
      maxTargets: def.maxTargets,
      replicate: def.replicate,
      isCustom: def.isCustom,
      tokenCategory: kind,
    });
  };

  for (const [key, rawVal] of Object.entries(item.metadata || {})) {
    if (rawVal === undefined || rawVal === null) continue;
    let val: any = rawVal;
    if (typeof val === "string") {
      if (val.startsWith("{") || val.startsWith("[")) {
        try {
          val = JSON.parse(val);
        } catch {
          continue;
        }
      } else if (key.includes("equipped-spell") || key.includes("spell")) {
        collectEntry({ embersId: val }, "spell");
        continue;
      }
    }

    const defaultKind: "action" | "spell" = key.includes("action") ? "action" : "spell";
    if (Array.isArray(val)) {
      val.forEach((e) => collectEntry(e, defaultKind));
    } else if (val && typeof val === "object") {
      if (Array.isArray(val.actions)) val.actions.forEach((a: any) => collectEntry(a, "action"));
      else if (val.actions && typeof val.actions === "object") {
        Object.values(val.actions).forEach((a: any) => collectEntry(a, "action"));
      }
      if (Array.isArray(val.spells)) val.spells.forEach((s: any) => collectEntry(s, "spell"));
      else if (val.spells && typeof val.spells === "object") {
        Object.values(val.spells).forEach((s: any) => collectEntry(s, "spell"));
      }
      if (val["equipped-spell"]) {
        const eq = val["equipped-spell"];
        if (Array.isArray(eq)) eq.forEach((s) => collectEntry(s, "spell"));
        else collectEntry({ embersId: eq }, "spell");
      }
      if (val.embersId) {
        collectEntry(val, defaultKind);
      }
    }
  }

  return Array.from(collected.values());
}