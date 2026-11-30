import { memo, useEffect, useRef, useState, useMemo } from "react";
import { Image as ObrImage } from "@owlbear-rodeo/sdk";
import { Box, Stack, Typography, Chip, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import {
  MapTheaterState,
  MapBeatTokenCue,
  MapLocationCardStyle,
  TokenCutsceneAction,
  TokenBubbleType,
  TokenRevealStyle,
  TokenMoveStyle,
  TokenPathCurve,
  MapCameraDrift,
  MapBeatTransition,
  MapBubbleTheme,
  SlideImpact,
  SlidePortraitEffect,
  SlideTextAnimation,
  SlideTypewriterSpeed,
  SlideTextSize,
} from "../helpers/slideshowStore";
import {
  resolveFontFamily,
  TheaterColorGradeLayer,
  TheaterFrameOverlay,
  TheaterImpactOverlay,
} from "./TheaterEffectsLayer";
import { CanvasAtmosphereLayer } from "./CanvasAtmosphereLayer";

export interface ActiveTokenGlide {
  tokenId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  curve: TokenPathCurve;
  moveStyle: TokenMoveStyle;
  startTime: number;
  delayMs?: number;
  durationMs: number;
}

export interface CameraCommand {
  x: number;
  y: number;
  viewWidth: number;
  durationMs: number;
  seq: number;
}

export interface InlinePromptState {
  mode: "bubble" | "narration";
  tokenId?: string;
  name?: string;
  text: string;
}

export interface MapCutsceneStageProps {
  role: "GM" | "PLAYER";
  sceneItems: ObrImage[];
  sceneDpi: number;
  theaterState: MapTheaterState;
  cameraCommand: CameraCommand | null;
  cleanPreview: boolean;
  stagingMode: boolean;
  motionActive?: boolean;
  selectedTokenId: string | null;
  draftCues: Record<string, MapBeatTokenCue>;
  activeGlides: Record<string, ActiveTokenGlide>;
  embersVisualItems?: ObrImage[];
  pendingPositions: Record<string, { x: number; y: number; ts: number }>;
  tokenActions: Record<string, { action: TokenCutsceneAction; key: number }>;
  tokenBubbles: Record<string, { bubble: TokenBubbleType; key: number }>;
  tokenReveals: Record<string, { style: TokenRevealStyle; key: number }>;
  impactEvent: { kind: SlideImpact; key: number };
  transitionKey: number;
  resetPositionsKey?: number;
  inlinePrompt: InlinePromptState | null;
  onSelectToken?: (tokenId: string | null) => void;
  onStageDoubleClick?: () => void;
  onTokenDoubleClick?: (token: ObrImage) => void;
  onCameraCommit?: (cam: { x: number; y: number; viewWidth: number }, immediate: boolean) => void;
  onCameraStream?: (cam: { x: number; y: number; viewWidth: number }) => void;
  onPanCancelFollow?: () => void;
  onDraftGhostMove?: (tokenId: string, x: number, y: number) => void;
  onDirectTokenDrag?: (tokenId: string, x: number, y: number, done: boolean) => void;
  onInlinePromptChange?: (next: InlinePromptState | null) => void;
  onInlinePromptSubmit?: (prompt: InlinePromptState) => void;
}

interface RichSegment {
  text: string;
  highlight: boolean;
}

type BubbleSide = "top" | "bottom" | "left" | "right";

export function getTokenWorldMetrics(
  item: ObrImage,
  livePos: { x: number; y: number },
  sceneDpi: number,
  scaleMult = 1
) {
  const itemDpi = item.grid?.dpi || sceneDpi || 150;
  const worldW = (item.image.width / itemDpi) * sceneDpi;
  const worldH = (item.image.height / itemDpi) * sceneDpi;
  const offX = ((item.grid?.offset?.x || 0) / itemDpi) * sceneDpi;
  const offY = ((item.grid?.offset?.y || 0) / itemDpi) * sceneDpi;
  const sx = (item.scale?.x ?? 1) * scaleMult;
  const sy = (item.scale?.y ?? 1) * scaleMult;

  const centerX = livePos.x + (-offX + worldW / 2) * (item.scale?.x ?? 1);
  const centerY = livePos.y + (-offY + worldH / 2) * (item.scale?.y ?? 1);
  const halfW = Math.abs((worldW * sx) / 2);
  const halfH = Math.abs((worldH * sy) / 2);

  return {
    worldW,
    worldH,
    offX,
    offY,
    sx,
    sy,
    baseSx: item.scale?.x ?? 1,
    baseSy: item.scale?.y ?? 1,
    centerX,
    centerY,
    leftX: centerX - halfW,
    rightX: centerX + halfW,
    topY: centerY - halfH,
    bottomY: centerY + halfH,
    visualWidth: Math.abs(worldW * sx),
  };
}

export function computeCurveControlPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curve: TokenPathCurve
) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  if (curve === "straight") return { cx: mx, cy: my };
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { cx: mx, cy: my };
  const nx = -dy / dist;
  const ny = dx / dist;
  const bend = curve === "arcLeft" ? dist * 0.28 : -dist * 0.28;
  return { cx: mx + nx * bend, cy: my + ny * bend };
}

export function evaluateBezierPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curve: TokenPathCurve,
  u: number
) {
  if (curve === "straight") {
    return { x: x1 + (x2 - x1) * u, y: y1 + (y2 - y1) * u };
  }
  const { cx, cy } = computeCurveControlPoint(x1, y1, x2, y2, curve);
  const inv = 1 - u;
  return {
    x: inv * inv * x1 + 2 * inv * u * cx + u * u * x2,
    y: inv * inv * y1 + 2 * inv * u * cy + u * u * y2,
  };
}

function easeMovement(u: number, style: TokenMoveStyle): number {
  const c = Math.max(0, Math.min(1, u));
  if (style === "teleport") return c >= 0.45 ? 1 : 0;
  if (style === "dash") return 1 - Math.pow(1 - c, 3);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function easeCamera(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return 1 - Math.pow(1 - c, 3);
}

function parseRichSegments(raw: string): RichSegment[] {
  if (!raw) return [];
  const parts = raw.split(/(\*\*[^*]+\*\*)/g);
  const out: RichSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      out.push({ text: part.slice(2, -2), highlight: true });
    } else {
      out.push({ text: part, highlight: false });
    }
  }
  return out;
}

function renderSlicedRichText(
  segments: RichSegment[],
  maxChars: number,
  highlightColor: string
) {
  let remaining = maxChars;
  return segments.map((seg, idx) => {
    if (remaining <= 0) return null;
    const chunk = seg.text.slice(0, remaining);
    remaining -= chunk.length;
    if (!seg.highlight) return <span key={idx}>{chunk}</span>;
    return (
      <span
        key={idx}
        style={{
          color: highlightColor,
          fontWeight: 900,
          textShadow: `0 0 12px ${highlightColor}55`,
        }}
      >
        {chunk}
      </span>
    );
  });
}

export function resolveTypewriterMs(speed: SlideTypewriterSpeed): number {
  switch (speed) {
    case "fast": return 30;
    case "normal": return 65;
    case "leisurely": return 115;
    case "slow": return 185;
    case "crawl": return 300;
    case "instant":
    default:
      return 0;
  }
}

function resolveTextAnimClass(anim: SlideTextAnimation): string | undefined {
  switch (anim) {
    case "blurReveal": return "text-blur-reveal";
    case "floatUp": return "text-float-up";
    case "wipeLeft": return "text-wipe-left";
    case "tremble": return "text-tremble";
    case "goldGlow": return "text-gold-glow";
    case "slamIn": return "text-slam-in";
    case "glitchText": return "text-glitch-shift";
    case "waveFloat": return "text-wave-pulse";
    default: return undefined;
  }
}

function resolveTransitionClass(transition?: MapBeatTransition): string | undefined {
  switch (transition) {
    case "fade": return "slide-fade-in";
    case "blackout": return "slide-blackout-in";
    case "whiteout": return "slide-whiteout-in";
    case "iris": return "slide-iris-in";
    case "blurIn": return "slide-blur-in";
    case "slashCut": return "slide-slash-in";
    case "curtain": return "slide-curtain-in";
    case "slideLeft": return "slide-push-left";
    case "slideRight": return "slide-push-right";
    case "verticalCurtain": return "slide-vertical-curtain";
    case "glitch": return "slide-glitch-in";
    case "burnIn": return "slide-burn-in";
    case "holyBloom": return "slide-holy-bloom";
    case "bloodWash": return "slide-blood-wash";
    case "swirlIn": return "slide-swirl-in";
    case "none":
    default:
      return undefined;
  }
}
const ALL_TRANSITION_CLASSES = [
  "slide-fade-in",
  "slide-blackout-in",
  "slide-whiteout-in",
  "slide-iris-in",
  "slide-blur-in",
  "slide-slash-in",
  "slide-curtain-in",
  "slide-push-left",
  "slide-push-right",
  "slide-vertical-curtain",
  "slide-glitch-in",
  "slide-burn-in",
  "slide-holy-bloom",
  "slide-blood-wash",
  "slide-swirl-in",
];
function resolveTokenVisualFilter(effect?: SlidePortraitEffect): string | undefined {
  switch (effect) {
    case "silhouette":
      return "brightness(0) drop-shadow(0 0 16px rgba(187,153,255,0.52))";
    case "ghost":
      return "sepia(0.35) hue-rotate(155deg) saturate(1.7) brightness(1.15) drop-shadow(0 0 20px rgba(56,189,248,0.85))";
    case "stone":
      return "grayscale(1) contrast(1.28) brightness(0.88)";
    case "holy":
      return "brightness(1.12) saturate(1.18) drop-shadow(0 0 22px rgba(253,224,71,0.9))";
    case "crimsonAura":
      return "contrast(1.12) saturate(1.2) drop-shadow(0 0 22px rgba(220,38,38,0.92))";
    case "normal":
    default:
      return undefined;
  }
}

function getActionClass(action?: TokenCutsceneAction): string | undefined {
  if (!action || action === "none") return undefined;
  return `tok-act-${action}`;
}

function resolveBubblePalette(theme: MapBubbleTheme, speakerColor: string) {
  switch (theme) {
    case "scroll":
      return {
        bg: "linear-gradient(165deg, #f3e6ce 0%, #e1ca9f 100%)",
        border: "#8c6b43",
        textCol: "#2b1d12",
        nameCol: "#6b2f12",
        highlightCol: "#991b1b",
        tailBg: "#e6d2ad",
        radius: 1.5,
        shadow: "0 12px 30px rgba(0,0,0,0.72)",
      };
    case "gilded":
      return {
        bg: "linear-gradient(180deg, rgba(22,20,30,0.95) 0%, rgba(12,11,18,0.98) 100%)",
        border: "rgba(212,175,55,0.84)",
        textCol: "#f8fafc",
        nameCol: "#f3d27a",
        highlightCol: "#fde047",
        tailBg: "rgba(14,12,20,0.98)",
        radius: 1.4,
        shadow: "0 14px 36px rgba(0,0,0,0.84)",
      };
    case "gothic":
      return {
        bg: "linear-gradient(180deg, rgba(16,8,14,0.95) 0%, rgba(8,5,10,0.98) 100%)",
        border: "rgba(185,28,28,0.84)",
        textCol: "#f8fafc",
        nameCol: "#fca5a5",
        highlightCol: "#fb7185",
        tailBg: "rgba(10,5,10,0.98)",
        radius: 1.2,
        shadow: "0 14px 36px rgba(0,0,0,0.88)",
      };
    case "arcane":
      return {
        bg: "linear-gradient(145deg, rgba(25,16,52,0.94) 0%, rgba(12,18,40,0.96) 100%)",
        border: "rgba(192,132,252,0.82)",
        textCol: "#f3e8ff",
        nameCol: "#d8b4fe",
        highlightCol: "#38bdf8",
        tailBg: "rgba(16,17,44,0.96)",
        radius: 2.2,
        shadow: "0 12px 34px rgba(88,28,135,0.65)",
      };
    case "frost":
      return {
        bg: "linear-gradient(160deg, rgba(16,38,56,0.9) 0%, rgba(10,24,40,0.94) 100%)",
        border: "rgba(125,211,252,0.82)",
        textCol: "#e0f2fe",
        nameCol: "#7dd3fc",
        highlightCol: "#bae6fd",
        tailBg: "rgba(12,28,45,0.94)",
        radius: 2,
        shadow: "0 12px 32px rgba(14,116,144,0.55)",
      };
    case "forest":
      return {
        bg: "linear-gradient(160deg, rgba(14,34,26,0.92) 0%, rgba(8,22,18,0.96) 100%)",
        border: "rgba(52,211,153,0.72)",
        textCol: "#ecfdf5",
        nameCol: "#6ee7b7",
        highlightCol: "#fde047",
        tailBg: "rgba(10,25,20,0.96)",
        radius: 2.4,
        shadow: "0 12px 30px rgba(6,78,59,0.55)",
      };
    case "flame":
      return {
        bg: "linear-gradient(160deg, rgba(42,14,10,0.94) 0%, rgba(20,8,8,0.97) 100%)",
        border: "rgba(249,115,22,0.85)",
        textCol: "#fff7ed",
        nameCol: "#fdba74",
        highlightCol: "#fde047",
        tailBg: "rgba(24,10,8,0.97)",
        radius: 1.6,
        shadow: "0 12px 34px rgba(185,28,28,0.62)",
      };
    case "comic":
      return {
        bg: "#fffdf7",
        border: "#0f172a",
        textCol: "#0f172a",
        nameCol: "#b91c1c",
        highlightCol: "#dc2626",
        tailBg: "#fffdf7",
        radius: 2.6,
        shadow: "4px 5px 0 rgba(15,23,42,0.92)",
      };
    case "telegraph":
      return {
        bg: "rgba(6,20,16,0.94)",
        border: "rgba(16,185,129,0.75)",
        textCol: "#a7f3d0",
        nameCol: "#34d399",
        highlightCol: "#fde047",
        tailBg: "rgba(6,20,16,0.94)",
        radius: 0.75,
        shadow: "0 10px 26px rgba(0,0,0,0.78)",
      };
    case "plain":
      return {
        bg: "transparent",
        border: "transparent",
        textCol: "#ffffff",
        nameCol: speakerColor,
        highlightCol: speakerColor,
        tailBg: "transparent",
        radius: 1,
        shadow: "none",
      };
    case "glass":
    default:
      return {
        bg: "rgba(13,17,30,0.9)",
        border: `${speakerColor}aa`,
        textCol: "#f8fafc",
        nameCol: speakerColor,
        highlightCol: speakerColor,
        tailBg: "rgba(13,17,30,0.92)",
        radius: 2.75,
        shadow: "0 12px 32px rgba(0,0,0,0.75)",
      };
  }
}

const TokenEmotionBubble = memo(function TokenEmotionBubble({
  type,
  scaleInverse,
}: {
  type: TokenBubbleType;
  scaleInverse: number;
}) {
  if (!type || type === "none") return null;

  const renderGlyph = () => {
    switch (type) {
      case "exclaim":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 4v10" stroke="#fbbf24" strokeWidth="3.4" strokeLinecap="round" />
            <circle cx="12" cy="19" r="2.2" fill="#fbbf24" />
          </svg>
        );
      case "question":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M9 8.5a3.2 3.2 0 0 1 6 1.2c0 2-3 2.5-3 4.5" stroke="#38bdf8" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="12" cy="18.8" r="1.9" fill="#38bdf8" />
          </svg>
        );
      case "anger":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M5 10c2.5 0 4-1.5 4-4M19 10c-2.5 0-4-1.5-4-4M5 14c2.5 0 4 1.5 4 4M19 14c-2.5 0-4 1.5-4 4" stroke="#fb7185" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        );
      case "silence":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <circle cx="6.5" cy="12" r="2" fill="#e2e8f0" />
            <circle cx="12" cy="12" r="2" fill="#e2e8f0" />
            <circle cx="17.5" cy="12" r="2" fill="#e2e8f0" />
          </svg>
        );
      case "sweat":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 3.5C9 8.5 7 11.2 7 14.5a5 5 0 0 0 10 0C17 11.2 15 8.5 12 3.5Z" fill="#60a5fa" />
          </svg>
        );
      case "idea":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 3v3M12 18v3M4.5 12h3M16.5 12h3M6.8 6.8l2 2M15.2 15.2l2 2M17.2 6.8l-2 2M8.8 15.2l-2 2" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="12" cy="12" r="3" fill="#fde047" />
          </svg>
        );
      case "heart":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 19.5s-6.8-4.2-6.8-9.2a3.9 3.9 0 0 1 6.8-2.6 3.9 3.9 0 0 1 6.8 2.6c0 5-6.8 9.2-6.8 9.2Z" fill="#f472b6" />
          </svg>
        );
      case "danger":
      default:
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 4 3 19h18L12 4Z" stroke="#ef4444" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M12 10v4" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="12" cy="16.8" r="1.2" fill="#ef4444" />
          </svg>
        );
    }
  };

  return (
    <Box
      sx={{
        position: "absolute",
        left: "50%",
        top: 0,
        transformOrigin: "bottom center",
        transform: `scale(${scaleInverse}) translateY(-10px)`,
        pointerEvents: "none",
        zIndex: 30,
      }}
    >
      <Box
        className="tok-bubble-pop"
        sx={{
          position: "relative",
          left: "50%",
          width: 40,
          height: 36,
          borderRadius: "14px",
          bgcolor: "rgba(14,18,30,0.92)",
          border: "2px solid rgba(255,255,255,0.28)",
          boxShadow: "0 8px 20px rgba(0,0,0,0.7)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {renderGlyph()}
      </Box>
    </Box>
  );
});

// Project native Embers scene and local items directly into cutscene world space
const EmbersProjectedItem = memo(function EmbersProjectedItem({
  item,
  sceneDpi,
}: {
  item: ObrImage;
  sceneDpi: number;
}) {
  if (item.visible === false) return null;
  const itemDpi = item.grid?.dpi || sceneDpi || 150;
  const worldW = (item.image.width / itemDpi) * sceneDpi;
  const worldH = (item.image.height / itemDpi) * sceneDpi;
  const offX = ((item.grid?.offset?.x || 0) / itemDpi) * sceneDpi;
  const offY = ((item.grid?.offset?.y || 0) / itemDpi) * sceneDpi;
  const sx = item.scale?.x ?? 1;
  const sy = item.scale?.y ?? 1;
  const isVideo =
    item.image.mime === "video/webm" || item.image.url.toLowerCase().includes(".webm");

  return (
    <Box
      sx={{
        position: "absolute",
        left: item.position.x,
        top: item.position.y,
        transformOrigin: "0 0",
        transform: `rotate(${item.rotation || 0}deg) scale(${sx}, ${sy})`,
        pointerEvents: "none",
        zIndex: 46,
      }}
    >
      <Box
        sx={{
          position: "absolute",
          left: -offX,
          top: -offY,
          width: worldW,
          height: worldH,
          pointerEvents: "none",
        }}
      >
        {isVideo ? (
          <video
            src={item.image.url}
            autoPlay
            loop
            muted
            playsInline
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              objectFit: "fill",
              pointerEvents: "none",
            }}
          />
        ) : (
          <img
            src={item.image.url}
            alt=""
            draggable={false}
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              objectFit: "fill",
              pointerEvents: "none",
            }}
          />
        )}
      </Box>
    </Box>
  );
});

export const MapCutsceneStage = memo(function MapCutsceneStage({
  role,
  sceneItems,
  sceneDpi,
  theaterState,
  cameraCommand,
  cleanPreview,
  stagingMode,
  motionActive = true,
  selectedTokenId,
  draftCues,
  activeGlides,
  embersVisualItems = [],
  pendingPositions,
  tokenActions,
  tokenBubbles,
  tokenReveals,
  impactEvent,
  transitionKey,
  resetPositionsKey = 0,
  inlinePrompt,
  onSelectToken,
  onStageDoubleClick,
  onTokenDoubleClick,
  onCameraCommit,
  onCameraStream,
  onPanCancelFollow,
  onDraftGhostMove,
  onDirectTokenDrag,
  onInlinePromptChange,
  onInlinePromptSubmit,
}: MapCutsceneStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const transitionWrapRef = useRef<HTMLDivElement | null>(null);
  const stageMotionRef = useRef<HTMLDivElement | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTransitionKeyRef = useRef<number>(transitionKey);
  const motionActiveRef = useRef<boolean>(motionActive);
  const smoothDriftRef = useRef({ scale: 1, x: 0, y: 0, rot: 0 });
  const worldLayerRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const speechBubbleRef = useRef<HTMLDivElement | null>(null);
  const speechBubbleBoxRef = useRef<HTMLDivElement | null>(null);
  const speechTailRef = useRef<HTMLDivElement | null>(null);
  const inlineBoxRef = useRef<HTMLDivElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const tokenDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const ghostDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pathDomRefs = useRef<Record<string, SVGGElement | null>>({});
  const liveGhostWrapRef = useRef<HTMLDivElement | null>(null);
  const liveGhostInnerRef = useRef<HTMLDivElement | null>(null);
  const liveGhostImgRef = useRef<HTMLImageElement | null>(null);
  const liveGhostPathRef = useRef<SVGPathElement | null>(null);
  const liveGhostDotRef = useRef<SVGCircleElement | null>(null);
  const liveDragPosRef = useRef<Record<string, { x: number; y: number }>>({});

  // Diff caches to skip redundant DOM writes on idle frames
  const lastWorldTransformRef = useRef<string>("");
  const lastSpotlightSigRef = useRef<string>("");
  const lastBubbleSigRef = useRef<string>("");
  const bubbleSizeRef = useRef<{ w: number; h: number }>({ w: 200, h: 64 });
  const tokenStreamStampRef = useRef<number>(0);

  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });
  const stageSizeRef = useRef(stageSize);
  useEffect(() => {
    stageSizeRef.current = stageSize;
    lastSpotlightSigRef.current = "";
    lastBubbleSigRef.current = "";
  }, [stageSize]);

  // Single authoritative camera controller refs
  const renderCamRef = useRef({ ...theaterState.camera });
  const driftStartTimeRef = useRef<number>(performance.now());
  const tweenRef = useRef<null | {
    from: { x: number; y: number; viewWidth: number };
    to: { x: number; y: number; viewWidth: number };
    start: number;
    duration: number;
  }>(null);
  const lastCmdSeqRef = useRef<number>(-1);
  const lastStateCamSigRef = useRef<string>("");

  const stateRef = useRef(theaterState);
  const itemsRef = useRef(sceneItems);
  // Initialize lookup map ref without nested generic brackets
  const initialItemMap: Map<string, ObrImage> = new Map();
  const itemMapRef = useRef(initialItemMap);
  const pendingRef = useRef(pendingPositions);
  const glidesRef = useRef(activeGlides);
  const draftCuesRef = useRef(draftCues);
  const liveGlideCoordsRef = useRef<Record<string, { x: number; y: number }>>({});
  const prevGlidingIdsRef = useRef<Set<string>>(new Set());
  const inlinePromptRef = useRef(inlinePrompt);
  const dpiRef = useRef(sceneDpi);
  const roleRef = useRef(role);
  const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const impactTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panStreamStampRef = useRef<number>(0);

  const dragRef = useRef<
    | null
    | { kind: "pan"; startX: number; startY: number; origCamX: number; origCamY: number }
    | {
        kind: "ghost" | "token";
        tokenId: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        moved: boolean;
      }
  >(null);

  useEffect(() => {
    stateRef.current = theaterState;
    lastSpotlightSigRef.current = "";
    lastBubbleSigRef.current = "";
  }, [theaterState]);

  useEffect(() => {
    itemsRef.current = sceneItems;
    const map = new Map<string, ObrImage>();
    for (const item of sceneItems) map.set(item.id, item);
    itemMapRef.current = map;
  }, [sceneItems]);

  useEffect(() => { pendingRef.current = pendingPositions; }, [pendingPositions]);
  useEffect(() => { glidesRef.current = activeGlides; }, [activeGlides]);
  useEffect(() => { draftCuesRef.current = draftCues; }, [draftCues]);
  useEffect(() => { inlinePromptRef.current = inlinePrompt; }, [inlinePrompt]);
  useEffect(() => { dpiRef.current = sceneDpi; }, [sceneDpi]);
  useEffect(() => { roleRef.current = role; }, [role]);

  useEffect(() => {
    driftStartTimeRef.current = performance.now();
  }, [theaterState.cameraDrift, transitionKey, cameraCommand?.seq]);
  useEffect(() => {
    motionActiveRef.current = motionActive;
    if (motionActive) {
      driftStartTimeRef.current = performance.now();
    }
  }, [motionActive]);

  // Apply beat transition class imperatively so stage DOM and canvas never remount
  useEffect(() => {
    if (transitionKey === lastTransitionKeyRef.current) return;
    lastTransitionKeyRef.current = transitionKey;
    const cls = resolveTransitionClass(stateRef.current.transition);
    const el = transitionWrapRef.current;
    if (!el) return;
    el.classList.remove(...ALL_TRANSITION_CLASSES);
    if (!cls) return;
    void el.offsetWidth;
    el.classList.add(cls);
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      el.classList.remove(cls);
    }, 860);
  }, [transitionKey]);
  // Snap tokens cleanly to real scene coordinates when staging ghosts are cleared
  useEffect(() => {
    if (!resetPositionsKey) return;
    liveGlideCoordsRef.current = {};
    prevGlidingIdsRef.current.clear();
    for (const item of itemsRef.current) {
      const domEl = tokenDomRefs.current[item.id];
      if (domEl) {
        domEl.style.left = `${item.position.x}px`;
        domEl.style.top = `${item.position.y}px`;
      }
    }
  }, [resetPositionsKey]);

  useEffect(() => {
    if (inlinePrompt) {
      window.setTimeout(() => inlineInputRef.current?.focus(), 20);
    }
  }, [inlinePrompt]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const syncDims = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setStageSize({ w: el.clientWidth, h: el.clientHeight });
      }
    };
    syncDims();
    const ro = new ResizeObserver(syncDims);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Respond to explicit camera commands
  useEffect(() => {
    if (!cameraCommand || cameraCommand.seq === lastCmdSeqRef.current) return;
    lastCmdSeqRef.current = cameraCommand.seq;
    const target = {
      x: cameraCommand.x,
      y: cameraCommand.y,
      viewWidth: cameraCommand.viewWidth,
    };
    lastStateCamSigRef.current = `${Math.round(target.x)}:${Math.round(target.y)}:${Math.round(target.viewWidth)}`;

    if (cameraCommand.durationMs <= 16) {
      tweenRef.current = null;
      renderCamRef.current = target;
    } else {
      tweenRef.current = {
        from: { ...renderCamRef.current },
        to: target,
        start: performance.now(),
        duration: cameraCommand.durationMs,
      };
    }
  }, [cameraCommand]);

  // Respond to incoming state camera updates and snap cleanly on initial mount
  useEffect(() => {
    const cam = theaterState.camera;
    const sig = `${Math.round(cam.x)}:${Math.round(cam.y)}:${Math.round(cam.viewWidth)}`;
    if (sig === lastStateCamSigRef.current) return;
    const isFirstSync = lastStateCamSigRef.current === "";
    lastStateCamSigRef.current = sig;

    if (dragRef.current?.kind === "pan") return;

    const durSec = isFirstSync ? 0 : (theaterState.cameraDurationSec ?? 0.65);
    const durMs = Math.max(0, Math.min(5000, Math.round(durSec * 1000)));
    if (durMs <= 16) {
      tweenRef.current = null;
      renderCamRef.current = { ...cam };
    } else {
      tweenRef.current = {
        from: { ...renderCamRef.current },
        to: { ...cam },
        start: performance.now(),
        duration: durMs,
      };
    }
  }, [
    theaterState.camera.x,
    theaterState.camera.y,
    theaterState.camera.viewWidth,
    theaterState.cameraDurationSec,
  ]);

  // Trigger decoupled wrapper impacts without remounting tokens
  useEffect(() => {
    const kind = impactEvent.kind;
    if (!kind || kind === "none" || impactEvent.key === 0) return;
    if (
      kind === "shake" ||
      kind === "heavyShake" ||
      kind === "chromatic" ||
      kind === "zoomPunch" ||
      kind === "timeFreeze"
    ) {
      const el = stageMotionRef.current;
      if (!el) return;
      const allCls = [
        "slide-impact-shake",
        "slide-impact-heavy-shake",
        "slide-impact-chromatic",
        "slide-impact-zoom-punch",
        "slide-impact-time-freeze",
      ];
      el.classList.remove(...allCls);
      void el.offsetWidth;
      const cls =
        kind === "heavyShake"
          ? "slide-impact-heavy-shake"
          : kind === "chromatic"
          ? "slide-impact-chromatic"
          : kind === "zoomPunch"
          ? "slide-impact-zoom-punch"
          : kind === "timeFreeze"
          ? "slide-impact-time-freeze"
          : "slide-impact-shake";
      el.classList.add(cls);
      if (impactTimerRef.current) clearTimeout(impactTimerRef.current);
      impactTimerRef.current = setTimeout(
        () => {
          el.classList.remove(cls);
        },
        kind === "timeFreeze" ? 1700 : 720
      );
    }
  }, [impactEvent]);

  // Typewriter text reveal with recalibrated Chinese speeds
  const textAnimation: SlideTextAnimation = theaterState.textAnimation || "none";
  const typewriterSpeed: SlideTypewriterSpeed = theaterState.typewriterSpeed || "normal";
  const richSegments = useMemo(() => parseRichSegments(theaterState.caption || ""), [theaterState.caption]);
  const plainLength = useMemo(
    () => richSegments.reduce((sum, s) => sum + s.text.length, 0),
    [richSegments]
  );
  const [revealedCount, setRevealedCount] = useState<number>(plainLength);

  useEffect(() => {
    const stepMs = resolveTypewriterMs(typewriterSpeed);
    const useTw = textAnimation === "typewriter" && stepMs > 0 && plainLength > 0;
    if (!useTw) {
      setRevealedCount(plainLength);
      return;
    }
    setRevealedCount(0);
    const timer = window.setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= plainLength) {
          window.clearInterval(timer);
          return plainLength;
        }
        return prev + 1;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [theaterState.caption, theaterState.speakerTokenId, textAnimation, typewriterSpeed, plainLength]);

  const visibleSceneItems = useMemo(() => {
    return sceneItems.filter((item) => (role === "GM" && !cleanPreview ? true : item.visible));
  }, [sceneItems, role, cleanPreview]);

  const hasOverheadSpeech =
    theaterState.speechMode !== "narration" &&
    Boolean(theaterState.speakerTokenId) &&
    Boolean(theaterState.caption.trim()) &&
    visibleSceneItems.some((i) => i.id === theaterState.speakerTokenId);

  // Measure speech bubble natural size via ResizeObserver so the 60fps loop never forces layout reflow
  useEffect(() => {
    const box = speechBubbleBoxRef.current;
    if (!hasOverheadSpeech || !box) return;

    const updateDims = () => {
      if (box.clientWidth > 0 && box.clientHeight > 0) {
        bubbleSizeRef.current = { w: box.clientWidth, h: box.clientHeight };
        lastBubbleSigRef.current = "";
      }
    };
    updateDims();
    const ro = new ResizeObserver(updateDims);
    ro.observe(box);
    return () => ro.disconnect();
  }, [
    hasOverheadSpeech,
    theaterState.caption,
    theaterState.speakerTokenId,
    theaterState.showSpeakerName,
    theaterState.bubbleTheme,
    theaterState.textSize,
    theaterState.fontStyle,
  ]);

  // Single 60 FPS RAF loop with O(1) lookups, zero reflow, delayed glides, and 4-way smart speech bubble
  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      const state = stateRef.current;
      const { w, h } = stageSizeRef.current;
      const itemMap = itemMapRef.current;
      const pending = pendingRef.current;
      const glides = glidesRef.current;
      const dpi = dpiRef.current;

      const activeCoords = liveGlideCoordsRef.current;
      const currentGlideIds = new Set(Object.keys(glides));

      const resolveLivePos = (item: ObrImage) =>
        liveDragPosRef.current[item.id] ||
        activeCoords[item.id] ||
        pending[item.id] ||
        item.position;

      // 1. Update delayed curved token glides and restore tokens cleanly when glides end
      for (const oldId of prevGlidingIdsRef.current) {
        if (!currentGlideIds.has(oldId)) {
          delete activeCoords[oldId];
          const domEl = tokenDomRefs.current[oldId];
          const item = itemMap.get(oldId);
          if (domEl && item && !(dragRef.current?.kind === "token" && dragRef.current.tokenId === oldId)) {
            const restPos = pending[oldId] || item.position;
            domEl.style.left = `${restPos.x}px`;
            domEl.style.top = `${restPos.y}px`;
          }
        }
      }
      prevGlidingIdsRef.current = currentGlideIds;

      for (const [id, g] of Object.entries(glides)) {
        const effectiveStart = g.startTime + (g.delayMs || 0);
        const rawU =
          now < effectiveStart
            ? 0
            : g.durationMs <= 0
            ? 1
            : Math.min(1, Math.max(0, (now - effectiveStart) / g.durationMs));
        const easedU = easeMovement(rawU, g.moveStyle);
        const pt = evaluateBezierPoint(g.fromX, g.fromY, g.toX, g.toY, g.curve, easedU);
        activeCoords[id] = pt;

        const domEl = tokenDomRefs.current[id];
        if (domEl && !(dragRef.current?.kind === "token" && dragRef.current.tokenId === id)) {
          domEl.style.left = `${pt.x}px`;
          domEl.style.top = `${pt.y}px`;
        }
      }

      // 2. Step camera tween and gate follow tracking behind active playback or motion preview
      const allowMotion = roleRef.current !== "GM" || motionActiveRef.current;

      const tw = tweenRef.current;
      if (tw && dragRef.current?.kind !== "pan") {
        const rawU = Math.min(1, Math.max(0, (now - tw.start) / tw.duration));
        const u = easeCamera(rawU);
        renderCamRef.current = {
          x: tw.from.x + (tw.to.x - tw.from.x) * u,
          y: tw.from.y + (tw.to.y - tw.from.y) * u,
          viewWidth: tw.from.viewWidth + (tw.to.viewWidth - tw.from.viewWidth) * u,
        };
        if (rawU >= 1) tweenRef.current = null;
      }

      if (allowMotion && state.followTokenId && dragRef.current?.kind !== "pan") {
        const followItem = itemMap.get(state.followTokenId);
        if (followItem) {
          const livePos = resolveLivePos(followItem);
          const met = getTokenWorldMetrics(followItem, livePos, dpi);
          const lerp = 0.095;
          renderCamRef.current.x += (met.centerX - renderCamRef.current.x) * lerp;
          renderCamRef.current.y += (met.centerY - renderCamRef.current.y) * lerp;
        }
      }

      // 3. Apply 12 camera motions with smooth exponential damping and edit-mode isolation
      const tSec = now / 1000;
      const driftElapsed = Math.max(0, (now - driftStartTimeRef.current) / 1000);
      const drift: MapCameraDrift = state.cameraDrift || "none";
      const strength = Math.max(0.2, Math.min(2, state.cameraDriftStrength ?? 1));
      let targetDriftScale = 1;
      let targetDriftX = 0;
      let targetDriftY = 0;
      let targetDriftRot = 0;

      if (allowMotion && dragRef.current?.kind !== "pan" && drift !== "none") {
        if (drift === "breathe") {
          targetDriftScale = 1 + 0.024 * strength * Math.sin(tSec * 0.9);
        } else if (drift === "handheld") {
          targetDriftScale = 1.03;
          targetDriftX = (Math.sin(tSec * 2.1) * 5 + Math.cos(tSec * 3.7) * 3) * strength;
          targetDriftY = (Math.cos(tSec * 1.9) * 4 + Math.sin(tSec * 3.1) * 2.5) * strength;
          targetDriftRot = Math.sin(tSec * 1.4) * 0.42 * strength;
        } else if (drift === "sway") {
          targetDriftScale = 1.05;
          targetDriftX = Math.sin(tSec * 0.85) * 11 * strength;
          targetDriftRot = Math.sin(tSec * 0.85) * 1.05 * strength;
        } else if (drift === "heartbeat") {
          const beatPhase = (tSec * 0.85) % 1;
          const pulse =
            beatPhase < 0.12
              ? Math.sin((beatPhase / 0.12) * Math.PI) * 0.032
              : beatPhase > 0.18 && beatPhase < 0.32
              ? Math.sin(((beatPhase - 0.18) / 0.14) * Math.PI) * 0.055
              : 0;
          targetDriftScale = 1.01 + pulse * strength;
        } else if (drift === "pushIn") {
          targetDriftScale = 1 + Math.min(0.36, driftElapsed * 0.022 * strength);
        } else if (drift === "pullOut") {
          targetDriftScale = Math.max(0.82, 1.24 - Math.min(0.36, driftElapsed * 0.022 * strength));
        } else if (drift === "panLeft") {
          targetDriftScale = 1.06;
          targetDriftX = Math.min(w * 0.18, driftElapsed * 18 * strength);
        } else if (drift === "panRight") {
          targetDriftScale = 1.06;
          targetDriftX = -Math.min(w * 0.18, driftElapsed * 18 * strength);
        } else if (drift === "diveIn") {
          targetDriftScale = 1 + Math.min(0.32, driftElapsed * 0.024 * strength);
          targetDriftX = -Math.min(w * 0.07, driftElapsed * 7 * strength);
          targetDriftY = -Math.min(h * 0.06, driftElapsed * 6 * strength);
          targetDriftRot = Math.min(2.4, driftElapsed * 0.25 * strength);
        } else if (drift === "dutchTilt") {
          targetDriftScale = 1.08;
          targetDriftRot = Math.sin(tSec * 0.55) * 3.6 * strength;
        } else if (drift === "chaseBump") {
          targetDriftScale = 1.06;
          targetDriftY = -Math.abs(Math.sin(tSec * 7.2)) * 7.5 * strength;
          targetDriftX = Math.sin(tSec * 3.6) * 5 * strength;
          targetDriftRot = Math.sin(tSec * 3.6) * 0.95 * strength;
        }
      }

      const sd = smoothDriftRef.current;
      if (dragRef.current?.kind === "pan") {
        sd.scale = 1;
        sd.x = 0;
        sd.y = 0;
        sd.rot = 0;
      } else {
        const damp = 0.14;
        sd.scale += (targetDriftScale - sd.scale) * damp;
        sd.x += (targetDriftX - sd.x) * damp;
        sd.y += (targetDriftY - sd.y) * damp;
        sd.rot += (targetDriftRot - sd.rot) * damp;
        if (Math.abs(sd.scale - targetDriftScale) < 0.0002) sd.scale = targetDriftScale;
        if (Math.abs(sd.x - targetDriftX) < 0.05) sd.x = targetDriftX;
        if (Math.abs(sd.y - targetDriftY) < 0.05) sd.y = targetDriftY;
        if (Math.abs(sd.rot - targetDriftRot) < 0.005) sd.rot = targetDriftRot;
      }

      const driftScale = sd.scale;
      const driftX = sd.x;
      const driftY = sd.y;
      const driftRot = sd.rot;

      const cam = renderCamRef.current;
      const baseScale = w / Math.max(200, cam.viewWidth);
      const finalScale = baseScale * driftScale;
      const uiScale = Math.max(0.7, Math.min(1.22, w / 960));

      if (worldLayerRef.current) {
        const nextTransform = `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0) rotate(${driftRot.toFixed(3)}deg) scale(${finalScale.toFixed(5)}) translate3d(${(-cam.x).toFixed(2)}px, ${(-cam.y).toFixed(2)}px, 0)`;
        if (nextTransform !== lastWorldTransformRef.current) {
          lastWorldTransformRef.current = nextTransform;
          worldLayerRef.current.style.transform = nextTransform;
        }
      }

      const projectWorld = (wx: number, wy: number) => ({
        sx: w / 2 + (wx - cam.x) * finalScale + driftX,
        sy: h / 2 + (wy - cam.y) * finalScale + driftY,
      });

      // 4. Proportional spotlight tracking with diff check
      if (spotlightRef.current && state.spotlightDim) {
        let sx = w / 2;
        let sy = h / 2;
        if (state.spotlightTokenId) {
          const spItem = itemMap.get(state.spotlightTokenId);
          if (spItem) {
            const livePos = resolveLivePos(spItem);
            const visualScale = state.tokenVisuals?.[spItem.id]?.scaleMult ?? 1;
            const met = getTokenWorldMetrics(spItem, livePos, dpi, visualScale);
            const pt = projectWorld(met.centerX, met.centerY);
            sx = pt.sx;
            sy = pt.sy;
          }
        }
        const spSig = `${Math.round(sx)}:${Math.round(sy)}:${w}`;
        if (spSig !== lastSpotlightSigRef.current) {
          lastSpotlightSigRef.current = spSig;
          const rInner = Math.round(w * 0.095);
          const rMid = Math.round(w * 0.19);
          const rOuter = Math.round(w * 0.38);
          spotlightRef.current.style.background = `radial-gradient(circle at ${sx}px ${sy}px, transparent ${rInner}px, rgba(4,6,14,0.36) ${rMid}px, rgba(4,6,14,0.85) ${rOuter}px)`;
        }
      }

      // 5. Smart 4-way speech bubble placement with directional tail and zero reflow
      if (
        speechBubbleRef.current &&
        state.speechMode !== "narration" &&
        state.speakerTokenId &&
        state.caption.trim()
      ) {
        const spItem = itemMap.get(state.speakerTokenId);
        if (spItem && (roleRef.current === "GM" || spItem.visible)) {
          const livePos = resolveLivePos(spItem);
          const visualScale = state.tokenVisuals?.[spItem.id]?.scaleMult ?? 1;
          const met = getTokenWorldMetrics(spItem, livePos, dpi, visualScale);

          const centerPt = projectWorld(met.centerX, met.centerY);
          const topPt = projectWorld(met.centerX, met.topY);
          const botPt = projectWorld(met.centerX, met.bottomY);
          const leftPt = projectWorld(met.leftX, met.centerY);
          const rightPt = projectWorld(met.rightX, met.centerY);

          const barRatio =
            state.frameOverlay === "wideCinema"
              ? 0.135
              : state.frameOverlay === "letterbox"
              ? 0.095
              : 0;
          const pad = 14;
          const minX = pad;
          const maxX = w - pad;
          const minY = h * barRatio + pad;
          const maxY = h - h * barRatio - pad;

          const rawW = bubbleSizeRef.current.w || 200;
          const rawH = bubbleSizeRef.current.h || 64;
          const bw = rawW * uiScale;
          const bh = rawH * uiScale;
          const gap = 14 * uiScale;

          const roomTop = topPt.sy - minY;
          const roomBottom = maxY - botPt.sy;
          const roomRight = maxX - rightPt.sx;
          const roomLeft = leftPt.sx - minX;

          // Pick the cleanest side based on viewport edge proximity
          let side: BubbleSide = "top";
          const nearLeftEdge = centerPt.sx < minX + bw * 0.42;
          const nearRightEdge = centerPt.sx > maxX - bw * 0.42;

          if (nearLeftEdge && roomRight >= bw + gap) {
            side = "right";
          } else if (nearRightEdge && roomLeft >= bw + gap) {
            side = "left";
          } else if (roomTop >= bh + gap) {
            side = "top";
          } else if (roomBottom >= bh + gap) {
            side = "bottom";
          } else if (roomRight >= bw + gap || roomLeft >= bw + gap) {
            side = roomRight >= roomLeft ? "right" : "left";
          } else {
            side = roomBottom > roomTop ? "bottom" : "top";
          }

          let anchorX = centerPt.sx;
          let anchorY = topPt.sy - gap;
          let origin = "bottom center";
          let transformStr = `translate(-50%, -100%) scale(${uiScale})`;
          let tailShift = 0;

          if (side === "top") {
            anchorX = Math.max(minX + bw / 2, Math.min(maxX - bw / 2, centerPt.sx));
            anchorY = Math.max(minY + bh, Math.min(maxY, topPt.sy - gap));
            origin = "bottom center";
            transformStr = `translate(-50%, -100%) scale(${uiScale})`;
            const maxShift = Math.max(8, rawW / 2 - 20);
            tailShift = Math.max(-maxShift, Math.min(maxShift, (centerPt.sx - anchorX) / uiScale));
          } else if (side === "bottom") {
            anchorX = Math.max(minX + bw / 2, Math.min(maxX - bw / 2, centerPt.sx));
            anchorY = Math.max(minY, Math.min(maxY - bh, botPt.sy + gap));
            origin = "top center";
            transformStr = `translate(-50%, 0) scale(${uiScale})`;
            const maxShift = Math.max(8, rawW / 2 - 20);
            tailShift = Math.max(-maxShift, Math.min(maxShift, (centerPt.sx - anchorX) / uiScale));
          } else if (side === "right") {
            anchorX = Math.max(minX, Math.min(maxX - bw, rightPt.sx + gap));
            anchorY = Math.max(minY + bh / 2, Math.min(maxY - bh / 2, centerPt.sy));
            origin = "center left";
            transformStr = `translate(0, -50%) scale(${uiScale})`;
            const maxShift = Math.max(6, rawH / 2 - 16);
            tailShift = Math.max(-maxShift, Math.min(maxShift, (centerPt.sy - anchorY) / uiScale));
          } else {
            anchorX = Math.max(minX + bw, Math.min(maxX, leftPt.sx - gap));
            anchorY = Math.max(minY + bh / 2, Math.min(maxY - bh / 2, centerPt.sy));
            origin = "center right";
            transformStr = `translate(-100%, -50%) scale(${uiScale})`;
            const maxShift = Math.max(6, rawH / 2 - 16);
            tailShift = Math.max(-maxShift, Math.min(maxShift, (centerPt.sy - anchorY) / uiScale));
          }

          const bubSig = `${side}:${Math.round(anchorX)}:${Math.round(anchorY)}:${Math.round(tailShift)}:${uiScale.toFixed(3)}`;
          if (bubSig !== lastBubbleSigRef.current) {
            lastBubbleSigRef.current = bubSig;
            const el = speechBubbleRef.current;
            el.style.left = `${anchorX}px`;
            el.style.top = `${anchorY}px`;
            el.style.transformOrigin = origin;
            el.style.transform = transformStr;

            if (speechTailRef.current) {
              const tail = speechTailRef.current;
              const bwPx = state.bubbleTheme === "comic" ? "2.5px" : "1.5px";
              if (side === "top") {
                tail.style.left = `calc(50% + ${tailShift}px)`;
                tail.style.right = "";
                tail.style.top = "";
                tail.style.bottom = "-7px";
                tail.style.transform = "translateX(-50%) rotate(45deg)";
                tail.style.borderTopWidth = "0px";
                tail.style.borderLeftWidth = "0px";
                tail.style.borderBottomWidth = bwPx;
                tail.style.borderRightWidth = bwPx;
              } else if (side === "bottom") {
                tail.style.left = `calc(50% + ${tailShift}px)`;
                tail.style.right = "";
                tail.style.top = "-7px";
                tail.style.bottom = "";
                tail.style.transform = "translateX(-50%) rotate(45deg)";
                tail.style.borderTopWidth = bwPx;
                tail.style.borderLeftWidth = bwPx;
                tail.style.borderBottomWidth = "0px";
                tail.style.borderRightWidth = "0px";
              } else if (side === "right") {
                tail.style.left = "-7px";
                tail.style.right = "";
                tail.style.top = `calc(50% + ${tailShift}px)`;
                tail.style.bottom = "";
                tail.style.transform = "translateY(-50%) rotate(45deg)";
                tail.style.borderTopWidth = "0px";
                tail.style.borderRightWidth = "0px";
                tail.style.borderBottomWidth = bwPx;
                tail.style.borderLeftWidth = bwPx;
              } else {
                tail.style.left = "";
                tail.style.right = "-7px";
                tail.style.top = `calc(50% + ${tailShift}px)`;
                tail.style.bottom = "";
                tail.style.transform = "translateY(-50%) rotate(45deg)";
                tail.style.borderTopWidth = bwPx;
                tail.style.borderRightWidth = bwPx;
                tail.style.borderBottomWidth = "0px";
                tail.style.borderLeftWidth = "0px";
              }
            }
          }
        }
      }

      // 6. Keep GM inline speech box anchored cleanly near double-clicked token
      const prompt = inlinePromptRef.current;
      if (inlineBoxRef.current && prompt?.mode === "bubble" && prompt.tokenId) {
        const pItem = itemMap.get(prompt.tokenId);
        if (pItem) {
          const livePos = resolveLivePos(pItem);
          const met = getTokenWorldMetrics(pItem, livePos, dpi);
          const topPt = projectWorld(met.centerX, met.topY);
          inlineBoxRef.current.style.left = `${Math.max(170, Math.min(w - 170, topPt.sx))}px`;
          inlineBoxRef.current.style.top = `${Math.max(58, Math.min(h - 72, topPt.sy - 14))}px`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
      if (impactTimerRef.current) clearTimeout(impactTimerRef.current);
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  // Zero-rerender GPU panning and smooth ghost/token dragging
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (role !== "GM" || e.button !== 0) return;
    onInlinePromptChange?.(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    tweenRef.current = null;
    smoothDriftRef.current = { scale: 1, x: 0, y: 0, rot: 0 };
    if (stateRef.current.followTokenId) {
      onPanCancelFollow?.();
    }
    dragRef.current = {
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      origCamX: renderCamRef.current.x,
      origCamY: renderCamRef.current.y,
    };
  };

  const handleTokenPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    token: ObrImage,
    fromGhost = false
  ) => {
    if (role !== "GM" || e.button !== 0) return;
    e.stopPropagation();
    onInlinePromptChange?.(null);
    onSelectToken?.(token.id);
    stageRef.current?.setPointerCapture(e.pointerId);

    const ghostCue = draftCuesRef.current[token.id];
    const basePos =
      stagingMode && fromGhost && ghostCue
        ? { x: ghostCue.x, y: ghostCue.y }
        : pendingRef.current[token.id] || token.position;

    dragRef.current = {
      kind: stagingMode ? "ghost" : "token",
      tokenId: token.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: basePos.x,
      origY: basePos.y,
      moved: false,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const act = dragRef.current;
    if (!act || role !== "GM") return;

    const currentScale = stageSizeRef.current.w / Math.max(200, renderCamRef.current.viewWidth);
    const dxWorld = (e.clientX - act.startX) / currentScale;
    const dyWorld = (e.clientY - act.startY) / currentScale;

    if (act.kind === "pan") {
      const nx = act.origCamX - dxWorld;
      const ny = act.origCamY - dyWorld;
      renderCamRef.current = { ...renderCamRef.current, x: nx, y: ny };
      lastStateCamSigRef.current = `${Math.round(nx)}:${Math.round(ny)}:${Math.round(renderCamRef.current.viewWidth)}`;

      const now = Date.now();
      if (onCameraStream && now - panStreamStampRef.current > 120) {
        panStreamStampRef.current = now;
        onCameraStream({ ...renderCamRef.current });
      }
      return;
    }

    if (Math.hypot(e.clientX - act.startX, e.clientY - act.startY) > 4) {
      act.moved = true;
    }
    if (!act.moved) return;

    const nextX = act.origX + dxWorld;
    const nextY = act.origY + dyWorld;

    if (act.kind === "ghost") {
      const token = itemMapRef.current.get(act.tokenId);
      if (!token) return;

      const staticGhost = ghostDomRefs.current[act.tokenId];
      if (staticGhost) staticGhost.style.visibility = "hidden";
      const staticPath = pathDomRefs.current[act.tokenId];
      if (staticPath) staticPath.style.visibility = "hidden";

      const cue = draftCuesRef.current[act.tokenId];
      const scaleMult = cue?.scaleMult ?? stateRef.current.tokenVisuals?.[act.tokenId]?.scaleMult ?? 1;
      const rotOffset = cue?.rotationOffset ?? stateRef.current.tokenVisuals?.[act.tokenId]?.rotationOffset ?? 0;
      const curve: TokenPathCurve = cue?.pathCurve || "straight";
      const moveStyle: TokenMoveStyle = cue?.moveStyle || "normal";
      const curPos = pendingRef.current[act.tokenId] || token.position;
      const anchorOrigin =
        typeof cue?.fromX === "number" && typeof cue?.fromY === "number"
          ? { x: cue.fromX, y: cue.fromY }
          : curPos;
      const startM = getTokenWorldMetrics(token, anchorOrigin, dpiRef.current, scaleMult);
      const endM = getTokenWorldMetrics(token, { x: nextX, y: nextY }, dpiRef.current, scaleMult);

      const accent =
        moveStyle === "dash"
          ? "#fb7185"
          : moveStyle === "teleport"
          ? "#c084fc"
          : moveStyle === "walk"
          ? "#38bdf8"
          : "#34d399";
      const markerUrl =
        moveStyle === "dash"
          ? "url(#livePathArrowDash)"
          : moveStyle === "teleport"
          ? "url(#livePathArrowTeleport)"
          : moveStyle === "walk"
          ? "url(#livePathArrowWalk)"
          : "url(#livePathArrowNormal)";

      if (liveGhostWrapRef.current && liveGhostInnerRef.current && liveGhostImgRef.current) {
        liveGhostWrapRef.current.style.display = "block";
        liveGhostWrapRef.current.style.left = `${nextX}px`;
        liveGhostWrapRef.current.style.top = `${nextY}px`;
        liveGhostWrapRef.current.style.transform = `rotate(${(token.rotation || 0) + rotOffset}deg) scale(${endM.baseSx}, ${endM.baseSy})`;

        liveGhostInnerRef.current.style.left = `${-endM.offX}px`;
        liveGhostInnerRef.current.style.top = `${-endM.offY}px`;
        liveGhostInnerRef.current.style.width = `${endM.worldW}px`;
        liveGhostInnerRef.current.style.height = `${endM.worldH}px`;
        liveGhostInnerRef.current.style.transform = `scale(${scaleMult})`;
        liveGhostInnerRef.current.style.outline = `${Math.max(2.5, 3.5 / currentScale)}px dashed ${accent}`;
        if (liveGhostImgRef.current.src !== token.image.url) {
          liveGhostImgRef.current.src = token.image.url;
        }
      }

      if (liveGhostPathRef.current && liveGhostDotRef.current) {
        const { cx, cy } = computeCurveControlPoint(
          startM.centerX,
          startM.centerY,
          endM.centerX,
          endM.centerY,
          curve
        );
        const d =
          curve === "straight"
            ? `M ${startM.centerX} ${startM.centerY} L ${endM.centerX} ${endM.centerY}`
            : `M ${startM.centerX} ${startM.centerY} Q ${cx} ${cy} ${endM.centerX} ${endM.centerY}`;
        liveGhostPathRef.current.style.display = "block";
        liveGhostPathRef.current.setAttribute("d", d);
        liveGhostPathRef.current.setAttribute("stroke", accent);
        liveGhostPathRef.current.setAttribute("marker-end", markerUrl);
        liveGhostPathRef.current.setAttribute("stroke-width", String(Math.max(2.5, 4 / currentScale)));
        liveGhostPathRef.current.setAttribute(
          "stroke-dasharray",
          `${Math.max(9, 13 / currentScale)} ${Math.max(6, 9 / currentScale)}`
        );

        liveGhostDotRef.current.style.display = "block";
        liveGhostDotRef.current.setAttribute("cx", String(startM.centerX));
        liveGhostDotRef.current.setAttribute("cy", String(startM.centerY));
        liveGhostDotRef.current.setAttribute("r", String(Math.max(5, 7 / currentScale)));
        liveGhostDotRef.current.setAttribute("fill", accent);
      }
      return;
    }

    liveDragPosRef.current[act.tokenId] = { x: nextX, y: nextY };
    const tokEl = tokenDomRefs.current[act.tokenId];
    if (tokEl) {
      tokEl.style.left = `${nextX}px`;
      tokEl.style.top = `${nextY}px`;
    }
    const now = Date.now();
    if (onDirectTokenDrag && now - tokenStreamStampRef.current > 110) {
      tokenStreamStampRef.current = now;
      onDirectTokenDrag(act.tokenId, nextX, nextY, false);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const act = dragRef.current;
    dragRef.current = null;
    if (!act || role !== "GM") return;

    try {
      stageRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    if (act.kind === "pan") {
      onCameraCommit?.({ ...renderCamRef.current }, true);
      return;
    }

    if (act.kind === "ghost") {
      if (liveGhostWrapRef.current) liveGhostWrapRef.current.style.display = "none";
      if (liveGhostPathRef.current) liveGhostPathRef.current.style.display = "none";
      if (liveGhostDotRef.current) liveGhostDotRef.current.style.display = "none";
      const staticGhost = ghostDomRefs.current[act.tokenId];
      if (staticGhost) staticGhost.style.visibility = "visible";
      const staticPath = pathDomRefs.current[act.tokenId];
      if (staticPath) staticPath.style.visibility = "visible";
    } else {
      delete liveDragPosRef.current[act.tokenId];
    }

    if (!act.moved) return;
    const currentScale = stageSizeRef.current.w / Math.max(200, renderCamRef.current.viewWidth);
    const finalX = act.origX + (e.clientX - act.startX) / currentScale;
    const finalY = act.origY + (e.clientY - act.startY) / currentScale;

    if (act.kind === "ghost") {
      onDraftGhostMove?.(act.tokenId, Math.round(finalX), Math.round(finalY));
    } else {
      onDirectTokenDrag?.(act.tokenId, finalX, finalY, true);
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (role !== "GM") return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.13 : 0.885;
    const baseTarget = tweenRef.current ? tweenRef.current.to : renderCamRef.current;
    const nextW = Math.max(240, Math.min(8000, Math.round(baseTarget.viewWidth * factor)));
    const nextCam = { x: baseTarget.x, y: baseTarget.y, viewWidth: nextW };

    lastStateCamSigRef.current = `${Math.round(nextCam.x)}:${Math.round(nextCam.y)}:${Math.round(nextCam.viewWidth)}`;
    tweenRef.current = {
      from: { ...renderCamRef.current },
      to: nextCam,
      start: performance.now(),
      duration: 120,
    };

    if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
    wheelCommitTimerRef.current = setTimeout(() => {
      onCameraCommit?.(nextCam, true);
    }, 95);
  };

  // Render independent per-beat start-to-end trajectories and ghost anchors
  const ghostTrajectories = useMemo(() => {
    if (role !== "GM" || cleanPreview || !stagingMode) return [];
    const list: Array<{
      token: ObrImage;
      cue: MapBeatTokenCue;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      startCenterX: number;
      startCenterY: number;
      endCenterX: number;
      endCenterY: number;
      tokenAtDestination: boolean;
      curve: TokenPathCurve;
      moveStyle: TokenMoveStyle;
    }> = [];

    for (const cue of Object.values(draftCues)) {
      const token = sceneItems.find((i) => i.id === cue.tokenId);
      if (!token) continue;
      const curPos = pendingPositions[token.id] || token.position;
      const fromX = typeof cue.fromX === "number" ? cue.fromX : curPos.x;
      const fromY = typeof cue.fromY === "number" ? cue.fromY : curPos.y;
      if (Math.hypot(cue.x - fromX, cue.y - fromY) <= 10) continue;

      const scaleMult = cue.scaleMult ?? 1;
      const startM = getTokenWorldMetrics(token, { x: fromX, y: fromY }, sceneDpi, scaleMult);
      const endM = getTokenWorldMetrics(token, { x: cue.x, y: cue.y }, sceneDpi, scaleMult);
      const tokenAtDestination = Math.hypot(curPos.x - cue.x, curPos.y - cue.y) <= 10;

      list.push({
        token,
        cue,
        fromX,
        fromY,
        toX: cue.x,
        toY: cue.y,
        startCenterX: startM.centerX,
        startCenterY: startM.centerY,
        endCenterX: endM.centerX,
        endCenterY: endM.centerY,
        tokenAtDestination,
        curve: cue.pathCurve || "straight",
        moveStyle: cue.moveStyle || "normal",
      });
    }
    return list;
  }, [role, cleanPreview, stagingMode, draftCues, sceneItems, pendingPositions, sceneDpi]);

  const fontFamily = resolveFontFamily(theaterState.fontStyle);
  const isBarFrame =
    theaterState.frameOverlay === "letterbox" || theaterState.frameOverlay === "wideCinema";
  const barHeightCss = theaterState.frameOverlay === "wideCinema" ? "13.5%" : "9.5%";
  const topSafeCss =
    theaterState.frameOverlay === "wideCinema"
      ? "15%"
      : theaterState.frameOverlay === "letterbox"
      ? "11.5%"
      : "22px";
  const showName = Boolean(theaterState.showSpeakerName && theaterState.speakerName.trim());

  const textSize: SlideTextSize = theaterState.textSize || "md";
  const bubbleFontSize = textSize === "lg" ? 16.5 : textSize === "sm" ? 12.5 : 14;
  const narrationFontSize = textSize === "lg" ? 19 : textSize === "sm" ? 14 : 16;

  const textAnimClass = resolveTextAnimClass(textAnimation);
  const bubbleTheme: MapBubbleTheme = theaterState.bubbleTheme || "glass";
  const bubblePalette = resolveBubblePalette(bubbleTheme, theaterState.speakerColor);
  const locationCardStyle: MapLocationCardStyle = theaterState.locationCardStyle || "leftBar";

  const hasNarration =
    (theaterState.speechMode === "narration" || !theaterState.speakerTokenId) &&
    Boolean(theaterState.caption.trim() || (showName && theaterState.speakerName.trim()));

  const hasLocationStamp = Boolean(
    theaterState.locationTitle?.trim() || theaterState.locationSubtitle?.trim()
  );

  const approxCamScale = stageSize.w / Math.max(200, renderCamRef.current.viewWidth);

  const renderLocationCard = () => {
    if (!hasLocationStamp) return null;
    const title = theaterState.locationTitle?.trim();
    const sub = theaterState.locationSubtitle?.trim();
    const accent = theaterState.speakerColor;

    if (locationCardStyle === "cinemaCenter") {
      return (
        <Box
          key={`loc-${locationCardStyle}-${title}-${sub}`}
          className="loc-card-center"
          sx={{
            position: "absolute",
            left: "50%",
            top: topSafeCss,
            zIndex: 20,
            textAlign: "center",
            px: 3.5,
            py: 0.9,
            background: "linear-gradient(to right, transparent, rgba(6,8,16,0.78) 20%, rgba(6,8,16,0.78) 80%, transparent)",
            pointerEvents: "none",
          }}
        >
          {sub && (
            <Typography sx={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 3.5, color: accent, fontFamily }}>
              {sub}
            </Typography>
          )}
          {title && (
            <Typography sx={{ fontSize: 21, fontWeight: 900, letterSpacing: 3, color: "#ffffff", fontFamily, textShadow: "0 2px 14px rgba(0,0,0,0.95)" }}>
              {title}
            </Typography>
          )}
          <Box sx={{ width: 92, height: 1.5, mx: "auto", mt: 0.45, background: `linear-gradient(to right, transparent, ${accent}, transparent)` }} />
        </Box>
      );
    }

    if (locationCardStyle === "scrollSeal") {
      return (
        <Box
          key={`loc-${locationCardStyle}-${title}-${sub}`}
          className="loc-card-left"
          sx={{
            position: "absolute",
            left: 24,
            top: topSafeCss,
            zIndex: 20,
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            px: 1.75,
            py: 0.8,
            borderRadius: 1.25,
            background: "linear-gradient(160deg, #f3e6ce 0%, #dfc697 100%)",
            border: "1.5px solid #8c6b43",
            boxShadow: "0 10px 26px rgba(0,0,0,0.72)",
            pointerEvents: "none",
          }}
        >
          <Box
            sx={{
              width: 24,
              height: 24,
              borderRadius: "50%",
              background: "radial-gradient(circle at 35% 35%, #dc2626, #7f1d1d)",
              border: "1.5px solid #fbbf24",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Typography sx={{ fontSize: 10, fontWeight: 900, color: "#fef3c7", fontFamily: "Georgia, serif" }}>地</Typography>
          </Box>
          <Box>
            {sub && <Typography sx={{ fontSize: 9.5, fontWeight: 800, letterSpacing: 1.4, color: "#78350f", fontFamily }}>{sub}</Typography>}
            {title && <Typography sx={{ fontSize: 15.5, fontWeight: 900, color: "#2c1a0e", fontFamily }}>{title}</Typography>}
          </Box>
        </Box>
      );
    }

    if (locationCardStyle === "gildedCrest") {
      return (
        <Box
          key={`loc-${locationCardStyle}-${title}-${sub}`}
          className="loc-card-center"
          sx={{
            position: "absolute",
            left: "50%",
            top: topSafeCss,
            zIndex: 20,
            px: 3,
            py: 0.85,
            textAlign: "center",
            borderRadius: 1,
            background: "linear-gradient(180deg, rgba(20,18,28,0.94) 0%, rgba(10,9,16,0.96) 100%)",
            border: "1.5px solid rgba(212,175,55,0.8)",
            outline: "1px solid rgba(212,175,55,0.28)",
            outlineOffset: "-4px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.8)",
            pointerEvents: "none",
          }}
        >
          {sub && <Typography sx={{ fontSize: 9.5, fontWeight: 800, letterSpacing: 2.5, color: "#f3d27a", fontFamily }}>{sub}</Typography>}
          {title && <Typography sx={{ fontSize: 18, fontWeight: 900, letterSpacing: 2, color: "#ffffff", fontFamily }}>{title}</Typography>}
        </Box>
      );
    }

    if (locationCardStyle === "minimalBottom") {
      return (
        <Box
          key={`loc-${locationCardStyle}-${title}-${sub}`}
          className="slide-fade-in"
          sx={{
            position: "absolute",
            right: 24,
            bottom: isBarFrame ? `calc(${barHeightCss} + 12px)` : 20,
            zIndex: 20,
            textAlign: "right",
            pr: 1.5,
            borderRight: `2.5px solid ${accent}`,
            pointerEvents: "none",
          }}
        >
          {title && <Typography sx={{ fontSize: 15, fontWeight: 900, color: "#ffffff", fontFamily, textShadow: "0 2px 10px rgba(0,0,0,0.95)" }}>{title}</Typography>}
          {sub && <Typography sx={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.8, color: accent, fontFamily, textShadow: "0 1px 8px rgba(0,0,0,0.95)" }}>{sub}</Typography>}
        </Box>
      );
    }

    if (locationCardStyle === "tacticalTag") {
      return (
        <Box
          key={`loc-${locationCardStyle}-${title}-${sub}`}
          className="loc-card-left"
          sx={{
            position: "absolute",
            left: 24,
            top: topSafeCss,
            zIndex: 20,
            px: 1.75,
            py: 0.7,
            bgcolor: "rgba(6,18,30,0.86)",
            border: "1px solid rgba(56,189,248,0.55)",
            borderLeft: "4px solid #38bdf8",
            boxShadow: "0 8px 24px rgba(0,0,0,0.7)",
            pointerEvents: "none",
          }}
        >
          {sub && <Typography sx={{ fontSize: 9.5, fontFamily: "monospace", letterSpacing: 1.5, color: "#7dd3fc" }}>LOC // {sub}</Typography>}
          {title && <Typography sx={{ fontSize: 15.5, fontWeight: 900, fontFamily: "monospace", color: "#f0f9ff" }}>{title}</Typography>}
        </Box>
      );
    }

    if (locationCardStyle === "diaryCorner") {
      return (
        <Box
          key={`loc-${locationCardStyle}-${title}-${sub}`}
          className="slide-fade-in"
          sx={{
            position: "absolute",
            right: 26,
            top: topSafeCss,
            zIndex: 20,
            textAlign: "right",
            pb: 0.5,
            borderBottom: "1px solid rgba(255,255,255,0.35)",
            pointerEvents: "none",
          }}
        >
          {sub && <Typography sx={{ fontSize: 10.5, fontStyle: "italic", color: "#e2e8f0", fontFamily, textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>{sub}</Typography>}
          {title && <Typography sx={{ fontSize: 17, fontWeight: 800, fontStyle: "italic", color: "#ffffff", fontFamily, textShadow: "0 2px 10px rgba(0,0,0,0.95)" }}>{title}</Typography>}
        </Box>
      );
    }

    return (
      <Box
        key={`loc-${locationCardStyle}-${title}-${sub}`}
        className="loc-card-left"
        sx={{
          position: "absolute",
          left: 24,
          top: topSafeCss,
          zIndex: 20,
          pl: 1.5,
          pr: 2.25,
          py: 0.6,
          borderLeft: `3px solid ${accent}`,
          background: "linear-gradient(to right, rgba(6,8,16,0.84) 0%, rgba(6,8,16,0.42) 75%, transparent 100%)",
          pointerEvents: "none",
        }}
      >
        {sub && (
          <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: 2.2, color: accent, fontFamily }}>
            {sub}
          </Typography>
        )}
        {title && (
          <Typography sx={{ fontSize: 17, fontWeight: 900, color: "#ffffff", fontFamily, textShadow: "0 2px 10px rgba(0,0,0,0.9)" }}>
            {title}
          </Typography>
        )}
      </Box>
    );
  };

  return (
    <Box
      ref={stageRef}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onWheel={handleStageWheel}
      onDoubleClick={(e) => {
        if (role !== "GM") return;
        e.stopPropagation();
        onStageDoubleClick?.();
      }}
      sx={{
        position: "relative",
        width: "100%",
        height: "100%",
        bgcolor: "#070910",
        overflow: "hidden",
        userSelect: "none",
        cursor: role === "GM" ? "grab" : "default",
      }}
    >
      <Box
        ref={transitionWrapRef}
        sx={{ position: "absolute", inset: 0, overflow: "hidden" }}
      >
        <Box ref={stageMotionRef} sx={{ position: "absolute", inset: 0, overflow: "hidden" }}>
          <Box sx={{ position: "absolute", inset: 0, overflow: "hidden" }}>
            <Box
              ref={worldLayerRef}
              sx={{
                position: "absolute",
                left: stageSize.w / 2,
                top: stageSize.h / 2,
                transformOrigin: "0 0",
                willChange: "transform",
              }}
            >
              {visibleSceneItems.map((item) => {
                const isInteractiveToken =
                  item.layer === "CHARACTER" || item.layer === "MOUNT" || item.layer === "PROP";
                const livePos =
                  liveGlideCoordsRef.current[item.id] ||
                  pendingPositions[item.id] ||
                  item.position;
                const draftOverride =
                  role === "GM" && !cleanPreview ? draftCues[item.id] : undefined;
                const visualMeta = theaterState.tokenVisuals?.[item.id];
                const scaleMult = draftOverride?.scaleMult ?? visualMeta?.scaleMult ?? 1;
                const rotOffset = draftOverride?.rotationOffset ?? visualMeta?.rotationOffset ?? 0;
                const visualEff = draftOverride?.visualEffect ?? visualMeta?.visualEffect ?? "normal";

                const met = getTokenWorldMetrics(item, livePos, sceneDpi, scaleMult);
                const isHiddenOnGm = role === "GM" && !cleanPreview && !item.visible;
                const isSelected = role === "GM" && !cleanPreview && selectedTokenId === item.id;
                const isSpeaking =
                  theaterState.speakerTokenId === item.id && Boolean(theaterState.caption.trim());
                const act = tokenActions[item.id];
                const actClass = getActionClass(act?.action);
                const bubble = tokenBubbles[item.id];
                const reveal = tokenReveals[item.id];
                const customFilter = resolveTokenVisualFilter(visualEff);

                return (
                  <Box
                    key={item.id}
                    ref={(el: HTMLDivElement | null) => {
                      tokenDomRefs.current[item.id] = el;
                    }}
                    onPointerDown={(e) => isInteractiveToken && handleTokenPointerDown(e, item, false)}
                    onDoubleClick={(e) => {
                      if (role !== "GM" || !isInteractiveToken) return;
                      e.stopPropagation();
                      onTokenDoubleClick?.(item);
                    }}
                    sx={{
                      position: "absolute",
                      left: livePos.x,
                      top: livePos.y,
                      transformOrigin: "0 0",
                      transform: `rotate(${(item.rotation || 0) + rotOffset}deg) scale(${met.baseSx}, ${met.baseSy})`,
                      pointerEvents: role === "GM" && isInteractiveToken ? "auto" : "none",
                      cursor: role === "GM" && isInteractiveToken ? "move" : "default",
                    }}
                  >
                    {reveal && reveal.style !== "none" && (
                      <Box
                        key={reveal.key}
                        className={`reveal-ring-${reveal.style}`}
                        sx={{
                          position: "absolute",
                          left: -met.offX + met.worldW / 2,
                          top: -met.offY + met.worldH / 2,
                          width: met.worldW * 1.45,
                          height: met.worldH * 1.45,
                          borderRadius: "50%",
                          pointerEvents: "none",
                          zIndex: 25,
                        }}
                      />
                    )}

                    <Box
                      key={act ? `${item.id}-${act.key}` : item.id}
                      className={actClass}
                      sx={{
                        position: "absolute",
                        left: -met.offX,
                        top: -met.offY,
                        width: met.worldW,
                        height: met.worldH,
                        opacity: isHiddenOnGm ? 0.42 : visualEff === "ghost" ? 0.78 : 1,
                        filter: customFilter,
                        outline: isSelected
                          ? `${Math.max(3, 4 / approxCamScale)}px solid #bb99ff`
                          : isHiddenOnGm
                          ? `${Math.max(2, 3 / approxCamScale)}px dashed #fbbf24`
                          : isSpeaking
                          ? `${Math.max(3, 4 / approxCamScale)}px solid ${theaterState.speakerColor}`
                          : "none",
                        borderRadius: item.layer === "CHARACTER" || item.layer === "MOUNT" ? "50%" : 0,
                        boxShadow: isSpeaking
                          ? `0 0 ${Math.max(22, 32 / approxCamScale)}px ${theaterState.speakerColor}`
                          : "none",
                        transform: `scale(${scaleMult * (isSpeaking && !actClass ? 1.07 : 1)})`,
                        transition: "transform 0.22s ease, box-shadow 0.22s ease, filter 0.25s ease",
                      }}
                    >
                      <img
                        src={item.image.url}
                        alt=""
                        draggable={false}
                        style={{
                          width: "100%",
                          height: "100%",
                          display: "block",
                          objectFit: "contain",
                          pointerEvents: "none",
                        }}
                      />

                      {bubble && bubble.bubble !== "none" && (
                        <TokenEmotionBubble
                          key={bubble.key}
                          type={bubble.bubble}
                          scaleInverse={Math.min(2.6, Math.max(0.55, 1 / (approxCamScale * Math.abs(met.sx))))}
                        />
                      )}
                    </Box>
                  </Box>
                );
              })}

              {/* Native Embers scene and local spell animation projection layer */}
              {embersVisualItems.map((emItem) => (
                <EmbersProjectedItem key={emItem.id} item={emItem} sceneDpi={sceneDpi} />
              ))}

              {/* GM-only Ghost Markers: shows destination ghost while staging, or start ghost after beat arrives */}
              {ghostTrajectories.map((tr) => {
                const scaleMult = tr.cue.scaleMult ?? 1;
                const ghostX = tr.tokenAtDestination ? tr.fromX : tr.toX;
                const ghostY = tr.tokenAtDestination ? tr.fromY : tr.toY;
                const met = getTokenWorldMetrics(tr.token, { x: ghostX, y: ghostY }, sceneDpi, scaleMult);
                const accent =
                  tr.moveStyle === "dash"
                    ? "#fb7185"
                    : tr.moveStyle === "teleport"
                    ? "#c084fc"
                    : tr.moveStyle === "walk"
                    ? "#38bdf8"
                    : "#34d399";
                return (
                  <Box
                    key={`ghost-${tr.token.id}`}
                    ref={(el: HTMLDivElement | null) => {
                      ghostDomRefs.current[tr.token.id] = el;
                    }}
                    onPointerDown={(e) => {
                      if (!tr.tokenAtDestination) {
                        handleTokenPointerDown(e, tr.token, true);
                      }
                    }}
                    sx={{
                      position: "absolute",
                      left: ghostX,
                      top: ghostY,
                      transformOrigin: "0 0",
                      transform: `rotate(${(tr.token.rotation || 0) + (tr.cue.rotationOffset || 0)}deg) scale(${met.baseSx}, ${met.baseSy})`,
                      pointerEvents: tr.tokenAtDestination ? "none" : "auto",
                      cursor: tr.tokenAtDestination ? "default" : "move",
                      zIndex: 35,
                    }}
                  >
                    <Box
                      sx={{
                        position: "absolute",
                        left: -met.offX,
                        top: -met.offY,
                        width: met.worldW,
                        height: met.worldH,
                        opacity: tr.tokenAtDestination ? 0.34 : 0.48,
                        borderRadius: "50%",
                        outline: `${Math.max(2.5, 3.5 / approxCamScale)}px dashed ${accent}`,
                        boxShadow: `0 0 ${Math.max(12, 18 / approxCamScale)}px ${accent}`,
                        transform: `scale(${scaleMult})`,
                      }}
                    >
                      <img
                        src={tr.token.image.url}
                        alt=""
                        draggable={false}
                        style={{ width: "100%", height: "100%", display: "block", objectFit: "contain", pointerEvents: "none" }}
                      />
                    </Box>
                  </Box>
                );
              })}

              {/* GM-only Glowing Curved Choreography Paths */}
              {ghostTrajectories.length > 0 && (
                <svg
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    overflow: "visible",
                    pointerEvents: "none",
                    zIndex: 40,
                  }}
                >
                  <defs>
                    <marker id="pathArrowNormal" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                      <path d="M0,0 L0,7 L8,3.5 z" fill="#34d399" />
                    </marker>
                    <marker id="pathArrowWalk" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                      <path d="M0,0 L0,7 L8,3.5 z" fill="#38bdf8" />
                    </marker>
                    <marker id="pathArrowDash" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                      <path d="M0,0 L0,7 L8,3.5 z" fill="#fb7185" />
                    </marker>
                    <marker id="pathArrowTeleport" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                      <path d="M0,0 L0,7 L8,3.5 z" fill="#c084fc" />
                    </marker>
                  </defs>
                  {ghostTrajectories.map((tr) => {
                    const { cx, cy } = computeCurveControlPoint(
                      tr.startCenterX,
                      tr.startCenterY,
                      tr.endCenterX,
                      tr.endCenterY,
                      tr.curve
                    );
                    const strokeW = Math.max(2.5, 4 / approxCamScale);
                    const dash =
                      tr.moveStyle === "teleport"
                        ? `${Math.max(4, 6 / approxCamScale)} ${Math.max(8, 12 / approxCamScale)}`
                        : `${Math.max(9, 13 / approxCamScale)} ${Math.max(6, 9 / approxCamScale)}`;
                    const col =
                      tr.moveStyle === "dash"
                        ? "#fb7185"
                        : tr.moveStyle === "teleport"
                        ? "#c084fc"
                        : tr.moveStyle === "walk"
                        ? "#38bdf8"
                        : "#34d399";
                    const marker =
                      tr.moveStyle === "dash"
                        ? "url(#pathArrowDash)"
                        : tr.moveStyle === "teleport"
                        ? "url(#pathArrowTeleport)"
                        : tr.moveStyle === "walk"
                        ? "url(#pathArrowWalk)"
                        : "url(#pathArrowNormal)";

                    const d =
                      tr.curve === "straight"
                        ? `M ${tr.startCenterX} ${tr.startCenterY} L ${tr.endCenterX} ${tr.endCenterY}`
                        : `M ${tr.startCenterX} ${tr.startCenterY} Q ${cx} ${cy} ${tr.endCenterX} ${tr.endCenterY}`;

                    return (
                      <g
                        key={`path-${tr.token.id}`}
                        ref={(el: SVGGElement | null) => {
                          pathDomRefs.current[tr.token.id] = el;
                        }}
                      >
                        <circle
                          cx={tr.startCenterX}
                          cy={tr.startCenterY}
                          r={Math.max(5, 7 / approxCamScale)}
                          fill={col}
                          opacity={0.85}
                        />
                        <path
                          d={d}
                          fill="none"
                          stroke={col}
                          strokeWidth={strokeW}
                          strokeDasharray={dash}
                          strokeLinecap="round"
                          markerEnd={marker}
                          opacity={0.94}
                        />
                      </g>
                    );
                  })}
                </svg>
              )}

              {/* Imperative zero-rerender ghost and arrow used strictly during active drag */}
              {role === "GM" && (
                <>
                  <Box
                    ref={liveGhostWrapRef}
                    sx={{
                      display: "none",
                      position: "absolute",
                      transformOrigin: "0 0",
                      pointerEvents: "none",
                      zIndex: 38,
                    }}
                  >
                    <Box
                      ref={liveGhostInnerRef}
                      sx={{
                        position: "absolute",
                        opacity: 0.52,
                        borderRadius: "50%",
                      }}
                    >
                      <img
                        ref={liveGhostImgRef}
                        alt=""
                        draggable={false}
                        style={{
                          width: "100%",
                          height: "100%",
                          display: "block",
                          objectFit: "contain",
                          pointerEvents: "none",
                        }}
                      />
                    </Box>
                  </Box>
                  <svg
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      overflow: "visible",
                      pointerEvents: "none",
                      zIndex: 42,
                    }}
                  >
                    <defs>
                      <marker id="livePathArrowNormal" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                        <path d="M0,0 L0,7 L8,3.5 z" fill="#34d399" />
                      </marker>
                      <marker id="livePathArrowWalk" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                        <path d="M0,0 L0,7 L8,3.5 z" fill="#38bdf8" />
                      </marker>
                      <marker id="livePathArrowDash" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                        <path d="M0,0 L0,7 L8,3.5 z" fill="#fb7185" />
                      </marker>
                      <marker id="livePathArrowTeleport" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="auto">
                        <path d="M0,0 L0,7 L8,3.5 z" fill="#c084fc" />
                      </marker>
                    </defs>
                    <circle ref={liveGhostDotRef} style={{ display: "none" }} opacity={0.9} />
                    <path
                      ref={liveGhostPathRef}
                      style={{ display: "none" }}
                      fill="none"
                      strokeLinecap="round"
                      opacity={0.95}
                    />
                  </svg>
                </>
              )}
            </Box>
          </Box>

          {/* Dynamic spotlight vignette */}
          {theaterState.spotlightDim && (
            <Box
              ref={spotlightRef}
              sx={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 5,
                background:
                  "radial-gradient(circle at 50% 50%, transparent 88px, rgba(4,6,14,0.36) 172px, rgba(4,6,14,0.85) 350px)",
              }}
            />
          )}

          {/* Lightweight GPU color grading overlay */}
          <TheaterColorGradeLayer filter={theaterState.filter} />

          {/* Unified single 60 FPS canvas for mist/lighting and particles */}
          <CanvasAtmosphereLayer
            mistLayer={theaterState.mistLayer}
            mistIntensity={theaterState.mistIntensity ?? 0.65}
            particles={theaterState.particles}
            particleDensity={theaterState.particleDensity ?? 0.65}
          />

          {/* Smooth enter and exit animated cinema frames */}
          <TheaterFrameOverlay kind={theaterState.frameOverlay} />
        </Box>

        {/* Decoupled one-shot impact flash/pulse/slash overlay */}
        <TheaterImpactOverlay kind={impactEvent.kind} impactKey={impactEvent.key} />

        {/* 7 styled cinematic location cards */}
        {renderLocationCard()}

        {/* Single Active Token Smart 4-Way Speech Bubble */}
        {hasOverheadSpeech && (
          <Box
            ref={speechBubbleRef}
            key={`sp-${theaterState.speakerTokenId}-${theaterState.caption}-${bubbleTheme}`}
            sx={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transformOrigin: "bottom center",
              transform: "translate(-50%, -100%)",
              zIndex: 24,
              pointerEvents: "none",
            }}
          >
            <Box
              ref={speechBubbleBoxRef}
              className="speech-bubble-in"
              sx={{
                position: "relative",
                minWidth: 120,
                maxWidth: 330,
                px: bubbleTheme === "plain" ? 1 : 1.75,
                py: bubbleTheme === "plain" ? 0.5 : 1.05,
                borderRadius: bubblePalette.radius,
                background: bubblePalette.bg,
                border:
                  bubbleTheme === "plain"
                    ? "none"
                    : bubbleTheme === "comic"
                    ? `2.5px solid ${bubblePalette.border}`
                    : `1.5px solid ${bubblePalette.border}`,
                boxShadow: bubblePalette.shadow,
              }}
            >
              {showName && (
                <Typography
                  sx={{
                    fontSize: 11,
                    fontWeight: 900,
                    color: bubblePalette.nameCol,
                    fontFamily,
                    mb: 0.3,
                    textShadow: bubbleTheme === "plain" ? "0 2px 8px rgba(0,0,0,0.95)" : "none",
                  }}
                >
                  {theaterState.speakerName}
                </Typography>
              )}
              <Typography
                key={`btxt-${theaterState.caption}-${textAnimation}`}
                className={textAnimClass}
                sx={{
                  fontSize: bubbleFontSize,
                  lineHeight: 1.55,
                  color: bubblePalette.textCol,
                  fontFamily: bubbleTheme === "telegraph" ? "'JetBrains Mono', 'Consolas', monospace" : fontFamily,
                  fontWeight: bubbleTheme === "comic" ? 700 : 500,
                  whiteSpace: "pre-wrap",
                  textShadow: bubbleTheme === "plain" ? "0 2px 10px rgba(0,0,0,1)" : "none",
                }}
              >
                {renderSlicedRichText(richSegments, revealedCount, bubblePalette.highlightCol)}
              </Typography>

              {bubbleTheme !== "plain" && (
                <Box
                  ref={speechTailRef}
                  sx={{
                    position: "absolute",
                    left: "50%",
                    bottom: -7,
                    transform: "translateX(-50%) rotate(45deg)",
                    width: 12,
                    height: 12,
                    bgcolor: bubblePalette.tailBg,
                    borderStyle: "solid",
                    borderColor: bubblePalette.border,
                    borderTopWidth: 0,
                    borderLeftWidth: 0,
                    borderBottomWidth: bubbleTheme === "comic" ? "2.5px" : "1.5px",
                    borderRightWidth: bubbleTheme === "comic" ? "2.5px" : "1.5px",
                  }}
                />
              )}
            </Box>
          </Box>
        )}

        {/* Bottom Narration Subtitle embedded neatly inside letterbox or wideCinema bar */}
        {hasNarration && (
          <Box
            sx={
              isBarFrame
                ? {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: barHeightCss,
                    zIndex: 25,
                    px: 4,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    pointerEvents: "none",
                  }
                : {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 22,
                    pt: 4,
                    pb: 2.25,
                    px: 4,
                    pointerEvents: "none",
                    background:
                      "linear-gradient(to top, rgba(7,9,16,0.95) 0%, rgba(7,9,16,0.78) 62%, transparent 100%)",
                  }
            }
          >
            <Stack
              direction={isBarFrame && showName ? "row" : "column"}
              alignItems="center"
              justifyContent="center"
              spacing={isBarFrame ? 1.25 : 0.4}
              sx={{ maxWidth: 820, mx: "auto", textAlign: "center" }}
            >
              {showName && (
                <Typography
                  sx={{
                    fontSize: isBarFrame ? 12.5 : 12,
                    fontWeight: 900,
                    color: theaterState.speakerColor,
                    fontFamily,
                    letterSpacing: 1,
                    flexShrink: 0,
                  }}
                >
                  {isBarFrame ? `${theaterState.speakerName}：` : theaterState.speakerName}
                </Typography>
              )}
              {theaterState.caption && (
                <Typography
                  key={`ntxt-${theaterState.caption}-${textAnimation}`}
                  className={textAnimClass}
                  sx={{
                    fontSize: isBarFrame ? Math.min(16.5, narrationFontSize) : narrationFontSize,
                    lineHeight: isBarFrame ? 1.35 : 1.7,
                    color: "#f8fafc",
                    fontFamily,
                    whiteSpace: "pre-wrap",
                    textShadow: "0 2px 10px rgba(0,0,0,0.95)",
                  }}
                >
                  {renderSlicedRichText(richSegments, revealedCount, theaterState.speakerColor)}
                </Typography>
              )}
            </Stack>
          </Box>
        )}
      </Box>

      {/* GM-only Direct Inline Double-Click Speech Input */}
      {role === "GM" && inlinePrompt && (
        <Box
          ref={inlineBoxRef}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          sx={{
            position: "absolute",
            left: "50%",
            top: inlinePrompt.mode === "bubble" ? "50%" : undefined,
            bottom: inlinePrompt.mode === "narration" ? 26 : undefined,
            transform:
              inlinePrompt.mode === "bubble" ? "translate(-50%, -100%)" : "translateX(-50%)",
            zIndex: 45,
            width: inlinePrompt.mode === "bubble" ? 315 : 480,
            maxWidth: "90%",
            p: 0.85,
            borderRadius: 3,
            bgcolor: "rgba(15,19,34,0.96)",
            border: "1.5px solid #bb99ff",
            boxShadow: "0 14px 36px rgba(0,0,0,0.85)",
          }}
        >
          <Stack direction="row" alignItems="center" spacing={0.65}>
            <Chip
              size="small"
              label={inlinePrompt.mode === "bubble" ? inlinePrompt.name || "角色" : "電影旁白"}
              sx={{
                height: 22,
                fontSize: 10.5,
                fontWeight: 900,
                bgcolor: "rgba(187,153,255,0.22)",
                color: "#e9d5ff",
              }}
            />
            <input
              ref={inlineInputRef}
              type="text"
              value={inlinePrompt.text}
              onChange={(e) => onInlinePromptChange?.({ ...inlinePrompt, text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onInlinePromptSubmit?.(inlinePrompt);
                } else if (e.key === "Escape") {
                  onInlinePromptChange?.(null);
                }
              }}
              placeholder="輸入台詞按 Enter 發送，Esc 取消..."
              className="flex-1 min-w-0 bg-transparent text-xs text-white outline-none"
            />
            <IconButton
              size="small"
              onClick={() => onInlinePromptSubmit?.(inlinePrompt)}
              sx={{ p: 0.4, bgcolor: "#bb99ff", color: "#0f172a" }}
            >
              <SendRoundedIcon sx={{ fontSize: 14 }} />
            </IconButton>
            <IconButton
              size="small"
              onClick={() => onInlinePromptChange?.(null)}
              sx={{ p: 0.35, color: "rgba(255,255,255,0.55)" }}
            >
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Stack>
        </Box>
      )}
    </Box>
  );
});