import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const RANDOM_PICK_CHANNEL = getPluginId("random-pick");
export const RANDOM_PICK_TOAST_ID = getPluginId("random-pick-toast");
export const RANDOM_PICK_MODAL_ID = getPluginId("random-pick-modal");

const LATEST_RANDOM_PICK_KEY = "pretty-sordid-initiative/latest-random-pick";

export interface RandomPickCandidate {
  id: string;
  name: string;
  url: string;
}

export interface RandomPickPayload {
  drawId: string;
  candidates: RandomPickCandidate[];
  winnerIds: string[];
  drawCount: number;
  startedAt: number;
}

export function pickUniqueRandomIds(
  candidates: RandomPickCandidate[],
  drawCount: number
): string[] {
  const pool = [...candidates];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const safeCount = Math.max(1, Math.min(pool.length, Math.round(drawCount)));
  return pool.slice(0, safeCount).map((c) => c.id);
}

export function storeLatestRandomPick(payload: RandomPickPayload): void {
  try {
    localStorage.setItem(LATEST_RANDOM_PICK_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function readLatestRandomPick(): RandomPickPayload | null {
  try {
    const raw = localStorage.getItem(LATEST_RANDOM_PICK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RandomPickPayload;
    if (!parsed || !parsed.drawId || !Array.isArray(parsed.candidates)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function broadcastRandomPick(payload: RandomPickPayload): Promise<void> {
  storeLatestRandomPick(payload);
  await OBR.broadcast.sendMessage(
    RANDOM_PICK_CHANNEL,
    { type: "RANDOM_PICK_START", payload },
    { destination: "ALL" }
  );
}
