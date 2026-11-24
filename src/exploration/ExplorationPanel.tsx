import { useEffect, useState } from "react";
import OBR, { isImage, Item, Metadata } from "@owlbear-rodeo/sdk";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import TerrainRoundedIcon from "@mui/icons-material/TerrainRounded";
import CasinoRoundedIcon from "@mui/icons-material/CasinoRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import WbTwilightRoundedIcon from "@mui/icons-material/WbTwilightRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import AirRoundedIcon from "@mui/icons-material/AirRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import DoNotDisturbAltRoundedIcon from "@mui/icons-material/DoNotDisturbAltRounded";
import {
  DEFAULT_COLLAB_STATE,
  ENV_RULE_PRESETS,
  TIME_PERIODS,
  WEATHER_OPTIONS,
  ProgressClock,
  RoomCollabState,
  SceneEnvRule,
  RollAdvantageMode,
  GroupCheckResolution,
  GroupCheckResult,
  parseCollabState,
  saveCollabState,
  openCenteredSubModal,
} from "../helpers/roomCollabStore";
import {
  extractCharacterSnapshot,
  CharacterSheetSnapshot,
} from "../helpers/characterSheetBridge";
import { TIME_MODAL_ID } from "../modals/TimeCommandModal";
import { SLIDESHOW_MODAL_ID, loadLocalChapters } from "../helpers/slideshowStore";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import { playClickSound, playRollSound } from "../helpers/sound";

const CHECK_TYPES = [
  { id: "stealth", label: "隱匿", kind: "skill" },
  { id: "perception", label: "察覺", kind: "skill" },
  { id: "investigation", label: "調查", kind: "skill" },
  { id: "insight", label: "洞悉", kind: "skill" },
  { id: "athletics", label: "運動", kind: "skill" },
  { id: "acrobatics", label: "體操", kind: "skill" },
  { id: "str", label: "力豁", kind: "save" },
  { id: "dex", label: "敏豁", kind: "save" },
  { id: "con", label: "體豁", kind: "save" },
  { id: "wis", label: "感豁", kind: "save" },
] as const;

const CLOCK_COLORS = ["#bb99ff", "#fb7185", "#fbbf24", "#38bdf8", "#34d399"];

interface PartyTokenInfo {
  id: string;
  name: string;
  url: string;
  snapshot: CharacterSheetSnapshot;
}

function renderEnvGlyph(iconKey?: string) {
  switch (iconKey) {
    case "dim":
      return <WbTwilightRoundedIcon sx={{ fontSize: 18 }} />;
    case "dark":
      return <DarkModeRoundedIcon sx={{ fontSize: 18 }} />;
    case "wind":
      return <AirRoundedIcon sx={{ fontSize: 18 }} />;
    case "holy":
      return <AutoAwesomeRoundedIcon sx={{ fontSize: 18 }} />;
    case "antimagic":
      return <DoNotDisturbAltRoundedIcon sx={{ fontSize: 18 }} />;
    case "terrain":
    default:
      return <TerrainRoundedIcon sx={{ fontSize: 18 }} />;
  }
}

function SvgProgressClock({
  segments,
  filled,
  color,
  size = 64,
}: {
  segments: number;
  filled: number;
  color: string;
  size?: number;
}) {
  const r = 24;
  const cx = 28;
  const cy = 28;
  const slices = [];

  for (let i = 0; i < segments; i++) {
    const startAngle = (i * 2 * Math.PI) / segments - Math.PI / 2;
    const endAngle = ((i + 1) * 2 * Math.PI) / segments - Math.PI / 2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
    const pathData = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    const isFilled = i < filled;
    slices.push(
      <path
        key={i}
        d={pathData}
        fill={isFilled ? color : "rgba(255,255,255,0.06)"}
        fillOpacity={isFilled ? 0.85 : 1}
        stroke="#1b1f31"
        strokeWidth={2}
      />
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 56 56" style={{ flexShrink: 0 }}>
      {slices}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={1.5} />
    </svg>
  );
}

function rollWithMode(bonus: number, mode: RollAdvantageMode): GroupCheckResult {
  const r1 = Math.floor(Math.random() * 20) + 1;
  if (mode === "normal") {
    return { raw: r1, rolls: [r1], total: r1 + bonus };
  }
  const r2 = Math.floor(Math.random() * 20) + 1;
  const chosen = mode === "advantage" ? Math.max(r1, r2) : Math.min(r1, r2);
  return { raw: chosen, rolls: [r1, r2], total: chosen + bonus };
}

export function ExplorationPanel({
  role,
  boundTokenId,
}: {
  role: "GM" | "PLAYER";
  boundTokenId?: string | null;
}) {
  const [subTab, setSubTab] = useState<"check" | "scene">("check");
  const [state, setState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [partyTokens, setPartyTokens] = useState<PartyTokenInfo[]>([]);
  const [chapterCount, setChapterCount] = useState(0);

  // Clock drafts
  const [clockNameDraft, setClockNameDraft] = useState("");
  const [clockSegmentsDraft, setClockSegmentsDraft] = useState<4 | 6 | 8 | 12>(6);

  // Expanded group check drafts
  const [checkTypeDraft, setCheckTypeDraft] = useState("stealth");
  const [checkTitleDraft, setCheckTitleDraft] = useState("");
  const [checkDcVal, setCheckDcVal] = useState(12);
  const [checkHideDc, setCheckHideDc] = useState(true);
  const [checkAdvMode, setCheckAdvMode] = useState<RollAdvantageMode>("normal");
  const [checkResMode, setCheckResMode] = useState<GroupCheckResolution>("individual");
  const [rollingValues, setRollingValues] = useState<Record<string, number>>({});

  useEffect(() => {
    setChapterCount(loadLocalChapters(role === "GM").length);

    const apply = (meta: Metadata) => setState(parseCollabState(meta));
    OBR.room.getMetadata().then(apply);
    const unsubRoom = OBR.room.onMetadataChange(apply);

    const parseParty = (items: Item[]) => {
      const list: PartyTokenInfo[] = [];
      for (const item of items) {
        if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
        const meta = (item.metadata || {}) as Record<string, any>;
        if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
        const snapshot = extractCharacterSnapshot(item);
        const isParty = snapshot.hasSheet && snapshot.sheetPermission === "edit";
        if (!isParty) continue;
        if (!item.visible && role !== "GM") continue;
        list.push({
          id: item.id,
          name: (item as any).text?.plainText || item.name || "未命名",
          url: item.image.url,
          snapshot,
        });
      }
      setPartyTokens(list);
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

  const togglePresetEnvRule = (preset: (typeof ENV_RULE_PRESETS)[number]) => {
    if (role !== "GM") return;
    playClickSound();
    const exists = state.envRules.some((r) => r.label === preset.label);
    const nextRules: SceneEnvRule[] = exists
      ? state.envRules.filter((r) => r.label !== preset.label)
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

  const addClock = () => {
    if (role !== "GM" || !clockNameDraft.trim()) return;
    playClickSound();
    const entry: ProgressClock = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: clockNameDraft.trim(),
      segments: clockSegmentsDraft,
      filled: 0,
      color: CLOCK_COLORS[state.clocks.length % CLOCK_COLORS.length],
    };
    commit({ ...state, clocks: [...state.clocks, entry] });
    setClockNameDraft("");
  };

  const stepClock = (clockId: string, delta: number) => {
    if (role !== "GM") return;
    playClickSound();
    const nextClocks = state.clocks.map((c) =>
      c.id === clockId ? { ...c, filled: Math.max(0, Math.min(c.segments, c.filled + delta)) } : c
    );
    commit({ ...state, clocks: nextClocks });
  };

  const startGroupCheck = () => {
    if (role !== "GM") return;
    playClickSound();
    const def = CHECK_TYPES.find((c) => c.id === checkTypeDraft) || CHECK_TYPES[0];
    commit({
      ...state,
      groupCheck: {
        active: true,
        checkId: Date.now().toString(36),
        typeId: def.id,
        label: def.label,
        customTitle: checkTitleDraft.trim(),
        kind: def.kind,
        dc: checkDcVal,
        hideDc: checkHideDc,
        advantageMode: checkAdvMode,
        resolutionMode: checkResMode,
        results: {},
      },
    });
    setCheckTitleDraft("");
  };

  // Play roll.mp3 and spin numbers before committing true d20 result
  const rollAnimatedForMembers = (targets: PartyTokenInfo[]) => {
    if (targets.length === 0) return;
    playRollSound();
    const gc = state.groupCheck;
    const finalResults: Record<string, GroupCheckResult> = {};

    for (const member of targets) {
      const bonus =
        gc.kind === "save"
          ? member.snapshot.saveBonuses[gc.typeId] || 0
          : member.snapshot.skillBonuses[gc.typeId] || 0;
      finalResults[member.id] = rollWithMode(bonus, gc.advantageMode);
    }

    let ticks = 0;
    const interval = window.setInterval(() => {
      ticks += 1;
      const frame: Record<string, number> = {};
      for (const m of targets) {
        frame[m.id] = Math.floor(Math.random() * 20) + 1;
      }
      setRollingValues((prev) => ({ ...prev, ...frame }));

      if (ticks >= 10) {
        window.clearInterval(interval);
        setRollingValues((prev) => {
          const cleaned = { ...prev };
          for (const m of targets) delete cleaned[m.id];
          return cleaned;
        });
        commit({
          ...state,
          groupCheck: {
            ...gc,
            results: { ...gc.results, ...finalResults },
          },
        });
      }
    }, 60);
  };

  const period = TIME_PERIODS[state.timeIndex] || TIME_PERIODS[0];
  const nearestDeadline = state.deadlines.find((d) => d.remainingDays > 0);
  const formatBonus = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

  const gc = state.groupCheck;
  const passCount = partyTokens.filter((m) => {
    const r = gc.results[m.id];
    return r && r.total >= gc.dc;
  }).length;
  const rolledCount = partyTokens.filter((m) => Boolean(gc.results[m.id])).length;
  const majorityNeeded = Math.ceil(partyTokens.length / 2);
  const canSeeOutcome = role === "GM" || !gc.hideDc;

  const passWebmUrl = `${import.meta.env.BASE_URL}UI_Ability_Check_D20_01_Static_Pass_Green.webm`;
  const failWebmUrl = `${import.meta.env.BASE_URL}UI_Ability_Check_D20_01_Static_Fail_Red.webm`;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden", px: 1.5, pb: 1.5 }}>
      {/* Slim dual-shortcut top bar: Time Command + Story Slideshow Theater */}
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
            "&:hover": { filter: "brightness(1.1)" },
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
              920,
              680
            );
          }}
          sx={{
            borderRadius: 2.5,
            px: 1.4,
            fontSize: 11,
            fontWeight: 900,
            bgcolor: "rgba(187,153,255,0.18)",
            color: "#e9d5ff",
            border: "1px solid rgba(187,153,255,0.4)",
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {role === "GM" ? "幻燈片" : `回顧 ${chapterCount}`}
        </Button>
      </Stack>

      {/* Clean 2-tab switch: Group Check / Scene & Clocks */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 0.5,
          p: 0.5,
          mb: 1.25,
          borderRadius: 99,
          bgcolor: "rgba(0,0,0,0.28)",
          border: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
        }}
      >
        {[
          { id: "check", label: "集體檢定", icon: <CasinoRoundedIcon sx={{ fontSize: 14 }} />, dot: gc.active },
          { id: "scene", label: "環境與進度", icon: <TerrainRoundedIcon sx={{ fontSize: 14 }} />, dot: false },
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
                position: "relative",
                borderRadius: 99,
                fontSize: 11,
                fontWeight: "bold",
                py: 0.5,
                bgcolor: active ? "#bb99ff" : "transparent",
                color: active ? "#0f172a" : "rgba(255,255,255,0.7)",
              }}
            >
              {t.label}
              {t.dot && !active && (
                <span
                  className="status-orb-pulse"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    backgroundColor: "#34d399",
                    marginLeft: 6,
                    display: "inline-block",
                  }}
                />
              )}
            </Button>
          );
        })}
      </Box>

      {/* Scrollable body */}
      <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
        {/* TAB 1: Expanded Animated Group Check */}
        {subTab === "check" && (
          <Stack spacing={1.25}>
            {role === "GM" && (
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: 3,
                  bgcolor: "rgba(0,0,0,0.24)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <Stack spacing={0.9}>
                  <Stack direction="row" spacing={0.6} alignItems="center">
                    <select
                      value={checkTypeDraft}
                      onChange={(e) => setCheckTypeDraft(e.target.value)}
                      className="w-24 rounded-full bg-black/40 border border-white/15 px-2.5 py-1.5 text-xs font-bold text-white outline-none"
                    >
                      {CHECK_TYPES.map((c) => (
                        <option key={c.id} value={c.id} className="bg-[#222639]">
                          {c.label}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={checkTitleDraft}
                      onChange={(e) => setCheckTitleDraft(e.target.value)}
                      placeholder="情境標題，選填"
                      className="flex-1 min-w-0 rounded-full bg-black/40 border border-white/15 px-3 py-1.5 text-xs text-white outline-none focus:border-[#bb99ff]"
                    />
                  </Stack>

                  <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.5} flexWrap="wrap" useFlexGap>
                    {/* DC stepper without native arrows */}
                    <Stack direction="row" alignItems="center" sx={{ bgcolor: "rgba(0,0,0,0.38)", borderRadius: 99, px: 0.5, border: "1px solid rgba(255,255,255,0.12)" }}>
                      <Button size="small" onClick={() => { playClickSound(); setCheckDcVal((v) => Math.max(1, v - 1)); }} sx={{ minWidth: 20, p: 0, color: "white" }}>-</Button>
                      <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: 900, color: "#fcd34d", px: 0.4 }}>
                        DC {checkDcVal}
                      </Typography>
                      <Button size="small" onClick={() => { playClickSound(); setCheckDcVal((v) => Math.min(35, v + 1)); }} sx={{ minWidth: 20, p: 0, color: "white" }}>+</Button>
                    </Stack>

                    {/* Advantage / Normal / Disadvantage cycle */}
                    <Chip
                      size="small"
                      label={checkAdvMode === "advantage" ? "優勢" : checkAdvMode === "disadvantage" ? "劣勢" : "一般"}
                      onClick={() => {
                        playClickSound();
                        setCheckAdvMode((m) =>
                          m === "normal" ? "advantage" : m === "advantage" ? "disadvantage" : "normal"
                        );
                      }}
                      sx={{
                        height: 24,
                        fontSize: 10,
                        fontWeight: "bold",
                        bgcolor:
                          checkAdvMode === "advantage"
                            ? "rgba(52,211,153,0.22)"
                            : checkAdvMode === "disadvantage"
                            ? "rgba(244,63,94,0.22)"
                            : "rgba(255,255,255,0.08)",
                        color:
                          checkAdvMode === "advantage"
                            ? "#34d399"
                            : checkAdvMode === "disadvantage"
                            ? "#fda4af"
                            : "white",
                      }}
                    />

                    {/* Group majority vs Individual */}
                    <Chip
                      size="small"
                      label={checkResMode === "group" ? "過半成功" : "各自結算"}
                      onClick={() => {
                        playClickSound();
                        setCheckResMode((m) => (m === "individual" ? "group" : "individual"));
                      }}
                      sx={{
                        height: 24,
                        fontSize: 10,
                        fontWeight: "bold",
                        bgcolor: checkResMode === "group" ? "rgba(56,189,248,0.2)" : "rgba(255,255,255,0.08)",
                        color: checkResMode === "group" ? "#7dd3fc" : "rgba(255,255,255,0.75)",
                      }}
                    />

                    {/* Public or Hidden DC */}
                    <FloatingHoverCard content={checkHideDc ? "DC 對玩家保密" : "DC 對玩家公開"} cardWidth={120}>
                      <IconButton
                        size="small"
                        onClick={() => {
                          playClickSound();
                          setCheckHideDc((p) => !p);
                        }}
                        sx={{ p: 0.4, color: checkHideDc ? "rgba(255,255,255,0.45)" : "#34d399" }}
                      >
                        {checkHideDc ? <VisibilityOffRoundedIcon sx={{ fontSize: 16 }} /> : <VisibilityRoundedIcon sx={{ fontSize: 16 }} />}
                      </IconButton>
                    </FloatingHoverCard>

                    <Button
                      size="small"
                      onClick={startGroupCheck}
                      sx={{ borderRadius: 99, bgcolor: "#bb99ff", color: "#0f172a", fontWeight: 900, fontSize: 11, px: 1.75, minWidth: 0 }}
                    >
                      發起
                    </Button>
                  </Stack>
                </Stack>
              </Box>
            )}

            {!gc.active ? (
              <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.4)", py: 5 }}>
                尚無進行中的集體檢定
              </Typography>
            ) : (
              <>
                {/* Active check summary banner */}
                <Box
                  sx={{
                    px: 1.4,
                    py: 0.9,
                    borderRadius: 2.5,
                    bgcolor: "rgba(187,153,255,0.14)",
                    border: "1px solid rgba(187,153,255,0.35)",
                  }}
                >
                  <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 900, color: "#f3e8ff" }} noWrap>
                        {gc.customTitle || `${gc.label}檢定`}
                      </Typography>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Typography sx={{ fontSize: 10, fontWeight: "bold", color: "#cbd5e1" }}>
                          {gc.label}・DC {canSeeOutcome ? gc.dc : "保密"}
                        </Typography>
                        {gc.advantageMode !== "normal" && (
                          <Typography sx={{ fontSize: 10, fontWeight: "bold", color: gc.advantageMode === "advantage" ? "#34d399" : "#fb7185" }}>
                            ・{gc.advantageMode === "advantage" ? "優勢" : "劣勢"}
                          </Typography>
                        )}
                      </Stack>
                    </Box>

                    {role === "GM" && (
                      <Stack direction="row" spacing={0.4} sx={{ flexShrink: 0 }}>
                        <Button
                          size="small"
                          onClick={() => {
                            const pending = partyTokens.filter((m) => !gc.results[m.id]);
                            rollAnimatedForMembers(pending);
                          }}
                          sx={{ fontSize: 11, fontWeight: "bold", color: "#7dd3fc", minWidth: 0, px: 0.75 }}
                        >
                          代擲
                        </Button>
                        <Button
                          size="small"
                          onClick={() => {
                            playClickSound();
                            commit({ ...state, groupCheck: { ...gc, active: false, results: {} } });
                          }}
                          sx={{ fontSize: 11, fontWeight: "bold", color: "#fda4af", minWidth: 0, px: 0.75 }}
                        >
                          結束
                        </Button>
                      </Stack>
                    )}
                  </Stack>

                  {canSeeOutcome && rolledCount > 0 && (
                    <Stack direction="row" alignItems="center" justifyContent="space-between" mt={0.6} pt={0.6} sx={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                      <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: "#e2e8f0" }}>
                        通過 {passCount} / {partyTokens.length}
                      </Typography>
                      {gc.resolutionMode === "group" && rolledCount === partyTokens.length && (
                        <Typography
                          sx={{
                            fontSize: 11,
                            fontWeight: 900,
                            color: passCount >= majorityNeeded ? "#34d399" : "#fb7185",
                          }}
                        >
                          {passCount >= majorityNeeded ? "團體檢定通過" : "團體檢定失敗"}
                        </Typography>
                      )}
                    </Stack>
                  )}
                </Box>

                {/* Member roll rows with pass/fail webm animations */}
                <Stack spacing={0.75}>
                  {partyTokens.map((member) => {
                    const isRolling = rollingValues[member.id] !== undefined;
                    const res = gc.results[member.id];
                    const bonus =
                      gc.kind === "save"
                        ? member.snapshot.saveBonuses[gc.typeId] || 0
                        : member.snapshot.skillBonuses[gc.typeId] || 0;
                    const passed = res ? res.total >= gc.dc : false;
                    const isMe = boundTokenId === member.id;

                    return (
                      <Box
                        key={member.id}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          px: 1.15,
                          py: 0.85,
                          borderRadius: 2.5,
                          bgcolor: isMe ? "rgba(56,189,248,0.1)" : "rgba(255,255,255,0.04)",
                          border: isMe
                            ? "1px solid rgba(56,189,248,0.35)"
                            : "1px solid rgba(255,255,255,0.07)",
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0, flex: 1 }}>
                          <Avatar src={member.url} sx={{ width: 28, height: 28 }} />
                          <Typography sx={{ fontSize: 13, fontWeight: "bold", color: "white" }} noWrap>
                            {member.name}
                          </Typography>
                          <Typography sx={{ fontSize: 11, fontFamily: "monospace", color: "#94a3b8" }}>
                            {formatBonus(bonus)}
                          </Typography>
                        </Stack>

                        {isRolling ? (
                          <Box
                            sx={{
                              px: 1.5,
                              py: 0.25,
                              borderRadius: 99,
                              bgcolor: "rgba(187,153,255,0.25)",
                              color: "#e9d5ff",
                              fontFamily: "monospace",
                              fontWeight: 900,
                              fontSize: 15,
                            }}
                          >
                            {rollingValues[member.id]}
                          </Box>
                        ) : res ? (
                          <FloatingHoverCard
                            cardWidth={175}
                            content={
                              <Box>
                                <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "#bb99ff" }}>
                                  擲骰明細
                                </Typography>
                                <Typography sx={{ fontSize: 11, color: "#e2e8f0", mt: 0.25 }}>
                                  骰面：{(res.rolls || [res.raw]).join(" / ")}（取 {res.raw}）
                                </Typography>
                                <Typography sx={{ fontSize: 11, color: "#94a3b8" }}>
                                  調整值：{formatBonus(bonus)}
                                </Typography>
                              </Box>
                            }
                          >
                            <Stack direction="row" alignItems="center" spacing={0.75}>
                              <Typography
                                sx={{
                                  fontSize: 16,
                                  fontWeight: 900,
                                  fontFamily: "monospace",
                                  color: res.raw === 20 ? "#34d399" : res.raw === 1 ? "#fb7185" : "white",
                                }}
                              >
                                {res.total}
                              </Typography>
                              {canSeeOutcome && (
                                <video
                                  key={`${gc.checkId}-${member.id}-${passed ? "pass" : "fail"}`}
                                  src={passed ? passWebmUrl : failWebmUrl}
                                  autoPlay
                                  muted
                                  playsInline
                                  style={{ width: 28, height: 28, objectFit: "contain", pointerEvents: "none" }}
                                />
                              )}
                            </Stack>
                          </FloatingHoverCard>
                        ) : (
                          <Button
                            size="small"
                            onClick={() => rollAnimatedForMembers([member])}
                            sx={{
                              borderRadius: 99,
                              bgcolor: "rgba(56,189,248,0.22)",
                              color: "#7dd3fc",
                              fontSize: 11,
                              fontWeight: "bold",
                              px: 1.5,
                              py: 0.25,
                              minWidth: 0,
                            }}
                          >
                            擲骰
                          </Button>
                        )}
                      </Box>
                    );
                  })}
                </Stack>
              </>
            )}
          </Stack>
        )}

        {/* TAB 2: Iconized Environment Toggles + Clean Circular Progress Clocks */}
        {subTab === "scene" && (
          <Stack spacing={2}>
            {/* Pure icon environment toggle bar */}
            <Box>
              <Stack direction="row" alignItems="center" spacing={0.5} mb={0.9}>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>
                  場景環境
                </Typography>
                <FloatingHoverCard
                  cardWidth={200}
                  content="點亮圖標即同步於戰鬥與探索頂部顯示，滑鼠移至圖標即可檢視環境規則。"
                >
                  <HelpOutlineRoundedIcon sx={{ fontSize: 14, color: "rgba(255,255,255,0.45)", cursor: "help" }} />
                </FloatingHoverCard>
              </Stack>

              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 0.75 }}>
                {ENV_RULE_PRESETS.map((preset) => {
                  const active = state.envRules.some((r) => r.label === preset.label);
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
                      cardWidth={195}
                      content={
                        <Box>
                          <Typography sx={{ fontSize: 12, fontWeight: 900, color }}>{preset.label}</Typography>
                          <Typography sx={{ fontSize: 11, color: "#cbd5e1", mt: 0.25 }}>{preset.detail}</Typography>
                        </Box>
                      }
                    >
                      <Box
                        onClick={() => togglePresetEnvRule(preset)}
                        sx={{
                          width: "100%",
                          aspectRatio: "1",
                          borderRadius: 2.5,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: role === "GM" ? "pointer" : "default",
                          bgcolor: active ? `${color}26` : "rgba(0,0,0,0.26)",
                          border: active ? `1.5px solid ${color}` : "1px solid rgba(255,255,255,0.08)",
                          color: active ? color : "rgba(255,255,255,0.42)",
                          boxShadow: active ? `0 0 10px ${color}44` : "none",
                          transition: "all 0.15s",
                        }}
                      >
                        {renderEnvGlyph(preset.iconKey)}
                      </Box>
                    </FloatingHoverCard>
                  );
                })}
              </Box>
            </Box>

            {/* Circular Progress Clocks */}
            <Box>
              <Stack direction="row" alignItems="center" spacing={0.5} mb={0.9}>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>
                  進度鐘
                </Typography>
                <FloatingHoverCard
                  cardWidth={200}
                  content="DM 左鍵點擊圓盤推進一格、右鍵退回一格，適合追蹤警戒度、儀式詠唱或追逐距離。"
                >
                  <HelpOutlineRoundedIcon sx={{ fontSize: 14, color: "rgba(255,255,255,0.45)", cursor: "help" }} />
                </FloatingHoverCard>
              </Stack>

              {role === "GM" && (
                <Stack direction="row" spacing={0.5} mb={1.25} alignItems="center">
                  <input
                    type="text"
                    value={clockNameDraft}
                    onChange={(e) => setClockNameDraft(e.target.value)}
                    placeholder="進度鐘名稱"
                    className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                  />
                  <Stack direction="row" spacing={0.3}>
                    {([4, 6, 8, 12] as const).map((seg) => (
                      <Chip
                        key={seg}
                        size="small"
                        label={seg}
                        onClick={() => {
                          playClickSound();
                          setClockSegmentsDraft(seg);
                        }}
                        sx={{
                          height: 24,
                          minWidth: 24,
                          fontSize: 10,
                          fontWeight: "bold",
                          bgcolor: clockSegmentsDraft === seg ? "#bb99ff" : "rgba(255,255,255,0.07)",
                          color: clockSegmentsDraft === seg ? "#0f172a" : "rgba(255,255,255,0.65)",
                        }}
                      />
                    ))}
                  </Stack>
                  <IconButton size="small" onClick={addClock} sx={{ bgcolor: "#bb99ff", color: "#0f172a" }}>
                    <AddRoundedIcon fontSize="small" />
                  </IconButton>
                </Stack>
              )}

              {state.clocks.length === 0 ? (
                <Typography sx={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", py: 4 }}>
                  尚無進行中的進度鐘
                </Typography>
              ) : (
                <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
                  {state.clocks.map((clk) => (
                    <Box
                      key={clk.id}
                      sx={{
                        p: 1.25,
                        borderRadius: 3,
                        bgcolor: "rgba(0,0,0,0.24)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 0.6,
                        position: "relative",
                      }}
                    >
                      {role === "GM" && (
                        <IconButton
                          size="small"
                          onClick={() => {
                            playClickSound();
                            commit({ ...state, clocks: state.clocks.filter((c) => c.id !== clk.id) });
                          }}
                          sx={{ position: "absolute", top: 4, right: 4, p: 0.25, color: "rgba(255,255,255,0.35)", "&:hover": { color: "#f87171" } }}
                        >
                          <DeleteOutlineRoundedIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      )}

                      <Box
                        onClick={() => stepClock(clk.id, 1)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          stepClock(clk.id, -1);
                        }}
                        sx={{ cursor: role === "GM" ? "pointer" : "default" }}
                      >
                        <SvgProgressClock segments={clk.segments} filled={clk.filled} color={clk.color} size={64} />
                      </Box>

                      <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "white", textAlign: "center", width: "100%" }} noWrap>
                        {clk.name}
                      </Typography>
                      <Typography sx={{ fontSize: 11, fontFamily: "monospace", fontWeight: "bold", color: clk.color }}>
                        {clk.filled} / {clk.segments}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </Stack>
        )}
      </Box>
    </Box>
  );
}