import { useEffect, useState, useMemo } from "react";
import { Box, Stack, Typography } from "@mui/material";
import {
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
  
} from "../helpers/slideshowStore";
import {
  resolveFontFamily,
  resolveFilterCss,
  resolveVignetteOverlay,
  resolveImpactWrapperClass,
  TheaterMistLayer,
  TheaterParticleLayer,
  TheaterFrameOverlay,
  TheaterImpactOverlay,
} from "./TheaterEffectsLayer";

interface RichSegment {
  text: string;
  highlight: boolean;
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

function resolveTransitionClass(transition: SlideTransition, compact?: boolean): string | undefined {
  if (compact || transition === "none") return undefined;
  switch (transition) {
    case "blackout": return "slide-blackout-in";
    case "whiteout": return "slide-whiteout-in";
    case "iris": return "slide-iris-in";
    case "slideLeft": return "slide-push-left";
    case "slideRight": return "slide-push-right";
    case "curtain": return "slide-curtain-in";
    case "blurIn": return "slide-blur-in";
    case "glitch": return "slide-glitch-in";
    case "slashCut": return "slide-slash-in";
    case "burnIn": return "slide-burn-in";
    case "fade":
    case "kenburns":
    default:
      return "slide-fade-in";
  }
}

function resolveCameraClass(motion: SlideCameraMotion, transition: SlideTransition): string | undefined {
  if (motion === "zoomIn" || (motion === "none" && transition === "kenburns")) return "cam-zoom-in";
  if (motion === "zoomOut") return "cam-zoom-out";
  if (motion === "panLeft") return "cam-pan-left";
  if (motion === "panRight") return "cam-pan-right";
  if (motion === "panUp") return "cam-pan-up";
  if (motion === "panDown") return "cam-pan-down";
  if (motion === "breathe") return "cam-breathe";
  if (motion === "dramaticPush") return "cam-dramatic-push";
  if (motion === "diagonalPush") return "cam-diagonal-push";
  if (motion === "handheld") return "cam-handheld";
  if (motion === "sway") return "cam-sway";
  if (motion === "vertigo") return "cam-vertigo";
  if (motion === "heartbeat") return "cam-heartbeat";
  return undefined;
}

export function SlideStageCanvas({
  slide,
  compact = false,
}: {
  slide: SlideEntry;
  compact?: boolean;
}) {
  const layout: SlideLayout = slide.layout || "vn";
  const transition: SlideTransition = slide.transition || "fade";
  const cameraMotion: SlideCameraMotion = slide.cameraMotion || "none";
  const filter: SlideFilter = slide.filter || "none";
  const mistLayer: SlideMistLayer = slide.mistLayer || "none";
  const particles: SlideParticles = slide.particles || "none";
  const frameOverlay: SlideFrameOverlay = slide.frameOverlay || "none";
  const impact: SlideImpact = slide.impact || "none";
  const boxStyle: SlideBoxStyle = slide.boxStyle || "gradient";
  const nameplateStyle: SlideNameplateStyle = slide.nameplateStyle || "pill";
  const fontStyle: SlideFontStyle = slide.fontStyle || "sans";
  const textSize: SlideTextSize = slide.textSize || "md";
  const textAlign: SlideTextAlign = slide.textAlign || (boxStyle === "subtitle" ? "center" : "left");
  const paperTheme: SlidePaperTheme = slide.paperTheme || "parchment";
  const emotion: SlidePortraitEmotion = slide.portraitEmotion || "rise";
  const portraitSize: SlidePortraitSize = slide.portraitSize || "sm";
  const basePortraitHeightPct =
    portraitSize === "xs" ? 26 : portraitSize === "md" ? 50 : portraitSize === "lg" ? 62 : 38;
  const accentColor = slide.speakerColor || "#bb99ff";

  const typewriterSpeed: SlideTypewriterSpeed =
    slide.typewriterSpeed || (slide.typewriter ? "normal" : "instant");

  const textAnimation: SlideTextAnimation =
    slide.textAnimation || (typewriterSpeed !== "instant" ? "typewriter" : "none");

  const richSegments = useMemo(() => parseRichSegments(slide.caption || ""), [slide.caption]);
  const plainLength = useMemo(
    () => richSegments.reduce((sum, s) => sum + s.text.length, 0),
    [richSegments]
  );

  const [revealedCount, setRevealedCount] = useState<number>(plainLength);

  useEffect(() => {
    const useTypewriter =
      !compact &&
      plainLength > 0 &&
      (textAnimation === "typewriter" || (textAnimation === "none" && typewriterSpeed !== "instant"));

    if (!useTypewriter) {
      setRevealedCount(plainLength);
      return;
    }

    setRevealedCount(0);
    const intervalMs =
      typewriterSpeed === "crawl"
        ? 300
        : typewriterSpeed === "slow"
        ? 185
        : typewriterSpeed === "leisurely"
        ? 115
        : typewriterSpeed === "fast"
        ? 30
        : 65;
    const timer = window.setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= plainLength) {
          window.clearInterval(timer);
          return plainLength;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [slide.id, plainLength, textAnimation, typewriterSpeed, compact]);

  const textAnimClass =
    compact
      ? undefined
      : textAnimation === "blurReveal"
      ? "text-blur-reveal"
      : textAnimation === "floatUp"
      ? "text-float-up"
      : textAnimation === "wipeLeft"
      ? "text-wipe-left"
      : textAnimation === "tremble"
      ? "text-tremble"
      : textAnimation === "goldGlow"
      ? "text-gold-glow"
      : textAnimation === "slamIn"
      ? "text-slam-in"
      : textAnimation === "glitchText"
      ? "text-glitch-shift"
      : textAnimation === "waveFloat"
      ? "text-wave-pulse"
      : undefined;

  const captionFontSize = compact
    ? textSize === "lg"
      ? 11.5
      : textSize === "sm"
      ? 9
      : 10
    : textSize === "lg"
    ? 20
    : textSize === "sm"
    ? 14
    : 16.5;

  // Backward compatibility with legacy single speakerImageUrl
  const leftUrl =
    slide.leftPortraitUrl ||
    (slide.speakerImageUrl && (slide.speakerPosition || "left") === "left"
      ? slide.speakerImageUrl
      : "");
  const centerUrl =
    slide.centerPortraitUrl ||
    (!slide.leftPortraitUrl &&
    !slide.rightPortraitUrl &&
    slide.speakerImageUrl &&
    slide.speakerPosition === "center"
      ? slide.speakerImageUrl
      : "");
  const rightUrl =
    slide.rightPortraitUrl ||
    (slide.speakerImageUrl && slide.speakerPosition === "right" ? slide.speakerImageUrl : "");

  const activeSide = slide.activeSpeakerSide || (centerUrl && !leftUrl && !rightUrl ? "center" : "left");
  const hasTitle = Boolean(slide.title && slide.title.trim());
  const hasSubtitle = Boolean(slide.subtitle && slide.subtitle.trim());
  const hasCaption = Boolean(slide.caption && slide.caption.trim());

  const transitionClass = resolveTransitionClass(transition, compact);
  const impactWrapperClass = resolveImpactWrapperClass(impact, compact);
  const cameraClass = compact ? undefined : resolveCameraClass(cameraMotion, transition);
  const filterCss = resolveFilterCss(filter);
  const vignette = resolveVignetteOverlay(filter);
  const fontFamily = resolveFontFamily(fontStyle);

  const isScrollBox = boxStyle === "scroll";
  const dialogueTextColor = isScrollBox ? "#2b1d12" : "#f8fafc";
  const dialogueHighlightColor = isScrollBox ? "#991b1b" : accentColor;

  const renderNameplate = () => {
    if (!hasTitle) return null;
    const sizePx = compact ? 9.5 : 13.5;

    if (nameplateStyle === "plain") {
      return (
        <Typography
          sx={{
            fontSize: compact ? 10 : 15,
            fontWeight: 900,
            fontFamily,
            color: isScrollBox ? "#5c2d16" : accentColor,
            letterSpacing: 0.8,
            mb: compact ? 0.35 : 0.7,
            textShadow: isScrollBox ? "none" : "0 2px 10px rgba(0,0,0,0.95)",
          }}
        >
          {slide.title}
        </Typography>
      );
    }

    if (nameplateStyle === "underline") {
      return (
        <Box
          sx={{
            display: "inline-block",
            pb: compact ? 0.2 : 0.45,
            mb: compact ? 0.4 : 0.85,
            borderBottom: `2px solid ${isScrollBox ? "#8c5326" : accentColor}`,
          }}
        >
          <Typography
            sx={{
              fontSize: sizePx,
              fontWeight: 900,
              fontFamily,
              color: isScrollBox ? "#4a2511" : "#ffffff",
              letterSpacing: 1,
              textShadow: isScrollBox ? "none" : `0 0 12px ${accentColor}88`,
            }}
          >
            {slide.title}
          </Typography>
        </Box>
      );
    }

    if (nameplateStyle === "bar") {
      return (
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            pl: compact ? 0.85 : 1.5,
            pr: compact ? 1 : 2,
            py: compact ? 0.1 : 0.3,
            mb: compact ? 0.4 : 0.85,
            borderLeft: `3.5px solid ${accentColor}`,
            background: `linear-gradient(to right, ${accentColor}33 0%, transparent 100%)`,
          }}
        >
          <Typography
            sx={{
              fontSize: sizePx,
              fontWeight: 900,
              fontFamily,
              color: isScrollBox ? "#3b1f0e" : "#ffffff",
              letterSpacing: 0.6,
            }}
          >
            {slide.title}
          </Typography>
        </Box>
      );
    }

    if (nameplateStyle === "ribbon") {
      return (
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            px: compact ? 1.1 : 2.1,
            py: compact ? 0.15 : 0.35,
            mb: compact ? 0.45 : 0.9,
            bgcolor: accentColor,
            transform: "skewX(-12deg)",
            boxShadow: `0 4px 16px ${accentColor}55`,
          }}
        >
          <Typography
            sx={{
              fontSize: sizePx,
              fontWeight: 900,
              fontFamily,
              color: "#0f172a",
              transform: "skewX(12deg)",
              letterSpacing: 0.6,
            }}
          >
            {slide.title}
          </Typography>
        </Box>
      );
    }

    if (nameplateStyle === "stamp") {
      return (
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            px: compact ? 0.9 : 1.7,
            py: compact ? 0.12 : 0.3,
            mb: compact ? 0.4 : 0.85,
            borderRadius: 1,
            bgcolor: accentColor,
            border: "1.5px solid rgba(255,255,255,0.45)",
          }}
        >
          <Typography sx={{ fontSize: sizePx, fontWeight: 900, fontFamily, color: "#0f172a", letterSpacing: 0.6 }}>
            {slide.title}
          </Typography>
        </Box>
      );
    }

    if (nameplateStyle === "gilded") {
      return (
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            px: compact ? 1 : 2,
            py: compact ? 0.15 : 0.35,
            mb: compact ? 0.45 : 0.9,
            borderRadius: 1,
            bgcolor: "rgba(22,19,28,0.92)",
            border: "1px solid rgba(212,175,55,0.82)",
            boxShadow: "0 4px 14px rgba(0,0,0,0.65)",
          }}
        >
          <Typography sx={{ fontSize: sizePx, fontWeight: 900, fontFamily, color: "#f3d27a", letterSpacing: 1 }}>
            {slide.title}
          </Typography>
        </Box>
      );
    }

    return (
      <Box
        sx={{
          display: "inline-flex",
          alignItems: "center",
          px: compact ? 1 : 1.85,
          py: compact ? 0.15 : 0.35,
          mb: compact ? 0.45 : 0.85,
          borderRadius: 99,
          bgcolor: `${accentColor}30`,
          border: `1px solid ${accentColor}99`,
          backdropFilter: "blur(6px)",
        }}
      >
        <Typography sx={{ fontSize: sizePx, fontWeight: 900, fontFamily, color: isScrollBox ? "#4a2511" : accentColor, letterSpacing: 0.4 }}>
          {slide.title}
        </Typography>
      </Box>
    );
  };

  const renderPortraitSlot = (
    url: string,
    side: "left" | "center" | "right",
    effect: SlidePortraitEffect = "normal",
    flipped = false,
    slotScale: SlidePortraitScale = "md"
  ) => {
    if (!url) return null;
    const isFocused = activeSide === "none" || activeSide === side;
    const focusFactor = isFocused ? 1.02 : 0.92;
    const flipX = flipped ? -1 : 1;

    const scaleMult =
      slotScale === "sm" ? 0.76 : slotScale === "lg" ? 1.26 : slotScale === "xl" ? 1.54 : 1;
    const computedHeightPct = Math.min(82, Math.max(18, Math.round(basePortraitHeightPct * scaleMult)));
    const computedMaxWidthPct = Math.min(48, Math.max(20, Math.round(computedHeightPct * 0.74)));

    let filterRule = isFocused
      ? "drop-shadow(0 12px 24px rgba(0,0,0,0.82))"
      : "brightness(0.42) saturate(0.6) drop-shadow(0 8px 16px rgba(0,0,0,0.6))";

    if (effect === "silhouette") {
      filterRule = isFocused
        ? "brightness(0) drop-shadow(0 0 18px rgba(187,153,255,0.48))"
        : "brightness(0) opacity(0.55)";
    } else if (effect === "ghost") {
      filterRule = isFocused
        ? "sepia(0.35) hue-rotate(155deg) saturate(1.7) brightness(1.15) drop-shadow(0 0 22px rgba(56,189,248,0.8))"
        : "sepia(0.35) hue-rotate(155deg) saturate(1.2) brightness(0.65) opacity(0.55)";
    } else if (effect === "stone") {
      filterRule = isFocused
        ? "grayscale(1) contrast(1.28) brightness(0.88) drop-shadow(0 10px 20px rgba(0,0,0,0.8))"
        : "grayscale(1) brightness(0.45)";
    } else if (effect === "holy") {
      filterRule = isFocused
        ? "brightness(1.1) saturate(1.15) drop-shadow(0 0 24px rgba(253,224,71,0.88))"
        : "brightness(0.6) drop-shadow(0 0 10px rgba(253,224,71,0.4))";
    } else if (effect === "crimsonAura") {
      filterRule = isFocused
        ? "contrast(1.12) saturate(1.18) drop-shadow(0 0 24px rgba(220,38,38,0.92))"
        : "brightness(0.5) drop-shadow(0 0 12px rgba(220,38,38,0.45))";
    }

    const emotionClass =
      compact || !isFocused
        ? undefined
        : effect === "ghost"
        ? "portrait-ghost-float"
        : emotion === "bounce"
        ? "portrait-bounce"
        : emotion === "tremble"
        ? "portrait-tremble"
        : emotion === "leanIn"
        ? "portrait-lean-in"
        : emotion === "slump"
        ? "portrait-slump"
        : emotion === "breathe"
        ? "portrait-breathe"
        : emotion === "rise"
        ? "portrait-rise-in"
        : undefined;

    const posStyles =
      side === "center"
        ? { left: "50%", transform: "translateX(-50%)", zIndex: isFocused ? 12 : 9 }
        : side === "right"
        ? { right: "4%", zIndex: isFocused ? 11 : 10 }
        : { left: "4%", zIndex: isFocused ? 11 : 10 };

    return (
      <Box
        key={`p-${side}-${slide.id}-${emotion}-${effect}`}
        sx={{
          position: "absolute",
          bottom: hasCaption || hasTitle ? (compact ? 42 : 122) : compact ? 10 : 24,
          maxWidth: `${computedMaxWidthPct}%`,
          height: `${computedHeightPct}%`,
          display: "flex",
          alignItems: "flex-end",
          pointerEvents: "none",
          ...posStyles,
        }}
      >
        <Box className={emotionClass} sx={{ height: "100%", display: "flex", alignItems: "flex-end" }}>
          <img
            src={url}
            alt=""
            style={{
              maxHeight: "100%",
              maxWidth: "100%",
              objectFit: "contain",
              borderRadius: compact ? 8 : 16,
              opacity: effect === "ghost" ? 0.78 : 1,
              filter: filterRule,
              transform: `scaleX(${flipX}) scale(${focusFactor})`,
              transition: "transform 0.35s ease, filter 0.35s ease",
            }}
          />
        </Box>
      </Box>
    );
  };

  // Five distinct vertical paper document themes
  const paperPalette =
    paperTheme === "arcane"
      ? {
          bg: "linear-gradient(160deg, #1b1729 0%, #100e1b 100%)",
          outerBorder: "rgba(212,175,55,0.62)",
          innerBorder: "rgba(187,153,255,0.34)",
          titleColor: "#f3d27a",
          bodyColor: "#e9e2f5",
          subColor: "rgba(226,213,245,0.75)",
          sealBg: "radial-gradient(circle at 35% 35%, #a855f7, #581c87)",
          sealText: "秘",
          sealBorder: "#f3d27a",
          centerTitle: false,
        }
      : paperTheme === "bounty"
      ? {
          bg: "linear-gradient(160deg, #dec397 0%, #c6a471 100%)",
          outerBorder: "#5c3d22",
          innerBorder: "rgba(92,61,34,0.45)",
          titleColor: "#7f1d1d",
          bodyColor: "#23180f",
          subColor: "#4a321e",
          sealBg: "radial-gradient(circle at 35% 35%, #dc2626, #7f1d1d)",
          sealText: "懸",
          sealBorder: "#fef2f2",
          centerTitle: true,
        }
      : paperTheme === "stone"
      ? {
          bg: "linear-gradient(160deg, #333942 0%, #1e2228 100%)",
          outerBorder: "#64748b",
          innerBorder: "rgba(148,163,184,0.38)",
          titleColor: "#e2e8f0",
          bodyColor: "#cbd5e1",
          subColor: "#94a3b8",
          sealBg: "radial-gradient(circle at 35% 35%, #475569, #1e293b)",
          sealText: "銘",
          sealBorder: "#cbd5e1",
          centerTitle: true,
        }
      : paperTheme === "diary"
      ? {
          bg: "linear-gradient(160deg, #efe7d6 0%, #dfd1b6 100%)",
          outerBorder: "#78716c",
          innerBorder: "rgba(120,113,108,0.32)",
          titleColor: "#44403c",
          bodyColor: "#292524",
          subColor: "#57534e",
          sealBg: "radial-gradient(circle at 35% 35%, #78716c, #44403c)",
          sealText: "記",
          sealBorder: "#e7e5e4",
          centerTitle: false,
        }
      : {
          bg: "linear-gradient(160deg, #f4e8d1 0%, #e4cfa9 100%)",
          outerBorder: "#8c6b43",
          innerBorder: "rgba(120,86,46,0.38)",
          titleColor: "#4a2c16",
          bodyColor: "#2c1e14",
          subColor: "#63452c",
          sealBg: "radial-gradient(circle at 35% 35%, #b91c1c, #6b0f1a)",
          sealText: "封",
          sealBorder: "#f59e0b",
          centerTitle: false,
        };

  return (
    <Box
      key={`stage-${slide.id}-${layout}-${transition}-${impact}`}
      className={[transitionClass, impactWrapperClass].filter(Boolean).join(" ")}
      sx={{
        position: "relative",
        width: "100%",
        height: "100%",
        bgcolor: "#0b0d17",
        overflow: "hidden",
        userSelect: "none",
      }}
    >
      {/* Background artwork with 14 camera motions and 11 filters */}
      {slide.imageUrl ? (
        <Box sx={{ position: "absolute", inset: 0, filter: filterCss, overflow: "hidden" }}>
          <img
            src={slide.imageUrl}
            alt=""
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "blur(24px) brightness(0.38)",
              transform: "scale(1.12)",
              pointerEvents: "none",
            }}
          />
          <img
            src={slide.imageUrl}
            alt={slide.title || "劇情畫面"}
            className={cameraClass}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: layout === "cinematic" || layout === "cg" || cameraMotion !== "none" ? "cover" : "contain",
              opacity: layout === "letter" ? 0.34 : 1,
              pointerEvents: "none",
            }}
          />
        </Box>
      ) : (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: "radial-gradient(circle at center, #252942 0%, #0e101c 100%)",
          }}
        />
      )}

      {/* Vignette, independent mist/light, stackable particles, decorative frames, and impacts */}
      {vignette && (
        <Box sx={{ position: "absolute", inset: 0, background: vignette, pointerEvents: "none", zIndex: 4 }} />
      )}
      <TheaterMistLayer kind={mistLayer} compact={compact} />
      <TheaterParticleLayer kind={particles} compact={compact} />
      <TheaterFrameOverlay kind={frameOverlay} compact={compact} />
      <TheaterImpactOverlay kind={impact} impactKey={`${slide.id}-${impact}`} compact={compact} />

      {/* LAYOUT 1: VISUAL NOVEL DIALOGUE */}
      {layout === "vn" && (
        <>
          {renderPortraitSlot(leftUrl, "left", slide.leftPortraitEffect, slide.leftPortraitFlip, slide.leftPortraitScale)}
          {renderPortraitSlot(centerUrl, "center", slide.centerPortraitEffect, slide.centerPortraitFlip, slide.centerPortraitScale)}
          {renderPortraitSlot(rightUrl, "right", slide.rightPortraitEffect, slide.rightPortraitFlip, slide.rightPortraitScale)}

          {(hasTitle || hasCaption) && (
            <Box
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 15,
                pt: boxStyle === "gradient" ? (compact ? 3 : 8.5) : compact ? 0.5 : 1.5,
                pb: compact ? 1.1 : 2.5,
                px: compact ? 1.5 : 4,
                background:
                  boxStyle === "gradient"
                    ? "linear-gradient(to top, rgba(7,9,16,0.97) 0%, rgba(7,9,16,0.86) 56%, rgba(7,9,16,0) 100%)"
                    : "none",
              }}
            >
              <Box
                sx={{
                  maxWidth: 820,
                  mx: "auto",
                  textAlign,
                  ...(boxStyle === "glass"
                    ? {
                        p: compact ? 1 : 2.25,
                        borderRadius: compact ? 2 : 3,
                        bgcolor: "rgba(13,16,28,0.78)",
                        backdropFilter: "blur(14px)",
                        border: `1px solid ${accentColor}55`,
                        boxShadow: "0 14px 40px rgba(0,0,0,0.65)",
                      }
                    : boxStyle === "gilded"
                    ? {
                        p: compact ? 1 : 2.25,
                        borderRadius: compact ? 1 : 1.5,
                        background: "linear-gradient(180deg, rgba(22,20,30,0.94) 0%, rgba(12,11,18,0.97) 100%)",
                        border: "1.5px solid rgba(212,175,55,0.68)",
                        outline: compact ? "none" : "1px solid rgba(212,175,55,0.25)",
                        outlineOffset: "-5px",
                        boxShadow: "0 18px 46px rgba(0,0,0,0.82)",
                      }
                    : boxStyle === "scroll"
                    ? {
                        p: compact ? 1 : 2.25,
                        borderRadius: compact ? 1 : 1.5,
                        background: "linear-gradient(165deg, #f3e6ce 0%, #e1ca9f 100%)",
                        border: "2px solid #8c6b43",
                        boxShadow: "0 16px 40px rgba(0,0,0,0.75)",
                      }
                    : boxStyle === "gothic"
                    ? {
                        p: compact ? 1 : 2.25,
                        borderRadius: 0.75,
                        background: "linear-gradient(180deg, rgba(16,8,14,0.95) 0%, rgba(8,5,10,0.98) 100%)",
                        border: "1.5px solid rgba(185,28,28,0.72)",
                        outline: compact ? "none" : "1px solid rgba(220,38,38,0.28)",
                        outlineOffset: "-5px",
                        boxShadow: "0 18px 50px rgba(0,0,0,0.9)",
                      }
                    : boxStyle === "subtitle"
                    ? {
                        px: compact ? 1 : 2.25,
                        py: compact ? 0.5 : 1.2,
                        borderRadius: 2,
                        bgcolor: "rgba(0,0,0,0.56)",
                        backdropFilter: "blur(4px)",
                      }
                    : {}),
                }}
              >
                {renderNameplate()}

                {hasCaption && (
                  <Typography
                    key={`txt-${slide.id}-${textAnimation}`}
                    className={textAnimClass}
                    sx={{
                      fontSize: captionFontSize,
                      lineHeight: compact ? 1.45 : 1.8,
                      fontFamily,
                      color: dialogueTextColor,
                      fontWeight: 500,
                      whiteSpace: "pre-wrap",
                      textShadow: isScrollBox
                        ? "none"
                        : boxStyle === "none"
                        ? "0 2px 14px rgba(0,0,0,1), 0 0 6px rgba(0,0,0,0.95)"
                        : "0 2px 10px rgba(0,0,0,0.95)",
                      maxHeight: compact ? 42 : 165,
                      overflowY: "auto",
                    }}
                  >
                    {renderSlicedRichText(richSegments, revealedCount, dialogueHighlightColor)}
                  </Typography>
                )}
              </Box>
            </Box>
          )}
        </>
      )}

      {/* LAYOUT 2: CINEMATIC WIDESCREEN TITLE CARD */}
      {layout === "cinematic" && (
        <>
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 6,
              background:
                "linear-gradient(to bottom, rgba(4,5,10,0.95) 0%, rgba(4,5,10,0.4) 18%, rgba(4,5,10,0.5) 82%, rgba(4,5,10,0.98) 100%)",
              pointerEvents: "none",
            }}
          />
          <Box sx={{ position: "absolute", top: 0, left: 0, right: 0, height: "11%", bgcolor: "#04050a", zIndex: 12, pointerEvents: "none" }} />
          <Box sx={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "11%", bgcolor: "#04050a", zIndex: 12, pointerEvents: "none" }} />

          <Stack
            alignItems="center"
            justifyContent="center"
            spacing={compact ? 0.6 : 1.5}
            sx={{ position: "absolute", inset: 0, zIndex: 15, px: compact ? 2.5 : 8, textAlign: "center" }}
          >
            {hasSubtitle && (
              <Typography sx={{ fontSize: compact ? 9 : 13, fontWeight: 800, fontFamily, letterSpacing: compact ? 2 : 5, color: accentColor, textShadow: "0 2px 12px rgba(0,0,0,0.9)" }}>
                {slide.subtitle}
              </Typography>
            )}
            {hasTitle && (
              <Typography sx={{ fontSize: compact ? 16 : 36, fontWeight: 900, fontFamily, letterSpacing: compact ? 1.5 : 4, color: "#ffffff", textShadow: "0 4px 24px rgba(0,0,0,0.95)" }}>
                {slide.title}
              </Typography>
            )}
            {hasTitle && hasCaption && (
              <Box sx={{ width: compact ? 36 : 84, height: 2, borderRadius: 99, bgcolor: accentColor, opacity: 0.85 }} />
            )}
            {hasCaption && (
              <Typography
                key={`txt-${slide.id}-${textAnimation}`}
                className={textAnimClass}
                sx={{ maxWidth: 680, fontSize: captionFontSize, lineHeight: 1.8, fontFamily, color: "rgba(241,245,249,0.92)", whiteSpace: "pre-wrap", textShadow: "0 2px 14px rgba(0,0,0,0.95)", maxHeight: compact ? 46 : 180, overflowY: "auto" }}
              >
                {renderSlicedRichText(richSegments, revealedCount, accentColor)}
              </Typography>
            )}
          </Stack>
        </>
      )}

      {/* LAYOUT 3: VERTICAL PHYSICAL DOCUMENT HANDOUT */}
      {layout === "letter" && (
        <Box sx={{ position: "absolute", inset: 0, zIndex: 15, display: "flex", alignItems: "center", justifyContent: "center", p: compact ? 1.25 : 4 }}>
          <Box
            sx={{
              position: "relative",
              width: "100%",
              maxWidth: compact ? 132 : 475,
              minHeight: compact ? "86%" : "72%",
              maxHeight: "90%",
              display: "flex",
              flexDirection: "column",
              p: compact ? 1.1 : 3.75,
              borderRadius: compact ? 1 : 1.5,
              background: paperPalette.bg,
              border: `2px solid ${paperPalette.outerBorder}`,
              boxShadow: "0 26px 65px rgba(0,0,0,0.86), inset 0 0 42px rgba(0,0,0,0.16)",
              overflow: "hidden",
            }}
          >
            <Box sx={{ position: "absolute", inset: compact ? 4 : 10, border: `1px solid ${paperPalette.innerBorder}`, pointerEvents: "none" }} />

            {hasTitle && (
              <Typography
                sx={{
                  fontSize: compact ? 9.5 : 22,
                  fontWeight: 900,
                  fontFamily: fontStyle === "sans" ? "'Noto Serif TC', Georgia, serif" : fontFamily,
                  color: paperPalette.titleColor,
                  textAlign: paperPalette.centerTitle ? "center" : "left",
                  letterSpacing: paperPalette.centerTitle ? 3 : 1,
                  borderBottom: `1px solid ${paperPalette.innerBorder}`,
                  pb: compact ? 0.35 : 1.25,
                  mb: compact ? 0.5 : 2,
                }}
              >
                {slide.title}
              </Typography>
            )}

            <Box sx={{ flex: 1, overflowY: "auto", pr: 0.5 }}>
              <Typography
                key={`txt-${slide.id}-${textAnimation}`}
                className={textAnimClass}
                sx={{
                  fontSize: compact ? 8 : captionFontSize,
                  lineHeight: compact ? 1.4 : 1.95,
                  color: paperPalette.bodyColor,
                  whiteSpace: "pre-wrap",
                  fontFamily: fontStyle === "sans" ? "'Noto Serif TC', Georgia, serif" : fontFamily,
                }}
              >
                {hasCaption ? renderSlicedRichText(richSegments, revealedCount, paperPalette.titleColor) : "在此撰寫書信、手記或佈告內文..."}
              </Typography>
            </Box>

            {hasSubtitle && (
              <Typography sx={{ mt: compact ? 0.5 : 2, pr: compact ? 2.5 : 7, textAlign: "right", fontSize: compact ? 7.5 : 13.5, fontStyle: "italic", fontWeight: "bold", fontFamily: "'Noto Serif TC', Georgia, serif", color: paperPalette.subColor }}>
                {slide.subtitle}
              </Typography>
            )}

            <Box
              sx={{
                position: "absolute",
                right: compact ? 8 : 24,
                bottom: compact ? 8 : 20,
                width: compact ? 18 : 46,
                height: compact ? 18 : 46,
                borderRadius: "50%",
                background: paperPalette.sealBg,
                border: `2px solid ${paperPalette.sealBorder}`,
                boxShadow: "0 4px 12px rgba(0,0,0,0.45), inset 0 2px 4px rgba(255,255,255,0.28)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: "rotate(-10deg)",
                pointerEvents: "none",
              }}
            >
              <Typography sx={{ fontSize: compact ? 8 : 17, fontWeight: 900, fontFamily: "'Noto Serif TC', Georgia, serif", color: "rgba(255,248,235,0.92)", lineHeight: 1 }}>
                {paperPalette.sealText}
              </Typography>
            </Box>
          </Box>
        </Box>
      )}

      {/* LAYOUT 4: FULL-BLEED CG ARTWORK WITH CORNER LOCATION STAMP */}
      {layout === "cg" && (hasTitle || hasSubtitle || hasCaption) && (
        <Box
          sx={{
            position: "absolute",
            left: compact ? 10 : 32,
            bottom: compact ? 10 : 30,
            zIndex: 15,
            maxWidth: compact ? "78%" : "52%",
            pl: compact ? 1 : 2,
            py: compact ? 0.45 : 0.9,
            pr: compact ? 1.2 : 2.5,
            borderLeft: `3px solid ${accentColor}`,
            background: "linear-gradient(to right, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0.45) 75%, rgba(8,10,18,0) 100%)",
          }}
        >
          {hasSubtitle && (
            <Typography sx={{ fontSize: compact ? 7.5 : 11.5, fontWeight: 800, letterSpacing: 2, color: accentColor, fontFamily }}>
              {slide.subtitle}
            </Typography>
          )}
          {hasTitle && (
            <Typography sx={{ fontSize: compact ? 12 : 24, fontWeight: 900, color: "white", fontFamily, textShadow: "0 2px 10px rgba(0,0,0,0.9)" }}>
              {slide.title}
            </Typography>
          )}
          {hasCaption && (
            <Typography
              key={`txt-${slide.id}-${textAnimation}`}
              className={textAnimClass}
              sx={{ fontSize: compact ? 8.5 : 13.5, color: "rgba(226,232,240,0.9)", fontFamily, mt: 0.35, whiteSpace: "pre-wrap" }}
            >
              {renderSlicedRichText(richSegments, revealedCount, accentColor)}
            </Typography>
          )}
        </Box>
      )}

      {/* LAYOUT 5: EPIC ANNOUNCEMENT BANNER */}
      {layout === "banner" && (
        <Box sx={{ position: "absolute", inset: 0, zIndex: 15, display: "flex", alignItems: "center", justifyContent: "center", px: compact ? 1.5 : 4 }}>
          <Box
            sx={{
              width: "100%",
              py: compact ? 1.25 : 4,
              px: compact ? 2 : 6,
              textAlign: "center",
              background: "linear-gradient(to right, transparent 0%, rgba(8,10,18,0.92) 18%, rgba(8,10,18,0.92) 82%, transparent 100%)",
              borderTop: `1.5px solid ${accentColor}99`,
              borderBottom: `1.5px solid ${accentColor}99`,
              boxShadow: `0 0 40px ${accentColor}33`,
            }}
          >
            {hasSubtitle && (
              <Typography sx={{ fontSize: compact ? 8 : 13, fontWeight: 900, letterSpacing: compact ? 2 : 5, color: accentColor, fontFamily, mb: compact ? 0.3 : 0.75 }}>
                {slide.subtitle}
              </Typography>
            )}
            {hasTitle && (
              <Typography sx={{ fontSize: compact ? 14 : 34, fontWeight: 900, letterSpacing: compact ? 1.5 : 4, color: "#ffffff", fontFamily, textShadow: `0 0 24px ${accentColor}88` }}>
                {slide.title}
              </Typography>
            )}
            {hasCaption && (
              <Typography
                key={`txt-${slide.id}-${textAnimation}`}
                className={textAnimClass}
                sx={{ fontSize: captionFontSize, color: "rgba(241,245,249,0.88)", fontFamily, mt: compact ? 0.35 : 1.1, maxWidth: 640, mx: "auto", whiteSpace: "pre-wrap" }}
              >
                {renderSlicedRichText(richSegments, revealedCount, accentColor)}
              </Typography>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}