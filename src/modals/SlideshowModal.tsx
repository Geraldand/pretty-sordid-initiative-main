import { useEffect, useState, useRef } from "react";
import OBR, { isImage, Player } from "@owlbear-rodeo/sdk";
import { Box, Stack, Typography, Button, IconButton, Chip, Checkbox } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import CastConnectedRoundedIcon from "@mui/icons-material/CastConnectedRounded";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import FaceRetouchingNaturalRoundedIcon from "@mui/icons-material/FaceRetouchingNaturalRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import {
  SlideshowChapter,
  SlideEntry,
  SpeakerPosition,
  DEFAULT_SLIDE_CROP,
  SLIDESHOW_MODAL_ID,
  loadLocalChapters,
  saveLocalChapters,
  loadLiveSession,
  saveLiveSession,
  sendSlideshowBroadcast,
  subscribeSlideshowBroadcast,
  compressSlideImage,
} from "../helpers/slideshowStore";
import { SlideImageCropper } from "../components/SlideImageCropper";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound, playSwitchSound } from "../helpers/sound";

function createBlankSlide(): SlideEntry {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    imageUrl: "",
    bgCrop: { ...DEFAULT_SLIDE_CROP },
    title: "",
    speakerImageUrl: "",
    speakerPosition: "left",
    speakerCrop: { ...DEFAULT_SLIDE_CROP },
    caption: "",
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

  const [viewMode, setViewMode] = useState<"workshop" | "theater">(
    initialMode === "live" || initialMode === "replay" ? "theater" : "workshop"
  );
  const [liveChapter, setLiveChapter] = useState<SlideshowChapter | null>(null);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState<boolean>(false);
  const [isPlayerLockedLive, setIsPlayerLockedLive] = useState<boolean>(initialMode === "live");
  const [targetAll, setTargetAll] = useState<boolean>(true);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);
  const [confirmDeleteSlideId, setConfirmDeleteSlideId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const portraitFileInputRef = useRef<HTMLInputElement | null>(null);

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

      const loaded = loadLocalChapters(r === "GM");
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
        playSwitchSound();
        setLiveChapter(payload.chapter);
        setActiveSlideIdx(Number(payload.slideIndex) || 0);
        setViewMode("theater");
        setIsPlayerLockedLive(true);
      } else if (payload.type === "SLIDESHOW_SYNC_PAGE") {
        playSwitchSound();
        setActiveSlideIdx(Number(payload.slideIndex) || 0);
      } else if (payload.type === "SLIDESHOW_CLOSE") {
        setIsLiveBroadcasting(false);
        setIsPlayerLockedLive(false);
        // Players strictly close modal when live broadcast ends
        OBR.player.getRole().then((currentRole) => {
          if (currentRole === "GM") {
            setViewMode("workshop");
          } else {
            OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
          }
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
    saveLocalChapters(role === "GM", next);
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

  const handlePickGallery = async (slideId: string, field: "imageUrl" | "speakerImageUrl") => {
    playClickSound();
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        const cropField = field === "imageUrl" ? "bgCrop" : "speakerCrop";
        updateSlideField(slideId, {
          [field]: (assets[0] as any).image.url,
          [cropField]: { ...DEFAULT_SLIDE_CROP },
        });
      }
    } catch {
      // Cancelled asset picker
    }
  };

  const handleLocalUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "imageUrl" | "speakerImageUrl"
  ) => {
    const file = e.target.files?.[0];
    if (!file || !activeChapter) return;
    const curSlide = activeChapter.slides[activeSlideIdx];
    if (!curSlide) return;
    try {
      const maxDim = field === "speakerImageUrl" ? 640 : 1120;
      const compressed = await compressSlideImage(file, maxDim, 0.8);
      const cropField = field === "imageUrl" ? "bgCrop" : "speakerCrop";
      updateSlideField(curSlide.id, {
        [field]: compressed,
        [cropField]: { ...DEFAULT_SLIDE_CROP },
      });
    } catch {
      showToast("圖片壓縮失敗");
    } finally {
      e.target.value = "";
    }
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    if (!activeChapter) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= activeChapter.slides.length) return;
    playClickSound();
    const nextSlides = [...activeChapter.slides];
    const [moved] = nextSlides.splice(idx, 1);
    nextSlides.splice(targetIdx, 0, moved);
    updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
    setActiveSlideIdx(targetIdx);
  };

  const handleBroadcastPresent = async (chapter: SlideshowChapter) => {
    if (chapter.slides.length === 0) return;
    playSwitchSound();
    const targets = targetAll ? ["ALL"] : selectedPlayerIds;
    if (!targetAll && targets.length === 0) {
      showToast("請至少勾選一位目標玩家");
      return;
    }

    // Do not auto-unlock chapter on live broadcast; respect manual visibility toggle
    saveLiveSession({
      chapter,
      slideIndex: 0,
      targetPlayerIds: targets,
      presenterId: myPlayerId,
    });

    setLiveChapter(chapter);
    setActiveSlideIdx(0);
    setIsLiveBroadcasting(true);
    setViewMode("theater");

    await sendSlideshowBroadcast({
      type: "SLIDESHOW_PRESENT",
      chapter,
      slideIndex: 0,
      targetPlayerIds: targets,
    });
  };

  const handleStepTheaterSlide = async (delta: -1 | 1) => {
    const ch = liveChapter;
    if (!ch) return;
    if (role === "PLAYER" && isPlayerLockedLive) return;
    const nextIdx = Math.max(0, Math.min(ch.slides.length - 1, activeSlideIdx + delta));
    if (nextIdx === activeSlideIdx) return;
    playSwitchSound();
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

  // Strict guard: players always see theater/replay view and can never access editor
  if (role !== "GM" || viewMode === "theater") {
    const viewingChapter = liveChapter || (role === "GM" ? activeChapter : chapters[0] || null);
    const currentSlide = viewingChapter?.slides[activeSlideIdx] || null;
    const canNavigate = role === "GM" || !isPlayerLockedLive;
    const hasSpeakerName = Boolean(currentSlide?.title && currentSlide.title.trim());
    const hasCaption = Boolean(currentSlide?.caption && currentSlide.caption.trim());
    const speakerPos: SpeakerPosition = currentSlide?.speakerPosition || "left";
    const bgCrop = currentSlide?.bgCrop || DEFAULT_SLIDE_CROP;
    const spCrop = currentSlide?.speakerCrop || DEFAULT_SLIDE_CROP;

    const portraitAlign =
      speakerPos === "center"
        ? { left: "50%", transform: "translateX(-50%)" }
        : speakerPos === "right"
        ? { right: "6%" }
        : { left: "6%" };

    return (
      <Box
        sx={{
          position: "relative",
          width: "100vw",
          height: "100vh",
          bgcolor: "#0b0d17",
          color: "#f8fafc",
          overflow: "hidden",
          userSelect: "none",
        }}
      >
        {/* Full-bleed background with saved focal pan and zoom */}
        {currentSlide?.imageUrl ? (
          <Box key={`bg-${currentSlide.id}`} className="slide-fade-in" sx={{ position: "absolute", inset: 0, overflow: "hidden" }}>
            <img
              src={currentSlide.imageUrl}
              alt={currentSlide.title || "劇情畫面"}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: `${bgCrop.x}% ${bgCrop.y}%`,
                transform: `scale(${bgCrop.scale})`,
                transformOrigin: `${bgCrop.x}% ${bgCrop.y}%`,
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

        {/* Interactive novel speaker portrait with saved focal pan and zoom */}
        {currentSlide?.speakerImageUrl && (
          <Box
            key={`portrait-${currentSlide.id}-${speakerPos}`}
            sx={{
              position: "absolute",
              bottom: hasCaption || hasSpeakerName ? 115 : 24,
              zIndex: 12,
              maxWidth: "40%",
              height: "58%",
              display: "flex",
              alignItems: "flex-end",
              pointerEvents: "none",
              ...portraitAlign,
            }}
          >
            <img
              src={currentSlide.speakerImageUrl}
              alt={currentSlide.title || "對話者立繪"}
              className="portrait-rise-in"
              style={{
                maxHeight: "100%",
                maxWidth: "100%",
                objectFit: "contain",
                transform: `translate(${(50 - spCrop.x) * 0.6}%, ${(50 - spCrop.y) * 0.6}%) scale(${spCrop.scale})`,
                filter: "drop-shadow(0 12px 24px rgba(0,0,0,0.78))",
                borderRadius: 16,
              }}
            />
          </Box>
        )}

        {/* Top floating overlay controls */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 25,
            px: 2.5,
            py: 1.5,
            background: "linear-gradient(to bottom, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0) 100%)",
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 900, color: "rgba(255,255,255,0.88)", textShadow: "0 2px 6px rgba(0,0,0,0.8)" }} noWrap>
              {viewingChapter?.title || "劇情回顧"}
            </Typography>
            {isLiveBroadcasting && role === "GM" && (
              <Chip
                size="small"
                label="播映中"
                sx={{ height: 20, bgcolor: "rgba(244,63,94,0.82)", color: "white", fontSize: 10, fontWeight: "bold" }}
              />
            )}
          </Stack>

          <Stack direction="row" alignItems="center" spacing={1}>
            {role === "PLAYER" && !isPlayerLockedLive && chapters.length > 1 && (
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

        {/* Minimal edge arrows (hidden for players during live broadcast) */}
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
                  zIndex: 25,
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
                  zIndex: 25,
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

        {/* Bottom dark gradient caption box */}
        {!viewingChapter || !currentSlide ? (
          <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 14, color: "rgba(255,255,255,0.5)", fontWeight: "bold" }}>
              目前尚未有公開的劇情幻燈片
            </Typography>
          </Box>
        ) : (
          <Box
            key={`cap-${currentSlide.id}`}
            className="slide-fade-in"
            sx={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 18,
              pt: hasCaption || hasSpeakerName ? 8 : 3,
              pb: 2.5,
              px: 4,
              background:
                hasCaption || hasSpeakerName
                  ? "linear-gradient(to top, rgba(8,10,18,0.97) 0%, rgba(8,10,18,0.84) 58%, rgba(8,10,18,0) 100%)"
                  : "linear-gradient(to top, rgba(8,10,18,0.6) 0%, rgba(8,10,18,0) 100%)",
            }}
          >
            <Box sx={{ maxWidth: 760, mx: "auto", pr: role === "GM" ? 6 : 0 }}>
              {hasSpeakerName && (
                <Box
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    px: 1.75,
                    py: 0.35,
                    mb: 0.9,
                    borderRadius: 99,
                    bgcolor: "rgba(187,153,255,0.24)",
                    border: "1px solid rgba(187,153,255,0.6)",
                    backdropFilter: "blur(6px)",
                  }}
                >
                  <Typography sx={{ fontSize: 13, fontWeight: 900, color: "#f3e8ff" }}>
                    {currentSlide.title}
                  </Typography>
                </Box>
              )}

              {hasCaption && (
                <Typography
                  sx={{
                    fontSize: 16,
                    lineHeight: 1.75,
                    color: "#f8fafc",
                    fontWeight: 500,
                    whiteSpace: "pre-wrap",
                    textShadow: "0 2px 10px rgba(0,0,0,0.92)",
                    maxHeight: 145,
                    overflowY: "auto",
                  }}
                >
                  {currentSlide.caption}
                </Typography>
              )}
            </Box>

            {/* Show page counter exclusively to GM; hide from players by default */}
            {role === "GM" && (
              <Box
                sx={{
                  position: "absolute",
                  right: 18,
                  bottom: 16,
                  px: 1.25,
                  py: 0.3,
                  borderRadius: 99,
                  bgcolor: "rgba(0,0,0,0.58)",
                  border: "1px solid rgba(255,255,255,0.16)",
                }}
              >
                <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: "rgba(255,255,255,0.82)" }}>
                  {activeSlideIdx + 1} / {viewingChapter.slides.length}
                </Typography>
              </Box>
            )}
          </Box>
        )}
      </Box>
    );
  }

  // DM 3-COLUMN STORYBOARD WORKSHOP VIEW
  const activeSlide = activeChapter?.slides[activeSlideIdx] || null;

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
      <input ref={portraitFileInputRef} type="file" accept="image/*" hidden onChange={(e) => handleLocalUpload(e, "speakerImageUrl")} />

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
        sx={{ px: 2.5, py: 1.4, bgcolor: "#25293e", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <TheatersRoundedIcon sx={{ color: "#bb99ff" }} />
          <Typography sx={{ fontSize: 15, fontWeight: 900 }}>劇情幻燈片分鏡工坊</Typography>
        </Stack>
        <IconButton
          size="small"
          onClick={() => OBR.modal.close(SLIDESHOW_MODAL_ID)}
          sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "195px 185px minmax(0, 1fr)", overflow: "hidden" }}>
        {/* Column 1: Chapters with manual Public/Hidden visibility switch */}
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
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.25}>
                      <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "white", flex: 1 }} noWrap>
                        {ch.title}
                      </Typography>

                      <FloatingHoverCard
                        cardWidth={155}
                        content={ch.unlocked ? "目前對玩家公開，點擊改為隱藏" : "目前對玩家隱藏，點擊公開回顧"}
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

        {/* Column 2: Vertical Storyboard Thumbnails */}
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
                    const thumbCrop = s.bgCrop || DEFAULT_SLIDE_CROP;
                    return (
                      <Box
                        key={s.id}
                        onClick={() => {
                          playClickSound();
                          setActiveSlideIdx(idx);
                        }}
                        sx={{
                          p: 0.85,
                          borderRadius: 2.5,
                          cursor: "pointer",
                          bgcolor: isCur ? "rgba(187,153,255,0.18)" : "rgba(255,255,255,0.04)",
                          border: isCur ? "1.5px solid #bb99ff" : "1px solid rgba(255,255,255,0.06)",
                          "&:hover": { bgcolor: isCur ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.08)" },
                        }}
                      >
                        <Box
                          sx={{
                            height: 60,
                            borderRadius: 1.5,
                            bgcolor: "rgba(0,0,0,0.45)",
                            overflow: "hidden",
                            mb: 0.6,
                            position: "relative",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {s.imageUrl ? (
                            <img
                              src={s.imageUrl}
                              alt=""
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                objectPosition: `${thumbCrop.x}% ${thumbCrop.y}%`,
                              }}
                            />
                          ) : (
                            <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>純旁白</Typography>
                          )}
                          <Box sx={{ position: "absolute", top: 3, left: 4, px: 0.6, py: 0.1, borderRadius: 1, bgcolor: "rgba(0,0,0,0.7)", fontSize: 9, fontFamily: "monospace", fontWeight: "bold" }}>
                            #{idx + 1}
                          </Box>
                          {s.speakerImageUrl && (
                            <img
                              src={s.speakerImageUrl}
                              alt=""
                              style={{
                                position: "absolute",
                                bottom: 3,
                                right: 4,
                                width: 22,
                                height: 22,
                                borderRadius: "50%",
                                objectFit: "cover",
                                border: "1px solid #bb99ff",
                              }}
                            />
                          )}
                        </Box>

                        <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "white" }} noWrap>
                          {s.title || s.caption || "空白分鏡"}
                        </Typography>

                        <Stack direction="row" alignItems="center" justifyContent="space-between" mt={0.4}>
                          <Stack direction="row" spacing={0.2}>
                            <IconButton
                              size="small"
                              disabled={idx <= 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveSlide(idx, -1);
                              }}
                              sx={{ p: 0.2, color: "rgba(255,255,255,0.65)" }}
                            >
                              <ArrowUpwardRoundedIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                            <IconButton
                              size="small"
                              disabled={idx >= activeChapter.slides.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveSlide(idx, 1);
                              }}
                              sx={{ p: 0.2, color: "rgba(255,255,255,0.65)" }}
                            >
                              <ArrowDownwardRoundedIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateSlide(idx);
                              }}
                              sx={{ p: 0.2, color: "rgba(255,255,255,0.65)", "&:hover": { color: "#7dd3fc" } }}
                            >
                              <ContentCopyRoundedIcon sx={{ fontSize: 13 }} />
                            </IconButton>
                          </Stack>

                          {activeChapter.slides.length > 1 && (
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSlide(s.id, idx);
                              }}
                              sx={{
                                p: 0.2,
                                color: confirmingDel ? "#fbbf24" : "rgba(255,255,255,0.45)",
                                bgcolor: confirmingDel ? "rgba(251,191,36,0.22)" : "transparent",
                                "&:hover": { color: "#f87171" },
                              }}
                            >
                              <DeleteOutlineRoundedIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          )}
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

        {/* Column 3: Slide Editor with drag-and-zoom framing */}
        {!activeChapter || !activeSlide ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
              請於左側新增並選取章節
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, p: 1.75, gap: 1.25, overflow: "hidden" }}>
            <input
              type="text"
              value={activeChapter.title}
              onChange={(e) => updateActiveChapter((ch) => ({ ...ch, title: e.target.value }))}
              placeholder="章節名稱"
              className="w-full rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-sm font-black text-white outline-none focus:border-[#bb99ff] shrink-0"
            />

            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.5 }}>
              <Stack spacing={1.5}>
                {/* Background image + drag cropper */}
                <Box sx={{ p: 1.25, borderRadius: 3, bgcolor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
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

                  {activeSlide.imageUrl && (
                    <SlideImageCropper
                      src={activeSlide.imageUrl}
                      crop={activeSlide.bgCrop}
                      height={140}
                      fit="cover"
                      onChange={(nextCrop) => updateSlideField(activeSlide.id, { bgCrop: nextCrop })}
                    />
                  )}
                </Box>

                {/* Speaker nameplate + Portrait drag cropper + Position */}
                <Box sx={{ p: 1.25, borderRadius: 3, bgcolor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <Stack spacing={1}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.6}>
                      <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>對話者與立繪</Typography>
                      <Stack direction="row" spacing={0.5}>
                        <Button
                          size="small"
                          startIcon={<FaceRetouchingNaturalRoundedIcon sx={{ fontSize: 14 }} />}
                          onClick={() => handlePickGallery(activeSlide.id, "speakerImageUrl")}
                          sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(56,189,248,0.18)", color: "#7dd3fc", px: 1.4, "&:hover": { bgcolor: "rgba(56,189,248,0.32)" } }}
                        >
                          立繪圖庫
                        </Button>
                        <Button
                          size="small"
                          onClick={() => portraitFileInputRef.current?.click()}
                          sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.1)", color: "white", px: 1.25, "&:hover": { bgcolor: "rgba(255,255,255,0.18)" } }}
                        >
                          上傳立繪
                        </Button>
                        {activeSlide.speakerImageUrl && (
                          <Button size="small" onClick={() => updateSlideField(activeSlide.id, { speakerImageUrl: "" })} sx={{ borderRadius: 99, fontSize: 11, color: "#fda4af" }}>
                            清除
                          </Button>
                        )}
                      </Stack>
                    </Stack>

                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <input
                        type="text"
                        value={activeSlide.title || ""}
                        onChange={(e) => updateSlideField(activeSlide.id, { title: e.target.value })}
                        placeholder="對話者名稱，留空為純場景旁白"
                        className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                      />

                      {scenePortraits.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            const found = scenePortraits.find((p) => p.id === e.target.value);
                            if (found) {
                              playClickSound();
                              updateSlideField(activeSlide.id, {
                                speakerImageUrl: found.url,
                                speakerCrop: { ...DEFAULT_SLIDE_CROP },
                                title: activeSlide.title || found.name,
                              });
                            }
                          }}
                          className="w-28 rounded-full bg-black/40 border border-white/15 px-2.5 py-1.5 text-xs font-bold text-sky-300 outline-none"
                        >
                          <option value="" className="bg-[#222639]">從場上選角</option>
                          {scenePortraits.map((p) => (
                            <option key={p.id} value={p.id} className="bg-[#222639]">
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </Stack>

                    {activeSlide.speakerImageUrl && (
                      <Stack spacing={1}>
                        <SlideImageCropper
                          src={activeSlide.speakerImageUrl}
                          crop={activeSlide.speakerCrop}
                          height={115}
                          fit="contain"
                          onChange={(nextCrop) => updateSlideField(activeSlide.id, { speakerCrop: nextCrop })}
                        />
                        <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="flex-end">
                          <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.6)" }}>立繪站位</Typography>
                          {(
                            [
                              { id: "left", label: "左側" },
                              { id: "center", label: "中央" },
                              { id: "right", label: "右側" },
                            ] as const
                          ).map((pos) => {
                            const cur = (activeSlide.speakerPosition || "left") === pos.id;
                            return (
                              <Chip
                                key={pos.id}
                                size="small"
                                label={pos.label}
                                onClick={() => {
                                  playClickSound();
                                  updateSlideField(activeSlide.id, { speakerPosition: pos.id });
                                }}
                                sx={{
                                  height: 24,
                                  fontSize: 11,
                                  fontWeight: "bold",
                                  bgcolor: cur ? "#bb99ff" : "rgba(255,255,255,0.08)",
                                  color: cur ? "#0f172a" : "rgba(255,255,255,0.75)",
                                  "&:hover": { bgcolor: cur ? "#c9adff" : "rgba(255,255,255,0.16)" },
                                }}
                              />
                            );
                          })}
                        </Stack>
                      </Stack>
                    )}
                  </Stack>
                </Box>

                <textarea
                  value={activeSlide.caption}
                  onChange={(e) => updateSlideField(activeSlide.id, { caption: e.target.value })}
                  placeholder="輸入對話內容或場景敘述..."
                  rows={4}
                  className="w-full rounded-2xl bg-black/35 border border-white/15 p-3 text-xs text-white outline-none resize-none focus:border-[#bb99ff] leading-relaxed"
                />
              </Stack>
            </Box>

            {/* Target audience & broadcast footer */}
            <Box
              sx={{
                pt: 1.15,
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
                    playSwitchSound();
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
                  廣播
                </Button>
              </Stack>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}