import { useEffect, useState, useRef } from "react";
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
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import VolumeOffRoundedIcon from "@mui/icons-material/VolumeOffRounded";
import NotesRoundedIcon from "@mui/icons-material/NotesRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import {
  SlideshowChapter,
  SlideEntry,
  SlideLayout,
  SlideTransition,
  SlideFilter,
  SLIDESHOW_MODAL_ID,
  loadChaptersFromIDB,
  saveChaptersToIDB,
  loadLiveSession,
  saveLiveSession,
  sendSlideshowBroadcast,
  subscribeSlideshowBroadcast,
  compressSlideImage,
} from "../helpers/slideshowStore";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound, playSwitchSound } from "../helpers/sound";

const SPEAKER_COLORS = [
  { id: "purple", hex: "#bb99ff" },
  { id: "sky", hex: "#38bdf8" },
  { id: "emerald", hex: "#34d399" },
  { id: "amber", hex: "#fbbf24" },
  { id: "rose", hex: "#fb7185" },
  { id: "silver", hex: "#cbd5e1" },
] as const;

function createBlankSlide(): SlideEntry {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    imageUrl: "",
    title: "",
    subtitle: "",
    caption: "",
    layout: "vn",
    leftPortraitUrl: "",
    rightPortraitUrl: "",
    activeSpeakerSide: "left",
    speakerColor: "#bb99ff",
    transition: "fade",
    filter: "none",
    typewriter: false,
    soundEffect: "switch",
    dmNote: "",
  };
}

function createBlankChapter(index: number): SlideshowChapter {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    title: `第 ${index} 章節`,
    slides: [createBlankSlide()],
    unlocked: false,
    updatedAt: Date.now(),
  };
}

function resolveFilterCss(filter?: SlideFilter): string {
  switch (filter) {
    case "sepia":
      return "sepia(0.55) contrast(1.06) brightness(0.9)";
    case "crimson":
      return "contrast(1.1) saturate(1.22) brightness(0.84)";
    case "midnight":
      return "brightness(0.76) contrast(1.12) saturate(0.85) hue-rotate(14deg)";
    case "none":
    default:
      return "none";
  }
}

function resolveVignetteOverlay(filter?: SlideFilter): string | null {
  if (filter === "crimson") {
    return "radial-gradient(circle, transparent 42%, rgba(153,27,27,0.52) 100%)";
  }
  if (filter === "midnight") {
    return "radial-gradient(circle, transparent 38%, rgba(15,23,66,0.58) 100%)";
  }
  if (filter === "sepia") {
    return "radial-gradient(circle, transparent 45%, rgba(69,26,3,0.42) 100%)";
  }
  return null;
}

// Reusable visual stage shared by the live theater and the editor WYSIWYG preview
function SlideStageCanvas({
  slide,
  compact = false,
}: {
  slide: SlideEntry;
  compact?: boolean;
}) {
  const layout: SlideLayout = slide.layout || "vn";
  const transition: SlideTransition = slide.transition || "fade";
  const filter: SlideFilter = slide.filter || "none";
  const accentColor = slide.speakerColor || "#bb99ff";

  const [revealedCount, setRevealedCount] = useState<number>(slide.caption.length);

  useEffect(() => {
    if (compact || !slide.typewriter || !slide.caption) {
      setRevealedCount(slide.caption.length);
      return;
    }
    setRevealedCount(0);
    const total = slide.caption.length;
    const timer = window.setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= total) {
          window.clearInterval(timer);
          return total;
        }
        return prev + 1;
      });
    }, 26);
    return () => window.clearInterval(timer);
  }, [slide.id, slide.caption, slide.typewriter, compact]);

  const displayedCaption =
    !compact && slide.typewriter ? slide.caption.slice(0, revealedCount) : slide.caption;

  // Backward compatibility with single legacy portrait field
  const leftUrl =
    slide.leftPortraitUrl ||
    (slide.speakerImageUrl && (slide.speakerPosition || "left") === "left"
      ? slide.speakerImageUrl
      : "");
  const rightUrl =
    slide.rightPortraitUrl ||
    (slide.speakerImageUrl && slide.speakerPosition === "right" ? slide.speakerImageUrl : "");
  const centerLegacyUrl =
    !slide.leftPortraitUrl &&
    !slide.rightPortraitUrl &&
    slide.speakerImageUrl &&
    slide.speakerPosition === "center"
      ? slide.speakerImageUrl
      : "";

  const activeSide = slide.activeSpeakerSide || (centerLegacyUrl ? "center" : "left");
  const hasTitle = Boolean(slide.title && slide.title.trim());
  const hasSubtitle = Boolean(slide.subtitle && slide.subtitle.trim());
  const hasCaption = Boolean(slide.caption && slide.caption.trim());

  const animClass = transition === "blackout" ? "slide-blackout-in" : "slide-fade-in";
  const filterCss = resolveFilterCss(filter);
  const vignette = resolveVignetteOverlay(filter);

  const getPortraitStyle = (side: "left" | "right" | "center") => {
    const isFocused = activeSide === "none" || activeSide === side;
    return {
      maxHeight: "100%",
      maxWidth: "100%",
      objectFit: "contain" as const,
      borderRadius: compact ? 8 : 16,
      filter: isFocused
        ? "drop-shadow(0 12px 24px rgba(0,0,0,0.8))"
        : "brightness(0.46) saturate(0.65) drop-shadow(0 8px 16px rgba(0,0,0,0.6))",
      transform: isFocused ? "scale(1.02)" : "scale(0.94)",
      transition: "transform 0.35s ease, filter 0.35s ease",
    };
  };

  return (
    <Box
      key={`stage-${slide.id}-${layout}-${transition}`}
      className={compact ? undefined : animClass}
      sx={{
        position: "relative",
        width: "100%",
        height: "100%",
        bgcolor: "#0b0d17",
        overflow: "hidden",
        userSelect: "none",
      }}
    >
      {/* Background artwork with blurred ambient fill and optional Ken Burns motion */}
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
              filter: "blur(24px) brightness(0.4)",
              transform: "scale(1.1)",
              pointerEvents: "none",
            }}
          />
          <img
            src={slide.imageUrl}
            alt={slide.title || "劇情畫面"}
            className={!compact && transition === "kenburns" ? "slide-kenburns" : undefined}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: layout === "cinematic" ? "cover" : "contain",
              opacity: layout === "letter" ? 0.32 : 1,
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

      {/* Atmospheric vignette overlay */}
      {vignette && (
        <Box sx={{ position: "absolute", inset: 0, background: vignette, pointerEvents: "none", zIndex: 4 }} />
      )}

      {/* LAYOUT 1: VISUAL NOVEL DIALOGUE */}
      {layout === "vn" && (
        <>
          {leftUrl && (
            <Box
              sx={{
                position: "absolute",
                left: "5%",
                bottom: hasCaption || hasTitle ? (compact ? 42 : 115) : compact ? 10 : 24,
                zIndex: 10,
                maxWidth: "38%",
                height: "58%",
                display: "flex",
                alignItems: "flex-end",
                pointerEvents: "none",
              }}
            >
              <img
                src={leftUrl}
                alt=""
                className={compact ? undefined : "portrait-rise-in"}
                style={getPortraitStyle("left")}
              />
            </Box>
          )}

          {rightUrl && (
            <Box
              sx={{
                position: "absolute",
                right: "5%",
                bottom: hasCaption || hasTitle ? (compact ? 42 : 115) : compact ? 10 : 24,
                zIndex: 10,
                maxWidth: "38%",
                height: "58%",
                display: "flex",
                alignItems: "flex-end",
                pointerEvents: "none",
              }}
            >
              <img
                src={rightUrl}
                alt=""
                className={compact ? undefined : "portrait-rise-in"}
                style={getPortraitStyle("right")}
              />
            </Box>
          )}

          {centerLegacyUrl && (
            <Box
              sx={{
                position: "absolute",
                left: "50%",
                transform: "translateX(-50%)",
                bottom: hasCaption || hasTitle ? (compact ? 42 : 115) : compact ? 10 : 24,
                zIndex: 10,
                maxWidth: "38%",
                height: "58%",
                display: "flex",
                alignItems: "flex-end",
                pointerEvents: "none",
              }}
            >
              <img
                src={centerLegacyUrl}
                alt=""
                className={compact ? undefined : "portrait-rise-in"}
                style={getPortraitStyle("center")}
              />
            </Box>
          )}

          {(hasTitle || hasCaption) && (
            <Box
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 15,
                pt: compact ? 3 : 8.5,
                pb: compact ? 1.25 : 2.75,
                px: compact ? 2 : 4.5,
                background:
                  "linear-gradient(to top, rgba(7,9,16,0.97) 0%, rgba(7,9,16,0.86) 56%, rgba(7,9,16,0) 100%)",
              }}
            >
              <Box sx={{ maxWidth: 780, mx: "auto" }}>
                {hasTitle && (
                  <Box
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      px: compact ? 1 : 1.85,
                      py: compact ? 0.15 : 0.35,
                      mb: compact ? 0.45 : 0.9,
                      borderRadius: 99,
                      bgcolor: `${accentColor}30`,
                      border: `1px solid ${accentColor}99`,
                      backdropFilter: "blur(6px)",
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: compact ? 9 : 13,
                        fontWeight: 900,
                        color: accentColor,
                        letterSpacing: 0.4,
                      }}
                    >
                      {slide.title}
                    </Typography>
                  </Box>
                )}

                {hasCaption && (
                  <Typography
                    sx={{
                      fontSize: compact ? 10 : 16.5,
                      lineHeight: compact ? 1.45 : 1.8,
                      color: "#f8fafc",
                      fontWeight: 500,
                      whiteSpace: "pre-wrap",
                      textShadow: "0 2px 10px rgba(0,0,0,0.95)",
                      maxHeight: compact ? 42 : 155,
                      overflowY: "auto",
                    }}
                  >
                    {displayedCaption}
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
                "linear-gradient(to bottom, rgba(4,5,10,0.95) 0%, rgba(4,5,10,0.42) 18%, rgba(4,5,10,0.52) 82%, rgba(4,5,10,0.98) 100%)",
              pointerEvents: "none",
            }}
          />
          <Box
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: "11%",
              bgcolor: "#04050a",
              zIndex: 12,
              pointerEvents: "none",
            }}
          />
          <Box
            sx={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "11%",
              bgcolor: "#04050a",
              zIndex: 12,
              pointerEvents: "none",
            }}
          />

          <Stack
            alignItems="center"
            justifyContent="center"
            spacing={compact ? 0.6 : 1.5}
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 15,
              px: compact ? 2.5 : 8,
              textAlign: "center",
            }}
          >
            {hasSubtitle && (
              <Typography
                sx={{
                  fontSize: compact ? 9 : 13,
                  fontWeight: 800,
                  letterSpacing: compact ? 2 : 5,
                  color: accentColor,
                  textShadow: "0 2px 12px rgba(0,0,0,0.9)",
                }}
              >
                {slide.subtitle}
              </Typography>
            )}
            {hasTitle && (
              <Typography
                sx={{
                  fontSize: compact ? 16 : 36,
                  fontWeight: 900,
                  letterSpacing: compact ? 1.5 : 4,
                  color: "#ffffff",
                  textShadow: "0 4px 24px rgba(0,0,0,0.95)",
                }}
              >
                {slide.title}
              </Typography>
            )}
            {hasTitle && hasCaption && (
              <Box
                sx={{
                  width: compact ? 36 : 84,
                  height: 2,
                  borderRadius: 99,
                  bgcolor: accentColor,
                  opacity: 0.85,
                }}
              />
            )}
            {hasCaption && (
              <Typography
                sx={{
                  maxWidth: 680,
                  fontSize: compact ? 10 : 16,
                  lineHeight: 1.8,
                  color: "rgba(241,245,249,0.92)",
                  whiteSpace: "pre-wrap",
                  textShadow: "0 2px 14px rgba(0,0,0,0.95)",
                  maxHeight: compact ? 46 : 180,
                  overflowY: "auto",
                }}
              >
                {displayedCaption}
              </Typography>
            )}
          </Stack>
        </>
      )}

      {/* LAYOUT 3: PARCHMENT LETTER AND HANDOUT */}
      {layout === "letter" && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: 15,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: compact ? 1.5 : 5,
          }}
        >
          <Box
            sx={{
              width: "100%",
              maxWidth: compact ? 260 : 620,
              maxHeight: "86%",
              display: "flex",
              flexDirection: "column",
              p: compact ? 1.5 : 4,
              borderRadius: compact ? 2 : 3,
              background: "linear-gradient(155deg, #27221d 0%, #1c1916 100%)",
              border: `1.5px solid ${accentColor}66`,
              boxShadow: "0 24px 60px rgba(0,0,0,0.85), inset 0 0 36px rgba(251,191,36,0.06)",
            }}
          >
            {hasTitle && (
              <Typography
                sx={{
                  fontSize: compact ? 11 : 21,
                  fontWeight: 900,
                  color: accentColor,
                  borderBottom: `1px solid ${accentColor}40`,
                  pb: compact ? 0.5 : 1.25,
                  mb: compact ? 0.75 : 2,
                  letterSpacing: 1,
                }}
              >
                {slide.title}
              </Typography>
            )}

            <Box sx={{ flex: 1, overflowY: "auto", pr: 0.5 }}>
              <Typography
                sx={{
                  fontSize: compact ? 9.5 : 16,
                  lineHeight: compact ? 1.5 : 1.9,
                  color: "#f5efe6",
                  whiteSpace: "pre-wrap",
                  fontFamily: "Georgia, serif",
                }}
              >
                {displayedCaption || "書信內容"}
              </Typography>
            </Box>

            {hasSubtitle && (
              <Typography
                sx={{
                  mt: compact ? 0.75 : 2,
                  pt: compact ? 0.4 : 1,
                  borderTop: "1px dashed rgba(255,255,255,0.12)",
                  textAlign: "right",
                  fontSize: compact ? 9 : 13,
                  fontStyle: "italic",
                  fontWeight: "bold",
                  color: "rgba(245,239,230,0.75)",
                }}
              >
                {slide.subtitle}
              </Typography>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}

interface ScenePortraitOption {
  id: string;
  name: string;
  url: string;
}

export function SlideshowModal() {
  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get("mode") || "auto";

  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [myPlayerId, setMyPlayerId] = useState<string>("");
  const [partyPlayers, setPartyPlayers] = useState<Player[]>([]);
  const [scenePortraits, setScenePortraits] = useState<ScenePortraitOption[]>([]);
  const [chapters, setChapters] = useState<SlideshowChapter[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [editorSubTab, setEditorSubTab] = useState<"content" | "visual">("content");

  const [viewMode, setViewMode] = useState<"workshop" | "theater">(
    initialMode === "live" || initialMode === "replay" ? "theater" : "workshop"
  );
  const [liveChapter, setLiveChapter] = useState<SlideshowChapter | null>(null);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState<boolean>(false);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState<boolean>(false);
  const [isPlayerLockedLive, setIsPlayerLockedLive] = useState<boolean>(initialMode === "live");
  const [targetAll, setTargetAll] = useState<boolean>(true);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);
  const [confirmDeleteSlideId, setConfirmDeleteSlideId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Drag reorder state for slides
  const [draggedSlideIdx, setDraggedSlideIdx] = useState<number | null>(null);
  const [dragOverSlideIdx, setDragOverSlideIdx] = useState<number | null>(null);

  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const leftPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const rightPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const chapterImportRef = useRef<HTMLInputElement | null>(null);
  const liveChapterRef = useRef<SlideshowChapter | null>(null);

  useEffect(() => {
    liveChapterRef.current = liveChapter;
  }, [liveChapter]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2200);
  };

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      const [r, pid, players, sceneItems] = await Promise.all([
        OBR.player.getRole(),
        OBR.player.getId(),
        OBR.party.getPlayers(),
        OBR.scene.items.getItems(),
      ]);
      if (!mounted) return;
      setRole(r);
      setMyPlayerId(pid);
      setPartyPlayers(players);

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

      const loaded = await loadChaptersFromIDB(r === "GM");
      if (!mounted) return;
      const visibleLoaded = r === "GM" ? loaded : loaded.filter((c) => c.unlocked);
      setChapters(visibleLoaded);
      if (visibleLoaded.length > 0) setSelectedChapterId(visibleLoaded[0].id);

      if (initialMode === "live") {
        const live = loadLiveSession();
        if (live) {
          setLiveChapter(live.chapter);
          setActiveSlideIdx(live.slideIndex);
          setViewMode("theater");
          setIsLiveBroadcasting(r === "GM");
          setIsPlayerLockedLive(r === "PLAYER");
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
    const unsubBroadcast = subscribeSlideshowBroadcast((payload) => {
      if (!payload || !payload.type) return;
      if (payload.type === "SLIDESHOW_PRESENT" && payload.chapter) {
        const idx = Number(payload.slideIndex) || 0;
        const targetSlide = payload.chapter.slides?.[idx];
        if (targetSlide?.soundEffect !== "none") playSwitchSound();
        setLiveChapter(payload.chapter);
        setActiveSlideIdx(idx);
        setViewMode("theater");
        setIsPlayerLockedLive(true);
      } else if (payload.type === "SLIDESHOW_SYNC_PAGE") {
        const idx = Number(payload.slideIndex) || 0;
        const targetSlide = liveChapterRef.current?.slides?.[idx];
        if (targetSlide?.soundEffect !== "none") playSwitchSound();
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
      unsubBroadcast();
    };
  }, [initialMode]);

  const activeChapter =
    chapters.find((c) => c.id === selectedChapterId) || chapters[0] || null;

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

  const updateSlideField = (slideId: string, patch: Partial<SlideEntry>) => {
    updateActiveChapter((ch) => ({
      ...ch,
      slides: ch.slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
    }));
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
    field: "imageUrl" | "leftPortraitUrl" | "rightPortraitUrl"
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
    field: "imageUrl" | "leftPortraitUrl" | "rightPortraitUrl"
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
      if (chapter.slides[0]?.soundEffect !== "none") playSwitchSound();
      saveLiveSession({
        chapter,
        slideIndex: 0,
        targetPlayerIds: targets,
        presenterId: myPlayerId,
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
      setViewMode("theater");
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const handleStepTheaterSlide = async (delta: -1 | 1) => {
    const ch = liveChapter;
    if (!ch) return;
    if (role === "PLAYER" && isPlayerLockedLive) return;
    const nextIdx = Math.max(0, Math.min(ch.slides.length - 1, activeSlideIdx + delta));
    if (nextIdx === activeSlideIdx) return;

    if (ch.slides[nextIdx]?.soundEffect !== "none") playSwitchSound();
    setActiveSlideIdx(nextIdx);

    if (role === "GM" && isLiveBroadcasting) {
      const targets = targetAll ? ["ALL"] : selectedPlayerIds;
      await sendSlideshowBroadcast({
        type: "SLIDESHOW_SYNC_PAGE",
        chapterId: ch.id,
        slideIndex: nextIdx,
        targetPlayerIds: targets,
      });
    }
  };

  const handleEndLiveForAll = async () => {
    playClickSound();
    setIsLiveBroadcasting(false);
    saveLiveSession(null);
    await sendSlideshowBroadcast({
      type: "SLIDESHOW_CLOSE",
      targetPlayerIds: targetAll ? ["ALL"] : selectedPlayerIds,
    });
    if (role === "GM") setViewMode("workshop");
    else OBR.modal.close(SLIDESHOW_MODAL_ID);
  };

  // Keyboard navigation in theater mode for GM and player replay
  useEffect(() => {
    if (viewMode !== "theater") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (role === "PLAYER" && isPlayerLockedLive) return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        handleStepTheaterSlide(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleStepTheaterSlide(-1);
      } else if (e.key === "Escape") {
        if (role === "GM" && !isLiveBroadcasting) {
          setViewMode("workshop");
        } else if (role === "PLAYER" && !isPlayerLockedLive) {
          OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // THEATER PLAYBACK AND ZERO-DISTRACTION PLAYER IMMERSION VIEW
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
          bgcolor: "#0b0d17",
          color: "#f8fafc",
          overflow: "hidden",
        }}
      >
        {!viewingChapter || !currentSlide ? (
          <Box sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 14, color: "rgba(255,255,255,0.5)", fontWeight: "bold" }}>
              目前尚未有公開的劇情幻燈片
            </Typography>
          </Box>
        ) : (
          <SlideStageCanvas slide={currentSlide} />
        )}

        {/* Zero-distraction player live mode: only an ultra-subtle hover-reveal close icon */}
        {isPlayerLiveImmersion ? (
          <IconButton
            size="small"
            onClick={() => OBR.modal.close(SLIDESHOW_MODAL_ID)}
            sx={{
              position: "absolute",
              top: 10,
              right: 10,
              zIndex: 35,
              opacity: 0.14,
              bgcolor: "rgba(0,0,0,0.5)",
              color: "white",
              transition: "opacity 0.2s",
              "&:hover": { opacity: 0.9, bgcolor: "#ef4444" },
            }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        ) : (
          /* Top floating bar shown only to GM or player voluntary replay */
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              zIndex: 30,
              px: 2.5,
              py: 1.4,
              background: "linear-gradient(to bottom, rgba(8,10,18,0.8) 0%, rgba(8,10,18,0) 100%)",
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 900, color: "rgba(255,255,255,0.88)", textShadow: "0 2px 6px rgba(0,0,0,0.8)" }} noWrap>
                {viewingChapter?.title || "劇情回顧"}
              </Typography>
              {isLiveBroadcasting && role === "GM" && (
                <Chip
                  size="small"
                  label="同步播映中"
                  sx={{ height: 20, bgcolor: "rgba(244,63,94,0.85)", color: "white", fontSize: 10, fontWeight: "bold" }}
                />
              )}
            </Stack>

            <Stack direction="row" alignItems="center" spacing={1}>
              {role === "PLAYER" && chapters.length > 1 && (
                <select
                  value={viewingChapter?.id || ""}
                  onChange={(e) => {
                    const found = chapters.find((c) => c.id === e.target.value);
                    if (found) {
                      playSwitchSound();
                      setLiveChapter(found);
                      setActiveSlideIdx(0);
                    }
                  }}
                  className="rounded-full bg-black/60 border border-white/20 px-3 py-1 text-xs font-bold text-white outline-none"
                >
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id} className="bg-[#1e2235]">
                      {ch.title}
                    </option>
                  ))}
                </select>
              )}

              {role === "GM" && isLiveBroadcasting && (
                <Button
                  size="small"
                  onClick={handleEndLiveForAll}
                  sx={{
                    borderRadius: 99,
                    px: 1.75,
                    py: 0.35,
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: "rgba(244,63,94,0.85)",
                    color: "white",
                    "&:hover": { bgcolor: "#e11d48" },
                  }}
                >
                  結束播映
                </Button>
              )}

              {role === "GM" && !isLiveBroadcasting && (
                <Button
                  size="small"
                  onClick={() => {
                    playClickSound();
                    setViewMode("workshop");
                  }}
                  sx={{
                    borderRadius: 99,
                    px: 1.75,
                    py: 0.35,
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: "rgba(0,0,0,0.55)",
                    color: "white",
                    border: "1px solid rgba(255,255,255,0.22)",
                    "&:hover": { bgcolor: "rgba(255,255,255,0.18)" },
                  }}
                >
                  返回編輯
                </Button>
              )}

              <IconButton
                size="small"
                onClick={() => OBR.modal.close(SLIDESHOW_MODAL_ID)}
                sx={{ bgcolor: "rgba(0,0,0,0.55)", color: "white", border: "1px solid rgba(255,255,255,0.18)", "&:hover": { bgcolor: "#ef4444" } }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Stack>
        )}

        {/* Edge navigation arrows hidden completely during player live immersion */}
        {canNavigate && viewingChapter && viewingChapter.slides.length > 1 && (
          <>
            {activeSlideIdx > 0 && (
              <IconButton
                onClick={() => handleStepTheaterSlide(-1)}
                sx={{
                  position: "absolute",
                  left: 14,
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 30,
                  width: 34,
                  height: 34,
                  bgcolor: "rgba(0,0,0,0.48)",
                  color: "rgba(255,255,255,0.88)",
                  border: "1px solid rgba(255,255,255,0.18)",
                  "&:hover": { bgcolor: "#bb99ff", color: "#0f172a" },
                }}
              >
                <ChevronLeftRoundedIcon />
              </IconButton>
            )}

            {activeSlideIdx < viewingChapter.slides.length - 1 && (
              <IconButton
                onClick={() => handleStepTheaterSlide(1)}
                sx={{
                  position: "absolute",
                  right: 14,
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 30,
                  width: 34,
                  height: 34,
                  bgcolor: "rgba(0,0,0,0.48)",
                  color: "rgba(255,255,255,0.88)",
                  border: "1px solid rgba(255,255,255,0.18)",
                  "&:hover": { bgcolor: "#bb99ff", color: "#0f172a" },
                }}
              >
                <ChevronRightRoundedIcon />
              </IconButton>
            )}
          </>
        )}

        {/* DM-only private teleprompter note overlay */}
        {role === "GM" && currentSlide?.dmNote && currentSlide.dmNote.trim() && (
          <Box
            sx={{
              position: "absolute",
              left: 16,
              top: 56,
              zIndex: 30,
              maxWidth: 280,
              p: 1.25,
              borderRadius: 2.5,
              bgcolor: "rgba(15,23,42,0.82)",
              border: "1px solid rgba(251,191,36,0.45)",
              backdropFilter: "blur(6px)",
            }}
          >
            <Typography sx={{ fontSize: 10, fontWeight: 900, color: "#fcd34d", mb: 0.35 }}>
              DM 私有提詞
            </Typography>
            <Typography sx={{ fontSize: 11.5, color: "#f1f5f9", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
              {currentSlide.dmNote}
            </Typography>
          </Box>
        )}

        {/* DM-only tiny page indicator pill */}
        {role === "GM" && viewingChapter && (
          <Box
            sx={{
              position: "absolute",
              right: 16,
              bottom: 14,
              zIndex: 30,
              px: 1.25,
              py: 0.3,
              borderRadius: 99,
              bgcolor: "rgba(0,0,0,0.62)",
              border: "1px solid rgba(255,255,255,0.16)",
            }}
          >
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
  const activeFilter: SlideFilter = activeSlide?.filter || "none";
  const activeSound = activeSlide?.soundEffect || "switch";

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#1e2235",
        color: "#f8fafc",
        overflow: "hidden",
      }}
    >
      <input ref={bgFileInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "imageUrl")} />
      <input ref={leftPortraitInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "leftPortraitUrl")} />
      <input ref={rightPortraitInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "rightPortraitUrl")} />
      <input ref={chapterImportRef} type="file" accept=".json" hidden onChange={handleImportChapterFile} />

      {toastMsg && (
        <Box
          sx={{
            position: "fixed",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 400,
            px: 2.5,
            py: 0.75,
            borderRadius: 99,
            bgcolor: "#e2e8f0",
            color: "#0f172a",
            fontSize: 12,
            fontWeight: "bold",
          }}
        >
          {toastMsg}
        </Box>
      )}

      {/* Workshop header */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 2.5, py: 1.3, bgcolor: "#25293e", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <TheatersRoundedIcon sx={{ color: "#bb99ff" }} />
          <Typography sx={{ fontSize: 15, fontWeight: 900 }}>導演劇院分鏡工坊</Typography>
          <Chip
            size="small"
            label="跨房間書庫"
            sx={{ height: 20, bgcolor: "rgba(56,189,248,0.18)", color: "#7dd3fc", fontSize: 10, fontWeight: "bold" }}
          />
        </Stack>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <FloatingHoverCard content="匯入單章或整份幻燈片備份" cardWidth={165}>
            <IconButton
              size="small"
              onClick={() => chapterImportRef.current?.click()}
              sx={{ color: "rgba(255,255,255,0.7)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}
            >
              <UploadRoundedIcon fontSize="small" />
            </IconButton>
          </FloatingHoverCard>
          {activeChapter && (
            <FloatingHoverCard content="匯出目前章節 JSON" cardWidth={135}>
              <IconButton
                size="small"
                onClick={() => handleExportChapter(activeChapter)}
                sx={{ color: "rgba(255,255,255,0.7)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}
              >
                <DownloadRoundedIcon fontSize="small" />
              </IconButton>
            </FloatingHoverCard>
          )}
          <IconButton
            size="small"
            onClick={() => OBR.modal.close(SLIDESHOW_MODAL_ID)}
            sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "188px 186px minmax(0, 1fr)", overflow: "hidden" }}>
        {/* Column 1: Chapters */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            p: 1.25,
            gap: 1,
            bgcolor: "rgba(0,0,0,0.22)",
            borderRight: "1px solid rgba(255,255,255,0.08)",
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          <Button
            fullWidth
            size="small"
            startIcon={<AddRoundedIcon />}
            onClick={handleCreateChapter}
            sx={{
              borderRadius: 99,
              bgcolor: "#bb99ff",
              color: "#0f172a",
              fontWeight: 900,
              fontSize: 11,
              "&:hover": { bgcolor: "#c9adff" },
            }}
          >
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
                      "&:hover": { bgcolor: selected ? "rgba(187,153,255,0.24)" : "rgba(255,255,255,0.08)" },
                    }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.2}>
                      <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "white", flex: 1 }} noWrap>
                        {ch.title}
                      </Typography>

                      <FloatingHoverCard
                        cardWidth={155}
                        content={ch.unlocked ? "目前對玩家公開，點擊改為隱藏" : "目前僅 DM 可見，點擊公開回顧"}
                      >
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleChapterPublic(ch.id);
                          }}
                          sx={{
                            p: 0.25,
                            color: ch.unlocked ? "#34d399" : "rgba(255,255,255,0.35)",
                            "&:hover": { color: ch.unlocked ? "#6ee7b7" : "white" },
                          }}
                        >
                          {ch.unlocked ? (
                            <VisibilityRoundedIcon sx={{ fontSize: 15 }} />
                          ) : (
                            <VisibilityOffRoundedIcon sx={{ fontSize: 15 }} />
                          )}
                        </IconButton>
                      </FloatingHoverCard>

                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteChapter(ch.id);
                        }}
                        sx={{
                          p: 0.25,
                          color: confirming ? "#fbbf24" : "rgba(255,255,255,0.4)",
                          bgcolor: confirming ? "rgba(251,191,36,0.2)" : "transparent",
                          "&:hover": { color: "#f87171" },
                        }}
                      >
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
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            p: 1.25,
            gap: 1,
            bgcolor: "rgba(0,0,0,0.12)",
            borderRight: "1px solid rgba(255,255,255,0.08)",
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          {activeChapter ? (
            <>
              <Button
                fullWidth
                size="small"
                startIcon={<AddRoundedIcon />}
                onClick={() => {
                  playClickSound();
                  const nextSlide = createBlankSlide();
                  updateActiveChapter((ch) => ({ ...ch, slides: [...ch.slides, nextSlide] }));
                  setActiveSlideIdx(activeChapter.slides.length);
                }}
                sx={{
                  borderRadius: 99,
                  bgcolor: "rgba(255,255,255,0.1)",
                  color: "white",
                  fontWeight: "bold",
                  fontSize: 11,
                  "&:hover": { bgcolor: "rgba(255,255,255,0.18)" },
                }}
              >
                新增分鏡頁
              </Button>

              <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
                <Stack spacing={0.85}>
                  {activeChapter.slides.map((s, idx) => {
                    const isCur = idx === activeSlideIdx;
                    const confirmingDel = confirmDeleteSlideId === s.id;
                    const isDragging = draggedSlideIdx === idx;
                    const isDropTarget = dragOverSlideIdx === idx && draggedSlideIdx !== null && draggedSlideIdx !== idx;
                    const dropAbove = isDropTarget && draggedSlideIdx !== null && draggedSlideIdx > idx;
                    const dropBelow = isDropTarget && draggedSlideIdx !== null && draggedSlideIdx < idx;
                    const layoutLabel =
                      s.layout === "cinematic" ? "電影" : s.layout === "letter" ? "信件" : "對話";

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
                          if (fromIdx !== null && fromIdx !== idx) {
                            handleReorderSlide(fromIdx, idx);
                          }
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
                          p: 0.85,
                          borderRadius: 2.5,
                          cursor: isDragging ? "grabbing" : "grab",
                          opacity: isDragging ? 0.42 : 1,
                          bgcolor: isDropTarget
                            ? "rgba(56,189,248,0.18)"
                            : isCur
                            ? "rgba(187,153,255,0.18)"
                            : "rgba(255,255,255,0.04)",
                          border: isDropTarget
                            ? "2px solid #38bdf8"
                            : isCur
                            ? "1.5px solid #bb99ff"
                            : "1px solid rgba(255,255,255,0.06)",
                          borderTop: dropAbove ? "3px solid #38bdf8" : undefined,
                          borderBottom: dropBelow ? "3px solid #38bdf8" : undefined,
                          boxShadow: isDropTarget ? "0 0 14px rgba(56,189,248,0.38)" : "none",
                          transition: "border-color 0.15s, background-color 0.15s, box-shadow 0.15s",
                        }}
                      >
                        <Box
                          sx={{
                            height: 58,
                            borderRadius: 1.5,
                            bgcolor: "rgba(0,0,0,0.45)",
                            overflow: "hidden",
                            mb: 0.55,
                            position: "relative",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            pointerEvents: "none",
                          }}
                        >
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
                            <IconButton
                              size="small"
                              draggable={false}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateSlide(idx);
                              }}
                              sx={{ p: 0.25, color: "rgba(255,255,255,0.55)", "&:hover": { color: "#7dd3fc" } }}
                            >
                              <ContentCopyRoundedIcon sx={{ fontSize: 13 }} />
                            </IconButton>

                            {activeChapter.slides.length > 1 && (
                              <IconButton
                                size="small"
                                draggable={false}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteSlide(s.id, idx);
                                }}
                                sx={{
                                  p: 0.25,
                                  color: confirmingDel ? "#fbbf24" : "rgba(255,255,255,0.45)",
                                  bgcolor: confirmingDel ? "rgba(251,191,36,0.22)" : "transparent",
                                  "&:hover": { color: "#f87171" },
                                }}
                              >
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
            <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textAlign: "center", mt: 6 }}>
              無章節
            </Typography>
          )}
        </Box>

        {/* Column 3: WYSIWYG Live 16:9 Stage + Clean 2-Subtab Director Editor */}
        {!activeChapter || !activeSlide ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
              請於左側新增並選取章節
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, p: 1.6, gap: 1.1, overflow: "hidden" }}>
            {/* Chapter Title + Editor Sub-tab Switcher */}
            <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
              <input
                type="text"
                value={activeChapter.title}
                onChange={(e) => updateActiveChapter((ch) => ({ ...ch, title: e.target.value }))}
                placeholder="章節名稱"
                className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs font-black text-white outline-none focus:border-[#bb99ff]"
              />

              <Stack direction="row" spacing={0.4} sx={{ p: 0.35, borderRadius: 99, bgcolor: "rgba(0,0,0,0.34)", flexShrink: 0 }}>
                <Button
                  size="small"
                  startIcon={<NotesRoundedIcon sx={{ fontSize: 14 }} />}
                  onClick={() => {
                    playClickSound();
                    setEditorSubTab("content");
                  }}
                  sx={{
                    borderRadius: 99,
                    px: 1.4,
                    py: 0.3,
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: editorSubTab === "content" ? "#bb99ff" : "transparent",
                    color: editorSubTab === "content" ? "#0f172a" : "rgba(255,255,255,0.7)",
                    "&:hover": { bgcolor: editorSubTab === "content" ? "#c9adff" : "rgba(255,255,255,0.08)" },
                  }}
                >
                  內容對話
                </Button>
                <Button
                  size="small"
                  startIcon={<AutoFixHighRoundedIcon sx={{ fontSize: 14 }} />}
                  onClick={() => {
                    playClickSound();
                    setEditorSubTab("visual");
                  }}
                  sx={{
                    borderRadius: 99,
                    px: 1.4,
                    py: 0.3,
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: editorSubTab === "visual" ? "#bb99ff" : "transparent",
                    color: editorSubTab === "visual" ? "#0f172a" : "rgba(255,255,255,0.7)",
                    "&:hover": { bgcolor: editorSubTab === "visual" ? "#c9adff" : "rgba(255,255,255,0.08)" },
                  }}
                >
                  畫面演出
                </Button>
              </Stack>
            </Stack>

            {/* Live WYSIWYG 16:9 Stage Preview */}
            <Box
              sx={{
                width: "100%",
                height: 168,
                borderRadius: 2.5,
                overflow: "hidden",
                border: "1px solid rgba(255,255,255,0.14)",
                flexShrink: 0,
              }}
            >
              <SlideStageCanvas slide={activeSlide} compact={true} />
            </Box>

            {/* Scrollable Subtab Controls */}
            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.5 }}>
              {editorSubTab === "content" ? (
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={0.85} alignItems="center">
                    <input
                      type="text"
                      value={activeSlide.title || ""}
                      onChange={(e) => updateSlideField(activeSlide.id, { title: e.target.value })}
                      placeholder={
                        activeLayout === "cinematic"
                          ? "大標題，如：第一章・霜雪之城"
                          : activeLayout === "letter"
                          ? "書信標題或抬頭"
                          : "說話者名稱，留空則為純場景旁白"
                      }
                      className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                    />

                    {/* Nameplate / Accent color picker */}
                    <Stack direction="row" spacing={0.45} alignItems="center" sx={{ flexShrink: 0 }}>
                      {SPEAKER_COLORS.map((c) => {
                        const selected = (activeSlide.speakerColor || "#bb99ff") === c.hex;
                        return (
                          <Box
                            key={c.id}
                            onClick={() => {
                              playClickSound();
                              updateSlideField(activeSlide.id, { speakerColor: c.hex });
                            }}
                            sx={{
                              width: 18,
                              height: 18,
                              borderRadius: "50%",
                              bgcolor: c.hex,
                              cursor: "pointer",
                              border: selected ? "2px solid white" : "1px solid rgba(0,0,0,0.4)",
                              transform: selected ? "scale(1.15)" : "scale(1)",
                              transition: "transform 0.12s",
                            }}
                          />
                        );
                      })}
                    </Stack>
                  </Stack>

                  {activeLayout !== "vn" && (
                    <input
                      type="text"
                      value={activeSlide.subtitle || ""}
                      onChange={(e) => updateSlideField(activeSlide.id, { subtitle: e.target.value })}
                      placeholder={activeLayout === "cinematic" ? "副標題，選填" : "落款與日期，選填"}
                      className="w-full rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs text-white outline-none focus:border-[#bb99ff]"
                    />
                  )}

                  <textarea
                    value={activeSlide.caption}
                    onChange={(e) => updateSlideField(activeSlide.id, { caption: e.target.value })}
                    placeholder="輸入對話內容、場景描寫或信件內文..."
                    rows={4}
                    className="w-full rounded-2xl bg-black/35 border border-white/15 p-3 text-xs text-white outline-none resize-none focus:border-[#bb99ff] leading-relaxed"
                  />

                  <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap" useFlexGap>
                    <Chip
                      size="small"
                      label={activeSlide.typewriter ? "打字機浮現：開" : "打字機浮現：關"}
                      onClick={() => {
                        playClickSound();
                        updateSlideField(activeSlide.id, { typewriter: !activeSlide.typewriter });
                      }}
                      sx={{
                        height: 24,
                        fontSize: 11,
                        fontWeight: "bold",
                        bgcolor: activeSlide.typewriter ? "rgba(52,211,153,0.22)" : "rgba(255,255,255,0.07)",
                        color: activeSlide.typewriter ? "#34d399" : "rgba(255,255,255,0.68)",
                        "&:hover": { bgcolor: "rgba(52,211,153,0.3)" },
                      }}
                    />

                    <Chip
                      size="small"
                      icon={
                        activeSound === "none" ? (
                          <VolumeOffRoundedIcon sx={{ fontSize: 13 }} />
                        ) : (
                          <VolumeUpRoundedIcon sx={{ fontSize: 13 }} />
                        )
                      }
                      label={activeSound === "none" ? "換頁音效：靜音" : "換頁音效：開啟"}
                      onClick={() => {
                        playClickSound();
                        updateSlideField(activeSlide.id, {
                          soundEffect: activeSound === "none" ? "switch" : "none",
                        });
                      }}
                      sx={{
                        height: 24,
                        fontSize: 11,
                        fontWeight: "bold",
                        bgcolor: activeSound === "none" ? "rgba(255,255,255,0.06)" : "rgba(56,189,248,0.2)",
                        color: activeSound === "none" ? "rgba(255,255,255,0.55)" : "#7dd3fc",
                        "&:hover": { bgcolor: "rgba(56,189,248,0.3)" },
                      }}
                    />
                  </Stack>

                  {/* DM-only private teleprompter note */}
                  <textarea
                    value={activeSlide.dmNote || ""}
                    onChange={(e) => updateSlideField(activeSlide.id, { dmNote: e.target.value })}
                    placeholder="DM 私有演繹提詞，玩家永遠看不到..."
                    rows={2}
                    className="w-full rounded-2xl bg-amber-950/20 border border-amber-400/25 p-2.5 text-xs text-amber-100 outline-none resize-none focus:border-amber-400/60 placeholder:text-amber-200/40"
                  />
                </Stack>
              ) : (
                <Stack spacing={1.25}>
                  {/* Layout, Transition, Mood Filter selectors */}
                  <Box sx={{ p: 1.25, borderRadius: 3, bgcolor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <Stack spacing={1}>
                      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.5}>
                        <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>頁面版型</Typography>
                        <Stack direction="row" spacing={0.5}>
                          {(
                            [
                              { id: "vn", label: "視覺小說" },
                              { id: "cinematic", label: "電影標題幕" },
                              { id: "letter", label: "古籍信件" },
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
                              sx={{
                                height: 24,
                                fontSize: 11,
                                fontWeight: "bold",
                                bgcolor: activeLayout === item.id ? "#bb99ff" : "rgba(255,255,255,0.07)",
                                color: activeLayout === item.id ? "#0f172a" : "rgba(255,255,255,0.75)",
                                "&:hover": { bgcolor: activeLayout === item.id ? "#c9adff" : "rgba(255,255,255,0.16)" },
                              }}
                            />
                          ))}
                        </Stack>
                      </Stack>

                      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.5}>
                        <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>動態轉場</Typography>
                        <Stack direction="row" spacing={0.5}>
                          {(
                            [
                              { id: "fade", label: "柔和淡入" },
                              { id: "blackout", label: "黑幕轉場" },
                              { id: "kenburns", label: "緩慢推鏡" },
                            ] as const
                          ).map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { transition: item.id });
                              }}
                              sx={{
                                height: 24,
                                fontSize: 11,
                                fontWeight: "bold",
                                bgcolor: activeTransition === item.id ? "#38bdf8" : "rgba(255,255,255,0.07)",
                                color: activeTransition === item.id ? "#0f172a" : "rgba(255,255,255,0.75)",
                                "&:hover": { bgcolor: activeTransition === item.id ? "#7dd3fc" : "rgba(255,255,255,0.16)" },
                              }}
                            />
                          ))}
                        </Stack>
                      </Stack>

                      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.5}>
                        <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>氛圍濾鏡</Typography>
                        <Stack direction="row" spacing={0.5}>
                          {(
                            [
                              { id: "none", label: "原色" },
                              { id: "sepia", label: "泛黃回憶" },
                              { id: "crimson", label: "危機紅暈" },
                              { id: "midnight", label: "幽暗冷藍" },
                            ] as const
                          ).map((item) => (
                            <Chip
                              key={item.id}
                              size="small"
                              label={item.label}
                              onClick={() => {
                                playClickSound();
                                updateSlideField(activeSlide.id, { filter: item.id });
                              }}
                              sx={{
                                height: 24,
                                fontSize: 11,
                                fontWeight: "bold",
                                bgcolor: activeFilter === item.id ? "#fbbf24" : "rgba(255,255,255,0.07)",
                                color: activeFilter === item.id ? "#0f172a" : "rgba(255,255,255,0.75)",
                                "&:hover": { bgcolor: activeFilter === item.id ? "#fcd34d" : "rgba(255,255,255,0.16)" },
                              }}
                            />
                          ))}
                        </Stack>
                      </Stack>
                    </Stack>
                  </Box>

                  {/* Background image picker */}
                  <Stack
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    sx={{ p: 1.25, borderRadius: 3, bgcolor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
                  >
                    <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>場景背景圖</Typography>
                    <Stack direction="row" spacing={0.6}>
                      <Button
                        size="small"
                        startIcon={<ImageRoundedIcon sx={{ fontSize: 14 }} />}
                        onClick={() => handlePickGallery(activeSlide.id, "imageUrl")}
                        sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(187,153,255,0.18)", color: "#e9d5ff", px: 1.4, "&:hover": { bgcolor: "rgba(187,153,255,0.32)" } }}
                      >
                        圖庫
                      </Button>
                      <Button
                        size="small"
                        startIcon={<CloudUploadRoundedIcon sx={{ fontSize: 14 }} />}
                        onClick={() => bgFileInputRef.current?.click()}
                        sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.18)", color: "#fcd34d", px: 1.4, "&:hover": { bgcolor: "rgba(251,191,36,0.32)" } }}
                      >
                        上傳
                      </Button>
                      {activeSlide.imageUrl && (
                        <Button size="small" onClick={() => updateSlideField(activeSlide.id, { imageUrl: "" })} sx={{ borderRadius: 99, fontSize: 11, color: "#fda4af" }}>
                          移除
                        </Button>
                      )}
                    </Stack>
                  </Stack>

                  {/* Dual Portrait Controls for Visual Novel Layout */}
                  {activeLayout === "vn" && (
                    <Box sx={{ p: 1.25, borderRadius: 3, bgcolor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <Stack spacing={1.1}>
                        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.5}>
                          <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>雙人立繪與發話聚焦</Typography>
                          <Stack direction="row" spacing={0.4}>
                            {(
                              [
                                { id: "left", label: "左側發話" },
                                { id: "right", label: "右側發話" },
                                { id: "none", label: "同等高亮" },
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
                                  sx={{
                                    height: 22,
                                    fontSize: 10,
                                    fontWeight: "bold",
                                    bgcolor: cur ? "#34d399" : "rgba(255,255,255,0.07)",
                                    color: cur ? "#0f172a" : "rgba(255,255,255,0.7)",
                                    "&:hover": { bgcolor: cur ? "#6ee7b7" : "rgba(255,255,255,0.16)" },
                                  }}
                                />
                              );
                            })}
                          </Stack>
                        </Stack>

                        {/* Left & Right slot grid */}
                        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
                          {(
                            [
                              { sideLabel: "左側立繪", field: "leftPortraitUrl" as const, ref: leftPortraitInputRef, sideId: "left" as const },
                              { sideLabel: "右側立繪", field: "rightPortraitUrl" as const, ref: rightPortraitInputRef, sideId: "right" as const },
                            ] as const
                          ).map((slot) => {
                            const url = activeSlide[slot.field] || "";
                            return (
                              <Box key={slot.field} sx={{ p: 1, borderRadius: 2, bgcolor: "rgba(0,0,0,0.26)", border: "1px solid rgba(255,255,255,0.08)" }}>
                                <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.75}>
                                  <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "#e2e8f0" }}>{slot.sideLabel}</Typography>
                                  {url && (
                                    <Button
                                      size="small"
                                      onClick={() => updateSlideField(activeSlide.id, { [slot.field]: "" })}
                                      sx={{ minWidth: 0, p: 0, fontSize: 10, color: "#fda4af" }}
                                    >
                                      清除
                                    </Button>
                                  )}
                                </Stack>

                                <Stack direction="row" spacing={0.5} mb={0.75}>
                                  <Button
                                    size="small"
                                    fullWidth
                                    onClick={() => handlePickGallery(activeSlide.id, slot.field)}
                                    sx={{ borderRadius: 99, fontSize: 10, fontWeight: "bold", bgcolor: "rgba(56,189,248,0.18)", color: "#7dd3fc", "&:hover": { bgcolor: "rgba(56,189,248,0.3)" } }}
                                  >
                                    圖庫
                                  </Button>
                                  <Button
                                    size="small"
                                    fullWidth
                                    onClick={() => slot.ref.current?.click()}
                                    sx={{ borderRadius: 99, fontSize: 10, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.1)", color: "white", "&:hover": { bgcolor: "rgba(255,255,255,0.18)" } }}
                                  >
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
                                          [slot.field]: found.url,
                                          activeSpeakerSide: slot.sideId,
                                          title: activeSlide.title || found.name,
                                        });
                                      }
                                    }}
                                    className="w-full rounded-full bg-black/45 border border-white/15 px-2.5 py-1 text-[11px] font-bold text-sky-300 outline-none"
                                  >
                                    <option value="" className="bg-[#222639]">從場上選角...</option>
                                    {scenePortraits.map((p) => (
                                      <option key={p.id} value={p.id} className="bg-[#222639]">
                                        {p.name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </Box>
                            );
                          })}
                        </Box>
                      </Stack>
                    </Box>
                  )}
                </Stack>
              )}
            </Box>

            {/* Target audience & broadcast footer */}
            <Box
              sx={{
                pt: 1.05,
                borderTop: "1px solid rgba(255,255,255,0.08)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                flexWrap: "wrap",
                flexShrink: 0,
              }}
            >
              <Stack direction="row" alignItems="center" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ flex: 1, minWidth: 0 }}>
                <Chip
                  size="small"
                  label="全體"
                  onClick={() => {
                    playClickSound();
                    setTargetAll(true);
                  }}
                  sx={{
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: targetAll ? "rgba(52,211,153,0.22)" : "rgba(255,255,255,0.06)",
                    color: targetAll ? "#34d399" : "rgba(255,255,255,0.65)",
                    "&:hover": { bgcolor: "rgba(52,211,153,0.32)" },
                  }}
                />
                {partyPlayers.map((p) => {
                  const picked = !targetAll && selectedPlayerIds.includes(p.id);
                  return (
                    <Chip
                      key={p.id}
                      size="small"
                      icon={
                        <Checkbox
                          size="small"
                          checked={picked}
                          sx={{ p: 0, ml: 0.5, color: "rgba(255,255,255,0.4)", "&.Mui-checked": { color: "#bb99ff" } }}
                        />
                      }
                      label={p.name}
                      onClick={() => {
                        playClickSound();
                        setTargetAll(false);
                        setSelectedPlayerIds((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        );
                      }}
                      sx={{
                        fontSize: 11,
                        fontWeight: "bold",
                        bgcolor: picked ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.06)",
                        color: picked ? "#e9d5ff" : "rgba(255,255,255,0.7)",
                        "&:hover": { bgcolor: "rgba(187,153,255,0.3)" },
                      }}
                    />
                  );
                })}
              </Stack>

              <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0 }}>
                <Button
                  size="small"
                  startIcon={<PlayArrowRoundedIcon />}
                  onClick={() => {
                    if (activeChapter.slides[0]?.soundEffect !== "none") playSwitchSound();
                    setLiveChapter(activeChapter);
                    setActiveSlideIdx(0);
                    setIsLiveBroadcasting(false);
                    setIsPlayerLockedLive(false);
                    setViewMode("theater");
                  }}
                  sx={{
                    borderRadius: 99,
                    px: 2,
                    fontSize: 12,
                    fontWeight: "bold",
                    bgcolor: "rgba(255,255,255,0.1)",
                    color: "white",
                    "&:hover": { bgcolor: "rgba(255,255,255,0.2)" },
                  }}
                >
                  預覽
                </Button>
                <Button
                  size="small"
                  disabled={isSendingBroadcast}
                  startIcon={<CastConnectedRoundedIcon />}
                  onClick={() => handleBroadcastPresent(activeChapter)}
                  sx={{
                    borderRadius: 99,
                    px: 2.25,
                    fontSize: 12,
                    fontWeight: 900,
                    bgcolor: "#bb99ff",
                    color: "#0f172a",
                    "&:hover": { bgcolor: "#c9adff" },
                  }}
                >
                  {isSendingBroadcast ? "傳送中..." : "廣播"}
                </Button>
              </Stack>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}