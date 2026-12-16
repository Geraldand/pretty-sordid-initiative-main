import { startTransition, useCallback, useEffect, useState, useRef, useMemo } from "react";
import OBR, { Image as ObrImage, Item, isImage, Player } from "@owlbear-rodeo/sdk";
import {
  Box,
  Stack,
  Typography,
  Button,
  IconButton,
  Chip,
  Checkbox,
  Slider,
  useTheme,
} from "@mui/material";
import ExitToAppRoundedIcon from "@mui/icons-material/ExitToAppRounded";
import CloseIcon from "@mui/icons-material/Close";
import CastConnectedRoundedIcon from "@mui/icons-material/CastConnectedRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import ZoomInRoundedIcon from "@mui/icons-material/ZoomInRounded";
import ZoomOutRoundedIcon from "@mui/icons-material/ZoomOutRounded";
import CenterFocusStrongRoundedIcon from "@mui/icons-material/CenterFocusStrongRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SkipPreviousRoundedIcon from "@mui/icons-material/SkipPreviousRounded";
import SkipNextRoundedIcon from "@mui/icons-material/SkipNextRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import PauseRoundedIcon from "@mui/icons-material/PauseRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import BookmarkAddRoundedIcon from "@mui/icons-material/BookmarkAddRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import RestoreRoundedIcon from "@mui/icons-material/RestoreRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffRoundedIcon from "@mui/icons-material/VideocamOffRounded";
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import SubtitlesRoundedIcon from "@mui/icons-material/SubtitlesRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import RouteRoundedIcon from "@mui/icons-material/RouteRounded";
import PanToolRoundedIcon from "@mui/icons-material/PanToolRounded";
import StyleRoundedIcon from "@mui/icons-material/StyleRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import MovieCreationRoundedIcon from "@mui/icons-material/MovieCreationRounded";
import FlashOnRoundedIcon from "@mui/icons-material/FlashOnRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import CleaningServicesRoundedIcon from "@mui/icons-material/CleaningServicesRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import {
  MAP_THEATER_MODAL_ID,
  THEATER_LOCK_CHANNEL_NAME,
  MapTheaterState,
  MapCutsceneScript,
  MapCutsceneBeat,
  MapBeatTokenCue,
  MapBeatAdvanceMode,
  MapSpellCue,
  MapLocationCardStyle,
  TokenCutsceneAction,
  TokenBubbleType,
  TokenRevealStyle,
  TokenMoveStyle,
  TokenPathCurve,
  MapSpeechMode,
  MapCameraMode,
  MapCameraDrift,
  MapBeatTransition,
  MapBubbleTheme,
  SlideFilter,
  SlideMistLayer,
  SlideParticles,
  SlideFrameOverlay,
  SlideImpact,
  SlidePortraitEffect,
  SlideFontStyle,
  SlideTextAnimation,
  SlideTypewriterSpeed,
  MapDirectorPreset,
  MAP_DIRECTOR_PRESETS,
  TheaterActorLibraryEntry,
  TheaterVirtualActor,
  setLiveTheaterBeacon,
  parseLiveTheaterBeacon,
  saveMapTheaterCache,
  loadMapTheaterCache,
  loadMapScriptsFromIDB,
  saveMapScriptsToIDB,
  loadCustomMapPresetsFromIDB,
  saveCustomMapPresetsToIDB,
  loadMapActorLibraryFromIDB,
  saveMapActorLibraryToIDB,
  sendSlideshowBroadcast,
  subscribeSlideshowBroadcast,
  THEATER_RETURN_BAR_ID,
  openTheaterReturnBar,
  saveMapTheaterGmResume,
  loadMapTheaterGmResume,
} from "../helpers/slideshowStore";
import {
  EmbersBridgeSpellEntry,
  EmbersCatalogData,
  EmbersVisualSpawnPacket,
  fetchEmbersCatalog,
  castEmbersSpell,
  clearEmbersRunningSpells,
  isEmbersVisualItem,
  extractTokenEmbersSpells,
  subscribeEmbersVisualSpawns,
} from "../helpers/embersSpellBridge";
import { EmbersSpellThumb } from "../components/EmbersCutsceneEffects";
import { extractCharacterSnapshot } from "../helpers/characterSheetBridge";
import {
  MapCutsceneStage,
  ActiveTokenGlide,
  CameraCommand,
  InlinePromptState,
  getTokenWorldMetrics,
} from "../components/MapCutsceneStage";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound, playSwitchSound } from "../helpers/sound";

const LAYER_ORDER: Record<string, number> = {
  MAP: 1,
  PROP: 2,
  MOUNT: 3,
  CHARACTER: 4,
};

const QUICK_FILTERS: Array<{ id: SlideFilter; label: string }> = [
  { id: "none", label: "原色" },
  { id: "golden", label: "暖金" },
  { id: "sepia", label: "回憶" },
  { id: "emerald", label: "幽林" },
  { id: "midnight", label: "冷夜" },
  { id: "crimson", label: "紅暈" },
  { id: "noir", label: "黑白" },
  { id: "arcaneViolet", label: "秘術" },
  { id: "frostPale", label: "冰霜" },
  { id: "sunset", label: "暮紅" },
  { id: "dreamy", label: "柔光" },
  { id: "toxic", label: "毒瘴" },
  { id: "abyssal", label: "深淵" },
  { id: "parchmentTone", label: "羊皮" },
  { id: "bleachBypass", label: "漂白" },
  { id: "moonlitSilver", label: "月銀" },
];

const QUICK_MIST: Array<{ id: SlideMistLayer; label: string }> = [
  { id: "none", label: "無" },
  { id: "mist", label: "低空薄霧" },
  { id: "darkmist", label: "深淵暗影" },
  { id: "poisonmist", label: "毒沼微瘴" },
  { id: "sunbeams", label: "斜射聖光" },
  { id: "campfireGlow", label: "營火暖光" },
  { id: "moonlight", label: "冷月林影" },
];

const QUICK_PARTICLES: Array<{ id: SlideParticles; label: string }> = [
  { id: "none", label: "無" },
  { id: "starlight", label: "星光" },
  { id: "snow", label: "飄雪" },
  { id: "blizzard", label: "暴雪" },
  { id: "rain", label: "細雨" },
  { id: "stormrain", label: "驟雨" },
  { id: "bloodRain", label: "血雨" },
  { id: "embers", label: "餘燼" },
  { id: "sparks", label: "火花" },
  { id: "dust", label: "浮塵" },
  { id: "arcane", label: "星芒" },
  { id: "runes", label: "符文" },
  { id: "fireflies", label: "螢火" },
  { id: "leaves", label: "落葉" },
  { id: "petals", label: "花瓣" },
  { id: "feathers", label: "白羽" },
  { id: "ash", label: "灰燼" },
  { id: "bubbles", label: "氣泡" },
  { id: "spores", label: "孢子" },
  { id: "bats", label: "蝠群" },
];

const QUICK_FRAMES: Array<{ id: SlideFrameOverlay; label: string }> = [
  { id: "none", label: "無" },
  { id: "letterbox", label: "電影黑邊" },
  { id: "wideCinema", label: "寬銀幕" },
  { id: "curtainFrame", label: "劇院布幕" },
  { id: "filmgrain", label: "老片顆粒" },
  { id: "vignette", label: "深邃暗角" },
  { id: "ornateGold", label: "古典金紋" },
  { id: "crackedRed", label: "危機紅裂" },
  { id: "frostEdge", label: "極地冰霜" },
  { id: "scryingOrb", label: "水晶球框" },
  { id: "shadowTendrils", label: "暗影觸鬚" },
  { id: "divineHalo", label: "神聖光暈" },
  { id: "bloodMoon", label: "血月籠罩" },
  { id: "tacticalHud", label: "戰術準星" },
];

const QUICK_IMPACTS: Array<{ id: SlideImpact; label: string; tone: string }> = [
  { id: "shake", label: "微震", tone: "#fb7185" },
  { id: "heavyShake", label: "地震強震", tone: "#f43f5e" },
  { id: "flash", label: "白光閃現", tone: "#f8fafc" },
  { id: "holyPillar", label: "聖光柱", tone: "#fde047" },
  { id: "lightning", label: "雷鳴雙閃", tone: "#38bdf8" },
  { id: "bloodpulse", label: "血紅脈動", tone: "#ef4444" },
  { id: "voidpulse", label: "暗影壓迫", tone: "#818cf8" },
  { id: "goldflash", label: "聖光閃耀", tone: "#fbbf24" },
  { id: "slashFlash", label: "單刀斬擊", tone: "#fb7185" },
  { id: "crossSlash", label: "交叉雙斬", tone: "#f97316" },
  { id: "shockwave", label: "衝擊波", tone: "#38bdf8" },
  { id: "fireWave", label: "烈焰熱浪", tone: "#fb923c" },
  { id: "frostSnap", label: "寒冰結霜", tone: "#7dd3fc" },
  { id: "arcanePulse", label: "秘術脈衝", tone: "#c084fc" },
  { id: "timeFreeze", label: "時間凝滯", tone: "#cbd5e1" },
  { id: "zoomPunch", label: "鏡頭急推", tone: "#34d399" },
  { id: "chromatic", label: "精神故障", tone: "#a855f7" },
];

const TOKEN_ACTIONS: Array<{ id: TokenCutsceneAction; label: string }> = [
  { id: "hop", label: "連跳" },
  { id: "fright", label: "驚嚇" },
  { id: "lunge", label: "猛撲" },
  { id: "hit", label: "受擊" },
  { id: "rage", label: "狂怒" },
  { id: "float", label: "懸浮" },
  { id: "stealth", label: "潛行" },
  { id: "appear", label: "現身" },
  { id: "spin", label: "旋轉" },
  { id: "slump", label: "失落" },
  { id: "knockdown", label: "倒地" },
  { id: "cast", label: "聚能" },
  { id: "bow", label: "鞠躬" },
  { id: "charge", label: "蓄力" },
  { id: "dodge", label: "閃避" },
  { id: "vanish", label: "消散" },
  { id: "none", label: "復原" },
];

const TOKEN_BUBBLES: Array<{ id: TokenBubbleType; label: string; color: string }> = [
  { id: "exclaim", label: "驚嘆", color: "#fbbf24" },
  { id: "question", label: "疑問", color: "#38bdf8" },
  { id: "anger", label: "怒氣", color: "#fb7185" },
  { id: "silence", label: "無語", color: "#cbd5e1" },
  { id: "sweat", label: "冷汗", color: "#60a5fa" },
  { id: "idea", label: "靈感", color: "#fde047" },
  { id: "heart", label: "愛心", color: "#f472b6" },
  { id: "danger", label: "危急", color: "#ef4444" },
];

const REVEAL_STYLES: Array<{ id: TokenRevealStyle; label: string; color: string }> = [
  { id: "shadow", label: "暗影", color: "#a855f7" },
  { id: "mist", label: "煙霧", color: "#cbd5e1" },
  { id: "holy", label: "聖光", color: "#fde047" },
  { id: "thunder", label: "雷鳴", color: "#38bdf8" },
  { id: "flame", label: "烈焰", color: "#fb923c" },
  { id: "frost", label: "冰晶", color: "#7dd3fc" },
  { id: "arcaneCircle", label: "傳送陣", color: "#c084fc" },
  { id: "ghostFade", label: "幽靈", color: "#2dd4bf" },
  { id: "none", label: "無環", color: "#94a3b8" },
];

const TOKEN_VISUAL_EFFECTS: Array<{ id: SlidePortraitEffect; label: string }> = [
  { id: "normal", label: "原色" },
  { id: "silhouette", label: "黑影" },
  { id: "ghost", label: "靈體" },
  { id: "stone", label: "石雕" },
  { id: "holy", label: "聖光" },
  { id: "crimsonAura", label: "紅壓" },
];

const MOVE_STYLE_OPTIONS: Array<{ id: TokenMoveStyle; label: string; ms: number }> = [
  { id: "walk", label: "緩步走近", ms: 2200 },
  { id: "normal", label: "標準移動", ms: 1150 },
  { id: "dash", label: "疾步衝刺", ms: 460 },
  { id: "teleport", label: "瞬間移動", ms: 260 },
];

const PATH_CURVE_OPTIONS: Array<{ id: TokenPathCurve; label: string }> = [
  { id: "straight", label: "直線" },
  { id: "arcLeft", label: "左弧繞行" },
  { id: "arcRight", label: "右弧繞行" },
];

const CAMERA_DRIFT_OPTIONS: Array<{ id: MapCameraDrift; label: string }> = [
  { id: "none", label: "穩定靜止" },
  { id: "breathe", label: "微幅呼吸" },
  { id: "handheld", label: "手持微晃" },
  { id: "sway", label: "船身搖曳" },
  { id: "heartbeat", label: "心跳脈動" },
  { id: "pushIn", label: "緩慢推近" },
  { id: "pullOut", label: "緩慢拉遠" },
  { id: "panLeft", label: "左向橫掃" },
  { id: "panRight", label: "右向橫掃" },
  { id: "diveIn", label: "對角俯衝" },
  { id: "dutchTilt", label: "懸疑斜角" },
  { id: "chaseBump", label: "追逐顛簸" },
];

const BEAT_TRANSITION_OPTIONS: Array<{ id: MapBeatTransition; label: string }> = [
  { id: "none", label: "無轉場" },
  { id: "fade", label: "柔淡" },
  { id: "blackout", label: "黑幕" },
  { id: "whiteout", label: "白閃" },
  { id: "iris", label: "虹膜" },
  { id: "blurIn", label: "失焦" },
  { id: "slashCut", label: "斬切" },
  { id: "curtain", label: "雙開布幕" },
  { id: "slideLeft", label: "左推" },
  { id: "slideRight", label: "右推" },
  { id: "verticalCurtain", label: "上下合幕" },
  { id: "glitch", label: "訊號故障" },
  { id: "burnIn", label: "焦灼顯現" },
  { id: "holyBloom", label: "聖光綻放" },
  { id: "bloodWash", label: "血色浸染" },
  { id: "swirlIn", label: "旋渦收放" },
];

const BUBBLE_THEME_OPTIONS: Array<{ id: MapBubbleTheme; label: string }> = [
  { id: "glass", label: "暗夜玻璃" },
  { id: "scroll", label: "羊皮卷軸" },
  { id: "gilded", label: "暗金典雅" },
  { id: "gothic", label: "哥德血框" },
  { id: "arcane", label: "秘術星紋" },
  { id: "frost", label: "極地寒霜" },
  { id: "forest", label: "精靈林語" },
  { id: "flame", label: "赤焰戰吼" },
  { id: "comic", label: "漫畫張力" },
  { id: "telegraph", label: "電報密訊" },
  { id: "plain", label: "極簡無框" },
];

const FONT_OPTIONS: Array<{ id: SlideFontStyle; label: string }> = [
  { id: "sans", label: "現代黑體" },
  { id: "serif", label: "古典明體" },
  { id: "calligraphy", label: "書法行楷" },
  { id: "rounded", label: "圓潤柔體" },
  { id: "handwriting", label: "手寫鋼筆" },
  { id: "mono", label: "等寬機械" },
  { id: "poster", label: "粗黑海報" },
  { id: "engraved", label: "碑文雕琢" },
  { id: "song", label: "古籍宋體" },
  { id: "poetic", label: "清雅仿宋" },
];

const TYPEWRITER_SPEED_OPTIONS: Array<{ id: SlideTypewriterSpeed; label: string }> = [
  { id: "instant", label: "即時顯示" },
  { id: "fast", label: "急促播報" },
  { id: "normal", label: "標準節奏" },
  { id: "leisurely", label: "從容敘述" },
  { id: "slow", label: "低語慢打" },
  { id: "crawl", label: "極緩沉思" },
];

const TEXT_STYLE_ANIM_OPTIONS: Array<{ id: SlideTextAnimation; label: string }> = [
  { id: "typewriter", label: "逐字打字" },
  { id: "none", label: "無額外動態" },
  { id: "blurReveal", label: "柔霧浮現" },
  { id: "floatUp", label: "字幕微升" },
  { id: "wipeLeft", label: "逐行掃描" },
  { id: "goldGlow", label: "聖光顯影" },
  { id: "slamIn", label: "震撼彈入" },
  { id: "tremble", label: "恐懼顫抖" },
  { id: "glitchText", label: "精神錯亂" },
  { id: "waveFloat", label: "幽影浮動" },
];

const LOCATION_CARD_OPTIONS: Array<{ id: MapLocationCardStyle; label: string }> = [
  { id: "leftBar", label: "左側豎標" },
  { id: "cinemaCenter", label: "電影中置" },
  { id: "scrollSeal", label: "古卷蠟印" },
  { id: "gildedCrest", label: "王庭金徽" },
  { id: "minimalBottom", label: "右下角標" },
  { id: "tacticalTag", label: "戰術情報" },
  { id: "diaryCorner", label: "手札日期" },
];

const ADVANCE_MODE_OPTIONS: Array<{ id: MapBeatAdvanceMode; label: string }> = [
  { id: "manual", label: "全域手動" },
  { id: "timed", label: "全域定時" },
  { id: "chain", label: "全域接續" },
];

const SPEAKER_COLORS = ["#bb99ff", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#e2e8f0"];

const DEFAULT_MAP_STATE: MapTheaterState = {
  camera: { x: 0, y: 0, viewWidth: 1500 },
  cameraMode: "free",
  cameraDurationSec: 0.9,
  cameraDrift: "none",
  cameraDriftStrength: 1,
  followTokenId: undefined,
  transition: "none",
  speechMode: "bubble",
  showSpeakerName: false,
  bubbleTheme: "glass",
  locationCardStyle: "leftBar",
  textSize: "md",
  textAnimation: "typewriter",
  typewriterSpeed: "normal",
  filter: "none",
  mistLayer: "none",
  mistIntensity: 0.65,
  particles: "none",
  particleDensity: 0.65,
  frameOverlay: "letterbox",
  speakerName: "",
  speakerColor: "#bb99ff",
  speakerTokenId: undefined,
  caption: "",
  portraitUrl: "",
  locationTitle: "",
  locationSubtitle: "",
  spotlightTokenId: undefined,
  spotlightDim: false,
  boxStyle: "gradient",
  nameplateStyle: "pill",
  fontStyle: "serif",
  tokenVisuals: {},
  virtualActors: [],
  virtualOnly: false,
  updatedAt: 0,
};

function isVirtualActorId(id?: string | null): boolean {
  return Boolean(id && id.startsWith("virt_"));
}

function virtualActorToStageItem(va: TheaterVirtualActor, sceneDpi: number): ObrImage {
  const dpi = sceneDpi || 150;
  const w = Math.max(32, va.width || dpi);
  const h = Math.max(32, va.height || dpi);
  return {
    id: va.id,
    type: "IMAGE",
    name: va.name || "檔案庫角色",
    layer: "CHARACTER",
    visible: va.visible !== false,
    locked: false,
    zIndex: 999900,
    position: { x: va.x, y: va.y },
    rotation: va.rotation || 0,
    scale: { x: 1, y: 1 },
    lastModified: "",
    lastModifiedUserId: "",
    createdUserId: "",
    metadata: { __virtualTheaterActor: true },
    image: {
      url: va.imageUrl,
      width: w,
      height: h,
      mime: "image/png",
    },
    grid: {
      dpi,
      offset: { x: w / 2, y: h / 2 },
    },
    text: {
      richText: [],
      plainText: va.name || "檔案庫角色",
      style: {
        padding: 8,
        fontFamily: "Roboto",
        fontSize: 24,
        fontWeight: 400,
        textAlign: "CENTER",
        textAlignVertical: "MIDDLE",
        fillColor: "#ffffff",
        fillOpacity: 1,
        strokeColor: "#000000",
        strokeOpacity: 1,
        strokeWidth: 0,
        lineHeight: 1.2,
      },
      type: "PLAIN",
      width: "AUTO",
      height: "AUTO",
    },
    textItemType: "LABEL",
  };
}

type StudioMode = "live" | "script";
type InspectorTab = "actor" | "spell" | "instant" | "director";
type DirectorDrawerKey = "preset" | "camera" | "atmosphere" | "typography" | "audience";
type ActorFilterGroup = "all" | "party" | "enemy" | "other";

interface TokenOriginSnapshot {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

function moveStyleDurationMs(style?: TokenMoveStyle): number {
  const found = MOVE_STYLE_OPTIONS.find((m) => m.id === style);
  return found ? found.ms : 1150;
}

function classifyActorGroup(item: ObrImage): Exclude<ActorFilterGroup, "all"> {
  const snap = extractCharacterSnapshot(item);
  const raw = (snap.sheetCategory || "").trim();
  const lower = raw.toLowerCase();

  if (
    lower === "pc" ||
    lower === "player" ||
    lower === "party" ||
    lower === "ally" ||
    lower.includes("player") ||
    raw.includes("玩家") ||
    raw.includes("主角") ||
    raw.includes("隊友") ||
    raw.includes("盟友")
  ) {
    return "party";
  }

  if (
    lower === "enemy" ||
    lower === "monster" ||
    lower === "boss" ||
    lower === "foe" ||
    lower === "hostile" ||
    lower.includes("enemy") ||
    lower.includes("monster") ||
    lower.includes("boss") ||
    raw.includes("敵") ||
    raw.includes("怪") ||
    raw.includes("首領") ||
    raw.includes("反派")
  ) {
    return "enemy";
  }

  return "other";
}

// Reusable dark frosted dropdown replacing native browser select boxes
function FrostedSelectMenu({
  value,
  options,
  placeholder,
  onChange,
  dropUp = false,
  accent = "#bb99ff",
  isDark = true,
  width,
}: {
  value: string;
  options: Array<{ value: string; label: string; sub?: string }>;
  placeholder: string;
  onChange: (val: string) => void;
  dropUp?: boolean;
  accent?: string;
  isDark?: boolean;
  width?: number | string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDocDown);
    return () => window.removeEventListener("mousedown", onDocDown);
  }, [open]);

  const active = options.find((o) => o.value === value);

  return (
    <Box ref={wrapRef} sx={{ position: "relative", width: width || "100%" }}>
      <Button
        fullWidth
        size="small"
        onClick={() => {
          playClickSound();
          setOpen((p) => !p);
        }}
        endIcon={
          <KeyboardArrowDownRoundedIcon
            sx={{
              fontSize: 16,
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 0.16s",
            }}
          />
        }
        sx={{
          justifyContent: "space-between",
          px: 1.25,
          py: 0.42,
          borderRadius: 99,
          textTransform: "none",
          bgcolor: isDark ? "rgba(0,0,0,0.34)" : "rgba(15,23,42,0.07)",
          border: `1px solid ${open ? accent : isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.15)"}`,
          color: isDark ? "#f8fafc" : "#0f172a",
          "&:hover": { bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.1)" },
        }}
      >
        <Typography sx={{ fontSize: 11.5, fontWeight: 800 }} noWrap>
          {active ? active.label : placeholder}
        </Typography>
      </Button>

      {open && (
        <Box
          sx={{
            position: "absolute",
            left: 0,
            right: 0,
            ...(dropUp ? { bottom: "calc(100% + 6px)" } : { top: "calc(100% + 6px)" }),
            zIndex: 90,
            p: 0.55,
            borderRadius: 2.5,
            bgcolor: isDark ? "rgba(22,26,42,0.98)" : "#ffffff",
            border: `1px solid ${isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.14)"}`,
            boxShadow: "0 16px 38px rgba(0,0,0,0.68)",
            maxHeight: 220,
            overflowY: "auto",
          }}
        >
          <Stack spacing={0.3}>
            {options.length === 0 ? (
              <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.45)", px: 1, py: 0.6 }}>
                尚無可選項目
              </Typography>
            ) : (
              options.map((opt) => {
                const selected = opt.value === value;
                return (
                  <Box
                    key={opt.value}
                    onClick={() => {
                      playClickSound();
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    sx={{
                      px: 1.15,
                      py: 0.58,
                      borderRadius: 1.75,
                      cursor: "pointer",
                      bgcolor: selected ? `${accent}26` : "transparent",
                      border: selected ? `1px solid ${accent}66` : "1px solid transparent",
                      "&:hover": { bgcolor: selected ? `${accent}34` : "rgba(255,255,255,0.08)" },
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: 11.5,
                        fontWeight: selected ? 900 : 600,
                        color: selected ? accent : isDark ? "#f8fafc" : "#0f172a",
                      }}
                      noWrap
                    >
                      {opt.label}
                    </Typography>
                    {opt.sub && (
                      <Typography sx={{ fontSize: 10, color: isDark ? "rgba(255,255,255,0.5)" : "rgba(15,23,42,0.55)" }} noWrap>
                        {opt.sub}
                      </Typography>
                    )}
                  </Box>
                );
              })
            )}
          </Stack>
        </Box>
      )}
    </Box>
  );
}

export function MapTheaterModal() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [partyPlayers, setPartyPlayers] = useState<Player[]>([]);
  const [sceneItems, setSceneItems] = useState<ObrImage[]>([]);
  const [sceneDpi, setSceneDpi] = useState<number>(150);

  const [theaterState, setTheaterState] = useState<MapTheaterState>(() => {
    return loadMapTheaterCache() || DEFAULT_MAP_STATE;
  });
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState<boolean>(false);
  const [targetAll, setTargetAll] = useState<boolean>(true);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [pausedPlayerIds, setPausedPlayerIds] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Dual studio modes and right inspector tabs
  const [studioMode, setStudioMode] = useState<StudioMode>("live");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("actor");
  const [openDrawer, setOpenDrawer] = useState<DirectorDrawerKey | null>("preset");
  const [actorFilter, setActorFilter] = useState<ActorFilterGroup>("all");
  const [cleanPreview, setCleanPreview] = useState<boolean>(false);
  const [stagingMode, setStagingMode] = useState<boolean>(true);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [prevSelectedTokenId, setPrevSelectedTokenId] = useState<string | null>(null);
  const [autoFollowSpeaker, setAutoFollowSpeaker] = useState<boolean>(false);
  const [revealStyleDraft, setRevealStyleDraft] = useState<TokenRevealStyle>("shadow");

  // Dialogue & preset inputs
  const [speechModeDraft, setSpeechModeDraft] = useState<MapSpeechMode>("bubble");
  const [speakerDraft, setSpeakerDraft] = useState<string>("");
  const [captionDraft, setCaptionDraft] = useState<string>("");
  const [locationTitleDraft, setLocationTitleDraft] = useState<string>("");
  const [locationSubDraft, setLocationSubDraft] = useState<string>("");
  const [customPresetName, setCustomPresetName] = useState<string>("");
  const [inlinePrompt, setInlinePrompt] = useState<InlinePromptState | null>(null);

  // Pure Embers bridge connector state and live scene/local projection layers
  const [embersCatalog, setEmbersCatalog] = useState<EmbersCatalogData | null>(null);
  const [embersLoading, setEmbersLoading] = useState<boolean>(false);
  const [spellSubTab, setSpellSubTab] = useState<"book" | "token" | "all">("book");
  const [expandedSpellGroups, setExpandedSpellGroups] = useState<Record<string, boolean>>({});
  const [spellSearch, setSpellSearch] = useState<string>("");
  const [spellSourceChoice, setSpellSourceChoice] = useState<string>("__SELECTED__");
  const [spellTargetChoice, setSpellTargetChoice] = useState<string>("__PREV__");
  const [pickSpellPointMode, setPickSpellPointMode] = useState<"source" | "target" | null>(null);
  const [customSpellSourcePos, setCustomSpellSourcePos] = useState<{ x: number; y: number } | null>(null);
  const [customSpellTargetPos, setCustomSpellTargetPos] = useState<{ x: number; y: number } | null>(null);
  const [actorLibrary, setActorLibrary] = useState<TheaterActorLibraryEntry[]>([]);
  const [sceneEmbersItems, setSceneEmbersItems] = useState<ObrImage[]>([]);
  const [embersSpawns, setEmbersSpawns] = useState<EmbersVisualSpawnPacket[]>([]);
  const seenEmbersSpawnIdsRef = useRef<Set<string>>(new Set());

  const enqueueEmbersSpawn = useCallback((packet: EmbersVisualSpawnPacket, forwardToPlayers: boolean) => {
    if (!packet?.spawnId) return;
    if (seenEmbersSpawnIdsRef.current.has(packet.spawnId)) return;
    seenEmbersSpawnIdsRef.current.add(packet.spawnId);
    if (seenEmbersSpawnIdsRef.current.size > 160) {
      const oldest = seenEmbersSpawnIdsRef.current.values().next().value;
      if (oldest) seenEmbersSpawnIdsRef.current.delete(oldest);
    }

    setEmbersSpawns((prev) => [...prev, packet]);

    // Forward spawn packet to locked broadcast viewers so players see complete animations too
    if (forwardToPlayers && roleRef.current === "GM" && isLiveRef.current) {
      sendSlideshowBroadcast(
        {
          type: "MAP_THEATER_EMBERS_SPAWN",
          spawn: packet,
          targetPlayerIds: targetsRef.current,
        },
        "REMOTE"
      ).catch(() => {});
    }
  }, []);

  const handleEmbersSpawnComplete = useCallback((spawnId: string) => {
    setEmbersSpawns((prev) => prev.filter((item) => item.spawnId !== spawnId));
  }, []);
  const [beatSpellDrafts, setBeatSpellDrafts] = useState<MapSpellCue[]>([]);

  // Scripts, drag reorder, script-level defaults, and per-beat layered delays
  const [scripts, setScripts] = useState<MapCutsceneScript[]>([]);
  const [customPresets, setCustomPresets] = useState<MapDirectorPreset[]>([]);
  const [activeScriptId, setActiveScriptId] = useState<string>("");
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [beatImpactDraft, setBeatImpactDraft] = useState<SlideImpact>("none");
  const [beatSpellDelayDraft, setBeatSpellDelayDraft] = useState<number>(0);
  const [beatImpactDelayDraft, setBeatImpactDelayDraft] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [dragBeatIdx, setDragBeatIdx] = useState<number | null>(null);
  const [dragOverBeatIdx, setDragOverBeatIdx] = useState<number | null>(null);

  // Snapshot of initial battlefield positions for one-click restore
  const initialSnapshotRef = useRef<TokenOriginSnapshot[]>([]);
  const [hasInitialSnapshot, setHasInitialSnapshot] = useState<boolean>(false);

  // Separate static framing from live camera motion during editing
  const [motionPreview, setMotionPreview] = useState<boolean>(false);
  const [previewingMotion, setPreviewingMotion] = useState<boolean>(false);
  const previewMotionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Staging ghost destinations, active glides, and visual state
  const [draftCues, setDraftCues] = useState<Record<string, MapBeatTokenCue>>({});
  const [activeGlides, setActiveGlides] = useState<Record<string, ActiveTokenGlide>>({});
  const [pendingPositions, setPendingPositions] = useState<Record<string, { x: number; y: number; ts: number }>>({});
  const [tokenActions, setTokenActions] = useState<Record<string, { action: TokenCutsceneAction; key: number }>>({});
  const [tokenBubbles, setTokenBubbles] = useState<Record<string, { bubble: TokenBubbleType; key: number }>>({});
  const [tokenReveals, setTokenReveals] = useState<Record<string, { style: TokenRevealStyle; key: number }>>({});
  const [impactEvent, setImpactEvent] = useState<{ kind: SlideImpact; key: number }>({ kind: "none", key: 0 });
  const [transitionKey, setTransitionKey] = useState<number>(0);
  const [resetPositionsKey, setResetPositionsKey] = useState<number>(0);

  const stateRef = useRef<MapTheaterState>(theaterState);
  const roleRef = useRef<"GM" | "PLAYER">(role);
  const currentPlayerIdRef = useRef<string>("");
  const remoteTokenTargetsRef = useRef<Record<string, { x: number; y: number; ts: number }>>({});
  const realSceneItemsRef = useRef<ObrImage[]>(sceneItems);
  const sceneItemsRef = useRef<ObrImage[]>(sceneItems);
  const pendingPositionsRef = useRef(pendingPositions);
  const selectedTokenIdRef = useRef<string | null>(selectedTokenId);
  const inspectorTabRef = useRef<InspectorTab>(inspectorTab);
  const revealStyleRef = useRef<TokenRevealStyle>(revealStyleDraft);
  const autoFollowRef = useRef<boolean>(autoFollowSpeaker);
  const locationTitleRef = useRef<string>(locationTitleDraft);
  const locationSubRef = useRef<string>(locationSubDraft);
  const isLiveRef = useRef<boolean>(isLiveBroadcasting);
  const targetsRef = useRef<string[]>(["ALL"]);
  const pausedRef = useRef<string[]>([]);
  const tokenActionsRef = useRef(tokenActions);
  const tokenBubblesRef = useRef(tokenBubbles);
  const sceneDpiRef = useRef<number>(sceneDpi);
  const camCmdSeqRef = useRef<number>(1);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const revealTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const glideCleanupTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const beatEffectTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const autoPlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveStageItems = useMemo(() => {
    const base = theaterState.virtualOnly
      ? sceneItems.filter((i) => i.layer !== "CHARACTER" && i.layer !== "MOUNT")
      : sceneItems;
    const vList = (theaterState.virtualActors || []).map((va) =>
      virtualActorToStageItem(va, sceneDpi)
    );
    if (vList.length === 0) return base;
    return [...base, ...vList];
  }, [sceneItems, theaterState.virtualOnly, theaterState.virtualActors, sceneDpi]);

  useEffect(() => { stateRef.current = theaterState; }, [theaterState]);
  useEffect(() => { roleRef.current = role; }, [role]);
  useEffect(() => { realSceneItemsRef.current = sceneItems; }, [sceneItems]);
  useEffect(() => { sceneItemsRef.current = effectiveStageItems; }, [effectiveStageItems]);
  useEffect(() => { pendingPositionsRef.current = pendingPositions; }, [pendingPositions]);
  useEffect(() => { selectedTokenIdRef.current = selectedTokenId; }, [selectedTokenId]);
  useEffect(() => { inspectorTabRef.current = inspectorTab; }, [inspectorTab]);
  useEffect(() => { revealStyleRef.current = revealStyleDraft; }, [revealStyleDraft]);
  useEffect(() => { autoFollowRef.current = autoFollowSpeaker; }, [autoFollowSpeaker]);
  useEffect(() => { locationTitleRef.current = locationTitleDraft; }, [locationTitleDraft]);
  useEffect(() => { locationSubRef.current = locationSubDraft; }, [locationSubDraft]);
  useEffect(() => { isLiveRef.current = isLiveBroadcasting; }, [isLiveBroadcasting]);
  useEffect(() => { targetsRef.current = targetAll ? ["ALL"] : selectedPlayerIds; }, [targetAll, selectedPlayerIds]);
  useEffect(() => { pausedRef.current = pausedPlayerIds; }, [pausedPlayerIds]);
  useEffect(() => { tokenActionsRef.current = tokenActions; }, [tokenActions]);
  useEffect(() => { tokenBubblesRef.current = tokenBubbles; }, [tokenBubbles]);
  useEffect(() => { sceneDpiRef.current = sceneDpi; }, [sceneDpi]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2200);
  }, []);

  const cancelBeatTimers = useCallback(() => {
    if (autoPlayTimerRef.current) {
      clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
    if (chainTimerRef.current) {
      clearTimeout(chainTimerRef.current);
      chainTimerRef.current = null;
    }
    if (previewMotionTimerRef.current) {
      clearTimeout(previewMotionTimerRef.current);
      previewMotionTimerRef.current = null;
    }
    setPreviewingMotion(false);
    for (const t of beatEffectTimersRef.current) clearTimeout(t);
    beatEffectTimersRef.current = [];
  }, []);

  const cacheSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateTheaterState = useCallback(
    (
      updater: (prev: MapTheaterState) => MapTheaterState,
      immediate = false,
      triggerTransition = false
    ) => {
      setTheaterState((prev) => {
        const next: MapTheaterState = { ...updater(prev), updatedAt: Date.now() };
        if (cacheSaveTimerRef.current) clearTimeout(cacheSaveTimerRef.current);
        cacheSaveTimerRef.current = setTimeout(() => {
          saveMapTheaterCache(next);
          cacheSaveTimerRef.current = null;
        }, 800);

        if (roleRef.current === "GM" && isLiveRef.current) {
          const push = () => {
            sendSlideshowBroadcast(
              {
                type: "MAP_THEATER_SYNC",
                state: next,
                triggerTransition,
                targetPlayerIds: targetsRef.current,
              },
              "REMOTE"
            ).catch(() => {});
          };
          if (immediate) {
            if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
            push();
          } else {
            if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
            syncTimerRef.current = setTimeout(push, 80);
          }
        }
        return next;
      });
    },
    []
  );

  const dispatchCamera = useCallback(
    (
      cam: { x: number; y: number; viewWidth: number },
      durationMs: number,
      extraPatch?: Partial<MapTheaterState>
    ) => {
      camCmdSeqRef.current += 1;
      setCameraCommand({
        x: cam.x,
        y: cam.y,
        viewWidth: cam.viewWidth,
        durationMs,
        seq: camCmdSeqRef.current,
      });
      updateTheaterState(
        (prev) => ({
          ...prev,
          ...(extraPatch || {}),
          camera: { ...cam },
          cameraDurationSec: Number((durationMs / 1000).toFixed(2)),
        }),
        true
      );
    },
    [updateTheaterState]
  );

  const setLocalTokenBubble = useCallback((tokenId: string, bubble: TokenBubbleType) => {
    if (bubbleTimersRef.current[tokenId]) {
      clearTimeout(bubbleTimersRef.current[tokenId]);
      delete bubbleTimersRef.current[tokenId];
    }
    if (!bubble || bubble === "none") {
      setTokenBubbles((prev) => {
        const next = { ...prev };
        delete next[tokenId];
        return next;
      });
      return;
    }
    const stamp = Date.now() + Math.random();
    setTokenBubbles((prev) => ({ ...prev, [tokenId]: { bubble, key: stamp } }));
    bubbleTimersRef.current[tokenId] = setTimeout(() => {
      setTokenBubbles((prev) => {
        if (prev[tokenId]?.key !== stamp) return prev;
        const next = { ...prev };
        delete next[tokenId];
        return next;
      });
    }, 3800);
  }, []);

  const triggerLocalRevealRing = useCallback((tokenId: string, style: TokenRevealStyle) => {
    if (!style || style === "none") return;
    if (revealTimersRef.current[tokenId]) clearTimeout(revealTimersRef.current[tokenId]);
    const stamp = Date.now() + Math.random();
    setTokenReveals((prev) => ({ ...prev, [tokenId]: { style, key: stamp } }));
    revealTimersRef.current[tokenId] = setTimeout(() => {
      setTokenReveals((prev) => {
        if (prev[tokenId]?.key !== stamp) return prev;
        const next = { ...prev };
        delete next[tokenId];
        return next;
      });
    }, 1050);
  }, []);

  const clearLocalTokenBubbles = useCallback(() => {
    Object.values(bubbleTimersRef.current).forEach(clearTimeout);
    bubbleTimersRef.current = {};
    setTokenBubbles({});
  }, []);

  const clearLocalRevealRings = useCallback(() => {
    Object.values(revealTimersRef.current).forEach(clearTimeout);
    revealTimersRef.current = {};
    setTokenReveals({});
  }, []);

  const clearLocalGlides = useCallback(() => {
    Object.values(glideCleanupTimersRef.current).forEach(clearTimeout);
    glideCleanupTimersRef.current = {};
    setActiveGlides({});
  }, []);

  const startLocalGlides = useCallback((glides: ActiveTokenGlide[], keepEndPending: boolean) => {
    Object.values(glideCleanupTimersRef.current).forEach(clearTimeout);
    glideCleanupTimersRef.current = {};
    if (glides.length === 0) {
      setActiveGlides({});
      return;
    }
    const nowPerf = performance.now();
    const nowEpoch = Date.now();
    const mapped: Record<string, ActiveTokenGlide> = {};
    const endPending: Record<string, { x: number; y: number; ts: number }> = {};

    for (const g of glides) {
      const totalSpanMs = (g.delayMs || 0) + g.durationMs;
      mapped[g.tokenId] = { ...g, startTime: nowPerf };
      if (keepEndPending) {
        endPending[g.tokenId] = { x: g.toX, y: g.toY, ts: nowEpoch + totalSpanMs };
      }
      glideCleanupTimersRef.current[g.tokenId] = setTimeout(() => {
        setActiveGlides((prev) => {
          const next = { ...prev };
          delete next[g.tokenId];
          return next;
        });
      }, totalSpanMs + 140);
    }

    if (keepEndPending) {
      setPendingPositions((prev) => ({ ...prev, ...endPending }));
    }
    setActiveGlides(mapped);
  }, []);

  const handleClearGhostsAndReset = () => {
    playClickSound();
    Object.values(glideCleanupTimersRef.current).forEach(clearTimeout);
    glideCleanupTimersRef.current = {};
    setActiveGlides({});
    setDraftCues({});
    setPendingPositions({});
    setResetPositionsKey((k) => k + 1);
    showToast("已清空幻影並將棋子復歸原位");
  };

  // Restore all battlefield tokens back to their exact pre-cutscene positions and visibility
  const handleRestoreInitialPositions = async () => {
    const snap = initialSnapshotRef.current;
    if (snap.length === 0) return;
    playClickSound();
    cancelBeatTimers();
    setIsAutoPlaying(false);
    Object.values(glideCleanupTimersRef.current).forEach(clearTimeout);
    glideCleanupTimersRef.current = {};
    setActiveGlides({});
    setDraftCues({});

    const snapMap = new Map(snap.map((s) => [s.id, s]));
    const changedIds: string[] = [];
    const nextPending: Record<string, { x: number; y: number; ts: number }> = {};
    const now = Date.now();

    for (const item of realSceneItemsRef.current) {
      const orig = snapMap.get(item.id);
      if (!orig) continue;
      const moved = Math.hypot(item.position.x - orig.x, item.position.y - orig.y) > 1.5;
      const visDiff = item.visible !== orig.visible;
      if (moved || visDiff) {
        changedIds.push(item.id);
        nextPending[item.id] = { x: orig.x, y: orig.y, ts: now };
      }
    }

    if (changedIds.length === 0) {
      setPendingPositions({});
      setResetPositionsKey((k) => k + 1);
      showToast("場上棋子皆位於開演前原始站位");
      return;
    }

    setPendingPositions(nextPending);
    await OBR.scene.items.updateItems(changedIds, (items) => {
      for (const item of items) {
        const orig = snapMap.get(item.id);
        if (!orig) continue;
        item.position = { x: orig.x, y: orig.y };
        item.visible = orig.visible;
      }
    });
    setResetPositionsKey((k) => k + 1);
    showToast(`已將 ${changedIds.length} 個棋子還原至開演前站位`);
  };
  // Refresh the baseline snapshot to the current scene token positions and visibility
  const handleCaptureInitialSnapshot = () => {
    playClickSound();
    initialSnapshotRef.current = realSceneItemsRef.current
      .filter((it) => it.layer === "CHARACTER" || it.layer === "MOUNT" || it.layer === "PROP")
      .map((it) => ({
        id: it.id,
        x: it.position.x,
        y: it.position.y,
        visible: it.visible,
      }));
    setHasInitialSnapshot(initialSnapshotRef.current.length > 0);
    showToast(`已更新開演前站位基準，共 ${initialSnapshotRef.current.length} 個棋子`);
  };
  // Player lock heartbeat
  useEffect(() => {
    if (role !== "PLAYER") return;
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(THEATER_LOCK_CHANNEL_NAME);
    } catch {
      return;
    }

    const ping = () => channel?.postMessage({ type: "HEARTBEAT", mode: "map" });
    ping();
    const timer = window.setInterval(ping, 700);
    const onUnload = () => channel?.postMessage({ type: "CLOSED", mode: "map" });
    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onUnload);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("keydown", onKeyDown);
      channel?.close();
    };
  }, [role]);

  const computeSmartDefaultCamera = (images: ObrImage[], dpi: number) => {
    const maps = images.filter((i) => i.layer === "MAP" && i.visible);
    if (maps.length > 0) {
      const m = maps[0];
      const met = getTokenWorldMetrics(m, m.position, dpi);
      return {
        x: met.centerX,
        y: met.centerY,
        viewWidth: Math.max(600, Math.min(2400, met.visualWidth * 0.72)),
      };
    }
    const chars = images.filter((i) => i.layer === "CHARACTER" || i.layer === "MOUNT");
    if (chars.length > 0) {
      const avgX = chars.reduce((s, c) => s + c.position.x, 0) / chars.length;
      const avgY = chars.reduce((s, c) => s + c.position.y, 0) / chars.length;
      return { x: avgX, y: avgY, viewWidth: 1400 };
    }
    return { x: 0, y: 0, viewWidth: 1500 };
  };

  // Boot scene items, Embers visual spawns, catalog, initial snapshot, scripts, and broadcast listeners
  useEffect(() => {
    let mounted = true;
    const filterVisualImages = (items: Item[]): ObrImage[] => {
      return items
        .filter((i): i is ObrImage => {
          if (!isImage(i)) return false;
          if (!LAYER_ORDER[i.layer]) return false;
          const meta = (i.metadata || {}) as Record<string, any>;
          if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) return false;
          return true;
        })
        .sort((a, b) => {
          const la = LAYER_ORDER[a.layer] || 0;
          const lb = LAYER_ORDER[b.layer] || 0;
          if (la !== lb) return la - lb;
          return (a.zIndex || 0) - (b.zIndex || 0);
        });
    };

    const boot = async () => {
      const [
        r,
        pid,
        players,
        dpi,
        items,
        loadedScripts,
        loadedCustomPresets,
        loadedActorLibrary,
        roomMeta,
      ] = await Promise.all([
        OBR.player.getRole(),
        OBR.player.getId(),
        OBR.party.getPlayers(),
        OBR.scene.grid.getDpi().catch(() => 150),
        OBR.scene.items.getItems(),
        loadMapScriptsFromIDB(),
        loadCustomMapPresetsFromIDB(),
        loadMapActorLibraryFromIDB(),
        OBR.room.getMetadata(),
      ]);
      if (!mounted) return;
      currentPlayerIdRef.current = pid;
      setRole(r);
      setPartyPlayers(players);
      setSceneDpi(dpi || 150);
      setActorLibrary(loadedActorLibrary);

      const visualImages = filterVisualImages(items);
      setSceneItems(visualImages);
      setSceneEmbersItems(items.filter(isEmbersVisualItem));

      const beacon = parseLiveTheaterBeacon(roomMeta);
      const isActiveMapBeacon = Boolean(beacon && beacon.mode === "map" && beacon.active);
      if (isActiveMapBeacon && beacon) {
        setPausedPlayerIds(beacon.pausedPlayerIds || []);
        if (r === "GM") {
          setIsLiveBroadcasting(true);
          const isAll = beacon.targetPlayerIds.includes("ALL");
          setTargetAll(isAll);
          if (!isAll) setSelectedPlayerIds(beacon.targetPlayerIds);
        }
      }

      if (r === "GM") {
        OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
        const gmResume = isActiveMapBeacon ? loadMapTheaterGmResume() : null;

        if (gmResume && Array.isArray(gmResume.initialSnapshot) && gmResume.initialSnapshot.length > 0) {
          initialSnapshotRef.current = gmResume.initialSnapshot;
          setHasInitialSnapshot(true);
        } else {
          // Capture pre-cutscene battlefield positions once on studio open
          initialSnapshotRef.current = visualImages
            .filter((it) => it.layer === "CHARACTER" || it.layer === "MOUNT" || it.layer === "PROP")
            .map((it) => ({
              id: it.id,
              x: it.position.x,
              y: it.position.y,
              visible: it.visible,
            }));
          setHasInitialSnapshot(initialSnapshotRef.current.length > 0);
        }

        setEmbersLoading(true);
        fetchEmbersCatalog().then((cat) => {
          if (!mounted) return;
          setEmbersCatalog(cat);
          setEmbersLoading(false);
        });

        setScripts(loadedScripts);
        setCustomPresets(loadedCustomPresets);
        if (gmResume) {
          setStudioMode(gmResume.studioMode);
          if (gmResume.activeScriptId && loadedScripts.some((s) => s.id === gmResume.activeScriptId)) {
            setActiveScriptId(gmResume.activeScriptId);
            setActiveBeatIdx(gmResume.activeBeatIdx);
          } else if (loadedScripts.length > 0) {
            setActiveScriptId(loadedScripts[0].id);
          }
          saveMapTheaterGmResume(null);
        } else if (loadedScripts.length > 0) {
          setActiveScriptId(loadedScripts[0].id);
        }

        const cached = loadMapTheaterCache();
        if (cached && cached.updatedAt > 0) {
          setTheaterState({ ...DEFAULT_MAP_STATE, ...cached });
          setSpeakerDraft(cached.speakerName || "");
          setCaptionDraft(cached.caption || "");
          setLocationTitleDraft(cached.locationTitle || "");
          setLocationSubDraft(cached.locationSubtitle || "");
          setSpeechModeDraft(cached.speechMode || "bubble");
        } else {
          try {
            const [vw, vh, pos, scale] = await Promise.all([
              OBR.viewport.getWidth(),
              OBR.viewport.getHeight(),
              OBR.viewport.getPosition(),
              OBR.viewport.getScale(),
            ]);
            const worldCenterX = (vw / 2 - pos.x) / scale;
            const worldCenterY = (vh / 2 - pos.y) / scale;
            const worldViewWidth = Math.max(400, vw / scale);
            setTheaterState((prev) => ({
              ...prev,
              camera: { x: worldCenterX, y: worldCenterY, viewWidth: worldViewWidth },
            }));
          } catch {
            const fallbackCam = computeSmartDefaultCamera(visualImages, dpi || 150);
            setTheaterState((prev) => ({ ...prev, camera: fallbackCam }));
          }
        }
      } else {
        sendSlideshowBroadcast(
          {
            type: "MAP_THEATER_REQUEST_STATE",
            requesterId: pid,
          },
          "REMOTE"
        ).catch(() => {});
      }
    };
    boot();

    const unsubParty = OBR.party.onChange(setPartyPlayers);
    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      const b = parseLiveTheaterBeacon(meta);
      if (b && b.mode === "map" && b.active) setPausedPlayerIds(b.pausedPlayerIds || []);
      else setPausedPlayerIds([]);
    });

    let lastVisualSig = "";
    let lastEmbersSig = "";
    const computeVisualSig = (list: ObrImage[]) =>
      list
        .map(
          (i) =>
            `${i.id}:${Math.round(i.position.x)},${Math.round(i.position.y)},${Math.round(
              i.rotation || 0
            )},${(i.scale?.x ?? 1).toFixed(2)},${(i.scale?.y ?? 1).toFixed(2)},${
              i.visible ? 1 : 0
            },${i.layer},${i.zIndex || 0},${i.image.url},${(i as any).text?.plainText || i.name || ""}`
        )
        .join("|");

    const unsubScene = OBR.scene.items.onChange((items) => {
      const nextEmbers = items.filter(isEmbersVisualItem);
      const embersSig =
        nextEmbers.length === 0
          ? ""
          : nextEmbers
              .map((i) => `${i.id}:${Math.round(i.position.x)},${Math.round(i.position.y)},${i.visible ? 1 : 0}`)
              .join("|");
      if (embersSig !== lastEmbersSig) {
        lastEmbersSig = embersSig;
        setSceneEmbersItems(nextEmbers);
      }

      const nextVisual = filterVisualImages(items);
      const visualSig = computeVisualSig(nextVisual);
      if (visualSig !== lastVisualSig) {
        lastVisualSig = visualSig;
        setSceneItems(nextVisual);
      }

      setPendingPositions((prev) => {
        const keys = Object.keys(prev);
        if (keys.length === 0) return prev;
        const now = Date.now();
        let changed = false;
        const copy = { ...prev };
        for (const id of keys) {
          const entry = copy[id];
          const found = nextVisual.find((it) => it.id === id);
          const arrived =
            found && Math.hypot(found.position.x - entry.x, found.position.y - entry.y) < 3;
          if (!found || arrived || now - entry.ts > 4500) {
            delete copy[id];
            changed = true;
          }
        }
        return changed ? copy : prev;
      });
    });

    const unsubEmbersSpawns = subscribeEmbersVisualSpawns((packet) => {
      enqueueEmbersSpawn(packet, true);
    });

    const isAddressedToMe = (targetIds?: string[]) => {
      if (!Array.isArray(targetIds) || targetIds.length === 0 || targetIds.includes("ALL")) {
        return true;
      }
      return Boolean(currentPlayerIdRef.current && targetIds.includes(currentPlayerIdRef.current));
    };

    const unsubBroadcast = subscribeSlideshowBroadcast((payload) => {
      if (!payload || !payload.type) return;

      if (payload.type === "MAP_THEATER_REQUEST_STATE") {
        if (roleRef.current !== "GM" || !isLiveRef.current) return;
        sendSlideshowBroadcast(
          {
            type: "MAP_THEATER_SYNC",
            state: stateRef.current,
            targetPlayerIds: payload.requesterId ? [payload.requesterId] : targetsRef.current,
          },
          "REMOTE"
        ).catch(() => {});
        return;
      }

      // All director->player events only apply to non-GM recipients targeted by the broadcast
      if (roleRef.current === "GM") return;
      if (!isAddressedToMe(payload.targetPlayerIds)) return;

      if (payload.type === "MAP_THEATER_SYNC" && payload.state) {
        const incoming = { ...DEFAULT_MAP_STATE, ...(payload.state as MapTheaterState) };
        if (cacheSaveTimerRef.current) clearTimeout(cacheSaveTimerRef.current);
        cacheSaveTimerRef.current = setTimeout(() => {
          saveMapTheaterCache(incoming);
          cacheSaveTimerRef.current = null;
        }, 800);
        setTheaterState(incoming);
        if (payload.triggerTransition && incoming.transition && incoming.transition !== "none") {
          setTransitionKey((k) => k + 1);
        }
      } else if (payload.type === "MAP_THEATER_IMPACT" && payload.impact) {
        setImpactEvent({ kind: payload.impact as SlideImpact, key: Date.now() });
      } else if (payload.type === "MAP_THEATER_EMBERS_SPAWN" && payload.spawn) {
        enqueueEmbersSpawn(payload.spawn as EmbersVisualSpawnPacket, false);
      } else if (payload.type === "MAP_THEATER_TOKEN_ACTION" && payload.tokenId) {
        setTokenActions((prev) => ({
          ...prev,
          [payload.tokenId]: { action: (payload.action || "none") as TokenCutsceneAction, key: Date.now() + Math.random() },
        }));
      } else if (payload.type === "MAP_THEATER_TOKEN_BUBBLE" && payload.tokenId) {
        setLocalTokenBubble(payload.tokenId, (payload.bubble || "none") as TokenBubbleType);
      } else if (payload.type === "MAP_THEATER_TOKEN_REVEAL" && payload.tokenId && payload.style) {
        triggerLocalRevealRing(payload.tokenId, payload.style as TokenRevealStyle);
      } else if (payload.type === "MAP_THEATER_BEAT_CUES") {
        const now = Date.now();
        if (Array.isArray(payload.glides) && payload.glides.length > 0) {
          startLocalGlides(payload.glides as ActiveTokenGlide[], true);
        } else {
          clearLocalGlides();
        }
        clearLocalTokenBubbles();
        clearLocalRevealRings();
        const nextActions: Record<string, { action: TokenCutsceneAction; key: number }> = {};
        if (Array.isArray(payload.cues)) {
          for (const cue of payload.cues as MapBeatTokenCue[]) {
            if (cue.action && cue.action !== "none") {
              nextActions[cue.tokenId] = { action: cue.action, key: now + Math.random() };
            }
            if (cue.bubble && cue.bubble !== "none") {
              setLocalTokenBubble(cue.tokenId, cue.bubble);
            }
            if (cue.revealStyle && cue.revealStyle !== "none") {
              triggerLocalRevealRing(cue.tokenId, cue.revealStyle);
            }
          }
        }
        // Unconditionally replace actions so previous beat's actions never leak into this beat
        setTokenActions(nextActions);
        if (payload.impact && payload.impact !== "none") {
          setImpactEvent({ kind: payload.impact as SlideImpact, key: Date.now() });
        }
      } else if (payload.type === "MAP_THEATER_TOKEN_MOVE" && payload.tokenId) {
        // Zero React re-render: write directly into 60 FPS RAF interpolation target ref
        remoteTokenTargetsRef.current[payload.tokenId] = {
          x: Number(payload.x),
          y: Number(payload.y),
          ts: performance.now(),
        };
      } else if (payload.type === "MAP_THEATER_CLOSE") {
        saveMapTheaterCache(null);
        OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
      }
    });

    return () => {
      mounted = false;
      unsubParty();
      unsubRoom();
      unsubScene();
      unsubEmbersSpawns();
      unsubBroadcast();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      cancelBeatTimers();
      Object.values(bubbleTimersRef.current).forEach(clearTimeout);
      Object.values(revealTimersRef.current).forEach(clearTimeout);
      Object.values(glideCleanupTimersRef.current).forEach(clearTimeout);
    };
  }, [
    cancelBeatTimers,
    clearLocalGlides,
    clearLocalRevealRings,
    clearLocalTokenBubbles,
    enqueueEmbersSpawn,
    setLocalTokenBubble,
    startLocalGlides,
    triggerLocalRevealRing,
  ]);

  // =========================================================================
  // BROADCAST & PER-PLAYER TEMPORARY RELEASE
  // =========================================================================
  const handleStartBroadcast = async () => {
    const targets = targetAll ? ["ALL"] : selectedPlayerIds;
    if (!targetAll && targets.length === 0) {
      showToast("請至少勾選一位目標玩家");
      return;
    }
    playSwitchSound();
    const snapshot: MapTheaterState = { ...stateRef.current, updatedAt: Date.now() };
    saveMapTheaterCache(snapshot);
    setIsLiveBroadcasting(true);
    setPausedPlayerIds([]);

    await setLiveTheaterBeacon({
      active: true,
      mode: "map",
      targetPlayerIds: targets,
      pausedPlayerIds: [],
      updatedAt: Date.now(),
    });
    await sendSlideshowBroadcast(
      {
        type: "MAP_THEATER_SYNC",
        state: snapshot,
        targetPlayerIds: targets,
      },
      "REMOTE"
    );
    showToast("已開始鎖定廣播");
  };

  const handleStopBroadcast = async (closeSelf = false) => {
    playClickSound();
    cancelBeatTimers();
    setIsLiveBroadcasting(false);
    setIsAutoPlaying(false);
    setPausedPlayerIds([]);
    saveMapTheaterCache(null);
    saveMapTheaterGmResume(null);
    OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
    await setLiveTheaterBeacon(null);
    await sendSlideshowBroadcast(
      {
        type: "MAP_THEATER_CLOSE",
        targetPlayerIds: targetsRef.current,
      },
      "REMOTE"
    );
    if (closeSelf) OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
  };

  // Let GM temporarily step out to roll dice without ending the broadcast for players
  const handleTemporaryLeave = async () => {
    if (!isLiveBroadcasting) return;
    playClickSound();
    cancelBeatTimers();
    setIsAutoPlaying(false);
    const snapshot: MapTheaterState = { ...stateRef.current, updatedAt: Date.now() };
    saveMapTheaterCache(snapshot, true);
    saveMapTheaterGmResume({
      studioMode,
      activeScriptId,
      activeBeatIdx,
      initialSnapshot: initialSnapshotRef.current,
    });
    await openTheaterReturnBar("gm", "map");
    OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
  };

  const handleTogglePausePlayer = async (playerId: string, playerName: string) => {
    if (!isLiveBroadcasting) return;
    playClickSound();
    const cur = pausedRef.current;
    let nextPaused: string[];
    if (cur.includes("ALL")) {
      nextPaused = partyPlayers.map((p) => p.id).filter((id) => id !== playerId);
    } else if (cur.includes(playerId)) {
      nextPaused = cur.filter((id) => id !== playerId);
    } else {
      nextPaused = [...cur, playerId];
    }
    setPausedPlayerIds(nextPaused);
    await setLiveTheaterBeacon({
      active: true,
      mode: "map",
      targetPlayerIds: targetsRef.current,
      pausedPlayerIds: nextPaused,
      updatedAt: Date.now(),
    });
    const isNowPaused = nextPaused.includes(playerId);
    showToast(isNowPaused ? `已暫時放行 ${playerName}` : `已召回 ${playerName}`);
  };

  const handleSetPauseAll = async (pauseAll: boolean) => {
    if (!isLiveBroadcasting) return;
    playClickSound();
    const nextPaused = pauseAll ? ["ALL"] : [];
    setPausedPlayerIds(nextPaused);
    await setLiveTheaterBeacon({
      active: true,
      mode: "map",
      targetPlayerIds: targetsRef.current,
      pausedPlayerIds: nextPaused,
      updatedAt: Date.now(),
    });
    showToast(pauseAll ? "已暫時放行全體玩家" : "已召回全體玩家");
  };

  // =========================================================================
  // EMBERS PURE BRIDGE CONNECTOR LOGIC
  // =========================================================================
  const refreshEmbersCatalog = async (notify = true) => {
    playClickSound();
    setEmbersLoading(true);
    const cat = await fetchEmbersCatalog();
    setEmbersCatalog(cat);
    setEmbersLoading(false);
    if (notify) {
      if (cat) {
        showToast(`已連線 Embers，載入 ${cat.groups.length} 個法術組、${cat.allSpells.length} 項法術`);
      } else {
        showToast("未偵測到 Embers，請確認房間已啟用並部署最新版 Embers");
      }
    }
  };

  const embersVisualItems = useMemo(() => {
    return [...sceneEmbersItems].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
  }, [sceneEmbersItems]);

  const tokenBoundSpells = useMemo(() => {
    if (role !== "GM" || !embersCatalog || !selectedTokenId) return [];
    const currentTok = effectiveStageItems.find((i) => i.id === selectedTokenId) || null;
    return extractTokenEmbersSpells(currentTok, embersCatalog.allSpells);
  }, [role, embersCatalog, effectiveStageItems, selectedTokenId]);

  const filteredAllEmbersSpells = useMemo(() => {
    if (role !== "GM" || !embersCatalog) return [];
    const kw = spellSearch.trim().toLowerCase();
    if (!kw) return embersCatalog.allSpells;
    return embersCatalog.allSpells.filter(
      (sp) => sp.name.toLowerCase().includes(kw) || sp.baseSpellId.toLowerCase().includes(kw)
    );
  }, [role, embersCatalog, spellSearch]);

  const resolveSpellTargetObject = (choice: string) => {
    if (choice === "__CUSTOM_SRC__" && customSpellSourcePos) {
      return {
        position: { x: customSpellSourcePos.x, y: customSpellSourcePos.y },
        size: 1,
        count: 1,
      };
    }
    if (choice === "__CUSTOM_DST__" && customSpellTargetPos) {
      return {
        position: { x: customSpellTargetPos.x, y: customSpellTargetPos.y },
        size: 1,
        count: 1,
      };
    }
    if (choice === "__CENTER__") {
      return {
        position: { x: stateRef.current.camera.x, y: stateRef.current.camera.y },
        size: 1,
        count: 1,
      };
    }
    const targetId =
      choice === "__SELECTED__"
        ? selectedTokenId
        : choice === "__PREV__"
        ? prevSelectedTokenId
        : choice;
    if (targetId) {
      const item = effectiveStageItems.find((i) => i.id === targetId);
      if (item) {
        const pos = pendingPositions[item.id] || item.position;
        const met = getTokenWorldMetrics(item, pos, sceneDpi);
        const gridScale = Math.max(1, Math.round((met.visualWidth / (sceneDpi || 150)) * 10) / 10);
        return {
          ...(isVirtualActorId(item.id) ? {} : { id: item.id }),
          position: { x: Math.round(met.centerX), y: Math.round(met.centerY) },
          size: gridScale,
          count: 1,
        };
      }
    }
    return {
      position: { x: stateRef.current.camera.x, y: stateRef.current.camera.y },
      size: 1,
      count: 1,
    };
  };

  const handlePickSpellStagePoint = useCallback(
    (wx: number, wy: number) => {
      playClickSound();
      if (pickSpellPointMode === "source") {
        setCustomSpellSourcePos({ x: wx, y: wy });
        setSpellSourceChoice("__CUSTOM_SRC__");
        showToast(`已指定施法起點 (${wx}, ${wy})`);
      } else if (pickSpellPointMode === "target") {
        setCustomSpellTargetPos({ x: wx, y: wy });
        setSpellTargetChoice("__CUSTOM_DST__");
        showToast(`已指定施法目標 (${wx}, ${wy})`);
      }
      setPickSpellPointMode(null);
    },
    [pickSpellPointMode, showToast]
  );

  // Memoize spell markers so React.memo(MapCutsceneStage) skips redundant re-renders
  const memoSpellPointMarkers = useMemo(
    () => ({
      source: spellSourceChoice === "__CUSTOM_SRC__" ? customSpellSourcePos : null,
      target: spellTargetChoice === "__CUSTOM_DST__" ? customSpellTargetPos : null,
    }),
    [spellSourceChoice, customSpellSourcePos, spellTargetChoice, customSpellTargetPos]
  );

  // Auto-cancel stage point picking when switching tabs/modes or pressing Escape
  useEffect(() => {
    setPickSpellPointMode(null);
  }, [inspectorTab, studioMode]);

  useEffect(() => {
    if (!pickSpellPointMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickSpellPointMode(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickSpellPointMode]);

  // Script-mode reusable Actor Library & Virtual Stage Actors (never alters real scene tokens)
  const handleSpawnVirtualActor = useCallback(
    (entry: TheaterActorLibraryEntry) => {
      playClickSound();
      const cam = stateRef.current.camera;
      const existingCount = (stateRef.current.virtualActors || []).length;
      const jitter = (existingCount % 5) * 32 - 64;
      const newVirt: TheaterVirtualActor = {
        id: `virt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        libraryId: entry.id,
        name: entry.name,
        imageUrl: entry.imageUrl,
        x: Math.round(cam.x + jitter),
        y: Math.round(cam.y + (existingCount % 3) * 24 - 24),
        width: entry.width || sceneDpiRef.current || 150,
        height: entry.height || sceneDpiRef.current || 150,
        rotation: 0,
        visible: true,
      };
      updateTheaterState(
        (prev) => ({
          ...prev,
          virtualActors: [...(prev.virtualActors || []), newVirt],
        }),
        true
      );
      setSelectedTokenId(newVirt.id);
      setSpeakerDraft(newVirt.name);
      showToast(`已將「${newVirt.name}」放上排練舞台`);
    },
    [updateTheaterState, showToast]
  );

  const handleRemoveVirtualActor = useCallback(
    (virtId: string) => {
      playClickSound();
      updateTheaterState(
        (prev) => ({
          ...prev,
          virtualActors: (prev.virtualActors || []).filter((v) => v.id !== virtId),
        }),
        true
      );
      setDraftCues((prev) => {
        if (!prev[virtId]) return prev;
        const copy = { ...prev };
        delete copy[virtId];
        return copy;
      });
      if (selectedTokenIdRef.current === virtId) {
        setSelectedTokenId(null);
      }
    },
    [updateTheaterState]
  );

  const handleImportSceneActorsToLibrary = () => {
    playClickSound();
    const chars = realSceneItemsRef.current.filter(
      (i) => i.layer === "CHARACTER" || i.layer === "MOUNT"
    );
    if (chars.length === 0) {
      showToast("目前場景沒有可匯入的角色棋子");
      return;
    }
    const existingUrls = new Set(actorLibrary.map((a) => a.imageUrl));
    const additions: TheaterActorLibraryEntry[] = [];
    for (const c of chars) {
      if (!c.image?.url || existingUrls.has(c.image.url)) continue;
      existingUrls.add(c.image.url);
      const met = getTokenWorldMetrics(c, c.position, sceneDpiRef.current);
      additions.push({
        id: `lib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        name: ((c as any).text?.plainText || c.name || "角色").trim(),
        imageUrl: c.image.url,
        width: Math.max(48, Math.round(met.worldW * Math.abs(c.scale?.x ?? 1))),
        height: Math.max(48, Math.round(met.worldH * Math.abs(c.scale?.y ?? 1))),
        dpi: sceneDpiRef.current,
      });
    }
    if (additions.length === 0) {
      showToast("場景角色皆已收錄於檔案庫");
      return;
    }
    const next = [...additions, ...actorLibrary];
    setActorLibrary(next);
    saveMapActorLibraryToIDB(next);
    showToast(`已從場景匯入 ${additions.length} 位角色至檔案庫`);
  };

  const handlePickAssetsForLibrary = async () => {
    playClickSound();
    try {
      const downloads = await OBR.assets.downloadImages(true, "", "CHARACTER");
      if (!downloads || downloads.length === 0) return;
      const dpi = sceneDpiRef.current || 150;
      const existingUrls = new Set(actorLibrary.map((a) => a.imageUrl));
      const newEntries: TheaterActorLibraryEntry[] = [];
      const toSpawn: TheaterActorLibraryEntry[] = [];

      for (const dl of downloads) {
        if (!dl.image?.url) continue;
        const itemDpi = dl.grid?.dpi || dpi;
        const worldW = Math.max(48, Math.round((dl.image.width / itemDpi) * dpi * Math.abs(dl.scale?.x ?? 1)));
        const worldH = Math.max(48, Math.round((dl.image.height / itemDpi) * dpi * Math.abs(dl.scale?.y ?? 1)));
        const entry: TheaterActorLibraryEntry = {
          id: `lib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          name: (dl.text?.plainText || dl.name || "角色").trim(),
          imageUrl: dl.image.url,
          width: worldW,
          height: worldH,
          dpi,
        };
        toSpawn.push(entry);
        if (!existingUrls.has(dl.image.url)) {
          existingUrls.add(dl.image.url);
          newEntries.push(entry);
        }
      }

      if (newEntries.length > 0) {
        const nextLib = [...newEntries, ...actorLibrary];
        setActorLibrary(nextLib);
        saveMapActorLibraryToIDB(nextLib);
      }
      if (toSpawn.length > 0) {
        const cam = stateRef.current.camera;
        const baseCount = (stateRef.current.virtualActors || []).length;
        const spawned: TheaterVirtualActor[] = toSpawn.map((entry, idx) => ({
          id: `virt_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          libraryId: entry.id,
          name: entry.name,
          imageUrl: entry.imageUrl,
          x: Math.round(cam.x + ((baseCount + idx) % 5) * 44 - 88),
          y: Math.round(cam.y + Math.floor((baseCount + idx) / 5) * 44),
          width: entry.width,
          height: entry.height,
          rotation: 0,
          visible: true,
        }));
        updateTheaterState(
          (prev) => ({
            ...prev,
            virtualActors: [...(prev.virtualActors || []), ...spawned],
          }),
          true
        );
        setSelectedTokenId(spawned[0].id);
        setSpeakerDraft(spawned[0].name);
        showToast(`已從圖庫加入 ${spawned.length} 位虛擬角色`);
      }
    } catch {
      showToast("未選取圖庫圖片");
    }
  };

  const handleDeleteLibraryActor = (entryId: string) => {
    playClickSound();
    const next = actorLibrary.filter((a) => a.id !== entryId);
    setActorLibrary(next);
    saveMapActorLibraryToIDB(next);
  };

  const handleCastEmbersEntry = async (entry: EmbersBridgeSpellEntry) => {
    playClickSound();
    const srcTarget = resolveSpellTargetObject(spellSourceChoice);
    const needsTwoTargets = entry.minTargets >= 2 || entry.replicate === "first_to_all";
    const targets = [srcTarget];

    if (needsTwoTargets) {
      const dstTarget = resolveSpellTargetObject(spellTargetChoice);
      const dist = Math.hypot(
        dstTarget.position.x - srcTarget.position.x,
        dstTarget.position.y - srcTarget.position.y
      );
      if (dist < 24) {
        targets.push({
          position: {
            x: srcTarget.position.x + (sceneDpi || 150) * 3,
            y: srcTarget.position.y,
          },
          size: 1,
          count: 1,
        });
      } else {
        targets.push(dstTarget);
      }
    }

    const res = await castEmbersSpell(entry.baseSpellId, targets, entry.parameters);
    if (!res.ok) {
      showToast(res.error || "Embers 施法失敗");
      return;
    }

    if (studioMode === "script") {
      const cue: MapSpellCue = {
        id: `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        spellId: entry.baseSpellId,
        label: entry.name,
        thumbnailUrl: entry.thumbnailUrl,
        parameters: entry.parameters,
        targets,
      };
      setBeatSpellDrafts((prev) => [...prev, cue]);
    }
  };

  // =========================================================================
  // MEMOIZED STAGE INTERACTION CALLBACKS
  // =========================================================================
  const selectToken = useCallback((id: string | null) => {
    const prevSel = selectedTokenIdRef.current;
    if (id && id !== prevSel) {
      if (prevSel) setPrevSelectedTokenId(prevSel);
      setSelectedTokenId(id);
      const found = sceneItemsRef.current.find((i) => i.id === id);
      if (found) setSpeakerDraft((found as any).text?.plainText || found.name || "");
      if (inspectorTabRef.current === "director") setInspectorTab("actor");
    } else if (!id) {
      setSelectedTokenId(null);
    }
  }, []);

  const handleCameraStream = useCallback((cam: { x: number; y: number; viewWidth: number }) => {
    if (roleRef.current !== "GM" || !isLiveRef.current) return;
    sendSlideshowBroadcast(
      {
        type: "MAP_THEATER_SYNC",
        state: { ...stateRef.current, camera: cam, cameraDurationSec: 0.14, updatedAt: Date.now() },
        targetPlayerIds: targetsRef.current,
      },
      "REMOTE"
    ).catch(() => {});
  }, []);
  // Automatically release camera follow tracking when DM pans manually
  const handlePanCancelFollow = useCallback(() => {
    if (previewMotionTimerRef.current) {
      clearTimeout(previewMotionTimerRef.current);
      previewMotionTimerRef.current = null;
    }
    setPreviewingMotion(false);
    updateTheaterState((prev) => {
      if (!prev.followTokenId) return prev;
      return { ...prev, followTokenId: undefined };
    }, true);
    showToast("已手動取景並解除角色跟拍");
  }, [updateTheaterState, showToast]);
  const handleCameraCommit = useCallback(
    (cam: { x: number; y: number; viewWidth: number }, immediate: boolean) => {
      updateTheaterState(
        (prev) => ({
          ...prev,
          camera: { ...cam },
          cameraMode: "free",
          cameraDurationSec: immediate ? 0.25 : 0.12,
        }),
        immediate
      );
    },
    [updateTheaterState]
  );

  const handleZoomButton = (factor: number) => {
    playClickSound();
    const cur = stateRef.current.camera;
    const nextW = Math.max(240, Math.min(8000, Math.round(cur.viewWidth * factor)));
    dispatchCamera({ x: cur.x, y: cur.y, viewWidth: nextW }, 220, { cameraMode: "free" });
  };

  const handleResetFocus = () => {
    playClickSound();
    const cam = computeSmartDefaultCamera(effectiveStageItems, sceneDpi);
    dispatchCamera(cam, 550, {
      cameraMode: "free",
      spotlightTokenId: undefined,
      followTokenId: undefined,
    });
  };

  const updateDraftCue = useCallback((tokenId: string, patch: Partial<MapBeatTokenCue>) => {
    setDraftCues((prev) => {
      const existing = prev[tokenId];
      if (existing) {
        return { ...prev, [tokenId]: { ...existing, ...patch } };
      }
      const item = sceneItemsRef.current.find((i) => i.id === tokenId);
      if (!item) return prev;
      const pos = pendingPositionsRef.current[tokenId] || item.position;
      const vis = stateRef.current.tokenVisuals?.[tokenId];
      const base: MapBeatTokenCue = {
        tokenId,
        fromX: Math.round(pos.x),
        fromY: Math.round(pos.y),
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        visible: item.visible,
        delaySec: 0,
        action: "none",
        bubble: "none",
        revealStyle: revealStyleRef.current,
        moveStyle: "normal",
        pathCurve: "straight",
        scaleMult: vis?.scaleMult ?? 1,
        rotationOffset: vis?.rotationOffset ?? 0,
        visualEffect: vis?.visualEffect ?? "normal",
      };
      return { ...prev, [tokenId]: { ...base, ...patch } };
    });
  }, []);

  const handleDraftGhostMove = useCallback(
    (tokenId: string, x: number, y: number) => {
      updateDraftCue(tokenId, { x, y });
    },
    [updateDraftCue]
  );

  const handleDirectTokenDrag = useCallback(
    async (tokenId: string, x: number, y: number, done: boolean) => {
      if (!done) {
        if (isLiveRef.current) {
          sendSlideshowBroadcast(
            {
              type: "MAP_THEATER_TOKEN_MOVE",
              tokenId,
              x,
              y,
              targetPlayerIds: targetsRef.current,
            },
            "REMOTE"
          ).catch(() => {});
        }
        return;
      }

      if (isVirtualActorId(tokenId)) {
        const rx = Math.round(x);
        const ry = Math.round(y);
        if (isLiveRef.current) {
          sendSlideshowBroadcast(
            {
              type: "MAP_THEATER_TOKEN_MOVE",
              tokenId,
              x: rx,
              y: ry,
              targetPlayerIds: targetsRef.current,
            },
            "REMOTE"
          ).catch(() => {});
        }
        updateTheaterState(
          (prev) => ({
            ...prev,
            virtualActors: (prev.virtualActors || []).map((va) =>
              va.id === tokenId ? { ...va, x: rx, y: ry } : va
            ),
          }),
          true
        );
        return;
      }

      setPendingPositions((prev) => ({ ...prev, [tokenId]: { x, y, ts: Date.now() } }));
      if (isLiveRef.current) {
        sendSlideshowBroadcast(
          {
            type: "MAP_THEATER_TOKEN_MOVE",
            tokenId,
            x,
            y,
            targetPlayerIds: targetsRef.current,
          },
          "REMOTE"
        ).catch(() => {});
      }
      await OBR.scene.items.updateItems([tokenId], (items) => {
        if (items.length > 0) items[0].position = { x, y };
      });
    },
    [updateTheaterState]
  );

  const publishTokenSpeech = useCallback(
    (tokenId: string | undefined, name: string, text: string, mode: MapSpeechMode) => {
      playClickSound();
      const targetToken = tokenId ? sceneItemsRef.current.find((i) => i.id === tokenId) : null;
      const targetPos = targetToken
        ? pendingPositionsRef.current[targetToken.id] || targetToken.position
        : null;
      const met =
        targetToken && targetPos
          ? getTokenWorldMetrics(targetToken, targetPos, sceneDpiRef.current)
          : null;

      setSpeechModeDraft(mode);
      setSpeakerDraft(name);
      setCaptionDraft(text);

      if (autoFollowRef.current && met) {
        dispatchCamera(
          { ...stateRef.current.camera, x: met.centerX, y: met.centerY },
          Math.round((stateRef.current.cameraDurationSec ?? 0.9) * 1000),
          {
            speechMode: mode,
            speakerName: name.trim(),
            speakerTokenId: mode === "bubble" ? tokenId : undefined,
            spotlightTokenId: tokenId || stateRef.current.spotlightTokenId,
            caption: text,
            locationTitle: locationTitleRef.current.trim(),
            locationSubtitle: locationSubRef.current.trim(),
          }
        );
        return;
      }

      updateTheaterState(
        (prev) => ({
          ...prev,
          speechMode: mode,
          speakerName: name.trim(),
          speakerTokenId: mode === "bubble" ? tokenId : undefined,
          spotlightTokenId: tokenId || prev.spotlightTokenId,
          caption: text,
          locationTitle: locationTitleRef.current.trim(),
          locationSubtitle: locationSubRef.current.trim(),
        }),
        true
      );
    },
    [dispatchCamera, updateTheaterState]
  );

  const handleStageDoubleClick = useCallback(() => {
    playClickSound();
    setInlinePrompt({
      mode: "narration",
      text: stateRef.current.speechMode === "narration" ? stateRef.current.caption : "",
    });
  }, []);

  const handleTokenDoubleClick = useCallback(
    (tok: ObrImage) => {
      playClickSound();
      selectToken(tok.id);
      const name = (tok as any).text?.plainText || tok.name || "角色";
      setInlinePrompt({
        mode: "bubble",
        tokenId: tok.id,
        name,
        text: stateRef.current.speakerTokenId === tok.id ? stateRef.current.caption : "",
      });
    },
    [selectToken]
  );

  const handleInlinePromptSubmit = useCallback(
    (prompt: InlinePromptState) => {
      if (prompt.mode === "bubble") {
        publishTokenSpeech(prompt.tokenId, prompt.name || "", prompt.text, "bubble");
      } else {
        publishTokenSpeech(undefined, "", prompt.text, "narration");
      }
      setInlinePrompt(null);
    },
    [publishTokenSpeech]
  );

  const handlePreviewStagedPaths = () => {
    const glides: ActiveTokenGlide[] = [];
    let maxSpanMs = Math.round((theaterState.cameraDurationSec ?? 0.9) * 1000);

    for (const cue of Object.values(draftCues)) {
      const item = effectiveStageItems.find((i) => i.id === cue.tokenId);
      if (!item) continue;
      const curPos = pendingPositions[item.id] || item.position;
      const fromX = typeof cue.fromX === "number" ? cue.fromX : curPos.x;
      const fromY = typeof cue.fromY === "number" ? cue.fromY : curPos.y;
      if (Math.hypot(cue.x - fromX, cue.y - fromY) <= 10) continue;
      const delayMs = Math.round((cue.delaySec || 0) * 1000);
      const durationMs = moveStyleDurationMs(cue.moveStyle);
      if (delayMs + durationMs > maxSpanMs) maxSpanMs = delayMs + durationMs;
      glides.push({
        tokenId: cue.tokenId,
        fromX,
        fromY,
        toX: cue.x,
        toY: cue.y,
        curve: cue.pathCurve || "straight",
        moveStyle: cue.moveStyle || "normal",
        startTime: performance.now(),
        delayMs,
        durationMs,
      });
    }

    const hasMotion =
      (theaterState.cameraDrift && theaterState.cameraDrift !== "none") ||
      Boolean(theaterState.followTokenId);
    const hasImpact = beatImpactDraft !== "none";
    const hasSpells = beatSpellDrafts.length > 0;

    if (glides.length === 0 && !hasMotion && !hasImpact && !hasSpells) {
      showToast("請先拉出走位落點、或設定運鏡、衝擊與法術效果");
      return;
    }

    if (glides.length > 0) {
      startLocalGlides(glides, false);
    }

    setPreviewingMotion(true);
    if (previewMotionTimerRef.current) clearTimeout(previewMotionTimerRef.current);
    previewMotionTimerRef.current = setTimeout(() => {
      setPreviewingMotion(false);
      previewMotionTimerRef.current = null;
    }, Math.max(2600, maxSpanMs + 1400));

    if (hasImpact) {
      const impDelayMs = Math.round(beatImpactDelayDraft * 1000);
      const t = setTimeout(() => {
        setImpactEvent({ kind: beatImpactDraft, key: Date.now() });
      }, impDelayMs);
      beatEffectTimersRef.current.push(t);
    }

    if (hasSpells) {
      const spellDelayMs = Math.round(beatSpellDelayDraft * 1000);
      const firePreviewSpells = () => {
        for (const spCue of beatSpellDrafts) {
          castEmbersSpell(spCue.spellId, spCue.targets, spCue.parameters).catch(() => {});
        }
      };
      if (spellDelayMs <= 0) {
        firePreviewSpells();
      } else {
        beatEffectTimersRef.current.push(setTimeout(firePreviewSpells, spellDelayMs));
      }
    }

    showToast(
      glides.length > 0 ? `預演本拍 ${glides.length} 位角色走位與動態` : "預演本拍運鏡與特效"
    );
  };

  // =========================================================================
  // ACTOR VISUALS, ACTIONS, INSTANT IMPACTS & DIALOGUE
  // =========================================================================
  const handleUpdateTokenVisual = (
    tokenId: string,
    patch: { scaleMult?: number; rotationOffset?: number; visualEffect?: SlidePortraitEffect }
  ) => {
    updateDraftCue(tokenId, patch);
    updateTheaterState(
      (prev) => ({
        ...prev,
        tokenVisuals: {
          ...(prev.tokenVisuals || {}),
          [tokenId]: { ...(prev.tokenVisuals?.[tokenId] || {}), ...patch },
        },
      }),
      false
    );
  };

  const handleTriggerImpact = (kind: SlideImpact, bindToBeat = false) => {
    playClickSound();
    setImpactEvent({ kind, key: Date.now() });
    if (bindToBeat) setBeatImpactDraft(kind);
    if (role === "GM" && isLiveRef.current) {
      sendSlideshowBroadcast(
        {
          type: "MAP_THEATER_IMPACT",
          impact: kind,
          targetPlayerIds: targetsRef.current,
        },
        "REMOTE"
      ).catch(() => {});
    }
  };

  const handleTriggerTokenAction = (tokenId: string, action: TokenCutsceneAction) => {
    playClickSound();
    setTokenActions((prev) => ({
      ...prev,
      [tokenId]: { action, key: Date.now() + Math.random() },
    }));
    updateDraftCue(tokenId, { action });
    if (role === "GM" && isLiveRef.current) {
      sendSlideshowBroadcast(
        {
          type: "MAP_THEATER_TOKEN_ACTION",
          tokenId,
          action,
          targetPlayerIds: targetsRef.current,
        },
        "REMOTE"
      ).catch(() => {});
    }
  };

  const handleTriggerTokenBubble = (tokenId: string, bubble: TokenBubbleType) => {
    playClickSound();
    setLocalTokenBubble(tokenId, bubble);
    updateDraftCue(tokenId, { bubble });
    if (role === "GM" && isLiveRef.current) {
      sendSlideshowBroadcast(
        {
          type: "MAP_THEATER_TOKEN_BUBBLE",
          tokenId,
          bubble,
          targetPlayerIds: targetsRef.current,
        },
        "REMOTE"
      ).catch(() => {});
    }
  };

  const handleToggleTokenVisibility = async (token: ObrImage) => {
    if (role !== "GM") return;
    playClickSound();
    const nextVisible = !token.visible;
    updateDraftCue(token.id, { visible: nextVisible, revealStyle: revealStyleDraft });
    if (isVirtualActorId(token.id)) {
      updateTheaterState(
        (prev) => ({
          ...prev,
          virtualActors: (prev.virtualActors || []).map((va) =>
            va.id === token.id ? { ...va, visible: nextVisible } : va
          ),
        }),
        true
      );
    } else {
      await OBR.scene.items.updateItems([token.id], (items) => {
        if (items.length > 0) items[0].visible = nextVisible;
      });
    }
    if (nextVisible) {
      handleTriggerTokenAction(token.id, "appear");
      if (revealStyleDraft !== "none") {
        triggerLocalRevealRing(token.id, revealStyleDraft);
        if (isLiveRef.current) {
          sendSlideshowBroadcast(
            {
              type: "MAP_THEATER_TOKEN_REVEAL",
              tokenId: token.id,
              style: revealStyleDraft,
              targetPlayerIds: targetsRef.current,
            },
            "REMOTE"
          ).catch(() => {});
        }
        if (revealStyleDraft === "thunder") handleTriggerImpact("lightning");
        else if (revealStyleDraft === "flame") handleTriggerImpact("fireWave");
        else if (revealStyleDraft === "frost") handleTriggerImpact("frostSnap");
        else if (revealStyleDraft === "holy") handleTriggerImpact("holyPillar");
      }
    }
  };

  const applyCameraModePreset = (mode: MapCameraMode, focusToken?: ObrImage | null) => {
    playClickSound();
    const target = focusToken || effectiveStageItems.find((i) => i.id === selectedTokenId) || null;
    const durMs = Math.round((theaterState.cameraDurationSec ?? 0.9) * 1000);

    if (mode === "closeup" && target) {
      const pos = pendingPositions[target.id] || target.position;
      const met = getTokenWorldMetrics(target, pos, sceneDpi);
      dispatchCamera(
        {
          x: met.centerX,
          y: met.centerY,
          viewWidth: Math.max(460, Math.min(1050, met.visualWidth * 5.2)),
        },
        durMs,
        { cameraMode: "closeup", spotlightTokenId: target.id }
      );
      return;
    }

    if (mode === "versus" && target) {
      const charList = effectiveStageItems.filter(
        (i) => (i.layer === "CHARACTER" || i.layer === "MOUNT") && i.id !== target.id && i.visible
      );
      let other = prevSelectedTokenId ? charList.find((c) => c.id === prevSelectedTokenId) : null;
      if (!other && charList.length > 0) {
        other = charList.reduce((best, cur) => {
          const dBest = Math.hypot(best.position.x - target.position.x, best.position.y - target.position.y);
          const dCur = Math.hypot(cur.position.x - target.position.x, cur.position.y - target.position.y);
          return dCur < dBest ? cur : best;
        }, charList[0]);
      }
      if (other) {
        const p1 = pendingPositions[target.id] || target.position;
        const p2 = pendingPositions[other.id] || other.position;
        const m1 = getTokenWorldMetrics(target, p1, sceneDpi);
        const m2 = getTokenWorldMetrics(other, p2, sceneDpi);
        const dist = Math.hypot(m2.centerX - m1.centerX, m2.centerY - m1.centerY);
        dispatchCamera(
          {
            x: (m1.centerX + m2.centerX) / 2,
            y: (m1.centerY + m2.centerY) / 2,
            viewWidth: Math.max(660, Math.min(2400, dist * 2.15 + 320)),
          },
          durMs,
          { cameraMode: "versus", spotlightTokenId: undefined }
        );
        return;
      }
    }

    updateTheaterState((prev) => ({ ...prev, cameraMode: mode }), true);
  };

  const handleClearDialogue = () => {
    playClickSound();
    setCaptionDraft("");
    updateTheaterState(
      (prev) => ({ ...prev, speakerName: "", caption: "", speakerTokenId: undefined }),
      true
    );
  };

  // =========================================================================
  // PERSONAL PRESETS & BATCH STYLE APPLY
  // =========================================================================
  const handleSaveCustomPreset = () => {
    const label = customPresetName.trim();
    if (!label) {
      showToast("請先輸入自訂情境名稱");
      return;
    }
    playClickSound();
    const cur = stateRef.current;
    const pack: MapDirectorPreset = {
      id: `map-custom-${Date.now().toString(36)}`,
      label,
      accent: cur.speakerColor || "#bb99ff",
      isCustom: true,
      statePatch: {
        filter: cur.filter,
        mistLayer: cur.mistLayer,
        mistIntensity: cur.mistIntensity,
        particles: cur.particles,
        particleDensity: cur.particleDensity,
        frameOverlay: cur.frameOverlay,
        spotlightDim: cur.spotlightDim,
        cameraDrift: cur.cameraDrift,
        cameraDriftStrength: cur.cameraDriftStrength,
        bubbleTheme: cur.bubbleTheme,
        locationCardStyle: cur.locationCardStyle,
        fontStyle: cur.fontStyle,
        textSize: cur.textSize,
        textAnimation: cur.textAnimation,
        typewriterSpeed: cur.typewriterSpeed,
      },
    };
    const next = [...customPresets.filter((p) => p.label !== label), pack];
    setCustomPresets(next);
    saveCustomMapPresetsToIDB(next);
    setCustomPresetName("");
    showToast(`已收藏自訂情境：${label}`);
  };

  const handleDeleteCustomPreset = (id: string) => {
    playClickSound();
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    saveCustomMapPresetsToIDB(next);
  };

  const handleApplyAtmosphereToFollowingBeats = () => {
    if (!activeScript || activeScript.beats.length === 0) {
      showToast("目前劇本尚未錄製任何節拍");
      return;
    }
    playClickSound();
    const startIdx = Math.max(0, activeBeatIdx);
    const cur = stateRef.current;
    let count = 0;
    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              beats: s.beats.map((b, idx) => {
                if (idx < startIdx) return b;
                count += 1;
                return {
                  ...b,
                  filter: cur.filter,
                  mistLayer: cur.mistLayer,
                  mistIntensity: cur.mistIntensity,
                  particles: cur.particles,
                  particleDensity: cur.particleDensity,
                  frameOverlay: cur.frameOverlay,
                  cameraDrift: cur.cameraDrift,
                  cameraDriftStrength: cur.cameraDriftStrength,
                  bubbleTheme: cur.bubbleTheme,
                  locationCardStyle: cur.locationCardStyle,
                  fontStyle: cur.fontStyle,
                  textSize: cur.textSize,
                  textAnimation: cur.textAnimation,
                  typewriterSpeed: cur.typewriterSpeed,
                  showSpeakerName: cur.showSpeakerName,
                };
              }),
              updatedAt: Date.now(),
            }
          : s
      )
    );
    showToast(`已套用目前風格至後續 ${count} 拍`);
  };

  // =========================================================================
  // INDEPENDENT PER-BEAT SLIDE CHOREOGRAPHY ENGINE
  // =========================================================================
  const activeScript = scripts.find((s) => s.id === activeScriptId) || scripts[0] || null;
  const scriptDefaultAdvance: MapBeatAdvanceMode = activeScript?.defaultAdvanceMode || "manual";
  const scriptDefaultDuration: number = activeScript?.defaultDurationSec || 4;

  const commitScripts = (next: MapCutsceneScript[]) => {
    setScripts(next);
    saveMapScriptsToIDB(next);
  };

  const handleUpdateScriptDefaultAdvance = (
    mode: MapBeatAdvanceMode,
    nextDuration?: number
  ) => {
    if (!activeScript) return;
    playClickSound();
    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              defaultAdvanceMode: mode,
              defaultDurationSec: nextDuration ?? s.defaultDurationSec ?? 4,
              updatedAt: Date.now(),
            }
          : s
      )
    );
  };

  const handleCycleBeatAdvanceOverride = (idx: number) => {
    if (!activeScript || !activeScript.beats[idx]) return;
    playClickSound();
    const cur = activeScript.beats[idx].advanceMode;
    let nextMode: MapBeatAdvanceMode | undefined;
    if (cur === undefined) nextMode = "manual";
    else if (cur === "manual") nextMode = "timed";
    else if (cur === "timed") nextMode = "chain";
    else nextMode = undefined;

    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              beats: s.beats.map((b, i) =>
                i === idx
                  ? {
                      ...b,
                      advanceMode: nextMode,
                      durationSec:
                        nextMode === "timed" ? b.durationSec || s.defaultDurationSec || 4 : b.durationSec,
                    }
                  : b
              ),
              updatedAt: Date.now(),
            }
          : s
      )
    );
  };

  const handleCreateScript = () => {
    playClickSound();
    cancelBeatTimers();
    const created: MapCutsceneScript = {
      id: Date.now().toString(36),
      title: `過場劇本 ${scripts.length + 1}`,
      defaultAdvanceMode: "manual",
      defaultDurationSec: 4,
      beats: [],
      updatedAt: Date.now(),
    };
    commitScripts([...scripts, created]);
    setActiveScriptId(created.id);
    setActiveBeatIdx(-1);
    setDraftCues({});
    setBeatSpellDrafts([]);
    setBeatSpellDelayDraft(0);
    setBeatImpactDelayDraft(0);
    showToast("已建立新過場劇本");
  };

  const handleDeleteScript = (id: string) => {
    playClickSound();
    cancelBeatTimers();
    const next = scripts.filter((s) => s.id !== id);
    commitScripts(next);
    if (activeScriptId === id) {
      setActiveScriptId(next[0]?.id || "");
      setActiveBeatIdx(-1);
      setIsAutoPlaying(false);
    }
  };

  const handleReorderBeat = (fromIdx: number, toIdx: number) => {
    if (!activeScript || fromIdx === toIdx) return;
    playClickSound();
    const nextBeats = [...activeScript.beats];
    const [moved] = nextBeats.splice(fromIdx, 1);
    nextBeats.splice(toIdx, 0, moved);
    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id ? { ...s, beats: nextBeats, updatedAt: Date.now() } : s
      )
    );
    if (activeBeatIdx === fromIdx) setActiveBeatIdx(toIdx);
  };

  const buildCurrentSceneBeat = (
    existingBeat?: MapCutsceneBeat,
    inheritPrevEndAsStart = false
  ): MapCutsceneBeat => {
    const curState = stateRef.current;
    const lastRecordedBeat =
      inheritPrevEndAsStart && activeScript && activeScript.beats.length > 0
        ? activeScript.beats[activeScript.beats.length - 1]
        : null;
    const prevEndMap = new Map(
      (lastRecordedBeat?.tokenCues || []).map((c) => [c.tokenId, c])
    );

    const cues: MapBeatTokenCue[] = effectiveStageItems
      .filter((it) => it.layer === "CHARACTER" || it.layer === "MOUNT" || it.layer === "PROP")
      .map((it) => {
        const draft = draftCues[it.id];
        const pos = pendingPositions[it.id] || it.position;
        const vis = curState.tokenVisuals?.[it.id];
        const prevEnd = prevEndMap.get(it.id);

        const targetX = draft ? draft.x : Math.round(pos.x);
        const targetY = draft ? draft.y : Math.round(pos.y);

        // Preserve explicit start coordinates when updating a beat, or chain from the previous beat end for a new beat
        const startX = existingBeat
          ? typeof draft?.fromX === "number"
            ? draft.fromX
            : Math.round(pos.x)
          : prevEnd
          ? prevEnd.x
          : typeof draft?.fromX === "number"
          ? draft.fromX
          : Math.round(pos.x);
        const startY = existingBeat
          ? typeof draft?.fromY === "number"
            ? draft.fromY
            : Math.round(pos.y)
          : prevEnd
          ? prevEnd.y
          : typeof draft?.fromY === "number"
          ? draft.fromY
          : Math.round(pos.y);

        return {
          tokenId: it.id,
          fromX: startX,
          fromY: startY,
          x: targetX,
          y: targetY,
          visible: draft ? draft.visible : it.visible,
          delaySec: draft?.delaySec ?? 0,
          action: draft?.action || "none",
          bubble: draft?.bubble || "none",
          revealStyle: draft?.revealStyle || revealStyleDraft,
          moveStyle: draft?.moveStyle || "normal",
          pathCurve: draft?.pathCurve || "straight",
          scaleMult: draft?.scaleMult ?? vis?.scaleMult ?? 1,
          rotationOffset: draft?.rotationOffset ?? vis?.rotationOffset ?? 0,
          visualEffect: draft?.visualEffect ?? vis?.visualEffect ?? "normal",
        };
      });

    return {
      id: existingBeat?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      label: curState.caption
        ? curState.caption.slice(0, 10)
        : curState.locationTitle || `第 ${(activeScript?.beats.length || 0) + 1} 拍`,
      camera: { ...curState.camera },
      cameraMode: curState.cameraMode || "free",
      cameraDurationSec: curState.cameraDurationSec ?? 0.9,
      cameraDrift: curState.cameraDrift || "none",
      cameraDriftStrength: curState.cameraDriftStrength ?? 1,
      followTokenId: curState.followTokenId,
      transition: curState.transition || "none",
      speechMode: curState.speechMode || "bubble",
      showSpeakerName: Boolean(curState.showSpeakerName),
      advanceMode: existingBeat?.advanceMode,
      durationSec: existingBeat?.durationSec,
      spellDelaySec: beatSpellDelayDraft,
      impactDelaySec: beatImpactDelayDraft,
      bubbleTheme: curState.bubbleTheme || "glass",
      locationCardStyle: curState.locationCardStyle || "leftBar",
      fontStyle: curState.fontStyle || "serif",
      textSize: curState.textSize || "md",
      textAnimation: curState.textAnimation || "typewriter",
      typewriterSpeed: curState.typewriterSpeed || "normal",
      speakerName: curState.speakerName,
      speakerColor: curState.speakerColor,
      speakerTokenId: curState.speakerTokenId,
      caption: curState.caption,
      locationTitle: curState.locationTitle || "",
      locationSubtitle: curState.locationSubtitle || "",
      spotlightTokenId: curState.spotlightTokenId,
      spotlightDim: Boolean(curState.spotlightDim),
      filter: curState.filter,
      mistLayer: curState.mistLayer,
      mistIntensity: curState.mistIntensity ?? 0.65,
      particles: curState.particles,
      particleDensity: curState.particleDensity ?? 0.65,
      frameOverlay: curState.frameOverlay,
      impact: beatImpactDraft,
      tokenCues: cues,
      virtualActors:
        curState.virtualActors && curState.virtualActors.length > 0
          ? curState.virtualActors.map((va) => {
              const matchingCue = cues.find((c) => c.tokenId === va.id);
              return {
                ...va,
                x: matchingCue ? matchingCue.x : va.x,
                y: matchingCue ? matchingCue.y : va.y,
                visible: matchingCue ? matchingCue.visible : va.visible,
              };
            })
          : undefined,
      spellCues: beatSpellDrafts.length > 0 ? [...beatSpellDrafts] : undefined,
    };
  };

  const handleRecordNewBeat = async () => {
    playClickSound();
    let targetScript = activeScript;
    let baseScripts = scripts;
    if (!targetScript) {
      targetScript = {
        id: Date.now().toString(36),
        title: "過場劇本 1",
        defaultAdvanceMode: "manual",
        defaultDurationSec: 4,
        beats: [],
        updatedAt: Date.now(),
      };
      baseScripts = [...scripts, targetScript];
      setActiveScriptId(targetScript.id);
    }

    const newBeat = buildCurrentSceneBeat(undefined, true);
    const nextScripts = baseScripts.map((s) =>
      s.id === targetScript!.id
        ? { ...s, beats: [...s.beats, newBeat], updatedAt: Date.now() }
        : s
    );
    commitScripts(nextScripts);
    setActiveBeatIdx(targetScript.beats.length);

    // Move changed tokens to the newly recorded end positions so the next beat stages cleanly from there
    const changedRealIds: string[] = [];
    const cueMap = new Map<string, MapBeatTokenCue>();
    const nextPending: Record<string, { x: number; y: number; ts: number }> = {};
    const virtualEndUpdates = new Map<string, { x: number; y: number; visible: boolean }>();
    const now = Date.now();

    for (const cue of newBeat.tokenCues) {
      const existing = effectiveStageItems.find((i) => i.id === cue.tokenId);
      if (!existing) continue;
      const moved = Math.hypot(cue.x - existing.position.x, cue.y - existing.position.y) > 1.5;
      const visDiff = existing.visible !== cue.visible;
      if (moved || visDiff) {
        if (isVirtualActorId(cue.tokenId)) {
          virtualEndUpdates.set(cue.tokenId, { x: cue.x, y: cue.y, visible: cue.visible });
        } else {
          changedRealIds.push(cue.tokenId);
          cueMap.set(cue.tokenId, cue);
          nextPending[cue.tokenId] = { x: cue.x, y: cue.y, ts: now };
        }
      }
    }

    if (virtualEndUpdates.size > 0) {
      updateTheaterState(
        (prev) => ({
          ...prev,
          virtualActors: (prev.virtualActors || []).map((va) => {
            const upd = virtualEndUpdates.get(va.id);
            return upd ? { ...va, x: upd.x, y: upd.y, visible: upd.visible } : va;
          }),
        }),
        true
      );
    }

    if (changedRealIds.length > 0) {
      setPendingPositions((prev) => ({ ...prev, ...nextPending }));
      OBR.scene.items
        .updateItems(changedRealIds, (items) => {
          for (const item of items) {
            const c = cueMap.get(item.id);
            if (!c) continue;
            item.position = { x: c.x, y: c.y };
            item.visible = c.visible;
          }
        })
        .catch(() => {});
    }

    // Reset one-shot per-beat actions/bubbles so recording the next beat starts clean
    const nextDrafts: Record<string, MapBeatTokenCue> = {};
    for (const cue of newBeat.tokenCues) {
      nextDrafts[cue.tokenId] = {
        ...cue,
        fromX: cue.x,
        fromY: cue.y,
        delaySec: 0,
        action: "none",
        bubble: "none",
      };
    }
    setDraftCues(nextDrafts);
    setTokenActions({});
    clearLocalTokenBubbles();
    setBeatImpactDraft("none");
    setBeatSpellDrafts([]);
    setBeatSpellDelayDraft(0);
    setBeatImpactDelayDraft(0);
    showToast(`已錄製第 #${targetScript.beats.length + 1} 拍`);
  };

  const handleOverwriteBeat = () => {
    if (!activeScript || activeBeatIdx < 0 || !activeScript.beats[activeBeatIdx]) return;
    playClickSound();
    const old = activeScript.beats[activeBeatIdx];
    const updated = buildCurrentSceneBeat(old, false);
    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id
          ? {
              ...s,
              beats: s.beats.map((b, i) => (i === activeBeatIdx ? updated : b)),
              updatedAt: Date.now(),
            }
          : s
      )
    );
    const nextDrafts: Record<string, MapBeatTokenCue> = {};
    for (const cue of updated.tokenCues) nextDrafts[cue.tokenId] = { ...cue };
    setDraftCues(nextDrafts);
    showToast(`已更新第 #${activeBeatIdx + 1} 拍`);
  };

  const handleDeleteBeat = (idx: number) => {
    if (!activeScript) return;
    playClickSound();
    cancelBeatTimers();
    const nextBeats = activeScript.beats.filter((_, i) => i !== idx);
    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id ? { ...s, beats: nextBeats, updatedAt: Date.now() } : s
      )
    );
    setActiveBeatIdx(Math.min(idx, nextBeats.length - 1));
  };
  // Duplicate a beat and insert the copy immediately to the right of the source card
  const handleDuplicateBeat = (idx: number) => {
    if (!activeScript || !activeScript.beats[idx]) return;
    playClickSound();
    cancelBeatTimers();
    setIsAutoPlaying(false);

    const source = activeScript.beats[idx];
    const cloned: MapCutsceneBeat = {
      ...source,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      camera: { ...source.camera },
      tokenCues: source.tokenCues.map((c) => ({ ...c })),
      virtualActors: source.virtualActors ? source.virtualActors.map((v) => ({ ...v })) : undefined,
      spellCues: source.spellCues
        ? source.spellCues.map((s) => ({
            ...s,
            id: `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            parameters: s.parameters ? { ...s.parameters } : undefined,
            targets: s.targets.map((t) => ({ ...t, position: { ...t.position } })),
          }))
        : undefined,
    };

    const nextBeats = [...activeScript.beats];
    nextBeats.splice(idx + 1, 0, cloned);
    commitScripts(
      scripts.map((s) =>
        s.id === activeScript.id ? { ...s, beats: nextBeats, updatedAt: Date.now() } : s
      )
    );

    const nextDrafts: Record<string, MapBeatTokenCue> = {};
    for (const cue of cloned.tokenCues) nextDrafts[cue.tokenId] = { ...cue };
    setDraftCues(nextDrafts);
    setActiveBeatIdx(idx + 1);
    showToast(`已複製並插入至第 #${idx + 2} 拍`);
  };
  // Play an independent beat silently without transition click sounds
  const handlePlayBeat = async (beatIdx: number) => {
    if (!activeScript) return;
    const beat = activeScript.beats[beatIdx];
    if (!beat) return;
    cancelBeatTimers();
    setActiveBeatIdx(beatIdx);
    setInlinePrompt(null);

    // Defer non-stage inspector form draft updates so the Canvas transition & glide paint immediately on frame 0
    const loadedDrafts: Record<string, MapBeatTokenCue> = {};
    for (const cue of beat.tokenCues) loadedDrafts[cue.tokenId] = { ...cue };
    startTransition(() => {
      setDraftCues(loadedDrafts);
      setSpeakerDraft(beat.speakerName || "");
      setCaptionDraft(beat.caption || "");
      setLocationTitleDraft(beat.locationTitle || "");
      setLocationSubDraft(beat.locationSubtitle || "");
      setSpeechModeDraft(beat.speechMode || "bubble");
      setBeatImpactDraft(beat.impact || "none");
      setBeatSpellDrafts(beat.spellCues ? [...beat.spellCues] : []);
      setBeatSpellDelayDraft(beat.spellDelaySec || 0);
      setBeatImpactDelayDraft(beat.impactDelaySec || 0);
    });

    const nowEpoch = Date.now();
    const nowPerf = performance.now();
    const glidesToRun: ActiveTokenGlide[] = [];
    const liveCues: MapBeatTokenCue[] = [];
    const changedRealIds: string[] = [];
    const changedVisRealIds: string[] = [];
    const changedCueMap = new Map<string, MapBeatTokenCue>();
    const snapPending: Record<string, { x: number; y: number; ts: number }> = {};
    const nextTokenVisuals: Record<
      string,
      { scaleMult?: number; rotationOffset?: number; visualEffect?: SlidePortraitEffect }
    > = {};

    // Combine real stage items + beat virtual actors so jumps across beats resolve all actors cleanly
    const beatVirtualList =
      beat.virtualActors && beat.virtualActors.length > 0
        ? beat.virtualActors
        : stateRef.current.virtualActors || [];
    const beatStageLookup = new Map<string, ObrImage>();
    for (const item of effectiveStageItems) beatStageLookup.set(item.id, item);
    for (const va of beatVirtualList) {
      if (!beatStageLookup.has(va.id)) {
        beatStageLookup.set(va.id, virtualActorToStageItem(va, sceneDpi));
      }
    }

    let maxGlideEndMs = 0;

    // Clear previous beat's transient bubbles & reveal rings before evaluating this beat
    clearLocalTokenBubbles();
    clearLocalRevealRings();
    const prevBeat = beatIdx > 0 ? activeScript.beats[beatIdx - 1] : null;
    const prevBeatVisMap = new Map<string, boolean>(
      (prevBeat?.tokenCues || []).map((c) => [c.tokenId, c.visible])
    );

    const batchedActions: Record<string, { action: TokenCutsceneAction; key: number }> = {};

    for (const cue of beat.tokenCues) {
      const existing = beatStageLookup.get(cue.tokenId);
      if (!existing) continue;

      const startX = typeof cue.fromX === "number" ? cue.fromX : existing.position.x;
      const startY = typeof cue.fromY === "number" ? cue.fromY : existing.position.y;
      const pathMoved = Math.hypot(cue.x - startX, cue.y - startY) > 8;
      const delayMs = Math.round((cue.delaySec || 0) * 1000);

      if (pathMoved) {
        const dur = moveStyleDurationMs(cue.moveStyle);
        if (delayMs + dur > maxGlideEndMs) maxGlideEndMs = delayMs + dur;
        glidesToRun.push({
          tokenId: cue.tokenId,
          fromX: startX,
          fromY: startY,
          toX: cue.x,
          toY: cue.y,
          curve: cue.pathCurve || "straight",
          moveStyle: cue.moveStyle || "normal",
          startTime: nowPerf,
          delayMs,
          durationMs: dur,
        });
      }

      // Only write to Owlbear Rodeo scene for real (non-virtual) items whose position or visibility actually changed
      const needsPosWrite = Math.hypot(cue.x - existing.position.x, cue.y - existing.position.y) > 1.5;
      const needsVisWrite = existing.visible !== cue.visible;
      if (!isVirtualActorId(cue.tokenId) && (needsPosWrite || needsVisWrite)) {
        changedRealIds.push(cue.tokenId);
        if (needsVisWrite) changedVisRealIds.push(cue.tokenId);
        changedCueMap.set(cue.tokenId, cue);
        if (!pathMoved && needsPosWrite) {
          snapPending[cue.tokenId] = { x: cue.x, y: cue.y, ts: nowEpoch };
        }
      }

      if (
        (cue.scaleMult && cue.scaleMult !== 1) ||
        (cue.rotationOffset && cue.rotationOffset !== 0) ||
        (cue.visualEffect && cue.visualEffect !== "normal")
      ) {
        nextTokenVisuals[cue.tokenId] = {
          scaleMult: cue.scaleMult ?? 1,
          rotationOffset: cue.rotationOffset ?? 0,
          visualEffect: cue.visualEffect ?? "normal",
        };
      }

      // Only auto-trigger reveal animation when transitioning sequentially from a previous beat
      // where this actor was explicitly hidden (never hallucinate "appear" when looping to beat #1)
      const prevWasHidden = prevBeatVisMap.has(cue.tokenId)
        ? prevBeatVisMap.get(cue.tokenId) === false
        : false;
      const justRevealed = beatIdx > 0 && prevWasHidden && cue.visible;
      const autoAction: TokenCutsceneAction | undefined =
        justRevealed && (!cue.action || cue.action === "none") ? "appear" : cue.action;
      const revealRing: TokenRevealStyle | undefined = justRevealed
        ? cue.revealStyle || "shadow"
        : undefined;

      liveCues.push({ ...cue, action: autoAction, revealStyle: revealRing });

      if (autoAction && autoAction !== "none") {
        batchedActions[cue.tokenId] = { action: autoAction, key: nowEpoch + Math.random() };
      }
      if (cue.bubble && cue.bubble !== "none") {
        setLocalTokenBubble(cue.tokenId, cue.bubble);
      }
      if (revealRing && revealRing !== "none") {
        triggerLocalRevealRing(cue.tokenId, revealRing);
      }
    }

    // Unconditionally replace actions so actions from another beat NEVER leak into this beat
    setTokenActions(batchedActions);

    if (Object.keys(snapPending).length > 0) {
      setPendingPositions((prev) => ({ ...prev, ...snapPending }));
    }

    if (glidesToRun.length > 0) {
      startLocalGlides(glidesToRun, true);
    } else {
      clearLocalGlides();
    }

    if (changedVisRealIds.length > 0) {
      // Visibility changes must sync immediately so revealed tokens appear on player screens
      OBR.scene.items
        .updateItems(changedVisRealIds, (items) => {
          for (const item of items) {
            const cue = changedCueMap.get(item.id);
            if (!cue) continue;
            item.visible = cue.visible;
          }
        })
        .catch(() => {});
    }

    if (changedRealIds.length > 0) {
      // Defer OBR scene position writes until after glides & beat transition finish so
      // host map & sibling extensions do not storm onChange on frame 0 of the animation!
      const posSettleMs = Math.max(460, maxGlideEndMs + 160);
      beatEffectTimersRef.current.push(
        setTimeout(() => {
          OBR.scene.items
            .updateItems(changedRealIds, (items) => {
              for (const item of items) {
                const cue = changedCueMap.get(item.id);
                if (!cue) continue;
                item.position = { x: cue.x, y: cue.y };
                item.visible = cue.visible;
              }
            })
            .catch(() => {});
        }, posSettleMs)
      );
    }

    // Layered delayed Embers spells
    const spellDelayMs = Math.round((beat.spellDelaySec || 0) * 1000);
    if (beat.spellCues && beat.spellCues.length > 0) {
      const fireSpells = () => {
        for (const spCue of beat.spellCues!) {
          castEmbersSpell(spCue.spellId, spCue.targets, spCue.parameters).catch(() => {});
        }
      };
      if (spellDelayMs <= 0) {
        fireSpells();
      } else {
        beatEffectTimersRef.current.push(setTimeout(fireSpells, spellDelayMs));
      }
    }

    const camDurMs = Math.round((beat.cameraDurationSec ?? 0.9) * 1000);
    camCmdSeqRef.current += 1;
    setCameraCommand({
      x: beat.camera.x,
      y: beat.camera.y,
      viewWidth: beat.camera.viewWidth,
      durationMs: camDurMs,
      seq: camCmdSeqRef.current,
    });

    const hasTransition = Boolean(beat.transition && beat.transition !== "none");
    if (hasTransition) setTransitionKey((k) => k + 1);

    updateTheaterState(
      (prev) => ({
        ...prev,
        camera: { ...beat.camera },
        cameraMode: beat.cameraMode || "free",
        cameraDurationSec: beat.cameraDurationSec ?? 0.9,
        cameraDrift: beat.cameraDrift || "none",
        cameraDriftStrength: beat.cameraDriftStrength ?? 1,
        followTokenId: beat.followTokenId,
        transition: beat.transition || "none",
        speechMode: beat.speechMode || "bubble",
        showSpeakerName: Boolean(beat.showSpeakerName),
        bubbleTheme: beat.bubbleTheme || prev.bubbleTheme,
        locationCardStyle: beat.locationCardStyle || prev.locationCardStyle,
        fontStyle: beat.fontStyle || prev.fontStyle,
        textSize: beat.textSize || prev.textSize,
        textAnimation: beat.textAnimation || prev.textAnimation,
        typewriterSpeed: beat.typewriterSpeed || prev.typewriterSpeed,
        speakerName: beat.speakerName,
        speakerColor: beat.speakerColor,
        speakerTokenId: beat.speakerTokenId,
        caption: beat.caption,
        locationTitle: beat.locationTitle || "",
        locationSubtitle: beat.locationSubtitle || "",
        spotlightTokenId: beat.spotlightTokenId,
        spotlightDim: Boolean(beat.spotlightDim),
        filter: beat.filter,
        mistLayer: beat.mistLayer,
        mistIntensity: beat.mistIntensity ?? 0.65,
        particles: beat.particles,
        particleDensity: beat.particleDensity ?? 0.65,
        frameOverlay: beat.frameOverlay,
        tokenVisuals: nextTokenVisuals,
        virtualActors: beatVirtualList.map((va) => {
          const matchingCue = beat.tokenCues.find((c) => c.tokenId === va.id);
          return matchingCue
            ? { ...va, x: matchingCue.x, y: matchingCue.y, visible: matchingCue.visible }
            : { ...va };
        }),
      }),
      true,
      hasTransition
    );

    // Layered delayed full-screen impact
    const impactDelayMs = Math.round((beat.impactDelaySec || 0) * 1000);
    const hasImpact = Boolean(beat.impact && beat.impact !== "none");
    if (hasImpact) {
      const fireImpact = () => {
        setImpactEvent({ kind: beat.impact!, key: Date.now() });
        if (isLiveRef.current && impactDelayMs > 0) {
          sendSlideshowBroadcast(
            {
              type: "MAP_THEATER_IMPACT",
              impact: beat.impact,
              targetPlayerIds: targetsRef.current,
            },
            "REMOTE"
          ).catch(() => {});
        }
      };
      if (impactDelayMs <= 0) {
        fireImpact();
      } else {
        beatEffectTimersRef.current.push(setTimeout(fireImpact, impactDelayMs));
      }
    }

    if (isLiveRef.current) {
      sendSlideshowBroadcast(
        {
          type: "MAP_THEATER_BEAT_CUES",
          cues: liveCues,
          glides: glidesToRun,
          impact: impactDelayMs <= 0 ? beat.impact || "none" : "none",
          targetPlayerIds: targetsRef.current,
        },
        "REMOTE"
      ).catch(() => {});
    }

    // Resolve effective advance mode from per-beat override or script global default
    const effectiveAdvance: MapBeatAdvanceMode =
      beat.advanceMode ?? activeScript.defaultAdvanceMode ?? "manual";
    if (effectiveAdvance === "chain" && beatIdx < activeScript.beats.length - 1) {
      const maxEventMs = Math.max(
        camDurMs,
        maxGlideEndMs,
        beat.spellCues && beat.spellCues.length > 0 ? spellDelayMs + 700 : 0,
        hasImpact ? impactDelayMs + 450 : 0
      );
      const chainDelay = Math.max(450, maxEventMs + 180);
      chainTimerRef.current = setTimeout(() => {
        handlePlayBeat(beatIdx + 1);
      }, chainDelay);
    }
  };

  // Continuous playback honoring script-level default advance mode and per-beat exceptions
  useEffect(() => {
    if (!isAutoPlaying || !activeScript || activeScript.beats.length === 0) return;
    const curIdx = activeBeatIdx < 0 ? 0 : activeBeatIdx;
    if (activeBeatIdx < 0) {
      handlePlayBeat(0);
      return;
    }

    const curBeat = activeScript.beats[curIdx];
    if (!curBeat) return;
    const advMode: MapBeatAdvanceMode =
      curBeat.advanceMode ?? activeScript.defaultAdvanceMode ?? "manual";
    const durSec = curBeat.durationSec ?? activeScript.defaultDurationSec ?? 4;

    if (advMode === "chain") {
      if (curIdx >= activeScript.beats.length - 1) {
        autoPlayTimerRef.current = setTimeout(() => setIsAutoPlaying(false), 1200);
      }
      return;
    }

    if (advMode === "manual") {
      setIsAutoPlaying(false);
      showToast(`第 #${curIdx + 1} 拍為手動推進，按空白鍵繼續`);
      return;
    }

    if (curIdx >= activeScript.beats.length - 1) {
      const finishMs = Math.max(1500, durSec * 1000);
      autoPlayTimerRef.current = setTimeout(() => setIsAutoPlaying(false), finishMs);
      return () => {
        if (autoPlayTimerRef.current) clearTimeout(autoPlayTimerRef.current);
      };
    }

    const waitMs = Math.max(1500, durSec * 1000);
    autoPlayTimerRef.current = setTimeout(() => {
      handlePlayBeat(curIdx + 1);
    }, waitMs);

    return () => {
      if (autoPlayTimerRef.current) clearTimeout(autoPlayTimerRef.current);
    };
  }, [isAutoPlaying, activeBeatIdx, activeScript?.id]);

  const playBeatRef = useRef(handlePlayBeat);
  playBeatRef.current = handlePlayBeat;

  // Silent keyboard beat navigation in script mode + Escape to cancel free stage point picking
  useEffect(() => {
    if (role !== "GM") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && pickSpellPointMode) {
        e.preventDefault();
        setPickSpellPointMode(null);
        return;
      }
      if (studioMode !== "script" || !activeScript || activeScript.beats.length === 0) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        setIsAutoPlaying(false);
        playBeatRef.current(Math.min(activeScript.beats.length - 1, activeBeatIdx + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsAutoPlaying(false);
        playBeatRef.current(Math.max(0, activeBeatIdx - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [role, studioMode, activeScript, activeBeatIdx, pickSpellPointMode]);

  // Classify scene actors by character sheet category (GM-only inspector data)
  const actorTokens = useMemo(() => {
    if (role !== "GM") return [];
    return effectiveStageItems
      .filter((i) => i.layer === "CHARACTER" || i.layer === "MOUNT")
      .map((item) => ({
        item,
        group: classifyActorGroup(item),
      }));
  }, [role, effectiveStageItems]);

  const actorGroupCounts = useMemo(() => {
    const counts = { all: actorTokens.length, party: 0, enemy: 0, other: 0 };
    if (role !== "GM") return counts;
    for (const a of actorTokens) counts[a.group] += 1;
    return counts;
  }, [role, actorTokens]);

  const filteredActors = useMemo(() => {
    if (role !== "GM") return [];
    if (actorFilter === "all") return actorTokens;
    return actorTokens.filter((a) => a.group === actorFilter);
  }, [role, actorTokens, actorFilter]);

  const selectedToken = useMemo(
    () => (role !== "GM" || !selectedTokenId ? null : effectiveStageItems.find((i) => i.id === selectedTokenId) || null),
    [role, effectiveStageItems, selectedTokenId]
  );

  const selectedTokenDraft = selectedToken ? draftCues[selectedToken.id] : undefined;
  const selectedTokenVisual = selectedToken ? theaterState.tokenVisuals?.[selectedToken.id] : undefined;
  const selectedScaleMult = selectedTokenDraft?.scaleMult ?? selectedTokenVisual?.scaleMult ?? 1;
  const selectedRotOffset = selectedTokenDraft?.rotationOffset ?? selectedTokenVisual?.rotationOffset ?? 0;
  const selectedVisualEff: SlidePortraitEffect =
    selectedTokenDraft?.visualEffect ?? selectedTokenVisual?.visualEffect ?? "normal";
  const selectedMoveStyle: TokenMoveStyle = selectedTokenDraft?.moveStyle || "normal";
  const selectedPathCurve: TokenPathCurve = selectedTokenDraft?.pathCurve || "straight";
  const selectedMoveDelaySec: number = selectedTokenDraft?.delaySec ?? 0;

  const stagedGhostCount = useMemo(() => {
    if (role !== "GM") return 0;
    let count = 0;
    for (const cue of Object.values(draftCues)) {
      const item = effectiveStageItems.find((i) => i.id === cue.tokenId);
      if (!item) continue;
      const curPos = pendingPositions[item.id] || item.position;
      const fromX = typeof cue.fromX === "number" ? cue.fromX : curPos.x;
      const fromY = typeof cue.fromY === "number" ? cue.fromY : curPos.y;
      if (Math.hypot(cue.x - fromX, cue.y - fromY) > 10) count += 1;
    }
    return count;
  }, [role, draftCues, effectiveStageItems, pendingPositions]);

  const activeEffectTags = useMemo(() => {
    if (role !== "GM") return [];
    const tags: Array<{ key: string; label: string; color: string; onClear: () => void }> = [];
    if (theaterState.filter !== "none") {
      const f = QUICK_FILTERS.find((x) => x.id === theaterState.filter)?.label || theaterState.filter;
      tags.push({
        key: "filter",
        label: `濾鏡:${f}`,
        color: "#fbbf24",
        onClear: () => updateTheaterState((p) => ({ ...p, filter: "none" }), true),
      });
    }
    if (theaterState.mistLayer !== "none") {
      const m = QUICK_MIST.find((x) => x.id === theaterState.mistLayer)?.label || theaterState.mistLayer;
      tags.push({
        key: "mist",
        label: `光霧:${m}`,
        color: "#a78bfa",
        onClear: () => updateTheaterState((p) => ({ ...p, mistLayer: "none" }), true),
      });
    }
    if (theaterState.particles !== "none") {
      const pt = QUICK_PARTICLES.find((x) => x.id === theaterState.particles)?.label || theaterState.particles;
      tags.push({
        key: "particles",
        label: `粒子:${pt}`,
        color: "#c084fc",
        onClear: () => updateTheaterState((p) => ({ ...p, particles: "none" }), true),
      });
    }
    if (theaterState.frameOverlay !== "none") {
      const fr = QUICK_FRAMES.find((x) => x.id === theaterState.frameOverlay)?.label || theaterState.frameOverlay;
      tags.push({
        key: "frame",
        label: `框飾:${fr}`,
        color: "#34d399",
        onClear: () => updateTheaterState((p) => ({ ...p, frameOverlay: "none" }), true),
      });
    }
    if (theaterState.cameraDrift && theaterState.cameraDrift !== "none") {
      const dr = CAMERA_DRIFT_OPTIONS.find((x) => x.id === theaterState.cameraDrift)?.label || theaterState.cameraDrift;
      tags.push({
        key: "drift",
        label: `運鏡:${dr}`,
        color: "#38bdf8",
        onClear: () => updateTheaterState((p) => ({ ...p, cameraDrift: "none" }), true),
      });
    }
    if (theaterState.followTokenId) {
      const tok = effectiveStageItems.find((i) => i.id === theaterState.followTokenId);
      const name = tok ? (tok as any).text?.plainText || tok.name || "角色" : "角色";
      tags.push({
        key: "follow",
        label: `跟拍:${name}`,
        color: "#38bdf8",
        onClear: () => updateTheaterState((p) => ({ ...p, followTokenId: undefined }), true),
      });
    }
    if (theaterState.spotlightDim) {
      tags.push({
        key: "spot",
        label: "聚光壓暗",
        color: "#fbbf24",
        onClear: () => updateTheaterState((p) => ({ ...p, spotlightDim: false, spotlightTokenId: undefined }), true),
      });
    }
    return tags;
  }, [role, theaterState, effectiveStageItems, updateTheaterState]);

  const followSelectOptions = useMemo(() => {
    if (role !== "GM") return [];
    const base: Array<{ value: string; label: string; sub?: string }> = [
      { value: "", label: "不跟拍・自由定點取景" },
    ];
    for (const a of actorTokens) {
      const name = (a.item as any).text?.plainText || a.item.name || "角色";
      const grp = isVirtualActorId(a.item.id)
        ? "檔案庫"
        : a.group === "party"
        ? "玩家"
        : a.group === "enemy"
        ? "敵方"
        : "其他";
      base.push({ value: a.item.id, label: `跟拍：${name}`, sub: grp });
    }
    return base;
  }, [role, actorTokens]);

  const spellAnchorOptions = useMemo(() => {
    if (role !== "GM") return [];
    const selName = selectedToken ? (selectedToken as any).text?.plainText || selectedToken.name || "未命名" : "無";
    const prevTok = prevSelectedTokenId ? effectiveStageItems.find((i) => i.id === prevSelectedTokenId) : null;
    const prevName = prevTok ? (prevTok as any).text?.plainText || prevTok.name || "未命名" : "鏡頭中心";
    const list: Array<{ value: string; label: string; sub?: string }> = [
      { value: "__SELECTED__", label: `目前選中：${selName}` },
      { value: "__PREV__", label: `前次選中：${prevName}` },
      { value: "__CENTER__", label: "目前鏡頭正中央" },
    ];
    if (customSpellSourcePos) {
      list.push({
        value: "__CUSTOM_SRC__",
        label: `自選起點 (${customSpellSourcePos.x}, ${customSpellSourcePos.y})`,
        sub: "自由點",
      });
    }
    if (customSpellTargetPos) {
      list.push({
        value: "__CUSTOM_DST__",
        label: `自選目標 (${customSpellTargetPos.x}, ${customSpellTargetPos.y})`,
        sub: "自由點",
      });
    }
    for (const a of actorTokens) {
      const name = (a.item as any).text?.plainText || a.item.name || "角色";
      const grp = isVirtualActorId(a.item.id)
        ? "檔案庫"
        : a.group === "party"
        ? "玩家"
        : a.group === "enemy"
        ? "敵方"
        : "其他";
      list.push({ value: a.item.id, label: name, sub: grp });
    }
    return list;
  }, [
    role,
    actorTokens,
    selectedToken,
    prevSelectedTokenId,
    effectiveStageItems,
    customSpellSourcePos,
    customSpellTargetPos,
  ]);

  const scriptSelectOptions = useMemo(() => {
    if (role !== "GM") return [];
    return scripts.map((sc) => ({
      value: sc.id,
      label: `${sc.title}・${sc.beats.length} 拍`,
    }));
  }, [role, scripts]);

  // =========================================================================
  // PLAYER VIEW: FULL-SCREEN CINEMA BACKDROP WITH CENTERED ENLARGED 16:9 STAGE
  // =========================================================================
  if (role !== "GM") {
    return (
      <Box
        sx={{
          width: "100vw",
          height: "100vh",
          bgcolor: "#090b13",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            position: "relative",
            width: "min(95vw, calc(93vh * 16 / 9))",
            height: "min(93vh, calc(95vw * 9 / 16))",
            borderRadius: 2.5,
            overflow: "hidden",
            boxShadow: "0 24px 72px rgba(0,0,0,0.88)",
            border: "1px solid rgba(187,153,255,0.22)",
          }}
        >
          <MapCutsceneStage
            role="PLAYER"
            sceneItems={effectiveStageItems}
            sceneDpi={sceneDpi}
            theaterState={theaterState}
            cameraCommand={cameraCommand}
            cleanPreview={true}
            stagingMode={false}
            selectedTokenId={null}
            draftCues={{}}
            activeGlides={activeGlides}
            embersVisualItems={embersVisualItems}
            embersSpawns={embersSpawns}
            onEmbersSpawnComplete={handleEmbersSpawnComplete}
            pendingPositions={pendingPositions}
            remoteTokenTargetsRef={remoteTokenTargetsRef}
            tokenActions={tokenActions}
            tokenBubbles={tokenBubbles}
            tokenReveals={tokenReveals}
            impactEvent={impactEvent}
            transitionKey={transitionKey}
            resetPositionsKey={resetPositionsKey}
            inlinePrompt={null}
          />
        </Box>
      </Box>
    );
  }

  // =========================================================================
  // GM VIEW: DUAL-MODE DIRECTOR STUDIO
  // =========================================================================
  const bgShell = isDark ? "#222639" : "#f1f5f9";
  const bgPanel = isDark ? "#2d3143" : "#ffffff";
  const bgSubtle = isDark ? "rgba(0,0,0,0.24)" : "rgba(15,23,42,0.05)";
  const borderCol = isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.12)";
  const textMain = isDark ? "#f8fafc" : "#0f172a";
  const textMuted = isDark ? "rgba(255,255,255,0.6)" : "rgba(15,23,42,0.6)";

  const effectiveStagingMode = studioMode === "script" && stagingMode;
  const isStageMotionActive = isAutoPlaying || motionPreview || previewingMotion;
  const canPreviewBeat =
    stagedGhostCount > 0 ||
    (Boolean(theaterState.cameraDrift) && theaterState.cameraDrift !== "none") ||
    Boolean(theaterState.followTokenId) ||
    beatImpactDraft !== "none";

  const adaptiveInputStyle = {
    backgroundColor: isDark ? "rgba(0,0,0,0.3)" : "rgba(15,23,42,0.06)",
    border: `1px solid ${isDark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.18)"}`,
    color: textMain,
  };

  const renderDirectorDrawer = (
    key: DirectorDrawerKey,
    title: string,
    summary: string,
    accent: string,
    children: React.ReactNode
  ) => {
    const isOpen = openDrawer === key;
    return (
      <Box sx={{ borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${isOpen ? `${accent}66` : borderCol}`, overflow: "hidden" }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          onClick={() => {
            playClickSound();
            setOpenDrawer((prev) => (prev === key ? null : key));
          }}
          sx={{ px: 1.25, py: 0.72, cursor: "pointer", "&:hover": { bgcolor: "rgba(255,255,255,0.04)" } }}
        >
          <Stack direction="row" alignItems="center" spacing={0.7} sx={{ minWidth: 0 }}>
            <Box sx={{ width: 6.5, height: 6.5, borderRadius: "50%", bgcolor: accent, flexShrink: 0 }} />
            <Typography sx={{ fontSize: 11.5, fontWeight: 900 }} noWrap>
              {title}
            </Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ flexShrink: 0 }}>
            <Typography sx={{ fontSize: 10, fontWeight: "bold", color: accent }} noWrap>
              {summary}
            </Typography>
            {isOpen ? (
              <ExpandLessRoundedIcon sx={{ fontSize: 15, color: textMuted }} />
            ) : (
              <ExpandMoreRoundedIcon sx={{ fontSize: 15, color: textMuted }} />
            )}
          </Stack>
        </Stack>
        {isOpen && (
          <Box sx={{ px: 1.25, pb: 1.2, pt: 0.7, borderTop: `1px solid ${borderCol}` }}>
            {children}
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: bgShell,
        color: textMain,
        overflow: "hidden",
      }}
    >
      {toastMsg && (
        <Box sx={{ position: "fixed", top: 52, left: "50%", transform: "translateX(-50%)", zIndex: 140, px: 2.25, py: 0.6, borderRadius: 99, bgcolor: "#e2e8f0", color: "#0f172a", fontSize: 11.5, fontWeight: "bold", boxShadow: 6 }}>
          {toastMsg}
        </Box>
      )}

      {/* ZONE 1: TOP STUDIO BAR */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{
          height: 46,
          px: 1.5,
          bgcolor: bgPanel,
          borderBottom: `1px solid ${borderCol}`,
          flexShrink: 0,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={0.85} sx={{ flexShrink: 0 }}>
          <MapRoundedIcon sx={{ color: "#34d399", fontSize: 18 }} />
          <Typography sx={{ fontSize: 13, fontWeight: 900 }}>過場劇情</Typography>

          <Stack direction="row" spacing={0.3} sx={{ p: 0.3, borderRadius: 99, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
            <Button
              size="small"
              startIcon={<FlashOnRoundedIcon sx={{ fontSize: 13 }} />}
              onClick={() => {
                playClickSound();
                cancelBeatTimers();
                setIsAutoPlaying(false);
                setStudioMode("live");
                if (stateRef.current.virtualOnly) {
                  updateTheaterState((prev) => ({ ...prev, virtualOnly: false }), true);
                }
              }}
              sx={{
                minWidth: 0,
                px: 1.15,
                py: 0.2,
                borderRadius: 99,
                fontSize: 10.5,
                fontWeight: 900,
                bgcolor: studioMode === "live" ? "#34d399" : "transparent",
                color: studioMode === "live" ? "#0f172a" : textMuted,
              }}
            >
              即時演出
            </Button>
            <Button
              size="small"
              startIcon={<MovieCreationRoundedIcon sx={{ fontSize: 13 }} />}
              onClick={() => {
                playClickSound();
                setStudioMode("script");
              }}
              sx={{
                minWidth: 0,
                px: 1.15,
                py: 0.2,
                borderRadius: 99,
                fontSize: 10.5,
                fontWeight: 900,
                bgcolor: studioMode === "script" ? "#bb99ff" : "transparent",
                color: studioMode === "script" ? "#0f172a" : textMuted,
              }}
            >
              劇本編排
            </Button>
          </Stack>

          {isLiveBroadcasting && (
            <Chip size="small" label="鎖定廣播中" sx={{ height: 20, bgcolor: "#e11d48", color: "white", fontSize: 10, fontWeight: "bold" }} />
          )}
        </Stack>

        <Stack direction="row" alignItems="center" spacing={0.65} sx={{ flex: 1, minWidth: 0, px: 0.5 }}>
          {isLiveBroadcasting && (
            <>
              <Typography sx={{ fontSize: 10.5, fontWeight: "bold", color: textMuted, flexShrink: 0 }}>
                點名放行：
              </Typography>

              {/* Horizontally scrollable player chips with thin scrollbar */}
              <Box
                onWheel={(e) => {
                  if (e.deltaY !== 0) {
                    e.currentTarget.scrollLeft += e.deltaY;
                  }
                }}
                sx={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: 0.45,
                  overflowX: "auto",
                  overflowY: "hidden",
                  py: 0.4,
                  scrollbarWidth: "thin",
                  scrollbarColor: "rgba(187,153,255,0.55) rgba(255,255,255,0.06)",
                  "&::-webkit-scrollbar": { height: 5 },
                  "&::-webkit-scrollbar-track": {
                    bgcolor: isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.08)",
                    borderRadius: 99,
                  },
                  "&::-webkit-scrollbar-thumb": {
                    bgcolor: "rgba(187,153,255,0.48)",
                    borderRadius: 99,
                    "&:hover": { bgcolor: "#bb99ff" },
                  },
                }}
              >
                {partyPlayers.map((p) => {
                  const isTargeted = targetAll || selectedPlayerIds.includes(p.id);
                  if (!isTargeted) return null;
                  const isPaused = pausedPlayerIds.includes("ALL") || pausedPlayerIds.includes(p.id);
                  return (
                    <Chip
                      key={p.id}
                      size="small"
                      label={isPaused ? `${p.name}・暫離` : `${p.name}・觀影`}
                      onClick={() => handleTogglePausePlayer(p.id, p.name)}
                      sx={{
                        height: 22,
                        fontSize: 10,
                        fontWeight: "bold",
                        flexShrink: 0,
                        bgcolor: isPaused ? "rgba(251,191,36,0.28)" : "rgba(52,211,153,0.2)",
                        color: isPaused ? "#fbbf24" : "#34d399",
                        border: `1px solid ${isPaused ? "#fbbf24" : "rgba(52,211,153,0.45)"}`,
                      }}
                    />
                  );
                })}
              </Box>

              {partyPlayers.length > 0 && (
                <Button
                  size="small"
                  onClick={() => handleSetPauseAll(!pausedPlayerIds.includes("ALL"))}
                  sx={{
                    minWidth: 0,
                    px: 1.05,
                    py: 0.18,
                    borderRadius: 99,
                    fontSize: 10,
                    fontWeight: 900,
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                    bgcolor: pausedPlayerIds.length > 0 ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.08)",
                    color: pausedPlayerIds.length > 0 ? "#bb99ff" : textMuted,
                  }}
                >
                  {pausedPlayerIds.length > 0 ? "召回全員" : "全員暫離"}
                </Button>
              )}
            </>
          )}
        </Stack>

        <Stack direction="row" alignItems="center" spacing={0.55} sx={{ flexShrink: 0 }}>
          <FloatingHoverCard
            content={
              studioMode === "live"
                ? "即時演出操作：拖曳空地移動鏡頭・滾輪縮放・直拖棋子移動・雙擊棋子發頭頂對話・雙擊空地發旁白"
                : "劇本編排操作：拖曳棋子拉出本拍起終點路徑・編輯時預設靜止構圖以防滑鼠偏移・按空白鍵或方向鍵切換節拍"
            }
            cardWidth={240}
          >
            <IconButton size="small" sx={{ p: 0.45, bgcolor: bgSubtle, color: textMuted }}>
              <HelpOutlineRoundedIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </FloatingHoverCard>

          {isLiveBroadcasting ? (
            <>
              <FloatingHoverCard content="暫時收起導演台去擲骰或查看角色卡，玩家端廣播會持續維持" cardWidth={195}>
                <Button
                  size="small"
                  startIcon={<ExitToAppRoundedIcon sx={{ fontSize: 14 }} />}
                  onClick={handleTemporaryLeave}
                  sx={{
                    borderRadius: 99,
                    px: 1.4,
                    fontSize: 11,
                    fontWeight: 900,
                    whiteSpace: "nowrap",
                    bgcolor: "rgba(251,191,36,0.22)",
                    color: "#fbbf24",
                    border: "1px solid rgba(251,191,36,0.45)",
                    "&:hover": { bgcolor: "rgba(251,191,36,0.34)" },
                  }}
                >
                  暫離
                </Button>
              </FloatingHoverCard>
              <Button size="small" onClick={() => handleStopBroadcast(false)} sx={{ borderRadius: 99, px: 1.65, fontSize: 11, fontWeight: 900, whiteSpace: "nowrap", bgcolor: "#e11d48", color: "white", "&:hover": { bgcolor: "#be123c" } }}>
                結束廣播
              </Button>
            </>
          ) : (
            <Button size="small" startIcon={<CastConnectedRoundedIcon sx={{ fontSize: 15 }} />} onClick={handleStartBroadcast} sx={{ borderRadius: 99, px: 1.65, fontSize: 11, fontWeight: 900, whiteSpace: "nowrap", bgcolor: "#34d399", color: "#0f172a", "&:hover": { bgcolor: "#6ee7b7" } }}>
              開始廣播
            </Button>
          )}

          <IconButton
            size="small"
            onClick={() => {
              if (isLiveBroadcasting) handleStopBroadcast(true);
              else OBR.modal.close(MAP_THEATER_MODAL_ID).catch(() => {});
            }}
            sx={{ bgcolor: bgSubtle, color: textMain, "&:hover": { bgcolor: "#ef4444", color: "white" } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      {/* ZONE 2: MAIN MIDDLE SPLIT */}
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) 326px", overflow: "hidden" }}>
        {/* Center Matte Area holding strict 16:9 player-parity stage */}
        <Box
          sx={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            p: 1.1,
            gap: 0.65,
            bgcolor: "#0b0d17",
            overflow: "hidden",
          }}
        >
          {/* Top Utility Strip */}
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.6} sx={{ width: "100%", flexShrink: 0, px: 0.4 }}>
            <Stack direction="row" alignItems="center" spacing={0.45} sx={{ flex: 1, minWidth: 0, overflowX: "auto" }}>
              {studioMode === "script" && (
                <>
                  <Chip
                    size="small"
                    icon={<RouteRoundedIcon sx={{ fontSize: 13 }} />}
                    label="走位幻影"
                    onClick={() => { playClickSound(); setStagingMode(true); }}
                    sx={{ height: 23, fontSize: 10, fontWeight: 900, flexShrink: 0, bgcolor: stagingMode ? "#34d399" : "rgba(255,255,255,0.08)", color: stagingMode ? "#0f172a" : "rgba(255,255,255,0.72)" }}
                  />
                  <Chip
                    size="small"
                    icon={<PanToolRoundedIcon sx={{ fontSize: 13 }} />}
                    label="直拖本體"
                    onClick={() => { playClickSound(); setStagingMode(false); }}
                    sx={{ height: 23, fontSize: 10, fontWeight: 900, flexShrink: 0, bgcolor: !stagingMode ? "#bb99ff" : "rgba(255,255,255,0.08)", color: !stagingMode ? "#0f172a" : "rgba(255,255,255,0.72)" }}
                  />
                  {canPreviewBeat && (
                    <Button
                      size="small"
                      startIcon={<PlayArrowRoundedIcon sx={{ fontSize: 13 }} />}
                      onClick={handlePreviewStagedPaths}
                      sx={{ borderRadius: 99, px: 1.15, py: 0.12, fontSize: 10, fontWeight: 900, flexShrink: 0, bgcolor: "rgba(56,189,248,0.22)", color: "#7dd3fc" }}
                    >
                      {stagedGhostCount > 0 ? `預演本拍 ${stagedGhostCount}` : "預演動態"}
                    </Button>
                  )}
                  {stagedGhostCount > 0 && (
                    <Button
                      size="small"
                      onClick={handleClearGhostsAndReset}
                      sx={{ borderRadius: 99, px: 1, py: 0.12, fontSize: 10, fontWeight: "bold", flexShrink: 0, color: "#fda4af", bgcolor: "rgba(244,63,94,0.14)" }}
                    >
                      清空並歸位
                    </Button>
                  )}
                </>
              )}

              {pickSpellPointMode && (
                <Chip
                  size="small"
                  label={
                    pickSpellPointMode === "source"
                      ? "點擊舞台指定施法起點（ESC 取消）"
                      : "點擊舞台指定施法目標（ESC 取消）"
                  }
                  onDelete={() => {
                    playClickSound();
                    setPickSpellPointMode(null);
                  }}
                  sx={{
                    height: 23,
                    fontSize: 10,
                    fontWeight: 900,
                    flexShrink: 0,
                    bgcolor: pickSpellPointMode === "source" ? "rgba(56,189,248,0.24)" : "rgba(251,113,133,0.24)",
                    color: pickSpellPointMode === "source" ? "#7dd3fc" : "#fda4af",
                    border: `1px solid ${pickSpellPointMode === "source" ? "#38bdf8" : "#fb7185"}`,
                    "& .MuiChip-deleteIcon": { fontSize: 13, color: "inherit" },
                  }}
                />
              )}

              {activeEffectTags.map((tag) => (
                <Chip
                  key={tag.key}
                  size="small"
                  label={tag.label}
                  onDelete={() => {
                    playClickSound();
                    tag.onClear();
                  }}
                  sx={{
                    height: 21,
                    fontSize: 9.5,
                    fontWeight: "bold",
                    flexShrink: 0,
                    bgcolor: `${tag.color}20`,
                    color: tag.color,
                    border: `1px solid ${tag.color}50`,
                    "& .MuiChip-deleteIcon": { fontSize: 12, color: `${tag.color}cc` },
                  }}
                />
              ))}
            </Stack>

            <Stack direction="row" alignItems="center" spacing={0.35} sx={{ flexShrink: 0 }}>
              <FloatingHoverCard
                content={
                  motionPreview
                    ? "目前開啟持續運鏡與跟拍預覽；手動拖曳地圖將自動解除跟拍"
                    : "目前為靜止構圖編輯模式，確保滑鼠拖曳零偏移；玩家端廣播不受影響，點擊可即時檢視運鏡動態"
                }
                cardWidth={210}
              >
                <Chip
                  size="small"
                  icon={motionPreview ? <VideocamRoundedIcon sx={{ fontSize: 13 }} /> : <VideocamOffRoundedIcon sx={{ fontSize: 13 }} />}
                  label={motionPreview ? "動態預覽" : "靜止構圖"}
                  onClick={() => {
                    playClickSound();
                    setMotionPreview((p) => !p);
                  }}
                  sx={{
                    height: 23,
                    fontSize: 10,
                    fontWeight: "bold",
                    bgcolor: motionPreview ? "#38bdf8" : "rgba(255,255,255,0.08)",
                    color: motionPreview ? "#0f172a" : "rgba(255,255,255,0.78)",
                  }}
                />
              </FloatingHoverCard>

              <FloatingHoverCard content="將目前場上全部棋子位置釘選為新的開演前基準" cardWidth={185}>
                <IconButton
                  size="small"
                  onClick={handleCaptureInitialSnapshot}
                  sx={{ p: 0.35, bgcolor: "rgba(255,255,255,0.08)", color: "#fcd34d" }}
                >
                  <PushPinRoundedIcon sx={{ fontSize: 14 }} />
                </IconButton>
              </FloatingHoverCard>

              {hasInitialSnapshot && (
                <FloatingHoverCard content="將所有棋子一鍵還原至開演前基準站位與顯隱" cardWidth={185}>
                  <Chip
                    size="small"
                    icon={<RestoreRoundedIcon sx={{ fontSize: 13 }} />}
                    label="還原站位"
                    onClick={handleRestoreInitialPositions}
                    sx={{ height: 23, fontSize: 10, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.16)", color: "#fcd34d", border: "1px solid rgba(251,191,36,0.38)" }}
                  />
                </FloatingHoverCard>
              )}

              <FloatingHoverCard content={cleanPreview ? "目前為純淨玩家視角，點擊顯示輔助線與隱藏棋子" : "點擊切換為純淨玩家成品視角"} cardWidth={185}>
                <Chip
                  size="small"
                  icon={cleanPreview ? <VisibilityRoundedIcon sx={{ fontSize: 13 }} /> : <VisibilityOffRoundedIcon sx={{ fontSize: 13 }} />}
                  label={cleanPreview ? "純淨" : "輔助"}
                  onClick={() => { playClickSound(); setCleanPreview((p) => !p); }}
                  sx={{ height: 23, fontSize: 10, fontWeight: "bold", bgcolor: cleanPreview ? "#fbbf24" : "rgba(255,255,255,0.08)", color: cleanPreview ? "#0f172a" : "rgba(255,255,255,0.78)" }}
                />
              </FloatingHoverCard>
              <IconButton size="small" onClick={() => handleZoomButton(0.84)} sx={{ p: 0.35, bgcolor: "rgba(255,255,255,0.08)", color: "white" }}>
                <ZoomInRoundedIcon sx={{ fontSize: 15 }} />
              </IconButton>
              <IconButton size="small" onClick={() => handleZoomButton(1.18)} sx={{ p: 0.35, bgcolor: "rgba(255,255,255,0.08)", color: "white" }}>
                <ZoomOutRoundedIcon sx={{ fontSize: 15 }} />
              </IconButton>
              <FloatingHoverCard content="重置聚焦至整張地圖" cardWidth={125}>
                <IconButton size="small" onClick={handleResetFocus} sx={{ p: 0.35, bgcolor: "rgba(255,255,255,0.08)", color: "#7dd3fc" }}>
                  <CenterFocusStrongRoundedIcon sx={{ fontSize: 15 }} />
                </IconButton>
              </FloatingHoverCard>
            </Stack>
          </Stack>

          {/* Strict 16:9 Stage Box */}
          <Box sx={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            <Box
              sx={{
                height: "100%",
                maxWidth: "100%",
                aspectRatio: "16 / 9",
                borderRadius: 2,
                overflow: "hidden",
                border: "1px solid rgba(255,255,255,0.16)",
                boxShadow: "0 16px 46px rgba(0,0,0,0.85)",
              }}
            >
              <MapCutsceneStage
                role="GM"
                sceneItems={effectiveStageItems}
                sceneDpi={sceneDpi}
                theaterState={theaterState}
                cameraCommand={cameraCommand}
                cleanPreview={cleanPreview}
                stagingMode={effectiveStagingMode}
                motionActive={isStageMotionActive}
                selectedTokenId={selectedTokenId}
                draftCues={draftCues}
                activeGlides={activeGlides}
                embersVisualItems={embersVisualItems}
                embersSpawns={embersSpawns}
                onEmbersSpawnComplete={handleEmbersSpawnComplete}
                pendingPositions={pendingPositions}
                remoteTokenTargetsRef={remoteTokenTargetsRef}
                tokenActions={tokenActions}
                tokenBubbles={tokenBubbles}
                tokenReveals={tokenReveals}
                impactEvent={impactEvent}
                transitionKey={transitionKey}
                resetPositionsKey={resetPositionsKey}
                inlinePrompt={inlinePrompt}
                onSelectToken={selectToken}
                onStageDoubleClick={handleStageDoubleClick}
                onTokenDoubleClick={handleTokenDoubleClick}
                onCameraCommit={handleCameraCommit}
                onCameraStream={handleCameraStream}
                onPanCancelFollow={handlePanCancelFollow}
                onDraftGhostMove={handleDraftGhostMove}
                onDirectTokenDrag={handleDirectTokenDrag}
                onInlinePromptChange={setInlinePrompt}
                onInlinePromptSubmit={handleInlinePromptSubmit}
                pickPointMode={pickSpellPointMode}
                spellPointMarkers={memoSpellPointMarkers}
                onPickStagePoint={handlePickSpellStagePoint}
              />
            </Box>
          </Box>
        </Box>

        {/* Right External Director Inspector */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            bgcolor: bgPanel,
            borderLeft: `1px solid ${borderCol}`,
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          <Box sx={{ p: 0.85, borderBottom: `1px solid ${borderCol}`, flexShrink: 0 }}>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 0.3, p: 0.3, borderRadius: 99, bgcolor: bgSubtle }}>
              <Button
                size="small"
                startIcon={<PersonRoundedIcon sx={{ fontSize: 13 }} />}
                onClick={() => { playClickSound(); setInspectorTab("actor"); }}
                sx={{ minWidth: 0, borderRadius: 99, py: 0.36, px: 0.3, fontSize: 10.5, fontWeight: 900, whiteSpace: "nowrap", bgcolor: inspectorTab === "actor" ? "#bb99ff" : "transparent", color: inspectorTab === "actor" ? "#0f172a" : textMuted }}
              >
                角色
              </Button>
              <Button
                size="small"
                startIcon={<AutoFixHighRoundedIcon sx={{ fontSize: 13 }} />}
                onClick={() => { playClickSound(); setInspectorTab("spell"); }}
                sx={{ minWidth: 0, borderRadius: 99, py: 0.36, px: 0.3, fontSize: 10.5, fontWeight: 900, whiteSpace: "nowrap", bgcolor: inspectorTab === "spell" ? "#bb99ff" : "transparent", color: inspectorTab === "spell" ? "#0f172a" : textMuted }}
              >
                法術
              </Button>
              <Button
                size="small"
                startIcon={<BoltRoundedIcon sx={{ fontSize: 13 }} />}
                onClick={() => { playClickSound(); setInspectorTab("instant"); }}
                sx={{ minWidth: 0, borderRadius: 99, py: 0.36, px: 0.3, fontSize: 10.5, fontWeight: 900, whiteSpace: "nowrap", bgcolor: inspectorTab === "instant" ? "#bb99ff" : "transparent", color: inspectorTab === "instant" ? "#0f172a" : textMuted }}
              >
                衝擊
              </Button>
              <Button
                size="small"
                startIcon={<TuneRoundedIcon sx={{ fontSize: 13 }} />}
                onClick={() => { playClickSound(); setInspectorTab("director"); }}
                sx={{ minWidth: 0, borderRadius: 99, py: 0.36, px: 0.3, fontSize: 10.5, fontWeight: 900, whiteSpace: "nowrap", bgcolor: inspectorTab === "director" ? "#bb99ff" : "transparent", color: inspectorTab === "director" ? "#0f172a" : textMuted }}
              >
                場景
              </Button>
            </Box>
          </Box>

          <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", p: 1.2 }}>
            {/* TAB 1: ACTOR ROSTER, DIALOGUE & TOKEN ACTIONS */}
            {inspectorTab === "actor" && (
              <Stack spacing={1.1}>
                {studioMode === "script" && (
                  <Box sx={{ p: 0.95, borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${theaterState.virtualOnly ? "rgba(187,153,255,0.5)" : borderCol}` }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.5} mb={0.6}>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#bb99ff" }}>
                        角色檔案庫（不改動實際棋子）
                      </Typography>
                      <Chip
                        size="small"
                        label={theaterState.virtualOnly ? "純檔案庫:開" : "純檔案庫:關"}
                        onClick={() => {
                          playClickSound();
                          updateTheaterState((p) => ({ ...p, virtualOnly: !p.virtualOnly }), true);
                        }}
                        sx={{
                          height: 20,
                          fontSize: 9.5,
                          fontWeight: 900,
                          bgcolor: theaterState.virtualOnly ? "#bb99ff" : "rgba(255,255,255,0.08)",
                          color: theaterState.virtualOnly ? "#0f172a" : textMuted,
                        }}
                      />
                    </Stack>

                    <Stack direction="row" spacing={0.5} mb={actorLibrary.length > 0 ? 0.65 : 0}>
                      <Button
                        fullWidth
                        size="small"
                        startIcon={<AddRoundedIcon sx={{ fontSize: 13 }} />}
                        onClick={handlePickAssetsForLibrary}
                        sx={{
                          minWidth: 0,
                          py: 0.3,
                          borderRadius: 99,
                          fontSize: 10,
                          fontWeight: 900,
                          bgcolor: "rgba(187,153,255,0.22)",
                          color: "#e9d5ff",
                        }}
                      >
                        OBR 圖庫選取
                      </Button>
                      <Button
                        fullWidth
                        size="small"
                        onClick={handleImportSceneActorsToLibrary}
                        sx={{
                          minWidth: 0,
                          py: 0.3,
                          borderRadius: 99,
                          fontSize: 10,
                          fontWeight: 900,
                          bgcolor: "rgba(255,255,255,0.08)",
                          color: textMain,
                        }}
                      >
                        匯入場景角色
                      </Button>
                    </Stack>

                    {actorLibrary.length > 0 && (
                      <Stack direction="row" spacing={0.45} sx={{ overflowX: "auto", pb: 0.2 }}>
                        {actorLibrary.map((entry) => (
                          <Chip
                            key={entry.id}
                            size="small"
                            avatar={<img src={entry.imageUrl} alt="" style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }} />}
                            label={entry.name}
                            onClick={() => handleSpawnVirtualActor(entry)}
                            onDelete={() => handleDeleteLibraryActor(entry.id)}
                            sx={{
                              height: 24,
                              fontSize: 10,
                              fontWeight: "bold",
                              flexShrink: 0,
                              bgcolor: "rgba(187,153,255,0.14)",
                              color: textMain,
                              border: "1px solid rgba(187,153,255,0.3)",
                              "& .MuiChip-deleteIcon": { fontSize: 13, color: "rgba(255,255,255,0.5)" },
                            }}
                          />
                        ))}
                      </Stack>
                    )}
                  </Box>
                )}

                <Box>
                  <Stack direction="row" spacing={0.35} mb={0.55}>
                    {(
                      [
                        { id: "all", label: `全部 ${actorGroupCounts.all}`, col: "#bb99ff" },
                        { id: "party", label: `玩家 ${actorGroupCounts.party}`, col: "#34d399" },
                        { id: "enemy", label: `敵方 ${actorGroupCounts.enemy}`, col: "#fb7185" },
                        { id: "other", label: `其他 ${actorGroupCounts.other}`, col: "#94a3b8" },
                      ] as const
                    ).map((grp) => (
                      <Chip
                        key={grp.id}
                        size="small"
                        label={grp.label}
                        onClick={() => { playClickSound(); setActorFilter(grp.id); }}
                        sx={{
                          height: 20,
                          fontSize: 9.5,
                          fontWeight: 900,
                          bgcolor: actorFilter === grp.id ? grp.col : bgSubtle,
                          color: actorFilter === grp.id ? "#0f172a" : textMuted,
                        }}
                      />
                    ))}
                  </Stack>

                  <Stack direction="row" spacing={0.45} sx={{ overflowX: "auto", pb: 0.3 }}>
                    {filteredActors.length === 0 ? (
                      <Typography sx={{ fontSize: 10.5, color: textMuted, py: 0.4 }}>
                        此分類目前沒有場上角色
                      </Typography>
                    ) : (
                      filteredActors.map(({ item: tok, group }) => {
                        const picked = selectedTokenId === tok.id;
                        const name = (tok as any).text?.plainText || tok.name || "角色";
                        const ringCol =
                          group === "party" ? "#34d399" : group === "enemy" ? "#fb7185" : "#bb99ff";
                        return (
                          <Chip
                            key={tok.id}
                            size="small"
                            avatar={<img src={tok.image.url} alt="" style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover", opacity: tok.visible ? 1 : 0.45 }} />}
                            label={tok.visible ? name : `${name}・隱`}
                            onClick={() => { playClickSound(); selectToken(tok.id); }}
                            sx={{
                              height: 26,
                              fontSize: 10.5,
                              fontWeight: "bold",
                              flexShrink: 0,
                              bgcolor: picked ? `${ringCol}28` : bgSubtle,
                              color: picked ? ringCol : textMain,
                              border: picked ? `1px solid ${ringCol}` : tok.visible ? "1px solid transparent" : "1px dashed #fbbf24",
                            }}
                          />
                        );
                      })
                    )}
                  </Stack>
                </Box>

                {/* Dialogue Box */}
                <Box sx={{ p: 1.05, borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.65} spacing={0.4}>
                    <Stack direction="row" spacing={0.3}>
                      <Chip
                        size="small"
                        icon={<ChatBubbleOutlineRoundedIcon sx={{ fontSize: 11 }} />}
                        label="氣泡"
                        onClick={() => { playClickSound(); setSpeechModeDraft("bubble"); }}
                        sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: speechModeDraft === "bubble" ? "#bb99ff" : "transparent", color: speechModeDraft === "bubble" ? "#0f172a" : textMuted }}
                      />
                      <Chip
                        size="small"
                        icon={<SubtitlesRoundedIcon sx={{ fontSize: 11 }} />}
                        label="旁白"
                        onClick={() => { playClickSound(); setSpeechModeDraft("narration"); }}
                        sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: speechModeDraft === "narration" ? "#38bdf8" : "transparent", color: speechModeDraft === "narration" ? "#0f172a" : textMuted }}
                      />
                      <Chip
                        size="small"
                        label={theaterState.showSpeakerName ? "顯名:開" : "顯名:關"}
                        onClick={() => {
                          playClickSound();
                          updateTheaterState((p) => ({ ...p, showSpeakerName: !p.showSpeakerName }), true);
                        }}
                        sx={{ height: 21, fontSize: 9.5, fontWeight: "bold", bgcolor: theaterState.showSpeakerName ? "rgba(251,191,36,0.28)" : "rgba(255,255,255,0.06)", color: theaterState.showSpeakerName ? "#fbbf24" : textMuted }}
                      />
                    </Stack>

                    <Stack direction="row" spacing={0.25}>
                      {SPEAKER_COLORS.map((hex) => (
                        <Box
                          key={hex}
                          onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, speakerColor: hex }), true); }}
                          sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: hex, cursor: "pointer", border: theaterState.speakerColor === hex ? "2px solid white" : "1px solid rgba(0,0,0,0.4)" }}
                        />
                      ))}
                    </Stack>
                  </Stack>

                  <Stack spacing={0.55}>
                    {theaterState.showSpeakerName && (
                      <input
                        type="text"
                        value={speakerDraft}
                        onChange={(e) => setSpeakerDraft(e.target.value)}
                        placeholder={speechModeDraft === "bubble" ? "顯示名稱" : "旁白標題"}
                        style={adaptiveInputStyle}
                        className="w-full rounded-full px-3 py-1 text-xs font-bold outline-none focus:border-[#bb99ff]"
                      />
                    )}
                    <textarea
                      value={captionDraft}
                      onChange={(e) => setCaptionDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          publishTokenSpeech(
                            speechModeDraft === "bubble" ? selectedTokenId || undefined : undefined,
                            speakerDraft,
                            captionDraft,
                            speechModeDraft
                          );
                        }
                      }}
                      rows={2}
                      placeholder="輸入台詞按 Enter 立即演出，支援 **重點**"
                      style={adaptiveInputStyle}
                      className="w-full rounded-xl p-2 text-xs outline-none resize-none focus:border-[#bb99ff]"
                    />
                    <Stack direction="row" spacing={0.5}>
                      <Button
                        fullWidth
                        size="small"
                        startIcon={<SendRoundedIcon sx={{ fontSize: 13 }} />}
                        onClick={() =>
                          publishTokenSpeech(
                            speechModeDraft === "bubble" ? selectedTokenId || undefined : undefined,
                            speakerDraft,
                            captionDraft,
                            speechModeDraft
                          )
                        }
                        sx={{ borderRadius: 99, fontSize: 11, fontWeight: 900, bgcolor: "#bb99ff", color: "#0f172a" }}
                      >
                        發送演出
                      </Button>
                      {(theaterState.caption || theaterState.speakerName) && (
                        <Button size="small" onClick={handleClearDialogue} sx={{ borderRadius: 99, minWidth: 50, fontSize: 11, color: "#fb7185", bgcolor: "rgba(244,63,94,0.14)" }}>
                          清除
                        </Button>
                      )}
                    </Stack>
                  </Stack>
                </Box>

                {selectedToken ? (
                  <>
                    <Box sx={{ p: 1.05, borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.65} spacing={0.5}>
                        <Typography sx={{ fontSize: 11.5, fontWeight: 900 }} noWrap>
                          {(selectedToken as any).text?.plainText || selectedToken.name || "已選棋子"}
                        </Typography>
                        <Stack direction="row" spacing={0.4} alignItems="center">
                          {isVirtualActorId(selectedToken.id) && (
                            <Button
                              size="small"
                              onClick={() => handleRemoveVirtualActor(selectedToken.id)}
                              sx={{ minWidth: 0, px: 0.85, py: 0.18, borderRadius: 99, fontSize: 10, fontWeight: 900, bgcolor: "rgba(244,63,94,0.18)", color: "#fda4af" }}
                            >
                              下場
                            </Button>
                          )}
                          <Button
                            size="small"
                            startIcon={selectedToken.visible ? <VisibilityRoundedIcon sx={{ fontSize: 13 }} /> : <VisibilityOffRoundedIcon sx={{ fontSize: 13 }} />}
                            onClick={() => handleToggleTokenVisibility(selectedToken)}
                            sx={{ minWidth: 0, px: 1.05, py: 0.18, borderRadius: 99, fontSize: 10.5, fontWeight: 900, bgcolor: selectedToken.visible ? "rgba(52,211,153,0.2)" : "rgba(251,191,36,0.3)", color: selectedToken.visible ? "#34d399" : "#fbbf24" }}
                          >
                            {selectedToken.visible ? "顯示中" : "隱藏中"}
                          </Button>
                        </Stack>
                      </Stack>

                      <Typography sx={{ fontSize: 10, color: textMuted, mb: 0.4 }}>現身效果</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap mb={0.7}>
                        {REVEAL_STYLES.map((rv) => (
                          <Chip
                            key={rv.id}
                            size="small"
                            label={rv.label}
                            onClick={() => {
                              playClickSound();
                              setRevealStyleDraft(rv.id);
                              updateDraftCue(selectedToken.id, { revealStyle: rv.id });
                              if (rv.id !== "none") {
                                triggerLocalRevealRing(selectedToken.id, rv.id);
                                if (isLiveRef.current) {
                                  sendSlideshowBroadcast(
                                    {
                                      type: "MAP_THEATER_TOKEN_REVEAL",
                                      tokenId: selectedToken.id,
                                      style: rv.id,
                                      targetPlayerIds: targetsRef.current,
                                    },
                                    "REMOTE"
                                  ).catch(() => {});
                                }
                              }
                            }}
                            sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: revealStyleDraft === rv.id ? rv.color : "rgba(255,255,255,0.07)", color: revealStyleDraft === rv.id ? "#0f172a" : textMuted }}
                          />
                        ))}
                      </Stack>

                      <Stack direction="row" spacing={0.45}>
                        <Button fullWidth size="small" startIcon={<CenterFocusStrongRoundedIcon sx={{ fontSize: 13 }} />} onClick={() => applyCameraModePreset("closeup", selectedToken)} sx={{ borderRadius: 99, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(56,189,248,0.18)", color: "#38bdf8" }}>
                          特寫
                        </Button>
                        <Button fullWidth size="small" onClick={() => applyCameraModePreset("versus", selectedToken)} sx={{ borderRadius: 99, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(192,132,252,0.18)", color: "#c084fc" }}>
                          對峙
                        </Button>
                        <Button
                          fullWidth
                          size="small"
                          startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 13 }} />}
                          onClick={() => {
                            playClickSound();
                            const same = theaterState.spotlightDim && theaterState.spotlightTokenId === selectedToken.id;
                            updateTheaterState((p) => ({ ...p, spotlightDim: !same, spotlightTokenId: !same ? selectedToken.id : undefined }), true);
                          }}
                          sx={{ borderRadius: 99, fontSize: 10.5, fontWeight: "bold", bgcolor: theaterState.spotlightDim && theaterState.spotlightTokenId === selectedToken.id ? "#fbbf24" : "rgba(255,255,255,0.08)", color: theaterState.spotlightDim && theaterState.spotlightTokenId === selectedToken.id ? "#0f172a" : textMain }}
                        >
                          聚光
                        </Button>
                      </Stack>
                    </Box>

                    {studioMode === "script" && (
                      <Box sx={{ p: 1.05, borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.45 }}>走位節奏・弧度與延遲</Typography>
                        <Stack direction="row" spacing={0.35} flexWrap="wrap" useFlexGap mb={0.5}>
                          {MOVE_STYLE_OPTIONS.map((ms) => (
                            <Chip key={ms.id} size="small" label={ms.label} onClick={() => { playClickSound(); updateDraftCue(selectedToken.id, { moveStyle: ms.id }); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: selectedMoveStyle === ms.id ? "#34d399" : "rgba(255,255,255,0.07)", color: selectedMoveStyle === ms.id ? "#0f172a" : textMain }} />
                          ))}
                        </Stack>
                        <Stack direction="row" spacing={0.35} flexWrap="wrap" useFlexGap mb={0.4}>
                          {PATH_CURVE_OPTIONS.map((pc) => (
                            <Chip key={pc.id} size="small" label={pc.label} onClick={() => { playClickSound(); updateDraftCue(selectedToken.id, { pathCurve: pc.id }); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: selectedPathCurve === pc.id ? "#38bdf8" : "rgba(255,255,255,0.07)", color: selectedPathCurve === pc.id ? "#0f172a" : textMain }} />
                          ))}
                        </Stack>
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Typography sx={{ fontSize: 10, color: textMuted, width: 64, flexShrink: 0 }}>
                            走位延遲 {selectedMoveDelaySec.toFixed(1)}秒
                          </Typography>
                          <Slider
                            size="small"
                            min={0}
                            max={3}
                            step={0.1}
                            value={selectedMoveDelaySec}
                            onChange={(_, v) => updateDraftCue(selectedToken.id, { delaySec: Number(v) })}
                            sx={{ color: "#34d399", py: 0.4 }}
                          />
                        </Stack>
                      </Box>
                    )}

                    <Box sx={{ p: 1.05, borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                      <Stack direction="row" alignItems="center" justifyContent="space-between">
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted }}>體型與外觀</Typography>
                        {(selectedScaleMult !== 1 || selectedRotOffset !== 0 || selectedVisualEff !== "normal") && (
                          <Button size="small" onClick={() => handleUpdateTokenVisual(selectedToken.id, { scaleMult: 1, rotationOffset: 0, visualEffect: "normal" })} sx={{ minWidth: 0, p: 0, fontSize: 10, color: "#fb7185" }}>
                            重置
                          </Button>
                        )}
                      </Stack>
                      <Stack direction="row" alignItems="center" spacing={1} mt={0.25}>
                        <Typography sx={{ fontSize: 10, color: textMuted, width: 46, flexShrink: 0 }}>縮放 {selectedScaleMult.toFixed(1)}x</Typography>
                        <Slider size="small" min={0.5} max={2.2} step={0.1} value={selectedScaleMult} onChange={(_, v) => handleUpdateTokenVisual(selectedToken.id, { scaleMult: Number(v) })} sx={{ color: "#bb99ff", py: 0.45 }} />
                      </Stack>
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <Typography sx={{ fontSize: 10, color: textMuted, width: 46, flexShrink: 0 }}>旋轉 {selectedRotOffset}°</Typography>
                        <Slider size="small" min={-180} max={180} step={5} value={selectedRotOffset} onChange={(_, v) => handleUpdateTokenVisual(selectedToken.id, { rotationOffset: Number(v) })} sx={{ color: "#38bdf8", py: 0.45 }} />
                      </Stack>
                      <Stack direction="row" spacing={0.35} flexWrap="wrap" useFlexGap mt={0.45}>
                        {TOKEN_VISUAL_EFFECTS.map((ve) => (
                          <Chip key={ve.id} size="small" label={ve.label} onClick={() => { playClickSound(); handleUpdateTokenVisual(selectedToken.id, { visualEffect: ve.id }); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: selectedVisualEff === ve.id ? "#fbbf24" : "rgba(255,255,255,0.07)", color: selectedVisualEff === ve.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.45 }}>演出動作</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {TOKEN_ACTIONS.map((ac) => (
                          <Chip key={ac.id} size="small" label={ac.label} onClick={() => handleTriggerTokenAction(selectedToken.id, ac.id)} sx={{ height: 22, fontSize: 10, fontWeight: "bold", bgcolor: tokenActions[selectedToken.id]?.action === ac.id ? "#bb99ff" : bgSubtle, color: tokenActions[selectedToken.id]?.action === ac.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.45 }}>情緒氣泡</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {TOKEN_BUBBLES.map((bb) => (
                          <Chip key={bb.id} size="small" label={bb.label} onClick={() => handleTriggerTokenBubble(selectedToken.id, bb.id)} sx={{ height: 22, fontSize: 10, fontWeight: "bold", bgcolor: `${bb.color}22`, color: bb.color, border: `1px solid ${bb.color}44` }} />
                        ))}
                      </Stack>
                    </Box>
                  </>
                ) : (
                  <Box sx={{ p: 2, borderRadius: 2.5, border: `1px dashed ${borderCol}`, textAlign: "center" }}>
                    <Typography sx={{ fontSize: 11.5, color: textMuted }}>
                      點選畫布或上方名單中的角色，即可操作現身光環、動作、體型與氣泡
                    </Typography>
                  </Box>
                )}
              </Stack>
            )}

            {/* TAB 2: PURE EMBERS SPELLBOOK CONNECTOR */}
            {inspectorTab === "spell" && (
              <Stack spacing={1.05}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.5}>
                  <Chip
                    size="small"
                    label={
                      embersLoading
                        ? "連線 Embers 中..."
                        : embersCatalog
                        ? "Embers 已連線"
                        : "未偵測到 Embers"
                    }
                    sx={{
                      height: 22,
                      fontSize: 10,
                      fontWeight: 900,
                      bgcolor: embersCatalog ? "rgba(52,211,153,0.2)" : "rgba(251,191,36,0.2)",
                      color: embersCatalog ? "#34d399" : "#fbbf24",
                      border: `1px solid ${embersCatalog ? "rgba(52,211,153,0.45)" : "rgba(251,191,36,0.45)"}`,
                    }}
                  />

                  <Stack direction="row" spacing={0.45}>
                    <FloatingHoverCard content="重新向 Embers 同步最新法術書與自訂法術" cardWidth={185}>
                      <IconButton
                        size="small"
                        onClick={() => refreshEmbersCatalog(true)}
                        sx={{ p: 0.45, bgcolor: bgSubtle, color: "#7dd3fc" }}
                      >
                        <RefreshRoundedIcon sx={{ fontSize: 15 }} />
                      </IconButton>
                    </FloatingHoverCard>

                    <FloatingHoverCard content="清除場上所有 Embers 持續運作中的法術" cardWidth={175}>
                      <Button
                        size="small"
                        startIcon={<CleaningServicesRoundedIcon sx={{ fontSize: 12 }} />}
                        onClick={() => {
                          playClickSound();
                          clearEmbersRunningSpells().then(() => showToast("已清除場上運行中法術"));
                        }}
                        sx={{
                          minWidth: 0,
                          px: 1,
                          py: 0.2,
                          borderRadius: 99,
                          fontSize: 10,
                          fontWeight: "bold",
                          bgcolor: "rgba(244,63,94,0.16)",
                          color: "#fda4af",
                        }}
                      >
                        清場
                      </Button>
                    </FloatingHoverCard>
                  </Stack>
                </Stack>

                <Box sx={{ p: 0.95, borderRadius: 2.5, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                  <Stack spacing={0.6}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                      <Typography sx={{ fontSize: 10, fontWeight: 900, color: textMuted }}>
                        施法起點與指向目標
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={() => {
                          playClickSound();
                          const prevSrc = spellSourceChoice;
                          setSpellSourceChoice(spellTargetChoice);
                          setSpellTargetChoice(prevSrc);
                        }}
                        sx={{ p: 0.2, color: "#7dd3fc" }}
                      >
                        <SwapHorizRoundedIcon sx={{ fontSize: 15 }} />
                      </IconButton>
                    </Stack>

                    <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.55 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 9.5, color: textMuted, mb: 0.2 }}>起點或施放點</Typography>
                        <FrostedSelectMenu
                          value={spellSourceChoice}
                          options={spellAnchorOptions}
                          placeholder="選擇起點"
                          accent="#bb99ff"
                          isDark={isDark}
                          onChange={setSpellSourceChoice}
                        />
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 9.5, color: textMuted, mb: 0.2 }}>雙目標指向</Typography>
                        <FrostedSelectMenu
                          value={spellTargetChoice}
                          options={spellAnchorOptions}
                          placeholder="選擇目標"
                          accent="#fb7185"
                          isDark={isDark}
                          onChange={setSpellTargetChoice}
                        />
                      </Box>
                    </Box>

                    <Stack direction="row" spacing={0.5}>
                      <Button
                        fullWidth
                        size="small"
                        startIcon={<CenterFocusStrongRoundedIcon sx={{ fontSize: 13 }} />}
                        onClick={() => {
                          playClickSound();
                          setPickSpellPointMode((m) => (m === "source" ? null : "source"));
                        }}
                        sx={{
                          minWidth: 0,
                          py: 0.28,
                          borderRadius: 99,
                          fontSize: 10,
                          fontWeight: 900,
                          bgcolor:
                            pickSpellPointMode === "source"
                              ? "#bb99ff"
                              : "rgba(187,153,255,0.16)",
                          color: pickSpellPointMode === "source" ? "#0f172a" : "#e9d5ff",
                        }}
                      >
                        {pickSpellPointMode === "source" ? "點擊舞台選點中..." : "點舞台選起點"}
                      </Button>
                      <Button
                        fullWidth
                        size="small"
                        startIcon={<CenterFocusStrongRoundedIcon sx={{ fontSize: 13 }} />}
                        onClick={() => {
                          playClickSound();
                          setPickSpellPointMode((m) => (m === "target" ? null : "target"));
                        }}
                        sx={{
                          minWidth: 0,
                          py: 0.28,
                          borderRadius: 99,
                          fontSize: 10,
                          fontWeight: 900,
                          bgcolor:
                            pickSpellPointMode === "target"
                              ? "#fb7185"
                              : "rgba(251,113,133,0.16)",
                          color: pickSpellPointMode === "target" ? "#0f172a" : "#fecdd3",
                        }}
                      >
                        {pickSpellPointMode === "target" ? "點擊舞台選點中..." : "點舞台選目標"}
                      </Button>
                    </Stack>

                    {studioMode === "script" && (
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <Typography sx={{ fontSize: 10, color: textMuted, width: 64, flexShrink: 0 }}>
                          法術延遲 {beatSpellDelayDraft.toFixed(1)}秒
                        </Typography>
                        <Slider
                          size="small"
                          min={0}
                          max={3}
                          step={0.1}
                          value={beatSpellDelayDraft}
                          onChange={(_, v) => setBeatSpellDelayDraft(Number(v))}
                          sx={{ color: "#38bdf8", py: 0.35 }}
                        />
                      </Stack>
                    )}
                  </Stack>
                </Box>

                {studioMode === "script" && beatSpellDrafts.length > 0 && (
                  <Box sx={{ p: 0.9, borderRadius: 2, bgcolor: "rgba(56,189,248,0.12)", border: "1px solid rgba(56,189,248,0.38)" }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.45}>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#7dd3fc" }}>
                        本拍已綁定 Embers 法術：{beatSpellDrafts.length} 項
                      </Typography>
                      <Button size="small" onClick={() => setBeatSpellDrafts([])} sx={{ minWidth: 0, p: 0, fontSize: 10, color: "#fda4af" }}>
                        清空
                      </Button>
                    </Stack>
                    <Stack direction="row" spacing={0.35} flexWrap="wrap" useFlexGap>
                      {beatSpellDrafts.map((sp) => (
                        <Chip
                          key={sp.id}
                          size="small"
                          label={sp.label}
                          onDelete={() => setBeatSpellDrafts((prev) => prev.filter((x) => x.id !== sp.id))}
                          sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: "rgba(56,189,248,0.22)", color: "#e0f2fe" }}
                        />
                      ))}
                    </Stack>
                  </Box>
                )}

                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0.35, p: 0.3, borderRadius: 2, bgcolor: bgSubtle }}>
                  {(
                    [
                      { id: "book", label: "法術書" },
                      { id: "token", label: `角色 ${tokenBoundSpells.length}` },
                      { id: "all", label: "全部法術" },
                    ] as const
                  ).map((st) => (
                    <Button
                      key={st.id}
                      size="small"
                      onClick={() => { playClickSound(); setSpellSubTab(st.id); }}
                      sx={{
                        minWidth: 0,
                        py: 0.38,
                        px: 0.4,
                        borderRadius: 1.5,
                        fontSize: 10.5,
                        fontWeight: 900,
                        whiteSpace: "nowrap",
                        bgcolor: spellSubTab === st.id ? "#8b6ce8" : "transparent",
                        color: spellSubTab === st.id ? "#ffffff" : textMuted,
                      }}
                    >
                      {st.label}
                    </Button>
                  ))}
                </Box>

                {!embersCatalog ? (
                  <Box sx={{ p: 2, borderRadius: 2.5, border: `1px dashed ${borderCol}`, textAlign: "center" }}>
                    <Typography sx={{ fontSize: 11.5, fontWeight: "bold", color: textMain, mb: 0.6 }}>
                      尚未連上 Embers 法術書
                    </Typography>
                    <Typography sx={{ fontSize: 10.5, color: textMuted, lineHeight: 1.55, mb: 1.1 }}>
                      請確認本房間已啟用新版 Embers 擴充，並點擊下方按鈕重新建立連線。
                    </Typography>
                    <Button
                      size="small"
                      startIcon={<RefreshRoundedIcon sx={{ fontSize: 14 }} />}
                      onClick={() => refreshEmbersCatalog(true)}
                      sx={{ borderRadius: 99, px: 1.75, fontSize: 11, fontWeight: 900, bgcolor: "#8b6ce8", color: "white" }}
                    >
                      重新連線 Embers
                    </Button>
                  </Box>
                ) : spellSubTab === "book" ? (
                  <Stack spacing={1.1}>
                    {embersCatalog.groups.length === 0 ? (
                      <Typography sx={{ fontSize: 11, color: textMuted, textAlign: "center", py: 2.5 }}>
                        Embers 法術書目前沒有建立法術組，可切換至全部法術直接施放。
                      </Typography>
                    ) : (
                      embersCatalog.groups.map((grp) => {
                        const expanded = expandedSpellGroups[grp.name] !== false;
                        return (
                          <Box key={grp.name}>
                            <Stack
                              direction="row"
                              alignItems="center"
                              justifyContent="space-between"
                              onClick={() => {
                                playClickSound();
                                setExpandedSpellGroups((prev) => ({
                                  ...prev,
                                  [grp.name]: !expanded,
                                }));
                              }}
                              sx={{ py: 0.35, px: 0.25, mb: 0.45, cursor: "pointer" }}
                            >
                              <Typography sx={{ fontSize: 11.5, fontWeight: 900, color: textMuted }}>
                                {grp.name}
                              </Typography>
                              {expanded ? (
                                <ExpandLessRoundedIcon sx={{ fontSize: 15, color: textMuted }} />
                              ) : (
                                <ExpandMoreRoundedIcon sx={{ fontSize: 15, color: textMuted }} />
                              )}
                            </Stack>

                            {expanded && (
                              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.65 }}>
                                {grp.spells.map((sp) => (
                                  <Box
                                    key={sp.instanceId}
                                    onClick={() => handleCastEmbersEntry(sp)}
                                    sx={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 0.85,
                                      px: 1,
                                      py: 0.85,
                                      borderRadius: 2.5,
                                      cursor: "pointer",
                                      bgcolor: isDark ? "#2c3147" : "rgba(15,23,42,0.06)",
                                      border: "1px solid transparent",
                                      transition: "all 0.14s",
                                      "&:hover": {
                                        bgcolor: isDark ? "#373d58" : "rgba(139,108,232,0.12)",
                                        borderColor: "#8b6ce8",
                                      },
                                    }}
                                  >
                                    <EmbersSpellThumb url={sp.thumbnailUrl} />
                                    <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: textMain }} noWrap>
                                      {sp.name}
                                    </Typography>
                                  </Box>
                                ))}
                              </Box>
                            )}
                          </Box>
                        );
                      })
                    )}
                  </Stack>
                ) : spellSubTab === "token" ? (
                  tokenBoundSpells.length === 0 ? (
                    <Typography sx={{ fontSize: 11, color: textMuted, textAlign: "center", py: 2.5 }}>
                      請先點選場上已綁定 Embers 動畫的角色棋子。
                    </Typography>
                  ) : (
                    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.65 }}>
                      {tokenBoundSpells.map((sp) => (
                        <Box
                          key={sp.instanceId}
                          onClick={() => handleCastEmbersEntry(sp)}
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 0.85,
                            px: 1,
                            py: 0.85,
                            borderRadius: 2.5,
                            cursor: "pointer",
                            bgcolor: isDark ? "#2c3147" : "rgba(15,23,42,0.06)",
                            border: "1px solid transparent",
                            transition: "all 0.14s",
                            "&:hover": {
                              bgcolor: isDark ? "#373d58" : "rgba(139,108,232,0.12)",
                              borderColor: sp.tokenCategory === "action" ? "#fb7185" : "#8b6ce8",
                            },
                          }}
                        >
                          <EmbersSpellThumb url={sp.thumbnailUrl} />
                          <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: textMain }} noWrap>
                            {sp.name}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  )
                ) : (
                  <Stack spacing={0.75}>
                    <Stack direction="row" alignItems="center" spacing={0.5} sx={{ px: 1.1, py: 0.4, borderRadius: 99, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                      <SearchRoundedIcon sx={{ fontSize: 14, color: textMuted }} />
                      <input
                        type="text"
                        value={spellSearch}
                        onChange={(e) => setSpellSearch(e.target.value)}
                        placeholder={`搜尋全部預設與自訂法術，共 ${embersCatalog.allSpells.length} 項...`}
                        style={{ color: textMain }}
                        className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                      />
                    </Stack>

                    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.65 }}>
                      {filteredAllEmbersSpells.map((sp) => (
                        <Box
                          key={sp.instanceId}
                          onClick={() => handleCastEmbersEntry(sp)}
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 0.85,
                            px: 1,
                            py: 0.85,
                            borderRadius: 2.5,
                            cursor: "pointer",
                            bgcolor: isDark ? "#2c3147" : "rgba(15,23,42,0.06)",
                            border: "1px solid transparent",
                            transition: "all 0.14s",
                            "&:hover": {
                              bgcolor: isDark ? "#373d58" : "rgba(139,108,232,0.12)",
                              borderColor: "#8b6ce8",
                            },
                          }}
                        >
                          <EmbersSpellThumb url={sp.thumbnailUrl} />
                          <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: textMain }} noWrap>
                            {sp.name}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  </Stack>
                )}
              </Stack>
            )}

            {/* TAB 3: DEDICATED INSTANT IMPACT & LAYERED DELAY */}
            {inspectorTab === "instant" && (
              <Stack spacing={1.15}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 0.4 }}>
                  <Typography sx={{ fontSize: 11.5, fontWeight: 900, color: "#fda4af" }}>
                    即時震撼衝擊板
                  </Typography>
                  <FloatingHoverCard
                    content="點擊立刻對全場同步播放一次動畫，不改變持久光霧；劇本模式下會自動綁定為本拍衝擊並套用下方延遲秒數"
                    cardWidth={210}
                  >
                    <IconButton size="small" sx={{ p: 0.25, color: textMuted }}>
                      <HelpOutlineRoundedIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                  </FloatingHoverCard>
                </Stack>

                {studioMode === "script" && (
                  <Box sx={{ p: 0.95, borderRadius: 2, bgcolor: bgSubtle, border: `1px solid ${borderCol}` }}>
                    {beatImpactDraft !== "none" && (
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.4}>
                        <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "#fb7185" }}>
                          本拍已綁定：{QUICK_IMPACTS.find((x) => x.id === beatImpactDraft)?.label}
                        </Typography>
                        <Button size="small" onClick={() => { playClickSound(); setBeatImpactDraft("none"); }} sx={{ minWidth: 0, p: 0, fontSize: 10, color: textMuted }}>
                          取消綁定
                        </Button>
                      </Stack>
                    )}
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography sx={{ fontSize: 10, color: textMuted, width: 64, flexShrink: 0 }}>
                        衝擊延遲 {beatImpactDelayDraft.toFixed(1)}秒
                      </Typography>
                      <Slider
                        size="small"
                        min={0}
                        max={3}
                        step={0.1}
                        value={beatImpactDelayDraft}
                        onChange={(_, v) => setBeatImpactDelayDraft(Number(v))}
                        sx={{ color: "#fb7185", py: 0.35 }}
                      />
                    </Stack>
                  </Box>
                )}

                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.6 }}>
                  {QUICK_IMPACTS.map((imp) => {
                    const bound = studioMode === "script" && beatImpactDraft === imp.id;
                    return (
                      <Button
                        key={imp.id}
                        size="small"
                        onClick={() => handleTriggerImpact(imp.id, studioMode === "script")}
                        sx={{
                          py: 0.75,
                          px: 1,
                          borderRadius: 2,
                          fontSize: 11.5,
                          fontWeight: 900,
                          justifyContent: "flex-start",
                          bgcolor: bound ? imp.tone : `${imp.tone}1c`,
                          color: bound ? "#0f172a" : imp.tone,
                          border: `1px solid ${imp.tone}55`,
                          "&:hover": { bgcolor: imp.tone, color: "#0f172a" },
                        }}
                      >
                        <BoltRoundedIcon sx={{ fontSize: 14, mr: 0.5 }} />
                        {imp.label}
                      </Button>
                    );
                  })}
                </Box>
              </Stack>
            )}

            {/* TAB 4: SCENE ATMOSPHERE, CAMERA, TRANSITIONS & TYPOGRAPHY */}
            {inspectorTab === "director" && (
              <Stack spacing={0.85}>
                {renderDirectorDrawer(
                  "preset",
                  "精選過場情境與收藏",
                  `${MAP_DIRECTOR_PRESETS.length + customPresets.length} 套`,
                  "#bb99ff",
                  <Stack spacing={0.9}>
                    <Stack direction="row" spacing={0.4} flexWrap="wrap" useFlexGap>
                      {MAP_DIRECTOR_PRESETS.map((preset) => (
                        <Chip
                          key={preset.id}
                          size="small"
                          label={preset.label}
                          onClick={() => {
                            playClickSound();
                            updateTheaterState((p) => ({ ...p, ...preset.statePatch }), true);
                            if (preset.impact) handleTriggerImpact(preset.impact);
                          }}
                          sx={{ height: 23, fontSize: 10.5, fontWeight: "bold", bgcolor: `${preset.accent}22`, color: preset.accent, border: `1px solid ${preset.accent}55` }}
                        />
                      ))}
                      {customPresets.map((preset) => (
                        <Chip
                          key={preset.id}
                          size="small"
                          label={preset.label}
                          onClick={() => {
                            playClickSound();
                            updateTheaterState((p) => ({ ...p, ...preset.statePatch }), true);
                          }}
                          onDelete={() => handleDeleteCustomPreset(preset.id)}
                          sx={{ height: 23, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.12)", color: textMain, border: `1px solid ${preset.accent}` }}
                        />
                      ))}
                    </Stack>

                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <input
                        type="text"
                        value={customPresetName}
                        onChange={(e) => setCustomPresetName(e.target.value)}
                        placeholder="將目前視覺存為收藏情境..."
                        style={adaptiveInputStyle}
                        className="flex-1 min-w-0 rounded-full px-2.5 py-1 text-[11px] outline-none"
                      />
                      <Button size="small" startIcon={<StyleRoundedIcon sx={{ fontSize: 13 }} />} onClick={handleSaveCustomPreset} sx={{ borderRadius: 99, px: 1.25, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(187,153,255,0.22)", color: "#bb99ff", whiteSpace: "nowrap" }}>
                        收藏
                      </Button>
                    </Stack>

                    {studioMode === "script" && activeScript && activeScript.beats.length > 0 && (
                      <Button fullWidth size="small" startIcon={<DoneAllRoundedIcon sx={{ fontSize: 14 }} />} onClick={handleApplyAtmosphereToFollowingBeats} sx={{ borderRadius: 99, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.18)", color: "#fbbf24" }}>
                        將目前風格套用至後續節拍
                      </Button>
                    )}
                  </Stack>
                )}

                {renderDirectorDrawer(
                  "camera",
                  "運鏡・跟拍與轉場",
                  `${CAMERA_DRIFT_OPTIONS.find((x) => x.id === (theaterState.cameraDrift || "none"))?.label || "靜止"}・${BEAT_TRANSITION_OPTIONS.find((x) => x.id === (theaterState.transition || "none"))?.label || "無"}`,
                  "#38bdf8",
                  <Stack spacing={0.95}>
                    <Box>
                      <Stack direction="row" alignItems="center" justifyContent="space-between">
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted }}>運鏡滑行耗時</Typography>
                        <Typography sx={{ fontSize: 10.5, fontFamily: "monospace", color: "#38bdf8", fontWeight: "bold" }}>
                          {(theaterState.cameraDurationSec ?? 0.9) === 0 ? "瞬間硬切" : `${(theaterState.cameraDurationSec ?? 0.9).toFixed(1)} 秒`}
                        </Typography>
                      </Stack>
                      <Slider size="small" min={0} max={3.5} step={0.1} value={theaterState.cameraDurationSec ?? 0.9} onChange={(_, v) => updateTheaterState((p) => ({ ...p, cameraDurationSec: Number(v) }), false)} sx={{ color: "#38bdf8", py: 0.45 }} />
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.45 }}>鏡頭跟拍對象</Typography>
                      <FrostedSelectMenu
                        value={theaterState.followTokenId || ""}
                        options={followSelectOptions}
                        placeholder="不跟拍・自由定點取景"
                        accent="#38bdf8"
                        isDark={isDark}
                        onChange={(val) => updateTheaterState((p) => ({ ...p, followTokenId: val || undefined }), true)}
                      />
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.45 }}>鏡頭動態與運鏡</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {CAMERA_DRIFT_OPTIONS.map((cd) => (
                          <Chip key={cd.id} size="small" label={cd.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, cameraDrift: cd.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.cameraDrift || "none") === cd.id ? "#38bdf8" : "rgba(255,255,255,0.07)", color: (theaterState.cameraDrift || "none") === cd.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                      {theaterState.cameraDrift && theaterState.cameraDrift !== "none" && (
                        <Stack direction="row" alignItems="center" spacing={1} mt={0.35}>
                          <Typography sx={{ fontSize: 10, color: textMuted, width: 52, flexShrink: 0 }}>
                            幅度 {(theaterState.cameraDriftStrength ?? 1).toFixed(1)}x
                          </Typography>
                          <Slider
                            size="small"
                            min={0.2}
                            max={2}
                            step={0.1}
                            value={theaterState.cameraDriftStrength ?? 1}
                            onChange={(_, v) => updateTheaterState((p) => ({ ...p, cameraDriftStrength: Number(v) }), false)}
                            sx={{ color: "#38bdf8", py: 0.4 }}
                          />
                        </Stack>
                      )}
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.45 }}>切換節拍轉場</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {BEAT_TRANSITION_OPTIONS.map((tr) => (
                          <Chip
                            key={tr.id}
                            size="small"
                            label={tr.label}
                            onClick={() => {
                              playClickSound();
                              if (tr.id !== "none") setTransitionKey((k) => k + 1);
                              updateTheaterState((p) => ({ ...p, transition: tr.id }), true, tr.id !== "none");
                            }}
                            sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.transition || "none") === tr.id ? "#60a5fa" : "rgba(255,255,255,0.07)", color: (theaterState.transition || "none") === tr.id ? "#0f172a" : textMain }}
                          />
                        ))}
                      </Stack>
                    </Box>

                    <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                      <Chip size="small" label={autoFollowSpeaker ? "發話跟拍：開" : "發話跟拍：關"} onClick={() => { playClickSound(); setAutoFollowSpeaker((p) => !p); }} sx={{ height: 22, fontSize: 10, fontWeight: "bold", bgcolor: autoFollowSpeaker ? "rgba(52,211,153,0.24)" : "rgba(255,255,255,0.07)", color: autoFollowSpeaker ? "#34d399" : textMuted }} />
                      <Chip size="small" label={theaterState.spotlightDim ? "聚光壓暗：開" : "聚光壓暗：關"} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, spotlightDim: !p.spotlightDim }), true); }} sx={{ height: 22, fontSize: 10, fontWeight: "bold", bgcolor: theaterState.spotlightDim ? "rgba(251,191,36,0.24)" : "rgba(255,255,255,0.07)", color: theaterState.spotlightDim ? "#fbbf24" : textMuted }} />
                    </Stack>
                  </Stack>
                )}

                {renderDirectorDrawer(
                  "atmosphere",
                  "光霧・粒子・濾鏡與邊框",
                  `${QUICK_MIST.find((x) => x.id === theaterState.mistLayer)?.label || "無"} / ${QUICK_PARTICLES.find((x) => x.id === theaterState.particles)?.label || "無"}`,
                  "#c084fc",
                  <Stack spacing={0.95}>
                    <Box>
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.4}>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted }}>低飽和電影光霧</Typography>
                        {(theaterState.mistLayer !== "none" ||
                          theaterState.particles !== "none" ||
                          theaterState.filter !== "none" ||
                          theaterState.frameOverlay !== "none") && (
                          <Chip
                            size="small"
                            label="一鍵清空視覺"
                            onClick={() => {
                              playClickSound();
                              updateTheaterState(
                                (p) => ({
                                  ...p,
                                  mistLayer: "none",
                                  particles: "none",
                                  filter: "none",
                                  frameOverlay: "none",
                                }),
                                true
                              );
                            }}
                            sx={{
                              height: 19,
                              fontSize: 9.5,
                              fontWeight: 900,
                              bgcolor: "rgba(244,63,94,0.18)",
                              color: "#fda4af",
                              "&:hover": { bgcolor: "rgba(244,63,94,0.3)" },
                            }}
                          />
                        )}
                      </Stack>
                      <Stack direction="row" spacing={0.35} flexWrap="wrap" useFlexGap>
                        {QUICK_MIST.map((m) => (
                          <Chip key={m.id} size="small" label={m.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, mistLayer: m.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: theaterState.mistLayer === m.id ? "#a78bfa" : "rgba(255,255,255,0.07)", color: theaterState.mistLayer === m.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                      {theaterState.mistLayer !== "none" && (
                        <Stack direction="row" alignItems="center" spacing={1} mt={0.35}>
                          <Typography sx={{ fontSize: 10, color: textMuted, width: 46 }}>濃度 {Math.round((theaterState.mistIntensity ?? 0.65) * 100)}%</Typography>
                          <Slider size="small" min={0.15} max={1} step={0.05} value={theaterState.mistIntensity ?? 0.65} onChange={(_, v) => updateTheaterState((p) => ({ ...p, mistIntensity: Number(v) }), false)} sx={{ color: "#a78bfa", py: 0.4 }} />
                        </Stack>
                      )}
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>環境粒子</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {QUICK_PARTICLES.map((pt) => (
                          <Chip key={pt.id} size="small" label={pt.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, particles: pt.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: theaterState.particles === pt.id ? "#c084fc" : "rgba(255,255,255,0.07)", color: theaterState.particles === pt.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                      {theaterState.particles !== "none" && (
                        <Stack direction="row" alignItems="center" spacing={1} mt={0.35}>
                          <Typography sx={{ fontSize: 10, color: textMuted, width: 46 }}>密度 {Math.round((theaterState.particleDensity ?? 0.65) * 100)}%</Typography>
                          <Slider size="small" min={0.2} max={1} step={0.05} value={theaterState.particleDensity ?? 0.65} onChange={(_, v) => updateTheaterState((p) => ({ ...p, particleDensity: Number(v) }), false)} sx={{ color: "#c084fc", py: 0.4 }} />
                        </Stack>
                      )}
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>色彩濾鏡</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {QUICK_FILTERS.map((fl) => (
                          <Chip key={fl.id} size="small" label={fl.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, filter: fl.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: theaterState.filter === fl.id ? "#fbbf24" : "rgba(255,255,255,0.07)", color: theaterState.filter === fl.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>動畫黑邊與邊框</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {QUICK_FRAMES.map((fr) => (
                          <Chip key={fr.id} size="small" label={fr.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, frameOverlay: fr.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: theaterState.frameOverlay === fr.id ? "#34d399" : "rgba(255,255,255,0.07)", color: theaterState.frameOverlay === fr.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                    </Box>
                  </Stack>
                )}

                {renderDirectorDrawer(
                  "typography",
                  "氣泡・字體・打字機與地點卡",
                  `${BUBBLE_THEME_OPTIONS.find((x) => x.id === (theaterState.bubbleTheme || "glass"))?.label || "玻璃"}`,
                  "#34d399",
                  <Stack spacing={0.95}>
                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>頭頂氣泡外觀</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {BUBBLE_THEME_OPTIONS.map((bt) => (
                          <Chip key={bt.id} size="small" label={bt.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, bubbleTheme: bt.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.bubbleTheme || "glass") === bt.id ? "#34d399" : "rgba(255,255,255,0.07)", color: (theaterState.bubbleTheme || "glass") === bt.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>字體與字級</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap mb={0.45}>
                        {FONT_OPTIONS.map((ft) => (
                          <Chip key={ft.id} size="small" label={ft.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, fontStyle: ft.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: theaterState.fontStyle === ft.id ? "#38bdf8" : "rgba(255,255,255,0.07)", color: theaterState.fontStyle === ft.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                      <Stack direction="row" spacing={0.35}>
                        {(
                          [
                            { id: "sm", label: "精巧" },
                            { id: "md", label: "標準" },
                            { id: "lg", label: "醒目" },
                          ] as const
                        ).map((sz) => (
                          <Chip key={sz.id} size="small" label={sz.label} onClick={() => { playClickSound(); updateTheaterState((p) => ({ ...p, textSize: sz.id }), true); }} sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.textSize || "md") === sz.id ? "#e2e8f0" : "rgba(255,255,255,0.07)", color: (theaterState.textSize || "md") === sz.id ? "#0f172a" : textMain }} />
                        ))}
                      </Stack>
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>打字機速度</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap mb={0.55}>
                        {TYPEWRITER_SPEED_OPTIONS.map((sp) => (
                          <Chip
                            key={sp.id}
                            size="small"
                            label={sp.label}
                            onClick={() => {
                              playClickSound();
                              updateTheaterState(
                                (p) => ({
                                  ...p,
                                  typewriterSpeed: sp.id,
                                  textAnimation: sp.id === "instant" ? (p.textAnimation === "typewriter" ? "none" : p.textAnimation) : "typewriter",
                                }),
                                true
                              );
                            }}
                            sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.typewriterSpeed || "normal") === sp.id ? "#fbbf24" : "rgba(255,255,255,0.07)", color: (theaterState.typewriterSpeed || "normal") === sp.id ? "#0f172a" : textMain }}
                          />
                        ))}
                      </Stack>

                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>文字演出動畫</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap>
                        {TEXT_STYLE_ANIM_OPTIONS.map((ta) => (
                          <Chip
                            key={ta.id}
                            size="small"
                            label={ta.label}
                            onClick={() => {
                              playClickSound();
                              updateTheaterState(
                                (p) => ({
                                  ...p,
                                  textAnimation: ta.id,
                                  typewriterSpeed: ta.id === "typewriter" && (p.typewriterSpeed || "instant") === "instant" ? "normal" : p.typewriterSpeed,
                                }),
                                true
                              );
                            }}
                            sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.textAnimation || "typewriter") === ta.id ? "#bb99ff" : "rgba(255,255,255,0.07)", color: (theaterState.textAnimation || "typewriter") === ta.id ? "#0f172a" : textMain }}
                          />
                        ))}
                      </Stack>
                    </Box>

                    <Box>
                      <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: textMuted, mb: 0.4 }}>地點卡樣式與文字</Typography>
                      <Stack direction="row" spacing={0.32} flexWrap="wrap" useFlexGap mb={0.55}>
                        {LOCATION_CARD_OPTIONS.map((lc) => (
                          <Chip
                            key={lc.id}
                            size="small"
                            label={lc.label}
                            onClick={() => {
                              playClickSound();
                              updateTheaterState((p) => ({ ...p, locationCardStyle: lc.id }), true);
                            }}
                            sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: (theaterState.locationCardStyle || "leftBar") === lc.id ? "#34d399" : "rgba(255,255,255,0.07)", color: (theaterState.locationCardStyle || "leftBar") === lc.id ? "#0f172a" : textMain }}
                          />
                        ))}
                      </Stack>
                      <Stack direction="row" spacing={0.45}>
                        <input
                          type="text"
                          value={locationTitleDraft}
                          onChange={(e) => setLocationTitleDraft(e.target.value)}
                          onBlur={() => updateTheaterState((p) => ({ ...p, locationTitle: locationTitleDraft.trim(), locationSubtitle: locationSubDraft.trim() }), true)}
                          placeholder="地點主標"
                          style={adaptiveInputStyle}
                          className="flex-1 min-w-0 rounded-full px-2.5 py-1 text-[11px] outline-none"
                        />
                        <input
                          type="text"
                          value={locationSubDraft}
                          onChange={(e) => setLocationSubDraft(e.target.value)}
                          onBlur={() => updateTheaterState((p) => ({ ...p, locationTitle: locationTitleDraft.trim(), locationSubtitle: locationSubDraft.trim() }), true)}
                          placeholder="時間副標"
                          style={adaptiveInputStyle}
                          className="w-24 rounded-full px-2.5 py-1 text-[11px] outline-none"
                        />
                      </Stack>
                    </Box>
                  </Stack>
                )}

                {!isLiveBroadcasting &&
                  renderDirectorDrawer(
                    "audience",
                    "預選鎖定廣播對象",
                    targetAll ? "全體玩家" : `${selectedPlayerIds.length} 人`,
                    "#fbbf24",
                    <Stack direction="row" spacing={0.4} flexWrap="wrap" useFlexGap>
                      <Chip size="small" label="全體" onClick={() => { playClickSound(); setTargetAll(true); }} sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: targetAll ? "#34d399" : "rgba(255,255,255,0.08)", color: targetAll ? "#0f172a" : textMain }} />
                      {partyPlayers.map((p) => {
                        const picked = !targetAll && selectedPlayerIds.includes(p.id);
                        return (
                          <Chip
                            key={p.id}
                            size="small"
                            icon={<Checkbox size="small" checked={picked} sx={{ p: 0, ml: 0.4, "&.Mui-checked": { color: "#bb99ff" } }} />}
                            label={p.name}
                            onClick={() => {
                              playClickSound();
                              setTargetAll(false);
                              setSelectedPlayerIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]));
                            }}
                            sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: picked ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.07)", color: textMain }}
                          />
                        );
                      })}
                    </Stack>
                  )}
              </Stack>
            )}
          </Box>
        </Box>
      </Box>

      {/* ZONE 3: BOTTOM DRAGGABLE STORYBOARD BEAT TRACK */}
      {studioMode === "script" && (
        <Box
          sx={{
            height: 104,
            px: 1.5,
            py: 0.85,
            bgcolor: bgPanel,
            borderTop: `1px solid ${borderCol}`,
            display: "flex",
            flexDirection: "column",
            gap: 0.65,
            flexShrink: 0,
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.75}>
            <Stack direction="row" alignItems="center" spacing={0.55}>
              <FrostedSelectMenu
                value={activeScript?.id || ""}
                options={scriptSelectOptions}
                placeholder="尚未建立過場劇本"
                dropUp={true}
                accent="#34d399"
                isDark={isDark}
                width={175}
                onChange={(val) => {
                  cancelBeatTimers();
                  setIsAutoPlaying(false);
                  setActiveScriptId(val);
                  setActiveBeatIdx(-1);
                  setDraftCues({});
                  setBeatSpellDrafts([]);
                }}
              />

              {activeScript && (
                <input
                  type="text"
                  value={activeScript.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    commitScripts(scripts.map((s) => (s.id === activeScript.id ? { ...s, title } : s)));
                  }}
                  style={adaptiveInputStyle}
                  className="w-24 rounded-full px-2.5 py-1 text-[11px] font-bold outline-none"
                />
              )}

              <FloatingHoverCard content="新增過場劇本" cardWidth={105}>
                <IconButton size="small" onClick={handleCreateScript} sx={{ p: 0.35, bgcolor: "rgba(52,211,153,0.2)", color: "#34d399" }}>
                  <AddRoundedIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </FloatingHoverCard>

              {activeScript && (
                <IconButton size="small" onClick={() => handleDeleteScript(activeScript.id)} sx={{ p: 0.35, color: textMuted, "&:hover": { color: "#f87171" } }}>
                  <DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} />
                </IconButton>
              )}
            </Stack>

            {/* Script-level default advance switcher + beat actions */}
            <Stack direction="row" alignItems="center" spacing={0.45}>
              {activeScript && (
                <Stack direction="row" spacing={0.25} sx={{ p: 0.25, borderRadius: 99, bgcolor: bgSubtle }}>
                  {ADVANCE_MODE_OPTIONS.map((am) => (
                    <Chip
                      key={am.id}
                      size="small"
                      label={am.id === "timed" ? `全域 ${scriptDefaultDuration}秒` : am.label}
                      onClick={() => {
                        if (am.id === "timed" && scriptDefaultAdvance === "timed") {
                          const nextSec = scriptDefaultDuration >= 8 ? 2 : scriptDefaultDuration + 2;
                          handleUpdateScriptDefaultAdvance("timed", nextSec);
                        } else {
                          handleUpdateScriptDefaultAdvance(am.id);
                        }
                      }}
                      sx={{
                        height: 21,
                        fontSize: 9.5,
                        fontWeight: 900,
                        bgcolor: scriptDefaultAdvance === am.id ? "#38bdf8" : "transparent",
                        color: scriptDefaultAdvance === am.id ? "#0f172a" : textMuted,
                      }}
                    />
                  ))}
                </Stack>
              )}

              <FloatingHoverCard
                content="全域推進套用於整份劇本；點擊單張節拍卡上的「跟隨」標籤可設為該拍例外，拖曳節拍卡可調整順序"
                cardWidth={215}
              >
                <IconButton size="small" sx={{ p: 0.3, color: textMuted }}>
                  <HelpOutlineRoundedIcon sx={{ fontSize: 15 }} />
                </IconButton>
              </FloatingHoverCard>

              <Button size="small" startIcon={<BookmarkAddRoundedIcon sx={{ fontSize: 14 }} />} onClick={handleRecordNewBeat} sx={{ borderRadius: 99, px: 1.3, py: 0.2, fontSize: 10.5, fontWeight: 900, bgcolor: "#34d399", color: "#0f172a" }}>
                錄製新拍
              </Button>

              {activeScript && activeBeatIdx >= 0 && (
                <Button size="small" startIcon={<RestartAltRoundedIcon sx={{ fontSize: 14 }} />} onClick={handleOverwriteBeat} sx={{ borderRadius: 99, px: 1.1, py: 0.2, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.22)", color: "#fbbf24" }}>
                  更新 #{activeBeatIdx + 1}
                </Button>
              )}

              {activeScript && activeScript.beats.length > 0 && (
                <>
                  <IconButton size="small" onClick={() => { setIsAutoPlaying(false); handlePlayBeat(Math.max(0, activeBeatIdx - 1)); }} sx={{ p: 0.35, bgcolor: bgSubtle, color: textMain }}>
                    <SkipPreviousRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                  <Button
                    size="small"
                    startIcon={isAutoPlaying ? <PauseRoundedIcon sx={{ fontSize: 14 }} /> : <PlayArrowRoundedIcon sx={{ fontSize: 14 }} />}
                    onClick={() => {
                      if (isAutoPlaying) {
                        cancelBeatTimers();
                        setIsAutoPlaying(false);
                        return;
                      }
                      if (activeBeatIdx >= activeScript.beats.length - 1) setActiveBeatIdx(-1);
                      setIsAutoPlaying(true);
                    }}
                    sx={{ borderRadius: 99, px: 1.3, py: 0.2, fontSize: 10.5, fontWeight: 900, bgcolor: isAutoPlaying ? "#fb7185" : "#bb99ff", color: "#0f172a" }}
                  >
                    {isAutoPlaying ? "暫停" : "播放"}
                  </Button>
                  <IconButton size="small" onClick={() => { setIsAutoPlaying(false); handlePlayBeat(Math.min(activeScript.beats.length - 1, activeBeatIdx + 1)); }} sx={{ p: 0.35, bgcolor: bgSubtle, color: textMain }}>
                    <SkipNextRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </>
              )}
            </Stack>
          </Stack>

          <Stack direction="row" spacing={0.6} sx={{ overflowX: "auto", pb: 0.2, alignItems: "center" }}>
            {!activeScript || activeScript.beats.length === 0 ? (
              <Typography sx={{ fontSize: 11, color: textMuted }}>
                尚無節拍，構圖並拉出走位路徑後按「錄製新拍」開始編排。
              </Typography>
            ) : (
              activeScript.beats.map((b, idx) => {
                const isCur = idx === activeBeatIdx;
                const isDragging = dragBeatIdx === idx;
                const isDropTarget = dragOverBeatIdx === idx && dragBeatIdx !== null && dragBeatIdx !== idx;

                const hasMove = b.tokenCues.some(
                  (c) =>
                    typeof c.fromX === "number" &&
                    typeof c.fromY === "number" &&
                    Math.hypot(c.x - c.fromX, c.y - c.fromY) > 10
                );
                const isOverride = b.advanceMode !== undefined;
                const advLabel = !isOverride
                  ? "跟隨"
                  : b.advanceMode === "chain"
                  ? "例:接續"
                  : b.advanceMode === "timed"
                  ? `例:${b.durationSec || scriptDefaultDuration}秒`
                  : "例:手動";

                return (
                  <Box
                    key={b.id}
                    draggable
                    onDragStart={(e) => {
                      setDragBeatIdx(idx);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(idx));
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverBeatIdx !== idx) setDragOverBeatIdx(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverBeatIdx === idx) setDragOverBeatIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = dragBeatIdx;
                      setDragBeatIdx(null);
                      setDragOverBeatIdx(null);
                      if (from !== null && from !== idx) handleReorderBeat(from, idx);
                    }}
                    onDragEnd={() => {
                      setDragBeatIdx(null);
                      setDragOverBeatIdx(null);
                    }}
                    onClick={() => {
                      setIsAutoPlaying(false);
                      handlePlayBeat(idx);
                    }}
                    sx={{
                      minWidth: 152,
                      maxWidth: 192,
                      px: 0.9,
                      py: 0.45,
                      borderRadius: 2,
                      cursor: isDragging ? "grabbing" : "grab",
                      opacity: isDragging ? 0.45 : 1,
                      flexShrink: 0,
                      bgcolor: isDropTarget
                        ? "rgba(56,189,248,0.22)"
                        : isCur
                        ? "rgba(187,153,255,0.22)"
                        : bgSubtle,
                      border: isDropTarget
                        ? "2px solid #38bdf8"
                        : isCur
                        ? "1.5px solid #bb99ff"
                        : `1px solid ${borderCol}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 0.45,
                    }}
                  >
                    <DragIndicatorRoundedIcon sx={{ fontSize: 13, color: textMuted, flexShrink: 0 }} />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Stack direction="row" alignItems="center" spacing={0.4}>
                        <Typography sx={{ fontSize: 10, fontFamily: "monospace", fontWeight: 900, color: isCur ? "#bb99ff" : "#34d399" }}>
                          #{idx + 1}
                        </Typography>
                        <Typography sx={{ fontSize: 10.5, fontWeight: "bold" }} noWrap>
                          {b.caption || b.locationTitle || b.label}
                        </Typography>
                      </Stack>
                      <Stack direction="row" alignItems="center" spacing={0.35} mt={0.18}>
                        <Box
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCycleBeatAdvanceOverride(idx);
                          }}
                          sx={{
                            px: 0.55,
                            py: 0.05,
                            borderRadius: 1,
                            cursor: "pointer",
                            bgcolor: isOverride ? "rgba(251,191,36,0.24)" : "rgba(255,255,255,0.08)",
                            color: isOverride ? "#fbbf24" : textMuted,
                            fontSize: 9,
                            fontWeight: 900,
                            "&:hover": { filter: "brightness(1.2)" },
                          }}
                        >
                          {advLabel}
                        </Box>
                        {hasMove && <Typography sx={{ fontSize: 9, color: "#34d399", fontWeight: 900 }}>走</Typography>}
                        {b.caption && <Typography sx={{ fontSize: 9, color: "#bb99ff", fontWeight: 900 }}>詞</Typography>}
                        {b.spellCues && b.spellCues.length > 0 && (
                          <Typography sx={{ fontSize: 9, color: "#38bdf8", fontWeight: 900 }}>法</Typography>
                        )}
                        {b.transition && b.transition !== "none" && <Typography sx={{ fontSize: 9, color: "#60a5fa", fontWeight: 900 }}>轉</Typography>}
                        {b.impact && b.impact !== "none" && <Typography sx={{ fontSize: 9, color: "#fb7185", fontWeight: 900 }}>衝</Typography>}
                        {(b.mistLayer !== "none" || b.particles !== "none" || b.filter !== "none") && (
                          <Typography sx={{ fontSize: 9, color: "#fbbf24", fontWeight: 900 }}>效</Typography>
                        )}
                      </Stack>
                    </Box>
                    <Stack direction="row" alignItems="center" spacing={0.1} sx={{ flexShrink: 0 }}>
                      <FloatingHoverCard content="複製並直接插入至右側" cardWidth={135}>
                        <IconButton
                          size="small"
                          draggable={false}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateBeat(idx);
                          }}
                          sx={{ p: 0.2, color: textMuted, "&:hover": { color: "#38bdf8" } }}
                        >
                          <ContentCopyRoundedIcon sx={{ fontSize: 11.5 }} />
                        </IconButton>
                      </FloatingHoverCard>
                      <IconButton
                        size="small"
                        draggable={false}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteBeat(idx);
                        }}
                        sx={{ p: 0.15, color: textMuted, "&:hover": { color: "#f87171" } }}
                      >
                        <CloseIcon sx={{ fontSize: 12 }} />
                      </IconButton>
                    </Stack>
                  </Box>
                );
              })
            )}
          </Stack>
        </Box>
      )}
    </Box>
  );
}