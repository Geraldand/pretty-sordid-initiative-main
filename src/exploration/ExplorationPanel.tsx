import { useEffect, useState, useMemo } from "react";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import OBR, { Metadata } from "@owlbear-rodeo/sdk";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import { useTheme } from "@mui/material";
import LocalFireDepartmentRoundedIcon from "@mui/icons-material/LocalFireDepartmentRounded";
import TerrainRoundedIcon from "@mui/icons-material/TerrainRounded";
import MenuBookRoundedIcon from "@mui/icons-material/MenuBookRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import EventNoteRoundedIcon from "@mui/icons-material/EventNoteRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import {
  DEFAULT_COLLAB_STATE,
  ENV_RULE_PRESETS,
  EnvRuleGroup,
  TIME_PERIODS,
  WEATHER_OPTIONS,
  OfficialEnvPreset,
  RoomCollabState,
  SceneEnvRule,
  parseCollabState,
  saveCollabState,
  formatClock24,
  advanceCollabClock,
  openCenteredSubModal,
} from "../helpers/roomCollabStore";
import { advanceTimeOnAllTokenStatuses } from "../helpers/characterSheetBridge";
import {
  RULE_CATEGORIES,
  RULES_REFERENCE_DATA,
  RuleCategoryId,
} from "../helpers/rulesReferenceData";
import { TIME_MODAL_ID } from "../modals/TimeCommandModal";
import {
  SLIDESHOW_MODAL_ID,
  MAP_THEATER_MODAL_ID,
  loadChaptersFromIDB,
  subscribeSlideshowBroadcast,
  sendSlideshowBroadcast,
  openAdaptiveTheaterModal,
  openDirectorStudioModal,
} from "../helpers/slideshowStore";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { EnvIcon } from "../components/EnvIcon";
import { playClickSound, playHealingSound } from "../helpers/sound";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import TipsAndUpdatesRoundedIcon from "@mui/icons-material/TipsAndUpdatesRounded";
const ENV_GROUPS: EnvRuleGroup[] = [
  "光照與遮蔽",
  "地形與空間",
  "氣候與災害",
  "地城危害",
  "魔法領域",
];

type TimeQuickMode = "tenMin" | "short" | "long" | "custom";

export function ExplorationPanel({
  role,
}: {
  role: "GM" | "PLAYER";
  boundTokenId?: string | null;
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [subTab, setSubTab] = useState<"time" | "env" | "rules">("time");
  const [state, setState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [chapterCount, setChapterCount] = useState(0);

  const [timeMode, setTimeMode] = useState<TimeQuickMode>("short");
  const [customHours, setCustomHours] = useState<number>(2);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);

  // Rules reference dropdown, search, and accordion state
  const [ruleCategory, setRuleCategory] = useState<"all" | RuleCategoryId>("downtime_life");
  const [ruleMenuOpen, setRuleMenuOpen] = useState<boolean>(false);
  const [ruleSearch, setRuleSearch] = useState<string>("");
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>("dt-short-long-rest");

  useEffect(() => {
    const refreshChapters = () => {
      loadChaptersFromIDB(role === "GM").then((list) => setChapterCount(list.length));
    };
    refreshChapters();

    const unsubBroadcast = subscribeSlideshowBroadcast((payload) => {
      if (!payload || !payload.type) return;
      if (payload.type === "SLIDESHOW_SYNC_LIBRARY" && Array.isArray(payload.chapters)) {
        const publicCount = payload.chapters.filter((c: any) => c && c.unlocked).length;
        setChapterCount(publicCount);
      } else if (payload.type === "SLIDESHOW_PRESENT") {
        window.setTimeout(refreshChapters, 220);
      }
    });

    const onWindowFocus = () => refreshChapters();
    window.addEventListener("focus", onWindowFocus);

    const applyRoom = (meta: Metadata) => setState(parseCollabState(meta));
    OBR.room.getMetadata().then(applyRoom);
    const unsubRoom = OBR.room.onMetadataChange(applyRoom);

    return () => {
      unsubBroadcast();
      window.removeEventListener("focus", onWindowFocus);
      unsubRoom();
    };
  }, [role]);

  const commit = async (next: RoomCollabState) => {
    setState(next);
    await saveCollabState(next);
  };

  const addedMinutes =
    timeMode === "tenMin"
      ? 10
      : timeMode === "short"
      ? 60
      : timeMode === "long"
      ? 480
      : customHours * 60;

  const timePreview = useMemo(
    () => advanceCollabClock(state, addedMinutes),
    [state, addedMinutes]
  );

  const handleAdvanceTime = async () => {
    if (role !== "GM" || isExecuting) return;
    if (timeMode === "short" || timeMode === "long") {
      playHealingSound();
    } else {
      playClickSound();
    }
    setIsExecuting(true);

    try {
      const { nextState, expiredTimers, reachedDeadlines } = advanceCollabClock(
        state,
        addedMinutes
      );
      await commit(nextState);
      const expiredStatuses = await advanceTimeOnAllTokenStatuses(addedMinutes);

      const modeLabel =
        timeMode === "tenMin"
          ? "已推進 10 分鐘"
          : timeMode === "short"
          ? "短休完成，時間流逝 1 小時"
          : timeMode === "long"
          ? "長休完成，時間流逝 8 小時"
          : `已推進 ${customHours} 小時`;

      if (timeMode === "short" || timeMode === "long") {
        sendSlideshowBroadcast({
          type: "REST_TIME_SOUND",
          label: modeLabel,
        }).catch(() => {});
      }

      const notices = [...expiredTimers, ...expiredStatuses];
      if (reachedDeadlines.length > 0) {
        OBR.notification
          .show(`${modeLabel}，期限抵達：${reachedDeadlines.join("、")}`, "WARNING")
          .catch(() => {});
      } else if (notices.length > 0) {
        OBR.notification
          .show(`${modeLabel}，時效結束：${notices.join("、")}`, "INFO")
          .catch(() => {});
      } else {
        OBR.notification.show(modeLabel, "SUCCESS").catch(() => {});
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const toggleEnvPreset = (preset: OfficialEnvPreset) => {
    if (role !== "GM") return;
    playClickSound();
    const exists = state.envRules.some((r) => r.id === preset.id || r.label === preset.label);
    const nextRules: SceneEnvRule[] = exists
      ? state.envRules.filter((r) => r.id !== preset.id && r.label !== preset.label)
      : [
          ...state.envRules,
          {
            id: preset.id,
            iconKey: preset.iconKey,
            label: preset.label,
            detail: preset.detail,
            tone: preset.tone,
          },
        ];
    commit({ ...state, envRules: nextRules });
  };

  const filteredRules = useMemo(() => {
    const kw = ruleSearch.trim().toLowerCase();
    return RULES_REFERENCE_DATA.filter((entry) => {
      if (!kw && ruleCategory !== "all" && entry.category !== ruleCategory) return false;
      if (!kw) return true;
      const inBullets = (entry.bullets || []).some((b) => b.toLowerCase().includes(kw));
      const inTable = (entry.table?.rows || []).some((row) =>
        row.some((cell) => cell.toLowerCase().includes(kw))
      );
      const inDm =
        role === "GM" && (entry.dmGuide || []).some((g) => g.toLowerCase().includes(kw));
      return (
        entry.title.toLowerCase().includes(kw) ||
        entry.tag.toLowerCase().includes(kw) ||
        entry.summary.toLowerCase().includes(kw) ||
        (entry.playerUse || "").toLowerCase().includes(kw) ||
        inBullets ||
        inTable ||
        inDm
      );
    });
  }, [ruleCategory, ruleSearch, role]);

  const currentPeriod = TIME_PERIODS[state.timeIndex] || TIME_PERIODS[0];
  const targetPeriod = TIME_PERIODS[timePreview.nextState.timeIndex] || TIME_PERIODS[0];
  const currentClock = formatClock24(state.minuteOfDay);
  const targetClock = formatClock24(timePreview.nextState.minuteOfDay);

  const cardSurface = isDark ? "rgba(0,0,0,0.24)" : "rgba(15,23,42,0.06)";
  const borderCol = isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.12)";
  const mutedText = isDark ? "rgba(255,255,255,0.62)" : "rgba(15,23,42,0.62)";

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden", px: 1.5, pb: 1.5 }}>
      {/* Top shortcut rows: full-width time bar + dual equal-width theater entries for GM */}
      <Stack spacing={0.75} mb={1} sx={{ flexShrink: 0 }}>
        <Stack direction="row" spacing={0.75}>
          <Box
            onClick={() => {
              playClickSound();
              openCenteredSubModal(TIME_MODAL_ID, "time=true", 700, 560);
            }}
            sx={{
              flex: 1,
              minWidth: 0,
              px: 1.25,
              py: 0.75,
              borderRadius: 2.5,
              background: currentPeriod.cardGradient,
              border: "1px solid rgba(255,255,255,0.16)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 0.6,
              "&:hover": { filter: "brightness(1.12)" },
            }}
          >
            <Stack direction="row" alignItems="center" spacing={0.6} sx={{ minWidth: 0 }}>
              <AccessTimeRoundedIcon sx={{ fontSize: 15, color: currentPeriod.accent, flexShrink: 0 }} />
              <Typography sx={{ fontSize: 11.5, fontWeight: 900, color: "white" }} noWrap>
                第 {state.day} 天・{currentPeriod.label} {currentClock}・{WEATHER_OPTIONS[state.weatherIndex]}
              </Typography>
            </Stack>
          </Box>

          {role !== "GM" && (
            <Button
              size="small"
              startIcon={<TheatersRoundedIcon sx={{ fontSize: 15 }} />}
              onClick={() => {
                playClickSound();
                openAdaptiveTheaterModal(SLIDESHOW_MODAL_ID, "slideshow=true&mode=replay");
              }}
              sx={{
                borderRadius: 2.5,
                px: 1.25,
                fontSize: 11,
                fontWeight: 900,
                bgcolor: "rgba(187,153,255,0.22)",
                color: "#e9d5ff",
                border: "1px solid rgba(187,153,255,0.42)",
                whiteSpace: "nowrap",
                flexShrink: 0,
                "&:hover": { bgcolor: "rgba(187,153,255,0.36)" },
              }}
            >
              回顧 {chapterCount}
            </Button>
          )}
        </Stack>

        {role === "GM" && (
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.75 }}>
            <FloatingHoverCard content="以即時戰場地圖進行過場演出、錄製角色走位與互動特效" cardWidth={205}>
              <Button
                fullWidth
                size="small"
                startIcon={<MapRoundedIcon sx={{ fontSize: 15 }} />}
                onClick={() => {
                  playClickSound();
                  openDirectorStudioModal(MAP_THEATER_MODAL_ID, "maptheater=true&role=gm");
                }}
                sx={{
                  borderRadius: 2.5,
                  py: 0.6,
                  fontSize: 11.5,
                  fontWeight: 900,
                  bgcolor: "rgba(52,211,153,0.18)",
                  color: "#6ee7b7",
                  border: "1px solid rgba(52,211,153,0.42)",
                  whiteSpace: "nowrap",
                  "&:hover": { bgcolor: "rgba(52,211,153,0.32)" },
                }}
              >
                地圖過場劇院
              </Button>
            </FloatingHoverCard>

            <FloatingHoverCard content="編輯與廣播視覺小說、電影幕與實體文書分鏡" cardWidth={195}>
              <Button
                fullWidth
                size="small"
                startIcon={<TheatersRoundedIcon sx={{ fontSize: 15 }} />}
                onClick={() => {
                  playClickSound();
                  openDirectorStudioModal(SLIDESHOW_MODAL_ID, "slideshow=true&mode=workshop");
                }}
                sx={{
                  borderRadius: 2.5,
                  py: 0.6,
                  fontSize: 11.5,
                  fontWeight: 900,
                  bgcolor: "rgba(187,153,255,0.2)",
                  color: "#e9d5ff",
                  border: "1px solid rgba(187,153,255,0.42)",
                  whiteSpace: "nowrap",
                  "&:hover": { bgcolor: "rgba(187,153,255,0.34)" },
                }}
              >
                幻燈片工坊
              </Button>
            </FloatingHoverCard>
          </Box>
        )}
      </Stack>

      {/* Clean 3-tab switcher */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 0.45,
          p: 0.4,
          mb: 1.15,
          borderRadius: 99,
          bgcolor: isDark ? "rgba(0,0,0,0.3)" : "rgba(15,23,42,0.08)",
          border: `1px solid ${borderCol}`,
          flexShrink: 0,
        }}
      >
        {[
          { id: "time", label: "時間休整", icon: <LocalFireDepartmentRoundedIcon sx={{ fontSize: 13 }} /> },
          { id: "env", label: `環境 (${state.envRules.length})`, icon: <TerrainRoundedIcon sx={{ fontSize: 13 }} /> },
          { id: "rules", label: "規則速查", icon: <MenuBookRoundedIcon sx={{ fontSize: 13 }} /> },
        ].map((t) => {
          const active = subTab === t.id;
          return (
            <Button
              key={t.id}
              size="small"
              onClick={() => {
                playClickSound();
                setSubTab(t.id as "time" | "env" | "rules");
              }}
              startIcon={t.icon}
              sx={{
                minWidth: 0,
                borderRadius: 99,
                fontSize: 11,
                fontWeight: "bold",
                py: 0.45,
                px: 0.5,
                whiteSpace: "nowrap",
                bgcolor: active ? "#bb99ff" : "transparent",
                color: active ? "#0f172a" : isDark ? "rgba(255,255,255,0.72)" : "rgba(15,23,42,0.72)",
                "&:hover": {
                  bgcolor: active ? "#c9adff" : "rgba(255,255,255,0.08)",
                  color: active ? "#0f172a" : undefined,
                },
              }}
            >
              {t.label}
            </Button>
          );
        })}
      </Box>

      {/* Tab Body */}
      <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
        {/* TAB 1: Minimal Time Advance + Visual Active Timers */}
        {subTab === "time" && (
          <Stack spacing={1.25}>
            {/* Quick time buttons */}
            <Box
              sx={{
                p: 1.25,
                borderRadius: 3,
                bgcolor: cardSurface,
                border: `1px solid ${borderCol}`,
              }}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 0.5,
                  mb: 1,
                }}
              >
                {(
                  [
                    { id: "tenMin", label: "+10分", color: "#fbbf24" },
                    { id: "short", label: "短休 1時", color: "#34d399" },
                    { id: "long", label: "長休 8時", color: "#38bdf8" },
                    { id: "custom", label: "自訂", color: "#bb99ff" },
                  ] as const
                ).map((opt) => {
                  const active = timeMode === opt.id;
                  return (
                    <Button
                      key={opt.id}
                      size="small"
                      onClick={() => {
                        playClickSound();
                        setTimeMode(opt.id);
                      }}
                      sx={{
                        minWidth: 0,
                        py: 0.5,
                        px: 0.35,
                        borderRadius: 2,
                        fontSize: 11,
                        fontWeight: 900,
                        whiteSpace: "nowrap",
                        bgcolor: active ? opt.color : isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.07)",
                        color: active ? "#0f172a" : isDark ? "rgba(255,255,255,0.78)" : "#334155",
                        "&:hover": { bgcolor: active ? opt.color : "rgba(255,255,255,0.14)" },
                      }}
                    >
                      {opt.label}
                    </Button>
                  );
                })}
              </Box>

              {timeMode === "custom" && (
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{ px: 1.25, py: 0.6, mb: 1, borderRadius: 2, bgcolor: "rgba(0,0,0,0.22)" }}
                >
                  <Typography sx={{ fontSize: 11, fontWeight: "bold", color: mutedText }}>
                    推進時長
                  </Typography>
                  <Stack direction="row" alignItems="center" spacing={0.75}>
                    <Button
                      size="small"
                      onClick={() => {
                        playClickSound();
                        setCustomHours((h) => Math.max(1, h - 1));
                      }}
                      sx={{ minWidth: 26, p: 0, borderRadius: 99, bgcolor: "rgba(255,255,255,0.08)", color: "white" }}
                    >
                      -
                    </Button>
                    <Typography sx={{ fontSize: 13, fontWeight: 900, fontFamily: "monospace", minWidth: 46, textAlign: "center", color: "#e9d5ff" }}>
                      {customHours} 小時
                    </Typography>
                    <Button
                      size="small"
                      onClick={() => {
                        playClickSound();
                        setCustomHours((h) => Math.min(24, h + 1));
                      }}
                      sx={{ minWidth: 26, p: 0, borderRadius: 99, bgcolor: "rgba(255,255,255,0.08)", color: "white" }}
                    >
                      +
                    </Button>
                  </Stack>
                </Stack>
              )}

              {/* Compact clock transition strip */}
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{
                  px: 1.35,
                  py: 0.85,
                  borderRadius: 2,
                  bgcolor: isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.05)",
                }}
              >
                <Typography sx={{ fontSize: 12, fontWeight: 900, fontFamily: "monospace" }}>
                  第 {state.day} 天 {currentClock}
                </Typography>
                <ArrowForwardRoundedIcon sx={{ fontSize: 16, color: "#bb99ff" }} />
                <Typography sx={{ fontSize: 12, fontWeight: 900, fontFamily: "monospace", color: targetPeriod.accent }}>
                  第 {timePreview.nextState.day} 天 {targetPeriod.label} {targetClock}
                </Typography>
              </Stack>

              {role === "GM" && (
                <Button
                  fullWidth
                  size="small"
                  disabled={isExecuting}
                  onClick={handleAdvanceTime}
                  sx={{
                    mt: 1,
                    borderRadius: 99,
                    py: 0.75,
                    fontSize: 12,
                    fontWeight: 900,
                    bgcolor:
                      timeMode === "long"
                        ? "#38bdf8"
                        : timeMode === "short"
                        ? "#34d399"
                        : timeMode === "tenMin"
                        ? "#fbbf24"
                        : "#bb99ff",
                    color: "#0f172a",
                    "&:hover": { filter: "brightness(1.08)" },
                  }}
                >
                  {timeMode === "tenMin"
                    ? "推進 10 分鐘"
                    : timeMode === "short"
                    ? "完成短休・推進 1 小時"
                    : timeMode === "long"
                    ? "完成長休・推進 8 小時"
                    : `推進 ${customHours} 小時`}
                </Button>
              )}

        
            </Box>

            {/* Dual-color visual timers and deadlines overview */}
            <Box
              sx={{
                p: 1.25,
                borderRadius: 3,
                bgcolor: cardSurface,
                border: `1px solid ${borderCol}`,
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                <Typography sx={{ fontSize: 11.5, fontWeight: 900, color: mutedText }}>
                  進行中計時與倒數
                </Typography>
                <Button
                  size="small"
                  endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 12 }} />}
                  onClick={() => {
                    playClickSound();
                    openCenteredSubModal(TIME_MODAL_ID, "time=true", 700, 560);
                  }}
                  sx={{
                    minWidth: 0,
                    px: 1,
                    py: 0.2,
                    borderRadius: 99,
                    fontSize: 10.5,
                    fontWeight: "bold",
                    color: "#bb99ff",
                    "&:hover": { bgcolor: "rgba(187,153,255,0.14)" },
                  }}
                >
                  {role === "GM" ? "管理計時" : "詳情"}
                </Button>
              </Stack>

              {state.deadlines.length === 0 && state.timers.length === 0 ? (
                <Typography sx={{ fontSize: 11.5, color: mutedText, textAlign: "center", py: 2 }}>
                  目前沒有進行中的火把計時或劇情倒數
                </Typography>
              ) : (
                <Stack spacing={0.85}>
                  {/* Day-based deadlines in rose */}
                  {state.deadlines.map((d) => {
                    const done = d.remainingDays <= 0;
                    const pct = d.maxDays > 0 ? Math.min(100, (d.remainingDays / d.maxDays) * 100) : 0;
                    return (
                      <Box
                        key={`dl-${d.id}`}
                        sx={{
                          p: 1,
                          borderRadius: 2,
                          bgcolor: done ? "rgba(244,63,94,0.16)" : "rgba(244,63,94,0.07)",
                          border: `1px solid ${done ? "#f43f5e" : "rgba(251,113,133,0.28)"}`,
                        }}
                      >
                        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.45}>
                          <Stack direction="row" alignItems="center" spacing={0.6} sx={{ minWidth: 0 }}>
                            <EventNoteRoundedIcon sx={{ fontSize: 14, color: "#fb7185", flexShrink: 0 }} />
                            <Typography sx={{ fontSize: 12, fontWeight: "bold" }} noWrap>
                              {d.title}
                            </Typography>
                          </Stack>
                          <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: 900, color: "#fb7185", flexShrink: 0 }}>
                            {done ? "期限抵達" : `剩 ${d.remainingDays} 天`}
                          </Typography>
                        </Stack>
                        <Box sx={{ width: "100%", height: 4, borderRadius: 99, bgcolor: "rgba(0,0,0,0.35)", overflow: "hidden" }}>
                          <Box sx={{ width: `${pct}%`, height: "100%", bgcolor: d.color || "#fb7185", transition: "width 0.3s" }} />
                        </Box>
                      </Box>
                    );
                  })}

                  {/* Minute-based timers in violet */}
                  {state.timers.map((t) => {
                    const done = t.remainingMin <= 0;
                    const pct = t.maxMin > 0 ? Math.min(100, (t.remainingMin / t.maxMin) * 100) : 0;
                    return (
                      <Box
                        key={`tm-${t.id}`}
                        sx={{
                          p: 1,
                          borderRadius: 2,
                          bgcolor: done ? "rgba(244,63,94,0.14)" : "rgba(187,153,255,0.08)",
                          border: `1px solid ${done ? "#f43f5e" : "rgba(187,153,255,0.28)"}`,
                        }}
                      >
                        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.45}>
                          <Stack direction="row" alignItems="center" spacing={0.6} sx={{ minWidth: 0 }}>
                            <AccessTimeRoundedIcon sx={{ fontSize: 14, color: done ? "#fb7185" : "#bb99ff", flexShrink: 0 }} />
                            <Typography sx={{ fontSize: 12, fontWeight: "bold" }} noWrap>
                              {t.name}
                            </Typography>
                          </Stack>
                          <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: 900, color: done ? "#fb7185" : "#bb99ff", flexShrink: 0 }}>
                            {done ? "已結束" : `剩 ${t.remainingMin} 分`}
                          </Typography>
                        </Stack>
                        <Box sx={{ width: "100%", height: 4, borderRadius: 99, bgcolor: "rgba(0,0,0,0.35)", overflow: "hidden" }}>
                          <Box sx={{ width: `${pct}%`, height: "100%", bgcolor: done ? "#f43f5e" : "#bb99ff", transition: "width 0.3s" }} />
                        </Box>
                      </Box>
                    );
                  })}
                </Stack>
              )}
            </Box>
          </Stack>
        )}

        {/* TAB 2: 24 Official D&D 2024 Scene Environment Rules */}
        {subTab === "env" && (
          <Stack spacing={1.4}>
            {role === "GM" && state.envRules.length > 0 && (
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                spacing={1}
                sx={{ px: 0.5 }}
              >
                <Typography
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 11,
                    color: mutedText,
                    fontWeight: "bold",
                    lineHeight: 1.45,
                  }}
                >
                  作用中環境：{state.envRules.map((r) => r.label).join("、")}
                </Typography>
                <Button
                  size="small"
                  onClick={() => {
                    playClickSound();
                    commit({ ...state, envRules: [] });
                  }}
                  sx={{
                    borderRadius: 99,
                    fontSize: 10,
                    fontWeight: "bold",
                    px: 1.4,
                    py: 0.35,
                    minWidth: 0,
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    bgcolor: "rgba(244,63,94,0.18)",
                    color: "#fda4af",
                    "&:hover": { bgcolor: "rgba(244,63,94,0.34)" },
                  }}
                >
                  清除全部
                </Button>
              </Stack>
            )}

            {ENV_GROUPS.map((groupName) => {
              const items = ENV_RULE_PRESETS.filter((p) => p.group === groupName);
              return (
                <Box key={groupName}>
                  <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8", mb: 0.7, px: 0.25 }}>
                    {groupName}
                  </Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 0.7 }}>
                    {items.map((preset) => {
                      const active = state.envRules.some(
                        (r) => r.id === preset.id || r.label === preset.label
                      );
                      const color =
                        preset.tone === "danger"
                          ? "#fb7185"
                          : preset.tone === "warn"
                          ? "#fbbf24"
                          : preset.tone === "buff"
                          ? "#34d399"
                          : "#38bdf8";

                      return (
                        <FloatingHoverCard
                          key={preset.id}
                          cardWidth={210}
                          content={
                            <Box>
                              <Typography sx={{ fontSize: 12, fontWeight: 900, color }}>
                                {preset.label}
                              </Typography>
                              <Typography sx={{ fontSize: 11, color: "#cbd5e1", mt: 0.3 }}>
                                {preset.detail}
                              </Typography>
                            </Box>
                          }
                        >
                          <Box
                            onClick={() => toggleEnvPreset(preset)}
                            sx={{
                              width: "100%",
                              py: 0.85,
                              px: 0.35,
                              borderRadius: 2.5,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 0.35,
                              cursor: role === "GM" ? "pointer" : "default",
                              bgcolor: active ? `${color}26` : cardSurface,
                              border: active ? `1.5px solid ${color}` : `1px solid ${borderCol}`,
                              color: active ? color : mutedText,
                              boxShadow: active ? `0 0 10px ${color}3d` : "none",
                              transition: "all 0.14s",
                              "&:hover":
                                role === "GM"
                                  ? {
                                      bgcolor: active ? `${color}38` : "rgba(255,255,255,0.09)",
                                      borderColor: active ? color : "rgba(255,255,255,0.24)",
                                    }
                                  : {},
                            }}
                          >
                            <EnvIcon iconKey={preset.iconKey} size={17} />
                            <Typography sx={{ fontSize: 10, fontWeight: "bold", color: active ? color : undefined }} noWrap>
                              {preset.label.slice(0, 4)}
                            </Typography>
                          </Box>
                        </FloatingHoverCard>
                      );
                    })}
                  </Box>
                </Box>
              );
            })}
          </Stack>
        )}

        {/* TAB 3: Comprehensive 2024 Rules Reference and DM Practical Guide */}
        {subTab === "rules" && (
          <Stack spacing={1}>
            {/* Category frosted dropdown selector */}
            <Box sx={{ position: "relative" }}>
              {(() => {
                const activeCat = RULE_CATEGORIES.find((c) => c.id === ruleCategory);
                const activeColor = activeCat?.color || "#bb99ff";
                return (
                  <>
                    <Button
                      fullWidth
                      size="small"
                      onClick={() => {
                        playClickSound();
                        setRuleMenuOpen((p) => !p);
                      }}
                      endIcon={
                        <KeyboardArrowDownRoundedIcon
                          sx={{
                            fontSize: 18,
                            transform: ruleMenuOpen ? "rotate(180deg)" : "none",
                            transition: "transform 0.16s",
                          }}
                        />
                      }
                      sx={{
                        justifyContent: "space-between",
                        px: 1.5,
                        py: 0.75,
                        borderRadius: 2.5,
                        bgcolor: cardSurface,
                        border: `1px solid ${activeColor}66`,
                        color: isDark ? "white" : "#0f172a",
                        textTransform: "none",
                        "&:hover": { bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)" },
                      }}
                    >
                      <Stack direction="row" alignItems="center" spacing={0.85} sx={{ minWidth: 0 }}>
                        <Box
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            bgcolor: activeColor,
                            flexShrink: 0,
                          }}
                        />
                        <Typography sx={{ fontSize: 12, fontWeight: 900 }} noWrap>
                          {activeCat ? activeCat.label : `全部分類（${RULES_REFERENCE_DATA.length} 條）`}
                        </Typography>
                      </Stack>
                    </Button>

                    {ruleMenuOpen && (
                      <Box
                        sx={{
                          position: "absolute",
                          top: "calc(100% + 6px)",
                          left: 0,
                          right: 0,
                          zIndex: 50,
                          p: 0.65,
                          borderRadius: 2.5,
                          bgcolor: isDark ? "rgba(24,28,45,0.97)" : "#ffffff",
                          backdropFilter: "blur(12px)",
                          border: `1px solid ${borderCol}`,
                          boxShadow: "0 16px 36px rgba(0,0,0,0.55)",
                          maxHeight: 280,
                          overflowY: "auto",
                        }}
                      >
                        <Stack spacing={0.35}>
                          <Box
                            onClick={() => {
                              playClickSound();
                              setRuleCategory("all");
                              setRuleMenuOpen(false);
                            }}
                            sx={{
                              px: 1.2,
                              py: 0.7,
                              borderRadius: 2,
                              cursor: "pointer",
                              bgcolor: ruleCategory === "all" ? "rgba(187,153,255,0.2)" : "transparent",
                              "&:hover": { bgcolor: "rgba(187,153,255,0.14)" },
                            }}
                          >
                            <Typography sx={{ fontSize: 12, fontWeight: 900, color: "#bb99ff" }}>
                              全部分類（{RULES_REFERENCE_DATA.length} 條）
                            </Typography>
                          </Box>

                          {RULE_CATEGORIES.map((cat) => {
                            const selected = ruleCategory === cat.id;
                            const count = RULES_REFERENCE_DATA.filter((r) => r.category === cat.id).length;
                            return (
                              <Box
                                key={cat.id}
                                onClick={() => {
                                  playClickSound();
                                  setRuleCategory(cat.id);
                                  setRuleMenuOpen(false);
                                }}
                                sx={{
                                  px: 1.2,
                                  py: 0.7,
                                  borderRadius: 2,
                                  cursor: "pointer",
                                  bgcolor: selected ? `${cat.color}22` : "transparent",
                                  border: selected ? `1px solid ${cat.color}66` : "1px solid transparent",
                                  "&:hover": { bgcolor: `${cat.color}18` },
                                }}
                              >
                                <Stack direction="row" alignItems="center" justifyContent="space-between">
                                  <Typography sx={{ fontSize: 12, fontWeight: 900, color: cat.color }}>
                                    {cat.label}
                                  </Typography>
                                  <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: mutedText }}>
                                    {count} 條
                                  </Typography>
                                </Stack>
                                <Typography sx={{ fontSize: 10.5, color: mutedText, mt: 0.15 }}>
                                  {cat.shortDesc}
                                </Typography>
                              </Box>
                            );
                          })}
                        </Stack>
                      </Box>
                    )}
                  </>
                );
              })()}
            </Box>

            {/* Instant keyword search across all 45 entries */}
            <Stack
              direction="row"
              alignItems="center"
              spacing={0.6}
              sx={{
                px: 1.25,
                py: 0.5,
                borderRadius: 99,
                bgcolor: cardSurface,
                border: `1px solid ${borderCol}`,
              }}
            >
              <SearchRoundedIcon sx={{ fontSize: 15, color: mutedText }} />
              <input
                type="text"
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                placeholder="全庫搜尋：據點、製作、專注、追逐、破門、成功代價..."
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
              />
            </Stack>

            {/* Practical accordion cards with DM-only guidance */}
            {filteredRules.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: mutedText, py: 4 }}>
                查無符合關鍵字的規則條目
              </Typography>
            ) : (
              <Stack spacing={0.7}>
                {filteredRules.map((rule) => {
                  const catMeta = RULE_CATEGORIES.find((c) => c.id === rule.category);
                  const accent = catMeta?.color || "#bb99ff";
                  const isOpen = expandedRuleId === rule.id || ruleSearch.trim().length > 0;

                  return (
                    <Box
                      key={rule.id}
                      sx={{
                        borderRadius: 2.5,
                        bgcolor: cardSurface,
                        border: `1px solid ${isOpen ? `${accent}66` : borderCol}`,
                        overflow: "hidden",
                      }}
                    >
                      <Stack
                        direction="row"
                        alignItems="center"
                        justifyContent="space-between"
                        onClick={() => {
                          playClickSound();
                          setExpandedRuleId((prev) => (prev === rule.id ? null : rule.id));
                        }}
                        sx={{
                          px: 1.25,
                          py: 0.85,
                          cursor: "pointer",
                          "&:hover": { bgcolor: "rgba(255,255,255,0.04)" },
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={0.75} sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontSize: 12.5, fontWeight: 900 }} noWrap>
                            {rule.title}
                          </Typography>
                          <Chip
                            size="small"
                            label={rule.tag}
                            sx={{
                              height: 19,
                              fontSize: 9.5,
                              fontWeight: "bold",
                              bgcolor: `${accent}22`,
                              color: accent,
                              flexShrink: 0,
                            }}
                          />
                        </Stack>
                        {isOpen ? (
                          <ExpandLessRoundedIcon sx={{ fontSize: 17, color: mutedText, flexShrink: 0 }} />
                        ) : (
                          <ExpandMoreRoundedIcon sx={{ fontSize: 17, color: mutedText, flexShrink: 0 }} />
                        )}
                      </Stack>

                      {isOpen && (
                        <Box sx={{ px: 1.25, pb: 1.2, pt: 0.45, borderTop: `1px solid ${borderCol}` }}>
                          <Typography sx={{ fontSize: 11.5, color: mutedText, mb: 0.75, lineHeight: 1.55 }}>
                            {rule.summary}
                          </Typography>

                          {rule.playerUse && (
                            <Box
                              sx={{
                                px: 1,
                                py: 0.6,
                                mb: 0.85,
                                borderRadius: 1.75,
                                bgcolor: `${accent}14`,
                                border: `1px solid ${accent}38`,
                              }}
                            >
                              <Typography sx={{ fontSize: 11, lineHeight: 1.45, color: isDark ? "#e2e8f0" : "#1e293b" }}>
                                <strong style={{ color: accent }}>適用情境：</strong>
                                {rule.playerUse}
                              </Typography>
                            </Box>
                          )}

                          {rule.table && (
                            <Box
                              sx={{
                                borderRadius: 1.5,
                                overflow: "hidden",
                                border: `1px solid ${borderCol}`,
                                mb: rule.bullets || (role === "GM" && rule.dmGuide) ? 0.85 : 0,
                              }}
                            >
                              <Box
                                sx={{
                                  display: "grid",
                                  gridTemplateColumns: `repeat(${rule.table.headers.length}, 1fr)`,
                                  bgcolor: "rgba(0,0,0,0.28)",
                                  px: 0.85,
                                  py: 0.45,
                                  gap: 0.5,
                                }}
                              >
                                {rule.table.headers.map((h) => (
                                  <Typography key={h} sx={{ fontSize: 10, fontWeight: 900, color: accent }}>
                                    {h}
                                  </Typography>
                                ))}
                              </Box>
                              {rule.table.rows.map((row, rIdx) => (
                                <Box
                                  key={rIdx}
                                  sx={{
                                    display: "grid",
                                    gridTemplateColumns: `repeat(${rule.table!.headers.length}, 1fr)`,
                                    px: 0.85,
                                    py: 0.45,
                                    gap: 0.5,
                                    borderTop: `1px solid ${borderCol}`,
                                    bgcolor: rIdx % 2 === 1 ? "rgba(255,255,255,0.02)" : "transparent",
                                  }}
                                >
                                  {row.map((cell, cIdx) => (
                                    <Typography key={cIdx} sx={{ fontSize: 10.5, fontFamily: cIdx === 0 ? "inherit" : "monospace" }}>
                                      {cell}
                                    </Typography>
                                  ))}
                                </Box>
                              ))}
                            </Box>
                          )}

                          {rule.bullets && (
                            <Stack spacing={0.5} mb={role === "GM" && rule.dmGuide ? 0.9 : 0}>
                              {rule.bullets.map((line, i) => (
                                <Typography key={i} sx={{ fontSize: 11.5, lineHeight: 1.55, pl: 1, borderLeft: `2px solid ${accent}66` }}>
                                  {line}
                                </Typography>
                              ))}
                            </Stack>
                          )}

                          {/* DM-only practical improvisation and narrative guidance */}
                          {role === "GM" && rule.dmGuide && rule.dmGuide.length > 0 && (
                            <Box
                              sx={{
                                p: 1,
                                borderRadius: 2,
                                bgcolor: "rgba(245,158,11,0.12)",
                                border: "1px solid rgba(251,191,36,0.38)",
                              }}
                            >
                              <Stack direction="row" alignItems="center" spacing={0.5} mb={0.5}>
                                <TipsAndUpdatesRoundedIcon sx={{ fontSize: 14, color: "#fbbf24" }} />
                                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#fcd34d" }}>
                                  DM 實戰發揮
                                </Typography>
                              </Stack>
                              <Stack spacing={0.45}>
                                {rule.dmGuide.map((tip, idx) => (
                                  <Typography key={idx} sx={{ fontSize: 11, lineHeight: 1.55, color: isDark ? "#fef3c7" : "#78350f" }}>
                                    • {tip}
                                  </Typography>
                                ))}
                              </Stack>
                            </Box>
                          )}
                        </Box>
                      )}
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}