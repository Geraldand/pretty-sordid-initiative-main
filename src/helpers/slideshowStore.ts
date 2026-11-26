import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const SLIDESHOW_CHANNEL = getPluginId("slideshow-sync");
export const SLIDESHOW_MODAL_ID = getPluginId("slideshow-modal");

const GM_CHAPTERS_PREFIX = "pretty-sordid-initiative/slides-gm/";
const PLAYER_CHAPTERS_PREFIX = "pretty-sordid-initiative/slides-player/";
const LIVE_SESSION_PREFIX = "pretty-sordid-initiative/slides-live/";
const IDB_NAME = "pretty-sordid-initiative-db";
const IDB_STORE = "kv";
const IDB_GM_GLOBAL_KEY = "gm_chapters_global";
const CHUNK_SIZE = 3800;

export type SpeakerPosition = "left" | "center" | "right";
export type SlideLayout = "vn" | "cinematic" | "letter";
export type SlideTransition = "fade" | "blackout" | "kenburns";
export type SlideFilter = "none" | "sepia" | "crimson" | "midnight";
export type SlideSoundEffect = "switch" | "none";

export interface SlideCrop {
  x: number;
  y: number;
  scale: number;
}

export const DEFAULT_SLIDE_CROP: SlideCrop = {
  x: 50,
  y: 50,
  scale: 1,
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
  rightPortraitUrl?: string;
  activeSpeakerSide?: "left" | "right" | "center" | "none";
  speakerColor?: string;
  transition?: SlideTransition;
  filter?: SlideFilter;
  typewriter?: boolean;
  soundEffect?: SlideSoundEffect;
  dmNote?: string;
}

export interface SlideshowChapter {
  id: string;
  title: string;
  slides: SlideEntry[];
  unlocked: boolean;
  updatedAt: number;
}

export interface LiveSlideshowSession {
  chapter: SlideshowChapter;
  slideIndex: number;
  targetPlayerIds: string[];
  presenterId: string;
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

function openSlideshowDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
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

// Collect legacy localStorage chapters across rooms for seamless migration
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

// Synchronous compatibility helpers kept for current views during staged rollout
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
  try {
    const prefix = isGM ? GM_CHAPTERS_PREFIX : PLAYER_CHAPTERS_PREFIX;
    localStorage.setItem(`${prefix}${OBR.room.id}`, JSON.stringify(chapters));
  } catch {
    // Ignore localStorage quota errors because IndexedDB holds the full copy
  }
}

export function saveUnlockedChapterForPlayer(chapter: SlideshowChapter): void {
  const unlockedChapter: SlideshowChapter = { ...chapter, unlocked: true };
  loadChaptersFromIDB(false).then((existing) => {
    const idx = existing.findIndex((c) => c.id === chapter.id);
    const next =
      idx !== -1
        ? existing.map((c) => (c.id === chapter.id ? unlockedChapter : c))
        : [unlockedChapter, ...existing];
    savePlayerChaptersToIDB(next);
  });
  const localExisting = loadLocalChapters(false);
  const idx = localExisting.findIndex((c) => c.id === chapter.id);
  const nextLocal =
    idx !== -1
      ? localExisting.map((c) => (c.id === chapter.id ? unlockedChapter : c))
      : [unlockedChapter, ...localExisting];
  saveLocalChapters(false, nextLocal);
}

export function savePlayerLibrary(publicChapters: SlideshowChapter[]): void {
  const safeList = publicChapters.filter((c) => c.unlocked);
  savePlayerChaptersToIDB(safeList).catch(() => {});
  saveLocalChapters(false, safeList);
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

// Send arbitrarily sized slideshow payloads safely in chunks over OBR broadcast
export async function sendSlideshowBroadcast(payload: Record<string, any>): Promise<void> {
  const serialized = JSON.stringify(payload);
  if (serialized.length <= CHUNK_SIZE) {
    await OBR.broadcast.sendMessage(SLIDESHOW_CHANNEL, { __single: true, data: serialized }, { destination: "ALL" });
    return;
  }

  const messageId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const total = Math.ceil(serialized.length / CHUNK_SIZE);

  for (let index = 0; index < total; index++) {
    const chunk = serialized.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE);
    await OBR.broadcast.sendMessage(
      SLIDESHOW_CHANNEL,
      { __isChunk: true, messageId, index, total, chunk },
      { destination: "ALL" }
    );
    if (index < total - 1) await wait(12);
  }
}

// Reassemble chunked broadcast packets and invoke callback once complete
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

// Compress local image files to lightweight WebP for fast room broadcasting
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