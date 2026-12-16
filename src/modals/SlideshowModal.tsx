import { useEffect, useState, useRef, useMemo } from "react";
import OBR, { isImage, Player } from "@owlbear-rodeo/sdk";
import { Box, Stack, Typography, Button, IconButton, Chip, Checkbox } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import CastConnectedRoundedIcon from "@mui/icons-material/CastConnectedRounded";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import NotesRoundedIcon from "@mui/icons-material/NotesRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import ViewCarouselRoundedIcon from "@mui/icons-material/ViewCarouselRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import AutoStoriesRoundedIcon from "@mui/icons-material/AutoStoriesRounded";
import FastForwardRoundedIcon from "@mui/icons-material/FastForwardRounded";
import BookmarkAddRoundedIcon from "@mui/icons-material/BookmarkAddRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import FlipRoundedIcon from "@mui/icons-material/FlipRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import StyleRoundedIcon from "@mui/icons-material/StyleRounded";
import ExitToAppRoundedIcon from "@mui/icons-material/ExitToAppRounded";
import {
  SlideshowChapter,
  SlideEntry,
  SlideLayout,
  SlideTransition,
  SlideCameraMotion,
  SlideFilter,
  SlideMistLayer,
  SlideParticles,
  SlideFrameOverlay,
  SlideImpact,
  SlideBoxStyle,
  SlideNameplateStyle,
  SlideFontStyle,
  SlideTextAnimation,
  SlideTextSize,
  SlideTextAlign,
  SlidePaperTheme,
  SlidePortraitEffect,
  SlidePortraitEmotion,
  SlidePortraitSize,
  SlidePortraitScale,
  SlideTypewriterSpeed,
  ChapterGlobalSettings,
  ChapterPageSound,
  CastPreset,
  SceneStylePreset,
  SCENE_STYLE_PRESETS,
  SLIDESHOW_MODAL_ID,
  THEATER_LOCK_CHANNEL_NAME,
  THEATER_RETURN_BAR_ID,
  setLiveTheaterBeacon,
  parseLiveTheaterBeacon,
  openTheaterReturnBar,
  resolveChapterSettings,
  loadChaptersFromIDB,
  saveChaptersToIDB,
  loadCastPresetsFromIDB,
  saveCastPresetsToIDB,
  loadCustomStylePresetsFromIDB,
  saveCustomStylePresetsToIDB,
  loadLiveSession,
  saveLiveSession,
  sendSlideshowBroadcast,
  subscribeSlideshowBroadcast,
  compressSlideImage,
  
} from "../helpers/slideshowStore";
import { SlideStageCanvas } from "../components/SlideStageCanvas";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound, playSwitchSound, playTurnSound } from "../helpers/sound";

const SPEAKER_COLORS = [
  { id: "purple", hex: "#bb99ff" },
  { id: "sky", hex: "#38bdf8" },
  { id: "emerald", hex: "#34d399" },
  { id: "amber", hex: "#fbbf24" },
  { id: "rose", hex: "#fb7185" },
  { id: "silver", hex: "#cbd5e1" },
] as const;

const TRANSITION_OPTIONS: Array<{ id: SlideTransition; label: string }> = [
  { id: "none", label: "無轉場" },
  { id: "fade", label: "柔和淡入" },
  { id: "blackout", label: "黑幕轉場" },
  { id: "whiteout", label: "白光閃現" },
  { id: "iris", label: "虹膜展開" },
  { id: "slideLeft", label: "左向推幕" },
  { id: "slideRight", label: "右向推幕" },
  { id: "curtain", label: "雙開布幕" },
  { id: "blurIn", label: "失焦對焦" },
  { id: "glitch", label: "訊號故障" },
  { id: "slashCut", label: "斬擊斜切" },
  { id: "burnIn", label: "焦灼顯現" },
];

const CAMERA_OPTIONS: Array<{ id: SlideCameraMotion; label: string }> = [
  { id: "none", label: "靜止" },
  { id: "zoomIn", label: "緩慢拉近" },
  { id: "zoomOut", label: "緩慢拉遠" },
  { id: "panLeft", label: "向左橫搖" },
  { id: "panRight", label: "向右橫搖" },
  { id: "panUp", label: "緩慢仰視" },
  { id: "panDown", label: "緩慢俯視" },
  { id: "breathe", label: "微幅呼吸" },
  { id: "dramaticPush", label: "戲劇急推" },
  { id: "diagonalPush", label: "對角推進" },
  { id: "handheld", label: "手持微晃" },
  { id: "sway", label: "微風搖曳" },
  { id: "vertigo", label: "暈眩旋轉" },
  { id: "heartbeat", label: "心跳脈動" },
];

const FILTER_OPTIONS: Array<{ id: SlideFilter; label: string }> = [
  { id: "none", label: "原色" },
  { id: "golden", label: "暖金輝光" },
  { id: "sepia", label: "泛黃回憶" },
  { id: "emerald", label: "幽林翠影" },
  { id: "midnight", label: "幽暗冷藍" },
  { id: "crimson", label: "危機紅暈" },
  { id: "noir", label: "黑白高反差" },
  { id: "arcaneViolet", label: "秘術紫光" },
  { id: "frostPale", label: "冰霜蒼白" },
  { id: "sunset", label: "夕陽暮紅" },
  { id: "dreamy", label: "夢幻柔光" },
];

const MIST_OPTIONS: Array<{ id: SlideMistLayer; label: string }> = [
  { id: "none", label: "無光霧" },
  { id: "mist", label: "流動白霧" },
  { id: "darkmist", label: "深淵暗霧" },
  { id: "poisonmist", label: "毒瘴綠霧" },
  { id: "goldmist", label: "聖潔金霧" },
  { id: "sunbeams", label: "斜射聖光" },
  { id: "aurora", label: "極光流彩" },
  { id: "caustics", label: "水底波光" },
];

const PARTICLE_OPTIONS: Array<{ id: SlideParticles; label: string }> = [
  { id: "none", label: "無粒子" },
  { id: "snow", label: "飄雪" },
  { id: "rain", label: "細雨" },
  { id: "stormrain", label: "狂風驟雨" },
  { id: "bloodRain", label: "緋紅血雨" },
  { id: "embers", label: "餘燼火星" },
  { id: "dust", label: "微光浮塵" },
  { id: "arcane", label: "秘術星芒" },
  { id: "fireflies", label: "林間螢火" },
  { id: "leaves", label: "秋風落葉" },
  { id: "petals", label: "落英花瓣" },
  { id: "ash", label: "灰燼飄落" },
  { id: "starlight", label: "星光墜落" },
  { id: "bubbles", label: "深海氣泡" },
];

const FRAME_OVERLAY_OPTIONS: Array<{ id: SlideFrameOverlay; label: string }> = [
  { id: "none", label: "無裝飾" },
  { id: "letterbox", label: "電影黑邊" },
  { id: "vignette", label: "深邃暗角" },
  { id: "filmgrain", label: "老片顆粒" },
  { id: "ornateGold", label: "古典金紋" },
  { id: "crackedRed", label: "危機紅裂" },
  { id: "frostEdge", label: "極地冰霜" },
  { id: "scryingOrb", label: "水晶球框" },
];

const IMPACT_OPTIONS: Array<{ id: SlideImpact; label: string }> = [
  { id: "none", label: "無衝擊" },
  { id: "shake", label: "畫面震動" },
  { id: "heavyShake", label: "劇烈強震" },
  { id: "flash", label: "閃白衝擊" },
  { id: "lightning", label: "雷鳴閃電" },
  { id: "bloodpulse", label: "血紅脈動" },
  { id: "voidpulse", label: "暗影壓迫" },
  { id: "goldflash", label: "聖光閃耀" },
  { id: "chromatic", label: "色差故障" },
  { id: "slashFlash", label: "刀光斬痕" },
];

const BOX_STYLE_OPTIONS: Array<{ id: SlideBoxStyle; label: string }> = [
  { id: "gradient", label: "漸層暗影" },
  { id: "glass", label: "磨砂浮框" },
  { id: "gilded", label: "暗金典雅" },
  { id: "subtitle", label: "電影字幕" },
  { id: "none", label: "完全無框" },
  { id: "scroll", label: "羊皮捲軸" },
  { id: "gothic", label: "哥德血墨" },
];

const NAMEPLATE_OPTIONS: Array<{ id: SlideNameplateStyle; label: string }> = [
  { id: "plain", label: "純字無框" },
  { id: "pill", label: "膠囊微光" },
  { id: "gilded", label: "古典金牌" },
  { id: "underline", label: "底線流光" },
  { id: "bar", label: "左側豎標" },
  { id: "ribbon", label: "斜切緞帶" },
  { id: "stamp", label: "實心方章" },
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

const TEXT_EFFECT_OPTIONS: Array<{
  id: string;
  label: string;
  anim: SlideTextAnimation;
  speed: SlideTypewriterSpeed;
}> = [
  { id: "instant", label: "即時顯示", anim: "none", speed: "instant" },
  { id: "tw-fast", label: "急促播報", anim: "typewriter", speed: "fast" },
  { id: "tw-normal", label: "標準打字", anim: "typewriter", speed: "normal" },
  { id: "tw-leisurely", label: "從容敘述", anim: "typewriter", speed: "leisurely" },
  { id: "tw-slow", label: "低語慢打", anim: "typewriter", speed: "slow" },
  { id: "tw-crawl", label: "極緩沉思", anim: "typewriter", speed: "crawl" },
  { id: "blurReveal", label: "柔霧浮現", anim: "blurReveal", speed: "instant" },
  { id: "floatUp", label: "字幕微升", anim: "floatUp", speed: "instant" },
  { id: "wipeLeft", label: "逐行掃描", anim: "wipeLeft", speed: "instant" },
  { id: "goldGlow", label: "聖光顯影", anim: "goldGlow", speed: "instant" },
  { id: "slamIn", label: "震撼彈入", anim: "slamIn", speed: "instant" },
  { id: "tremble", label: "恐懼顫抖", anim: "tremble", speed: "instant" },
  { id: "glitchText", label: "精神錯亂", anim: "glitchText", speed: "instant" },
  { id: "waveFloat", label: "幽影浮動", anim: "waveFloat", speed: "instant" },
];

const PORTRAIT_EFFECT_CYCLE: Array<{ id: SlidePortraitEffect; label: string }> = [
  { id: "normal", label: "原色" },
  { id: "silhouette", label: "黑影" },
  { id: "ghost", label: "靈體" },
  { id: "stone", label: "石雕" },
  { id: "holy", label: "聖光" },
  { id: "crimsonAura", label: "紅壓" },
];

const PORTRAIT_EMOTION_OPTIONS: Array<{ id: SlidePortraitEmotion; label: string }> = [
  { id: "none", label: "無動態" },
  { id: "rise", label: "緩慢浮現" },
  { id: "bounce", label: "輕微彈跳" },
  { id: "tremble", label: "受驚震動" },
  { id: "leanIn", label: "氣勢前傾" },
  { id: "slump", label: "失落低沉" },
  { id: "breathe", label: "緩慢呼吸" },
];
const PORTRAIT_SIZE_OPTIONS: Array<{ id: SlidePortraitSize; label: string }> = [
  { id: "xs", label: "精巧 26%" },
  { id: "sm", label: "適中 38%" },
  { id: "md", label: "標準 50%" },
  { id: "lg", label: "大型 62%" },
];

const PORTRAIT_SCALE_CYCLE: Array<{ id: SlidePortraitScale; label: string }> = [
  { id: "sm", label: "小" },
  { id: "md", label: "中" },
  { id: "lg", label: "大" },
  { id: "xl", label: "巨" },
];
function playChapterPageAudio(sound?: ChapterPageSound) {
  if (sound === "none") return;
  if (sound === "click") playClickSound();
  else if (sound === "turn") playTurnSound();
  else playSwitchSound();
}

function createBlankSlide(chapterSettings?: ChapterGlobalSettings): SlideEntry {
  const s = chapterSettings || resolveChapterSettings(null);
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    imageUrl: "",
    title: "",
    subtitle: "",
    caption: "",
    layout: "vn",
    leftPortraitUrl: "",
    centerPortraitUrl: "",
    rightPortraitUrl: "",
    leftPortraitEffect: "normal",
    centerPortraitEffect: "normal",
    rightPortraitEffect: "normal",
    portraitEmotion: "rise",
    activeSpeakerSide: "left",
    speakerColor: "#bb99ff",
    transition: s.defaultTransition,
    cameraMotion: s.defaultCameraMotion,
    filter: s.defaultFilter,
    mistLayer: s.defaultMistLayer,
    particles: s.defaultParticles,
    frameOverlay: s.defaultFrameOverlay,
    impact: "none",
    boxStyle: s.defaultBoxStyle,
    nameplateStyle: s.defaultNameplateStyle,
    fontStyle: s.defaultFontStyle,
    textAnimation: s.defaultTextAnimation,
    typewriterSpeed: s.defaultTypewriterSpeed,
    textSize: s.defaultTextSize,
    textAlign: s.defaultTextAlign,
    paperTheme: "parchment",
    dmNote: "",
    portraitSize: s.defaultPortraitSize,
    leftPortraitScale: "md",
    centerPortraitScale: "md",
    rightPortraitScale: "md",
  };
}
function createBlankChapter(index: number): SlideshowChapter {
  const settings = resolveChapterSettings(null);
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    title: `第 ${index} 章節`,
    slides: [createBlankSlide(settings)],
    unlocked: false,
    updatedAt: Date.now(),
    settings,
  };
}

interface ScenePortraitOption {
  id: string;
  name: string;
  url: string;
}

type VisualDrawerKey = "preset" | "motion" | "atmosphere" | "typography" | "stage";

export function SlideshowModal() {
  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get("mode") || "auto";

  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [myPlayerId, setMyPlayerId] = useState<string>("");
  const [partyPlayers, setPartyPlayers] = useState<Player[]>([]);
  const [scenePortraits, setScenePortraits] = useState<ScenePortraitOption[]>([]);
  const [chapters, setChapters] = useState<SlideshowChapter[]>([]);
  const [castPresets, setCastPresets] = useState<CastPreset[]>([]);
  const [customStylePresets, setCustomStylePresets] = useState<SceneStylePreset[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [editorSubTab, setEditorSubTab] = useState<"content" | "visual">("content");
  const [openDrawer, setOpenDrawer] = useState<VisualDrawerKey | null>("preset");

  const [viewMode, setViewMode] = useState<"workshop" | "theater">(
    initialMode === "live" || initialMode === "replay" ? "theater" : "workshop"
  );
  const [liveChapter, setLiveChapter] = useState<SlideshowChapter | null>(null);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState<boolean>(false);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState<boolean>(false);
  const [isPlayerLockedLive, setIsPlayerLockedLive] = useState<boolean>(initialMode === "live");
  const [targetAll, setTargetAll] = useState<boolean>(true);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [pausedPlayerIds, setPausedPlayerIds] = useState<string[]>([]);
  const pausedPlayerIdsRef = useRef<string[]>([]);
  useEffect(() => {
    pausedPlayerIdsRef.current = pausedPlayerIds;
  }, [pausedPlayerIds]);
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);
  const [confirmDeleteSlideId, setConfirmDeleteSlideId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Theater drawers and custom chapter dropdown
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [chapterMenuOpen, setChapterMenuOpen] = useState<boolean>(false);

  // Utility overlays
  const [globalSettingsOpen, setGlobalSettingsOpen] = useState<boolean>(false);
  const [applyAllModalOpen, setApplyAllModalOpen] = useState<boolean>(false);
  const [applyTargetRange, setApplyTargetRange] = useState<"all" | "fromHere">("all");
  const [applyAllScopes, setApplyAllScopes] = useState({
    atmosphere: true,
    typography: true,
    camera: true,
    background: false,
    portraits: false,
  });
  const [scriptModalOpen, setScriptModalOpen] = useState<boolean>(false);
  const [scriptDraft, setScriptDraft] = useState<string>("");
  const [customPackNameDraft, setCustomPackNameDraft] = useState<string>("");

  // Drag reorder state
  const [draggedSlideIdx, setDraggedSlideIdx] = useState<number | null>(null);
  const [dragOverSlideIdx, setDragOverSlideIdx] = useState<number | null>(null);

  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const leftPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const centerPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const rightPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const chapterImportRef = useRef<HTMLInputElement | null>(null);
  const captionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const liveChapterRef = useRef<SlideshowChapter | null>(null);

  useEffect(() => {
    liveChapterRef.current = liveChapter;
  }, [liveChapter]);

  // Send local heartbeat while player is locked in live broadcast so background restores accidental dismissal
  useEffect(() => {
    if (role !== "PLAYER" || !isPlayerLockedLive) return;
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(THEATER_LOCK_CHANNEL_NAME);
    } catch {
      return;
    }

    const ping = () => channel?.postMessage({ type: "HEARTBEAT", mode: "slideshow" });
    ping();
    const timer = window.setInterval(ping, 700);

    const onUnload = () => {
      channel?.postMessage({ type: "CLOSED", mode: "slideshow" });
    };
    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onUnload);
      window.removeEventListener("beforeunload", onUnload);
      channel?.close();
    };
  }, [role, isPlayerLockedLive]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2200);
  };

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      const [r, pid, players, sceneItems, roomMeta] = await Promise.all([
        OBR.player.getRole(),
        OBR.player.getId(),
        OBR.party.getPlayers(),
        OBR.scene.items.getItems(),
        OBR.room.getMetadata(),
      ]);
      if (!mounted) return;
      setRole(r);
      setMyPlayerId(pid);
      setPartyPlayers(players);

      if (r === "GM") {
        OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      }
      const beacon = parseLiveTheaterBeacon(roomMeta);
      if (beacon && beacon.mode === "slideshow" && beacon.active) {
        setPausedPlayerIds(beacon.pausedPlayerIds || []);
        if (r === "GM") {
          const isAll = beacon.targetPlayerIds.includes("ALL");
          setTargetAll(isAll);
          if (!isAll) setSelectedPlayerIds(beacon.targetPlayerIds);
        }
      }

      const portraits: ScenePortraitOption[] = [];
      for (const item of sceneItems) {
        if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
        const meta = (item.metadata || {}) as Record<string, any>;
        if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
        portraits.push({
          id: item.id,
          name: (item as any).text?.plainText || item.name || "角色",
          url: item.image.url,
        });
      }
      setScenePortraits(portraits);

      const [loaded, loadedCast, loadedCustomStyles] = await Promise.all([
        loadChaptersFromIDB(r === "GM"),
        r === "GM" ? loadCastPresetsFromIDB() : Promise.resolve([]),
        r === "GM" ? loadCustomStylePresetsFromIDB() : Promise.resolve([]),
      ]);
      if (!mounted) return;
      const visibleLoaded = r === "GM" ? loaded : loaded.filter((c) => c.unlocked);
      setChapters(visibleLoaded);
      setCastPresets(loadedCast);
      setCustomStylePresets(loadedCustomStyles);
      if (visibleLoaded.length > 0) setSelectedChapterId(visibleLoaded[0].id);

      if (initialMode === "live") {
        const live = loadLiveSession();
        if (live) {
          setLiveChapter(live.chapter);
          setActiveSlideIdx(live.slideIndex);
          setViewMode("theater");
          setIsLiveBroadcasting(r === "GM");
          setIsPlayerLockedLive(r === "PLAYER");
        } else if (r === "GM" && beacon && beacon.mode === "slideshow" && beacon.chapterId) {
          const matched = visibleLoaded.find((c) => c.id === beacon.chapterId);
          if (matched) {
            setLiveChapter(matched);
            setActiveSlideIdx(beacon.slideIndex || 0);
            setViewMode("theater");
            setIsLiveBroadcasting(true);
            setIsPlayerLockedLive(false);
          }
        } else if (r === "PLAYER") {
          setViewMode("theater");
          setIsPlayerLockedLive(true);
          sendSlideshowBroadcast({
            type: "SLIDESHOW_REQUEST_LIVE_STATE",
            requesterId: pid,
          }).catch(() => {});
        }
      } else if (r === "PLAYER") {
        setViewMode("theater");
        setIsPlayerLockedLive(false);
        if (visibleLoaded.length > 0) {
          setLiveChapter(visibleLoaded[0]);
          setActiveSlideIdx(0);
        }
      }
    };
    boot();

    const unsubParty = OBR.party.onChange((players) => setPartyPlayers(players));
    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      const b = parseLiveTheaterBeacon(meta);
      if (b && b.mode === "slideshow" && b.active) {
        setPausedPlayerIds(b.pausedPlayerIds || []);
      } else {
        setPausedPlayerIds([]);
      }
    });
    const unsubBroadcast = subscribeSlideshowBroadcast((payload) => {
      if (!payload || !payload.type) return;
      if (payload.type === "SLIDESHOW_SYNC_LIBRARY" && Array.isArray(payload.chapters)) {
        OBR.player.getRole().then((currentRole) => {
          if (currentRole === "GM") return;
          const publicOnly = (payload.chapters as SlideshowChapter[]).filter((c) => c.unlocked);
          setChapters(publicOnly);
        });
        return;
      }
      if (payload.type === "SLIDESHOW_PRESENT" && payload.chapter) {
        const idx = Number(payload.slideIndex) || 0;
        const chSettings = resolveChapterSettings(payload.chapter);
        playChapterPageAudio(chSettings.pageSound);
        setLiveChapter(payload.chapter);
        setActiveSlideIdx(idx);
        setViewMode("theater");
        setDrawerOpen(false);
        setChapterMenuOpen(false);
        setIsPlayerLockedLive(true);
      } else if (payload.type === "SLIDESHOW_SYNC_PAGE") {
        const idx = Number(payload.slideIndex) || 0;
        const chSettings = resolveChapterSettings(liveChapterRef.current);
        playChapterPageAudio(chSettings.pageSound);
        setActiveSlideIdx(idx);
      } else if (payload.type === "SLIDESHOW_CLOSE") {
        setIsLiveBroadcasting(false);
        setIsPlayerLockedLive(false);
        OBR.player.getRole().then((currentRole) => {
          if (currentRole === "GM") setViewMode("workshop");
          else OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
        });
      }
    });

    return () => {
      mounted = false;
      unsubParty();
      unsubRoom();
      unsubBroadcast();
    };
  }, [initialMode]);

  const activeChapter =
    chapters.find((c) => c.id === selectedChapterId) || chapters[0] || null;
  const chapterSettings = resolveChapterSettings(activeChapter);

  // Collect unique background images already used in the active chapter for one-click reuse
  const usedChapterBackgrounds = useMemo(() => {
    if (!activeChapter) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const s of activeChapter.slides) {
      if (s.imageUrl && !seen.has(s.imageUrl)) {
        seen.add(s.imageUrl);
        list.push(s.imageUrl);
      }
    }
    return list;
  }, [activeChapter]);

  const syncPublicLibraryToPlayers = async (nextChapters: SlideshowChapter[]) => {
    if (role !== "GM") return;
    const publicOnly = nextChapters.filter((c) => c.unlocked);
    await sendSlideshowBroadcast({
      type: "SLIDESHOW_SYNC_LIBRARY",
      chapters: publicOnly,
    });
  };

  const commitChapters = (next: SlideshowChapter[], syncPlayers = false) => {
    setChapters(next);
    saveChaptersToIDB(role === "GM", next);
    if (syncPlayers) {
      syncPublicLibraryToPlayers(next);
    }
  };

  const updateActiveChapter = (updater: (ch: SlideshowChapter) => SlideshowChapter) => {
    if (!activeChapter) return;
    const next = chapters.map((c) =>
      c.id === activeChapter.id ? { ...updater(c), updatedAt: Date.now() } : c
    );
    commitChapters(next, false);
  };

  const updateChapterSettings = (patch: Partial<ChapterGlobalSettings>) => {
    updateActiveChapter((ch) => ({
      ...ch,
      settings: { ...resolveChapterSettings(ch), ...patch },
    }));
  };

  const updateSlideField = (slideId: string, patch: Partial<SlideEntry>) => {
    updateActiveChapter((ch) => ({
      ...ch,
      slides: ch.slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
    }));
  };

  // Save current slide visual combination as a reusable personal style pack
  const handleSaveCustomStylePack = () => {
    if (!activeChapter) return;
    const cur = activeChapter.slides[activeSlideIdx];
    const trimmed = customPackNameDraft.trim();
    if (!cur || !trimmed) {
      showToast("請先輸入自訂風格名稱");
      return;
    }
    playClickSound();
    const pack: SceneStylePreset = {
      id: `custom-${Date.now().toString(36)}`,
      label: trimmed,
      accent: cur.speakerColor || "#bb99ff",
      isCustom: true,
      patch: {
        filter: cur.filter || "none",
        mistLayer: cur.mistLayer || "none",
        particles: cur.particles || "none",
        frameOverlay: cur.frameOverlay || "none",
        boxStyle: cur.boxStyle || "gradient",
        nameplateStyle: cur.nameplateStyle || "pill",
        fontStyle: cur.fontStyle || "sans",
        textAnimation: cur.textAnimation || "none",
        typewriterSpeed: cur.typewriterSpeed || "instant",
        transition: cur.transition || "fade",
        cameraMotion: cur.cameraMotion || "none",
        impact: cur.impact || "none",
      },
    };
    const next = [...customStylePresets.filter((p) => p.label !== trimmed), pack];
    setCustomStylePresets(next);
    saveCustomStylePresetsToIDB(next);
    setCustomPackNameDraft("");
    showToast(`已收藏個人風格包：${trimmed}`);
  };

  const handleDeleteCustomStylePack = (id: string) => {
    playClickSound();
    const next = customStylePresets.filter((p) => p.id !== id);
    setCustomStylePresets(next);
    saveCustomStylePresetsToIDB(next);
  };

  // Apply selected visual properties to entire chapter or from current slide onward
  const handleExecuteApplyToAll = () => {
    if (!activeChapter) return;
    const cur = activeChapter.slides[activeSlideIdx];
    if (!cur) return;
    playClickSound();

    const patch: Partial<SlideEntry> = {};
    if (applyAllScopes.atmosphere) {
      patch.filter = cur.filter || "none";
      patch.mistLayer = cur.mistLayer || "none";
      patch.particles = cur.particles || "none";
      patch.frameOverlay = cur.frameOverlay || "none";
    }
    if (applyAllScopes.typography) {
      patch.boxStyle = cur.boxStyle || "gradient";
      patch.nameplateStyle = cur.nameplateStyle || "pill";
      patch.fontStyle = cur.fontStyle || "sans";
      patch.textAnimation = cur.textAnimation || "none";
      patch.typewriterSpeed = cur.typewriterSpeed || "instant";
      patch.textSize = cur.textSize || "md";
      patch.textAlign = cur.textAlign || "left";
      patch.paperTheme = cur.paperTheme || "parchment";
    }
    if (applyAllScopes.camera) {
      patch.transition = cur.transition || "fade";
      patch.cameraMotion = cur.cameraMotion || "none";
      patch.portraitEmotion = cur.portraitEmotion || "rise";
    }
    if (applyAllScopes.background) {
      patch.imageUrl = cur.imageUrl;
    }
    if (applyAllScopes.portraits) {
      patch.leftPortraitUrl = cur.leftPortraitUrl || "";
      patch.centerPortraitUrl = cur.centerPortraitUrl || "";
      patch.rightPortraitUrl = cur.rightPortraitUrl || "";
      patch.leftPortraitEffect = cur.leftPortraitEffect || "normal";
      patch.centerPortraitEffect = cur.centerPortraitEffect || "normal";
      patch.rightPortraitEffect = cur.rightPortraitEffect || "normal";
      patch.leftPortraitFlip = Boolean(cur.leftPortraitFlip);
      patch.centerPortraitFlip = Boolean(cur.centerPortraitFlip);
      patch.rightPortraitFlip = Boolean(cur.rightPortraitFlip);
      patch.portraitSize = cur.portraitSize || "sm";
      patch.leftPortraitScale = cur.leftPortraitScale || "md";
      patch.centerPortraitScale = cur.centerPortraitScale || "md";
      patch.rightPortraitScale = cur.rightPortraitScale || "md";
    }

    let affectedCount = 0;
    updateActiveChapter((ch) => ({
      ...ch,
      settings:
        applyTargetRange === "all"
          ? {
              ...resolveChapterSettings(ch),
              ...(applyAllScopes.atmosphere
                ? {
                    defaultFilter: patch.filter,
                    defaultMistLayer: patch.mistLayer,
                    defaultParticles: patch.particles,
                    defaultFrameOverlay: patch.frameOverlay,
                  }
                : {}),
              ...(applyAllScopes.typography
                ? {
                    defaultBoxStyle: patch.boxStyle,
                    defaultNameplateStyle: patch.nameplateStyle,
                    defaultFontStyle: patch.fontStyle,
                    defaultTextAnimation: patch.textAnimation,
                    defaultTypewriterSpeed: patch.typewriterSpeed,
                    defaultTextSize: patch.textSize,
                    defaultTextAlign: patch.textAlign,
                  }
                : {}),
              ...(applyAllScopes.camera
                ? { defaultTransition: patch.transition, defaultCameraMotion: patch.cameraMotion }
                : {}),
            }
          : ch.settings,
      slides: ch.slides.map((s, idx) => {
        if (applyTargetRange === "fromHere" && idx < activeSlideIdx) return s;
        affectedCount += 1;
        return { ...s, ...patch };
      }),
    }));
    setApplyAllModalOpen(false);
    showToast(`已套用樣式至 ${affectedCount} 頁分鏡`);
  };

  const handleApplyGlobalDefaultsToAll = () => {
    if (!activeChapter) return;
    playClickSound();
    const s = resolveChapterSettings(activeChapter);
    updateActiveChapter((ch) => ({
      ...ch,
      slides: ch.slides.map((slide) => ({
        ...slide,
        boxStyle: s.defaultBoxStyle,
        nameplateStyle: s.defaultNameplateStyle,
        fontStyle: s.defaultFontStyle,
        textAnimation: s.defaultTextAnimation,
        typewriterSpeed: s.defaultTypewriterSpeed,
        textSize: s.defaultTextSize,
        textAlign: s.defaultTextAlign,
        transition: s.defaultTransition,
        cameraMotion: s.defaultCameraMotion,
        filter: s.defaultFilter,
        mistLayer: s.defaultMistLayer,
        particles: s.defaultParticles,
        frameOverlay: s.defaultFrameOverlay,
        portraitSize: s.defaultPortraitSize,
      })),
    }));
    setGlobalSettingsOpen(false);
    showToast(`已將章節預設全套用至全部 ${activeChapter.slides.length} 頁`);
  };

  const handleToggleChapterPublic = (chapterId: string) => {
    if (role !== "GM") return;
    playClickSound();
    const target = chapters.find((c) => c.id === chapterId);
    if (!target) return;
    const nextUnlocked = !target.unlocked;
    const next = chapters.map((c) =>
      c.id === chapterId ? { ...c, unlocked: nextUnlocked, updatedAt: Date.now() } : c
    );
    commitChapters(next, true);
    showToast(nextUnlocked ? `已公開「${target.title}」供玩家回顧` : `已隱藏「${target.title}」`);
  };

  const handleCreateChapter = () => {
    playClickSound();
    const created = createBlankChapter(chapters.length + 1);
    commitChapters([...chapters, created], false);
    setSelectedChapterId(created.id);
    setActiveSlideIdx(0);
  };

  const handleDeleteChapter = (id: string) => {
    playClickSound();
    if (confirmDeleteChapterId !== id) {
      setConfirmDeleteChapterId(id);
      window.setTimeout(() => setConfirmDeleteChapterId((p) => (p === id ? null : p)), 2800);
      return;
    }
    setConfirmDeleteChapterId(null);
    const wasPublic = Boolean(chapters.find((c) => c.id === id)?.unlocked);
    const next = chapters.filter((c) => c.id !== id);
    commitChapters(next, wasPublic);
    if (selectedChapterId === id) {
      setSelectedChapterId(next[0]?.id || "");
      setActiveSlideIdx(0);
    }
  };

  const handleExportChapter = (chapter: SlideshowChapter) => {
    playClickSound();
    const blob = new Blob([JSON.stringify(chapter, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${chapter.title || "chapter"}_slideshow.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`已匯出章節「${chapter.title}」`);
  };

  const handleImportChapterFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        let imported: SlideshowChapter[] = [];
        if (Array.isArray(parsed)) {
          imported = parsed.filter((c) => c && Array.isArray(c.slides));
        } else if (parsed && Array.isArray(parsed.slideshowChapters)) {
          imported = parsed.slideshowChapters.filter((c: any) => c && Array.isArray(c.slides));
        } else if (parsed && Array.isArray(parsed.slides)) {
          imported = [parsed as SlideshowChapter];
        }
        if (imported.length === 0) {
          showToast("找不到有效的幻燈片章節格式");
          return;
        }
        const byId = new Map(chapters.map((c) => [c.id, c]));
        for (const ch of imported) {
          const safeId = ch.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
          byId.set(safeId, { ...ch, id: safeId, updatedAt: Date.now() });
        }
        const next = Array.from(byId.values());
        commitChapters(next, false);
        setSelectedChapterId(imported[0].id || next[next.length - 1].id);
        setActiveSlideIdx(0);
        showToast(`已匯入 ${imported.length} 個章節`);
      } catch {
        showToast("JSON 格式無效");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleContinueDialogue = () => {
    if (!activeChapter) return;
    const cur = activeChapter.slides[activeSlideIdx];
    if (!cur) return;
    playClickSound();

    const nextSide =
      cur.leftPortraitUrl && cur.rightPortraitUrl
        ? cur.activeSpeakerSide === "left"
          ? "right"
          : "left"
        : cur.activeSpeakerSide || "left";

    const nextSlide: SlideEntry = {
      ...cur,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      caption: "",
      dmNote: "",
      impact: "none",
      activeSpeakerSide: nextSide,
      title: cur.leftPortraitUrl && cur.rightPortraitUrl ? "" : cur.title,
    };

    const nextSlides = [...activeChapter.slides];
    nextSlides.splice(activeSlideIdx + 1, 0, nextSlide);
    updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
    setActiveSlideIdx(activeSlideIdx + 1);
    setEditorSubTab("content");

    window.setTimeout(() => {
      captionTextareaRef.current?.focus();
    }, 40);
  };

  // Upgraded script parser supporting multi-layout directives and dialogue lines
  const handleBatchGenerateFromScript = () => {
    if (!activeChapter || !scriptDraft.trim()) return;
    const cur = activeChapter.slides[activeSlideIdx] || createBlankSlide(chapterSettings);
    const lines = scriptDraft
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    playClickSound();
    let currentLeft = cur.leftPortraitUrl || "";
    let currentRight = cur.rightPortraitUrl || "";
    let lastSpeaker = "";
    let lastSide: "left" | "right" = cur.activeSpeakerSide === "right" ? "right" : "left";

    const generated: SlideEntry[] = lines.map((line, i) => {
      const directive = line.match(/^\[(電影|文書|宣告|特寫)[:：]\s*(.+)\]$/);
      if (directive) {
        const tag = directive[1];
        const parts = directive[2].split("|").map((p) => p.trim());
        const layoutMap: Record<string, SlideLayout> = {
          電影: "cinematic",
          文書: "letter",
          宣告: "banner",
          特寫: "cg",
        };
        return {
          ...cur,
          id: `${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          layout: layoutMap[tag] || "cinematic",
          title: parts[0] || "",
          subtitle: parts[1] || "",
          caption: parts[2] || "",
          impact: "none",
          dmNote: "",
        };
      }

      const match = line.match(/^([^:：]{1,18})[:：]\s*(.+)$/);
      let speakerName = "";
      let speech = line;

      if (match) {
        speakerName = match[1].trim();
        speech = match[2].trim();
      }

      const isNarration = !speakerName || speakerName === "旁白" || speakerName === "敘述";
      let speakerColor = cur.speakerColor || "#bb99ff";
      let side: "left" | "right" | "none" = "none";

      if (!isNarration) {
        if (lastSpeaker && speakerName !== lastSpeaker) {
          lastSide = lastSide === "left" ? "right" : "left";
        }
        side = lastSide;
        lastSpeaker = speakerName;

        const preset = castPresets.find((c) => c.name === speakerName);
        if (preset) {
          speakerColor = preset.color;
          if (preset.portraitUrl) {
            if (side === "left") currentLeft = preset.portraitUrl;
            else currentRight = preset.portraitUrl;
          }
        }
      }

      return {
        ...cur,
        id: `${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        layout: "vn",
        title: isNarration ? "" : speakerName,
        caption: speech,
        leftPortraitUrl: currentLeft,
        rightPortraitUrl: currentRight,
        activeSpeakerSide: side,
        speakerColor,
        impact: "none",
        dmNote: "",
      };
    });

    const nextSlides = [...activeChapter.slides];
    nextSlides.splice(activeSlideIdx + 1, 0, ...generated);
    updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
    setActiveSlideIdx(activeSlideIdx + 1);
    setScriptDraft("");
    setScriptModalOpen(false);
    showToast(`已批次建立 ${generated.length} 頁分鏡`);
  };

  const handleSaveCurrentToCast = () => {
    if (!activeChapter) return;
    const cur = activeChapter.slides[activeSlideIdx];
    const name = cur?.title?.trim();
    if (!cur || !name) {
      showToast("請先輸入說話者名稱再存入名冊");
      return;
    }
    playClickSound();
    const portrait =
      cur.activeSpeakerSide === "right"
        ? cur.rightPortraitUrl || cur.leftPortraitUrl || cur.centerPortraitUrl || ""
        : cur.activeSpeakerSide === "center"
        ? cur.centerPortraitUrl || cur.leftPortraitUrl || ""
        : cur.leftPortraitUrl || cur.centerPortraitUrl || cur.rightPortraitUrl || "";
    const color = cur.speakerColor || "#bb99ff";

    const existing = castPresets.find((c) => c.name === name);
    const nextCast = existing
      ? castPresets.map((c) => (c.name === name ? { ...c, portraitUrl: portrait, color } : c))
      : [...castPresets, { id: Date.now().toString(36), name, portraitUrl: portrait, color }];
    setCastPresets(nextCast);
    saveCastPresetsToIDB(nextCast);
    showToast(`已將「${name}」存入常用角色名冊`);
  };

  const handleApplyCastToSide = (preset: CastPreset, side: "left" | "center" | "right") => {
    if (!activeChapter) return;
    const cur = activeChapter.slides[activeSlideIdx];
    if (!cur) return;
    playClickSound();
    const patch: Partial<SlideEntry> = {
      title: preset.name,
      speakerColor: preset.color,
      activeSpeakerSide: side,
    };
    if (preset.portraitUrl) {
      if (side === "right") patch.rightPortraitUrl = preset.portraitUrl;
      else if (side === "center") patch.centerPortraitUrl = preset.portraitUrl;
      else patch.leftPortraitUrl = preset.portraitUrl;
    }
    updateSlideField(cur.id, patch);
  };

  const handleDeleteCastPreset = (id: string) => {
    playClickSound();
    const nextCast = castPresets.filter((c) => c.id !== id);
    setCastPresets(nextCast);
    saveCastPresetsToIDB(nextCast);
  };

  const handleDuplicateSlide = (idx: number) => {
    if (!activeChapter) return;
    playClickSound();
    const source = activeChapter.slides[idx];
    if (!source) return;
    const copy: SlideEntry = {
      ...source,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    };
    const nextSlides = [...activeChapter.slides];
    nextSlides.splice(idx + 1, 0, copy);
    updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
    setActiveSlideIdx(idx + 1);
  };

  const handleDeleteSlide = (slideId: string, idx: number) => {
    if (!activeChapter || activeChapter.slides.length <= 1) return;
    playClickSound();
    if (confirmDeleteSlideId !== slideId) {
      setConfirmDeleteSlideId(slideId);
      window.setTimeout(() => setConfirmDeleteSlideId((p) => (p === slideId ? null : p)), 2800);
      return;
    }
    setConfirmDeleteSlideId(null);
    const nextSlides = activeChapter.slides.filter((s) => s.id !== slideId);
    updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
    setActiveSlideIdx(Math.max(0, Math.min(idx, nextSlides.length - 1)));
  };

  const handleReorderSlide = (fromIdx: number, toIdx: number) => {
    if (!activeChapter || fromIdx === toIdx) return;
    playClickSound();
    const nextSlides = [...activeChapter.slides];
    const [moved] = nextSlides.splice(fromIdx, 1);
    nextSlides.splice(toIdx, 0, moved);
    updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
    setActiveSlideIdx(toIdx);
  };

  const handlePickGallery = async (
    slideId: string,
    field: "imageUrl" | "leftPortraitUrl" | "centerPortraitUrl" | "rightPortraitUrl"
  ) => {
    playClickSound();
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        updateSlideField(slideId, { [field]: (assets[0] as any).image.url });
      }
    } catch {
      // Cancelled asset picker
    }
  };

  const handleLocalUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "imageUrl" | "leftPortraitUrl" | "centerPortraitUrl" | "rightPortraitUrl"
  ) => {
    const file = e.target.files?.[0];
    if (!file || !activeChapter) return;
    const curSlide = activeChapter.slides[activeSlideIdx];
    if (!curSlide) return;
    try {
      const maxDim = field === "imageUrl" ? 1120 : 640;
      const compressed = await compressSlideImage(file, maxDim, 0.8);
      updateSlideField(curSlide.id, { [field]: compressed });
    } catch {
      showToast("圖片壓縮失敗");
    } finally {
      e.target.value = "";
    }
  };

  const handleBroadcastPresent = async (chapter: SlideshowChapter) => {
    if (chapter.slides.length === 0 || isSendingBroadcast) return;
    const targets = targetAll ? ["ALL"] : selectedPlayerIds;
    if (!targetAll && targets.length === 0) {
      showToast("請至少勾選一位目標玩家");
      return;
    }

    setIsSendingBroadcast(true);
    try {
      playChapterPageAudio(resolveChapterSettings(chapter).pageSound);
      saveLiveSession({
        chapter,
        slideIndex: 0,
        targetPlayerIds: targets,
        presenterId: myPlayerId,
      });

      await setLiveTheaterBeacon({
        active: true,
        mode: "slideshow",
        targetPlayerIds: targets,
        pausedPlayerIds: [],
        chapterId: chapter.id,
        slideIndex: 0,
        updatedAt: Date.now(),
      });

      await sendSlideshowBroadcast({
        type: "SLIDESHOW_PRESENT",
        chapter,
        slideIndex: 0,
        targetPlayerIds: targets,
      });

      setLiveChapter(chapter);
      setActiveSlideIdx(0);
      setIsLiveBroadcasting(true);
      setPausedPlayerIds([]);
      setDrawerOpen(false);
      setViewMode("theater");
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const handleJumpTheaterSlide = async (targetIdx: number) => {
    const ch = liveChapter;
    if (!ch) return;
    if (role === "PLAYER" && isPlayerLockedLive) return;
    const safeIdx = Math.max(0, Math.min(ch.slides.length - 1, targetIdx));
    if (safeIdx === activeSlideIdx) {
      setDrawerOpen(false);
      return;
    }

    playChapterPageAudio(resolveChapterSettings(ch).pageSound);
    setActiveSlideIdx(safeIdx);
    setDrawerOpen(false);

    if (role === "GM" && isLiveBroadcasting) {
      const targets = targetAll ? ["ALL"] : selectedPlayerIds;
      saveLiveSession({
        chapter: ch,
        slideIndex: safeIdx,
        targetPlayerIds: targets,
        presenterId: myPlayerId,
      });
      await setLiveTheaterBeacon({
        active: true,
        mode: "slideshow",
        targetPlayerIds: targets,
        pausedPlayerIds: pausedPlayerIdsRef.current,
        chapterId: ch.id,
        slideIndex: safeIdx,
        updatedAt: Date.now(),
      });
      await sendSlideshowBroadcast({
        type: "SLIDESHOW_SYNC_PAGE",
        chapterId: ch.id,
        slideIndex: safeIdx,
        targetPlayerIds: targets,
      });
    }
  };

  const handleStepTheaterSlide = (delta: -1 | 1) => {
    handleJumpTheaterSlide(activeSlideIdx + delta);
  };

  const handleEndLiveForAll = async () => {
    playClickSound();
    setIsLiveBroadcasting(false);
    setPausedPlayerIds([]);
    setDrawerOpen(false);
    saveLiveSession(null);
    OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
    await setLiveTheaterBeacon(null);
    await sendSlideshowBroadcast({
      type: "SLIDESHOW_CLOSE",
      targetPlayerIds: targetAll ? ["ALL"] : selectedPlayerIds,
    });
    if (role === "GM") setViewMode("workshop");
    else OBR.modal.close(SLIDESHOW_MODAL_ID);
  };

  // Let GM temporarily step out while keeping players locked in slideshow broadcast
  const handleTemporaryLeaveSlideshow = async () => {
    if (role !== "GM" || !isLiveBroadcasting || !liveChapter) return;
    playClickSound();
    const targets = targetAll ? ["ALL"] : selectedPlayerIds;
    saveLiveSession({
      chapter: liveChapter,
      slideIndex: activeSlideIdx,
      targetPlayerIds: targets,
      presenterId: myPlayerId,
    });
    await openTheaterReturnBar("gm", "slideshow");
    OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
  };

  const handleTogglePauseSlidePlayer = async (playerId: string, playerName: string) => {
    if (!isLiveBroadcasting || !liveChapter) return;
    playClickSound();
    const cur = pausedPlayerIdsRef.current;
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
      mode: "slideshow",
      targetPlayerIds: targetAll ? ["ALL"] : selectedPlayerIds,
      pausedPlayerIds: nextPaused,
      chapterId: liveChapter.id,
      slideIndex: activeSlideIdx,
      updatedAt: Date.now(),
    });
    showToast(nextPaused.includes(playerId) ? `已暫時放行 ${playerName}` : `已召回 ${playerName}`);
  };

  const handleSetPauseAllSlidePlayers = async (pauseAll: boolean) => {
    if (!isLiveBroadcasting || !liveChapter) return;
    playClickSound();
    const nextPaused = pauseAll ? ["ALL"] : [];
    setPausedPlayerIds(nextPaused);
    await setLiveTheaterBeacon({
      active: true,
      mode: "slideshow",
      targetPlayerIds: targetAll ? ["ALL"] : selectedPlayerIds,
      pausedPlayerIds: nextPaused,
      chapterId: liveChapter.id,
      slideIndex: activeSlideIdx,
      updatedAt: Date.now(),
    });
    showToast(pauseAll ? "已暫時放行全體玩家" : "已召回全體玩家");
  };

  useEffect(() => {
    if (viewMode !== "theater") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (role === "PLAYER" && isPlayerLockedLive) {
        if (e.key === "Escape") e.preventDefault();
        return;
      }
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        handleStepTheaterSlide(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleStepTheaterSlide(-1);
      } else if (e.key === "Escape") {
        if (drawerOpen) setDrawerOpen(false);
        else if (chapterMenuOpen) setChapterMenuOpen(false);
        else if (role === "GM" && !isLiveBroadcasting) setViewMode("workshop");
        else if (role === "PLAYER" && !isPlayerLockedLive) OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // THEATER PLAYBACK AND LOCKED ZERO-DISTRACTION PLAYER IMMERSION VIEW
  if (role !== "GM" || viewMode === "theater") {
    const viewingChapter = liveChapter || (role === "GM" ? activeChapter : chapters[0] || null);
    const currentSlide = viewingChapter?.slides[activeSlideIdx] || null;
    const isPlayerLiveImmersion = role === "PLAYER" && isPlayerLockedLive;
    const canNavigate = role === "GM" || !isPlayerLockedLive;

    return (
      <Box
        sx={{
          position: "relative",
          width: "100vw",
          height: "100vh",
          bgcolor: "#090b13",
          color: "#f8fafc",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {!viewingChapter || !currentSlide ? (
          <Box sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 14, color: "rgba(255,255,255,0.5)", fontWeight: "bold" }}>
              目前尚未有公開的劇情幻燈片
            </Typography>
          </Box>
        ) : (
          <Box
            sx={{
              position: "relative",
              width: isPlayerLiveImmersion ? "min(94vw, calc(92vh * 16 / 9))" : "100%",
              height: isPlayerLiveImmersion ? "min(92vh, calc(94vw * 9 / 16))" : "100%",
              borderRadius: isPlayerLiveImmersion ? 2.5 : 0,
              overflow: "hidden",
              boxShadow: isPlayerLiveImmersion ? "0 24px 70px rgba(0,0,0,0.8)" : "none",
              border: isPlayerLiveImmersion ? "1px solid rgba(187,153,255,0.22)" : "none",
            }}
          >
            <SlideStageCanvas slide={currentSlide} />
          </Box>
        )}

        {/* During live DM broadcast, players see pure stage with no close button or chrome */}
        {!isPlayerLiveImmersion && (
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              zIndex: 32,
              px: 2.5,
              py: 1.4,
              background: "linear-gradient(to bottom, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0) 100%)",
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0, flexShrink: 0 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 900, color: "rgba(255,255,255,0.9)", textShadow: "0 2px 6px rgba(0,0,0,0.8)" }} noWrap>
                {viewingChapter?.title || "劇情回顧"}
              </Typography>
              {isLiveBroadcasting && role === "GM" && (
                <Chip size="small" label="同步播映中" sx={{ height: 20, bgcolor: "rgba(244,63,94,0.85)", color: "white", fontSize: 10, fontWeight: "bold" }} />
              )}
            </Stack>

            {role === "GM" && isLiveBroadcasting && (
              <Stack direction="row" alignItems="center" spacing={0.6} sx={{ flex: 1, minWidth: 0, px: 1.5 }}>
                <Typography sx={{ fontSize: 10.5, fontWeight: "bold", color: "rgba(255,255,255,0.7)", flexShrink: 0 }}>
                  點名放行：
                </Typography>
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
                    py: 0.35,
                    scrollbarWidth: "thin",
                    scrollbarColor: "rgba(187,153,255,0.55) rgba(255,255,255,0.08)",
                    "&::-webkit-scrollbar": { height: 5 },
                    "&::-webkit-scrollbar-track": { bgcolor: "rgba(255,255,255,0.08)", borderRadius: 99 },
                    "&::-webkit-scrollbar-thumb": {
                      bgcolor: "rgba(187,153,255,0.5)",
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
                        onClick={() => handleTogglePauseSlidePlayer(p.id, p.name)}
                        sx={{
                          height: 22,
                          fontSize: 10,
                          fontWeight: "bold",
                          flexShrink: 0,
                          bgcolor: isPaused ? "rgba(251,191,36,0.28)" : "rgba(52,211,153,0.22)",
                          color: isPaused ? "#fbbf24" : "#34d399",
                          border: `1px solid ${isPaused ? "#fbbf24" : "rgba(52,211,153,0.48)"}`,
                        }}
                      />
                    );
                  })}
                </Box>
                {partyPlayers.length > 0 && (
                  <Button
                    size="small"
                    onClick={() => handleSetPauseAllSlidePlayers(!pausedPlayerIds.includes("ALL"))}
                    sx={{
                      minWidth: 0,
                      px: 1.05,
                      py: 0.18,
                      borderRadius: 99,
                      fontSize: 10,
                      fontWeight: 900,
                      flexShrink: 0,
                      whiteSpace: "nowrap",
                      bgcolor: pausedPlayerIds.length > 0 ? "rgba(187,153,255,0.25)" : "rgba(255,255,255,0.1)",
                      color: pausedPlayerIds.length > 0 ? "#e9d5ff" : "rgba(255,255,255,0.75)",
                    }}
                  >
                    {pausedPlayerIds.length > 0 ? "召回全員" : "全員暫離"}
                  </Button>
                )}
              </Stack>
            )}

            <Stack direction="row" alignItems="center" spacing={0.85} sx={{ flexShrink: 0 }}>
              {viewingChapter && viewingChapter.slides.length > 1 && (
                <Button
                  size="small"
                  startIcon={<ViewCarouselRoundedIcon sx={{ fontSize: 15 }} />}
                  onClick={() => {
                    playClickSound();
                    setDrawerOpen((p) => !p);
                    setChapterMenuOpen(false);
                  }}
                  sx={{
                    borderRadius: 99,
                    px: 1.5,
                    py: 0.35,
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: drawerOpen ? "#bb99ff" : "rgba(0,0,0,0.55)",
                    color: drawerOpen ? "#0f172a" : "white",
                    border: "1px solid rgba(255,255,255,0.2)",
                    backdropFilter: "blur(8px)",
                  }}
                >
                  頁面總覽
                </Button>
              )}

              {role === "PLAYER" && chapters.length > 1 && (
                <Box sx={{ position: "relative" }}>
                  <Button
                    size="small"
                    endIcon={<KeyboardArrowDownRoundedIcon sx={{ fontSize: 16 }} />}
                    onClick={() => {
                      playClickSound();
                      setChapterMenuOpen((p) => !p);
                      setDrawerOpen(false);
                    }}
                    sx={{
                      borderRadius: 99,
                      px: 1.6,
                      py: 0.35,
                      fontSize: 11.5,
                      fontWeight: "bold",
                      bgcolor: "rgba(18,22,36,0.78)",
                      color: "white",
                      border: "1px solid rgba(187,153,255,0.45)",
                      backdropFilter: "blur(10px)",
                      maxWidth: 180,
                    }}
                  >
                    <Typography sx={{ fontSize: 11.5, fontWeight: "bold" }} noWrap>
                      {viewingChapter?.title || "選擇章節"}
                    </Typography>
                  </Button>

                  {chapterMenuOpen && (
                    <Box
                      sx={{
                        position: "absolute",
                        top: "calc(100% + 8px)",
                        right: 0,
                        minWidth: 205,
                        maxHeight: 260,
                        overflowY: "auto",
                        p: 0.75,
                        borderRadius: 3,
                        bgcolor: "rgba(22,26,42,0.94)",
                        backdropFilter: "blur(14px)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        boxShadow: "0 18px 42px rgba(0,0,0,0.72)",
                        zIndex: 45,
                      }}
                    >
                      <Stack spacing={0.45}>
                        {chapters.map((ch) => {
                          const isSelected = viewingChapter?.id === ch.id;
                          return (
                            <Box
                              key={ch.id}
                              onClick={() => {
                                playChapterPageAudio(resolveChapterSettings(ch).pageSound);
                                setLiveChapter(ch);
                                setActiveSlideIdx(0);
                                setChapterMenuOpen(false);
                              }}
                              sx={{
                                px: 1.4,
                                py: 0.8,
                                borderRadius: 2,
                                cursor: "pointer",
                                bgcolor: isSelected ? "rgba(187,153,255,0.22)" : "transparent",
                                border: isSelected ? "1px solid rgba(187,153,255,0.6)" : "1px solid transparent",
                                "&:hover": { bgcolor: isSelected ? "rgba(187,153,255,0.28)" : "rgba(255,255,255,0.08)" },
                              }}
                            >
                              <Typography sx={{ fontSize: 12, fontWeight: isSelected ? 900 : 600, color: isSelected ? "#e9d5ff" : "white" }} noWrap>
                                {ch.title}
                              </Typography>
                            </Box>
                          );
                        })}
                      </Stack>
                    </Box>
                  )}
                </Box>
              )}

              {role === "GM" && isLiveBroadcasting && (
                <>
                  <Button
                    size="small"
                    startIcon={<ExitToAppRoundedIcon sx={{ fontSize: 14 }} />}
                    onClick={handleTemporaryLeaveSlideshow}
                    sx={{
                      borderRadius: 99,
                      px: 1.4,
                      py: 0.35,
                      fontSize: 11,
                      fontWeight: 900,
                      whiteSpace: "nowrap",
                      bgcolor: "rgba(251,191,36,0.24)",
                      color: "#fbbf24",
                      border: "1px solid rgba(251,191,36,0.48)",
                      "&:hover": { bgcolor: "rgba(251,191,36,0.36)" },
                    }}
                  >
                    暫離
                  </Button>
                  <Button size="small" onClick={handleEndLiveForAll} sx={{ borderRadius: 99, px: 1.75, py: 0.35, fontSize: 11, fontWeight: "bold", whiteSpace: "nowrap", bgcolor: "rgba(244,63,94,0.85)", color: "white", "&:hover": { bgcolor: "#e11d48" } }}>
                    結束播映
                  </Button>
                </>
              )}

              {role === "GM" && !isLiveBroadcasting && (
                <Button
                  size="small"
                  onClick={() => {
                    playClickSound();
                    setDrawerOpen(false);
                    setViewMode("workshop");
                  }}
                  sx={{ borderRadius: 99, px: 1.75, py: 0.35, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(0,0,0,0.55)", color: "white", border: "1px solid rgba(255,255,255,0.22)" }}
                >
                  返回編輯
                </Button>
              )}

              <IconButton
                size="small"
                onClick={() => {
                  if (role === "GM" && isLiveBroadcasting) {
                    handleEndLiveForAll().then(() => OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {}));
                  } else {
                    OBR.modal.close(SLIDESHOW_MODAL_ID);
                  }
                }}
                sx={{ bgcolor: "rgba(0,0,0,0.55)", color: "white", border: "1px solid rgba(255,255,255,0.18)", "&:hover": { bgcolor: "#ef4444" } }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Stack>
        )}
        {/* Edge navigation arrows */}
        {canNavigate && viewingChapter && viewingChapter.slides.length > 1 && (
          <>
            {activeSlideIdx > 0 && (
              <IconButton onClick={() => handleStepTheaterSlide(-1)} sx={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", zIndex: 30, width: 34, height: 34, bgcolor: "rgba(0,0,0,0.48)", color: "rgba(255,255,255,0.88)", border: "1px solid rgba(255,255,255,0.18)", "&:hover": { bgcolor: "#bb99ff", color: "#0f172a" } }}>
                <ChevronLeftRoundedIcon />
              </IconButton>
            )}
            {activeSlideIdx < viewingChapter.slides.length - 1 && (
              <IconButton onClick={() => handleStepTheaterSlide(1)} sx={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", zIndex: 30, width: 34, height: 34, bgcolor: "rgba(0,0,0,0.48)", color: "rgba(255,255,255,0.88)", border: "1px solid rgba(255,255,255,0.18)", "&:hover": { bgcolor: "#bb99ff", color: "#0f172a" } }}>
                <ChevronRightRoundedIcon />
              </IconButton>
            )}
          </>
        )}

        {/* Collapsible bottom thumbnail navigation drawer */}
        {!isPlayerLiveImmersion && drawerOpen && viewingChapter && (
          <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 38, p: 1.75, bgcolor: "rgba(14,17,28,0.92)", backdropFilter: "blur(14px)", borderTop: "1px solid rgba(255,255,255,0.14)", boxShadow: "0 -14px 40px rgba(0,0,0,0.75)" }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography sx={{ fontSize: 12, fontWeight: 900, color: "#e2e8f0" }}>快速跳轉分鏡</Typography>
              <IconButton size="small" onClick={() => setDrawerOpen(false)} sx={{ p: 0.25, color: "rgba(255,255,255,0.6)" }}>
                <CloseIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Stack>

            <Stack direction="row" spacing={1.1} sx={{ overflowX: "auto", pb: 0.5 }}>
              {viewingChapter.slides.map((s, idx) => {
                const isCur = idx === activeSlideIdx;
                const badgeText =
                  s.layout === "cinematic" ? "電影幕" : s.layout === "letter" ? "文書" : s.layout === "cg" ? "特寫" : s.layout === "banner" ? "宣告" : "對話";
                return (
                  <Box
                    key={s.id}
                    onClick={() => handleJumpTheaterSlide(idx)}
                    sx={{
                      width: 146,
                      flexShrink: 0,
                      p: 0.7,
                      borderRadius: 2,
                      cursor: "pointer",
                      bgcolor: isCur ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.05)",
                      border: isCur ? "1.5px solid #bb99ff" : "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <Box sx={{ height: 66, borderRadius: 1.25, bgcolor: "rgba(0,0,0,0.45)", overflow: "hidden", mb: 0.55, position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {s.imageUrl ? (
                        <img src={s.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.35)" }}>{badgeText}</Typography>
                      )}
                      {role === "GM" && (
                        <Box sx={{ position: "absolute", top: 3, left: 4, px: 0.55, py: 0.1, borderRadius: 1, bgcolor: "rgba(0,0,0,0.72)", fontSize: 9, fontFamily: "monospace", fontWeight: "bold" }}>
                          #{idx + 1}
                        </Box>
                      )}
                    </Box>
                    <Typography sx={{ fontSize: 11, fontWeight: "bold", color: isCur ? "#e9d5ff" : "white" }} noWrap>
                      {s.title || s.caption || badgeText}
                    </Typography>
                  </Box>
                );
              })}
            </Stack>
          </Box>
        )}

        {/* DM-only teleprompter note */}
        {role === "GM" && currentSlide?.dmNote && currentSlide.dmNote.trim() && (
          <Box sx={{ position: "absolute", left: 16, top: 56, zIndex: 30, maxWidth: 280, p: 1.25, borderRadius: 2.5, bgcolor: "rgba(15,23,42,0.82)", border: "1px solid rgba(251,191,36,0.45)", backdropFilter: "blur(6px)" }}>
            <Typography sx={{ fontSize: 10, fontWeight: 900, color: "#fcd34d", mb: 0.35 }}>DM 私有提詞</Typography>
            <Typography sx={{ fontSize: 11.5, color: "#f1f5f9", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{currentSlide.dmNote}</Typography>
          </Box>
        )}

        {/* DM-only page indicator */}
        {role === "GM" && viewingChapter && !drawerOpen && (
          <Box sx={{ position: "absolute", right: 16, bottom: 14, zIndex: 30, px: 1.25, py: 0.3, borderRadius: 99, bgcolor: "rgba(0,0,0,0.62)", border: "1px solid rgba(255,255,255,0.16)" }}>
            <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: "rgba(255,255,255,0.85)" }}>
              {activeSlideIdx + 1} / {viewingChapter.slides.length}
            </Typography>
          </Box>
        )}
      </Box>
    );
  }

  // DM 3-COLUMN DIRECTOR STORYBOARD WORKSHOP VIEW
  const activeSlide = activeChapter?.slides[activeSlideIdx] || null;
  const activeLayout: SlideLayout = activeSlide?.layout || "vn";
  const activeTransition: SlideTransition = activeSlide?.transition || "fade";
  const activeCameraMotion: SlideCameraMotion = activeSlide?.cameraMotion || "none";
  const activeFilter: SlideFilter = activeSlide?.filter || "none";
  const activeMistLayer: SlideMistLayer = activeSlide?.mistLayer || "none";
  const activeParticles: SlideParticles = activeSlide?.particles || "none";
  const activeFrameOverlay: SlideFrameOverlay = activeSlide?.frameOverlay || "none";
  const activeImpact: SlideImpact = activeSlide?.impact || "none";
  const activeBoxStyle: SlideBoxStyle = activeSlide?.boxStyle || "gradient";
  const activeNameplateStyle: SlideNameplateStyle = activeSlide?.nameplateStyle || "pill";
  const activeFontStyle: SlideFontStyle = activeSlide?.fontStyle || "sans";
  const activeTextAnim: SlideTextAnimation = activeSlide?.textAnimation || (activeSlide?.typewriter ? "typewriter" : "none");
  const activeTypeSpeed: SlideTypewriterSpeed = activeSlide?.typewriterSpeed || (activeSlide?.typewriter ? "normal" : "instant");
  const activeTextSize: SlideTextSize = activeSlide?.textSize || "md";
  const activeTextAlign: SlideTextAlign = activeSlide?.textAlign || "left";
  const activePaperTheme: SlidePaperTheme = activeSlide?.paperTheme || "parchment";
  const activeEmotion: SlidePortraitEmotion = activeSlide?.portraitEmotion || "rise";
  const activePortraitSize: SlidePortraitSize = activeSlide?.portraitSize || "sm";
  const activeTextEffectId =
    activeTextAnim === "typewriter"
      ? activeTypeSpeed === "crawl"
        ? "tw-crawl"
        : activeTypeSpeed === "slow"
        ? "tw-slow"
        : activeTypeSpeed === "leisurely"
        ? "tw-leisurely"
        : activeTypeSpeed === "fast"
        ? "tw-fast"
        : "tw-normal"
      : activeTextAnim === "none"
      ? "instant"
      : activeTextAnim;

  const renderCollapsibleDrawer = (
    key: VisualDrawerKey,
    title: string,
    summary: string,
    accent: string,
    children: React.ReactNode
  ) => {
    const isOpen = openDrawer === key;
    return (
      <Box sx={{ borderRadius: 2.5, bgcolor: "rgba(255,255,255,0.035)", border: `1px solid ${isOpen ? `${accent}66` : "rgba(255,255,255,0.08)"}`, overflow: "hidden" }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          onClick={() => {
            playClickSound();
            setOpenDrawer((prev) => (prev === key ? null : key));
          }}
          sx={{ px: 1.35, py: 0.85, cursor: "pointer", "&:hover": { bgcolor: "rgba(255,255,255,0.04)" } }}
        >
          <Stack direction="row" alignItems="center" spacing={0.85} sx={{ minWidth: 0 }}>
            <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: accent, flexShrink: 0 }} />
            <Typography sx={{ fontSize: 12, fontWeight: 900, color: "white" }} noWrap>
              {title}
            </Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.6} sx={{ flexShrink: 0, ml: 1 }}>
            <Typography sx={{ fontSize: 10.5, color: accent, fontWeight: "bold" }} noWrap>
              {summary}
            </Typography>
            {isOpen ? (
              <ExpandLessRoundedIcon sx={{ fontSize: 16, color: "rgba(255,255,255,0.55)" }} />
            ) : (
              <ExpandMoreRoundedIcon sx={{ fontSize: 16, color: "rgba(255,255,255,0.55)" }} />
            )}
          </Stack>
        </Stack>
        {isOpen && (
          <Box sx={{ px: 1.35, pb: 1.3, pt: 0.75, borderTop: "1px solid rgba(255,255,255,0.07)" }}>
            {children}
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Box sx={{ width: "100vw", height: "100vh", display: "flex", flexDirection: "column", bgcolor: "#222639", color: "#f8fafc", overflow: "hidden" }}>
      <input ref={bgFileInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "imageUrl")} />
      <input ref={leftPortraitInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "leftPortraitUrl")} />
      <input ref={centerPortraitInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "centerPortraitUrl")} />
      <input ref={rightPortraitInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "rightPortraitUrl")} />
      <input ref={chapterImportRef} type="file" accept=".json" hidden onChange={handleImportChapterFile} />

      {toastMsg && (
        <Box sx={{ position: "fixed", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 450, px: 2.5, py: 0.75, borderRadius: 99, bgcolor: "#e2e8f0", color: "#0f172a", fontSize: 12, fontWeight: "bold", boxShadow: 8 }}>
          {toastMsg}
        </Box>
      )}

      {/* Workshop header */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2.25, py: 1.2, bgcolor: "#25293e", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}>
        <Stack direction="row" alignItems="center" spacing={1.1}>
          <TheatersRoundedIcon sx={{ color: "#bb99ff" }} />
          <Typography sx={{ fontSize: 15, fontWeight: 900 }}>導演劇院分鏡工坊</Typography>
          <Chip size="small" label="跨房間書庫" sx={{ height: 20, bgcolor: "rgba(56,189,248,0.18)", color: "#7dd3fc", fontSize: 10, fontWeight: "bold" }} />
        </Stack>

        <Stack direction="row" alignItems="center" spacing={0.6}>
          {activeChapter && (
            <>
              <Button size="small" startIcon={<TuneRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => { playClickSound(); setGlobalSettingsOpen(true); }} sx={{ borderRadius: 99, px: 1.4, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(187,153,255,0.18)", color: "#e9d5ff", "&:hover": { bgcolor: "rgba(187,153,255,0.32)" } }}>
                章節全域
              </Button>
              <Button size="small" startIcon={<DoneAllRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => { playClickSound(); setApplyAllModalOpen(true); }} sx={{ borderRadius: 99, px: 1.4, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.18)", color: "#fcd34d", "&:hover": { bgcolor: "rgba(251,191,36,0.32)" } }}>
                全套用
              </Button>
              <Button size="small" startIcon={<AutoStoriesRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => { playClickSound(); setScriptModalOpen(true); }} sx={{ borderRadius: 99, px: 1.4, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(52,211,153,0.18)", color: "#34d399", "&:hover": { bgcolor: "rgba(52,211,153,0.32)" } }}>
                劇本拆頁
              </Button>
            </>
          )}
          <FloatingHoverCard content="匯入單章或整份幻燈片備份" cardWidth={165}>
            <IconButton size="small" onClick={() => chapterImportRef.current?.click()} sx={{ color: "rgba(255,255,255,0.7)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>
              <UploadRoundedIcon fontSize="small" />
            </IconButton>
          </FloatingHoverCard>
          {activeChapter && (
            <FloatingHoverCard content="匯出目前章節 JSON" cardWidth={135}>
              <IconButton size="small" onClick={() => handleExportChapter(activeChapter)} sx={{ color: "rgba(255,255,255,0.7)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>
                <DownloadRoundedIcon fontSize="small" />
              </IconButton>
            </FloatingHoverCard>
          )}
          <IconButton size="small" onClick={() => OBR.modal.close(SLIDESHOW_MODAL_ID)} sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "180px 186px minmax(0, 1fr)", overflow: "hidden" }}>
        {/* Column 1: Chapters */}
        <Box sx={{ display: "flex", flexDirection: "column", p: 1.25, gap: 1, bgcolor: "rgba(0,0,0,0.22)", borderRight: "1px solid rgba(255,255,255,0.08)", minHeight: 0, overflow: "hidden" }}>
          <Button fullWidth size="small" startIcon={<AddRoundedIcon />} onClick={handleCreateChapter} sx={{ borderRadius: 99, bgcolor: "#bb99ff", color: "#0f172a", fontWeight: 900, fontSize: 11, "&:hover": { bgcolor: "#c9adff" } }}>
            新增章節
          </Button>

          <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
            <Stack spacing={0.7}>
              {chapters.map((ch) => {
                const selected = activeChapter?.id === ch.id;
                const confirming = confirmDeleteChapterId === ch.id;
                return (
                  <Box
                    key={ch.id}
                    onClick={() => {
                      playClickSound();
                      setSelectedChapterId(ch.id);
                      setActiveSlideIdx(0);
                    }}
                    sx={{
                      p: 1,
                      borderRadius: 2.5,
                      cursor: "pointer",
                      bgcolor: selected ? "rgba(187,153,255,0.18)" : "rgba(255,255,255,0.04)",
                      border: selected ? "1px solid #bb99ff" : "1px solid transparent",
                    }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.2}>
                      <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "white", flex: 1 }} noWrap>
                        {ch.title}
                      </Typography>

                      <FloatingHoverCard cardWidth={155} content={ch.unlocked ? "目前對玩家公開，點擊改為隱藏" : "目前僅 DM 可見，點擊公開回顧"}>
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleToggleChapterPublic(ch.id); }} sx={{ p: 0.25, color: ch.unlocked ? "#34d399" : "rgba(255,255,255,0.35)" }}>
                          {ch.unlocked ? <VisibilityRoundedIcon sx={{ fontSize: 15 }} /> : <VisibilityOffRoundedIcon sx={{ fontSize: 15 }} />}
                        </IconButton>
                      </FloatingHoverCard>

                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleDeleteChapter(ch.id); }} sx={{ p: 0.25, color: confirming ? "#fbbf24" : "rgba(255,255,255,0.4)", bgcolor: confirming ? "rgba(251,191,36,0.2)" : "transparent", "&:hover": { color: "#f87171" } }}>
                        <DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} />
                      </IconButton>
                    </Stack>
                    <Typography sx={{ fontSize: 10, color: ch.unlocked ? "#34d399" : "#94a3b8", mt: 0.25 }}>
                      {confirming ? "再點一次刪除" : `${ch.slides.length} 頁・${ch.unlocked ? "已公開" : "僅 DM 可見"}`}
                    </Typography>
                  </Box>
                );
              })}
            </Stack>
          </Box>
        </Box>

        {/* Column 2: Draggable Storyboard Cards */}
        <Box sx={{ display: "flex", flexDirection: "column", p: 1.25, gap: 0.85, bgcolor: "rgba(0,0,0,0.12)", borderRight: "1px solid rgba(255,255,255,0.08)", minHeight: 0, overflow: "hidden" }}>
          {activeChapter ? (
            <>
              <Stack direction="row" spacing={0.5}>
                <Button
                  fullWidth
                  size="small"
                  startIcon={<AddRoundedIcon sx={{ fontSize: 14 }} />}
                  onClick={() => {
                    playClickSound();
                    const nextSlide = createBlankSlide(chapterSettings);
                    updateActiveChapter((ch) => ({ ...ch, slides: [...ch.slides, nextSlide] }));
                    setActiveSlideIdx(activeChapter.slides.length);
                  }}
                  sx={{ borderRadius: 99, px: 1, bgcolor: "rgba(255,255,255,0.1)", color: "white", fontWeight: "bold", fontSize: 11, whiteSpace: "nowrap" }}
                >
                  空白頁
                </Button>
                <FloatingHoverCard content="沿用當前場景與立繪並輪替發話側，快捷鍵 Ctrl+Enter" cardWidth={195}>
                  <Button fullWidth size="small" startIcon={<FastForwardRoundedIcon sx={{ fontSize: 14 }} />} onClick={handleContinueDialogue} sx={{ borderRadius: 99, px: 1, bgcolor: "rgba(52,211,153,0.2)", color: "#34d399", fontWeight: "bold", fontSize: 11, whiteSpace: "nowrap" }}>
                    延續句
                  </Button>
                </FloatingHoverCard>
              </Stack>

              <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
                <Stack spacing={0.8}>
                  {activeChapter.slides.map((s, idx) => {
                    const isCur = idx === activeSlideIdx;
                    const confirmingDel = confirmDeleteSlideId === s.id;
                    const isDragging = draggedSlideIdx === idx;
                    const isDropTarget = dragOverSlideIdx === idx && draggedSlideIdx !== null && draggedSlideIdx !== idx;
                    const dropAbove = isDropTarget && draggedSlideIdx !== null && draggedSlideIdx > idx;
                    const dropBelow = isDropTarget && draggedSlideIdx !== null && draggedSlideIdx < idx;
                    const layoutLabel =
                      s.layout === "cinematic" ? "電影" : s.layout === "letter" ? "文書" : s.layout === "cg" ? "特寫" : s.layout === "banner" ? "宣告" : "對話";

                    return (
                      <Box
                        key={s.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedSlideIdx(idx);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", String(idx));
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverSlideIdx !== idx) setDragOverSlideIdx(idx);
                        }}
                        onDragLeave={() => {
                          if (dragOverSlideIdx === idx) setDragOverSlideIdx(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const fromIdx = draggedSlideIdx;
                          setDraggedSlideIdx(null);
                          setDragOverSlideIdx(null);
                          if (fromIdx !== null && fromIdx !== idx) handleReorderSlide(fromIdx, idx);
                        }}
                        onDragEnd={() => {
                          setDraggedSlideIdx(null);
                          setDragOverSlideIdx(null);
                        }}
                        onClick={() => {
                          playClickSound();
                          setActiveSlideIdx(idx);
                        }}
                        sx={{
                          p: 0.8,
                          borderRadius: 2.5,
                          cursor: isDragging ? "grabbing" : "grab",
                          opacity: isDragging ? 0.42 : 1,
                          bgcolor: isDropTarget ? "rgba(56,189,248,0.18)" : isCur ? "rgba(187,153,255,0.18)" : "rgba(255,255,255,0.04)",
                          border: isDropTarget ? "2px solid #38bdf8" : isCur ? "1.5px solid #bb99ff" : "1px solid rgba(255,255,255,0.06)",
                          borderTop: dropAbove ? "3px solid #38bdf8" : undefined,
                          borderBottom: dropBelow ? "3px solid #38bdf8" : undefined,
                        }}
                      >
                        <Box sx={{ height: 54, borderRadius: 1.5, bgcolor: "rgba(0,0,0,0.45)", overflow: "hidden", mb: 0.5, position: "relative", display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                          {s.imageUrl ? (
                            <img src={s.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          ) : (
                            <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>{layoutLabel}</Typography>
                          )}
                          <Box sx={{ position: "absolute", top: 3, left: 4, px: 0.6, py: 0.1, borderRadius: 1, bgcolor: "rgba(0,0,0,0.72)", fontSize: 9, fontFamily: "monospace", fontWeight: "bold" }}>
                            #{idx + 1}・{layoutLabel}
                          </Box>
                        </Box>

                        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.4}>
                          <Stack direction="row" alignItems="center" spacing={0.25} sx={{ minWidth: 0, flex: 1 }}>
                            <DragIndicatorRoundedIcon sx={{ fontSize: 14, color: "rgba(255,255,255,0.4)", flexShrink: 0 }} />
                            <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "white" }} noWrap>
                              {s.title || s.caption || "空白分鏡"}
                            </Typography>
                          </Stack>

                          <Stack direction="row" spacing={0.15} sx={{ flexShrink: 0 }}>
                            <IconButton size="small" draggable={false} onClick={(e) => { e.stopPropagation(); handleDuplicateSlide(idx); }} sx={{ p: 0.25, color: "rgba(255,255,255,0.55)", "&:hover": { color: "#7dd3fc" } }}>
                              <ContentCopyRoundedIcon sx={{ fontSize: 13 }} />
                            </IconButton>

                            {activeChapter.slides.length > 1 && (
                              <IconButton size="small" draggable={false} onClick={(e) => { e.stopPropagation(); handleDeleteSlide(s.id, idx); }} sx={{ p: 0.25, color: confirmingDel ? "#fbbf24" : "rgba(255,255,255,0.45)", bgcolor: confirmingDel ? "rgba(251,191,36,0.22)" : "transparent", "&:hover": { color: "#f87171" } }}>
                                <DeleteOutlineRoundedIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            )}
                          </Stack>
                        </Stack>
                      </Box>
                    );
                  })}
                </Stack>
              </Box>
            </>
          ) : (
            <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textAlign: "center", mt: 6 }}>無章節</Typography>
          )}
        </Box>

        {/* Column 3: WYSIWYG Preview + Scheme A 2-Tab Collapsible Editor */}
        {!activeChapter || !activeSlide ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>請於左側新增並選取章節</Typography>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, p: 1.5, gap: 1, overflow: "hidden" }}>
            {/* Chapter Title + 2-Tab Switcher */}
            <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
              <input
                type="text"
                value={activeChapter.title}
                onChange={(e) => updateActiveChapter((ch) => ({ ...ch, title: e.target.value }))}
                placeholder="章節名稱"
                className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs font-black text-white outline-none focus:border-[#bb99ff]"
              />

              <Stack direction="row" spacing={0.4} sx={{ p: 0.35, borderRadius: 99, bgcolor: "rgba(0,0,0,0.34)", flexShrink: 0 }}>
                <Button size="small" startIcon={<NotesRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => { playClickSound(); setEditorSubTab("content"); }} sx={{ borderRadius: 99, px: 1.4, py: 0.3, fontSize: 11, fontWeight: "bold", bgcolor: editorSubTab === "content" ? "#bb99ff" : "transparent", color: editorSubTab === "content" ? "#0f172a" : "rgba(255,255,255,0.7)" }}>
                  內容對話
                </Button>
                <Button size="small" startIcon={<AutoFixHighRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => { playClickSound(); setEditorSubTab("visual"); }} sx={{ borderRadius: 99, px: 1.4, py: 0.3, fontSize: 11, fontWeight: "bold", bgcolor: editorSubTab === "visual" ? "#bb99ff" : "transparent", color: editorSubTab === "visual" ? "#0f172a" : "rgba(255,255,255,0.7)" }}>
                  畫面演出
                </Button>
              </Stack>
            </Stack>

            {/* Live WYSIWYG Preview Stage */}
            <Box sx={{ width: "100%", height: 170, borderRadius: 2.5, overflow: "hidden", border: "1px solid rgba(255,255,255,0.14)", flexShrink: 0 }}>
              <SlideStageCanvas slide={activeSlide} compact={true} />
            </Box>

            {/* Scrollable Editor Area */}
            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.5 }}>
              {editorSubTab === "content" ? (
                <Stack spacing={1.05}>
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <input
                      type="text"
                      value={activeSlide.title || ""}
                      onChange={(e) => updateSlideField(activeSlide.id, { title: e.target.value })}
                      placeholder={
                        activeLayout === "cinematic"
                          ? "大標題，如：第一章・霜雪之城"
                          : activeLayout === "letter"
                          ? "文書標題、石碑銘題或懸賞主旨"
                          : activeLayout === "cg"
                          ? "地點名稱，如：白霜要塞・北門"
                          : activeLayout === "banner"
                          ? "宣告主標題，如：任務開啟・失落的王冠"
                          : "說話者名稱，留空為純場景旁白"
                      }
                      className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                    />

                    {activeLayout === "vn" && (
                      <FloatingHoverCard content="將目前說話者、立繪與名牌色存入常用名冊" cardWidth={170}>
                        <IconButton size="small" onClick={handleSaveCurrentToCast} sx={{ bgcolor: "rgba(56,189,248,0.16)", color: "#7dd3fc", "&:hover": { bgcolor: "rgba(56,189,248,0.3)" } }}>
                          <BookmarkAddRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </FloatingHoverCard>
                    )}

                    <Stack direction="row" spacing={0.4} alignItems="center" sx={{ flexShrink: 0 }}>
                      {SPEAKER_COLORS.map((c) => {
                        const selected = (activeSlide.speakerColor || "#bb99ff") === c.hex;
                        return (
                          <Box
                            key={c.id}
                            onClick={() => {
                              playClickSound();
                              updateSlideField(activeSlide.id, { speakerColor: c.hex });
                            }}
                            sx={{ width: 17, height: 17, borderRadius: "50%", bgcolor: c.hex, cursor: "pointer", border: selected ? "2px solid white" : "1px solid rgba(0,0,0,0.4)", transform: selected ? "scale(1.15)" : "scale(1)" }}
                          />
                        );
                      })}
                    </Stack>
                  </Stack>

                  {/* Cast Roster quick direct side assignment */}
                  {activeLayout === "vn" && castPresets.length > 0 && (
                    <Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap alignItems="center">
                      <Typography sx={{ fontSize: 10, fontWeight: "bold", color: "rgba(255,255,255,0.45)" }}>名冊快派</Typography>
                      {castPresets.map((preset) => (
                        <Stack
                          key={preset.id}
                          direction="row"
                          alignItems="center"
                          spacing={0.25}
                          sx={{ pl: 0.9, pr: 0.35, py: 0.2, borderRadius: 99, bgcolor: `${preset.color}20`, border: `1px solid ${preset.color}55` }}
                        >
                          <Typography
                            onClick={() =>
                              handleApplyCastToSide(
                                preset,
                                activeSlide.activeSpeakerSide === "right"
                                  ? "right"
                                  : activeSlide.activeSpeakerSide === "center"
                                  ? "center"
                                  : "left"
                              )
                            }
                            sx={{ fontSize: 10.5, fontWeight: "bold", color: preset.color, cursor: "pointer", mr: 0.3 }}
                          >
                            {preset.name}
                          </Typography>
                          {(
                            [
                              { side: "left", txt: "左" },
                              { side: "center", txt: "中" },
                              { side: "right", txt: "右" },
                            ] as const
                          ).map((btn) => (
                            <Button
                              key={btn.side}
                              size="small"
                              onClick={() => handleApplyCastToSide(preset, btn.side)}
                              sx={{ minWidth: 18, p: 0, fontSize: 9.5, fontWeight: "bold", color: "rgba(255,255,255,0.75)", "&:hover": { bgcolor: "rgba(255,255,255,0.16)", color: "white" } }}
                            >
                              {btn.txt}
                            </Button>
                          ))}
                          <IconButton size="small" onClick={() => handleDeleteCastPreset(preset.id)} sx={{ p: 0.15, color: "rgba(255,255,255,0.35)", "&:hover": { color: "#f87171" } }}>
                            <CloseIcon sx={{ fontSize: 11 }} />
                          </IconButton>
                        </Stack>
                      ))}
                    </Stack>
                  )}

                  {activeLayout !== "vn" && (
                    <input
                      type="text"
                      value={activeSlide.subtitle || ""}
                      onChange={(e) => updateSlideField(activeSlide.id, { subtitle: e.target.value })}
                      placeholder={activeLayout === "letter" ? "落款、日期或賞金金額，選填" : "副標題或區域標記，選填"}
                      className="w-full rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs text-white outline-none focus:border-[#bb99ff]"
                    />
                  )}

                  <textarea
                    ref={captionTextareaRef}
                    value={activeSlide.caption}
                    onChange={(e) => updateSlideField(activeSlide.id, { caption: e.target.value })}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        handleContinueDialogue();
                      }
                    }}
                    placeholder="輸入內容，可用 **關鍵詞** 顯示高亮；按 Ctrl + Enter 立即延續下一句..."
                    rows={4}
                    className="w-full rounded-2xl bg-black/35 border border-white/15 p-3 text-xs text-white outline-none resize-none focus:border-[#bb99ff] leading-relaxed"
                  />

                  <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.5}>
                    <Typography sx={{ fontSize: 10.5, color: "rgba(255,255,255,0.48)" }}>
                      提示：用 **雙星號** 包裹詞彙即可套用重點高亮色
                    </Typography>
                    <Button size="small" startIcon={<FastForwardRoundedIcon sx={{ fontSize: 14 }} />} onClick={handleContinueDialogue} sx={{ borderRadius: 99, px: 1.5, py: 0.25, fontSize: 11, fontWeight: 900, bgcolor: "rgba(52,211,153,0.2)", color: "#34d399", "&:hover": { bgcolor: "rgba(52,211,153,0.34)" } }}>
                      延續下一句
                    </Button>
                  </Stack>

                  <textarea
                    value={activeSlide.dmNote || ""}
                    onChange={(e) => updateSlideField(activeSlide.id, { dmNote: e.target.value })}
                    placeholder="DM 私有演繹提詞，玩家永遠看不到..."
                    rows={2}
                    className="w-full rounded-2xl bg-amber-950/20 border border-amber-400/25 p-2.5 text-xs text-amber-100 outline-none resize-none focus:border-amber-400/60 placeholder:text-amber-200/40"
                  />
                </Stack>
              ) : (
                <Stack spacing={0.85}>
                  {/* DRAWER 1: 16 Built-in + Custom Style Packs & Layout */}
                  {renderCollapsibleDrawer(
                    "preset",
                    "風格包與單頁版型",
                    activeLayout === "vn" ? "視覺小說" : activeLayout === "cinematic" ? "電影幕" : activeLayout === "letter" ? "實體文書" : activeLayout === "cg" ? "滿版特寫" : "史詩宣告",
                    "#bb99ff",
                    <Stack spacing={1.1}>
                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.55 }}>一鍵場景風格包</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {SCENE_STYLE_PRESETS.map((pack) => (
                            <Chip
                              key={pack.id}
                              size="small"
                              label={pack.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, pack.patch);
                                showToast(`已套用風格包：${pack.label}`);
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: `${pack.accent}22`, color: pack.accent, border: `1px solid ${pack.accent}55`, "&:hover": { bgcolor: `${pack.accent}38` } }}
                            />
                          ))}
                          {customStylePresets.map((pack) => (
                            <Chip
                              key={pack.id}
                              size="small"
                              label={pack.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, pack.patch);
                                showToast(`已套用自訂風格：${pack.label}`);
                              }}
                              onDelete={() => handleDeleteCustomStylePack(pack.id)}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.12)", color: "#f8fafc", border: `1px solid ${pack.accent}`, "& .MuiChip-deleteIcon": { fontSize: 13, color: "rgba(255,255,255,0.55)" } }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      {/* Save current visual setup as custom pack */}
                      <Stack direction="row" spacing={0.6} alignItems="center">
                        <input
                          type="text"
                          value={customPackNameDraft}
                          onChange={(e) => setCustomPackNameDraft(e.target.value)}
                          placeholder="將目前風格存為個人風格包，輸入名稱..."
                          className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3 py-1 text-[11px] text-white outline-none focus:border-[#bb99ff]"
                        />
                        <Button size="small" startIcon={<StyleRoundedIcon sx={{ fontSize: 13 }} />} onClick={handleSaveCustomStylePack} sx={{ borderRadius: 99, px: 1.4, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(187,153,255,0.22)", color: "#e9d5ff", whiteSpace: "nowrap" }}>
                          收藏風格
                        </Button>
                      </Stack>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.55 }}>單頁版型</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {(
                            [
                              { id: "vn", label: "視覺小說" },
                              { id: "cinematic", label: "電影標題幕" },
                              { id: "letter", label: "實體文書" },
                              { id: "cg", label: "滿版特寫" },
                              { id: "banner", label: "史詩宣告" },
                            ] as const
                          ).map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { layout: item.id });
                              }}
                              sx={{ height: 23, fontSize: 10.5, fontWeight: "bold", bgcolor: activeLayout === item.id ? "#bb99ff" : "rgba(255,255,255,0.07)", color: activeLayout === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      {activeLayout === "letter" && (
                        <Box>
                          <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.55 }}>實體文書紙質</Typography>
                          <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                            {(
                              [
                                { id: "parchment", label: "古典羊皮紙" },
                                { id: "arcane", label: "秘術手札" },
                                { id: "bounty", label: "懸賞通告" },
                                { id: "stone", label: "古代石碑" },
                                { id: "diary", label: "泛黃日記" },
                              ] as const
                            ).map((item) => (
                              <Chip
                                key={item.id}
                                size="small"
                                label={item.label}
                                onClick={() => {
                                  playClickSound();
                                  updateSlideField(activeSlide.id, { paperTheme: item.id });
                                }}
                                sx={{ height: 23, fontSize: 10.5, fontWeight: "bold", bgcolor: activePaperTheme === item.id ? "#f3d27a" : "rgba(255,255,255,0.07)", color: activePaperTheme === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                              />
                            ))}
                          </Stack>
                        </Box>
                      )}
                    </Stack>
                  )}

                  {/* DRAWER 2: 12 Transitions, 14 Camera Motions & 10 Impacts */}
                  {renderCollapsibleDrawer(
                    "motion",
                    "轉場・鏡頭運鏡與衝擊",
                    `${TRANSITION_OPTIONS.find((x) => x.id === activeTransition)?.label || "淡入"}・${CAMERA_OPTIONS.find((x) => x.id === activeCameraMotion)?.label || "靜止"}`,
                    "#38bdf8",
                    <Stack spacing={1}>
                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>換頁轉場</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {TRANSITION_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { transition: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeTransition === item.id ? "#60a5fa" : "rgba(255,255,255,0.07)", color: activeTransition === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>鏡頭運鏡</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {CAMERA_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { cameraMotion: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeCameraMotion === item.id ? "#38bdf8" : "rgba(255,255,255,0.07)", color: activeCameraMotion === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>登場衝擊特效</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {IMPACT_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { impact: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeImpact === item.id ? "#fb7185" : "rgba(255,255,255,0.07)", color: activeImpact === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>
                    </Stack>
                  )}

                  {/* DRAWER 3: Mist/Light Layer, Stackable Particles, Filters & Frame Overlays */}
                  {renderCollapsibleDrawer(
                    "atmosphere",
                    "迷霧光影・粒子・濾鏡與框飾",
                    `${MIST_OPTIONS.find((x) => x.id === activeMistLayer)?.label || "無"} / ${PARTICLE_OPTIONS.find((x) => x.id === activeParticles)?.label || "無"}`,
                    "#c084fc",
                    <Stack spacing={1}>
                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>迷霧與光影層（可與粒子同時疊加）</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {MIST_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { mistLayer: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeMistLayer === item.id ? "#a78bfa" : "rgba(255,255,255,0.07)", color: activeMistLayer === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>環境粒子層</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {PARTICLE_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { particles: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeParticles === item.id ? "#c084fc" : "rgba(255,255,255,0.07)", color: activeParticles === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>氛圍濾鏡</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {FILTER_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { filter: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeFilter === item.id ? "#fbbf24" : "rgba(255,255,255,0.07)", color: activeFilter === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>畫面裝飾覆蓋</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {FRAME_OVERLAY_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { frameOverlay: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeFrameOverlay === item.id ? "#34d399" : "rgba(255,255,255,0.07)", color: activeFrameOverlay === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>
                    </Stack>
                  )}

                  {/* DRAWER 4: Subtitle Box, Nameplate, 6 Fonts & 8 Text Presentation FX */}
                  {renderCollapsibleDrawer(
                    "typography",
                    "字幕框・名牌樣式與字體動畫",
                    `${FONT_OPTIONS.find((x) => x.id === activeFontStyle)?.label || "黑體"}・${NAMEPLATE_OPTIONS.find((x) => x.id === activeNameplateStyle)?.label || "膠囊"}`,
                    "#34d399",
                    <Stack spacing={1}>
                      {activeLayout === "vn" && (
                        <>
                          <Box>
                            <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>字幕框外觀</Typography>
                            <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                              {BOX_STYLE_OPTIONS.map((item) => (
                                <Chip
                                  key={item.id}
                                  size="small"
                                  label={item.label}
                                  onClick={() => {
                                    playClickSound();
                                    updateSlideField(activeSlide.id, { boxStyle: item.id });
                                  }}
                                  sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeBoxStyle === item.id ? "#34d399" : "rgba(255,255,255,0.07)", color: activeBoxStyle === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                                />
                              ))}
                            </Stack>
                          </Box>

                          <Box>
                            <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>說話者名牌樣式</Typography>
                            <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                              {NAMEPLATE_OPTIONS.map((item) => (
                                <Chip
                                  key={item.id}
                                  size="small"
                                  label={item.label}
                                  onClick={() => {
                                    playClickSound();
                                    updateSlideField(activeSlide.id, { nameplateStyle: item.id });
                                  }}
                                  sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeNameplateStyle === item.id ? "#bb99ff" : "rgba(255,255,255,0.07)", color: activeNameplateStyle === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                                />
                              ))}
                            </Stack>
                          </Box>
                        </>
                      )}

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>字體風格</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {FONT_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { fontStyle: item.id });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeFontStyle === item.id ? "#38bdf8" : "rgba(255,255,255,0.07)", color: activeFontStyle === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Box>
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.5 }}>文字呈現效果</Typography>
                        <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                          {TEXT_EFFECT_OPTIONS.map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, {
                                  textAnimation: item.anim,
                                  typewriterSpeed: item.speed,
                                  typewriter: item.anim === "typewriter",
                                });
                              }}
                              sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: activeTextEffectId === item.id ? "#fbbf24" : "rgba(255,255,255,0.07)", color: activeTextEffectId === item.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Box>

                      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                        <Stack direction="row" spacing={0.4} alignItems="center">
                          <Typography sx={{ fontSize: 10.5, color: "#94a3b8", fontWeight: 900 }}>字級</Typography>
                          {(
                            [
                              { id: "sm", label: "精巧" },
                              { id: "md", label: "標準" },
                              { id: "lg", label: "醒目" },
                            ] as const
                          ).map((sz) => (
                            <Chip
                              key={sz.id}
                              size="small"
                              label={sz.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { textSize: sz.id });
                              }}
                              sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: activeTextSize === sz.id ? "#e2e8f0" : "rgba(255,255,255,0.07)", color: activeTextSize === sz.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>

                        <Stack direction="row" spacing={0.4} alignItems="center">
                          <Typography sx={{ fontSize: 10.5, color: "#94a3b8", fontWeight: 900 }}>對齊</Typography>
                          {(
                            [
                              { id: "left", label: "靠左" },
                              { id: "center", label: "置中" },
                            ] as const
                          ).map((al) => (
                            <Chip
                              key={al.id}
                              size="small"
                              label={al.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { textAlign: al.id });
                              }}
                              sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: activeTextAlign === al.id ? "#e2e8f0" : "rgba(255,255,255,0.07)", color: activeTextAlign === al.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                            />
                          ))}
                        </Stack>
                      </Stack>
                    </Stack>
                  )}

                  {/* DRAWER 5: Background (with Chapter Used Strip) & 3-Slot Portrait Stage */}
                  {renderCollapsibleDrawer(
                    "stage",
                    "背景圖片與三人立繪舞台",
                    activeSlide.imageUrl ? "已設背景" : "純底色",
                    "#fbbf24",
                    <Stack spacing={1.1}>
                      <Stack direction="row" alignItems="center" justifyContent="space-between">
                        <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8" }}>場景背景圖</Typography>
                        <Stack direction="row" spacing={0.5}>
                          <Button size="small" startIcon={<ImageRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => handlePickGallery(activeSlide.id, "imageUrl")} sx={{ borderRadius: 99, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(187,153,255,0.18)", color: "#e9d5ff", px: 1.3 }}>
                            圖庫
                          </Button>
                          <Button size="small" startIcon={<CloudUploadRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => bgFileInputRef.current?.click()} sx={{ borderRadius: 99, fontSize: 10.5, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.18)", color: "#fcd34d", px: 1.3 }}>
                            上傳
                          </Button>
                          {activeSlide.imageUrl && (
                            <Button size="small" onClick={() => updateSlideField(activeSlide.id, { imageUrl: "" })} sx={{ borderRadius: 99, fontSize: 10.5, color: "#fda4af" }}>
                              移除
                            </Button>
                          )}
                        </Stack>
                      </Stack>

                      {/* One-click reuse strip for backgrounds already used in this chapter */}
                      {usedChapterBackgrounds.length > 0 && (
                        <Box>
                          <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.48)", mb: 0.45 }}>
                            本章已用背景快選
                          </Typography>
                          <Stack direction="row" spacing={0.6} sx={{ overflowX: "auto", pb: 0.25 }}>
                            {usedChapterBackgrounds.map((url, idx) => {
                              const picked = activeSlide.imageUrl === url;
                              return (
                                <Box
                                  key={`ubg-${idx}`}
                                  onClick={() => {
                                    playClickSound();
                                    updateSlideField(activeSlide.id, { imageUrl: url });
                                  }}
                                  sx={{
                                    width: 58,
                                    height: 36,
                                    borderRadius: 1.25,
                                    overflow: "hidden",
                                    flexShrink: 0,
                                    cursor: "pointer",
                                    border: picked ? "2px solid #bb99ff" : "1px solid rgba(255,255,255,0.15)",
                                  }}
                                >
                                  <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                </Box>
                              );
                            })}
                          </Stack>
                        </Box>
                      )}

                      {activeLayout === "vn" && (
                        <>
                          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.5}>
                            <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8" }}>發話聚焦</Typography>
                            <Stack direction="row" spacing={0.4}>
                              {(
                                [
                                  { id: "left", label: "左發話" },
                                  { id: "center", label: "中發話" },
                                  { id: "right", label: "右發話" },
                                  { id: "none", label: "全亮" },
                                ] as const
                              ).map((side) => {
                                const cur = (activeSlide.activeSpeakerSide || "left") === side.id;
                                return (
                                  <Chip
                                    key={side.id}
                                    size="small"
                                    label={side.label}
                                    onClick={() => {
                                      playClickSound();
                                      updateSlideField(activeSlide.id, { activeSpeakerSide: side.id });
                                    }}
                                    sx={{ height: 22, fontSize: 10, fontWeight: "bold", bgcolor: cur ? "#34d399" : "rgba(255,255,255,0.07)", color: cur ? "#0f172a" : "rgba(255,255,255,0.72)" }}
                                  />
                                );
                              })}
                            </Stack>
                          </Stack>

                          <Box>
                            <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.45 }}>立繪進場情緒</Typography>
                            <Stack direction="row" spacing={0.4} flexWrap="wrap" useFlexGap>
                              {PORTRAIT_EMOTION_OPTIONS.map((em) => (
                                <Chip
                                  key={em.id}
                                  size="small"
                                  label={em.label}
                                  onClick={() => {
                                    playClickSound();
                                    updateSlideField(activeSlide.id, { portraitEmotion: em.id });
                                  }}
                                  sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: activeEmotion === em.id ? "#38bdf8" : "rgba(255,255,255,0.07)", color: activeEmotion === em.id ? "#0f172a" : "rgba(255,255,255,0.72)" }}
                                />
                              ))}
                            </Stack>
                          </Box>

                          <Box>
                            <Typography sx={{ fontSize: 10.5, fontWeight: 900, color: "#94a3b8", mb: 0.45 }}>立繪基準尺寸</Typography>
                            <Stack direction="row" spacing={0.4} flexWrap="wrap" useFlexGap>
                              {PORTRAIT_SIZE_OPTIONS.map((sz) => (
                                <Chip
                                  key={sz.id}
                                  size="small"
                                  label={sz.label}
                                  onClick={() => {
                                    playClickSound();
                                    updateSlideField(activeSlide.id, { portraitSize: sz.id });
                                  }}
                                  sx={{ height: 21, fontSize: 10, fontWeight: "bold", bgcolor: activePortraitSize === sz.id ? "#fbbf24" : "rgba(255,255,255,0.07)", color: activePortraitSize === sz.id ? "#0f172a" : "rgba(255,255,255,0.72)" }}
                                />
                              ))}
                            </Stack>
                          </Box>

                          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0.75 }}>
                            {(
                              [
                                { sideLabel: "左側立繪", urlField: "leftPortraitUrl" as const, effectField: "leftPortraitEffect" as const, flipField: "leftPortraitFlip" as const, scaleField: "leftPortraitScale" as const, ref: leftPortraitInputRef, sideId: "left" as const },
                                { sideLabel: "中央立繪", urlField: "centerPortraitUrl" as const, effectField: "centerPortraitEffect" as const, flipField: "centerPortraitFlip" as const, scaleField: "centerPortraitScale" as const, ref: centerPortraitInputRef, sideId: "center" as const },
                                { sideLabel: "右側立繪", urlField: "rightPortraitUrl" as const, effectField: "rightPortraitEffect" as const, flipField: "rightPortraitFlip" as const, scaleField: "rightPortraitScale" as const, ref: rightPortraitInputRef, sideId: "right" as const },
                              ] as const
                            ).map((slot) => {
                              const url = activeSlide[slot.urlField] || "";
                              const eff: SlidePortraitEffect = activeSlide[slot.effectField] || "normal";
                              const effIdx = Math.max(0, PORTRAIT_EFFECT_CYCLE.findIndex((x) => x.id === eff));
                              const scaleVal: SlidePortraitScale = activeSlide[slot.scaleField] || "md";
                              const scaleIdx = Math.max(0, PORTRAIT_SCALE_CYCLE.findIndex((x) => x.id === scaleVal));
                              const flipped = Boolean(activeSlide[slot.flipField]);
                              return (
                                <Box key={slot.urlField} sx={{ p: 0.85, borderRadius: 2, bgcolor: "rgba(0,0,0,0.26)", border: "1px solid rgba(255,255,255,0.08)" }}>
                                  <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.55}>
                                    <Typography sx={{ fontSize: 10.5, fontWeight: "bold", color: "#e2e8f0" }}>{slot.sideLabel}</Typography>
                                    {url && (
                                      <Button size="small" onClick={() => updateSlideField(activeSlide.id, { [slot.urlField]: "" })} sx={{ minWidth: 0, p: 0, fontSize: 10, color: "#fda4af" }}>
                                        清除
                                      </Button>
                                    )}
                                  </Stack>

                                  <Stack direction="row" spacing={0.4} mb={0.55}>
                                    <Button size="small" fullWidth onClick={() => handlePickGallery(activeSlide.id, slot.urlField)} sx={{ minWidth: 0, px: 0.5, borderRadius: 99, fontSize: 10, fontWeight: "bold", bgcolor: "rgba(56,189,248,0.18)", color: "#7dd3fc" }}>
                                      圖庫
                                    </Button>
                                    <Button size="small" fullWidth onClick={() => slot.ref.current?.click()} sx={{ minWidth: 0, px: 0.5, borderRadius: 99, fontSize: 10, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.1)", color: "white" }}>
                                      上傳
                                    </Button>
                                  </Stack>

                                  {scenePortraits.length > 0 && (
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const found = scenePortraits.find((p) => p.id === e.target.value);
                                        if (found) {
                                          playClickSound();
                                          updateSlideField(activeSlide.id, {
                                            [slot.urlField]: found.url,
                                            activeSpeakerSide: slot.sideId,
                                            title: activeSlide.title || found.name,
                                          });
                                        }
                                      }}
                                      className="w-full rounded-full bg-black/45 border border-white/15 px-2 py-0.5 text-[10.5px] font-bold text-sky-300 outline-none mb-1.5"
                                    >
                                      <option value="" className="bg-[#222639]">場上選角...</option>
                                      {scenePortraits.map((p) => (
                                        <option key={p.id} value={p.id} className="bg-[#222639]">
                                          {p.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}

                                  {url && (
                                    <Stack direction="row" spacing={0.3} alignItems="center">
                                      <Button
                                        size="small"
                                        onClick={() => {
                                          playClickSound();
                                          const next = PORTRAIT_EFFECT_CYCLE[(effIdx + 1) % PORTRAIT_EFFECT_CYCLE.length];
                                          updateSlideField(activeSlide.id, { [slot.effectField]: next.id });
                                        }}
                                        sx={{
                                          minWidth: 0,
                                          flex: 1,
                                          py: 0.15,
                                          px: 0.45,
                                          borderRadius: 99,
                                          fontSize: 9.5,
                                          fontWeight: "bold",
                                          bgcolor: eff === "normal" ? "rgba(255,255,255,0.08)" : "rgba(187,153,255,0.28)",
                                          color: eff === "normal" ? "#cbd5e1" : "white",
                                        }}
                                      >
                                        {PORTRAIT_EFFECT_CYCLE[effIdx]?.label || "原色"}
                                      </Button>

                                      <FloatingHoverCard content="調整此立繪獨立體型倍率" cardWidth={140}>
                                        <Button
                                          size="small"
                                          onClick={() => {
                                            playClickSound();
                                            const next = PORTRAIT_SCALE_CYCLE[(scaleIdx + 1) % PORTRAIT_SCALE_CYCLE.length];
                                            updateSlideField(activeSlide.id, { [slot.scaleField]: next.id });
                                          }}
                                          sx={{
                                            minWidth: 26,
                                            py: 0.15,
                                            px: 0.4,
                                            borderRadius: 99,
                                            fontSize: 9.5,
                                            fontWeight: "bold",
                                            bgcolor: scaleVal === "md" ? "rgba(255,255,255,0.08)" : "rgba(251,191,36,0.28)",
                                            color: scaleVal === "md" ? "#cbd5e1" : "#fcd34d",
                                          }}
                                        >
                                          {PORTRAIT_SCALE_CYCLE[scaleIdx]?.label || "中"}
                                        </Button>
                                      </FloatingHoverCard>

                                      <FloatingHoverCard content="水平翻轉立繪朝向" cardWidth={120}>
                                        <IconButton size="small" onClick={() => { playClickSound(); updateSlideField(activeSlide.id, { [slot.flipField]: !flipped }); }} sx={{ p: 0.3, bgcolor: flipped ? "rgba(52,211,153,0.25)" : "rgba(255,255,255,0.06)", color: flipped ? "#34d399" : "rgba(255,255,255,0.6)" }}>
                                          <FlipRoundedIcon sx={{ fontSize: 13 }} />
                                        </IconButton>
                                      </FloatingHoverCard>
                                    </Stack>
                                  )}
                                </Box>
                              );
                            })}
                          </Box>
                        </>
                      )}
                    </Stack>
                  )}
                </Stack>
              )}
            </Box>

            {/* Target audience & broadcast footer */}
            <Box sx={{ pt: 1, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", flexShrink: 0 }}>
              <Stack direction="row" alignItems="center" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ flex: 1, minWidth: 0 }}>
                <Chip size="small" label="全體" onClick={() => { playClickSound(); setTargetAll(true); }} sx={{ fontSize: 11, fontWeight: "bold", bgcolor: targetAll ? "rgba(52,211,153,0.22)" : "rgba(255,255,255,0.06)", color: targetAll ? "#34d399" : "rgba(255,255,255,0.65)" }} />
                {partyPlayers.map((p) => {
                  const picked = !targetAll && selectedPlayerIds.includes(p.id);
                  return (
                    <Chip
                      key={p.id}
                      size="small"
                      icon={<Checkbox size="small" checked={picked} sx={{ p: 0, ml: 0.5, color: "rgba(255,255,255,0.4)", "&.Mui-checked": { color: "#bb99ff" } }} />}
                      label={p.name}
                      onClick={() => {
                        playClickSound();
                        setTargetAll(false);
                        setSelectedPlayerIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]));
                      }}
                      sx={{ fontSize: 11, fontWeight: "bold", bgcolor: picked ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.06)", color: picked ? "#e9d5ff" : "rgba(255,255,255,0.7)" }}
                    />
                  );
                })}
              </Stack>

              <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0 }}>
                <Button
                  size="small"
                  startIcon={<PlayArrowRoundedIcon />}
                  onClick={() => {
                    playChapterPageAudio(chapterSettings.pageSound);
                    setLiveChapter(activeChapter);
                    setActiveSlideIdx(activeSlideIdx);
                    setIsLiveBroadcasting(false);
                    setIsPlayerLockedLive(false);
                    setDrawerOpen(false);
                    setViewMode("theater");
                  }}
                  sx={{ borderRadius: 99, px: 2, fontSize: 12, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.1)", color: "white" }}
                >
                  預覽
                </Button>
                <Button
                  size="small"
                  disabled={isSendingBroadcast}
                  startIcon={<CastConnectedRoundedIcon />}
                  onClick={() => handleBroadcastPresent(activeChapter)}
                  sx={{ borderRadius: 99, px: 2.25, fontSize: 12, fontWeight: 900, bgcolor: "#bb99ff", color: "#0f172a", "&:hover": { bgcolor: "#c9adff" } }}
                >
                  {isSendingBroadcast ? "傳送中..." : "廣播"}
                </Button>
              </Stack>
            </Box>
          </Box>
        )}
      </Box>

      {/* OVERLAY 1: Chapter Global Settings */}
      {globalSettingsOpen && activeChapter && (
        <Box onClick={() => setGlobalSettingsOpen(false)} sx={{ position: "fixed", inset: 0, zIndex: 350, bgcolor: "rgba(10,12,22,0.8)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", p: 3 }}>
          <Box onClick={(e) => e.stopPropagation()} sx={{ width: "100%", maxWidth: 520, maxHeight: "86vh", overflowY: "auto", borderRadius: 3.5, bgcolor: "#25293e", border: "1px solid rgba(187,153,255,0.4)", p: 2.5, boxShadow: 18 }}>
            <Stack spacing={1.4}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Stack direction="row" alignItems="center" spacing={1}>
                  <TuneRoundedIcon sx={{ color: "#bb99ff" }} />
                  <Typography sx={{ fontSize: 15, fontWeight: 900 }}>章節全域預設與音效</Typography>
                </Stack>
                <IconButton size="small" onClick={() => setGlobalSettingsOpen(false)} sx={{ color: "rgba(255,255,255,0.6)" }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>

              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8", mb: 0.55 }}>章節換頁音效</Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {(
                    [
                      { id: "switch", label: "翻頁切場音" },
                      { id: "click", label: "清脆點擊音" },
                      { id: "turn", label: "低沉鐘鳴" },
                      { id: "none", label: "完全靜音" },
                    ] as const
                  ).map((opt) => (
                    <Chip
                      key={opt.id}
                      size="small"
                      label={opt.label}
                      onClick={() => {
                        playChapterPageAudio(opt.id);
                        updateChapterSettings({ pageSound: opt.id });
                      }}
                      sx={{ height: 24, fontSize: 11, fontWeight: "bold", bgcolor: chapterSettings.pageSound === opt.id ? "#38bdf8" : "rgba(255,255,255,0.08)", color: chapterSettings.pageSound === opt.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                    />
                  ))}
                </Stack>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8", mb: 0.55 }}>預設轉場與字體</Typography>
                <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap mb={0.6}>
                  {TRANSITION_OPTIONS.slice(0, 8).map((opt) => (
                    <Chip
                      key={opt.id}
                      size="small"
                      label={opt.label}
                      onClick={() => {
                        playClickSound();
                        updateChapterSettings({ defaultTransition: opt.id });
                      }}
                      sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: chapterSettings.defaultTransition === opt.id ? "#60a5fa" : "rgba(255,255,255,0.08)", color: chapterSettings.defaultTransition === opt.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                    />
                  ))}
                </Stack>
                <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                  {FONT_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.id}
                      size="small"
                      label={opt.label}
                      onClick={() => {
                        playClickSound();
                        updateChapterSettings({ defaultFontStyle: opt.id });
                      }}
                      sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: chapterSettings.defaultFontStyle === opt.id ? "#bb99ff" : "rgba(255,255,255,0.08)", color: chapterSettings.defaultFontStyle === opt.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                    />
                  ))}
                </Stack>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8", mb: 0.55 }}>預設立繪基準尺寸</Typography>
                <Stack direction="row" spacing={0.45} flexWrap="wrap" useFlexGap>
                  {PORTRAIT_SIZE_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.id}
                      size="small"
                      label={opt.label}
                      onClick={() => {
                        playClickSound();
                        updateChapterSettings({ defaultPortraitSize: opt.id });
                      }}
                      sx={{ height: 22, fontSize: 10.5, fontWeight: "bold", bgcolor: chapterSettings.defaultPortraitSize === opt.id ? "#fbbf24" : "rgba(255,255,255,0.08)", color: chapterSettings.defaultPortraitSize === opt.id ? "#0f172a" : "rgba(255,255,255,0.75)" }}
                    />
                  ))}
                </Stack>
              </Box>

              <Stack direction="row" justifyContent="space-between" pt={0.75}>
                <Button size="small" onClick={() => setGlobalSettingsOpen(false)} sx={{ borderRadius: 99, px: 2, color: "rgba(255,255,255,0.68)" }}>
                  僅儲存預設
                </Button>
                <Button size="small" startIcon={<DoneAllRoundedIcon />} onClick={handleApplyGlobalDefaultsToAll} sx={{ borderRadius: 99, px: 2.25, fontWeight: 900, bgcolor: "#bb99ff", color: "#0f172a" }}>
                  全套用至本章全部頁面
                </Button>
              </Stack>
            </Stack>
          </Box>
        </Box>
      )}

      {/* OVERLAY 2: Selective Apply Current Slide Style with Target Range */}
      {applyAllModalOpen && activeChapter && activeSlide && (
        <Box onClick={() => setApplyAllModalOpen(false)} sx={{ position: "fixed", inset: 0, zIndex: 350, bgcolor: "rgba(10,12,22,0.8)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", p: 3 }}>
          <Box onClick={(e) => e.stopPropagation()} sx={{ width: "100%", maxWidth: 460, borderRadius: 3.5, bgcolor: "#25293e", border: "1px solid rgba(251,191,36,0.45)", p: 2.5, boxShadow: 18 }}>
            <Stack spacing={1.35}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Stack direction="row" alignItems="center" spacing={1}>
                  <DoneAllRoundedIcon sx={{ color: "#fbbf24" }} />
                  <Typography sx={{ fontSize: 15, fontWeight: 900 }}>批次套用第 #{activeSlideIdx + 1} 頁設定</Typography>
                </Stack>
                <IconButton size="small" onClick={() => setApplyAllModalOpen(false)} sx={{ color: "rgba(255,255,255,0.6)" }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>

              {/* Range toggle: entire chapter vs from current slide onward */}
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.6, p: 0.4, borderRadius: 99, bgcolor: "rgba(0,0,0,0.34)" }}>
                <Button
                  size="small"
                  onClick={() => { playClickSound(); setApplyTargetRange("all"); }}
                  sx={{ borderRadius: 99, fontSize: 11, fontWeight: 900, bgcolor: applyTargetRange === "all" ? "#fbbf24" : "transparent", color: applyTargetRange === "all" ? "#0f172a" : "rgba(255,255,255,0.7)" }}
                >
                  整章全部 {activeChapter.slides.length} 頁
                </Button>
                <Button
                  size="small"
                  onClick={() => { playClickSound(); setApplyTargetRange("fromHere"); }}
                  sx={{ borderRadius: 99, fontSize: 11, fontWeight: 900, bgcolor: applyTargetRange === "fromHere" ? "#38bdf8" : "transparent", color: applyTargetRange === "fromHere" ? "#0f172a" : "rgba(255,255,255,0.7)" }}
                >
                  僅第 #{activeSlideIdx + 1} 頁及之後
                </Button>
              </Box>

              <Stack spacing={0.55}>
                {(
                  [
                    { key: "atmosphere", label: "濾鏡、迷霧光影、環境粒子與畫面裝飾" },
                    { key: "typography", label: "字幕框、名牌樣式、字體、文字動畫與紙質" },
                    { key: "camera", label: "換頁轉場、鏡頭運鏡與立繪進場情緒" },
                    { key: "background", label: "場景背景圖" },
                    { key: "portraits", label: "左中右立繪圖片、外觀濾鏡與翻轉" },
                  ] as const
                ).map((item) => {
                  const checked = applyAllScopes[item.key];
                  return (
                    <Box
                      key={item.key}
                      onClick={() => {
                        playClickSound();
                        setApplyAllScopes((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
                      }}
                      sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.25, py: 0.7, borderRadius: 2, cursor: "pointer", bgcolor: checked ? "rgba(251,191,36,0.14)" : "rgba(255,255,255,0.04)", border: checked ? "1px solid rgba(251,191,36,0.45)" : "1px solid transparent" }}
                    >
                      <Checkbox size="small" checked={checked} sx={{ p: 0.2, color: "rgba(255,255,255,0.4)", "&.Mui-checked": { color: "#fbbf24" } }} />
                      <Typography sx={{ fontSize: 12, fontWeight: "bold" }}>{item.label}</Typography>
                    </Box>
                  );
                })}
              </Stack>

              <Stack direction="row" justifyContent="flex-end" spacing={1} pt={0.4}>
                <Button size="small" onClick={() => setApplyAllModalOpen(false)} sx={{ borderRadius: 99, px: 2, color: "rgba(255,255,255,0.68)" }}>
                  取消
                </Button>
                <Button size="small" onClick={handleExecuteApplyToAll} sx={{ borderRadius: 99, px: 2.5, fontWeight: 900, bgcolor: "#fbbf24", color: "#0f172a" }}>
                  立即套用
                </Button>
              </Stack>
            </Stack>
          </Box>
        </Box>
      )}

      {/* OVERLAY 3: Directive-Capable Plaintext Script Batch Splitter */}
      {scriptModalOpen && (
        <Box onClick={() => setScriptModalOpen(false)} sx={{ position: "fixed", inset: 0, zIndex: 350, bgcolor: "rgba(10,12,22,0.8)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", p: 3 }}>
          <Box onClick={(e) => e.stopPropagation()} sx={{ width: "100%", maxWidth: 560, borderRadius: 3.5, bgcolor: "#25293e", border: "1px solid rgba(52,211,153,0.4)", p: 2.5, boxShadow: 18 }}>
            <Stack spacing={1.4}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Stack direction="row" alignItems="center" spacing={1}>
                  <AutoStoriesRoundedIcon sx={{ color: "#34d399" }} />
                  <Typography sx={{ fontSize: 15, fontWeight: 900 }}>指令式劇本批次拆頁</Typography>
                </Stack>
                <IconButton size="small" onClick={() => setScriptModalOpen(false)} sx={{ color: "rgba(255,255,255,0.6)" }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>

              <Typography sx={{ fontSize: 11.5, color: "rgba(255,255,255,0.7)", lineHeight: 1.55 }}>
                每行一頁，支援對話格式「角色名：台詞」與指令格式：[電影: 主標 | 副標 | 內文]、[文書: 標題 | 落款 | 內文]、[宣告: 標題 | 副標]、[特寫: 地點 | 副標]。
              </Typography>

              <textarea
                value={scriptDraft}
                onChange={(e) => setScriptDraft(e.target.value)}
                rows={10}
                placeholder={"[電影: 第一章・迷霧幽林 | 霜月三日]\n旁白：林間**白霧**漸濃，前方火光微微搖曳。\n安柏：大家停下腳步，那裡好像有人影。\n德魯普：讓我先過去探路！\n[文書: 殘破的警告信 | 守林人留 | 切勿在入夜後踏入北側古墓。]\n[宣告: 任務開啟 | 調查北側古墓]"}
                className="w-full rounded-2xl bg-black/40 border border-white/15 p-3 text-xs text-white outline-none resize-none focus:border-[#34d399] leading-relaxed"
              />

              <Stack direction="row" justifyContent="flex-end" spacing={1}>
                <Button size="small" onClick={() => setScriptModalOpen(false)} sx={{ borderRadius: 99, px: 2, color: "rgba(255,255,255,0.68)" }}>
                  取消
                </Button>
                <Button size="small" disabled={!scriptDraft.trim()} onClick={handleBatchGenerateFromScript} sx={{ borderRadius: 99, px: 2.5, fontWeight: 900, bgcolor: "#34d399", color: "#0f172a" }}>
                  立即產生分鏡
                </Button>
              </Stack>
            </Stack>
          </Box>
        </Box>
      )}
    </Box>
  );
}