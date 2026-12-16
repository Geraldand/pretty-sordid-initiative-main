import { memo, useEffect, useLayoutEffect, useRef, useState, useMemo, useCallback } from "react";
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
import { EmbersVisualSpawnPacket } from "../helpers/embersSpellBridge";
import { EmbersProjectedItem, EmbersSpawnedEffect } from "./EmbersCutsceneEffects";
import {
  getCachedStageBitmap,
  preloadStageBitmaps,
} from "../helpers/theaterImageCache";
import {
  hexToRgba,
  TheaterWebGLEngine,
} from "../helpers/theaterWebGLEngine";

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
  embersSpawns?: EmbersVisualSpawnPacket[];
  onEmbersSpawnComplete?: (spawnId: string) => void;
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
  remoteTokenTargetsRef?: React.MutableRefObject<
    Record<string, { x: number; y: number; ts: number }>
  >;
  pickPointMode?: "source" | "target" | null;
  spellPointMarkers?: {
    source?: { x: number; y: number } | null;
    target?: { x: number; y: number } | null;
  };
  onPickStagePoint?: (worldX: number, worldY: number) => void;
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

// Compute procedural token action transform directly in Canvas math (60fps, zero DOM keyframes)
function evalTokenActionTransform(
  action: TokenCutsceneAction,
  elapsedMs: number,
  worldH: number
): { dx: number; dy: number; scaleX: number; scaleY: number; rotDeg: number; alpha: number; done: boolean } {
  const dur =
    action === "knockdown" || action === "slump" || action === "vanish" || action === "stealth"
      ? 650
      : action === "float" || action === "cast" || action === "charge" || action === "rage"
      ? 1400
      : 600;
  const u = Math.min(1, Math.max(0, elapsedMs / dur));
  const sinP = Math.sin(u * Math.PI);
  switch (action) {
    case "hop":
      return { dx: 0, dy: -sinP * worldH * 0.34, scaleX: 1 + sinP * 0.08, scaleY: 1 + sinP * 0.08, rotDeg: 0, alpha: 1, done: u >= 1 };
    case "lunge":
      return { dx: sinP * worldH * 0.28, dy: -sinP * worldH * 0.08, scaleX: 1 + sinP * 0.14, scaleY: 1 + sinP * 0.14, rotDeg: sinP * 8, alpha: 1, done: u >= 1 };
    case "hit":
    case "fright":
      return { dx: Math.sin(u * Math.PI * 8) * (1 - u) * worldH * 0.12, dy: 0, scaleX: 1, scaleY: 1, rotDeg: Math.sin(u * Math.PI * 6) * (1 - u) * 7, alpha: 1, done: u >= 1 };
    case "bow":
      return { dx: 0, dy: sinP * worldH * 0.12, scaleX: 1, scaleY: 1 - sinP * 0.12, rotDeg: sinP * 10, alpha: 1, done: u >= 1 };
    case "appear":
      return { dx: 0, dy: (1 - u) * worldH * 0.14, scaleX: 0.45 + u * 0.55, scaleY: 0.45 + u * 0.55, rotDeg: 0, alpha: u, done: u >= 1 };
    case "vanish":
      return { dx: 0, dy: -u * worldH * 0.12, scaleX: 1 + u * 0.18, scaleY: 1 + u * 0.18, rotDeg: 0, alpha: 1 - u, done: false };
    case "stealth":
      return { dx: 0, dy: u * worldH * 0.06, scaleX: 0.94, scaleY: 0.94, rotDeg: 0, alpha: 1 - u * 0.58, done: false };
    case "knockdown":
      return { dx: u * worldH * 0.1, dy: u * worldH * 0.1, scaleX: 1, scaleY: 1, rotDeg: u * 86, alpha: 0.85, done: false };
    case "slump":
      return { dx: 0, dy: u * worldH * 0.14, scaleX: 0.94, scaleY: 0.88, rotDeg: 0, alpha: 0.9, done: false };
    case "spin":
      return { dx: 0, dy: 0, scaleX: 1 + sinP * 0.1, scaleY: 1 + sinP * 0.1, rotDeg: u * 360, alpha: 1, done: u >= 1 };
    case "dodge":
      return { dx: -sinP * worldH * 0.34, dy: -sinP * worldH * 0.06, scaleX: 0.96, scaleY: 1.04, rotDeg: -sinP * 10, alpha: 1, done: u >= 1 };
    case "float":
      return { dx: 0, dy: -Math.abs(Math.sin(elapsedMs / 550)) * worldH * 0.16, scaleX: 1.05, scaleY: 1.05, rotDeg: 0, alpha: 1, done: false };
    case "cast":
      return { dx: 0, dy: -Math.sin(elapsedMs / 320) * worldH * 0.08, scaleX: 1.06 + Math.sin(elapsedMs / 260) * 0.05, scaleY: 1.06 + Math.sin(elapsedMs / 260) * 0.05, rotDeg: 0, alpha: 1, done: false };
    case "charge":
    case "rage":
      return { dx: Math.sin(elapsedMs / 45) * worldH * 0.035, dy: 0, scaleX: 1.05 + Math.sin(elapsedMs / 180) * 0.06, scaleY: 1.05 + Math.sin(elapsedMs / 180) * 0.06, rotDeg: 0, alpha: 1, done: false };
    default:
      return { dx: 0, dy: 0, scaleX: 1, scaleY: 1, rotDeg: 0, alpha: 1, done: true };
  }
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

function drawCurvedArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curve: TokenPathCurve,
  accent: string,
  scale: number
) {
  const { cx, cy } = computeCurveControlPoint(x1, y1, x2, y2, curve);
  const inv = Math.max(0.4, 1 / Math.max(0.05, scale));
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2.5, 3.8 * inv);
  ctx.lineCap = "round";
  ctx.setLineDash([Math.max(8, 12 * inv), Math.max(6, 8 * inv)]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  if (curve === "straight") ctx.lineTo(x2, y2);
  else ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start anchor dot
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x1, y1, Math.max(4.5, 6 * inv), 0, Math.PI * 2);
  ctx.fill();

  // Arrowhead tangent at end point
  const tx = curve === "straight" ? x2 - x1 : x2 - cx;
  const ty = curve === "straight" ? y2 - y1 : y2 - cy;
  const ang = Math.atan2(ty, tx);
  const headLen = Math.max(10, 14 * inv);
  ctx.translate(x2, y2);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-headLen, -headLen * 0.45);
  ctx.lineTo(-headLen, headLen * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const TokenEmotionBubble = memo(function TokenEmotionBubble({
  type,
}: {
  type: TokenBubbleType;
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
    <div
      className="tok-bubble-pop"
      style={{
        width: 40,
        height: 36,
        borderRadius: 14,
        background: "rgba(14,18,30,0.92)",
        border: "2px solid rgba(255,255,255,0.28)",
        boxShadow: "0 8px 20px rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {renderGlyph()}
    </div>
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
  embersSpawns = [],
  onEmbersSpawnComplete,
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
  remoteTokenTargetsRef,
  pickPointMode = null,
  spellPointMarkers,
  onPickStagePoint,
}: MapCutsceneStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glEngineRef = useRef<TheaterWebGLEngine | null>(null);
  const gmOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gmOverlayCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const gmOverlayDirtyClearedRef = useRef<boolean>(true);
  const worldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const embersLayerRef = useRef<HTMLDivElement | null>(null);
  const [useWebGL, setUseWebGL] = useState<boolean>(true);
  const useWebGLRef = useRef<boolean>(true);
  useWebGLRef.current = useWebGL;

  const fallbackToCanvas2D = useCallback(() => {
    if (!useWebGLRef.current) return;
    useWebGLRef.current = false;
    setUseWebGL(false);
  }, []);
  const speechBubbleRef = useRef<HTMLDivElement | null>(null);
  const speechBubbleBoxRef = useRef<HTMLDivElement | null>(null);
  const speechTailRef = useRef<HTMLDivElement | null>(null);
  const emotionDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inlineBoxRef = useRef<HTMLDivElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);

  const dirtyRef = useRef<boolean>(true);
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
  }, []);

  const motionActiveRef = useRef<boolean>(motionActive);
  const smoothDriftRef = useRef({ scale: 1, x: 0, y: 0, rot: 0 });
  const liveDragPosRef = useRef<Record<string, { x: number; y: number }>>({});
  const liveGhostDragRef = useRef<{ tokenId: string; x: number; y: number } | null>(null);
  const remoteRenderedPosRef = useRef<Record<string, { x: number; y: number }>>({});
  const lastFrameTimeRef = useRef<number>(performance.now());
  const remoteTargetsPropRef = useRef(remoteTokenTargetsRef);
  remoteTargetsPropRef.current = remoteTokenTargetsRef;

  const lastBubbleSigRef = useRef<string>("");
  const lastEmbersTransformRef = useRef<string>("");
  const bubbleSizeRef = useRef<{ w: number; h: number }>({ w: 200, h: 64 });
  const tokenStreamStampRef = useRef<number>(0);

  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });
  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;

  const [revealedCount, setRevealedCount] = useState<number>(0);

  // Active canvas-native beat transition & impact animation clocks
  const transitionAnimRef = useRef<{ kind: MapBeatTransition; startMs: number; durMs: number } | null>(null);
  const lastTransitionKeyRef = useRef<number>(transitionKey);
  const impactAnimRef = useRef<{ kind: SlideImpact; startMs: number; durMs: number } | null>(null);
  const lastImpactKeyRef = useRef<number>(impactEvent.key);
  const actionAnimRef = useRef<Record<string, { action: TokenCutsceneAction; key: number; startMs: number }>>({});
  const revealAnimRef = useRef<Record<string, { style: TokenRevealStyle; key: number; startMs: number }>>({});

  // Latest prop refs for zero-rebind RAF canvas engine
  const stateRef = useRef(theaterState);
  const visibleItemsRef = useRef<ObrImage[]>([]);
  const itemMapRef = useRef<Map<string, ObrImage>>(new Map());
  const pendingRef = useRef(pendingPositions);
  const glidesRef = useRef(activeGlides);
  const draftCuesRef = useRef(draftCues);
  const inlinePromptRef = useRef(inlinePrompt);
  const dpiRef = useRef(sceneDpi);
  const roleRef = useRef(role);
  const cleanPreviewRef = useRef(cleanPreview);
  const stagingModeRef = useRef(stagingMode);
  const selectedTokenIdRef = useRef(selectedTokenId);
  const spellMarkersRef = useRef(spellPointMarkers);
  const tokenBubblesRef = useRef(tokenBubbles);

  const renderCamRef = useRef({
    x: theaterState.camera.x,
    y: theaterState.camera.y,
    viewWidth: theaterState.camera.viewWidth,
  });
  const tweenRef = useRef<{
    from: { x: number; y: number; viewWidth: number };
    to: { x: number; y: number; viewWidth: number };
    start: number;
    duration: number;
  } | null>(null);
  const lastCmdSeqRef = useRef<number>(-1);
  const lastStateCamSigRef = useRef<string>("");
  const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panStreamStampRef = useRef<number>(0);
  const driftStartTimeRef = useRef<number>(performance.now());
  const liveGlideCoordsRef = useRef<Record<string, { x: number; y: number }>>({});
  const prevGlidingIdsRef = useRef<Set<string>>(new Set());

  const dragRef = useRef<
    | null
    | { kind: "pan"; startX: number; startY: number; origCamX: number; origCamY: number }
    | {
        kind: "token" | "ghost";
        tokenId: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        moved: boolean;
      }
  >(null);

  const visibleSceneItems = useMemo(() => {
    return sceneItems.filter((item) => (role === "GM" && !cleanPreview ? true : item.visible));
  }, [sceneItems, role, cleanPreview]);

  // Initialize hardware WebGL2/WebGL1 sprite engine with automatic 2D Canvas safety fallback
  useEffect(() => {
    if (!useWebGL) return;
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const engine = TheaterWebGLEngine.create(canvas);
    if (!engine) {
      fallbackToCanvas2D();
      return;
    }
    glEngineRef.current = engine;
    dirtyRef.current = true;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      fallbackToCanvas2D();
    };
    canvas.addEventListener("webglcontextlost", handleContextLost, false);

    return () => {
      canvas.removeEventListener("webglcontextlost", handleContextLost, false);
      if (glEngineRef.current === engine) {
        glEngineRef.current = null;
      }
      engine.dispose();
    };
  }, [useWebGL, fallbackToCanvas2D]);

  // Keep refs synchronized & mark canvas dirty on visual changes
  useEffect(() => {
    stateRef.current = theaterState;
    lastBubbleSigRef.current = "";
    dirtyRef.current = true;
  }, [theaterState]);

  useEffect(() => {
    visibleItemsRef.current = visibleSceneItems;
    const map = new Map<string, ObrImage>();
    for (const item of visibleSceneItems) map.set(item.id, item);
    itemMapRef.current = map;
    if (useWebGL && glEngineRef.current) {
      const eng = glEngineRef.current;
      for (const it of visibleSceneItems) {
        eng.ensureTexture(
          it.image.url,
          it.layer === "MAP" || it.layer === "DRAWING",
          markDirty,
          fallbackToCanvas2D
        );
      }
    } else if (!useWebGL) {
      preloadStageBitmaps(
        visibleSceneItems.map((it) => ({
          url: it.image.url,
          isMapLike: it.layer === "MAP" || it.layer === "DRAWING",
        })),
        markDirty
      );
    }
    dirtyRef.current = true;
  }, [visibleSceneItems, useWebGL, markDirty, fallbackToCanvas2D]);

  useEffect(() => { pendingRef.current = pendingPositions; dirtyRef.current = true; }, [pendingPositions]);
  useEffect(() => { glidesRef.current = activeGlides; dirtyRef.current = true; }, [activeGlides]);
  useEffect(() => { draftCuesRef.current = draftCues; dirtyRef.current = true; }, [draftCues]);
  useEffect(() => { inlinePromptRef.current = inlinePrompt; dirtyRef.current = true; }, [inlinePrompt]);
  useEffect(() => { dpiRef.current = sceneDpi; dirtyRef.current = true; }, [sceneDpi]);
  useEffect(() => { roleRef.current = role; dirtyRef.current = true; }, [role]);
  useEffect(() => { cleanPreviewRef.current = cleanPreview; dirtyRef.current = true; }, [cleanPreview]);
  useEffect(() => { stagingModeRef.current = stagingMode; dirtyRef.current = true; }, [stagingMode]);
  useEffect(() => { selectedTokenIdRef.current = selectedTokenId; dirtyRef.current = true; }, [selectedTokenId]);
  useEffect(() => { spellMarkersRef.current = spellPointMarkers; dirtyRef.current = true; }, [spellPointMarkers]);
  useEffect(() => { tokenBubblesRef.current = tokenBubbles; dirtyRef.current = true; }, [tokenBubbles]);

  // Synchronize Embers overlay transform immediately on mount/resize/spell spawn
  const hasEmbersContent = embersVisualItems.length > 0 || embersSpawns.length > 0;
  useLayoutEffect(() => {
    if (!hasEmbersContent || !embersLayerRef.current) {
      lastEmbersTransformRef.current = "";
      return;
    }
    const { w } = stageSizeRef.current;
    const cam = renderCamRef.current;
    const sd = smoothDriftRef.current;
    const baseScale = w / Math.max(200, cam.viewWidth);
    const finalScale = baseScale * sd.scale;
    const nextTransform = `translate3d(${sd.x.toFixed(2)}px, ${sd.y.toFixed(2)}px, 0) rotate(${sd.rot.toFixed(3)}deg) scale(${finalScale.toFixed(5)}) translate3d(${(-cam.x).toFixed(2)}px, ${(-cam.y).toFixed(2)}px, 0)`;
    lastEmbersTransformRef.current = nextTransform;
    embersLayerRef.current.style.transform = nextTransform;
    dirtyRef.current = true;
  }, [hasEmbersContent, embersVisualItems.length, embersSpawns.length, stageSize.w, stageSize.h]);

  useEffect(() => {
    const now = performance.now();
    const nextMap: Record<string, { action: TokenCutsceneAction; key: number; startMs: number }> = {};
    for (const [id, info] of Object.entries(tokenActions)) {
      if (!info || info.action === "none") continue;
      const prev = actionAnimRef.current[id];
      nextMap[id] =
        prev && prev.key === info.key
          ? prev
          : { action: info.action, key: info.key, startMs: now };
    }
    actionAnimRef.current = nextMap;
    dirtyRef.current = true;
  }, [tokenActions]);

  useEffect(() => {
    const now = performance.now();
    const nextMap: Record<string, { style: TokenRevealStyle; key: number; startMs: number }> = {};
    for (const [id, info] of Object.entries(tokenReveals)) {
      if (!info || info.style === "none") continue;
      const prev = revealAnimRef.current[id];
      nextMap[id] =
        prev && prev.key === info.key
          ? prev
          : { style: info.style, key: info.key, startMs: now };
    }
    revealAnimRef.current = nextMap;
    dirtyRef.current = true;
  }, [tokenReveals]);

  useEffect(() => {
    driftStartTimeRef.current = performance.now();
    dirtyRef.current = true;
  }, [theaterState.cameraDrift, transitionKey, cameraCommand?.seq]);

  useEffect(() => {
    motionActiveRef.current = motionActive;
    if (motionActive) driftStartTimeRef.current = performance.now();
    dirtyRef.current = true;
  }, [motionActive]);

  // Trigger canvas-native beat transition (0% CSS filter cost, locked 60 FPS)
  useEffect(() => {
    if (transitionKey === lastTransitionKeyRef.current) return;
    lastTransitionKeyRef.current = transitionKey;
    const tr = stateRef.current.transition;
    if (!tr || tr === "none") {
      transitionAnimRef.current = null;
      return;
    }
    transitionAnimRef.current = {
      kind: tr,
      startMs: performance.now(),
      durMs: tr === "fade" || tr === "glitch" ? 420 : 620,
    };
    dirtyRef.current = true;
  }, [transitionKey]);

  // Trigger canvas-native camera impact shake/zoomPunch
  useEffect(() => {
    if (impactEvent.key === lastImpactKeyRef.current) return;
    lastImpactKeyRef.current = impactEvent.key;
    const kind = impactEvent.kind;
    if (!kind || kind === "none" || impactEvent.key === 0) return;
    if (
      kind === "shake" ||
      kind === "heavyShake" ||
      kind === "chromatic" ||
      kind === "zoomPunch" ||
      kind === "timeFreeze"
    ) {
      impactAnimRef.current = {
        kind,
        startMs: performance.now(),
        durMs: kind === "timeFreeze" ? 1600 : 600,
      };
      dirtyRef.current = true;
    }
  }, [impactEvent]);

  // Snap tokens cleanly when staging ghosts are cleared
  useEffect(() => {
    if (!resetPositionsKey) return;
    liveGlideCoordsRef.current = {};
    remoteRenderedPosRef.current = {};
    const rt = remoteTargetsPropRef.current?.current;
    if (rt) {
      for (const k of Object.keys(rt)) delete rt[k];
    }
    prevGlidingIdsRef.current.clear();
    dirtyRef.current = true;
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
        dirtyRef.current = true;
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
    dirtyRef.current = true;
  }, [cameraCommand]);

  // Respond to incoming state camera updates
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
    dirtyRef.current = true;
  }, [
    theaterState.camera.x,
    theaterState.camera.y,
    theaterState.camera.viewWidth,
    theaterState.cameraDurationSec,
  ]);

  // Typewriter text reveal
  const textAnimation: SlideTextAnimation = theaterState.textAnimation || "none";
  const typewriterSpeed: SlideTypewriterSpeed = theaterState.typewriterSpeed || "normal";
  const richSegments = useMemo(() => parseRichSegments(theaterState.caption || ""), [theaterState.caption]);
  const plainLength = useMemo(
    () => richSegments.reduce((sum, s) => sum + s.text.length, 0),
    [richSegments]
  );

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

  const hasOverheadSpeech =
    theaterState.speechMode !== "narration" &&
    Boolean(theaterState.speakerTokenId) &&
    Boolean(theaterState.caption.trim()) &&
    visibleSceneItems.some((i) => i.id === theaterState.speakerTokenId);

  useEffect(() => {
    const box = speechBubbleBoxRef.current;
    if (!hasOverheadSpeech || !box) return;
    const updateDims = () => {
      if (box.clientWidth > 0 && box.clientHeight > 0) {
        bubbleSizeRef.current = { w: box.clientWidth, h: box.clientHeight };
        lastBubbleSigRef.current = "";
        dirtyRef.current = true;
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

  // =========================================================================
  // MAIN 2D CANVAS RENDER LOOP (Demand-driven, 0% CPU when stationary)
  // =========================================================================
  useEffect(() => {
    let rafId = 0;

    const renderFrame = (now: number) => {
      rafId = window.requestAnimationFrame(renderFrame);

      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      const state = stateRef.current;
      const { w, h } = stageSizeRef.current;
      if (w <= 0 || h <= 0) return;

      const glEngine = useWebGLRef.current ? glEngineRef.current : null;
      const fallbackCanvas = !glEngine ? worldCanvasRef.current : null;
      if (!glEngine && !fallbackCanvas) return;

      const glides = glidesRef.current;
      const remoteTargets = remoteTargetsPropRef.current?.current;
      const hasRemoteTargets = Boolean(remoteTargets && Object.keys(remoteTargets).length > 0);
      const hasGlides = Object.keys(glides).length > 0 || prevGlidingIdsRef.current.size > 0;
      const allowMotion = roleRef.current !== "GM" || motionActiveRef.current;
      const sd = smoothDriftRef.current;
      const isDrifting =
        (allowMotion && (state.cameraDrift || "none") !== "none") ||
        Math.abs(sd.scale - 1) > 0.0003 ||
        Math.abs(sd.x) > 0.05 ||
        Math.abs(sd.y) > 0.05 ||
        Math.abs(sd.rot) > 0.005;
      const isFollowing = Boolean(allowMotion && state.followTokenId);
      const hasActiveTransition = Boolean(transitionAnimRef.current);
      const hasActiveImpact = Boolean(impactAnimRef.current);
      const hasActiveActions = Object.keys(actionAnimRef.current).length > 0;
      const hasActiveReveals = Object.keys(revealAnimRef.current).length > 0;

      const isAnimating = Boolean(
        dragRef.current ||
          tweenRef.current ||
          hasGlides ||
          hasRemoteTargets ||
          isDrifting ||
          isFollowing ||
          hasActiveTransition ||
          hasActiveImpact ||
          hasActiveActions ||
          hasActiveReveals
      );

      if (!dirtyRef.current && !isAnimating) {
        return;
      }
      dirtyRef.current = false;

      const items = visibleItemsRef.current;
      const itemMap = itemMapRef.current;
      const pending = pendingRef.current;
      const dpi = dpiRef.current;
      const activeCoords = liveGlideCoordsRef.current;
      const currentGlideIds = new Set(Object.keys(glides));
      const remoteRendered = remoteRenderedPosRef.current;

      // 0. Smooth remote DM drag interpolation
      if (remoteTargets) {
        const lerpAlpha = 1 - Math.exp(-dtSec * 18);
        for (const id of Object.keys(remoteTargets)) {
          const target = remoteTargets[id];
          const item = itemMap.get(id);
          const ageMs = now - target.ts;
          if (!item || ageMs > 4200) {
            delete remoteTargets[id];
            delete remoteRendered[id];
            continue;
          }
          if (!remoteRendered[id]) {
            const initPos = pending[id] || item.position;
            remoteRendered[id] = { x: initPos.x, y: initPos.y };
          }
          const cur = remoteRendered[id];
          const dx = target.x - cur.x;
          const dy = target.y - cur.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.35) {
            cur.x = target.x;
            cur.y = target.y;
          } else {
            cur.x += dx * lerpAlpha;
            cur.y += dy * lerpAlpha;
          }
          const sceneArrived =
            Math.hypot(item.position.x - target.x, item.position.y - target.y) < 2;
          if (sceneArrived && dist < 0.5 && ageMs > 350) {
            delete remoteTargets[id];
            delete remoteRendered[id];
          }
        }
      }

      const resolveLivePos = (item: ObrImage) =>
        liveDragPosRef.current[item.id] ||
        activeCoords[item.id] ||
        remoteRendered[item.id] ||
        pending[item.id] ||
        item.position;

      // 1. Update delayed curved token glides
      for (const oldId of prevGlidingIdsRef.current) {
        if (!currentGlideIds.has(oldId)) delete activeCoords[oldId];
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
        activeCoords[id] = evaluateBezierPoint(g.fromX, g.fromY, g.toX, g.toY, g.curve, easedU);
      }

      // 2. Step camera tween & follow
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
          renderCamRef.current.x += (met.centerX - renderCamRef.current.x) * 0.095;
          renderCamRef.current.y += (met.centerY - renderCamRef.current.y) * 0.095;
        }
      }

      // 3. Camera drift math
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

      // 4. Evaluate active canvas transition & impact camera offsets
      let trOffX = 0;
      let trOffY = 0;
      let trScale = 1;
      let trRotDeg = 0;
      let trProgress = 1;
      let activeTrKind: MapBeatTransition = "none";

      const trAnim = transitionAnimRef.current;
      if (trAnim) {
        const u = Math.min(1, Math.max(0, (now - trAnim.startMs) / trAnim.durMs));
        trProgress = u;
        activeTrKind = trAnim.kind;
        const easeOut = 1 - Math.pow(1 - u, 3);
        if (trAnim.kind === "slideLeft") trOffX = (1 - easeOut) * w * 0.12;
        else if (trAnim.kind === "slideRight") trOffX = -(1 - easeOut) * w * 0.12;
        else if (trAnim.kind === "swirlIn") {
          trScale = 1 + (1 - easeOut) * 0.12;
          trRotDeg = -(1 - easeOut) * 4;
        } else if (trAnim.kind === "glitch") {
          trOffX = Math.sin(u * Math.PI * 10) * (1 - u) * 14;
        } else if (trAnim.kind === "holyBloom" || trAnim.kind === "burnIn" || trAnim.kind === "blurIn") {
          trScale = 1 + (1 - easeOut) * 0.03;
        }
        if (u >= 1) {
          transitionAnimRef.current = null;
        }
      }

      let impOffX = 0;
      let impOffY = 0;
      let impScale = 1;
      let impTimeFreezeAlpha = 0;
      const impAnim = impactAnimRef.current;
      if (impAnim) {
        const u = Math.min(1, Math.max(0, (now - impAnim.startMs) / impAnim.durMs));
        if (impAnim.kind === "shake" || impAnim.kind === "heavyShake") {
          const amp = impAnim.kind === "heavyShake" ? 18 : 9;
          const decay = 1 - u;
          impOffX = Math.sin(u * Math.PI * 14) * amp * decay;
          impOffY = Math.cos(u * Math.PI * 11) * amp * 0.7 * decay;
        } else if (impAnim.kind === "zoomPunch") {
          impScale = 1 + Math.sin(u * Math.PI) * 0.08;
        } else if (impAnim.kind === "chromatic") {
          impOffX = Math.sin(u * Math.PI * 8) * (1 - u) * 7;
        } else if (impAnim.kind === "timeFreeze") {
          impTimeFreezeAlpha = u < 0.15 ? (u / 0.15) * 0.35 : u < 0.75 ? 0.35 : ((1 - u) / 0.25) * 0.35;
        }
        if (u >= 1) {
          impactAnimRef.current = null;
        }
      }

      const cam = renderCamRef.current;
      const baseScale = w / Math.max(200, cam.viewWidth);
      const finalScale = baseScale * sd.scale * trScale * impScale;
      const totalShiftX = sd.x + trOffX + impOffX;
      const totalShiftY = sd.y + trOffY + impOffY;
      const totalRotDeg = sd.rot + trRotDeg;

      const worldCssTransform = `translate3d(${totalShiftX.toFixed(2)}px, ${totalShiftY.toFixed(2)}px, 0) rotate(${totalRotDeg.toFixed(3)}deg) scale(${finalScale.toFixed(5)}) translate3d(${(-cam.x).toFixed(2)}px, ${(-cam.y).toFixed(2)}px, 0)`;

      const rotRad = (totalRotDeg * Math.PI) / 180;
      const cosR = Math.cos(rotRad);
      const sinR = Math.sin(rotRad);
      const projectWorld = (wx: number, wy: number) => {
        const rx = (wx - cam.x) * finalScale;
        const ry = (wy - cam.y) * finalScale;
        return {
          sx: w / 2 + totalShiftX + (rx * cosR - ry * sinR),
          sy: h / 2 + totalShiftY + (rx * sinR + ry * cosR),
        };
      };

      // Compute viewport frustum in world coordinates (with generous margin for rotation/scale)
      const halfWorldW = (w / finalScale) * 0.72;
      const halfWorldH = (h / finalScale) * 0.72;
      const viewMinX = cam.x - halfWorldW;
      const viewMaxX = cam.x + halfWorldW;
      const viewMinY = cam.y - halfWorldH;
      const viewMaxY = cam.y + halfWorldH;

      const isGmEdit = roleRef.current === "GM" && !cleanPreviewRef.current;
      const selId = selectedTokenIdRef.current;
      const cues = draftCuesRef.current;

      if (glEngine) {
        // =====================================================================
        // PATH A: HARDWARE WEBGL2 / WEBGL1 GPU SPRITE ENGINE (< 0.2ms / frame!)
        // =====================================================================
        const glDpr = Math.min(2, window.devicePixelRatio || 1);
        glEngine.beginFrame(w, h, glDpr, cam.x, cam.y, finalScale, totalShiftX, totalShiftY, totalRotDeg);

        const gmVectors: Array<{
          item: ObrImage;
          x: number;
          y: number;
          rot: number;
          sx: number;
          sy: number;
          drawX: number;
          drawY: number;
          worldW: number;
          worldH: number;
          isSelected: boolean;
          isHiddenOnGm: boolean;
          isSpeaking: boolean;
        }> = [];

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const isMapLike = item.layer === "MAP" || item.layer === "DRAWING";
          const isInteractiveToken =
            item.layer === "CHARACTER" || item.layer === "MOUNT" || item.layer === "PROP";
          const livePos = resolveLivePos(item);
          const draftOverride = isGmEdit ? cues[item.id] : undefined;
          const visualMeta = state.tokenVisuals?.[item.id];
          const scaleMult = draftOverride?.scaleMult ?? visualMeta?.scaleMult ?? 1;
          const rotOffset = draftOverride?.rotationOffset ?? visualMeta?.rotationOffset ?? 0;
          const visualEff = draftOverride?.visualEffect ?? visualMeta?.visualEffect ?? "normal";

          const met = getTokenWorldMetrics(item, livePos, dpi, scaleMult);
          if (
            met.rightX < viewMinX ||
            met.leftX > viewMaxX ||
            met.bottomY < viewMinY ||
            met.topY > viewMaxY
          ) {
            continue;
          }

          const tex = glEngine.ensureTexture(item.image.url, isMapLike, markDirty, fallbackToCanvas2D);
          if (!tex) continue;

          const isHiddenOnGm = isGmEdit && !item.visible;
          const isSelected = isGmEdit && selId === item.id;
          const isSpeaking =
            state.speakerTokenId === item.id && Boolean(state.caption.trim());

          let actDx = 0;
          let actDy = 0;
          let actSx = 1;
          let actSy = 1;
          let actRot = 0;
          let actAlpha = 1;
          const actEntry = actionAnimRef.current[item.id];
          if (actEntry && isInteractiveToken) {
            const ev = evalTokenActionTransform(actEntry.action, now - actEntry.startMs, met.worldH);
            actDx = ev.dx;
            actDy = ev.dy;
            actSx = ev.scaleX;
            actSy = ev.scaleY;
            actRot = ev.rotDeg;
            actAlpha = ev.alpha;
            if (ev.done) delete actionAnimRef.current[item.id];
          }

          const totalAlpha = (isHiddenOnGm ? 0.42 : visualEff === "ghost" ? 0.72 : 1) * actAlpha;
          if (totalAlpha <= 0.01) continue;

          const totalItemRot = (item.rotation || 0) + rotOffset + actRot;
          const speakBoost = isSpeaking && !actEntry ? 1.07 : 1;
          const sx = met.baseSx * scaleMult * speakBoost * actSx;
          const sy = met.baseSy * scaleMult * speakBoost * actSy;
          const drawX = -met.offX;
          const drawY = -met.offY;

          // Aura halos behind token on GPU
          if (
            isInteractiveToken &&
            (isSpeaking || visualEff === "holy" || visualEff === "crimsonAura" || visualEff === "ghost")
          ) {
            const auraHex = isSpeaking
              ? state.speakerColor
              : visualEff === "holy"
              ? "#fde047"
              : visualEff === "crimsonAura"
              ? "#ef4444"
              : "#38bdf8";
            const pt = projectWorld(met.centerX + actDx, met.centerY + actDy);
            const screenRad = Math.max(met.worldW * Math.abs(sx), met.worldH * Math.abs(sy)) * 0.5 * finalScale;
            const outerR = screenRad * 1.35;
            const c0 = hexToRgba(auraHex, 0.55);
            const c1 = hexToRgba(auraHex, 0.22);
            const c2 = hexToRgba(auraHex, 0);
            glEngine.drawRadialGradient(
              pt.sx - outerR,
              pt.sy - outerR,
              outerR * 2,
              outerR * 2,
              pt.sx,
              pt.sy,
              screenRad * 0.58,
              outerR,
              0.5,
              c0,
              c1,
              c2
            );
          }

          const tintMode: 0 | 1 | 2 =
            isInteractiveToken && visualEff === "silhouette"
              ? 1
              : isInteractiveToken && visualEff === "stone"
              ? 2
              : 0;

          glEngine.drawSprite(
            tex,
            livePos.x + actDx,
            livePos.y + actDy,
            sx,
            sy,
            totalItemRot,
            drawX,
            drawY,
            met.worldW,
            met.worldH,
            totalAlpha,
            tintMode
          );

          // GPU reveal expanding ring (works on both DM & Player with zero 2D canvas!)
          const revEntry = revealAnimRef.current[item.id];
          if (revEntry) {
            const ru = Math.min(1, (now - revEntry.startMs) / 720);
            const rHex =
              revEntry.style === "flame"
                ? "#fb923c"
                : revEntry.style === "frost"
                ? "#7dd3fc"
                : revEntry.style === "thunder"
                ? "#fde047"
                : revEntry.style === "holy"
                ? "#fef08a"
                : "#c084fc";
            const pt = projectWorld(met.centerX + actDx, met.centerY + actDy);
            const baseR = Math.max(met.worldW * Math.abs(sx), met.worldH * Math.abs(sy)) * 0.5 * finalScale;
            glEngine.drawRing(pt.sx, pt.sy, baseR * (0.6 + ru * 1.15), 3.5, hexToRgba(rHex, (1 - ru) * 0.92));
            if (ru >= 1) delete revealAnimRef.current[item.id];
          }

          // Active speaker crisp ring on Player view via GPU too
          if (isInteractiveToken && isSpeaking && !isGmEdit) {
            const pt = projectWorld(met.centerX + actDx, met.centerY + actDy);
            const baseR = Math.max(met.worldW * Math.abs(sx), met.worldH * Math.abs(sy)) * 0.5 * finalScale;
            glEngine.drawRing(pt.sx, pt.sy, baseR, 2.2, hexToRgba(state.speakerColor, 0.95));
          }

          if (isGmEdit && isInteractiveToken && (isSelected || isHiddenOnGm || isSpeaking)) {
            gmVectors.push({
              item,
              x: livePos.x + actDx,
              y: livePos.y + actDy,
              rot: totalItemRot,
              sx,
              sy,
              drawX,
              drawY,
              worldW: met.worldW,
              worldH: met.worldH,
              isSelected,
              isHiddenOnGm,
              isSpeaking,
            });
          }
        }

        // GM-only ghost token sprites drawn right inside WebGL (0 2D drawImage calls!)
        if (isGmEdit && stagingModeRef.current) {
          const liveGhost = liveGhostDragRef.current;
          for (const cue of Object.values(cues)) {
            if (liveGhost && liveGhost.tokenId === cue.tokenId) continue;
            const token = itemMap.get(cue.tokenId);
            if (!token) continue;
            const curPos = pending[token.id] || token.position;
            const fromX = typeof cue.fromX === "number" ? cue.fromX : curPos.x;
            const fromY = typeof cue.fromY === "number" ? cue.fromY : curPos.y;
            if (Math.hypot(cue.x - fromX, cue.y - fromY) <= 10) continue;
            const scaleMult = cue.scaleMult ?? 1;
            const endM = getTokenWorldMetrics(token, { x: cue.x, y: cue.y }, dpi, scaleMult);
            const tokenAtDest = Math.hypot(curPos.x - cue.x, curPos.y - cue.y) <= 10;
            const gTex = glEngine.ensureTexture(token.image.url, false, markDirty, fallbackToCanvas2D);
            if (gTex) {
              glEngine.drawSprite(
                gTex,
                tokenAtDest ? fromX : cue.x,
                tokenAtDest ? fromY : cue.y,
                endM.baseSx * scaleMult,
                endM.baseSy * scaleMult,
                (token.rotation || 0) + (cue.rotationOffset || 0),
                -endM.offX,
                -endM.offY,
                endM.worldW,
                endM.worldH,
                tokenAtDest ? 0.34 : 0.48,
                0
              );
            }
          }
          if (liveGhost) {
            const token = itemMap.get(liveGhost.tokenId);
            if (token) {
              const cue = cues[liveGhost.tokenId];
              const scaleMult = cue?.scaleMult ?? state.tokenVisuals?.[liveGhost.tokenId]?.scaleMult ?? 1;
              const endM = getTokenWorldMetrics(token, { x: liveGhost.x, y: liveGhost.y }, dpi, scaleMult);
              const gTex = glEngine.ensureTexture(token.image.url, false, markDirty, fallbackToCanvas2D);
              if (gTex) {
                glEngine.drawSprite(
                  gTex,
                  liveGhost.x,
                  liveGhost.y,
                  endM.baseSx * scaleMult,
                  endM.baseSy * scaleMult,
                  (token.rotation || 0) + (cue?.rotationOffset || 0),
                  -endM.offX,
                  -endM.offY,
                  endM.worldW,
                  endM.worldH,
                  0.55,
                  0
                );
              }
            }
          }
        }

        // Screen-space Spotlight Vignette on GPU
        if (state.spotlightDim) {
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
          glEngine.drawRadialGradient(
            0,
            0,
            w,
            h,
            sx,
            sy,
            w * 0.095,
            w * 0.38,
            0.42,
            { r: 0.016, g: 0.024, b: 0.055, a: 0 },
            { r: 0.016, g: 0.024, b: 0.055, a: 0.36 },
            { r: 0.016, g: 0.024, b: 0.055, a: 0.85 }
          );
        }

        // TimeFreeze veil on GPU
        if (impTimeFreezeAlpha > 0.01) {
          glEngine.drawSolidRect(0, 0, w, h, { r: 0.58, g: 0.64, b: 0.72, a: impTimeFreezeAlpha });
        }

        // All 11 Beat Transitions on GPU (0.03ms!)
        if (activeTrKind !== "none" && trProgress < 1) {
          const rem = 1 - Math.pow(trProgress, 1.35);
          if (activeTrKind === "burnIn") {
            glEngine.drawRadialGradient(
              0, 0, w, h, w / 2, h / 2, w * 0.05, w * 0.65, 0.5,
              { r: 0.984, g: 0.573, b: 0.235, a: rem * 0.85 },
              { r: 0.604, g: 0.204, b: 0.071, a: rem * 0.92 },
              { r: 0.047, g: 0.024, b: 0.016, a: rem * 0.98 }
            );
          } else if (activeTrKind === "holyBloom") {
            glEngine.drawRadialGradient(
              0, 0, w, h, w / 2, h / 2, w * 0.04, w * 0.72, 0.52,
              { r: 1, g: 1, b: 0.96, a: rem },
              { r: 0.992, g: 0.878, b: 0.278, a: rem * 0.86 },
              { r: 1, g: 1, b: 1, a: rem * 0.95 }
            );
          } else if (activeTrKind === "bloodWash") {
            glEngine.drawRadialGradient(
              0, 0, w, h, w / 2, h / 2, w * 0.06, w * 0.7, 0.55,
              { r: 0.725, g: 0.11, b: 0.11, a: rem * 0.78 },
              { r: 0.498, g: 0.114, b: 0.114, a: rem * 0.94 },
              { r: 0.176, g: 0.024, b: 0.039, a: rem * 0.98 }
            );
          } else if (activeTrKind === "blackout" || activeTrKind === "fade" || activeTrKind === "blurIn") {
            glEngine.drawSolidRect(0, 0, w, h, {
              r: 0.024,
              g: 0.031,
              b: 0.063,
              a: rem * (activeTrKind === "blackout" ? 1 : 0.84),
            });
          } else if (activeTrKind === "whiteout") {
            glEngine.drawSolidRect(0, 0, w, h, { r: 1, g: 1, b: 1, a: rem });
          } else if (activeTrKind === "curtain") {
            const panelW = (w / 2) * (1 - easeCamera(trProgress));
            const dark = { r: 0.024, g: 0.031, b: 0.063, a: 1 };
            glEngine.drawSolidRect(0, 0, panelW, h, dark);
            glEngine.drawSolidRect(w - panelW, 0, panelW, h, dark);
          } else if (activeTrKind === "verticalCurtain") {
            const panelH = (h / 2) * (1 - easeCamera(trProgress));
            const dark = { r: 0.024, g: 0.031, b: 0.063, a: 1 };
            glEngine.drawSolidRect(0, 0, w, panelH, dark);
            glEngine.drawSolidRect(0, h - panelH, w, panelH, dark);
          } else if (activeTrKind === "iris") {
            const maxR = Math.hypot(w / 2, h / 2);
            const openR = maxR * easeCamera(trProgress);
            glEngine.drawIrisCutout(w / 2, h / 2, Math.max(1, openR), { r: 0.024, g: 0.031, b: 0.063, a: 1 });
          } else if (activeTrKind === "slashCut") {
            const p = easeCamera(trProgress);
            glEngine.drawSlashCut(p, 1 - p);
          }
        }

        // GM-only tiny vector overlay (arrows, selection rings, spell pins — ZERO drawImage calls!)
        if (isGmEdit && gmOverlayCanvasRef.current) {
          const ovCanvas = gmOverlayCanvasRef.current;
          const spMarkers = spellMarkersRef.current;
          const hasGhosts =
            stagingModeRef.current &&
            (Boolean(liveGhostDragRef.current) || Object.keys(cues).length > 0);
          const hasPins = Boolean(spMarkers && (spMarkers.source || spMarkers.target));
          const hasVectors = gmVectors.length > 0 || hasGhosts || hasPins;

          if (hasVectors || !gmOverlayDirtyClearedRef.current) {
            if (ovCanvas.width !== w) ovCanvas.width = w;
            if (ovCanvas.height !== h) ovCanvas.height = h;
            let octx = gmOverlayCtxRef.current;
            if (!octx || octx.canvas !== ovCanvas) {
              octx = ovCanvas.getContext("2d", { alpha: true });
              gmOverlayCtxRef.current = octx;
            }
            if (octx) {
              octx.setTransform(1, 0, 0, 1, 0, 0);
              octx.clearRect(0, 0, w, h);
              if (!hasVectors) {
                gmOverlayDirtyClearedRef.current = true;
              } else {
                gmOverlayDirtyClearedRef.current = false;
                octx.save();
                octx.translate(w / 2 + totalShiftX, h / 2 + totalShiftY);
                if (totalRotDeg !== 0) octx.rotate(rotRad);
                octx.scale(finalScale, finalScale);
                octx.translate(-cam.x, -cam.y);

                for (const v of gmVectors) {
                  octx.save();
                  octx.translate(v.x, v.y);
                  if (v.rot !== 0) octx.rotate((v.rot * Math.PI) / 180);
                  octx.scale(v.sx, v.sy);
                  const ringWidth = Math.max(2.5, 3.5 / Math.max(0.08, finalScale * Math.abs(v.sx)));
                  octx.lineWidth = ringWidth;
                  octx.strokeStyle = v.isSelected
                    ? "#bb99ff"
                    : v.isHiddenOnGm
                    ? "#fbbf24"
                    : state.speakerColor;
                  if (v.isHiddenOnGm && !v.isSelected) {
                    octx.setLineDash([ringWidth * 3, ringWidth * 2]);
                  }
                  octx.beginPath();
                  if (v.item.layer === "CHARACTER" || v.item.layer === "MOUNT") {
                    octx.arc(v.drawX + v.worldW / 2, v.drawY + v.worldH / 2, Math.max(v.worldW, v.worldH) * 0.5, 0, Math.PI * 2);
                  } else {
                    octx.rect(v.drawX, v.drawY, v.worldW, v.worldH);
                  }
                  octx.stroke();
                  octx.setLineDash([]);
                  octx.restore();
                }

                if (stagingModeRef.current) {
                  const liveGhost = liveGhostDragRef.current;
                  for (const cue of Object.values(cues)) {
                    if (liveGhost && liveGhost.tokenId === cue.tokenId) continue;
                    const token = itemMap.get(cue.tokenId);
                    if (!token) continue;
                    const curPos = pending[token.id] || token.position;
                    const fromX = typeof cue.fromX === "number" ? cue.fromX : curPos.x;
                    const fromY = typeof cue.fromY === "number" ? cue.fromY : curPos.y;
                    if (Math.hypot(cue.x - fromX, cue.y - fromY) <= 10) continue;
                    const scaleMult = cue.scaleMult ?? 1;
                    const startM = getTokenWorldMetrics(token, { x: fromX, y: fromY }, dpi, scaleMult);
                    const endM = getTokenWorldMetrics(token, { x: cue.x, y: cue.y }, dpi, scaleMult);
                    const tokenAtDest = Math.hypot(curPos.x - cue.x, curPos.y - cue.y) <= 10;
                    const accent =
                      cue.moveStyle === "dash"
                        ? "#fb7185"
                        : cue.moveStyle === "teleport"
                        ? "#c084fc"
                        : cue.moveStyle === "walk"
                        ? "#38bdf8"
                        : "#34d399";
                    drawCurvedArrow(
                      octx,
                      startM.centerX,
                      startM.centerY,
                      endM.centerX,
                      endM.centerY,
                      cue.pathCurve || "straight",
                      accent,
                      finalScale
                    );
                    const gx = tokenAtDest ? fromX : cue.x;
                    const gy = tokenAtDest ? fromY : cue.y;
                    octx.save();
                    octx.translate(gx, gy);
                    octx.rotate(((token.rotation || 0) + (cue.rotationOffset || 0)) * (Math.PI / 180));
                    octx.scale(endM.baseSx * scaleMult, endM.baseSy * scaleMult);
                    octx.strokeStyle = accent;
                    octx.lineWidth = Math.max(2.5, 3.5 / Math.max(0.08, finalScale));
                    octx.setLineDash([8, 6]);
                    octx.beginPath();
                    octx.arc(-endM.offX + endM.worldW / 2, -endM.offY + endM.worldH / 2, Math.max(endM.worldW, endM.worldH) * 0.5, 0, Math.PI * 2);
                    octx.stroke();
                    octx.restore();
                  }

                  if (liveGhost) {
                    const token = itemMap.get(liveGhost.tokenId);
                    if (token) {
                      const cue = cues[liveGhost.tokenId];
                      const scaleMult = cue?.scaleMult ?? state.tokenVisuals?.[liveGhost.tokenId]?.scaleMult ?? 1;
                      const curPos = pending[token.id] || token.position;
                      const fromX = typeof cue?.fromX === "number" ? cue.fromX : curPos.x;
                      const fromY = typeof cue?.fromY === "number" ? cue.fromY : curPos.y;
                      const startM = getTokenWorldMetrics(token, { x: fromX, y: fromY }, dpi, scaleMult);
                      const endM = getTokenWorldMetrics(token, { x: liveGhost.x, y: liveGhost.y }, dpi, scaleMult);
                      const accent =
                        cue?.moveStyle === "dash"
                          ? "#fb7185"
                          : cue?.moveStyle === "teleport"
                          ? "#c084fc"
                          : cue?.moveStyle === "walk"
                          ? "#38bdf8"
                          : "#34d399";
                      drawCurvedArrow(
                        octx,
                        startM.centerX,
                        startM.centerY,
                        endM.centerX,
                        endM.centerY,
                        cue?.pathCurve || "straight",
                        accent,
                        finalScale
                      );
                    }
                  }
                }

                if (spMarkers) {
                  const inv = 1 / Math.max(0.08, finalScale);
                  const drawPin = (pt: { x: number; y: number }, color: string, label: string) => {
                    octx!.save();
                    octx!.translate(pt.x, pt.y);
                    octx!.fillStyle = `${color}38`;
                    octx!.strokeStyle = color;
                    octx!.lineWidth = 2.5 * inv;
                    octx!.beginPath();
                    octx!.arc(0, 0, 14 * inv, 0, Math.PI * 2);
                    octx!.fill();
                    octx!.stroke();
                    octx!.fillStyle = "#ffffff";
                    octx!.font = `900 ${Math.round(11 * inv)}px sans-serif`;
                    octx!.textAlign = "center";
                    octx!.textBaseline = "middle";
                    octx!.fillText(label, 0, 0);
                    octx!.restore();
                  };
                  if (spMarkers.source) drawPin(spMarkers.source, "#38bdf8", "起");
                  if (spMarkers.target) drawPin(spMarkers.target, "#fb7185", "標");
                }
                octx.restore();
              }
            }
          }
        }
      } else if (fallbackCanvas) {
        // =====================================================================
        // PATH B: AUTOMATIC LIGHTWEIGHT 2D CANVAS FALLBACK (for non-CORS URLs)
        // =====================================================================
        if (fallbackCanvas.width !== w) fallbackCanvas.width = w;
        if (fallbackCanvas.height !== h) fallbackCanvas.height = h;
        let ctx = canvasCtxRef.current;
        if (!ctx || ctx.canvas !== fallbackCanvas) {
          ctx = fallbackCanvas.getContext("2d", { alpha: false });
          canvasCtxRef.current = ctx;
        }
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "low";
          ctx.fillStyle = "#070910";
          ctx.fillRect(0, 0, w, h);

          ctx.save();
          ctx.translate(w / 2 + totalShiftX, h / 2 + totalShiftY);
          if (totalRotDeg !== 0) ctx.rotate(rotRad);
          ctx.scale(finalScale, finalScale);
          ctx.translate(-cam.x, -cam.y);

          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const isMapLike = item.layer === "MAP" || item.layer === "DRAWING";
            const isInteractiveToken =
              item.layer === "CHARACTER" || item.layer === "MOUNT" || item.layer === "PROP";
            const livePos = resolveLivePos(item);
            const draftOverride = isGmEdit ? cues[item.id] : undefined;
            const visualMeta = state.tokenVisuals?.[item.id];
            const scaleMult = draftOverride?.scaleMult ?? visualMeta?.scaleMult ?? 1;
            const rotOffset = draftOverride?.rotationOffset ?? visualMeta?.rotationOffset ?? 0;
            const visualEff = draftOverride?.visualEffect ?? visualMeta?.visualEffect ?? "normal";

            const met = getTokenWorldMetrics(item, livePos, dpi, scaleMult);
            if (
              met.rightX < viewMinX ||
              met.leftX > viewMaxX ||
              met.bottomY < viewMinY ||
              met.topY > viewMaxY
            ) {
              continue;
            }

            const bmp = getCachedStageBitmap(item.image.url, isMapLike, markDirty);
            if (!bmp) continue;

            const isHiddenOnGm = isGmEdit && !item.visible;
            const isSelected = isGmEdit && selId === item.id;
            const isSpeaking =
              state.speakerTokenId === item.id && Boolean(state.caption.trim());

            let actDx = 0;
            let actDy = 0;
            let actSx = 1;
            let actSy = 1;
            let actRot = 0;
            let actAlpha = 1;
            const actEntry = actionAnimRef.current[item.id];
            if (actEntry && isInteractiveToken) {
              const ev = evalTokenActionTransform(actEntry.action, now - actEntry.startMs, met.worldH);
              actDx = ev.dx;
              actDy = ev.dy;
              actSx = ev.scaleX;
              actSy = ev.scaleY;
              actRot = ev.rotDeg;
              actAlpha = ev.alpha;
              if (ev.done) delete actionAnimRef.current[item.id];
            }

            const totalAlpha = (isHiddenOnGm ? 0.42 : visualEff === "ghost" ? 0.72 : 1) * actAlpha;
            if (totalAlpha <= 0.01) continue;

            ctx.save();
            ctx.translate(livePos.x + actDx, livePos.y + actDy);
            const totalItemRot = (item.rotation || 0) + rotOffset + actRot;
            if (totalItemRot !== 0) ctx.rotate((totalItemRot * Math.PI) / 180);
            const speakBoost = isSpeaking && !actEntry ? 1.07 : 1;
            ctx.scale(met.baseSx * scaleMult * speakBoost * actSx, met.baseSy * scaleMult * speakBoost * actSy);

            const drawX = -met.offX;
            const drawY = -met.offY;
            const cxLocal = drawX + met.worldW / 2;
            const cyLocal = drawY + met.worldH / 2;
            const radLocal = Math.max(met.worldW, met.worldH) * 0.5;

            if (isInteractiveToken && (isSpeaking || visualEff === "holy" || visualEff === "crimsonAura" || visualEff === "ghost")) {
              const auraColor = isSpeaking
                ? state.speakerColor
                : visualEff === "holy"
                ? "#fde047"
                : visualEff === "crimsonAura"
                ? "#ef4444"
                : "#38bdf8";
              const auraGrad = ctx.createRadialGradient(
                cxLocal,
                cyLocal,
                radLocal * 0.65,
                cxLocal,
                cyLocal,
                radLocal * 1.32
              );
              auraGrad.addColorStop(0, `${auraColor}88`);
              auraGrad.addColorStop(1, `${auraColor}00`);
              ctx.fillStyle = auraGrad;
              ctx.beginPath();
              ctx.arc(cxLocal, cyLocal, radLocal * 1.32, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.globalAlpha = totalAlpha;
            ctx.drawImage(bmp, drawX, drawY, met.worldW, met.worldH);

            if (isInteractiveToken && visualEff === "silhouette") {
              ctx.globalAlpha = 0.78 * totalAlpha;
              ctx.fillStyle = "#090a14";
              ctx.beginPath();
              ctx.arc(cxLocal, cyLocal, radLocal * 0.96, 0, Math.PI * 2);
              ctx.fill();
            } else if (isInteractiveToken && visualEff === "stone") {
              ctx.globalAlpha = 0.38 * totalAlpha;
              ctx.fillStyle = "#94a3b8";
              ctx.beginPath();
              ctx.arc(cxLocal, cyLocal, radLocal * 0.96, 0, Math.PI * 2);
              ctx.fill();
            }

            if (isInteractiveToken && (isSelected || isHiddenOnGm || isSpeaking)) {
              ctx.globalAlpha = 1;
              const ringWidth = Math.max(2.5, 3.5 / Math.max(0.08, finalScale * Math.abs(met.baseSx)));
              ctx.lineWidth = ringWidth;
              ctx.strokeStyle = isSelected
                ? "#bb99ff"
                : isHiddenOnGm
                ? "#fbbf24"
                : state.speakerColor;
              if (isHiddenOnGm && !isSelected) {
                ctx.setLineDash([ringWidth * 3, ringWidth * 2]);
              }
              ctx.beginPath();
              if (item.layer === "CHARACTER" || item.layer === "MOUNT") {
                ctx.arc(cxLocal, cyLocal, radLocal, 0, Math.PI * 2);
              } else {
                ctx.rect(drawX, drawY, met.worldW, met.worldH);
              }
              ctx.stroke();
              ctx.setLineDash([]);
            }

            const revEntry = revealAnimRef.current[item.id];
            if (revEntry) {
              const ru = Math.min(1, (now - revEntry.startMs) / 720);
              const rColor =
                revEntry.style === "flame"
                  ? "#fb923c"
                  : revEntry.style === "frost"
                  ? "#7dd3fc"
                  : revEntry.style === "thunder"
                  ? "#fde047"
                  : revEntry.style === "holy"
                  ? "#fef08a"
                  : "#c084fc";
              ctx.globalAlpha = (1 - ru) * 0.92;
              ctx.strokeStyle = rColor;
              ctx.lineWidth = Math.max(3, 6 / Math.max(0.08, finalScale));
              ctx.beginPath();
              ctx.arc(cxLocal, cyLocal, radLocal * (0.6 + ru * 1.15), 0, Math.PI * 2);
              ctx.stroke();
              if (ru >= 1) delete revealAnimRef.current[item.id];
            }

            ctx.restore();
          }

          if (isGmEdit && stagingModeRef.current) {
            const liveGhost = liveGhostDragRef.current;
            for (const cue of Object.values(cues)) {
              if (liveGhost && liveGhost.tokenId === cue.tokenId) continue;
              const token = itemMap.get(cue.tokenId);
              if (!token) continue;
              const curPos = pending[token.id] || token.position;
              const fromX = typeof cue.fromX === "number" ? cue.fromX : curPos.x;
              const fromY = typeof cue.fromY === "number" ? cue.fromY : curPos.y;
              if (Math.hypot(cue.x - fromX, cue.y - fromY) <= 10) continue;
              const scaleMult = cue.scaleMult ?? 1;
              const startM = getTokenWorldMetrics(token, { x: fromX, y: fromY }, dpi, scaleMult);
              const endM = getTokenWorldMetrics(token, { x: cue.x, y: cue.y }, dpi, scaleMult);
              const tokenAtDest = Math.hypot(curPos.x - cue.x, curPos.y - cue.y) <= 10;
              const accent =
                cue.moveStyle === "dash"
                  ? "#fb7185"
                  : cue.moveStyle === "teleport"
                  ? "#c084fc"
                  : cue.moveStyle === "walk"
                  ? "#38bdf8"
                  : "#34d399";
              drawCurvedArrow(
                ctx,
                startM.centerX,
                startM.centerY,
                endM.centerX,
                endM.centerY,
                cue.pathCurve || "straight",
                accent,
                finalScale
              );
              const gx = tokenAtDest ? fromX : cue.x;
              const gy = tokenAtDest ? fromY : cue.y;
              const gBmp = getCachedStageBitmap(token.image.url, false, markDirty);
              if (gBmp) {
                ctx.save();
                ctx.translate(gx, gy);
                ctx.rotate(((token.rotation || 0) + (cue.rotationOffset || 0)) * (Math.PI / 180));
                ctx.scale(endM.baseSx * scaleMult, endM.baseSy * scaleMult);
                ctx.globalAlpha = tokenAtDest ? 0.34 : 0.48;
                ctx.drawImage(gBmp, -endM.offX, -endM.offY, endM.worldW, endM.worldH);
                ctx.globalAlpha = 0.9;
                ctx.strokeStyle = accent;
                ctx.lineWidth = Math.max(2.5, 3.5 / Math.max(0.08, finalScale));
                ctx.setLineDash([8, 6]);
                ctx.beginPath();
                ctx.arc(-endM.offX + endM.worldW / 2, -endM.offY + endM.worldH / 2, Math.max(endM.worldW, endM.worldH) * 0.5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
              }
            }
            if (liveGhost) {
              const token = itemMap.get(liveGhost.tokenId);
              if (token) {
                const cue = cues[liveGhost.tokenId];
                const scaleMult = cue?.scaleMult ?? state.tokenVisuals?.[liveGhost.tokenId]?.scaleMult ?? 1;
                const curPos = pending[token.id] || token.position;
                const fromX = typeof cue?.fromX === "number" ? cue.fromX : curPos.x;
                const fromY = typeof cue?.fromY === "number" ? cue.fromY : curPos.y;
                const startM = getTokenWorldMetrics(token, { x: fromX, y: fromY }, dpi, scaleMult);
                const endM = getTokenWorldMetrics(token, { x: liveGhost.x, y: liveGhost.y }, dpi, scaleMult);
                const accent =
                  cue?.moveStyle === "dash"
                    ? "#fb7185"
                    : cue?.moveStyle === "teleport"
                    ? "#c084fc"
                    : cue?.moveStyle === "walk"
                    ? "#38bdf8"
                    : "#34d399";
                drawCurvedArrow(
                  ctx,
                  startM.centerX,
                  startM.centerY,
                  endM.centerX,
                  endM.centerY,
                  cue?.pathCurve || "straight",
                  accent,
                  finalScale
                );
                const gBmp = getCachedStageBitmap(token.image.url, false, markDirty);
                if (gBmp) {
                  ctx.save();
                  ctx.translate(liveGhost.x, liveGhost.y);
                  ctx.rotate(((token.rotation || 0) + (cue?.rotationOffset || 0)) * (Math.PI / 180));
                  ctx.scale(endM.baseSx * scaleMult, endM.baseSy * scaleMult);
                  ctx.globalAlpha = 0.55;
                  ctx.drawImage(gBmp, -endM.offX, -endM.offY, endM.worldW, endM.worldH);
                  ctx.restore();
                }
              }
            }
          }

          const spMarkers = spellMarkersRef.current;
          if (isGmEdit && spMarkers) {
            const inv = 1 / Math.max(0.08, finalScale);
            const drawPin = (pt: { x: number; y: number }, color: string, label: string) => {
              ctx!.save();
              ctx!.translate(pt.x, pt.y);
              ctx!.fillStyle = `${color}38`;
              ctx!.strokeStyle = color;
              ctx!.lineWidth = 2.5 * inv;
              ctx!.beginPath();
              ctx!.arc(0, 0, 14 * inv, 0, Math.PI * 2);
              ctx!.fill();
              ctx!.stroke();
              ctx!.fillStyle = "#ffffff";
              ctx!.font = `900 ${Math.round(11 * inv)}px sans-serif`;
              ctx!.textAlign = "center";
              ctx!.textBaseline = "middle";
              ctx!.fillText(label, 0, 0);
              ctx!.restore();
            };
            if (spMarkers.source) drawPin(spMarkers.source, "#38bdf8", "起");
            if (spMarkers.target) drawPin(spMarkers.target, "#fb7185", "標");
          }

          ctx.restore();

          if (state.spotlightDim) {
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
            const spGrad = ctx.createRadialGradient(sx, sy, w * 0.095, sx, sy, w * 0.38);
            spGrad.addColorStop(0, "rgba(4,6,14,0)");
            spGrad.addColorStop(0.42, "rgba(4,6,14,0.36)");
            spGrad.addColorStop(1, "rgba(4,6,14,0.85)");
            ctx.fillStyle = spGrad;
            ctx.fillRect(0, 0, w, h);
          }

          if (impTimeFreezeAlpha > 0.01) {
            ctx.fillStyle = `rgba(148, 163, 184, ${impTimeFreezeAlpha})`;
            ctx.fillRect(0, 0, w, h);
          }

          if (activeTrKind !== "none" && trProgress < 1) {
            const rem = 1 - Math.pow(trProgress, 1.35);
            ctx.save();
            if (activeTrKind === "burnIn") {
              const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.05, w / 2, h / 2, w * 0.65);
              g.addColorStop(0, `rgba(251, 146, 60, ${rem * 0.85})`);
              g.addColorStop(0.5, `rgba(154, 52, 18, ${rem * 0.92})`);
              g.addColorStop(1, `rgba(12, 6, 4, ${rem * 0.98})`);
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, w, h);
            } else if (activeTrKind === "holyBloom") {
              const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.04, w / 2, h / 2, w * 0.72);
              g.addColorStop(0, `rgba(255, 255, 245, ${rem})`);
              g.addColorStop(0.52, `rgba(253, 224, 71, ${rem * 0.86})`);
              g.addColorStop(1, `rgba(255, 255, 255, ${rem * 0.95})`);
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, w, h);
            } else if (activeTrKind === "bloodWash") {
              const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.06, w / 2, h / 2, w * 0.7);
              g.addColorStop(0, `rgba(185, 28, 28, ${rem * 0.78})`);
              g.addColorStop(0.55, `rgba(127, 29, 29, ${rem * 0.94})`);
              g.addColorStop(1, `rgba(45, 6, 10, ${rem * 0.98})`);
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, w, h);
            } else if (activeTrKind === "blackout" || activeTrKind === "fade" || activeTrKind === "blurIn") {
              ctx.fillStyle = `rgba(6, 8, 16, ${rem * (activeTrKind === "blackout" ? 1 : 0.84)})`;
              ctx.fillRect(0, 0, w, h);
            } else if (activeTrKind === "whiteout") {
              ctx.fillStyle = `rgba(255, 255, 255, ${rem})`;
              ctx.fillRect(0, 0, w, h);
            } else if (activeTrKind === "curtain") {
              const panelW = (w / 2) * (1 - easeCamera(trProgress));
              ctx.fillStyle = "#060810";
              ctx.fillRect(0, 0, panelW, h);
              ctx.fillRect(w - panelW, 0, panelW, h);
            } else if (activeTrKind === "verticalCurtain") {
              const panelH = (h / 2) * (1 - easeCamera(trProgress));
              ctx.fillStyle = "#060810";
              ctx.fillRect(0, 0, w, panelH);
              ctx.fillRect(0, h - panelH, w, panelH);
            } else if (activeTrKind === "iris") {
              const maxR = Math.hypot(w / 2, h / 2);
              const openR = maxR * easeCamera(trProgress);
              ctx.fillStyle = "#060810";
              ctx.beginPath();
              ctx.rect(0, 0, w, h);
              ctx.arc(w / 2, h / 2, Math.max(1, openR), 0, Math.PI * 2, true);
              ctx.fill("evenodd");
            } else if (activeTrKind === "slashCut") {
              const p = easeCamera(trProgress);
              ctx.fillStyle = `rgba(6, 8, 16, ${(1 - p) * 0.92})`;
              ctx.beginPath();
              ctx.moveTo(w * p, 0);
              ctx.lineTo(w, 0);
              ctx.lineTo(w, h);
              ctx.lineTo(w * Math.max(0, p - 0.16), h);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = `rgba(248, 250, 252, ${(1 - p) * 0.95})`;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.moveTo(w * p, 0);
              ctx.lineTo(w * Math.max(0, p - 0.16), h);
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }

      // 11. Sync optional Embers overlay layer ONLY if Embers spells are mounted
      if (embersLayerRef.current && worldCssTransform !== lastEmbersTransformRef.current) {
        lastEmbersTransformRef.current = worldCssTransform;
        embersLayerRef.current.style.transform = worldCssTransform;
      }

      // 12. Position active emotion bubbles cleanly in screen coordinates
      const bubs = tokenBubblesRef.current;
      for (const [tokId, bInfo] of Object.entries(bubs)) {
        if (!bInfo || bInfo.bubble === "none") continue;
        const domEl = emotionDomRefs.current[tokId];
        const tokItem = itemMap.get(tokId);
        if (!domEl || !tokItem) continue;
        const met = getTokenWorldMetrics(tokItem, resolveLivePos(tokItem), dpi);
        const topPt = projectWorld(met.centerX, met.topY);
        domEl.style.left = `${topPt.sx}px`;
        domEl.style.top = `${topPt.sy - 10}px`;
      }

      // 13. Smart 4-way speech bubble placement
      const uiScale = Math.max(0.7, Math.min(1.22, w / 960));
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

          let side: BubbleSide = "top";
          const nearLeftEdge = centerPt.sx < minX + bw * 0.42;
          const nearRightEdge = centerPt.sx > maxX - bw * 0.42;

          if (nearLeftEdge && roomRight >= bw + gap) side = "right";
          else if (nearRightEdge && roomLeft >= bw + gap) side = "left";
          else if (roomTop >= bh + gap) side = "top";
          else if (roomBottom >= bh + gap) side = "bottom";
          else if (roomRight >= bw + gap || roomLeft >= bw + gap) side = roomRight >= roomLeft ? "right" : "left";
          else side = roomBottom > roomTop ? "bottom" : "top";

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

      // 14. Inline speech box anchor
      const prompt = inlinePromptRef.current;
      if (inlineBoxRef.current && prompt?.mode === "bubble" && prompt.tokenId) {
        const pItem = itemMap.get(prompt.tokenId);
        if (pItem) {
          const met = getTokenWorldMetrics(pItem, resolveLivePos(pItem), dpi);
          const topPt = projectWorld(met.centerX, met.topY);
          inlineBoxRef.current.style.left = `${Math.max(170, Math.min(w - 170, topPt.sx))}px`;
          inlineBoxRef.current.style.top = `${Math.max(58, Math.min(h - 72, topPt.sy - 14))}px`;
        }
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
    };
  }, [markDirty, fallbackToCanvas2D]);

  // =========================================================================
  // CANVAS HIT-TESTING & ZERO-LAG POINTER CONTROLS
  // =========================================================================
  const screenToWorld = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { wx: 0, wy: 0 };
    const rect = el.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = renderCamRef.current;
    const scale = stageSizeRef.current.w / Math.max(200, cam.viewWidth);
    return {
      wx: cam.x + (sx - stageSizeRef.current.w / 2) / scale,
      wy: cam.y + (sy - stageSizeRef.current.h / 2) / scale,
    };
  };

  const hitTestStage = (wx: number, wy: number): { token: ObrImage; fromGhost: boolean } | null => {
    const items = visibleItemsRef.current;
    const dpi = dpiRef.current;
    const cues = draftCuesRef.current;
    const pending = pendingRef.current;

    // 1. Check ghost destination pins first when in staging mode
    if (stagingModeRef.current && !cleanPreviewRef.current) {
      for (const cue of Object.values(cues)) {
        const tok = itemMapRef.current.get(cue.tokenId);
        if (!tok) continue;
        const curPos = pending[tok.id] || tok.position;
        if (Math.hypot(curPos.x - cue.x, curPos.y - cue.y) <= 10) continue;
        const scaleMult = cue.scaleMult ?? 1;
        const endM = getTokenWorldMetrics(tok, { x: cue.x, y: cue.y }, dpi, scaleMult);
        if (wx >= endM.leftX && wx <= endM.rightX && wy >= endM.topY && wy <= endM.bottomY) {
          return { token: tok, fromGhost: true };
        }
      }
    }

    // 2. Reverse Z-order scan for interactive tokens (CHARACTER / MOUNT / PROP)
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.layer !== "CHARACTER" && item.layer !== "MOUNT" && item.layer !== "PROP") continue;
      const pos =
        liveDragPosRef.current[item.id] ||
        liveGlideCoordsRef.current[item.id] ||
        pending[item.id] ||
        item.position;
      const scaleMult =
        cues[item.id]?.scaleMult ?? stateRef.current.tokenVisuals?.[item.id]?.scaleMult ?? 1;
      const met = getTokenWorldMetrics(item, pos, dpi, scaleMult);
      if (wx >= met.leftX && wx <= met.rightX && wy >= met.topY && wy <= met.bottomY) {
        return { token: item, fromGhost: false };
      }
    }

    return null;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (role !== "GM" || e.button !== 0) return;
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);

    if (pickPointMode) {
      e.stopPropagation();
      onPickStagePoint?.(Math.round(wx), Math.round(wy));
      return;
    }

    onInlinePromptChange?.(null);
    e.currentTarget.setPointerCapture(e.pointerId);

    const hit = hitTestStage(wx, wy);
    if (hit) {
      onSelectToken?.(hit.token.id);
      const ghostCue = draftCuesRef.current[hit.token.id];
      const basePos =
        stagingModeRef.current && hit.fromGhost && ghostCue
          ? { x: ghostCue.x, y: ghostCue.y }
          : pendingRef.current[hit.token.id] || hit.token.position;
      dragRef.current = {
        kind: stagingModeRef.current ? "ghost" : "token",
        tokenId: hit.token.id,
        startX: e.clientX,
        startY: e.clientY,
        origX: basePos.x,
        origY: basePos.y,
        moved: false,
      };
      dirtyRef.current = true;
      return;
    }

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
    dirtyRef.current = true;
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
      dirtyRef.current = true;

      const now = Date.now();
      if (onCameraStream && now - panStreamStampRef.current > 180) {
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
      liveGhostDragRef.current = { tokenId: act.tokenId, x: nextX, y: nextY };
      dirtyRef.current = true;
      return;
    }

    liveDragPosRef.current[act.tokenId] = { x: nextX, y: nextY };
    dirtyRef.current = true;
    const now = Date.now();
    if (onDirectTokenDrag && now - tokenStreamStampRef.current > 55) {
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
      dirtyRef.current = true;
      return;
    }

    if (act.kind === "ghost") {
      liveGhostDragRef.current = null;
    } else {
      delete liveDragPosRef.current[act.tokenId];
    }
    dirtyRef.current = true;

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

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (role !== "GM" || pickPointMode) return;
    e.stopPropagation();
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = hitTestStage(wx, wy);
    if (hit && !hit.fromGhost) {
      onTokenDoubleClick?.(hit.token);
    } else {
      onStageDoubleClick?.();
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
    dirtyRef.current = true;

    if (wheelCommitTimerRef.current) clearTimeout(wheelCommitTimerRef.current);
    wheelCommitTimerRef.current = setTimeout(() => {
      onCameraCommit?.(nextCam, true);
    }, 95);
  };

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

  const activeEmotionList = Object.entries(tokenBubbles).filter(
    ([, info]) => info && info.bubble !== "none"
  );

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
    <div
      ref={stageRef}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onWheel={handleStageWheel}
      onDoubleClick={handleStageDoubleClick}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundColor: "#070910",
        overflow: "hidden",
        contain: "strict",
        isolation: "isolate",
        userSelect: "none",
        cursor: role === "GM" ? (pickPointMode ? "crosshair" : "grab") : "default",
      }}
    >
      {/* Primary Hardware WebGL2/WebGL1 World Engine (full 4K mipmaps, <0.2ms/frame) with automatic 2D Canvas fallback */}
      {useWebGL ? (
        <>
          <canvas
            ref={glCanvasRef}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              display: "block",
              pointerEvents: "none",
              zIndex: 1,
            }}
          />
          {role === "GM" && !cleanPreview && (
            <canvas
              ref={gmOverlayCanvasRef}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                display: "block",
                pointerEvents: "none",
                zIndex: 2,
              }}
            />
          )}
        </>
      ) : (
        <canvas
          ref={worldCanvasRef}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            display: "block",
            pointerEvents: "none",
            zIndex: 1,
          }}
        />
      )}

      {/* Optional Embers WebM/Image spell layer (only mounted when spells are active) */}
      {hasEmbersContent && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            pointerEvents: "none",
            zIndex: 4,
          }}
        >
          <div
            ref={embersLayerRef}
            style={{
              position: "absolute",
              left: stageSize.w / 2,
              top: stageSize.h / 2,
              transformOrigin: "0 0",
              willChange: "transform",
            }}
          >
            {embersVisualItems.map((emItem) => (
              <EmbersProjectedItem key={emItem.id} item={emItem} sceneDpi={sceneDpi} />
            ))}
            {embersSpawns.map((spawn) => (
              <EmbersSpawnedEffect
                key={spawn.spawnId}
                spawn={spawn}
                sceneDpi={sceneDpi}
                onComplete={onEmbersSpawnComplete}
              />
            ))}
          </div>
        </div>
      )}

      {/* Lightweight alpha color grading overlay */}
      <TheaterColorGradeLayer filter={theaterState.filter} />

      {/* 30 FPS atmospheric mist & particles canvas */}
      <CanvasAtmosphereLayer
        mistLayer={theaterState.mistLayer}
        mistIntensity={theaterState.mistIntensity ?? 0.65}
        particles={theaterState.particles}
        particleDensity={theaterState.particleDensity ?? 0.65}
      />

      {/* Cinema frames */}
      <TheaterFrameOverlay kind={theaterState.frameOverlay} />

      {/* Decoupled one-shot impact flash/pulse/slash overlay */}
      <TheaterImpactOverlay kind={impactEvent.kind} impactKey={impactEvent.key} />

      {/* Active Token Emotion Bubbles */}
      {activeEmotionList.map(([tokId, bInfo]) => (
        <div
          key={`${tokId}-${bInfo.key}`}
          ref={(el) => {
            emotionDomRefs.current[tokId] = el;
          }}
          style={{
            position: "absolute",
            left: -999,
            top: -999,
            transform: "translate(-50%, -100%)",
            pointerEvents: "none",
            zIndex: 23,
          }}
        >
          <TokenEmotionBubble type={bInfo.bubble} />
        </div>
      ))}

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
            spacing={isBarFrame ? 1 : 0.45}
            sx={{ maxWidth: 780, mx: "auto", textAlign: "center" }}
          >
            {showName && (
              <Typography
                sx={{
                  fontSize: 12,
                  fontWeight: 900,
                  letterSpacing: 1.5,
                  color: theaterState.speakerColor,
                  fontFamily,
                  textShadow: "0 2px 8px rgba(0,0,0,0.95)",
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

      {/* GM-only Free Stage Position Picker Indicator */}
      {role === "GM" && pickPointMode && (
        <Box
          onPointerDown={(e) => e.stopPropagation()}
          sx={{
            position: "absolute",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 46,
            px: 1.6,
            py: 0.45,
            borderRadius: 99,
            bgcolor: pickPointMode === "source" ? "rgba(139,92,246,0.92)" : "rgba(225,29,72,0.92)",
            color: "#ffffff",
            fontSize: 11.5,
            fontWeight: 900,
            boxShadow: "0 8px 24px rgba(0,0,0,0.65)",
            pointerEvents: "none",
            whiteSpace: "nowrap",
          }}
        >
          點擊舞台任意位置指定{pickPointMode === "source" ? "施法起點" : "施法目標"}（Esc 取消）
        </Box>
      )}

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
    </div>
  );
});
