import { useEffect, useState } from "react";
import OBR, { isImage, Item, Metadata } from "@owlbear-rodeo/sdk";
import { Avatar, Box, Stack, Typography, Button, IconButton, Chip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import EventNoteRoundedIcon from "@mui/icons-material/EventNoteRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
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
  formatClock24,
  advanceCollabClock,
  setCollabPeriod,
} from "../helpers/roomCollabStore";
import { advanceTimeOnAllTokenStatuses } from "../helpers/characterSheetBridge";
import { TokenStatus, formatStatusDuration } from "../components/InitiativeItem";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound } from "../helpers/sound";

export const TIME_MODAL_ID = getPluginId("time-command-modal");

const DEADLINE_COLORS = ["#fb7185", "#fbbf24", "#bb99ff", "#38bdf8", "#34d399"];

const DARK_INPUT_STYLE: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  borderRadius: 999,
  background: "rgba(0, 0, 0, 0.42)",
  border: "1px solid rgba(255, 255, 255, 0.16)",
  padding: "6px 12px",
  fontSize: 12,
  fontWeight: 700,
  color: "#f8fafc",
  outline: "none",
};

const DAY_INPUT_STYLE: React.CSSProperties = {
  width: 40,
  background: "transparent",
  border: "none",
  textAlign: "center",
  fontSize: 12,
  fontWeight: 900,
  color: "#e9d5ff",
  outline: "none",
  fontFamily: "monospace",
};

interface ActiveTokenTimedStatus {
  tokenId: string;
  tokenName: string;
  avatarUrl: string;
  status: TokenStatus;
}

export function TimeCommandModal() {
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [state, setState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [timerName, setTimerName] = useState("");
  const [timerMin, setTimerMin] = useState(60);
  const [deadlineTitle, setDeadlineTitle] = useState("");
  const [deadlineDays, setDeadlineDays] = useState(3);
  const [timedStatuses, setTimedStatuses] = useState<ActiveTokenTimedStatus[]>([]);

  useEffect(() => {
    OBR.player.getRole().then(setRole);
    const unsubRole = OBR.player.onChange((p) => setRole(p.role));

    const apply = (meta: Metadata) => setState(parseCollabState(meta));
    OBR.room.getMetadata().then(apply);
    const unsubRoom = OBR.room.onMetadataChange(apply);

    const initKey = getPluginId("metadata");
    const syncStatuses = (items: Item[]) => {
      const list: ActiveTokenTimedStatus[] = [];
      for (const item of items) {
        if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
        const meta = item.metadata[initKey] as { statuses?: TokenStatus[] } | undefined;
        if (!meta || !Array.isArray(meta.statuses)) continue;
        const tokenName = (item as any).text?.plainText || item.name || "單位";
        for (const st of meta.statuses) {
          if (st.duration > 0) {
            list.push({
              tokenId: item.id,
              tokenName,
              avatarUrl: item.image.url,
              status: st,
            });
          }
        }
      }
      setTimedStatuses(list);
    };

    OBR.scene.items.getItems().then(syncStatuses).catch(() => {});
    const unsubItems = OBR.scene.items.onChange(syncStatuses);

    return () => {
      unsubRole();
      unsubRoom();
      unsubItems();
    };
  }, []);

  const commit = async (next: RoomCollabState) => {
    setState(next);
    await saveCollabState(next);
  };

  const handleSetDayDirect = async (nextDayValue: number) => {
    if (role !== "GM") return;
    playClickSound();
    const safeDay = Math.max(1, Math.round(nextDayValue));
    const deltaDays = safeDay - state.day;
    const nextDeadlines = state.deadlines.map((d) => ({
      ...d,
      remainingDays: Math.max(0, d.remainingDays - deltaDays),
    }));
    const deltaMin = deltaDays > 0 ? deltaDays * 1440 : 0;
    const nextTimers =
      deltaMin > 0
        ? state.timers.map((t) => ({ ...t, remainingMin: Math.max(0, t.remainingMin - deltaMin) }))
        : state.timers;
    await commit({ ...state, day: safeDay, deadlines: nextDeadlines, timers: nextTimers });
    if (deltaMin > 0) {
      const expiredStatuses = await advanceTimeOnAllTokenStatuses(deltaMin);
      if (expiredStatuses.length > 0) {
        OBR.notification.show(`時效結束：${expiredStatuses.join("、")}`, "INFO").catch(() => {});
      }
    }
  };

  const handleSelectPeriodDirect = async (idx: number) => {
    if (role !== "GM") return;
    playClickSound();
    const target = TIME_PERIODS[idx] || TIME_PERIODS[0];
    let forwardMin = 0;
    if (idx > state.timeIndex) {
      if (target.startMinute > state.minuteOfDay) {
        forwardMin = target.startMinute - state.minuteOfDay;
      } else if (target.startMinute === 0 && state.minuteOfDay > 0) {
        forwardMin = 1440 - state.minuteOfDay;
      }
    }
    if (forwardMin > 0) {
      const { nextState, expiredTimers, reachedDeadlines } = advanceCollabClock(state, forwardMin);
      await commit({ ...nextState, minuteOfDay: target.startMinute, timeIndex: idx });
      const expiredStatuses = await advanceTimeOnAllTokenStatuses(forwardMin);
      const allNotices = [...expiredTimers, ...expiredStatuses];
      if (reachedDeadlines.length > 0) {
        OBR.notification.show(`倒數期限已抵達：${reachedDeadlines.join("、")}`, "WARNING").catch(() => {});
      } else if (allNotices.length > 0) {
        OBR.notification.show(`時效結束：${allNotices.join("、")}`, "INFO").catch(() => {});
      }
    } else {
      await commit(setCollabPeriod(state, idx));
    }
  };

  const handleAdvanceMinutes = async (minutes: number) => {
    if (role !== "GM" || minutes <= 0) return;
    playClickSound();

    const { nextState, expiredTimers, reachedDeadlines } = advanceCollabClock(state, minutes);
    await commit(nextState);

    const expiredStatuses = await advanceTimeOnAllTokenStatuses(minutes);
    const allNotices = [...expiredTimers, ...expiredStatuses];

    if (reachedDeadlines.length > 0) {
      OBR.notification
        .show(`倒數期限已抵達：${reachedDeadlines.join("、")}`, "WARNING")
        .catch(() => {});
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
  const clockText = formatClock24(state.minuteOfDay);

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
      {/* Top 24-hour ambient header */}
      <Box
        sx={{
          px: 2.5,
          py: 1.65,
          background: period.cardGradient,
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          flexShrink: 0,
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.2}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <AccessTimeRoundedIcon sx={{ color: period.accent }} />
            <Typography sx={{ fontSize: 16, fontWeight: 900 }}>時間</Typography>
            <Chip
              size="small"
              label={`${period.label} ${clockText}`}
              sx={{
                height: 24,
                fontFamily: "monospace",
                fontWeight: 900,
                fontSize: 12,
                bgcolor: "rgba(0,0,0,0.4)",
                color: period.accent,
                border: `1px solid ${period.accent}55`,
              }}
            />
          </Stack>

          <Stack direction="row" alignItems="center" spacing={0.75}>
            <Typography sx={{ fontSize: 11.5, fontFamily: "monospace", fontWeight: "bold", color: "rgba(255,255,255,0.78)" }}>
              累計 {Math.floor(state.elapsedMinutes / 60)}時 {state.elapsedMinutes % 60}分
            </Typography>
            {role === "GM" && (
              <FloatingHoverCard content="歸零本次冒險累計計時" cardWidth={145}>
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

        {/* 6-segment 4-hour period bar with 24-hour markers */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 0.5,
            p: 0.45,
            mb: 1.2,
            borderRadius: 99,
            bgcolor: "rgba(0,0,0,0.36)",
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        >
          {TIME_PERIODS.map((p, idx) => {
            const active = state.timeIndex === idx;
            const startHour = String(Math.floor(p.startMinute / 60)).padStart(2, "0");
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
                  color: active ? "#0f172a" : "rgba(255,255,255,0.7)",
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
                {p.label} {startHour}
              </Button>
            );
          })}
        </Box>

        {/* Day stepper, weather toggle, and exact minute/hour advance buttons */}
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
                style={DAY_INPUT_STYLE}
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
                { label: "+1分", min: 1 },
                { label: "+10分", min: 10 },
                { label: "+1時", min: 60 },
                { label: "+4時", min: 240 },
                { label: "+1天", min: 1440 },
              ].map((btn) => (
                <Button
                  key={btn.label}
                  size="small"
                  onClick={() => handleAdvanceMinutes(btn.min)}
                  sx={{
                    borderRadius: 99,
                    minWidth: 46,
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

      {/* Two-column body with clear unit explanations */}
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1fr 1fr", overflow: "hidden" }}>
        {/* Left: Day-based Story Deadlines */}
        <Box sx={{ p: 2, borderRight: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", minHeight: 0 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.2}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <EventNoteRoundedIcon sx={{ fontSize: 17, color: "#fb7185" }} />
              <Typography sx={{ fontSize: 13, fontWeight: 900 }}>事件倒數</Typography>
            </Stack>
            
          </Stack>

          {role === "GM" && (
            <Stack direction="row" spacing={0.6} mb={1.5}>
              <input
                type="text"
                value={deadlineTitle}
                onChange={(e) => setDeadlineTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddDeadline();
                }}
                placeholder="例如：儀式倒數、聚會倒數"
                style={DARK_INPUT_STYLE}
              />
              <Stack direction="row" alignItems="center" sx={{ bgcolor: "rgba(0,0,0,0.35)", borderRadius: 99, px: 0.5, border: "1px solid rgba(255,255,255,0.12)" }}>
                <Button size="small" onClick={() => setDeadlineDays((v) => Math.max(1, v - 1))} sx={{ minWidth: 22, p: 0, color: "white" }}>-</Button>
                <Typography sx={{ fontSize: 11, fontWeight: "bold", fontFamily: "monospace", px: 0.4 }}>{deadlineDays}天</Typography>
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
                無倒數項目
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
                        <Stack direction="row" alignItems="center" spacing={0.35}>
                          {role === "GM" && (
                            <Button
                              size="small"
                              onClick={() => {
                                playClickSound();
                                commit({
                                  ...state,
                                  deadlines: state.deadlines.map((x) =>
                                    x.id === d.id ? { ...x, remainingDays: Math.max(0, x.remainingDays - 1) } : x
                                  ),
                                });
                              }}
                              sx={{ minWidth: 20, p: 0, color: "rgba(255,255,255,0.7)" }}
                            >
                              -
                            </Button>
                          )}
                          <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: 900, color: d.color }}>
                            {done ? "期限抵達" : `剩 ${d.remainingDays} 天`}
                          </Typography>
                          {role === "GM" && (
                            <Button
                              size="small"
                              onClick={() => {
                                playClickSound();
                                commit({
                                  ...state,
                                  deadlines: state.deadlines.map((x) =>
                                    x.id === d.id
                                      ? {
                                          ...x,
                                          remainingDays: x.remainingDays + 1,
                                          maxDays: Math.max(x.maxDays, x.remainingDays + 1),
                                        }
                                      : x
                                  ),
                                });
                              }}
                              sx={{ minWidth: 20, p: 0, color: "rgba(255,255,255,0.7)" }}
                            >
                              +
                            </Button>
                          )}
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

        {/* Right: Minute-based Torch and Spell Timers */}
        <Box sx={{ p: 2, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.2}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <AccessTimeRoundedIcon sx={{ fontSize: 17, color: "#bb99ff" }} />
              <Typography sx={{ fontSize: 13, fontWeight: 900 }}>事件計時</Typography>
            </Stack>
            
          </Stack>

          {role === "GM" && (
            <Stack spacing={0.9} mb={1.5}>
              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                {[
                  { name: "火把", min: 60 },
                  { name: "油燈", min: 360 },
                  { name: "10 分鐘法術", min: 10 },
                  { name: "1 小時法術", min: 60 },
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
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleAddTimer(timerName, timerMin);
                      setTimerName("");
                    }
                  }}
                  placeholder="自訂計時名稱"
                  style={DARK_INPUT_STYLE}
                />
                <Stack direction="row" alignItems="center" sx={{ bgcolor: "rgba(0,0,0,0.35)", borderRadius: 99, px: 0.5, border: "1px solid rgba(255,255,255,0.12)" }}>
                  <Button size="small" onClick={() => setTimerMin((v) => Math.max(10, v - 10))} sx={{ minWidth: 22, p: 0, color: "white" }}>-</Button>
                  <Typography sx={{ fontSize: 11, fontWeight: "bold", fontFamily: "monospace", px: 0.4 }}>{timerMin}分</Typography>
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
            {state.timers.length === 0 && timedStatuses.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", py: 6 }}>
                無計時或限時狀態
              </Typography>
            ) : (
              <Stack spacing={1.2}>
                {state.timers.length > 0 && (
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
                            <Stack direction="row" alignItems="center" spacing={0.4}>
                              <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: expired ? "#fb7185" : "#bb99ff" }}>
                                {expired ? "已結束" : `剩 ${t.remainingMin} 分`}
                              </Typography>
                              {role === "GM" && (
                                <FloatingHoverCard content="重置補滿計時" cardWidth={100}>
                                  <IconButton
                                    size="small"
                                    onClick={() => {
                                      playClickSound();
                                      commit({
                                        ...state,
                                        timers: state.timers.map((x) =>
                                          x.id === t.id ? { ...x, remainingMin: x.maxMin } : x
                                        ),
                                      });
                                    }}
                                    sx={{ p: 0.2, color: "rgba(255,255,255,0.5)", "&:hover": { color: "#34d399" } }}
                                  >
                                    <RestartAltRoundedIcon sx={{ fontSize: 14 }} />
                                  </IconButton>
                                </FloatingHoverCard>
                              )}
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

                {timedStatuses.length > 0 && (
                  <Box>
                    <Stack direction="row" alignItems="center" spacing={0.6} mb={0.75}>
                      <AutoAwesomeRoundedIcon sx={{ fontSize: 14, color: "#c084fc" }} />
                      <Typography sx={{ fontSize: 11.5, fontWeight: 900, color: "#d8b4fe" }}>
                        角色限時狀態（隨時間同步倒數）
                      </Typography>
                    </Stack>
                    <Stack spacing={0.65}>
                      {timedStatuses.map((entry, idx) => (
                        <Stack
                          key={`${entry.tokenId}-${entry.status.name}-${idx}`}
                          direction="row"
                          alignItems="center"
                          justifyContent="space-between"
                          spacing={1}
                          sx={{
                            px: 1.15,
                            py: 0.75,
                            borderRadius: 2,
                            bgcolor: "rgba(187,153,255,0.08)",
                            border: "1px solid rgba(187,153,255,0.22)",
                          }}
                        >
                          <Stack direction="row" alignItems="center" spacing={0.85} sx={{ minWidth: 0 }}>
                            <Avatar src={entry.avatarUrl} sx={{ width: 22, height: 22, flexShrink: 0 }} />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontSize: 12, fontWeight: 800, color: "white", lineHeight: 1.2 }} noWrap>
                                {entry.status.name}
                              </Typography>
                              <Typography sx={{ fontSize: 10.5, color: "rgba(255,255,255,0.55)" }} noWrap>
                                {entry.tokenName}
                              </Typography>
                            </Box>
                          </Stack>
                          <Chip
                            size="small"
                            label={formatStatusDuration(entry.status.duration, entry.status.unit)}
                            sx={{
                              height: 20,
                              fontSize: 10.5,
                              fontWeight: 900,
                              fontFamily: "monospace",
                              bgcolor: "rgba(0,0,0,0.35)",
                              color: "#e9d5ff",
                              flexShrink: 0,
                            }}
                          />
                        </Stack>
                      ))}
                    </Stack>
                  </Box>
                )}
              </Stack>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}