import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const SLIDESHOW_CHANNEL = getPluginId("slideshow-sync");
export const SLIDESHOW_MODAL_ID = getPluginId("slideshow-modal");
const GM_CHAPTERS_PREFIX = "pretty-sordid-initiative/slides-gm/";
const PLAYER_CHAPTERS_PREFIX = "pretty-sordid-initiative/slides-player/";
const LIVE_SESSION_PREFIX = "pretty-sordid-initiative/slides-live/";
const CHUNK_SIZE = 3800;

export type SpeakerPosition = "left" | "center" | "right";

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
  bgCrop?: SlideCrop;
  title?: string;
  speakerImageUrl?: string;
  speakerPosition?: SpeakerPosition;
  speakerCrop?: SlideCrop;
  caption: string;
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
  try {
    const prefix = isGM ? GM_CHAPTERS_PREFIX : PLAYER_CHAPTERS_PREFIX;
    localStorage.setItem(`${prefix}${OBR.room.id}`, JSON.stringify(chapters));
  } catch (err) {
    console.error("Failed to save slideshow chapters", err);
  }
}

export function saveUnlockedChapterForPlayer(chapter: SlideshowChapter): void {
  const existing = loadLocalChapters(false);
  const idx = existing.findIndex((c) => c.id === chapter.id);
  const unlockedChapter: SlideshowChapter = { ...chapter, unlocked: true };
  const next =
    idx !== -1
      ? existing.map((c) => (c.id === chapter.id ? unlockedChapter : c))
      : [unlockedChapter, ...existing];
  saveLocalChapters(false, next);
}

// Replace player local library with the exact public chapters pushed by GM
export function savePlayerLibrary(publicChapters: SlideshowChapter[]): void {
  const safeList = publicChapters.filter((c) => c.unlocked);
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