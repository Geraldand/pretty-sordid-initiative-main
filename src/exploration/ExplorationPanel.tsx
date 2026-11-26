import { useEffect, useState } from "react";
import OBR, { isImage, Item, Metadata } from "@owlbear-rodeo/sdk";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import LocalFireDepartmentRoundedIcon from "@mui/icons-material/LocalFireDepartmentRounded";
import TerrainRoundedIcon from "@mui/icons-material/TerrainRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import WbTwilightRoundedIcon from "@mui/icons-material/WbTwilightRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import CloudQueueRoundedIcon from "@mui/icons-material/CloudQueueRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import AcUnitRoundedIcon from "@mui/icons-material/AcUnitRounded";
import WaterRoundedIcon from "@mui/icons-material/WaterRounded";
import CompressRoundedIcon from "@mui/icons-material/CompressRounded";
import FilterHdrRoundedIcon from "@mui/icons-material/FilterHdrRounded";
import AirRoundedIcon from "@mui/icons-material/AirRounded";
import UmbrellaRoundedIcon from "@mui/icons-material/UmbrellaRounded";
import SevereColdRoundedIcon from "@mui/icons-material/SevereColdRounded";
import WhatshotRoundedIcon from "@mui/icons-material/WhatshotRounded";
import ScienceRoundedIcon from "@mui/icons-material/ScienceRounded";
import DoNotDisturbAltRoundedIcon from "@mui/icons-material/DoNotDisturbAltRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import NightsStayRoundedIcon from "@mui/icons-material/NightsStayRounded";
import {
  DEFAULT_COLLAB_STATE,
  ENV_RULE_PRESETS,
  TIME_PERIODS,
  WEATHER_OPTIONS,
  OfficialEnvPreset,
  RoomCollabState,
  SceneEnvRule,
  parseCollabState,
  saveCollabState,
  openCenteredSubModal,
} from "../helpers/roomCollabStore";
import {
  extractCharacterSnapshot,
  CharacterSheetSnapshot,
  executePartyRest,
  advanceTimeOnAllTokenStatuses,
} from "../helpers/characterSheetBridge";
import { TIME_MODAL_ID } from "../modals/TimeCommandModal";
import { SLIDESHOW_MODAL_ID, loadLocalChapters } from "../helpers/slideshowStore";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound } from "../helpers/sound";

interface PartyMember {
  id: string;
  name: string;
  url: string;
  snapshot: CharacterSheetSnapshot;
}

const ENV_GROUPS: Array<OfficialEnvPreset["group"]> = [
  "光照與遮蔽",
  "地形與空間",
  "氣候與災害",
  "魔法領域",
];

function renderEnvIcon(iconKey: string) {
  switch (iconKey) {
    case "dim":
      return <WbTwilightRoundedIcon sx={{ fontSize: 18 }} />;
    case "dark":
      return <DarkModeRoundedIcon sx={{ fontSize: 18 }} />;
    case "fog":
      return <CloudQueueRoundedIcon sx={{ fontSize: 18 }} />;
    case "smoke":
      return <VisibilityOffRoundedIcon sx={{ fontSize: 18 }} />;
    case "ice":
      return <AcUnitRoundedIcon sx={{ fontSize: 18 }} />;
    case "water":
      return <WaterRoundedIcon sx={{ fontSize: 18 }} />;
    case "squeeze":
      return <CompressRoundedIcon sx={{ fontSize: 18 }} />;
    case "altitude":
      return <FilterHdrRoundedIcon sx={{ fontSize: 18 }} />;
    case "wind":
      return <AirRoundedIcon sx={{ fontSize: 18 }} />;
    case "rain":
      return <UmbrellaRoundedIcon sx={{ fontSize: 18 }} />;
    case "cold":
      return <SevereColdRoundedIcon sx={{ fontSize: 18 }} />;
    case "heat":
      return <WhatshotRoundedIcon sx={{ fontSize: 18 }} />;
    case "poison":
      return <ScienceRoundedIcon sx={{ fontSize: 18 }} />;
    case "antimagic":
      return <DoNotDisturbAltRoundedIcon sx={{ fontSize: 18 }} />;
    case "wild":
      return <AutoFixHighRoundedIcon sx={{ fontSize: 18 }} />;
    case "holy":
      return <AutoAwesomeRoundedIcon sx={{ fontSize: 18 }} />;
    case "unholy":
      return <NightsStayRoundedIcon sx={{ fontSize: 18 }} />;
    case "terrain":
    default:
      return <TerrainRoundedIcon sx={{ fontSize: 18 }} />;
  }
}

export function ExplorationPanel({
  role,
  boundTokenId,
}: {
  role: "GM" | "PLAYER";
  boundTokenId?: string | null;
}) {
  const [subTab, setSubTab] = useState<"camp" | "env">("camp");
  const [state, setState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [partyMembers, setPartyMembers] = useState<PartyMember[]>([]);
  const [chapterCount, setChapterCount] = useState(0);
  const [isResting, setIsResting] = useState(false);

  useEffect(() => {
    setChapterCount(loadLocalChapters(role === "GM").length);

    const apply = (meta: Metadata) => setState(parseCollabState(meta));
    OBR.room.getMetadata().then(apply);
    const unsubRoom = OBR.room.onMetadataChange(apply);

    const parseParty = (items: Item[]) => {
      const candidates: Array<{ member: PartyMember; isPlayerCat: boolean }> = [];
      for (const item of items) {
        if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
        const meta = (item.metadata || {}) as Record<string, any>;
        if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
        const snapshot = extractCharacterSnapshot(item);
        if (!snapshot.hasSheet || snapshot.sheetPermission !== "edit") continue;
        if (!item.visible && role !== "GM") continue;
        candidates.push({
          isPlayerCat: snapshot.sheetCategory === "player",
          member: {
            id: item.id,
            name: (item as any).text?.plainText || item.name || "未命名",
            url: item.image.url,
            snapshot,
          },
        });
      }
      const hasExplicitParty = candidates.some((c) => c.isPlayerCat);
      setPartyMembers(
        (hasExplicitParty ? candidates.filter((c) => c.isPlayerCat) : candidates).map((c) => c.member)
      );
    };

    OBR.scene.items.getItems().then(parseParty);
    const unsubScene = OBR.scene.items.onChange(parseParty);

    return () => {
      unsubRoom();
      unsubScene();
    };
  }, [role]);

  const commit = async (next: RoomCollabState) => {
    setState(next);
    await saveCollabState(next);
  };

  const toggleReadyMember = (tokenId: string) => {
    if (role !== "GM" && boundTokenId && boundTokenId !== tokenId) return;
    playClickSound();
    const cur = state.campRest.readyTokenIds;
    const nextIds = cur.includes(tokenId) ? cur.filter((id) => id !== tokenId) : [...cur, tokenId];
    commit({
      ...state,
      campRest: { ...state.campRest, readyTokenIds: nextIds },
    });
  };

  const handleCompleteCampRest = async () => {
    if (role !== "GM" || isResting || partyMembers.length === 0) return;
    playClickSound();
    setIsResting(true);

    try {
      const restKind = state.campRest.restType;
      const targetIds =
        state.campRest.readyTokenIds.length > 0
          ? state.campRest.readyTokenIds.filter((id) => partyMembers.some((m) => m.id === id))
          : partyMembers.map((m) => m.id);

      await executePartyRest(restKind, targetIds);

      let nextDay = state.day;
      let nextTimeIdx = state.timeIndex;
      let nextElapsed = state.elapsedMinutes;
      let nextTimers = state.timers;
      let nextDeadlines = state.deadlines;

      if (state.campRest.advanceClock) {
        const addedMinutes = restKind === "long" ? 480 : 60;
        nextElapsed += addedMinutes;

        nextTimers = state.timers.map((t) => ({
          ...t,
          remainingMin: Math.max(0, t.remainingMin - addedMinutes),
        }));

        if (restKind === "long") {
          nextTimeIdx += 2;
          if (nextTimeIdx >= TIME_PERIODS.length) {
            nextTimeIdx = nextTimeIdx % TIME_PERIODS.length;
            nextDay += 1;
            nextDeadlines = state.deadlines.map((d) => ({
              ...d,
              remainingDays: Math.max(0, d.remainingDays - 1),
            }));
          }
        }

        await advanceTimeOnAllTokenStatuses(addedMinutes);
      }

      await commit({
        ...state,
        day: nextDay,
        timeIndex: nextTimeIdx,
        elapsedMinutes: nextElapsed,
        timers: nextTimers,
        deadlines: nextDeadlines,
        campRest: { ...state.campRest, readyTokenIds: [] },
      });

      OBR.notification
        .show(
          restKind === "long"
            ? `已完成長休！${targetIds.length} 名冒險者生命、法術位與職業資源已全面恢復`
            : `已完成短休！${targetIds.length} 名冒險者短休資源已恢復`,
          "SUCCESS"
        )
        .catch(() => {});
    } finally {
      setIsResting(false);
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

  const period = TIME_PERIODS[state.timeIndex] || TIME_PERIODS[0];
  const nearestDeadline = state.deadlines.find((d) => d.remainingDays > 0);
  const restType = state.campRest.restType;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden", px: 1.5, pb: 1.5 }}>
      {/* Slim dual-shortcut top bar: Time Command + Story Slideshow */}
      <Stack direction="row" spacing={0.75} mb={1} sx={{ flexShrink: 0 }}>
        <Box
          onClick={() => {
            playClickSound();
            openCenteredSubModal(TIME_MODAL_ID, "time=true", 680, 520);
          }}
          sx={{
            flex: 1,
            minWidth: 0,
            px: 1.25,
            py: 0.75,
            borderRadius: 2.5,
            background: period.cardGradient,
            border: "1px solid rgba(255,255,255,0.14)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 0.75,
            "&:hover": { filter: "brightness(1.12)" },
          }}
        >
          <Stack direction="row" alignItems="center" spacing={0.6} sx={{ minWidth: 0 }}>
            <AccessTimeRoundedIcon sx={{ fontSize: 15, color: period.accent, flexShrink: 0 }} />
            <Typography sx={{ fontSize: 12, fontWeight: 900, color: "white" }} noWrap>
              D{state.day}・{period.label}・{WEATHER_OPTIONS[state.weatherIndex]}
            </Typography>
          </Stack>
          {nearestDeadline && (
            <Typography sx={{ fontSize: 10, fontWeight: "bold", color: "#fda4af", flexShrink: 0 }}>
              {nearestDeadline.remainingDays}d
            </Typography>
          )}
        </Box>

        <Button
          size="small"
          startIcon={<TheatersRoundedIcon sx={{ fontSize: 15 }} />}
          onClick={() => {
            playClickSound();
            openCenteredSubModal(
              SLIDESHOW_MODAL_ID,
              `slideshow=true&mode=${role === "GM" ? "workshop" : "replay"}`,
              960,
              680
            );
          }}
          sx={{
            borderRadius: 2.5,
            px: 1.4,
            fontSize: 11,
            fontWeight: 900,
            bgcolor: "rgba(187,153,255,0.2)",
            color: "#e9d5ff",
            border: "1px solid rgba(187,153,255,0.42)",
            whiteSpace: "nowrap",
            flexShrink: 0,
            "&:hover": { bgcolor: "rgba(187,153,255,0.34)" },
          }}
        >
          {role === "GM" ? "幻燈片" : `回顧 ${chapterCount}`}
        </Button>
      </Stack>

      {/* Clean 2-tab switch: Camp Rest / Official Environments */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 0.5,
          p: 0.45,
          mb: 1.25,
          borderRadius: 99,
          bgcolor: "rgba(0,0,0,0.3)",
          border: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
        }}
      >
        {[
          { id: "camp", label: "團隊休整", icon: <LocalFireDepartmentRoundedIcon sx={{ fontSize: 14 }} /> },
          { id: "env", label: `場景環境 (${state.envRules.length})`, icon: <TerrainRoundedIcon sx={{ fontSize: 14 }} /> },
        ].map((t) => {
          const active = subTab === t.id;
          return (
            <Button
              key={t.id}
              size="small"
              onClick={() => {
                playClickSound();
                setSubTab(t.id as any);
              }}
              startIcon={t.icon}
              sx={{
                borderRadius: 99,
                fontSize: 11,
                fontWeight: "bold",
                py: 0.45,
                bgcolor: active ? "#bb99ff" : "transparent",
                color: active ? "#0f172a" : "rgba(255,255,255,0.7)",
                "&:hover": {
                  bgcolor: active ? "#c9adff" : "rgba(255,255,255,0.08)",
                  color: active ? "#0f172a" : "white",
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
        {/* TAB 1: Party Camp & Rest Hub */}
        {subTab === "camp" && (
          <Stack spacing={1.25}>
            {/* Short / Long rest selector + clock sync toggle */}
            <Box
              sx={{
                p: 1.25,
                borderRadius: 3,
                bgcolor: "rgba(0,0,0,0.24)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <Stack direction="row" spacing={0.75} mb={1}>
                {(["short", "long"] as const).map((kind) => {
                  const active = restType === kind;
                  return (
                    <Button
                      key={kind}
                      fullWidth
                      size="small"
                      disabled={role !== "GM"}
                      onClick={() => {
                        playClickSound();
                        commit({ ...state, campRest: { ...state.campRest, restType: kind } });
                      }}
                      sx={{
                        borderRadius: 99,
                        fontSize: 12,
                        fontWeight: 900,
                        py: 0.5,
                        bgcolor: active
                          ? kind === "long"
                            ? "#38bdf8"
                            : "#34d399"
                          : "rgba(255,255,255,0.06)",
                        color: active ? "#0f172a" : "rgba(255,255,255,0.65)",
                        "&:hover": {
                          bgcolor: active
                            ? kind === "long"
                              ? "#7dd3fc"
                              : "#6ee7b7"
                            : "rgba(255,255,255,0.12)",
                        },
                      }}
                    >
                      {kind === "short" ? "短休・1 小時" : "長休・8 小時"}
                    </Button>
                  );
                })}
              </Stack>

              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.65)" }}>
                  {restType === "long"
                    ? "恢復滿血、生命骰、法術位、資源並減 1 級力竭"
                    : "重置所有短休職業能力與充能資源"}
                </Typography>
                {role === "GM" && (
                  <Chip
                    size="small"
                    label={state.campRest.advanceClock ? "推進時間" : "不推進"}
                    onClick={() => {
                      playClickSound();
                      commit({
                        ...state,
                        campRest: { ...state.campRest, advanceClock: !state.campRest.advanceClock },
                      });
                    }}
                    sx={{
                      height: 22,
                      fontSize: 10,
                      fontWeight: "bold",
                      flexShrink: 0,
                      ml: 1,
                      bgcolor: state.campRest.advanceClock ? "rgba(187,153,255,0.22)" : "rgba(255,255,255,0.07)",
                      color: state.campRest.advanceClock ? "#e9d5ff" : "rgba(255,255,255,0.5)",
                      "&:hover": { bgcolor: "rgba(187,153,255,0.34)" },
                    }}
                  />
                )}
              </Stack>
            </Box>

            {/* Party readiness list */}
            {partyMembers.length === 0 ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.4)", py: 5 }}>
                場景中尚未偵測到冒險小隊成員
              </Typography>
            ) : (
              <Stack spacing={0.75}>
                {partyMembers.map((member) => {
                  const isReady = state.campRest.readyTokenIds.includes(member.id);
                  const canClick = role === "GM" || !boundTokenId || boundTokenId === member.id;

                  return (
                    <Box
                      key={member.id}
                      onClick={() => canClick && toggleReadyMember(member.id)}
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        px: 1.2,
                        py: 0.85,
                        borderRadius: 2.5,
                        cursor: canClick ? "pointer" : "default",
                        bgcolor: isReady ? "rgba(16,185,129,0.14)" : "rgba(255,255,255,0.04)",
                        border: isReady ? "1px solid rgba(52,211,153,0.45)" : "1px solid rgba(255,255,255,0.07)",
                        transition: "all 0.15s",
                        "&:hover": canClick ? { bgcolor: isReady ? "rgba(16,185,129,0.22)" : "rgba(255,255,255,0.08)" } : {},
                      }}
                    >
                      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
                        <Avatar src={member.url} sx={{ width: 28, height: 28 }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontSize: 13, fontWeight: "bold", color: "white" }} noWrap>
                            {member.name}
                          </Typography>
                          <Stack direction="row" spacing={0.75} alignItems="center">
                            {member.snapshot.maxHp > 0 && (
                              <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: "#94a3b8" }}>
                                HP {member.snapshot.hp}/{member.snapshot.maxHp}
                              </Typography>
                            )}
                            {member.snapshot.exhaustion > 0 && (
                              <Typography sx={{ fontSize: 10, fontWeight: "bold", color: "#fda4af" }}>
                                力竭 {member.snapshot.exhaustion}
                              </Typography>
                            )}
                          </Stack>
                        </Box>
                      </Stack>

                      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ flexShrink: 0 }}>
                        <Typography sx={{ fontSize: 11, fontWeight: "bold", color: isReady ? "#34d399" : "rgba(255,255,255,0.45)" }}>
                          {isReady ? "已就緒" : "未就緒"}
                        </Typography>
                        {isReady ? (
                          <CheckCircleRoundedIcon sx={{ fontSize: 18, color: "#34d399" }} />
                        ) : (
                          <RadioButtonUncheckedRoundedIcon sx={{ fontSize: 18, color: "rgba(255,255,255,0.3)" }} />
                        )}
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            )}

            {/* GM trigger rest execution */}
            {role === "GM" && partyMembers.length > 0 && (
              <Button
                fullWidth
                disabled={isResting}
                onClick={handleCompleteCampRest}
                startIcon={<LocalFireDepartmentRoundedIcon />}
                sx={{
                  mt: 0.5,
                  borderRadius: 99,
                  py: 0.9,
                  fontSize: 12,
                  fontWeight: 900,
                  bgcolor: restType === "long" ? "#38bdf8" : "#34d399",
                  color: "#0f172a",
                  "&:hover": { bgcolor: restType === "long" ? "#7dd3fc" : "#6ee7b7" },
                }}
              >
                {state.campRest.readyTokenIds.length > 0
                  ? `執行${restType === "long" ? "長休" : "短休"}（套用至已就緒 ${state.campRest.readyTokenIds.length} 人）`
                  : `執行全隊${restType === "long" ? "長休" : "短休"}`}
              </Button>
            )}
          </Stack>
        )}

        {/* TAB 2: Official D&D 2024 Scene Environment Rules */}
        {subTab === "env" && (
          <Stack spacing={1.5}>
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
                    color: "rgba(255,255,255,0.68)",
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
                  <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8", mb: 0.75, px: 0.25 }}>
                    {groupName}
                  </Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 0.75 }}>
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
                              py: 0.9,
                              px: 0.4,
                              borderRadius: 2.5,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 0.4,
                              cursor: role === "GM" ? "pointer" : "default",
                              bgcolor: active ? `${color}26` : "rgba(0,0,0,0.26)",
                              border: active ? `1.5px solid ${color}` : "1px solid rgba(255,255,255,0.08)",
                              color: active ? color : "rgba(255,255,255,0.52)",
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
                            {renderEnvIcon(preset.iconKey)}
                            <Typography sx={{ fontSize: 10, fontWeight: "bold", color: active ? color : "#cbd5e1" }} noWrap>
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
      </Box>
    </Box>
  );
}