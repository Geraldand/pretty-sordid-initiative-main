import { useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Avatar, Box, Button, Chip, Stack, Typography } from "@mui/material";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import EventNoteRoundedIcon from "@mui/icons-material/EventNoteRounded";
import PersonPinRoundedIcon from "@mui/icons-material/PersonPinRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import {
  RoomCollabState,
  TIME_PERIODS,
  WEATHER_OPTIONS,
  formatClock24,
} from "../helpers/roomCollabStore";
import { CombatEventEntry } from "../helpers/turnEngine";
import { playClickSound } from "../helpers/sound";

export interface WelcomeBindableCharacter {
  id: string;
  name: string;
  url: string;
}

export interface WelcomeActiveStatusSummary {
  tokenName: string;
  statusName: string;
  durationLabel: string;
}

interface WelcomeScreenProps {
  role: "GM" | "PLAYER";
  collabState: RoomCollabState;
  combatEvents: CombatEventEntry[];
  partyChoices: WelcomeBindableCharacter[];
  activeStatusSummaries?: WelcomeActiveStatusSummary[];
  boundTokenId: string | null;
  onBindToken: (tokenId: string) => void;
  onStart: () => void;
}

export function WelcomeScreen({
  role,
  collabState,
  combatEvents,
  partyChoices,
  activeStatusSummaries = [],
  boundTokenId,
  onBindToken,
  onStart,
}: WelcomeScreenProps) {
  const isGM = role === "GM";
  const contentRef = useRef<HTMLDivElement | null>(null);

  // Sync popover height tightly to rendered content
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const syncHeight = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height);
      if (measured > 0) {
        const clamped = Math.max(210, Math.min(500, measured));
        OBR.action.setHeight(clamped).catch(() => {});
      }
    };

    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    role,
    partyChoices.length,
    activeStatusSummaries.length,
    collabState.timers.length,
    collabState.deadlines.length,
    combatEvents.length,
  ]);

  const currentPeriod = TIME_PERIODS[collabState.timeIndex] || TIME_PERIODS[1];
  const weatherLabel = WEATHER_OPTIONS[collabState.weatherIndex] || WEATHER_OPTIONS[0];
  const clockStr = formatClock24(collabState.minuteOfDay);

  const activeTimers = (collabState.timers || []).filter((t) => t.remainingMin > 0);
  const activeDeadlines = (collabState.deadlines || []).filter((d) => d.remainingDays >= 0);
  const hasAnyEvent =
    activeTimers.length > 0 || activeDeadlines.length > 0 || combatEvents.length > 0;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: currentPeriod.pageBackground,
        color: "#f8fafc",
        overflow: "hidden",
        transition: "background 0.45s ease",
      }}
    >
      <Stack ref={contentRef} spacing={1.15} sx={{ px: 1.65, py: 1.5 }}>
        {/* Time-of-Day Ambient Hero Card */}
        <Box
          sx={{
            px: 1.4,
            py: 1.2,
            borderRadius: 2.5,
            background: currentPeriod.cardGradient,
            border: `1px solid ${currentPeriod.accent}40`,
            boxShadow: "0 8px 20px rgba(0,0,0,0.22)",
          }}
        >
          <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
            <Stack direction="row" alignItems="center" spacing={0.9}>
              <AccessTimeRoundedIcon sx={{ fontSize: 20, color: currentPeriod.accent }} />
              <Box>
                <Typography
                  sx={{
                    fontSize: 19,
                    fontWeight: 900,
                    fontFamily: "monospace",
                    lineHeight: 1.1,
                    color: "#f8fafc",
                  }}
                >
                  第 {collabState.day} 天・{clockStr}
                </Typography>
                <Typography sx={{ fontSize: 11.5, color: "rgba(255,255,255,0.75)", mt: 0.3, fontWeight: 700 }}>
                  {currentPeriod.label} · {weatherLabel}
                </Typography>
              </Box>
            </Stack>
            <Stack alignItems="flex-end" spacing={0.45}>
              <Chip
                size="small"
                label={isGM ? "DM" : "玩家"}
                sx={{
                  height: 20,
                  fontSize: 10,
                  fontWeight: 900,
                  bgcolor: "rgba(0,0,0,0.34)",
                  color: currentPeriod.accent,
                  border: `1px solid ${currentPeriod.accent}55`,
                }}
              />
              {collabState.envRules.length > 0 && (
                <Chip
                  size="small"
                  label={`${collabState.envRules.length} 環境`}
                  sx={{
                    height: 19,
                    fontSize: 9.5,
                    fontWeight: 800,
                    bgcolor: "rgba(0,0,0,0.32)",
                    color: "#e2e8f0",
                  }}
                />
              )}
            </Stack>
          </Stack>
        </Box>

        {/* Active Timers, Story Deadlines & Combat Events */}
        {hasAnyEvent && (
          <Box
            sx={{
              px: 1.3,
              py: 0.95,
              borderRadius: 2.5,
              bgcolor: "rgba(0,0,0,0.24)",
              border: "1px solid rgba(255,255,255,0.09)",
            }}
          >
            <Stack direction="row" alignItems="center" spacing={0.55} sx={{ mb: 0.6 }}>
              <EventNoteRoundedIcon sx={{ fontSize: 14, color: currentPeriod.accent }} />
              <Typography sx={{ fontSize: 11, fontWeight: 900, color: "rgba(255,255,255,0.68)" }}>
                事件
              </Typography>
            </Stack>

            <Stack spacing={0.5} sx={{ maxHeight: 112, overflowY: "auto" }}>
              {combatEvents.map((ev) => (
                <Stack
                  key={ev.id}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{
                    px: 1,
                    py: 0.45,
                    borderRadius: 1.75,
                    bgcolor: "rgba(187,153,255,0.14)",
                  }}
                >
                  <Typography sx={{ fontSize: 11.5, fontWeight: 800 }} noWrap>
                    {ev.name}
                  </Typography>
                  <Typography sx={{ fontSize: 10.5, fontFamily: "monospace", color: "#d8b4fe", flexShrink: 0 }}>
                    先攻 {ev.count}
                    {ev.duration > 0 ? ` · ${ev.duration}回` : ""}
                  </Typography>
                </Stack>
              ))}
              {activeTimers.map((t) => (
                <Stack
                  key={t.id}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{
                    px: 1,
                    py: 0.45,
                    borderRadius: 1.75,
                    bgcolor: "rgba(255,255,255,0.05)",
                  }}
                >
                  <Typography sx={{ fontSize: 11.5, fontWeight: 700 }} noWrap>
                    {t.name}
                  </Typography>
                  <Typography sx={{ fontSize: 10.5, fontFamily: "monospace", color: "#fbbf24", flexShrink: 0 }}>
                    {t.remainingMin} 分
                  </Typography>
                </Stack>
              ))}
              {activeDeadlines.map((d) => (
                <Stack
                  key={d.id}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{
                    px: 1,
                    py: 0.45,
                    borderRadius: 1.75,
                    bgcolor: "rgba(255,255,255,0.05)",
                  }}
                >
                  <Typography sx={{ fontSize: 11.5, fontWeight: 700 }} noWrap>
                    {d.title}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 10.5,
                      fontFamily: "monospace",
                      color: d.remainingDays === 0 ? "#fb7185" : "#d8b4fe",
                      flexShrink: 0,
                    }}
                  >
                    {d.remainingDays === 0 ? "到期" : `剩 ${d.remainingDays} 天`}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </Box>
        )}

        {/* DM Scene Snapshot: Party & Active Timed Statuses */}
        {isGM && (partyChoices.length > 0 || activeStatusSummaries.length > 0) && (
          <Box
            sx={{
              px: 1.3,
              py: 0.95,
              borderRadius: 2.5,
              bgcolor: "rgba(0,0,0,0.24)",
              border: "1px solid rgba(255,255,255,0.09)",
            }}
          >
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.65 }}>
              <Stack direction="row" alignItems="center" spacing={0.55}>
                <GroupsRoundedIcon sx={{ fontSize: 15, color: "#bb99ff" }} />
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "rgba(255,255,255,0.68)" }}>
                  場上角色
                </Typography>
              </Stack>
              <Typography sx={{ fontSize: 10.5, fontFamily: "monospace", color: "rgba(255,255,255,0.5)" }}>
                {partyChoices.length} 位 · {activeStatusSummaries.length} 狀態
              </Typography>
            </Stack>

            {partyChoices.length > 0 && (
              <Stack direction="row" spacing={0.55} flexWrap="wrap" useFlexGap>
                {partyChoices.slice(0, 6).map((ch) => (
                  <Chip
                    key={ch.id}
                    size="small"
                    avatar={<Avatar src={ch.url} />}
                    label={ch.name}
                    sx={{
                      height: 24,
                      fontSize: 11,
                      fontWeight: 700,
                      bgcolor: "rgba(255,255,255,0.07)",
                      color: "#e2e8f0",
                    }}
                  />
                ))}
              </Stack>
            )}

            {activeStatusSummaries.length > 0 && (
              <Stack spacing={0.4} sx={{ mt: 0.7, maxHeight: 74, overflowY: "auto" }}>
                {activeStatusSummaries.slice(0, 4).map((st, idx) => (
                  <Stack
                    key={`${st.tokenName}-${st.statusName}-${idx}`}
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    sx={{ px: 0.9, py: 0.35, borderRadius: 1.5, bgcolor: "rgba(187,153,255,0.1)" }}
                  >
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: "#f1f5f9" }} noWrap>
                      {st.tokenName} · {st.statusName}
                    </Typography>
                    <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: "#d8b4fe", flexShrink: 0 }}>
                      {st.durationLabel}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            )}
          </Box>
        )}

        {/* Player Character Selector (for turn & status-expiry notifications) */}
        {!isGM && partyChoices.length > 0 && (
          <Box
            sx={{
              px: 1.3,
              py: 0.95,
              borderRadius: 2.5,
              bgcolor: "rgba(0,0,0,0.24)",
              border: "1px solid rgba(255,255,255,0.09)",
            }}
          >
            <Stack direction="row" alignItems="center" spacing={0.55} sx={{ mb: 0.65 }}>
              <PersonPinRoundedIcon sx={{ fontSize: 15, color: "#bb99ff" }} />
              <Typography sx={{ fontSize: 11, fontWeight: 900, color: "rgba(255,255,255,0.68)" }}>
                選擇角色
              </Typography>
            </Stack>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 0.6,
                maxHeight: 132,
                overflowY: "auto",
              }}
            >
              {partyChoices.map((ch) => {
                const selected = boundTokenId === ch.id;
                return (
                  <Box
                    key={ch.id}
                    onClick={() => {
                      playClickSound();
                      onBindToken(ch.id);
                    }}
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0.7,
                      px: 0.85,
                      py: 0.6,
                      borderRadius: 2,
                      cursor: "pointer",
                      bgcolor: selected ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.05)",
                      border: selected
                        ? "1.5px solid #bb99ff"
                        : "1px solid rgba(255,255,255,0.09)",
                      transition: "all 0.14s",
                      "&:hover": {
                        borderColor: "#bb99ff",
                        bgcolor: "rgba(187,153,255,0.16)",
                      },
                    }}
                  >
                    <Avatar src={ch.url} sx={{ width: 22, height: 22, flexShrink: 0 }} />
                    <Typography
                      sx={{
                        fontSize: 11.5,
                        fontWeight: selected ? 900 : 700,
                        color: selected ? "#f3e8ff" : "#f1f5f9",
                        flex: 1,
                        minWidth: 0,
                      }}
                      noWrap
                    >
                      {ch.name}
                    </Typography>
                    {selected && (
                      <CheckCircleRoundedIcon sx={{ fontSize: 14, color: "#bb99ff", flexShrink: 0 }} />
                    )}
                  </Box>
                );
              })}
            </Box>
          </Box>
        )}

        {/* Start CTA (unlocks audio silently) */}
        <Button
          fullWidth
          size="small"
          onClick={onStart}
          sx={{
            mt: 0.1,
            borderRadius: 99,
            py: 0.85,
            fontSize: 13,
            fontWeight: 900,
            bgcolor: "#bb99ff",
            color: "#0f172a",
            boxShadow: "0 6px 18px rgba(187,153,255,0.3)",
            "&:hover": { bgcolor: "#c9adff", color: "#0f172a" },
          }}
        >
          進入先攻
        </Button>
      </Stack>
    </Box>
  );
}
