import OBR, { Metadata } from "@owlbear-rodeo/sdk";
import { getPluginId } from "./getPluginId";

export const COLLAB_META_KEY = getPluginId("collabState");
const BOUND_TOKEN_PREFIX = "pretty-sordid-initiative/bound-token/";

export const TIME_PERIODS = [
  {
    id: "dawn",
    label: "黎明",
    startMinute: 240,
    accent: "#fbbf24",
    cardGradient: "linear-gradient(135deg, rgba(251,191,36,0.24), rgba(244,114,182,0.16))",
    pageBackground: "linear-gradient(180deg, #32283d 0%, #242136 45%, #1d1e2f 100%)",
  },
  {
    id: "morning",
    label: "上午",
    startMinute: 480,
    accent: "#38bdf8",
    cardGradient: "linear-gradient(135deg, rgba(56,189,248,0.22), rgba(52,211,153,0.12))",
    pageBackground: "linear-gradient(180deg, #1d2d42 0%, #1f273b 45%, #1c2033 100%)",
  },
  {
    id: "noon",
    label: "正午",
    startMinute: 720,
    accent: "#60a5fa",
    cardGradient: "linear-gradient(135deg, rgba(59,130,246,0.24), rgba(250,204,21,0.12))",
    pageBackground: "linear-gradient(180deg, #213049 0%, #20283e 45%, #1d2134 100%)",
  },
  {
    id: "dusk",
    label: "黃昏",
    startMinute: 960,
    accent: "#fb923c",
    cardGradient: "linear-gradient(135deg, rgba(249,115,22,0.26), rgba(168,85,247,0.18))",
    pageBackground: "linear-gradient(180deg, #362535 0%, #282138 45%, #1e1d30 100%)",
  },
  {
    id: "night",
    label: "夜晚",
    startMinute: 1200,
    accent: "#818cf8",
    cardGradient: "linear-gradient(135deg, rgba(99,102,241,0.24), rgba(30,27,75,0.48))",
    pageBackground: "linear-gradient(180deg, #1b1e3b 0%, #1c2036 45%, #181a2c 100%)",
  },
  {
    id: "midnight",
    label: "深夜",
    startMinute: 0,
    accent: "#a78bfa",
    cardGradient: "linear-gradient(135deg, rgba(139,92,246,0.22), rgba(15,23,42,0.6))",
    pageBackground: "linear-gradient(180deg, #17162b 0%, #17182b 45%, #131424 100%)",
  },
] as const;

export const WEATHER_OPTIONS = ["晴朗", "微風", "陰天", "細雨", "暴雨", "濃霧", "降雪"] as const;

export type EnvRuleGroup =
  | "光照與遮蔽"
  | "地形與空間"
  | "氣候與災害"
  | "地城危害"
  | "魔法領域";

export interface OfficialEnvPreset {
  id: string;
  group: EnvRuleGroup;
  iconKey: string;
  label: string;
  detail: string;
  tone: "info" | "warn" | "danger" | "buff";
}

export const ENV_RULE_PRESETS: OfficialEnvPreset[] = [
  // Light and Obscurement
  {
    id: "dim-light",
    group: "光照與遮蔽",
    iconKey: "dim",
    label: "微光光照",
    detail: "造成輕度遮蔽，依賴視覺的感知察覺檢定具有劣勢。",
    tone: "warn",
  },
  {
    id: "darkness",
    group: "光照與遮蔽",
    iconKey: "dark",
    label: "完全黑暗",
    detail: "造成重度遮蔽，無黑暗視覺或盲視者視同陷入目盲狀態。",
    tone: "danger",
  },
  {
    id: "lightly-obscured",
    group: "光照與遮蔽",
    iconKey: "fog",
    label: "輕度遮蔽",
    detail: "薄霧、稀疏枝葉或黃昏陰影，依賴視覺的察覺檢定具劣勢。",
    tone: "warn",
  },
  {
    id: "heavily-obscured",
    group: "光照與遮蔽",
    iconKey: "smoke",
    label: "重度遮蔽",
    detail: "濃霧、濃煙或茂密叢林，視線完全受阻，視同陷入目盲狀態。",
    tone: "danger",
  },
  // Terrain and Space
  {
    id: "difficult-terrain",
    group: "地形與空間",
    iconKey: "terrain",
    label: "困難地形",
    detail: "瓦礫、泥濘或陡坡，每移動 1 呎需額外消耗 1 呎移動力。",
    tone: "warn",
  },
  {
    id: "slippery-ice",
    group: "地形與空間",
    iconKey: "ice",
    label: "濕滑冰面",
    detail: "視同困難地形，首次進入或在其上移動需通過 DC 10 敏捷體操檢定否則倒地。",
    tone: "info",
  },
  {
    id: "thin-ice",
    group: "地形與空間",
    iconKey: "thinice",
    label: "薄冰表面",
    detail: "冰層承重極低，當重物或生物停留超重時碎裂，墜入下方冰冷水域。",
    tone: "warn",
  },
  {
    id: "underwater",
    group: "地形與空間",
    iconKey: "water",
    label: "水下作戰",
    detail: "無游泳速度者近戰非穿刺攻擊具劣勢，遠程武器逾常規射程自動失手，全體具火焰抗性。",
    tone: "info",
  },
  {
    id: "frigid-water",
    group: "地形與空間",
    iconKey: "frigid",
    label: "冰冷水域",
    detail: "浸入冰水逾體質值分鐘數後，每額外 1 分鐘需通過 DC 10 體質豁免否則獲得 1 級力竭。",
    tone: "danger",
  },
  {
    id: "deep-water",
    group: "地形與空間",
    iconKey: "deepwater",
    label: "深水高壓",
    detail: "水深超過 100 呎，未適應深海環境且無游泳速度者每小時游泳視同兩小時耗力。",
    tone: "info",
  },
  {
    id: "squeezing",
    group: "地形與空間",
    iconKey: "squeeze",
    label: "狹窄擠壓",
    detail: "穿過小一體型空間時移動力消耗加倍，攻擊檢定與敏捷豁免具劣勢，受擊具優勢。",
    tone: "warn",
  },
  {
    id: "high-altitude",
    group: "地形與空間",
    iconKey: "altitude",
    label: "高空稀薄",
    detail: "海拔超過一萬呎，未適應高海拔者每小時旅行視同兩小時計算。",
    tone: "info",
  },
  // Weather and Hazards
  {
    id: "strong-wind",
    group: "氣候與災害",
    iconKey: "wind",
    label: "強風呼嘯",
    detail: "遠程武器攻擊具劣勢，依賴聽覺的察覺檢定具劣勢，驅散霧氣並熄滅無遮蔽火苗。",
    tone: "info",
  },
  {
    id: "heavy-rain",
    group: "氣候與災害",
    iconKey: "rain",
    label: "傾盆暴雨",
    detail: "造成輕度遮蔽並熄滅露天火焰，依賴視覺與聽覺的察覺檢定皆具劣勢。",
    tone: "info",
  },
  {
    id: "extreme-cold",
    group: "氣候與災害",
    iconKey: "cold",
    label: "極度嚴寒",
    detail: "缺乏抗性或防寒裝備者，每小時需通過 DC 10 體質豁免否則獲得 1 級力竭。",
    tone: "danger",
  },
  {
    id: "extreme-heat",
    group: "氣候與災害",
    iconKey: "heat",
    label: "酷熱高溫",
    detail: "無抗性或充足飲水者，每小時需通過體質豁免否則獲得 1 級力竭，穿中重甲具劣勢。",
    tone: "danger",
  },
  {
    id: "toxic-miasma",
    group: "氣候與災害",
    iconKey: "poison",
    label: "毒霧瘴氣",
    detail: "在區域內開始回合或首次進入時需進行體質豁免，失敗則陷入中毒狀態或承受毒素傷害。",
    tone: "danger",
  },
  // Dungeon Hazards
  {
    id: "inferno",
    group: "地城危害",
    iconKey: "inferno",
    label: "烈焰火場",
    detail: "熊熊火海區域，首次進入或於其中結束回合的生物將承受火焰傷害並可能起火燃燒。",
    tone: "danger",
  },
  {
    id: "giant-webs",
    group: "地城危害",
    iconKey: "web",
    label: "厚重蛛網",
    detail: "視同困難地形並造成輕度遮蔽，進入時需通過敏捷豁免否則陷入束縛，遇火易燃。",
    tone: "warn",
  },
  {
    id: "quicksand",
    group: "地城危害",
    iconKey: "quicksand",
    label: "流沙泥潭",
    detail: "進入後立即陷入束縛並緩慢下沉，需消耗動作通過力量運動檢定方能脫困。",
    tone: "warn",
  },
  // Magical Zones
  {
    id: "antimagic-field",
    group: "魔法領域",
    iconKey: "antimagic",
    label: "死魔領域",
    detail: "區域內無法施法或啟動魔法物品，既有法術效果與魔法召喚物暫時受到壓制。",
    tone: "danger",
  },
  {
    id: "wild-magic",
    group: "魔法領域",
    iconKey: "wild",
    label: "狂野魔法",
    detail: "施展一環或更高環階法術時，魔法能量極不穩定，可能觸發狂野魔法浪湧。",
    tone: "warn",
  },
  {
    id: "hallowed-ground",
    group: "魔法領域",
    iconKey: "holy",
    label: "神聖領域",
    detail: "天界、元素、妖精、邪魔與不死生物無法進入，且區域內盟友免疫魅惑與恐慌。",
    tone: "buff",
  },
  {
    id: "desecrated-ground",
    group: "魔法領域",
    iconKey: "unholy",
    label: "褻瀆領域",
    detail: "不死生物在區域內進行攻擊檢定與豁免檢定時具有優勢。",
    tone: "danger",
  },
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

export interface CampRestState {
  restType: "short" | "long";
  readyTokenIds: string[];
  advanceClock: boolean;
}

export interface RoomCollabState {
  day: number;
  minuteOfDay: number;
  timeIndex: number;
  weatherIndex: number;
  elapsedMinutes: number;
  timers: ExplorationTimer[];
  deadlines: StoryDeadline[];
  envRules: SceneEnvRule[];
  campRest: CampRestState;
  perTurnStatusTick: boolean;
}

export const DEFAULT_COLLAB_STATE: RoomCollabState = {
  day: 1,
  minuteOfDay: 480,
  timeIndex: 1,
  weatherIndex: 0,
  elapsedMinutes: 0,
  timers: [],
  deadlines: [],
  envRules: [],
  campRest: {
    restType: "short",
    readyTokenIds: [],
    advanceClock: true,
  },
  perTurnStatusTick: true,
};

// Map minute of day 0..1439 into the 6 four-hour periods
export function getPeriodIndexFromMinute(minuteOfDay: number): number {
  const m = ((Math.floor(minuteOfDay) % 1440) + 1440) % 1440;
  if (m < 240) return 5;
  if (m < 480) return 0;
  if (m < 720) return 1;
  if (m < 960) return 2;
  if (m < 1200) return 3;
  return 4;
}

// Format minute of day into 24-hour HH:MM string
export function formatClock24(minuteOfDay: number): string {
  const m = ((Math.floor(minuteOfDay) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

// Advance world clock by arbitrary minutes with exact period and day rollover
export function advanceCollabClock(
  state: RoomCollabState,
  addedMinutes: number
): {
  nextState: RoomCollabState;
  daysPassed: number;
  expiredTimers: string[];
  reachedDeadlines: string[];
} {
  const safeAdd = Math.max(0, Math.round(addedMinutes));
  const totalMin = state.minuteOfDay + safeAdd;
  const daysPassed = Math.floor(totalMin / 1440);
  const nextMinuteOfDay = ((totalMin % 1440) + 1440) % 1440;
  const nextDay = Math.max(1, state.day + daysPassed);
  const nextTimeIndex = getPeriodIndexFromMinute(nextMinuteOfDay);

  const expiredTimers: string[] = [];
  const nextTimers = state.timers.map((t) => {
    const rem = Math.max(0, t.remainingMin - safeAdd);
    if (t.remainingMin > 0 && rem === 0) expiredTimers.push(t.name);
    return { ...t, remainingMin: rem };
  });

  const reachedDeadlines: string[] = [];
  const nextDeadlines = state.deadlines.map((d) => {
    if (daysPassed <= 0) return d;
    const rem = Math.max(0, d.remainingDays - daysPassed);
    if (d.remainingDays > 0 && rem === 0) reachedDeadlines.push(d.title);
    return { ...d, remainingDays: rem };
  });

  return {
    nextState: {
      ...state,
      day: nextDay,
      minuteOfDay: nextMinuteOfDay,
      timeIndex: nextTimeIndex,
      elapsedMinutes: state.elapsedMinutes + safeAdd,
      timers: nextTimers,
      deadlines: nextDeadlines,
    },
    daysPassed,
    expiredTimers,
    reachedDeadlines,
  };
}

// Jump directly to the starting hour of a selected 4-hour period
export function setCollabPeriod(state: RoomCollabState, periodIndex: number): RoomCollabState {
  const target = TIME_PERIODS[periodIndex] || TIME_PERIODS[0];
  return {
    ...state,
    minuteOfDay: target.startMinute,
    timeIndex: periodIndex,
  };
}

function rehydrateEnvRules(rawList: unknown): SceneEnvRule[] {
  if (!Array.isArray(rawList)) return [];
  const result: SceneEnvRule[] = [];
  for (const entry of rawList) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Partial<SceneEnvRule>;
    const preset = ENV_RULE_PRESETS.find(
      (p) =>
        (item.id && p.id === item.id) ||
        (item.label && p.label === item.label) ||
        (item.iconKey && p.iconKey === item.iconKey)
    );
    if (preset) {
      result.push({
        id: preset.id,
        iconKey: preset.iconKey,
        label: preset.label,
        detail: preset.detail,
        tone: preset.tone,
      });
    } else if (item.id && item.label) {
      result.push({
        id: item.id,
        iconKey: item.iconKey,
        label: item.label,
        detail: item.detail || "",
        tone: item.tone || "info",
      });
    }
  }
  return result;
}

function shrinkDataUrl(dataUrl: string, size = 48): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL("image/webp", 0.6));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function stripNullish<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== null && v !== undefined)
      .map((v) => stripNullish(v)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== null && v !== undefined) {
        out[k] = stripNullish(v);
      }
    }
    return out as T;
  }
  return value;
}

export function parseCollabState(meta: Metadata): RoomCollabState {
  const saved = meta[COLLAB_META_KEY] as Partial<RoomCollabState> | undefined;
  if (!saved || typeof saved !== "object") return { ...DEFAULT_COLLAB_STATE };

  const fallbackIndex =
    typeof saved.timeIndex === "number" && saved.timeIndex >= 0 && saved.timeIndex < TIME_PERIODS.length
      ? saved.timeIndex
      : DEFAULT_COLLAB_STATE.timeIndex;
  const minuteOfDay =
    typeof saved.minuteOfDay === "number" && !isNaN(saved.minuteOfDay)
      ? ((Math.floor(saved.minuteOfDay) % 1440) + 1440) % 1440
      : TIME_PERIODS[fallbackIndex].startMinute;

  return {
    day: typeof saved.day === "number" ? Math.max(1, saved.day) : DEFAULT_COLLAB_STATE.day,
    minuteOfDay,
    timeIndex: getPeriodIndexFromMinute(minuteOfDay),
    weatherIndex: typeof saved.weatherIndex === "number" ? saved.weatherIndex : DEFAULT_COLLAB_STATE.weatherIndex,
    elapsedMinutes: typeof saved.elapsedMinutes === "number" ? saved.elapsedMinutes : DEFAULT_COLLAB_STATE.elapsedMinutes,
    timers: Array.isArray(saved.timers) ? saved.timers : [],
    deadlines: Array.isArray(saved.deadlines) ? saved.deadlines : [],
    envRules: rehydrateEnvRules(saved.envRules),
    campRest: {
      restType: saved.campRest?.restType === "long" ? "long" : "short",
      readyTokenIds: Array.isArray(saved.campRest?.readyTokenIds) ? saved.campRest.readyTokenIds : [],
      advanceClock: saved.campRest?.advanceClock !== false,
    },
    perTurnStatusTick: saved.perTurnStatusTick !== false,
  };
}

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(value: unknown): number {
  try {
    const str = typeof value === "string" ? value : JSON.stringify(value);
    return utf8Encoder.encode(str || "").length;
  } catch {
    return 0;
  }
}

export async function saveCollabState(next: RoomCollabState): Promise<void> {
  const compactEnvRules = next.envRules.map((rule) => {
    const preset = ENV_RULE_PRESETS.find((p) => p.id === rule.id || p.label === rule.label);
    return preset ? { id: preset.id } : rule;
  });

  const normalizedMinute = ((Math.floor(next.minuteOfDay) % 1440) + 1440) % 1440;
  const cleanPayload = stripNullish({
    day: Math.max(1, next.day),
    minuteOfDay: normalizedMinute,
    timeIndex: getPeriodIndexFromMinute(normalizedMinute),
    weatherIndex: next.weatherIndex,
    elapsedMinutes: next.elapsedMinutes,
    timers: next.timers,
    deadlines: next.deadlines,
    envRules: compactEnvRules,
    campRest: {
      restType: next.campRest.restType,
      readyTokenIds: next.campRest.readyTokenIds,
      advanceClock: next.campRest.advanceClock,
    },
    perTurnStatusTick: next.perTurnStatusTick !== false,
  });

  const legacyKey = getPluginId("explorationState");
  const customKey = getPluginId("customStatuses");
  const updates: Record<string, unknown> = {
    [COLLAB_META_KEY]: cleanPayload,
  };

  try {
    const roomMeta = await OBR.room.getMetadata();

    if (roomMeta[legacyKey] !== undefined) {
      updates[legacyKey] = undefined;
    }

    const rawCustom = roomMeta[customKey];
    if (Array.isArray(rawCustom)) {
      const needsShrink = getUtf8ByteLength(rawCustom) > 5500;
      const sanitizedCustom = await Promise.all(
        rawCustom.map(async (entry: any) => {
          const base = stripNullish(entry);
          if (
            needsShrink &&
            base &&
            typeof base.iconUrl === "string" &&
            base.iconUrl.startsWith("data:image/") &&
            base.iconUrl.length > 900
          ) {
            const smaller = await shrinkDataUrl(base.iconUrl, 40);
            return { ...base, iconUrl: smaller };
          }
          return base;
        })
      );
      if (needsShrink) {
        updates[customKey] = sanitizedCustom;
      }
    }

    const projected = { ...roomMeta, ...updates };
    if (getUtf8ByteLength(projected) > 15200) {
      OBR.notification.show("房間狀態資料接近 16KB 上限，請減少自訂狀態圖片", "WARNING").catch(() => {});
    }

    await OBR.room.setMetadata(updates);
  } catch (err) {
    console.error("Failed to update room metadata", err);
  }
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