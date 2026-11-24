import OBR, { Metadata } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const COLLAB_META_KEY = getPluginId("collabState");
const BOUND_TOKEN_PREFIX = "pretty-sordid-initiative/bound-token/";

export const TIME_PERIODS = [
  {
    id: "dawn",
    label: "黎明",
    accent: "#fbbf24",
    cardGradient: "linear-gradient(135deg, rgba(251,191,36,0.24), rgba(244,114,182,0.16))",
    pageBackground: "linear-gradient(180deg, #32283d 0%, #242136 45%, #1d1e2f 100%)",
  },
  {
    id: "morning",
    label: "上午",
    accent: "#38bdf8",
    cardGradient: "linear-gradient(135deg, rgba(56,189,248,0.22), rgba(52,211,153,0.12))",
    pageBackground: "linear-gradient(180deg, #1d2d42 0%, #1f273b 45%, #1c2033 100%)",
  },
  {
    id: "noon",
    label: "正午",
    accent: "#60a5fa",
    cardGradient: "linear-gradient(135deg, rgba(59,130,246,0.24), rgba(250,204,21,0.12))",
    pageBackground: "linear-gradient(180deg, #213049 0%, #20283e 45%, #1d2134 100%)",
  },
  {
    id: "dusk",
    label: "黃昏",
    accent: "#fb923c",
    cardGradient: "linear-gradient(135deg, rgba(249,115,22,0.26), rgba(168,85,247,0.18))",
    pageBackground: "linear-gradient(180deg, #362535 0%, #282138 45%, #1e1d30 100%)",
  },
  {
    id: "night",
    label: "夜晚",
    accent: "#818cf8",
    cardGradient: "linear-gradient(135deg, rgba(99,102,241,0.24), rgba(30,27,75,0.48))",
    pageBackground: "linear-gradient(180deg, #1b1e3b 0%, #1c2036 45%, #181a2c 100%)",
  },
  {
    id: "midnight",
    label: "深夜",
    accent: "#a78bfa",
    cardGradient: "linear-gradient(135deg, rgba(139,92,246,0.22), rgba(15,23,42,0.6))",
    pageBackground: "linear-gradient(180deg, #17162b 0%, #17182b 45%, #131424 100%)",
  },
] as const;

export const WEATHER_OPTIONS = ["晴朗", "微風", "陰天", "細雨", "暴雨", "濃霧", "降雪"] as const;

export const ENV_RULE_PRESETS = [
  { id: "dim", iconKey: "dim", label: "微光", detail: "依賴視覺的察覺檢定具有劣勢", tone: "warn" as const },
  { id: "dark", iconKey: "dark", label: "黑暗", detail: "無黑暗視覺者陷入目盲狀態", tone: "danger" as const },
  { id: "terrain", iconKey: "terrain", label: "困難地形", detail: "每移動 1 呎需消耗 2 呎移動力", tone: "warn" as const },
  { id: "wind", iconKey: "wind", label: "強風", detail: "遠程武器攻擊與聽覺察覺具劣勢", tone: "info" as const },
  { id: "holy", iconKey: "holy", label: "神聖", detail: "不死生物與邪魔受區域壓制", tone: "buff" as const },
  { id: "antimagic", iconKey: "antimagic", label: "反魔", detail: "區域內無法施法且魔法暫時失效", tone: "danger" as const },
];

export interface ExplorationTimer {
  id: string;
  name: string;
  remainingMin: number;
  maxMin: number;
}

export interface StoryDeadline {
  id: string;
  title: string;
  remainingDays: number;
  maxDays: number;
  color: string;
}

export interface SceneEnvRule {
  id: string;
  iconKey?: string;
  label: string;
  detail: string;
  tone: "info" | "warn" | "danger" | "buff";
}

export interface ProgressClock {
  id: string;
  name: string;
  segments: 4 | 6 | 8 | 12;
  filled: number;
  color: string;
}

export type RollAdvantageMode = "normal" | "advantage" | "disadvantage";
export type GroupCheckResolution = "individual" | "group";

export interface GroupCheckResult {
  raw: number;
  rolls?: number[];
  total: number;
}

export interface GroupCheckState {
  active: boolean;
  checkId: string;
  typeId: string;
  label: string;
  customTitle: string;
  kind: "skill" | "save";
  dc: number;
  hideDc: boolean;
  advantageMode: RollAdvantageMode;
  resolutionMode: GroupCheckResolution;
  results: Record<string, GroupCheckResult>;
}

export interface RoomCollabState {
  day: number;
  timeIndex: number;
  weatherIndex: number;
  elapsedMinutes: number;
  timers: ExplorationTimer[];
  deadlines: StoryDeadline[];
  envRules: SceneEnvRule[];
  clocks: ProgressClock[];
  groupCheck: GroupCheckState;
}

export const DEFAULT_COLLAB_STATE: RoomCollabState = {
  day: 1,
  timeIndex: 1,
  weatherIndex: 0,
  elapsedMinutes: 0,
  timers: [],
  deadlines: [],
  envRules: [],
  clocks: [],
  groupCheck: {
    active: false,
    checkId: "",
    typeId: "stealth",
    label: "隱匿",
    customTitle: "",
    kind: "skill",
    dc: 12,
    hideDc: true,
    advantageMode: "normal",
    resolutionMode: "individual",
    results: {},
  },
};

export function parseCollabState(meta: Metadata): RoomCollabState {
  const saved = meta[COLLAB_META_KEY] as Partial<RoomCollabState> | undefined;
  if (!saved) return { ...DEFAULT_COLLAB_STATE };
  return {
    ...DEFAULT_COLLAB_STATE,
    ...saved,
    timers: Array.isArray(saved.timers) ? saved.timers : [],
    deadlines: Array.isArray(saved.deadlines) ? saved.deadlines : [],
    envRules: Array.isArray(saved.envRules) ? saved.envRules : [],
    clocks: Array.isArray(saved.clocks) ? saved.clocks : [],
    groupCheck: {
      ...DEFAULT_COLLAB_STATE.groupCheck,
      ...(saved.groupCheck || {}),
    },
  };
}

export async function saveCollabState(next: RoomCollabState): Promise<void> {
  await OBR.room.setMetadata({ [COLLAB_META_KEY]: next });
}

export function getBoundTokenId(): string | null {
  try {
    return localStorage.getItem(`${BOUND_TOKEN_PREFIX}${OBR.room.id}`);
  } catch {
    return null;
  }
}

export function setBoundTokenId(tokenId: string | null): void {
  try {
    const key = `${BOUND_TOKEN_PREFIX}${OBR.room.id}`;
    if (!tokenId) localStorage.removeItem(key);
    else localStorage.setItem(key, tokenId);
  } catch {
    // Ignore storage quota errors
  }
}

export async function openCenteredSubModal(
  modalId: string,
  query: string,
  maxWidth: number,
  maxHeight: number
): Promise<void> {
  const [vw, vh] = await Promise.all([
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
  ]);
  const width = Math.min(maxWidth, Math.max(360, Math.floor(vw * 0.88)));
  const height = Math.min(maxHeight, Math.max(420, Math.floor(vh * 0.86)));

  await OBR.modal.open({
    id: modalId,
    url: `/src/action/action.html?${query}`,
    width,
    height,
    fullScreen: false,
  });
}