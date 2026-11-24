import { useEffect, useState, useRef } from "react";
import OBR, { Player } from "@owlbear-rodeo/sdk";
import {
  Box,
  Stack,
  Typography,
  Button,
  IconButton,
  Chip,
  Checkbox,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import CastConnectedRoundedIcon from "@mui/icons-material/CastConnectedRounded";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import {
  SlideshowChapter,
  SlideEntry,
  SLIDESHOW_MODAL_ID,
  loadLocalChapters,
  saveLocalChapters,
  loadLiveSession,
  saveLiveSession,
  sendSlideshowBroadcast,
  subscribeSlideshowBroadcast,
  compressSlideImage,
} from "../helpers/slideshowStore";
import { playClickSound, playSwitchSound } from "../helpers/sound";

function createBlankSlide(): SlideEntry {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    imageUrl: "",
    title: "",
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

export function SlideshowModal() {
  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get("mode") || "auto";

  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [myPlayerId, setMyPlayerId] = useState<string>("");
  const [partyPlayers, setPartyPlayers] = useState<Player[]>([]);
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pageStripRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2200);
  };

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      const [r, pid, players] = await Promise.all([
        OBR.player.getRole(),
        OBR.player.getId(),
        OBR.party.getPlayers(),
      ]);
      if (!mounted) return;
      setRole(r);
      setMyPlayerId(pid);
      setPartyPlayers(players);

      const loaded = loadLocalChapters(r === "GM");
      setChapters(loaded);
      if (loaded.length > 0) setSelectedChapterId(loaded[0].id);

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
        if (loaded.length > 0) {
          setLiveChapter(loaded[0]);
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
        OBR.modal.close(SLIDESHOW_MODAL_ID).catch(() => {});
      }
    });

    return () => {
      mounted = false;
      unsubParty();
      unsubBroadcast();
    };
  }, [initialMode]);

  // Enable horizontal mouse wheel scrolling on the slide page strip
  useEffect(() => {
    const el = pageStripRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [viewMode, chapters.length]);

  const activeChapter =
    chapters.find((c) => c.id === selectedChapterId) || chapters[0] || null;

  const commitChapters = (next: SlideshowChapter[]) => {
    setChapters(next);
    saveLocalChapters(role === "GM", next);
  };

  const updateActiveChapter = (updater: (ch: SlideshowChapter) => SlideshowChapter) => {
    if (!activeChapter) return;
    const next = chapters.map((c) =>
      c.id === activeChapter.id ? { ...updater(c), updatedAt: Date.now() } : c
    );
    commitChapters(next);
  };

  const handleCreateChapter = () => {
    playClickSound();
    const created = createBlankChapter(chapters.length + 1);
    commitChapters([...chapters, created]);
    setSelectedChapterId(created.id);
    setActiveSlideIdx(0);
  };

  const handleDeleteChapter = (id: string) => {
    playClickSound();
    const next = chapters.filter((c) => c.id !== id);
    commitChapters(next);
    if (selectedChapterId === id) {
      setSelectedChapterId(next[0]?.id || "");
      setActiveSlideIdx(0);
    }
  };

  const handlePickOBRAsset = async (slideId: string) => {
    playClickSound();
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        const url = (assets[0] as any).image.url;
        updateActiveChapter((ch) => ({
          ...ch,
          slides: ch.slides.map((s) => (s.id === slideId ? { ...s, imageUrl: url } : s)),
        }));
      }
    } catch {
      // Cancelled asset picker
    }
  };

  const handleLocalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChapter) return;
    const curSlide = activeChapter.slides[activeSlideIdx];
    if (!curSlide) return;
    try {
      const compressed = await compressSlideImage(file, 1120, 0.8);
      updateActiveChapter((ch) => ({
        ...ch,
        slides: ch.slides.map((s) => (s.id === curSlide.id ? { ...s, imageUrl: compressed } : s)),
      }));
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

    const unlockedChapter: SlideshowChapter = { ...chapter, unlocked: true };
    commitChapters(chapters.map((c) => (c.id === chapter.id ? unlockedChapter : c)));

    saveLiveSession({
      chapter: unlockedChapter,
      slideIndex: 0,
      targetPlayerIds: targets,
      presenterId: myPlayerId,
    });

    setLiveChapter(unlockedChapter);
    setActiveSlideIdx(0);
    setIsLiveBroadcasting(true);
    setViewMode("theater");

    await sendSlideshowBroadcast({
      type: "SLIDESHOW_PRESENT",
      chapter: unlockedChapter,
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

  // SCHEME A: FULL-BLEED VISUAL NOVEL THEATER VIEW
  if (viewMode === "theater") {
    const viewingChapter = liveChapter || activeChapter;
    const currentSlide = viewingChapter?.slides[activeSlideIdx] || null;
    const canNavigate = role === "GM" || !isPlayerLockedLive;
    const hasSpeaker = Boolean(currentSlide?.title && currentSlide.title.trim());
    const hasCaption = Boolean(currentSlide?.caption && currentSlide.caption.trim());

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
        {/* Full-bleed artwork with soft blurred backdrop fill */}
        {currentSlide?.imageUrl ? (
          <>
            <img
              src={currentSlide.imageUrl}
              alt=""
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "blur(26px) brightness(0.45)",
                transform: "scale(1.08)",
                pointerEvents: "none",
              }}
            />
            <img
              key={currentSlide.id}
              src={currentSlide.imageUrl}
              alt={currentSlide.title || "劇情畫面"}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                pointerEvents: "none",
              }}
            />
          </>
        ) : (
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              background: "radial-gradient(circle at center, #252942 0%, #0e101c 100%)",
            }}
          />
        )}

        {/* Top floating translucent overlay bar */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 20,
            px: 2.5,
            py: 1.5,
            background: "linear-gradient(to bottom, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0) 100%)",
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 900, color: "rgba(255,255,255,0.85)", textShadow: "0 2px 6px rgba(0,0,0,0.8)" }} noWrap>
              {viewingChapter?.title || "劇情回顧"}
            </Typography>
            {isLiveBroadcasting && (
              <Chip
                size="small"
                label="播映中"
                sx={{ height: 20, bgcolor: "rgba(244,63,94,0.8)", color: "white", fontSize: 10, fontWeight: "bold" }}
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
                sx={{ borderRadius: 99, px: 1.75, py: 0.35, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(244,63,94,0.82)", color: "white", "&:hover": { bgcolor: "#e11d48" } }}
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
                sx={{ borderRadius: 99, px: 1.75, py: 0.35, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(0,0,0,0.55)", color: "white", border: "1px solid rgba(255,255,255,0.2)" }}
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

        {/* Minimal edge navigation arrows (hidden for players during live broadcast) */}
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
                  width: 36,
                  height: 36,
                  bgcolor: "rgba(0,0,0,0.45)",
                  color: "rgba(255,255,255,0.85)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  "&:hover": { bgcolor: "rgba(187,153,255,0.85)", color: "#0f172a" },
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
                  width: 36,
                  height: 36,
                  bgcolor: "rgba(0,0,0,0.45)",
                  color: "rgba(255,255,255,0.85)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  "&:hover": { bgcolor: "rgba(187,153,255,0.85)", color: "#0f172a" },
                }}
              >
                <ChevronRightRoundedIcon />
              </IconButton>
            )}
          </>
        )}

        {/* Empty state */}
        {!viewingChapter || !currentSlide ? (
          <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 14, color: "rgba(255,255,255,0.5)", fontWeight: "bold" }}>
              目前尚未解鎖任何劇情幻燈片
            </Typography>
          </Box>
        ) : (
          /* Bottom smooth black gradient caption & optional speaker nameplate */
          <Box
            sx={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 15,
              pt: hasCaption || hasSpeaker ? 9 : 4,
              pb: 2.5,
              px: 4,
              background:
                hasCaption || hasSpeaker
                  ? "linear-gradient(to top, rgba(8,10,18,0.96) 0%, rgba(8,10,18,0.82) 55%, rgba(8,10,18,0) 100%)"
                  : "linear-gradient(to top, rgba(8,10,18,0.65) 0%, rgba(8,10,18,0) 100%)",
            }}
          >
            <Box sx={{ maxWidth: 740, mx: "auto", pr: 6 }}>
              {hasSpeaker && (
                <Box
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    px: 1.75,
                    py: 0.4,
                    mb: 1,
                    borderRadius: 99,
                    bgcolor: "rgba(187,153,255,0.22)",
                    border: "1px solid rgba(187,153,255,0.55)",
                    backdropFilter: "blur(6px)",
                  }}
                >
                  <Typography sx={{ fontSize: 13, fontWeight: 900, color: "#e9d5ff", letterSpacing: 0.5 }}>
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
                    textShadow: "0 2px 10px rgba(0,0,0,0.9)",
                    maxHeight: 150,
                    overflowY: "auto",
                  }}
                >
                  {currentSlide.caption}
                </Typography>
              )}
            </Box>

            {/* Tiny page indicator pill at bottom-right */}
            <Box
              sx={{
                position: "absolute",
                right: 18,
                bottom: 16,
                px: 1.25,
                py: 0.3,
                borderRadius: 99,
                bgcolor: "rgba(0,0,0,0.55)",
                border: "1px solid rgba(255,255,255,0.15)",
              }}
            >
              <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: "rgba(255,255,255,0.8)" }}>
                {activeSlideIdx + 1} / {viewingChapter.slides.length}
              </Typography>
            </Box>
          </Box>
        )}
      </Box>
    );
  }

  // DM CHAPTER & SLIDE WORKSHOP VIEW (FIXED OVERFLOW FOR 10+ PAGES)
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
      <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleLocalUpload} />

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
        sx={{ px: 2.5, py: 1.5, bgcolor: "#25293e", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <TheatersRoundedIcon sx={{ color: "#bb99ff" }} />
          <Typography sx={{ fontSize: 16, fontWeight: 900 }}>劇情幻燈片工坊</Typography>
        </Stack>
        <IconButton
          size="small"
          onClick={() => OBR.modal.close(SLIDESHOW_MODAL_ID)}
          sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* minmax(0, 1fr) guarantees right column never overflows horizontally */}
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "210px minmax(0, 1fr)", overflow: "hidden" }}>
        {/* Left: Chapters */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            p: 1.5,
            gap: 1.25,
            bgcolor: "rgba(0,0,0,0.18)",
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
            sx={{ borderRadius: 99, bgcolor: "#bb99ff", color: "#0f172a", fontWeight: 900, fontSize: 12 }}
          >
            新增章節
          </Button>

          <Box sx={{ flex: 1, overflowY: "auto", pr: 0.5 }}>
            {chapters.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.4)", py: 6 }}>
                尚未建立章節
              </Typography>
            ) : (
              <Stack spacing={0.75}>
                {chapters.map((ch) => {
                  const selected = activeChapter?.id === ch.id;
                  return (
                    <Box
                      key={ch.id}
                      onClick={() => {
                        playClickSound();
                        setSelectedChapterId(ch.id);
                        setActiveSlideIdx(0);
                      }}
                      sx={{
                        p: 1.2,
                        borderRadius: 2.5,
                        cursor: "pointer",
                        bgcolor: selected ? "rgba(187,153,255,0.18)" : "rgba(255,255,255,0.04)",
                        border: selected ? "1px solid #bb99ff" : "1px solid transparent",
                      }}
                    >
                      <Stack direction="row" alignItems="center" justifyContent="space-between">
                        <Typography sx={{ fontSize: 13, fontWeight: "bold", color: "white" }} noWrap>
                          {ch.title}
                        </Typography>
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteChapter(ch.id);
                          }}
                          sx={{ p: 0.25, color: "rgba(255,255,255,0.4)", "&:hover": { color: "#f87171" } }}
                        >
                          <DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Stack>
                      <Typography sx={{ fontSize: 10, color: ch.unlocked ? "#34d399" : "#94a3b8", mt: 0.3 }}>
                        {ch.slides.length} 頁{ch.unlocked ? "・已解鎖" : ""}
                      </Typography>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Box>

        {/* Right: Active chapter editor constrained strictly within viewport */}
        {!activeChapter ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Typography sx={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
              請選擇或新增劇情章節
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, p: 2, gap: 1.25, overflow: "hidden" }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0, flexShrink: 0 }}>
              <input
                type="text"
                value={activeChapter.title}
                onChange={(e) => updateActiveChapter((ch) => ({ ...ch, title: e.target.value }))}
                placeholder="章節名稱"
                className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-sm font-black text-white outline-none focus:border-[#bb99ff]"
              />
              <Button
                size="small"
                startIcon={<AddRoundedIcon />}
                onClick={() => {
                  playClickSound();
                  const nextSlide = createBlankSlide();
                  updateActiveChapter((ch) => ({ ...ch, slides: [...ch.slides, nextSlide] }));
                  setActiveSlideIdx(activeChapter.slides.length);
                }}
                sx={{ borderRadius: 99, px: 2, bgcolor: "rgba(255,255,255,0.1)", color: "white", fontWeight: "bold", fontSize: 11, flexShrink: 0 }}
              >
                加一頁
              </Button>
            </Stack>

            {/* Constrained horizontal scrollable slide strip */}
            <Box
              ref={pageStripRef}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.75,
                overflowX: "auto",
                width: "100%",
                pb: 0.5,
                flexShrink: 0,
                "&::-webkit-scrollbar": { height: 4 },
                "&::-webkit-scrollbar-thumb": { bgcolor: "rgba(187,153,255,0.35)", borderRadius: 99 },
              }}
            >
              {activeChapter.slides.map((s, idx) => {
                const isCur = idx === activeSlideIdx;
                return (
                  <Chip
                    key={s.id}
                    size="small"
                    label={`P${idx + 1}${s.title ? `・${s.title.slice(0, 5)}` : ""}`}
                    onClick={() => {
                      playClickSound();
                      setActiveSlideIdx(idx);
                    }}
                    sx={{
                      flexShrink: 0,
                      fontWeight: "bold",
                      fontSize: 11,
                      bgcolor: isCur ? "#bb99ff" : "rgba(255,255,255,0.08)",
                      color: isCur ? "#0f172a" : "rgba(255,255,255,0.8)",
                    }}
                  />
                );
              })}
            </Box>

            {/* Active slide editor */}
            {activeSlide && (
              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  p: 1.5,
                  borderRadius: 3,
                  bgcolor: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <Stack spacing={1.25}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.75}>
                    <Stack direction="row" spacing={0.75}>
                      <Button
                        size="small"
                        startIcon={<ImageRoundedIcon />}
                        onClick={() => handlePickOBRAsset(activeSlide.id)}
                        sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(187,153,255,0.18)", color: "#bb99ff", px: 1.75 }}
                      >
                        圖庫選圖
                      </Button>
                      <Button
                        size="small"
                        startIcon={<CloudUploadRoundedIcon />}
                        onClick={() => fileInputRef.current?.click()}
                        sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(251,191,36,0.18)", color: "#fcd34d", px: 1.75 }}
                      >
                        本機上傳
                      </Button>
                      {activeSlide.imageUrl && (
                        <Button
                          size="small"
                          onClick={() =>
                            updateActiveChapter((ch) => ({
                              ...ch,
                              slides: ch.slides.map((s) =>
                                s.id === activeSlide.id ? { ...s, imageUrl: "" } : s
                              ),
                            }))
                          }
                          sx={{ borderRadius: 99, fontSize: 11, color: "#fda4af" }}
                        >
                          移除圖片
                        </Button>
                      )}
                    </Stack>

                    <Stack direction="row" spacing={0.5}>
                      <IconButton size="small" disabled={activeSlideIdx <= 0} onClick={() => handleMoveSlide(activeSlideIdx, -1)} sx={{ color: "white" }}>
                        <ArrowBackRoundedIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        disabled={activeSlideIdx >= activeChapter.slides.length - 1}
                        onClick={() => handleMoveSlide(activeSlideIdx, 1)}
                        sx={{ color: "white" }}
                      >
                        <ArrowForwardRoundedIcon fontSize="small" />
                      </IconButton>
                      {activeChapter.slides.length > 1 && (
                        <IconButton
                          size="small"
                          onClick={() => {
                            playClickSound();
                            const nextSlides = activeChapter.slides.filter((s) => s.id !== activeSlide.id);
                            updateActiveChapter((ch) => ({ ...ch, slides: nextSlides }));
                            setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
                          }}
                          sx={{ color: "#f87171" }}
                        >
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Stack>
                  </Stack>

                  {activeSlide.imageUrl && (
                    <Box sx={{ height: 145, borderRadius: 2.5, bgcolor: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                      <img src={activeSlide.imageUrl} alt="預覽" style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }} />
                    </Box>
                  )}

                  <input
                    type="text"
                    value={activeSlide.title || ""}
                    onChange={(e) =>
                      updateActiveChapter((ch) => ({
                        ...ch,
                        slides: ch.slides.map((s) =>
                          s.id === activeSlide.id ? { ...s, title: e.target.value } : s
                        ),
                      }))
                    }
                    placeholder="對話者名稱，選填；留空則以純場景旁白呈現"
                    className="w-full rounded-full bg-black/35 border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                  />

                  <textarea
                    value={activeSlide.caption}
                    onChange={(e) =>
                      updateActiveChapter((ch) => ({
                        ...ch,
                        slides: ch.slides.map((s) =>
                          s.id === activeSlide.id ? { ...s, caption: e.target.value } : s
                        ),
                      }))
                    }
                    placeholder="輸入對話內容或場景敘述..."
                    rows={4}
                    className="w-full rounded-2xl bg-black/35 border border-white/15 p-3 text-xs text-white outline-none resize-none focus:border-[#bb99ff] leading-relaxed"
                  />
                </Stack>
              </Box>
            )}

            {/* Target players & broadcast footer */}
            <Box
              sx={{
                pt: 1.25,
                borderTop: "1px solid rgba(255,255,255,0.08)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                flexWrap: "wrap",
                flexShrink: 0,
              }}
            >
              <Stack direction="row" alignItems="center" spacing={0.6} flexWrap="wrap" useFlexGap sx={{ flex: 1, minWidth: 0 }}>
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
                    color: targetAll ? "#34d399" : "rgba(255,255,255,0.6)",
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
                        color: picked ? "#e9d5ff" : "rgba(255,255,255,0.65)",
                      }}
                    />
                  );
                })}
              </Stack>

              <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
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
                  sx={{ borderRadius: 99, px: 2, fontSize: 12, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.1)", color: "white" }}
                >
                  預覽
                </Button>
                <Button
                  size="small"
                  startIcon={<CastConnectedRoundedIcon />}
                  onClick={() => handleBroadcastPresent(activeChapter)}
                  sx={{ borderRadius: 99, px: 2.25, fontSize: 12, fontWeight: 900, bgcolor: "#bb99ff", color: "#0f172a" }}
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