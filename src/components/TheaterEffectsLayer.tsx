import { useEffect, useRef, useState } from "react";
import { Box } from "@mui/material";
import { CanvasAtmosphereLayer } from "./CanvasAtmosphereLayer";
import {
  SlideFilter,
  SlideMistLayer,
  SlideParticles,
  SlideFrameOverlay,
  SlideImpact,
  SlideFontStyle,
} from "../helpers/slideshowStore";

export function resolveFontFamily(fontStyle?: SlideFontStyle): string {
  switch (fontStyle) {
    case "serif":
      return "'Noto Serif TC', Georgia, 'PMingLiU', serif";
    case "calligraphy":
      return "'DFKai-SB', 'BiauKai', 'Kaiti TC', 'STKaiti', Georgia, serif";
    case "rounded":
      return "'M PLUS Rounded 1c', 'GenJyuuGothic', 'PingFang TC', 'Microsoft JhengHei', sans-serif";
    case "handwriting":
      return "'Chalkboard SE', 'Segoe Print', 'DFKai-SB', cursive";
    case "mono":
      return "'JetBrains Mono', 'Consolas', 'Courier New', monospace";
    case "poster":
      return "'Microsoft JhengHei', 'PingFang TC', 'Arial Black', sans-serif";
    case "engraved":
      return "'Palatino Linotype', 'Book Antiqua', 'Noto Serif TC', serif";
    case "song":
      return "'PMingLiU', 'MingLiU', 'Songti TC', 'Noto Serif TC', serif";
    case "poetic":
      return "'STFangsong', 'FangSong', 'Kaiti TC', 'Noto Serif TC', serif";
    case "sans":
    default:
      return "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif";
  }
}

export function resolveFilterCss(filter?: SlideFilter): string {
  switch (filter) {
    case "golden":
      return "sepia(0.26) saturate(1.24) brightness(0.97)";
    case "sepia":
      return "sepia(0.62) contrast(1.06) brightness(0.9)";
    case "emerald":
      return "brightness(0.84) contrast(1.08) saturate(1.14) hue-rotate(-14deg)";
    case "midnight":
      return "brightness(0.74) contrast(1.14) saturate(0.84) hue-rotate(14deg)";
    case "crimson":
      return "contrast(1.14) saturate(1.28) brightness(0.84)";
    case "noir":
      return "grayscale(1) contrast(1.3) brightness(0.88)";
    case "arcaneViolet":
      return "contrast(1.12) saturate(1.25) hue-rotate(-28deg) brightness(0.88)";
    case "frostPale":
      return "saturate(0.62) brightness(1.06) contrast(1.08) hue-rotate(12deg)";
    case "sunset":
      return "sepia(0.32) saturate(1.42) contrast(1.08) hue-rotate(-14deg)";
    case "dreamy":
      return "brightness(1.06) saturate(1.18) contrast(0.94)";
    case "toxic":
      return "brightness(0.86) contrast(1.16) saturate(1.32) hue-rotate(36deg)";
    case "abyssal":
      return "brightness(0.62) contrast(1.26) saturate(0.75) hue-rotate(18deg)";
    case "parchmentTone":
      return "sepia(0.45) contrast(0.96) brightness(0.98)";
    case "bleachBypass":
      return "saturate(0.45) contrast(1.32) brightness(0.92)";
    case "moonlitSilver":
      return "saturate(0.55) brightness(0.84) contrast(1.14) hue-rotate(8deg)";
    case "none":
    default:
      return "none";
  }
}

export function resolveVignetteOverlay(filter?: SlideFilter): string | null {
  switch (filter) {
    case "crimson":
      return "radial-gradient(circle, transparent 38%, rgba(153,27,27,0.56) 100%)";
    case "midnight":
      return "radial-gradient(circle, transparent 36%, rgba(15,23,66,0.62) 100%)";
    case "sepia":
      return "radial-gradient(circle, transparent 44%, rgba(69,26,3,0.46) 100%)";
    case "emerald":
      return "radial-gradient(circle, transparent 40%, rgba(6,78,59,0.48) 100%)";
    case "noir":
      return "radial-gradient(circle, transparent 34%, rgba(0,0,0,0.72) 100%)";
    case "golden":
      return "radial-gradient(circle, transparent 46%, rgba(120,53,15,0.34) 100%)";
    case "arcaneViolet":
      return "radial-gradient(circle, transparent 38%, rgba(88,28,135,0.52) 100%)";
    case "frostPale":
      return "radial-gradient(circle, transparent 42%, rgba(14,116,144,0.36) 100%)";
    case "sunset":
      return "radial-gradient(circle, transparent 40%, rgba(154,52,18,0.48) 100%)";
    case "dreamy":
      return "radial-gradient(circle, rgba(244,114,182,0.12) 0%, rgba(139,92,246,0.28) 100%)";
    case "toxic":
      return "radial-gradient(circle, transparent 40%, rgba(20,83,45,0.56) 100%)";
    case "abyssal":
      return "radial-gradient(circle, rgba(15,23,42,0.22) 20%, rgba(2,6,23,0.82) 100%)";
    case "parchmentTone":
      return "radial-gradient(circle, transparent 48%, rgba(120,83,42,0.38) 100%)";
    case "bleachBypass":
      return "radial-gradient(circle, transparent 40%, rgba(15,23,42,0.58) 100%)";
    case "moonlitSilver":
      return "radial-gradient(circle, transparent 42%, rgba(30,41,59,0.54) 100%)";
    case "none":
    default:
      return null;
  }
}

export function resolveImpactWrapperClass(impact?: SlideImpact, compact?: boolean): string | undefined {
  if (compact || !impact || impact === "none") return undefined;
  if (impact === "shake") return "slide-impact-shake";
  if (impact === "heavyShake") return "slide-impact-heavy-shake";
  if (impact === "chromatic") return "slide-impact-chromatic";
  if (impact === "zoomPunch") return "slide-impact-zoom-punch";
  if (impact === "timeFreeze") return "slide-impact-time-freeze";
  return undefined;
}

// GPU-friendly color grade overlay for smooth 60fps panning on large battlemaps
export function TheaterColorGradeLayer({ filter }: { filter?: SlideFilter }) {
  if (!filter || filter === "none") return null;

  const vignette = resolveVignetteOverlay(filter);
  const washMap: Record<Exclude<SlideFilter, "none">, { bg: string; blend?: string }> = {
    golden: { bg: "rgba(245,158,11,0.15)", blend: "soft-light" },
    sepia: { bg: "rgba(120,72,24,0.34)", blend: "color" },
    emerald: { bg: "rgba(6,95,70,0.24)", blend: "multiply" },
    midnight: { bg: "rgba(15,23,66,0.38)", blend: "multiply" },
    crimson: { bg: "rgba(153,27,27,0.26)", blend: "multiply" },
    noir: { bg: "#000000", blend: "saturation" },
    arcaneViolet: { bg: "rgba(88,28,135,0.28)", blend: "multiply" },
    frostPale: { bg: "rgba(186,230,253,0.2)", blend: "soft-light" },
    sunset: { bg: "linear-gradient(to bottom, rgba(234,88,12,0.24), rgba(127,29,29,0.26))", blend: "multiply" },
    dreamy: { bg: "rgba(216,180,254,0.18)", blend: "screen" },
    toxic: { bg: "rgba(101,163,13,0.24)", blend: "multiply" },
    abyssal: { bg: "rgba(8,12,30,0.48)", blend: "multiply" },
    parchmentTone: { bg: "rgba(214,185,134,0.25)", blend: "multiply" },
    bleachBypass: { bg: "rgba(30,41,59,0.38)", blend: "saturation" },
    moonlitSilver: { bg: "rgba(148,163,184,0.22)", blend: "color" },
  };

  const wash = washMap[filter];

  return (
    <>
      {wash && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: wash.bg,
            mixBlendMode: (wash.blend as any) || "normal",
            pointerEvents: "none",
            zIndex: 6,
            transition: "opacity 0.35s ease",
          }}
        />
      )}
      {vignette && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: vignette,
            pointerEvents: "none",
            zIndex: 6,
          }}
        />
      )}
    </>
  );
}

export function TheaterMistLayer({
  kind,
  intensity = 0.7,
  compact,
}: {
  kind?: SlideMistLayer;
  intensity?: number;
  compact?: boolean;
}) {
  if (!kind || kind === "none") return null;
  return <CanvasAtmosphereLayer mistLayer={kind} mistIntensity={intensity} compact={compact} />;
}

export function TheaterParticleLayer({
  kind,
  density = 0.65,
  compact,
}: {
  kind?: SlideParticles;
  density?: number;
  compact?: boolean;
}) {
  if (!kind || kind === "none") return null;
  return <CanvasAtmosphereLayer particles={kind} particleDensity={density} compact={compact} />;
}

function isFadeFrame(kind?: SlideFrameOverlay): boolean {
  return Boolean(
    kind &&
      kind !== "none" &&
      kind !== "letterbox" &&
      kind !== "wideCinema" &&
      kind !== "curtainFrame"
  );
}

// 14 animated cinema frames with smooth enter and exit transitions
interface FrameSlot {
  id: number;
  kind: SlideFrameOverlay;
  visible: boolean;
}

function getFrameExitTransform(fk: SlideFrameOverlay): string {
  if (fk === "ornateGold" || fk === "tacticalHud") return "scale(1.06)";
  if (fk === "scryingOrb" || fk === "shadowTendrils" || fk === "vignette") return "scale(1.14)";
  return "scale(1.08)";
}

// 14 animated cinema frames with smooth crossfade transitions on switch and close
export function TheaterFrameOverlay({
  kind = "none",
  compact = false,
}: {
  kind?: SlideFrameOverlay;
  compact?: boolean;
}) {
  const [entered, setEntered] = useState<boolean>(compact);
  const [fadeSlots, setFadeSlots] = useState<FrameSlot[]>(() =>
    isFadeFrame(kind) ? [{ id: 1, kind, visible: compact }] : []
  );
  const slotSeqRef = useRef<number>(2);
  const lastBarHeightRef = useRef<string>("9.5%");

  if (kind === "wideCinema") lastBarHeightRef.current = "13.5%";
  else if (kind === "letterbox") lastBarHeightRef.current = "9.5%";

  useEffect(() => {
    if (compact) {
      setEntered(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, [compact]);

  useEffect(() => {
    if (compact) {
      setFadeSlots(isFadeFrame(kind) ? [{ id: slotSeqRef.current++, kind, visible: true }] : []);
      return;
    }

    const nextId = isFadeFrame(kind) ? slotSeqRef.current++ : null;
    setFadeSlots((prev) => {
      const exiting = prev.map((slot) => ({ ...slot, visible: false }));
      if (nextId !== null) {
        return [...exiting, { id: nextId, kind, visible: false }];
      }
      return exiting;
    });

    let raf1 = 0;
    let raf2 = 0;
    if (nextId !== null) {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setFadeSlots((prev) =>
            prev.map((slot) => (slot.id === nextId ? { ...slot, visible: true } : slot))
          );
        });
      });
    }

    const cleanupTimer = window.setTimeout(() => {
      setFadeSlots((prev) => prev.filter((slot) => slot.visible));
    }, 580);

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(cleanupTimer);
    };
  }, [kind, compact]);

  const barActive = entered && (kind === "letterbox" || kind === "wideCinema");
  const curtainActive = entered && kind === "curtainFrame";

  const renderFadeContent = (fk: SlideFrameOverlay) => {
    if (fk === "filmgrain") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.06) 0, rgba(0,0,0,0.06) 2px, transparent 4px)",
            boxShadow: "inset 0 0 84px rgba(0,0,0,0.68)",
          }}
        />
      );
    }
    if (fk === "vignette") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: "radial-gradient(circle, transparent 44%, rgba(4,6,14,0.84) 100%)",
          }}
        />
      );
    }
    if (fk === "ornateGold") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: compact ? 6 : 16,
            border: "1.5px solid rgba(212,175,55,0.62)",
            outline: compact ? "none" : "1px solid rgba(212,175,55,0.26)",
            outlineOffset: "-6px",
            borderRadius: 1,
            boxShadow: "inset 0 0 28px rgba(212,175,55,0.14)",
          }}
        />
      );
    }
    if (fk === "crackedRed") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle, transparent 50%, rgba(153,27,27,0.44) 84%, rgba(69,10,10,0.86) 100%)",
            boxShadow: "inset 0 0 44px rgba(220,38,38,0.48)",
          }}
        />
      );
    }
    if (fk === "frostEdge") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle, transparent 54%, rgba(186,230,253,0.34) 86%, rgba(224,242,254,0.64) 100%)",
            boxShadow: "inset 0 0 40px rgba(186,230,253,0.42)",
          }}
        />
      );
    }
    if (fk === "scryingOrb") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 50% 48%, transparent 38%, rgba(49,46,129,0.52) 56%, rgba(7,9,18,0.96) 72%)",
          }}
        />
      );
    }
    if (fk === "shadowTendrils") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse at 0% 0%, rgba(15,8,28,0.88) 0%, transparent 44%), radial-gradient(ellipse at 100% 0%, rgba(15,8,28,0.88) 0%, transparent 44%), radial-gradient(ellipse at 0% 100%, rgba(15,8,28,0.92) 0%, transparent 48%), radial-gradient(ellipse at 100% 100%, rgba(15,8,28,0.92) 0%, transparent 48%)",
            boxShadow: "inset 0 0 68px rgba(10,6,20,0.82)",
          }}
        />
      );
    }
    if (fk === "divineHalo") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 50% 45%, transparent 50%, rgba(253,224,71,0.22) 86%, rgba(254,249,195,0.42) 100%)",
            boxShadow: "inset 0 0 42px rgba(253,224,71,0.32)",
          }}
        />
      );
    }
    if (fk === "bloodMoon") {
      return (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 82% 18%, rgba(220,38,38,0.38) 0%, rgba(153,27,27,0.16) 24%, transparent 52%), radial-gradient(circle, transparent 46%, rgba(69,10,10,0.78) 100%)",
          }}
        />
      );
    }
    if (fk === "tacticalHud") {
      return (
        <Box sx={{ position: "absolute", inset: compact ? 8 : 18 }}>
          <Box sx={{ position: "absolute", top: 0, left: 0, width: 28, height: 28, borderTop: "2px solid rgba(56,189,248,0.75)", borderLeft: "2px solid rgba(56,189,248,0.75)" }} />
          <Box sx={{ position: "absolute", top: 0, right: 0, width: 28, height: 28, borderTop: "2px solid rgba(56,189,248,0.75)", borderRight: "2px solid rgba(56,189,248,0.75)" }} />
          <Box sx={{ position: "absolute", bottom: 0, left: 0, width: 28, height: 28, borderBottom: "2px solid rgba(56,189,248,0.75)", borderLeft: "2px solid rgba(56,189,248,0.75)" }} />
          <Box sx={{ position: "absolute", bottom: 0, right: 0, width: 28, height: 28, borderBottom: "2px solid rgba(56,189,248,0.75)", borderRight: "2px solid rgba(56,189,248,0.75)" }} />
          <Box
            className="hud-spin-slow"
            sx={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: compact ? 50 : 120,
              height: compact ? 50 : 120,
              ml: compact ? "-25px" : "-60px",
              mt: compact ? "-25px" : "-60px",
              borderRadius: "50%",
              border: "1px dashed rgba(56,189,248,0.28)",
            }}
          />
        </Box>
      );
    }
    return null;
  };

  return (
    <>
      <Box
        className="frame-anim-bar-top"
        sx={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: lastBarHeightRef.current,
          bgcolor: "#04050a",
          zIndex: 13,
          pointerEvents: "none",
          opacity: barActive ? 1 : 0,
          transform: barActive ? "translate3d(0, 0, 0)" : "translate3d(0, -100%, 0)",
          transition:
            "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), height 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.4s ease",
        }}
      />
      <Box
        className="frame-anim-bar-bottom"
        sx={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: lastBarHeightRef.current,
          bgcolor: "#04050a",
          zIndex: 13,
          pointerEvents: "none",
          opacity: barActive ? 1 : 0,
          transform: barActive ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
          transition:
            "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), height 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.4s ease",
        }}
      />

      <Box
        className="frame-anim-curtain-left"
        sx={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: "11%",
          zIndex: 13,
          pointerEvents: "none",
          background: "linear-gradient(to right, #2a0710 0%, #4c0d1b 75%, #2b0710 100%)",
          borderRight: "2px solid rgba(212,175,55,0.68)",
          boxShadow: "12px 0 36px rgba(0,0,0,0.75)",
          opacity: curtainActive ? 1 : 0,
          transform: curtainActive ? "translate3d(0, 0, 0)" : "translate3d(-100%, 0, 0)",
        }}
      />
      <Box
        className="frame-anim-curtain-right"
        sx={{
          position: "absolute",
          top: 0,
          bottom: 0,
          right: 0,
          width: "11%",
          zIndex: 13,
          pointerEvents: "none",
          background: "linear-gradient(to left, #2a0710 0%, #4c0d1b 75%, #2b0710 100%)",
          borderLeft: "2px solid rgba(212,175,55,0.68)",
          boxShadow: "-12px 0 36px rgba(0,0,0,0.75)",
          opacity: curtainActive ? 1 : 0,
          transform: curtainActive ? "translate3d(0, 0, 0)" : "translate3d(100%, 0, 0)",
        }}
      />

      {fadeSlots.map((slot) => (
        <Box
          key={slot.id}
          className="frame-anim-fade"
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: 13,
            pointerEvents: "none",
            opacity: slot.visible ? 1 : 0,
            transform: slot.visible ? "scale(1)" : getFrameExitTransform(slot.kind),
          }}
        >
          {renderFadeContent(slot.kind)}
        </Box>
      ))}
    </>
  );
}

// 12 overlay-based one-shot instant impacts
export function TheaterImpactOverlay({
  kind,
  impactKey,
  compact,
}: {
  kind?: SlideImpact;
  impactKey?: string | number;
  compact?: boolean;
}) {
  if (compact || !kind || kind === "none") return null;

  if (kind === "flash") {
    return (
      <Box
        key={impactKey}
        className="slide-impact-flash"
        sx={{ position: "absolute", inset: 0, bgcolor: "white", pointerEvents: "none", zIndex: 40 }}
      />
    );
  }
  if (kind === "lightning") {
    return (
      <Box
        key={impactKey}
        className="slide-impact-lightning"
        sx={{ position: "absolute", inset: 0, bgcolor: "#e0f2fe", pointerEvents: "none", zIndex: 40 }}
      />
    );
  }
  if (kind === "goldflash") {
    return (
      <Box
        key={impactKey}
        className="slide-impact-flash"
        sx={{ position: "absolute", inset: 0, bgcolor: "#fef08a", pointerEvents: "none", zIndex: 40 }}
      />
    );
  }
  if (kind === "holyPillar") {
    return (
      <Box key={impactKey} sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 40 }}>
        <Box
          className="impact-holy-pillar"
          sx={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: "50%",
            width: "34%",
            background:
              "linear-gradient(to right, transparent 0%, rgba(254,240,138,0.65) 28%, rgba(255,255,255,0.94) 50%, rgba(254,240,138,0.65) 72%, transparent 100%)",
          }}
        />
      </Box>
    );
  }
  if (kind === "bloodpulse") {
    return (
      <Box
        key={impactKey}
        className="slide-pulse-edge"
        sx={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle, transparent 42%, rgba(220,38,38,0.78) 100%)",
          pointerEvents: "none",
          zIndex: 22,
        }}
      />
    );
  }
  if (kind === "voidpulse") {
    return (
      <Box
        key={impactKey}
        className="slide-pulse-edge"
        sx={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle, transparent 28%, rgba(15,10,30,0.92) 100%)",
          pointerEvents: "none",
          zIndex: 22,
        }}
      />
    );
  }
  if (kind === "slashFlash") {
    return (
      <Box key={impactKey} sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 40 }}>
        <Box
          className="slide-slash-line"
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "120%",
            height: 6,
            bgcolor: "#ffffff",
            boxShadow: "0 0 24px 8px rgba(244,63,94,0.85)",
          }}
        />
      </Box>
    );
  }
  if (kind === "crossSlash") {
    return (
      <Box key={impactKey} sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 40 }}>
        <Box
          className="slide-slash-line"
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "120%",
            height: 6,
            bgcolor: "#ffffff",
            boxShadow: "0 0 24px 8px rgba(244,63,94,0.88)",
          }}
        />
        <Box
          className="impact-cross-slash-b"
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "120%",
            height: 6,
            bgcolor: "#ffffff",
            boxShadow: "0 0 24px 8px rgba(251,146,60,0.88)",
            opacity: 0,
          }}
        />
      </Box>
    );
  }
  if (kind === "shockwave") {
    return (
      <Box key={impactKey} sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 40 }}>
        <Box
          className="impact-shockwave-ring"
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "48%",
            aspectRatio: "1 / 1",
            borderRadius: "50%",
            borderStyle: "solid",
            borderColor: "rgba(224,242,254,0.92)",
            boxShadow: "0 0 32px rgba(56,189,248,0.85), inset 0 0 24px rgba(56,189,248,0.65)",
          }}
        />
      </Box>
    );
  }
  if (kind === "fireWave") {
    return (
      <Box key={impactKey} sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 40 }}>
        <Box
          className="impact-fire-bloom"
          sx={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse at 50% 95%, rgba(254,240,138,0.52) 0%, rgba(249,115,22,0.46) 36%, rgba(185,28,28,0.28) 68%, transparent 100%)",
            mixBlendMode: "screen",
          }}
        />
        <Box
          className="impact-fire-wave"
          sx={{
            position: "absolute",
            left: "-10%",
            right: "-10%",
            top: "-25%",
            height: "150%",
            background:
              "linear-gradient(to top, transparent 0%, rgba(185,28,28,0.34) 24%, rgba(249,115,22,0.52) 48%, rgba(254,240,138,0.42) 64%, transparent 100%)",
            mixBlendMode: "screen",
            filter: "blur(18px)",
          }}
        />
      </Box>
    );
  }
  if (kind === "frostSnap") {
    return (
      <Box
        key={impactKey}
        className="impact-frost-snap"
        sx={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle, transparent 36%, rgba(125,211,252,0.48) 76%, rgba(224,242,254,0.88) 100%)",
          boxShadow: "inset 0 0 65px rgba(186,230,253,0.75)",
          pointerEvents: "none",
          zIndex: 40,
        }}
      />
    );
  }
  if (kind === "arcanePulse") {
    return (
      <Box key={impactKey} sx={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 40 }}>
        <Box
          className="impact-shockwave-ring"
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "52%",
            aspectRatio: "1 / 1",
            borderRadius: "50%",
            borderStyle: "dashed",
            borderColor: "rgba(192,132,252,0.95)",
            boxShadow: "0 0 38px rgba(168,85,247,0.9), inset 0 0 32px rgba(56,189,248,0.7)",
          }}
        />
      </Box>
    );
  }

  return null;
}