// src/components/EmbersCutsceneEffects.tsx
import { memo, useEffect, useRef, useState } from "react";
import { Image as ObrImage } from "@owlbear-rodeo/sdk";
import { Box } from "@mui/material";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import {
  EmbersVisualMotionConfig,
  EmbersVisualSpawnItem,
  EmbersVisualSpawnPacket,
} from "../helpers/embersSpellBridge";

// Graceful spell thumbnail with automatic icon fallback
export const EmbersSpellThumb = memo(function EmbersSpellThumb({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url || failed) {
    return (
      <Box
        sx={{
          width: 24,
          height: 24,
          borderRadius: 1.5,
          bgcolor: "rgba(139,108,232,0.22)",
          border: "1px solid rgba(187,153,255,0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <AutoFixHighRoundedIcon sx={{ fontSize: 14, color: "#c4b5fd" }} />
      </Box>
    );
  }

  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      style={{
        width: 24,
        height: 24,
        objectFit: "cover",
        borderRadius: 6,
        backgroundColor: "rgba(0,0,0,0.35)",
        flexShrink: 0,
      }}
    />
  );
});

// Project persistent Embers scene items directly into cutscene world space
export const EmbersProjectedItem = memo(function EmbersProjectedItem({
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

function hasActiveMotion(motion?: EmbersVisualMotionConfig): boolean {
  if (!motion) return false;
  return (
    (motion.mode != null && motion.mode !== "none") ||
    (motion.scaleMode != null && motion.scaleMode !== "none") ||
    Math.abs(motion.spinSpeed ?? 0) > 0.1 ||
    Math.abs(motion.shakeIntensity ?? 0) > 0.005
  );
}

function applyEasing(u: number, easing?: EmbersVisualMotionConfig["easing"]): number {
  const t = Math.max(0, Math.min(1, u));
  if (easing === "LINEAR") return t;
  if (easing === "EASE_IN") return t * t;
  if (easing === "EASE_IN_OUT") return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return 1 - (1 - t) * (1 - t);
}

function evaluateCutsceneMotion(
  motion: EmbersVisualMotionConfig,
  progressRaw: number,
  elapsedMs: number,
  basePos: { x: number; y: number },
  pathSource: { x: number; y: number },
  pathDest: { x: number; y: number },
  unitPx: number
) {
  const tClamped = Math.max(0, Math.min(1, progressRaw));
  const t = applyEasing(tClamped, motion.easing);
  const startPt = motion.reverse ? pathDest : pathSource;
  const endPt = motion.reverse ? pathSource : pathDest;

  let x = basePos.x;
  let y = basePos.y;
  let tangentDeg: number | undefined = undefined;

  if (motion.mode === "linear") {
    x = startPt.x + (endPt.x - startPt.x) * t;
    y = startPt.y + (endPt.y - startPt.y) * t;
    tangentDeg = Math.atan2(endPt.y - startPt.y, endPt.x - startPt.x) * (180 / Math.PI);
  } else if (motion.mode === "arc") {
    const dx = endPt.x - startPt.x;
    const dy = endPt.y - startPt.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const perpX = -dy / len;
    const perpY = dx / len;
    const peak = (motion.arcHeight ?? 1.5) * unitPx;
    const offset = 4 * t * (1 - t) * peak;
    x = startPt.x + dx * t + perpX * offset;
    y = startPt.y + dy * t + perpY * offset;
    const dOffsetDt = 4 * (1 - 2 * t) * peak;
    tangentDeg = Math.atan2(dy + perpY * dOffsetDt, dx + perpX * dOffsetDt) * (180 / Math.PI);
  } else if (motion.mode === "boomerang") {
    const dx = endPt.x - startPt.x;
    const dy = endPt.y - startPt.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const perpX = -dy / len;
    const perpY = dx / len;
    const peak = (motion.arcHeight ?? 1.4) * unitPx;
    const phase = tClamped <= 0.5 ? tClamped * 2 : (1 - tClamped) * 2;
    const side = tClamped <= 0.5 ? 1 : -1;
    const offset = Math.sin(phase * Math.PI) * peak * side;
    x = startPt.x + dx * phase + perpX * offset;
    y = startPt.y + dy * phase + perpY * offset;
    tangentDeg = Math.atan2(dy, dx) * (180 / Math.PI) + (tClamped > 0.5 ? 180 : 0);
  } else if (motion.mode === "orbit") {
    const radiusPx = (motion.orbitRadius ?? 1.2) * unitPx;
    const turns = motion.orbitTurns ?? 1.5;
    const dir = motion.reverse ? -1 : 1;
    const angle = tClamped * Math.PI * 2 * turns * dir;
    x = basePos.x + Math.cos(angle) * radiusPx;
    y = basePos.y + Math.sin(angle) * radiusPx;
  }

  const shakeAmp = Math.max(0, motion.shakeIntensity ?? 0) * unitPx;
  if (shakeAmp > 0.001) {
    x += Math.sin(elapsedMs * 0.067) * shakeAmp;
    y += Math.cos(elapsedMs * 0.089) * shakeAmp;
  }

  let scaleMult = 1;
  if (motion.scaleMode === "pop_in") {
    const p = Math.min(1, tClamped / 0.28);
    scaleMult = 0.15 + 0.85 * (1 - Math.pow(1 - p, 3));
  } else if (motion.scaleMode === "shrink_out") {
    const p = Math.max(0, (tClamped - 0.55) / 0.45);
    scaleMult = Math.max(0.05, 1 - p * p);
  } else if (motion.scaleMode === "pulse") {
    scaleMult = 1 + Math.sin(tClamped * Math.PI * 4) * 0.18;
  } else if (motion.scaleMode === "expand") {
    scaleMult = 0.3 + 1.3 * t;
  } else if (motion.scaleMode === "custom_ramp") {
    const s0 = Math.max(0.05, motion.startScale ?? 1);
    const s1 = Math.max(0.05, motion.endScale ?? 1);
    scaleMult = s0 + (s1 - s0) * t;
  }

  const rotDelta = ((motion.spinSpeed ?? 0) * elapsedMs) / 1000;
  return {
    x,
    y,
    scaleMult,
    rotDelta,
    tangentDeg: motion.orientToPath === false ? undefined : tangentDeg,
  };
}

function SpawnedEffectUnit({
  item,
  spawn,
  sceneDpi,
  onUnitDone,
}: {
  item: EmbersVisualSpawnItem;
  spawn: EmbersVisualSpawnPacket;
  sceneDpi: number;
  onUnitDone: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const startedRef = useRef(false);
  const loopModeRef = useRef(false);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number>(0);

  const isVideo =
    item.mime === "video/webm" || item.url.toLowerCase().includes(".webm");
  const itemDpi = item.dpi || sceneDpi || 150;
  const worldW = (item.width / itemDpi) * sceneDpi;
  const worldH = (item.height / itemDpi) * sceneDpi;
  const offX = (item.offsetX / itemDpi) * sceneDpi;
  const offY = (item.offsetY / itemDpi) * sceneDpi;

  const markDone = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (endTimerRef.current) clearTimeout(endTimerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    onUnitDone();
  };

  const startMotionAndLifetime = (mediaDurationMs?: number) => {
    if (startedRef.current || finishedRef.current) return;
    startedRef.current = true;

    const targetDur = Math.max(200, spawn.durationMs || 1500);
    const isMultiLoop =
      isVideo &&
      mediaDurationMs !== undefined &&
      mediaDurationMs > 0 &&
      targetDur > mediaDurationMs + 350;
    loopModeRef.current = isMultiLoop;

    if (videoRef.current) {
      videoRef.current.loop = isMultiLoop;
    }

    // Start duration timer only after buffering finishes so videos never get cut short
    if (isMultiLoop || !isVideo) {
      endTimerRef.current = setTimeout(markDone, targetDur);
    } else {
      const safeCap = Math.max(targetDur, mediaDurationMs ?? targetDur) + 900;
      endTimerRef.current = setTimeout(markDone, safeCap);
    }

    if (spawn.motion && hasActiveMotion(spawn.motion)) {
      const motion = spawn.motion;
      const startAt = performance.now();
      const animDur =
        !isMultiLoop && mediaDurationMs && mediaDurationMs > 0
          ? Math.min(targetDur, mediaDurationMs)
          : targetDur;
      const basePos = { x: item.x, y: item.y };
      const pathSrc = spawn.pathSource || basePos;
      const pathDst = spawn.pathDestination || basePos;
      const unitPx = spawn.dpi || sceneDpi || 150;

      const step = (now: number) => {
        if (finishedRef.current) return;
        const elapsed = now - startAt;
        const progress = Math.min(1, elapsed / Math.max(150, animDur));
        const sample = evaluateCutsceneMotion(
          motion,
          progress,
          elapsed,
          basePos,
          pathSrc,
          pathDst,
          unitPx
        );
        if (wrapRef.current) {
          const rot =
            sample.tangentDeg !== undefined && Math.abs(motion.spinSpeed ?? 0) < 0.1
              ? sample.tangentDeg
              : item.rotation + sample.rotDelta;
          const sx = item.scaleX * sample.scaleMult;
          const sy = item.scaleY * sample.scaleMult;
          wrapRef.current.style.transform = `translate3d(${sample.x.toFixed(1)}px, ${sample.y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        }
        if (elapsed < animDur) {
          rafRef.current = requestAnimationFrame(step);
        }
      };
      rafRef.current = requestAnimationFrame(step);
    }
  };

  useEffect(() => {
    // Watchdog in case network stalls and onPlaying never fires
    const watchdog = setTimeout(() => {
      if (!startedRef.current) {
        startMotionAndLifetime();
      }
    }, 3200);

    if (isVideo && videoRef.current) {
      videoRef.current.play().catch(() => {});
    }

    return () => {
      clearTimeout(watchdog);
      if (endTimerRef.current) clearTimeout(endTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <Box
      ref={wrapRef}
      sx={{
        position: "absolute",
        left: 0,
        top: 0,
        transformOrigin: "0 0",
        transform: `translate3d(${item.x}px, ${item.y}px, 0) rotate(${item.rotation}deg) scale(${item.scaleX}, ${item.scaleY})`,
        willChange: "transform",
        pointerEvents: "none",
        zIndex: 47,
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
            ref={videoRef}
            src={item.url}
            autoPlay
            muted
            playsInline
            onPlaying={(e) => {
              const dur = e.currentTarget.duration;
              const durMs = Number.isFinite(dur) && dur > 0 ? Math.round(dur * 1000) : undefined;
              startMotionAndLifetime(durMs);
            }}
            onEnded={() => {
              if (!loopModeRef.current) markDone();
            }}
            onError={markDone}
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
            src={item.url}
            alt=""
            draggable={false}
            onLoad={() => startMotionAndLifetime()}
            onError={markDone}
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
}

// Render all items belonging to one spawned Embers effect packet until every item finishes playing
export const EmbersSpawnedEffect = memo(function EmbersSpawnedEffect({
  spawn,
  sceneDpi,
  onComplete,
}: {
  spawn: EmbersVisualSpawnPacket;
  sceneDpi: number;
  onComplete?: (spawnId: string) => void;
}) {
  const remainingRef = useRef(spawn.items.length);

  const handleUnitDone = () => {
    remainingRef.current -= 1;
    if (remainingRef.current <= 0) {
      onComplete?.(spawn.spawnId);
    }
  };

  return (
    <>
      {spawn.items.map((item, idx) => (
        <SpawnedEffectUnit
          key={`${spawn.spawnId}-${item.id}-${idx}`}
          item={item}
          spawn={spawn}
          sceneDpi={sceneDpi}
          onUnitDone={handleUnitDone}
        />
      ))}
    </>
  );
});