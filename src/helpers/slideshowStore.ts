import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const SLIDESHOW_CHANNEL = getPluginId("slideshow-sync");
export const SLIDESHOW_MODAL_ID = getPluginId("slideshow-modal");
export const MAP_THEATER_MODAL_ID = getPluginId("map-theater-modal");
export const LIVE_THEATER_META_KEY = getPluginId("liveTheaterBeacon");
export const THEATER_LOCK_CHANNEL_NAME = "pretty-sordid-initiative/theater-lock";
export const THEATER_RETURN_BAR_ID = getPluginId("theater-return-bar");
const MAP_THEATER_CACHE_PREFIX = "pretty-sordid-initiative/map-theater-cache/";
const MAP_THEATER_GM_RESUME_PREFIX = "pretty-sordid-initiative/map-theater-gm-resume/";
const GM_CHAPTERS_PREFIX = "pretty-sordid-initiative/slides-gm/";
const PLAYER_CHAPTERS_PREFIX = "pretty-sordid-initiative/slides-player/";
const LIVE_SESSION_PREFIX = "pretty-sordid-initiative/slides-live/";
const IDB_NAME = "pretty-sordid-initiative-db";
const IDB_STORE = "kv";
const IDB_GM_GLOBAL_KEY = "gm_chapters_global";
const IDB_CAST_ROSTER_KEY = "gm_cast_roster_global";
const IDB_CUSTOM_STYLES_KEY = "gm_custom_style_presets_global";
const IDB_MAP_SCRIPTS_KEY = "gm_map_cutscene_scripts_global";
const IDB_MAP_CUSTOM_PRESETS_KEY = "gm_map_custom_presets_global";
const IDB_MAP_ACTOR_LIBRARY_KEY = "gm_map_actor_library_global";

const MAX_BROADCAST_CHUNK_BYTES = 9200;
const utf8Encoder = new TextEncoder();

function splitByUtf8Bytes(str: string, maxBytes: number): string[] {
  if (utf8Encoder.encode(str).length <= maxBytes) return [str];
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
    while (utf8Encoder.encode(slice).length > maxBytes && end > offset + 1) {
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

export type SpeakerPosition = "left" | "center" | "right";
export type SlideLayout = "vn" | "cinematic" | "letter" | "cg" | "banner";

export type SlideTransition =
  | "none"
  | "fade"
  | "blackout"
  | "whiteout"
  | "iris"
  | "slideLeft"
  | "slideRight"
  | "curtain"
  | "blurIn"
  | "glitch"
  | "slashCut"
  | "burnIn"
  | "kenburns";

export type SlideCameraMotion =
  | "none"
  | "zoomIn"
  | "zoomOut"
  | "panLeft"
  | "panRight"
  | "panUp"
  | "panDown"
  | "breathe"
  | "dramaticPush"
  | "diagonalPush"
  | "handheld"
  | "sway"
  | "vertigo"
  | "heartbeat";

export type SlideFilter =
  | "none"
  | "golden"
  | "sepia"
  | "emerald"
  | "midnight"
  | "crimson"
  | "noir"
  | "arcaneViolet"
  | "frostPale"
  | "sunset"
  | "dreamy"
  | "toxic"
  | "abyssal"
  | "parchmentTone"
  | "bleachBypass"
  | "moonlitSilver";

export type SlideMistLayer =
  | "none"
  | "mist"
  | "darkmist"
  | "poisonmist"
  | "sunbeams"
  | "campfireGlow"
  | "moonlight"
  | "goldmist"
  | "aurora"
  | "caustics";

export type SlideParticles =
  | "none"
  | "mist"
  | "darkmist"
  | "snow"
  | "blizzard"
  | "rain"
  | "stormrain"
  | "bloodRain"
  | "embers"
  | "sparks"
  | "dust"
  | "arcane"
  | "runes"
  | "fireflies"
  | "leaves"
  | "petals"
  | "feathers"
  | "ash"
  | "starlight"
  | "bubbles"
  | "spores"
  | "bats";

export type SlideFrameOverlay =
  | "none"
  | "letterbox"
  | "wideCinema"
  | "curtainFrame"
  | "filmgrain"
  | "vignette"
  | "ornateGold"
  | "crackedRed"
  | "frostEdge"
  | "scryingOrb"
  | "shadowTendrils"
  | "divineHalo"
  | "bloodMoon"
  | "tacticalHud";

export type SlideImpact =
  | "none"
  | "shake"
  | "heavyShake"
  | "flash"
  | "holyPillar"
  | "lightning"
  | "bloodpulse"
  | "voidpulse"
  | "goldflash"
  | "chromatic"
  | "slashFlash"
  | "crossSlash"
  | "shockwave"
  | "fireWave"
  | "frostSnap"
  | "arcanePulse"
  | "timeFreeze"
  | "zoomPunch";

export type SlideBoxStyle =
  | "gradient"
  | "glass"
  | "gilded"
  | "subtitle"
  | "none"
  | "scroll"
  | "gothic";

export type SlideNameplateStyle =
  | "plain"
  | "pill"
  | "gilded"
  | "underline"
  | "bar"
  | "ribbon"
  | "stamp";

export type SlideFontStyle =
  | "sans"
  | "serif"
  | "calligraphy"
  | "rounded"
  | "handwriting"
  | "mono"
  | "poster"
  | "engraved"
  | "song"
  | "poetic";
export type SlideTextAnimation =
  | "none"
  | "typewriter"
  | "blurReveal"
  | "floatUp"
  | "wipeLeft"
  | "tremble"
  | "goldGlow"
  | "slamIn"
  | "glitchText"
  | "waveFloat";

export type SlideTextSize = "sm" | "md" | "lg";
export type SlideTextAlign = "left" | "center";
export type SlidePaperTheme = "parchment" | "arcane" | "bounty" | "stone" | "diary";
export type SlidePortraitEffect = "normal" | "silhouette" | "ghost" | "stone" | "holy" | "crimsonAura";
export type SlidePortraitSize = "xs" | "sm" | "md" | "lg";
export type SlidePortraitScale = "sm" | "md" | "lg" | "xl";
export type SlidePortraitEmotion = "none" | "rise" | "bounce" | "tremble" | "leanIn" | "slump" | "breathe";
export type SlideTypewriterSpeed =
  | "instant"
  | "fast"
  | "normal"
  | "leisurely"
  | "slow"
  | "crawl";
export type ChapterPageSound = "switch" | "click" | "turn" | "none";

export interface CastPreset {
  id: string;
  name: string;
  portraitUrl: string;
  color: string;
}

export interface ChapterGlobalSettings {
  pageSound: ChapterPageSound;
  defaultBoxStyle: SlideBoxStyle;
  defaultNameplateStyle: SlideNameplateStyle;
  defaultFontStyle: SlideFontStyle;
  defaultTextAnimation: SlideTextAnimation;
  defaultTypewriterSpeed: SlideTypewriterSpeed;
  defaultTextSize: SlideTextSize;
  defaultTextAlign: SlideTextAlign;
  defaultTransition: SlideTransition;
  defaultCameraMotion: SlideCameraMotion;
  defaultFilter: SlideFilter;
  defaultMistLayer: SlideMistLayer;
  defaultParticles: SlideParticles;
  // Inside ChapterGlobalSettings:
  defaultFrameOverlay: SlideFrameOverlay;
  defaultPortraitSize: SlidePortraitSize;
}

export const DEFAULT_CHAPTER_SETTINGS: ChapterGlobalSettings = {
  pageSound: "switch",
  defaultBoxStyle: "gradient",
  defaultNameplateStyle: "pill",
  defaultFontStyle: "sans",
  defaultTextAnimation: "none",
  defaultTypewriterSpeed: "instant",
  defaultTextSize: "md",
  defaultTextAlign: "left",
  defaultTransition: "fade",
  defaultCameraMotion: "none",
  defaultFilter: "none",
  defaultMistLayer: "none",
  defaultParticles: "none",
  // Inside DEFAULT_CHAPTER_SETTINGS:
  defaultFrameOverlay: "none",
  defaultPortraitSize: "sm",
  
};

export interface SlideEntry {
  id: string;
  imageUrl: string;
  title?: string;
  subtitle?: string;
  caption: string;
  layout?: SlideLayout;
  speakerImageUrl?: string;
  speakerPosition?: SpeakerPosition;
  leftPortraitUrl?: string;
  centerPortraitUrl?: string;
  rightPortraitUrl?: string;
  leftPortraitEffect?: SlidePortraitEffect;
  centerPortraitEffect?: SlidePortraitEffect;
  rightPortraitEffect?: SlidePortraitEffect;
  leftPortraitFlip?: boolean;
  centerPortraitFlip?: boolean;
  rightPortraitFlip?: boolean;
  // Inside SlideEntry:
  portraitEmotion?: SlidePortraitEmotion;
  portraitSize?: SlidePortraitSize;
  leftPortraitScale?: SlidePortraitScale;
  centerPortraitScale?: SlidePortraitScale;
  rightPortraitScale?: SlidePortraitScale;
  activeSpeakerSide?: "left" | "center" | "right" | "none";
  speakerColor?: string;
  transition?: SlideTransition;
  cameraMotion?: SlideCameraMotion;
  filter?: SlideFilter;
  mistLayer?: SlideMistLayer;
  particles?: SlideParticles;
  frameOverlay?: SlideFrameOverlay;
  impact?: SlideImpact;
  boxStyle?: SlideBoxStyle;
  nameplateStyle?: SlideNameplateStyle;
  fontStyle?: SlideFontStyle;
  textAnimation?: SlideTextAnimation;
  textSize?: SlideTextSize;
  textAlign?: SlideTextAlign;
  paperTheme?: SlidePaperTheme;
  typewriter?: boolean;
  typewriterSpeed?: SlideTypewriterSpeed;
  dmNote?: string;
  
}

export interface SlideshowChapter {
  id: string;
  title: string;
  slides: SlideEntry[];
  unlocked: boolean;
  updatedAt: number;
  settings?: Partial<ChapterGlobalSettings>;
}

export interface LiveSlideshowSession {
  chapter: SlideshowChapter;
  slideIndex: number;
  targetPlayerIds: string[];
  presenterId: string;
}

export interface SceneStylePreset {
  id: string;
  label: string;
  accent: string;
  isCustom?: boolean;
  patch: Partial<SlideEntry>;
}

export const SCENE_STYLE_PRESETS: SceneStylePreset[] = [
  {
    id: "tavern",
    label: "酒館夜話",
    accent: "#fbbf24",
    patch: {
      filter: "golden",
      mistLayer: "none",
      particles: "dust",
      frameOverlay: "vignette",
      boxStyle: "gilded",
      nameplateStyle: "gilded",
      fontStyle: "serif",
      transition: "fade",
      cameraMotion: "breathe",
      impact: "none",
    },
  },
  {
    id: "mistforest",
    label: "迷霧幽林",
    accent: "#34d399",
    patch: {
      filter: "emerald",
      mistLayer: "mist",
      particles: "fireflies",
      frameOverlay: "vignette",
      boxStyle: "glass",
      nameplateStyle: "bar",
      fontStyle: "sans",
      transition: "blurIn",
      cameraMotion: "panRight",
      impact: "none",
    },
  },
  {
    id: "crypt",
    label: "古墓驚悚",
    accent: "#818cf8",
    patch: {
      filter: "midnight",
      mistLayer: "darkmist",
      particles: "ash",
      frameOverlay: "vignette",
      boxStyle: "gothic",
      nameplateStyle: "underline",
      fontStyle: "serif",
      transition: "blackout",
      cameraMotion: "zoomIn",
      impact: "voidpulse",
    },
  },
  {
    id: "bossbattle",
    label: "史詩決戰",
    accent: "#fb7185",
    patch: {
      filter: "crimson",
      mistLayer: "darkmist",
      particles: "embers",
      frameOverlay: "crackedRed",
      boxStyle: "gothic",
      nameplateStyle: "ribbon",
      fontStyle: "calligraphy",
      transition: "slashCut",
      cameraMotion: "dramaticPush",
      impact: "heavyShake",
    },
  },
  {
    id: "memory",
    label: "往日回憶",
    accent: "#d97706",
    patch: {
      filter: "sepia",
      mistLayer: "none",
      particles: "dust",
      frameOverlay: "filmgrain",
      boxStyle: "subtitle",
      nameplateStyle: "plain",
      fontStyle: "serif",
      transition: "whiteout",
      cameraMotion: "zoomOut",
      impact: "none",
    },
  },
  {
    id: "storm",
    label: "暴風雷夜",
    accent: "#38bdf8",
    patch: {
      filter: "midnight",
      mistLayer: "mist",
      particles: "stormrain",
      frameOverlay: "letterbox",
      boxStyle: "gradient",
      nameplateStyle: "bar",
      fontStyle: "sans",
      transition: "fade",
      cameraMotion: "handheld",
      impact: "lightning",
    },
  },
  {
    id: "divine",
    label: "神聖啟示",
    accent: "#fde047",
    patch: {
      filter: "golden",
      mistLayer: "sunbeams",
      particles: "dust",
      frameOverlay: "ornateGold",
      boxStyle: "gilded",
      nameplateStyle: "gilded",
      fontStyle: "serif",
      transition: "whiteout",
      cameraMotion: "panUp",
      impact: "goldflash",
    },
  },
  {
    id: "feywild",
    label: "妖精秘境",
    accent: "#f472b6",
    patch: {
      filter: "dreamy",
      mistLayer: "aurora",
      particles: "petals",
      frameOverlay: "none",
      boxStyle: "glass",
      nameplateStyle: "pill",
      fontStyle: "rounded",
      transition: "iris",
      cameraMotion: "sway",
      impact: "none",
    },
  },
  {
    id: "blizzard",
    label: "極地暴雪",
    accent: "#bae6fd",
    patch: {
      filter: "frostPale",
      mistLayer: "mist",
      particles: "snow",
      frameOverlay: "frostEdge",
      boxStyle: "glass",
      nameplateStyle: "bar",
      fontStyle: "sans",
      transition: "blurIn",
      cameraMotion: "panLeft",
      impact: "none",
    },
  },
  {
    id: "abyss",
    label: "深淵獻祭",
    accent: "#c084fc",
    patch: {
      filter: "arcaneViolet",
      mistLayer: "darkmist",
      particles: "bloodRain",
      frameOverlay: "crackedRed",
      boxStyle: "gothic",
      nameplateStyle: "stamp",
      fontStyle: "calligraphy",
      transition: "burnIn",
      cameraMotion: "heartbeat",
      impact: "bloodpulse",
    },
  },
  {
    id: "royal",
    label: "王庭覲見",
    accent: "#f3d27a",
    patch: {
      filter: "none",
      mistLayer: "goldmist",
      particles: "none",
      frameOverlay: "ornateGold",
      boxStyle: "gilded",
      nameplateStyle: "gilded",
      fontStyle: "serif",
      transition: "curtain",
      cameraMotion: "panDown",
      impact: "none",
    },
  },
  {
    id: "cozy",
    label: "輕快日常",
    accent: "#4ade80",
    patch: {
      filter: "none",
      mistLayer: "none",
      particles: "leaves",
      frameOverlay: "none",
      boxStyle: "scroll",
      nameplateStyle: "pill",
      fontStyle: "rounded",
      transition: "slideLeft",
      cameraMotion: "none",
      impact: "none",
    },
  },
  {
    id: "psychic",
    label: "異界汙染",
    accent: "#a855f7",
    patch: {
      filter: "noir",
      mistLayer: "poisonmist",
      particles: "arcane",
      frameOverlay: "vignette",
      boxStyle: "none",
      nameplateStyle: "plain",
      fontStyle: "mono",
      transition: "glitch",
      cameraMotion: "vertigo",
      impact: "chromatic",
    },
  },
  {
    id: "dawn",
    label: "黎明啟程",
    accent: "#fb923c",
    patch: {
      filter: "sunset",
      mistLayer: "sunbeams",
      particles: "starlight",
      frameOverlay: "letterbox",
      boxStyle: "subtitle",
      nameplateStyle: "underline",
      fontStyle: "serif",
      transition: "fade",
      cameraMotion: "diagonalPush",
      impact: "none",
    },
  },
  {
    id: "underwater",
    label: "深海秘境",
    accent: "#22d3ee",
    patch: {
      filter: "midnight",
      mistLayer: "caustics",
      particles: "bubbles",
      frameOverlay: "vignette",
      boxStyle: "glass",
      nameplateStyle: "pill",
      fontStyle: "sans",
      transition: "blurIn",
      cameraMotion: "sway",
      impact: "none",
    },
  },
  {
    id: "scrying",
    label: "水晶占卜",
    accent: "#818cf8",
    patch: {
      filter: "arcaneViolet",
      mistLayer: "aurora",
      particles: "arcane",
      frameOverlay: "scryingOrb",
      boxStyle: "glass",
      nameplateStyle: "underline",
      fontStyle: "serif",
      transition: "iris",
      cameraMotion: "breathe",
      impact: "none",
    },
  },
];

export function resolveChapterSettings(chapter?: SlideshowChapter | null): ChapterGlobalSettings {
  return {
    ...DEFAULT_CHAPTER_SETTINGS,
    ...(chapter?.settings || {}),
  };
}

interface ChunkAccumulator {
  chunks: string[];
  received: number;
  total: number;
  createdAt: number;
}

const chunkBuffers: Record<string, ChunkAccumulator> = {};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let cachedSlideshowDbPromise: Promise<IDBDatabase> | null = null;

function openSlideshowDB(): Promise<IDBDatabase> {
  if (cachedSlideshowDbPromise) return cachedSlideshowDbPromise;
  cachedSlideshowDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedSlideshowDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedSlideshowDbPromise = null;
      reject(req.error);
    };
  });
  return cachedSlideshowDbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openSlideshowDB();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openSlideshowDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error("Failed to write slideshow data to IndexedDB", err);
  }
}

function collectLegacyGMChapters(): SlideshowChapter[] {
  const merged = new Map<string, SlideshowChapter>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(GM_CHAPTERS_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      for (const ch of parsed as SlideshowChapter[]) {
        if (!ch || !ch.id) continue;
        const prev = merged.get(ch.id);
        if (!prev || (ch.updatedAt || 0) > (prev.updatedAt || 0)) {
          merged.set(ch.id, ch);
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return Array.from(merged.values());
}

export async function loadCastPresetsFromIDB(): Promise<CastPreset[]> {
  const saved = await idbGet<CastPreset[]>(IDB_CAST_ROSTER_KEY);
  return Array.isArray(saved) ? saved : [];
}

export async function saveCastPresetsToIDB(presets: CastPreset[]): Promise<void> {
  await idbSet(IDB_CAST_ROSTER_KEY, presets);
}

export async function loadCustomStylePresetsFromIDB(): Promise<SceneStylePreset[]> {
  const saved = await idbGet<SceneStylePreset[]>(IDB_CUSTOM_STYLES_KEY);
  return Array.isArray(saved) ? saved : [];
}

export async function saveCustomStylePresetsToIDB(presets: SceneStylePreset[]): Promise<void> {
  await idbSet(IDB_CUSTOM_STYLES_KEY, presets);
}

export async function loadChaptersFromIDB(isGM: boolean): Promise<SlideshowChapter[]> {
  if (isGM) {
    const saved = await idbGet<SlideshowChapter[]>(IDB_GM_GLOBAL_KEY);
    if (Array.isArray(saved) && saved.length > 0) {
      return saved;
    }
    const migrated = collectLegacyGMChapters();
    if (migrated.length > 0) {
      await idbSet(IDB_GM_GLOBAL_KEY, migrated);
      return migrated;
    }
    return Array.isArray(saved) ? saved : [];
  }

  const roomKey = `player_chapters_${OBR.room.id}`;
  const saved = await idbGet<SlideshowChapter[]>(roomKey);
  if (Array.isArray(saved)) return saved.filter((c) => c.unlocked);
  return loadLocalChapters(false).filter((c) => c.unlocked);
}

export async function saveChaptersToIDB(isGM: boolean, chapters: SlideshowChapter[]): Promise<void> {
  if (isGM) {
    await idbSet(IDB_GM_GLOBAL_KEY, chapters);
  } else {
    const roomKey = `player_chapters_${OBR.room.id}`;
    await idbSet(roomKey, chapters.filter((c) => c.unlocked));
  }
}

export async function savePlayerChaptersToIDB(publicChapters: SlideshowChapter[]): Promise<void> {
  const safeList = publicChapters.filter((c) => c.unlocked);
  await saveChaptersToIDB(false, safeList);
}

export function loadLocalChapters(isGM: boolean): SlideshowChapter[] {
  try {
    const prefix = isGM ? GM_CHAPTERS_PREFIX : PLAYER_CHAPTERS_PREFIX;
    const raw = localStorage.getItem(`${prefix}${OBR.room.id}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalChapters(isGM: boolean, chapters: SlideshowChapter[]): void {
  saveChaptersToIDB(isGM, chapters).catch(() => {});
}

export function saveUnlockedChapterForPlayer(chapter: SlideshowChapter): void {
  const unlockedChapter: SlideshowChapter = { ...chapter, unlocked: true };
  loadChaptersFromIDB(false)
    .then((existing) => {
      const idx = existing.findIndex((c) => c.id === chapter.id);
      const next =
        idx !== -1
          ? existing.map((c) => (c.id === chapter.id ? unlockedChapter : c))
          : [unlockedChapter, ...existing];
      return savePlayerChaptersToIDB(next);
    })
    .catch(() => {});
}

export function savePlayerLibrary(publicChapters: SlideshowChapter[]): void {
  const safeList = publicChapters.filter((c) => c.unlocked);
  savePlayerChaptersToIDB(safeList).catch(() => {});
}

export function saveLiveSession(session: LiveSlideshowSession | null): void {
  try {
    const key = `${LIVE_SESSION_PREFIX}${OBR.room.id}`;
    if (!session) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function loadLiveSession(): LiveSlideshowSession | null {
  try {
    const raw = localStorage.getItem(`${LIVE_SESSION_PREFIX}${OBR.room.id}`);
    return raw ? (JSON.parse(raw) as LiveSlideshowSession) : null;
  } catch {
    return null;
  }
}

export async function sendSlideshowBroadcast(
  payload: Record<string, any>,
  destination: "ALL" | "REMOTE" | "LOCAL" = "ALL"
): Promise<void> {
  const serialized = JSON.stringify(payload);
  if (utf8Encoder.encode(serialized).length <= MAX_BROADCAST_CHUNK_BYTES) {
    await OBR.broadcast.sendMessage(
      SLIDESHOW_CHANNEL,
      { __single: true, data: serialized },
      { destination }
    );
    return;
  }

  const chunks = splitByUtf8Bytes(serialized, MAX_BROADCAST_CHUNK_BYTES);
  const messageId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const total = chunks.length;

  for (let index = 0; index < total; index++) {
    await OBR.broadcast.sendMessage(
      SLIDESHOW_CHANNEL,
      { __isChunk: true, messageId, index, total, chunk: chunks[index] },
      { destination }
    );
    if (index < total - 1) await wait(12);
  }
}

export function subscribeSlideshowBroadcast(onPayload: (payload: any) => void): () => void {
  return OBR.broadcast.onMessage(SLIDESHOW_CHANNEL, (msg) => {
    const raw = msg.data as any;
    if (!raw || typeof raw !== "object") return;

    if (raw.__single && typeof raw.data === "string") {
      try {
        onPayload(JSON.parse(raw.data));
      } catch {
        // Ignore malformed payload
      }
      return;
    }

    if (raw.__isChunk) {
      const now = Date.now();
      for (const key of Object.keys(chunkBuffers)) {
        if (now - chunkBuffers[key].createdAt > 30000) delete chunkBuffers[key];
      }

      const { messageId, index, total, chunk } = raw;
      if (!chunkBuffers[messageId]) {
        chunkBuffers[messageId] = {
          chunks: new Array(total),
          received: 0,
          total,
          createdAt: now,
        };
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
        onPayload(JSON.parse(joined));
      } catch {
        // Ignore malformed reassembled payload
      }
    }
  });
}

export function compressSlideImage(file: File, maxDim = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/webp", quality));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
export interface LiveTheaterBeacon {
  active: boolean;
  mode: "slideshow" | "map";
  targetPlayerIds: string[];
  pausedPlayerIds?: string[];
  chapterId?: string;
  slideIndex?: number;
  updatedAt: number;
}

export type TokenCutsceneAction =
  | "none"
  | "hop"
  | "fright"
  | "lunge"
  | "hit"
  | "rage"
  | "float"
  | "stealth"
  | "appear"
  | "spin"
  | "slump"
  | "knockdown"
  | "cast"
  | "bow"
  | "charge"
  | "dodge"
  | "vanish";
export type TokenBubbleType =
  | "none"
  | "exclaim"
  | "question"
  | "anger"
  | "silence"
  | "sweat"
  | "idea"
  | "heart"
  | "danger";
export type TokenRevealStyle =
  | "none"
  | "shadow"
  | "mist"
  | "holy"
  | "thunder"
  | "flame"
  | "frost"
  | "arcaneCircle"
  | "ghostFade";

export type MapBeatAdvanceMode = "manual" | "timed" | "chain";
export type MapSpeechMode = "bubble" | "narration";
export type MapCameraMode = "free" | "closeup" | "versus" | "pushIn" | "sweep";
export type TokenMoveStyle = "walk" | "normal" | "dash" | "teleport";
export type TokenPathCurve = "straight" | "arcLeft" | "arcRight";
export type MapCameraDrift =
  | "none"
  | "breathe"
  | "handheld"
  | "sway"
  | "heartbeat"
  | "pushIn"
  | "pullOut"
  | "panLeft"
  | "panRight"
  | "diveIn"
  | "dutchTilt"
  | "chaseBump";
export type MapBeatTransition =
  | "none"
  | "fade"
  | "blackout"
  | "whiteout"
  | "iris"
  | "blurIn"
  | "slashCut"
  | "curtain"
  | "slideLeft"
  | "slideRight"
  | "verticalCurtain"
  | "glitch"
  | "burnIn"
  | "holyBloom"
  | "bloodWash"
  | "swirlIn";
export type MapBubbleTheme =
  | "glass"
  | "scroll"
  | "gilded"
  | "gothic"
  | "plain"
  | "arcane"
  | "frost"
  | "forest"
  | "flame"
  | "comic"
  | "telegraph";

  export type MapLocationCardStyle =
  | "leftBar"
  | "cinemaCenter"
  | "scrollSeal"
  | "gildedCrest"
  | "minimalBottom"
  | "tacticalTag"
  | "diaryCorner";

export interface MapSpellTarget {
  id?: string;
  position: { x: number; y: number };
  size: number;
  count?: number;
}

export interface MapSpellCue {
  id: string;
  spellId: string;
  label: string;
  thumbnailUrl?: string;
  parameters?: Record<string, unknown>;
  targets: MapSpellTarget[];
}
export interface MapBeatTokenCue {
  tokenId: string;
  fromX?: number;
  fromY?: number;
  x: number;
  y: number;
  visible: boolean;
  delaySec?: number;
  action?: TokenCutsceneAction;
  bubble?: TokenBubbleType;
  revealStyle?: TokenRevealStyle;
  moveStyle?: TokenMoveStyle;
  pathCurve?: TokenPathCurve;
  scaleMult?: number;
  rotationOffset?: number;
  visualEffect?: SlidePortraitEffect;
}

export interface TheaterActorLibraryEntry {
  id: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  dpi?: number;
  scale?: number;
  category?: string;
}

export interface TheaterVirtualActor {
  id: string;
  libraryId?: string;
  name: string;
  imageUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  visible: boolean;
}

export interface MapCutsceneBeat {
  id: string;
  label: string;
  camera: {
    x: number;
    y: number;
    viewWidth: number;
  };
  cameraMode?: MapCameraMode;
  cameraDurationSec?: number;
  cameraDrift?: MapCameraDrift;
  cameraDriftStrength?: number;
  followTokenId?: string;
  transition?: MapBeatTransition;
  speechMode?: MapSpeechMode;
  showSpeakerName?: boolean;
  advanceMode?: MapBeatAdvanceMode;
  bubbleTheme?: MapBubbleTheme;
  locationCardStyle?: MapLocationCardStyle;
  fontStyle?: SlideFontStyle;
  textSize?: SlideTextSize;
  textAnimation?: SlideTextAnimation;
  typewriterSpeed?: SlideTypewriterSpeed;
  durationSec?: number;
  spellDelaySec?: number;
  impactDelaySec?: number;
  speakerName: string;
  speakerColor: string;
  speakerTokenId?: string;
  caption: string;
  portraitUrl?: string;
  locationTitle?: string;
  locationSubtitle?: string;
  spotlightTokenId?: string;
  spotlightDim?: boolean;
  filter: SlideFilter;
  mistLayer: SlideMistLayer;
  mistIntensity?: number;
  particles: SlideParticles;
  particleDensity?: number;
  frameOverlay: SlideFrameOverlay;
  impact?: SlideImpact;
  tokenCues: MapBeatTokenCue[];
  virtualActors?: TheaterVirtualActor[];
  spellCues?: MapSpellCue[];
}

export interface MapCutsceneScript {
  id: string;
  title: string;
  defaultAdvanceMode?: MapBeatAdvanceMode;
  defaultDurationSec?: number;
  beats: MapCutsceneBeat[];
  updatedAt: number;
}

export interface MapTheaterState {
  camera: {
    x: number;
    y: number;
    viewWidth: number;
  };
  cameraMode?: MapCameraMode;
  cameraDurationSec?: number;
  cameraDrift?: MapCameraDrift;
  cameraDriftStrength?: number;
  followTokenId?: string;
  transition?: MapBeatTransition;
  speechMode?: MapSpeechMode;
  showSpeakerName?: boolean;
  bubbleTheme?: MapBubbleTheme;
  locationCardStyle?: MapLocationCardStyle;
  textSize?: SlideTextSize;
  textAnimation?: SlideTextAnimation;
  typewriterSpeed?: SlideTypewriterSpeed;
  filter: SlideFilter;
  mistLayer: SlideMistLayer;
  mistIntensity?: number;
  particles: SlideParticles;
  particleDensity?: number;
  frameOverlay: SlideFrameOverlay;
  speakerName: string;
  speakerColor: string;
  speakerTokenId?: string;
  caption: string;
  portraitUrl: string;
  locationTitle?: string;
  locationSubtitle?: string;
  spotlightTokenId?: string;
  spotlightDim?: boolean;
  boxStyle: SlideBoxStyle;
  nameplateStyle: SlideNameplateStyle;
  fontStyle: SlideFontStyle;
  tokenVisuals?: Record<
    string,
    {
      scaleMult?: number;
      rotationOffset?: number;
      visualEffect?: SlidePortraitEffect;
    }
  >;
  virtualActors?: TheaterVirtualActor[];
  virtualOnly?: boolean;
  updatedAt: number;
}

export interface MapDirectorPreset {
  id: string;
  label: string;
  accent: string;
  isCustom?: boolean;
  statePatch: Partial<MapTheaterState>;
  impact?: SlideImpact;
}

export const MAP_DIRECTOR_PRESETS: MapDirectorPreset[] = [
  {
    id: "campfire",
    label: "營火夜話",
    accent: "#fbbf24",
    statePatch: {
      filter: "golden",
      mistLayer: "campfireGlow",
      mistIntensity: 0.62,
      particles: "dust",
      particleDensity: 0.55,
      frameOverlay: "letterbox",
      spotlightDim: false,
      cameraDrift: "breathe",
      bubbleTheme: "gilded",
      fontStyle: "serif",
    },
  },
  {
    id: "ambush",
    label: "迷霧伏擊",
    accent: "#818cf8",
    statePatch: {
      filter: "midnight",
      mistLayer: "mist",
      mistIntensity: 0.68,
      particles: "spores",
      particleDensity: 0.55,
      frameOverlay: "shadowTendrils",
      spotlightDim: true,
      cameraDrift: "handheld",
      bubbleTheme: "glass",
      fontStyle: "serif",
    },
    impact: "voidpulse",
  },
  {
    id: "boss",
    label: "首領血戰",
    accent: "#fb7185",
    statePatch: {
      filter: "crimson",
      mistLayer: "darkmist",
      mistIntensity: 0.65,
      particles: "embers",
      particleDensity: 0.82,
      frameOverlay: "crackedRed",
      spotlightDim: true,
      cameraDrift: "heartbeat",
      bubbleTheme: "gothic",
      fontStyle: "calligraphy",
    },
    impact: "heavyShake",
  },
  {
    id: "miracle",
    label: "神蹟降臨",
    accent: "#fde047",
    statePatch: {
      filter: "golden",
      mistLayer: "sunbeams",
      mistIntensity: 0.72,
      particles: "feathers",
      particleDensity: 0.55,
      frameOverlay: "divineHalo",
      spotlightDim: false,
      cameraDrift: "breathe",
      bubbleTheme: "gilded",
      fontStyle: "serif",
    },
    impact: "holyPillar",
  },
  {
    id: "storm",
    label: "暴風雨夜",
    accent: "#38bdf8",
    statePatch: {
      filter: "abyssal",
      mistLayer: "moonlight",
      mistIntensity: 0.55,
      particles: "stormrain",
      particleDensity: 0.85,
      frameOverlay: "wideCinema",
      spotlightDim: false,
      cameraDrift: "handheld",
      bubbleTheme: "glass",
      fontStyle: "sans",
    },
    impact: "lightning",
  },
];

// Fill missing per-beat start positions from the previous beat for legacy scripts
function normalizeMapScript(script: MapCutsceneScript): MapCutsceneScript {
  const beats = Array.isArray(script.beats) ? script.beats : [];
  const normalizedBeats = beats.map((beat, idx) => {
    const prevBeat = idx > 0 ? beats[idx - 1] : null;
    const prevMap = new Map((prevBeat?.tokenCues || []).map((c) => [c.tokenId, c]));
    const normalizedCues = (beat.tokenCues || []).map((cue) => {
      if (typeof cue.fromX === "number" && typeof cue.fromY === "number") {
        return cue;
      }
      const prevCue = prevMap.get(cue.tokenId);
      return {
        ...cue,
        fromX: prevCue ? prevCue.x : cue.x,
        fromY: prevCue ? prevCue.y : cue.y,
      };
    });
    return {
      ...beat,
      tokenCues: normalizedCues,
    };
  });

  return {
    ...script,
    defaultAdvanceMode: script.defaultAdvanceMode || "manual",
    defaultDurationSec: script.defaultDurationSec || 4,
    beats: normalizedBeats,
  };
}

export async function loadMapScriptsFromIDB(): Promise<MapCutsceneScript[]> {
  const saved = await idbGet<MapCutsceneScript[]>(IDB_MAP_SCRIPTS_KEY);
  return Array.isArray(saved) ? saved.map(normalizeMapScript) : [];
}

export async function saveMapScriptsToIDB(scripts: MapCutsceneScript[]): Promise<void> {
  await idbSet(IDB_MAP_SCRIPTS_KEY, scripts);
}
export async function loadCustomMapPresetsFromIDB(): Promise<MapDirectorPreset[]> {
  const saved = await idbGet<MapDirectorPreset[]>(IDB_MAP_CUSTOM_PRESETS_KEY);
  return Array.isArray(saved) ? saved : [];
}

export async function saveCustomMapPresetsToIDB(presets: MapDirectorPreset[]): Promise<void> {
  await idbSet(IDB_MAP_CUSTOM_PRESETS_KEY, presets);
}

export async function loadMapActorLibraryFromIDB(): Promise<TheaterActorLibraryEntry[]> {
  const saved = await idbGet<TheaterActorLibraryEntry[]>(IDB_MAP_ACTOR_LIBRARY_KEY);
  return Array.isArray(saved) ? saved : [];
}

export async function saveMapActorLibraryToIDB(actors: TheaterActorLibraryEntry[]): Promise<void> {
  await idbSet(IDB_MAP_ACTOR_LIBRARY_KEY, actors);
}
// Store lightweight broadcast beacon under 250 bytes in room metadata for lock, pause, and refresh recovery
export async function setLiveTheaterBeacon(beacon: LiveTheaterBeacon | null): Promise<void> {
  if (!beacon) {
    await OBR.room.setMetadata({ [LIVE_THEATER_META_KEY]: undefined });
    return;
  }
  const clean: Record<string, unknown> = {
    active: Boolean(beacon.active),
    mode: beacon.mode,
    targetPlayerIds: Array.isArray(beacon.targetPlayerIds) ? beacon.targetPlayerIds : ["ALL"],
    pausedPlayerIds: Array.isArray(beacon.pausedPlayerIds) ? beacon.pausedPlayerIds : [],
    updatedAt: beacon.updatedAt || Date.now(),
  };
  if (beacon.chapterId !== undefined) clean.chapterId = beacon.chapterId;
  if (beacon.slideIndex !== undefined) clean.slideIndex = beacon.slideIndex;
  await OBR.room.setMetadata({ [LIVE_THEATER_META_KEY]: clean });
}

export function parseLiveTheaterBeacon(meta: Record<string, any>): LiveTheaterBeacon | null {
  const raw = meta?.[LIVE_THEATER_META_KEY] as Partial<LiveTheaterBeacon> | undefined;
  if (!raw || typeof raw !== "object" || raw.active !== true) return null;
  return {
    active: true,
    mode: raw.mode === "map" ? "map" : "slideshow",
    targetPlayerIds: Array.isArray(raw.targetPlayerIds) ? raw.targetPlayerIds : ["ALL"],
    pausedPlayerIds: Array.isArray(raw.pausedPlayerIds) ? raw.pausedPlayerIds : [],
    chapterId: typeof raw.chapterId === "string" ? raw.chapterId : undefined,
    slideIndex: typeof raw.slideIndex === "number" ? raw.slideIndex : 0,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : Date.now(),
  };
}

// Open player broadcast modal full-screen across the entire browser viewport for cinematic cutscenes
export async function openAdaptiveTheaterModal(modalId: string, query: string): Promise<void> {
  await OBR.modal.open({
    id: modalId,
    url: `/src/action/action.html?${query}`,
    fullScreen: true,
    hideBackdrop: false,
  });
}

// Open spacious studio modal sized within Owlbear Rodeo modal padding to avoid outer scrollbars
export async function openDirectorStudioModal(modalId: string, query: string): Promise<void> {
  const [vw, vh] = await Promise.all([
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
  ]);
  const width = Math.max(880, Math.min(vw - 48, Math.floor(vw * 0.92)));
  const height = Math.max(520, Math.min(vh - 64, Math.floor(vh * 0.86)));

  await OBR.modal.open({
    id: modalId,
    url: `/src/action/action.html?${query}`,
    width,
    height,
    fullScreen: false,
  });
}

// Open the unified top-center return bar popover for both players and GM
export async function openTheaterReturnBar(
  role: "gm" | "player" = "player",
  mode?: "map" | "slideshow"
): Promise<void> {
  const query = new URLSearchParams({ returnbar: "true", role });
  if (mode) query.set("mode", mode);

  await OBR.popover.open({
    id: THEATER_RETURN_BAR_ID,
    url: `/src/action/action.html?${query.toString()}`,
    height: 60,
    width: 348,
    disableClickAway: true,
    anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
    transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
  });
}

export interface MapTheaterGmResumeState {
  studioMode: "live" | "script";
  activeScriptId: string;
  activeBeatIdx: number;
  initialSnapshot: Array<{
    id: string;
    x: number;
    y: number;
    visible: boolean;
  }>;
}

export function saveMapTheaterGmResume(state: MapTheaterGmResumeState | null): void {
  const key = `${MAP_THEATER_GM_RESUME_PREFIX}${OBR.room.id}`;
  try {
    if (!state) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function loadMapTheaterGmResume(): MapTheaterGmResumeState | null {
  try {
    const raw = sessionStorage.getItem(`${MAP_THEATER_GM_RESUME_PREFIX}${OBR.room.id}`);
    return raw ? (JSON.parse(raw) as MapTheaterGmResumeState) : null;
  } catch {
    return null;
  }
}

let mapCacheWriteTimer: ReturnType<typeof setTimeout> | null = null;

export function saveMapTheaterCache(state: MapTheaterState | null, immediate = false): void {
  const key = `${MAP_THEATER_CACHE_PREFIX}${OBR.room.id}`;
  if (mapCacheWriteTimer) {
    clearTimeout(mapCacheWriteTimer);
    mapCacheWriteTimer = null;
  }
  if (!state) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
    return;
  }
  if (immediate) {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
    return;
  }
  mapCacheWriteTimer = setTimeout(() => {
    mapCacheWriteTimer = null;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, 240);
}

export function loadMapTheaterCache(): MapTheaterState | null {
  try {
    const raw = localStorage.getItem(`${MAP_THEATER_CACHE_PREFIX}${OBR.room.id}`);
    return raw ? (JSON.parse(raw) as MapTheaterState) : null;
  } catch {
    return null;
  }
}