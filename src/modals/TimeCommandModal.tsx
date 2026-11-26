import { useEffect, useState } from "react";
import OBR, { Metadata } from "@owlbear-rodeo/sdk";
import { Box, Stack, Typography, Button, IconButton, Chip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import EventNoteRoundedIcon from "@mui/icons-material/EventNoteRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import { getPluginId } from "../helpers/getPluginId";
import {
  DEFAULT_COLLAB_STATE,
  RoomCollabState,
  TIME_PERIODS,
  WEATHER_OPTIONS,
  ExplorationTimer,
  StoryDeadline,
  parseCollabState,
  saveCollabState,
} from "../helpers/roomCollabStore";
import { advanceTimeOnAllTokenStatuses } from "../helpers/characterSheetBridge";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound } from "../helpers/sound";

export const TIME_MODAL_ID = getPluginId("time-command-modal");

const DEADLINE_COLORS = ["#fb7185", "#fbbf24", "#bb99ff", "#38bdf8", "#34d399"];

export function TimeCommandModal() {
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [state, setState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [timerName, setTimerName] = useState("");
  const [timerMin, setTimerMin] = useState(60);
  const [deadlineTitle, setDeadlineTitle] = useState("");
  const [deadlineDays, setDeadlineDays] = useState(3);

  useEffect(() => {
    OBR.player.getRole().then(setRole);
    const unsubRole = OBR.player.onChange((p) => setRole(p.role));

    const apply = (meta: Metadata) => setState(parseCollabState(meta));
    OBR.room.getMetadata().then(apply);
    const unsubRoom = OBR.room.onMetadataChange(apply);

    return () => {
      unsubRole();
      unsubRoom();
    };
  }, []);

  const commit = async (next: RoomCollabState) => {
    setState(next);
    await saveCollabState(next);
  };

  const handleSetDayDirect = (nextDayValue: number) => {
    if (role !== "GM") return;
    playClickSound();
    const safeDay = Math.max(1, Math.round(nextDayValue));
    const deltaDays = safeDay - state.day;
    const nextDeadlines = state.deadlines.map((d) => ({
      ...d,
      remainingDays: Math.max(0, d.remainingDays - deltaDays),
    }));
    commit({ ...state, day: safeDay, deadlines: nextDeadlines });
  };

  const handleSelectPeriodDirect = (idx: number) => {
    if (role !== "GM" || idx === state.timeIndex) return;
    playClickSound();
    commit({ ...state, timeIndex: idx });
  };

  const handleAdvance = async (minutes: number, advanceDays = 0, stepPeriod = false) => {
    if (role !== "GM") return;
    playClickSound();

    const expiredLabels: string[] = [];
    const nextTimers = state.timers.map((t) => {
      const rem = Math.max(0, t.remainingMin - minutes);
      if (t.remainingMin > 0 && rem === 0) expiredLabels.push(t.name);
      return { ...t, remainingMin: rem };
    });

    let nextDay = state.day + advanceDays;
    let nextTimeIdx = state.timeIndex;

    if (stepPeriod) {
      nextTimeIdx += 1;
      if (nextTimeIdx >= TIME_PERIODS.length) {
        nextTimeIdx = 0;
        nextDay += 1;
      }
    }

    const totalDaysPassed = nextDay - state.day;
    const reachedDeadlines: string[] = [];
    const nextDeadlines = state.deadlines.map((d) => {
      if (totalDaysPassed <= 0) return d;
      const nextRem = Math.max(0, d.remainingDays - totalDaysPassed);
      if (d.remainingDays > 0 && nextRem === 0) reachedDeadlines.push(d.title);
      return { ...d, remainingDays: nextRem };
    });

    await commit({
      ...state,
      day: nextDay,
      timeIndex: nextTimeIdx,
      elapsedMinutes: state.elapsedMinutes + minutes,
      timers: nextTimers,
      deadlines: nextDeadlines,
    });

    const expiredStatuses = await advanceTimeOnAllTokenStatuses(minutes);
    const allNotices = [...expiredLabels, ...expiredStatuses];

    if (reachedDeadlines.length > 0) {
      OBR.notification.show(`倒數期限已抵達：${reachedDeadlines.join("、")}`, "WARNING").catch(() => {});
    } else if (allNotices.length > 0) {
      OBR.notification.show(`時效結束：${allNotices.join("、")}`, "INFO").catch(() => {});
    }
  };

  const handleAddTimer = (name: string, minutes: number) => {
    if (role !== "GM" || !name.trim() || minutes <= 0) return;
    playClickSound();
    const entry: ExplorationTimer = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: name.trim(),
      remainingMin: minutes,
      maxMin: minutes,
    };
    commit({ ...state, timers: [...state.timers, entry] });
  };

  const handleAddDeadline = () => {
    if (role !== "GM" || !deadlineTitle.trim() || deadlineDays <= 0) return;
    playClickSound();
    const entry: StoryDeadline = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      title: deadlineTitle.trim(),
      remainingDays: deadlineDays,
      maxDays: deadlineDays,
      color: DEADLINE_COLORS[state.deadlines.length % DEADLINE_COLORS.length],
    };
    commit({ ...state, deadlines: [...state.deadlines, entry] });
    setDeadlineTitle("");
  };

  const period = TIME_PERIODS[state.timeIndex] || TIME_PERIODS[0];

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: period.pageBackground,
        color: "#f8fafc",
        overflow: "hidden",
      }}
    >
      {/* Top ambient header */}
      <Box
        sx={{
          px: 2.5,
          py: 1.75,
          background: period.cardGradient,
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          flexShrink: 0,
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.25}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <AccessTimeRoundedIcon sx={{ color: period.accent }} />
            <Typography sx={{ fontSize: 16, fontWeight: 900 }}>時間與歷程</Typography>
            <FloatingHoverCard
              cardWidth={250}
              content={
                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "#bb99ff", mb: 0.5 }}>
                    時間連動說明
                  </Typography>
                  <Typography sx={{ fontSize: 11, color: "#cbd5e1" }}>
                    推進分鐘或小時將自動扣除場上分鐘制狀態與火把計時；點擊下方六段時段軸可直接切換晝夜並同步全域背景氛圍。
                  </Typography>
                </Box>
              }
            >
              <HelpOutlineRoundedIcon sx={{ fontSize: 16, color: "rgba(255,255,255,0.55)", cursor: "help" }} />
            </FloatingHoverCard>
          </Stack>

          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography sx={{ fontSize: 12, fontFamily: "monospace", fontWeight: "bold", color: "rgba(255,255,255,0.85)" }}>
              {Math.floor(state.elapsedMinutes / 60)}h {state.elapsedMinutes % 60}m
            </Typography>
            {role === "GM" && (
              <FloatingHoverCard content="重置探索累積計時" cardWidth={130}>
                <IconButton
                  size="small"
                  onClick={() => {
                    playClickSound();
                    commit({ ...state, elapsedMinutes: 0 });
                  }}
                  sx={{ color: "rgba(255,255,255,0.65)", "&:hover": { color: "white" } }}
                >
                  <RestartAltRoundedIcon fontSize="small" />
                </IconButton>
              </FloatingHoverCard>
            )}
            <IconButton
              size="small"
              onClick={() => {
                playClickSound();
                OBR.modal.close(TIME_MODAL_ID);
              }}
              sx={{ bgcolor: "rgba(0,0,0,0.3)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Stack>

        {/* 6-segment visual day/night period selector bar */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 0.5,
            p: 0.45,
            mb: 1.25,
            borderRadius: 99,
            bgcolor: "rgba(0,0,0,0.34)",
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        >
          {TIME_PERIODS.map((p, idx) => {
            const active = state.timeIndex === idx;
            return (
              <Button
                key={p.id}
                size="small"
                disabled={role !== "GM"}
                onClick={() => handleSelectPeriodDirect(idx)}
                sx={{
                  minWidth: 0,
                  py: 0.35,
                  borderRadius: 99,
                  fontSize: 11,
                  fontWeight: active ? 900 : 700,
                  bgcolor: active ? p.accent : "transparent",
                  color: active ? "#0f172a" : "rgba(255,255,255,0.68)",
                  "&.Mui-disabled": {
                    color: active ? "#0f172a" : "rgba(255,255,255,0.5)",
                    bgcolor: active ? p.accent : "transparent",
                  },
                  "&:hover": {
                    bgcolor: active ? p.accent : "rgba(255,255,255,0.1)",
                    color: active ? "#0f172a" : "white",
                  },
                }}
              >
                {p.label}
              </Button>
            );
          })}
        </Box>

        {/* Day stepper + Weather + Advance buttons */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={1}>
          <Stack direction="row" alignItems="center" spacing={0.75}>
            <Stack
              direction="row"
              alignItems="center"
              sx={{ bgcolor: "rgba(0,0,0,0.38)", borderRadius: 99, px: 0.75, py: 0.25, border: "1px solid rgba(255,255,255,0.14)" }}
            >
              {role === "GM" && (
                <Button size="small" onClick={() => handleSetDayDirect(state.day - 1)} sx={{ minWidth: 22, p: 0, color: "white" }}>
                  -
                </Button>
              )}
              <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.65)", pl: 0.4 }}>第</Typography>
              <input
                type="number"
                min={1}
                disabled={role !== "GM"}
                value={state.day}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1) handleSetDayDirect(val);
                }}
                className="w-10 bg-transparent text-center text-xs font-black text-[#e9d5ff] outline-none"
              />
              <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.65)", pr: 0.4 }}>天</Typography>
              {role === "GM" && (
                <Button size="small" onClick={() => handleSetDayDirect(state.day + 1)} sx={{ minWidth: 22, p: 0, color: "white" }}>
                  +
                </Button>
              )}
            </Stack>

            <Chip
              size="small"
              label={WEATHER_OPTIONS[state.weatherIndex]}
              onClick={() => {
                if (role !== "GM") return;
                playClickSound();
                commit({ ...state, weatherIndex: (state.weatherIndex + 1) % WEATHER_OPTIONS.length });
              }}
              sx={{
                bgcolor: "rgba(0,0,0,0.38)",
                color: "#fcd34d",
                fontWeight: 900,
                fontSize: 12,
                "&:hover": role === "GM" ? { bgcolor: "rgba(0,0,0,0.58)" } : {},
              }}
            />
          </Stack>

          {role === "GM" && (
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
              {[
                { label: "+1m", min: 1, days: 0, period: false },
                { label: "+10m", min: 10, days: 0, period: false },
                { label: "+1h", min: 60, days: 0, period: false },
                { label: "+時段", min: 240, days: 0, period: true },
                { label: "+1d", min: 1440, days: 1, period: false },
              ].map((btn) => (
                <Button
                  key={btn.label}
                  size="small"
                  onClick={() => handleAdvance(btn.min, btn.days, btn.period)}
                  sx={{
                    borderRadius: 99,
                    minWidth: 44,
                    px: 1.25,
                    py: 0.35,
                    fontSize: 11,
                    fontWeight: "bold",
                    fontFamily: "monospace",
                    bgcolor: "rgba(0,0,0,0.35)",
                    color: "white",
                    border: "1px solid rgba(255,255,255,0.16)",
                    "&:hover": { bgcolor: "#bb99ff", color: "#0f172a" },
                  }}
                >
                  {btn.label}
                </Button>
              ))}
            </Stack>
          )}
        </Stack>
      </Box>

      {/* Two-column body */}
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1fr 1fr", overflow: "hidden" }}>
        {/* Left: Story Deadlines */}
        <Box sx={{ p: 2, borderRight: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", minHeight: 0 }}>
          <Stack direction="row" alignItems="center" spacing={0.75} mb={1.25}>
            <EventNoteRoundedIcon sx={{ fontSize: 17, color: "#fb7185" }} />
            <Typography sx={{ fontSize: 13, fontWeight: 900 }}>劇情倒數</Typography>
          </Stack>

          {role === "GM" && (
            <Stack direction="row" spacing={0.6} mb={1.5}>
              <input
                type="text"
                value={deadlineTitle}
                onChange={(e) => setDeadlineTitle(e.target.value)}
                placeholder="事件名稱"
                className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
              />
              <Stack direction="row" alignItems="center" sx={{ bgcolor: "rgba(0,0,0,0.35)", borderRadius: 99, px: 0.5, border: "1px solid rgba(255,255,255,0.12)" }}>
                <Button size="small" onClick={() => setDeadlineDays((v) => Math.max(1, v - 1))} sx={{ minWidth: 22, p: 0, color: "white" }}>-</Button>
                <Typography sx={{ fontSize: 11, fontWeight: "bold", fontFamily: "monospace", px: 0.4 }}>{deadlineDays}d</Typography>
                <Button size="small" onClick={() => setDeadlineDays((v) => v + 1)} sx={{ minWidth: 22, p: 0, color: "white" }}>+</Button>
              </Stack>
              <IconButton size="small" onClick={handleAddDeadline} sx={{ bgcolor: "#fb7185", color: "#0f172a", "&:hover": { bgcolor: "#fda4af" } }}>
                <AddRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>
          )}

          <Box sx={{ flex: 1, overflowY: "auto", pr: 0.5 }}>
            {state.deadlines.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", py: 6 }}>
                無倒數事件
              </Typography>
            ) : (
              <Stack spacing={1}>
                {state.deadlines.map((d) => {
                  const done = d.remainingDays <= 0;
                  const pct = d.maxDays > 0 ? Math.min(100, (d.remainingDays / d.maxDays) * 100) : 0;
                  return (
                    <Box
                      key={d.id}
                      sx={{
                        p: 1.25,
                        borderRadius: 2.5,
                        bgcolor: done ? "rgba(244,63,94,0.18)" : "rgba(0,0,0,0.22)",
                        border: `1px solid ${done ? "#f43f5e" : "rgba(255,255,255,0.08)"}`,
                      }}
                    >
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.6}>
                        <Typography sx={{ fontSize: 13, fontWeight: 900, color: "white" }}>{d.title}</Typography>
                        <Stack direction="row" alignItems="center" spacing={0.5}>
                          <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: 900, color: d.color }}>
                            {done ? "抵達" : `${d.remainingDays} 天`}
                          </Typography>
                          {role === "GM" && (
                            <IconButton
                              size="small"
                              onClick={() => {
                                playClickSound();
                                commit({ ...state, deadlines: state.deadlines.filter((x) => x.id !== d.id) });
                              }}
                              sx={{ p: 0.2, color: "rgba(255,255,255,0.45)", "&:hover": { color: "#f87171" } }}
                            >
                              <DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          )}
                        </Stack>
                      </Stack>
                      <Box sx={{ width: "100%", height: 5, borderRadius: 99, bgcolor: "rgba(0,0,0,0.4)", overflow: "hidden" }}>
                        <Box sx={{ width: `${pct}%`, height: "100%", bgcolor: d.color, transition: "width 0.3s" }} />
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Box>

        {/* Right: Minute Timers */}
        <Box sx={{ p: 2, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <Stack direction="row" alignItems="center" spacing={0.75} mb={1.25}>
            <AccessTimeRoundedIcon sx={{ fontSize: 17, color: "#bb99ff" }} />
            <Typography sx={{ fontSize: 13, fontWeight: 900 }}>法術與火把計時</Typography>
          </Stack>

          {role === "GM" && (
            <Stack spacing={0.9} mb={1.5}>
              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                {[
                  { name: "火把", min: 60 },
                  { name: "油燈", min: 360 },
                  { name: "短法術", min: 10 },
                  { name: "長法術", min: 60 },
                ].map((p) => (
                  <Chip
                    key={p.name}
                    size="small"
                    label={`+ ${p.name}`}
                    onClick={() => handleAddTimer(p.name, p.min)}
                    sx={{
                      height: 22,
                      bgcolor: "rgba(255,255,255,0.08)",
                      color: "#e2e8f0",
                      fontSize: 10,
                      fontWeight: "bold",
                      "&:hover": { bgcolor: "rgba(255,255,255,0.16)" },
                    }}
                  />
                ))}
              </Stack>

              <Stack direction="row" spacing={0.6}>
                <input
                  type="text"
                  value={timerName}
                  onChange={(e) => setTimerName(e.target.value)}
                  placeholder="計時名稱"
                  className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                />
                <Stack direction="row" alignItems="center" sx={{ bgcolor: "rgba(0,0,0,0.35)", borderRadius: 99, px: 0.5, border: "1px solid rgba(255,255,255,0.12)" }}>
                  <Button size="small" onClick={() => setTimerMin((v) => Math.max(10, v - 10))} sx={{ minWidth: 22, p: 0, color: "white" }}>-</Button>
                  <Typography sx={{ fontSize: 11, fontWeight: "bold", fontFamily: "monospace", px: 0.4 }}>{timerMin}m</Typography>
                  <Button size="small" onClick={() => setTimerMin((v) => v + 10)} sx={{ minWidth: 22, p: 0, color: "white" }}>+</Button>
                </Stack>
                <IconButton
                  size="small"
                  onClick={() => {
                    handleAddTimer(timerName, timerMin);
                    setTimerName("");
                  }}
                  sx={{ bgcolor: "#bb99ff", color: "#0f172a", "&:hover": { bgcolor: "#c9adff" } }}
                >
                  <AddRoundedIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Stack>
          )}

          <Box sx={{ flex: 1, overflowY: "auto", pr: 0.5 }}>
            {state.timers.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", py: 6 }}>
                無計時項目
              </Typography>
            ) : (
              <Stack spacing={1}>
                {state.timers.map((t) => {
                  const expired = t.remainingMin <= 0;
                  const pct = t.maxMin > 0 ? Math.min(100, (t.remainingMin / t.maxMin) * 100) : 0;
                  return (
                    <Box
                      key={t.id}
                      sx={{
                        p: 1.25,
                        borderRadius: 2.5,
                        bgcolor: expired ? "rgba(244,63,94,0.16)" : "rgba(0,0,0,0.22)",
                        border: `1px solid ${expired ? "#f43f5e" : "rgba(255,255,255,0.08)"}`,
                      }}
                    >
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.6}>
                        <Typography sx={{ fontSize: 13, fontWeight: "bold", color: expired ? "#fda4af" : "white" }}>
                          {t.name}
                        </Typography>
                        <Stack direction="row" alignItems="center" spacing={0.5}>
                          <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: expired ? "#fb7185" : "#bb99ff" }}>
                            {expired ? "結束" : `${t.remainingMin} 分`}
                          </Typography>
                          {role === "GM" && (
                            <IconButton
                              size="small"
                              onClick={() => {
                                playClickSound();
                                commit({ ...state, timers: state.timers.filter((x) => x.id !== t.id) });
                              }}
                              sx={{ p: 0.2, color: "rgba(255,255,255,0.45)", "&:hover": { color: "#f87171" } }}
                            >
                              <DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          )}
                        </Stack>
                      </Stack>
                      <Box sx={{ width: "100%", height: 5, borderRadius: 99, bgcolor: "rgba(0,0,0,0.35)", overflow: "hidden" }}>
                        <Box sx={{ width: `${pct}%`, height: "100%", bgcolor: expired ? "#f43f5e" : "#bb99ff", transition: "width 0.3s" }} />
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}