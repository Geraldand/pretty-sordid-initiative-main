import { useEffect, useState, useMemo } from "react";
import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";
import {
  Box,
  Stack,
  Typography,
  Avatar,
  Chip,
  Button,
  IconButton,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CasinoRoundedIcon from "@mui/icons-material/CasinoRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import CenterFocusStrongRoundedIcon from "@mui/icons-material/CenterFocusStrongRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import { getPluginId } from "../helpers/getPluginId";
import {
  StatusDurationUnit,
  StatusTone,
  TokenStatus,
  formatStatusDuration,
  cleanTokenStatus,
} from "../components/InitiativeItem";
import {
  DEFAULT_STATUSES,
  CustomStatusDef,
  STATUS_TONE_STYLES,
  findStatusDef,
} from "../helpers/statusConfig";
import { StatusIcon } from "../components/StatusIcon";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import {
  CharacterSheetSnapshot,
  extractCharacterSnapshot,
  getFuzzyHealthStatus,
  clearCharacterConcentration,
  clearLinkedConcentrationStatuses,
  updateCharacterDeathSaves,
  rollD20WithBonus,
} from "../helpers/characterSheetBridge";
import { playClickSound, playRollSound } from "../helpers/sound";
import { panToItem } from "../helpers/findItem";
import { openStatusWorkshopModal } from "../settings/SettingsButton";

export const UNIT_INSPECT_MODAL_ID = getPluginId("unit-inspect-modal");

const QUICK_DURATIONS: Array<{ label: string; duration: number; unit: StatusDurationUnit }> = [
  { label: "1回", duration: 1, unit: "round" },
  { label: "3回", duration: 3, unit: "round" },
  { label: "10分", duration: 10, unit: "minute" },
  { label: "1時", duration: 60, unit: "minute" },
  { label: "常駐", duration: -1, unit: "round" },
];

interface LinkedTargetInfo {
  tokenId: string;
  tokenName: string;
  statusName: string;
}

export function UnitInspectModal({ forcedTokenId }: { forcedTokenId?: string }) {
  const params = new URLSearchParams(window.location.search);
  const tokenId = forcedTokenId || params.get("id") || "";

  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [tokenItem, setTokenItem] = useState<Item | null>(null);
  const [linkedTargets, setLinkedTargets] = useState<LinkedTargetInfo[]>([]);
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [presetIdx, setPresetIdx] = useState(0);

  useEffect(() => {
    OBR.player.getRole().then(setRole);
    const unsubRole = OBR.player.onChange((p) => setRole(p.role));

    const loadRoom = async () => {
      const meta = await OBR.room.getMetadata();
      const custom = meta[getPluginId("customStatuses")] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    };
    loadRoom();
    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      const custom = meta[getPluginId("customStatuses")] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    });

    if (!tokenId) {
      return () => {
        unsubRole();
        unsubRoom();
      };
    }

    const syncFromScene = (items: Item[]) => {
      const found = items.find((i) => i.id === tokenId);
      if (found) setTokenItem(found);

      const metaKey = getPluginId("metadata");
      const linked: LinkedTargetInfo[] = [];
      for (const item of items) {
        if (!isImage(item)) continue;
        const m = item.metadata[metaKey] as { statuses?: TokenStatus[] } | undefined;
        if (!m || !Array.isArray(m.statuses)) continue;
        const name = (item as any).text?.plainText || item.name || "未命名";
        for (const st of m.statuses) {
          if (st.duration !== 0 && st.linkedCasterId === tokenId) {
            linked.push({ tokenId: item.id, tokenName: name, statusName: st.name });
          }
        }
      }
      setLinkedTargets(linked);
    };

    OBR.scene.items.getItems().then(syncFromScene);
    const unsubScene = OBR.scene.items.onChange(syncFromScene);

    return () => {
      unsubRole();
      unsubRoom();
      unsubScene();
    };
  }, [tokenId]);

  const allStatusDefs = useMemo(
    () => [
      ...DEFAULT_STATUSES,
      ...customStatuses.map((c) => ({
        name: c.name,
        conditionId: undefined,
        tone: (c.tone || "control") as StatusTone,
        iconKey: c.iconKey,
        iconUrl: c.iconUrl,
        category: c.category || "自訂",
        description: c.description || "",
      })),
    ],
    [customStatuses]
  );

  const closeSelf = () => {
    playClickSound();
    OBR.modal.close(UNIT_INSPECT_MODAL_ID).catch(() => {});
    OBR.popover.close(getPluginId("status-settings")).catch(() => {});
  };

  if (!tokenItem || !isImage(tokenItem)) {
    return (
      <Box sx={{ height: "100vh", width: "100vw", bgcolor: "#1e2235", color: "white", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography sx={{ fontSize: 13, color: "rgba(255,255,255,0.5)" }}>找不到目標單位</Typography>
      </Box>
    );
  }

  const initKey = getPluginId("metadata");
  const initMeta = (tokenItem.metadata[initKey] as Record<string, any>) || {};
  const tokenName = (tokenItem as any).text?.plainText || tokenItem.name || "未命名";
  const tokenUrl = tokenItem.image.url;
  const statuses: TokenStatus[] = Array.isArray(initMeta.statuses)
    ? initMeta.statuses.filter((s: TokenStatus) => s.duration !== 0)
    : [];
  const sheet: CharacterSheetSnapshot = extractCharacterSnapshot(tokenItem);

  const canSeeExact = role === "GM" || (sheet.hasSheet && sheet.sheetPermission === "edit");
  const canOperateSheet = role === "GM" || (sheet.hasSheet && sheet.sheetPermission === "edit");
  const isDowned = canSeeExact && sheet.hasSheet && sheet.maxHp > 0 && sheet.hp <= 0;
  const fuzzy = getFuzzyHealthStatus(sheet.hp, sheet.maxHp);

  const writeStatuses = async (nextStatuses: TokenStatus[]) => {
    const cleanedList = nextStatuses.map(cleanTokenStatus);
    await OBR.scene.items.updateItems([tokenItem.id], (items) => {
      if (items.length === 0) return;
      const existing = (items[0].metadata[initKey] as Record<string, any>) || {};
      if (cleanedList.length === 0 && existing.count === undefined) {
        delete items[0].metadata[initKey];
      } else {
        items[0].metadata[initKey] = {
          ...existing,
          statuses: cleanedList,
        };
      }
    });
  };

  const handleQuickToggleStatus = async (def: {
    name: string;
    iconKey?: string;
    iconUrl?: string;
    tone?: StatusTone;
    description?: string;
  }) => {
    if (role !== "GM") return;
    playClickSound();
    const exists = statuses.some((s) => s.name === def.name);
    if (exists) {
      await writeStatuses(statuses.filter((s) => s.name !== def.name));
      if (def.name === "專注" && !sheet.concentratingSpell) {
        const clearedCount = await clearLinkedConcentrationStatuses(tokenItem.id);
        if (clearedCount > 0) {
          OBR.notification.show(`已結束專注並同步移除 ${clearedCount} 項關聯狀態`, "INFO").catch(() => {});
        }
      }
      return;
    }
    const preset = QUICK_DURATIONS[presetIdx] || QUICK_DURATIONS[0];
    const entry = cleanTokenStatus({
      name: def.name,
      duration: preset.duration,
      unit: preset.unit,
      iconKey: def.iconKey,
      iconUrl: def.iconUrl,
      tone: def.tone || "control",
      description: def.description,
      isConcentration: def.name === "專注",
    });
    await writeStatuses([...statuses, entry]);
  };

  const handleMutateStatus = async (
    name: string,
    updater: (s: TokenStatus) => TokenStatus | null
  ) => {
    if (role !== "GM") return;
    playClickSound();
    let removedConcentration = false;
    const next: TokenStatus[] = [];
    for (const st of statuses) {
      if (st.name !== name) {
        next.push(st);
        continue;
      }
      const updated = updater(st);
      if (updated) {
        next.push(updated);
      } else if (st.name === "專注" || st.isConcentration) {
        removedConcentration = true;
      }
    }
    await writeStatuses(next);
    if (removedConcentration && !sheet.concentratingSpell) {
      const clearedCount = await clearLinkedConcentrationStatuses(tokenItem.id);
      if (clearedCount > 0) {
        OBR.notification.show(`已結束專注並同步移除 ${clearedCount} 項關聯狀態`, "INFO").catch(() => {});
      }
    }
  };

  const uniqueLinkedTokenCount = new Set(linkedTargets.map((t) => t.tokenId)).size;

  return (
    <Box
      sx={{
        height: "100vh",
        width: "100vw",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#1e2235",
        color: "#f8fafc",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 2.5, py: 1.75, bgcolor: "#25293e", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
          <Avatar
            className={sheet.heroicInspiration ? "inspiration-halo" : undefined}
            src={tokenUrl}
            sx={{
              width: 42,
              height: 42,
              border: sheet.heroicInspiration
                ? "2px solid #fbbf24"
                : initMeta.active
                ? "2px solid #bb99ff"
                : "2px solid rgba(255,255,255,0.18)",
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Typography sx={{ fontSize: 16, fontWeight: 900 }} noWrap>
                {tokenName}
              </Typography>
              {sheet.heroicInspiration && (
                <Chip
                  size="small"
                  label="激勵"
                  sx={{ height: 20, bgcolor: "rgba(251,191,36,0.22)", color: "#fcd34d", fontSize: 10, fontWeight: "bold" }}
                />
              )}
            </Stack>
            <Stack direction="row" spacing={0.75} mt={0.2} flexWrap="wrap" useFlexGap>
              {initMeta.count !== undefined ? (
                <Typography sx={{ fontSize: 11, fontFamily: "monospace", color: "#bb99ff", fontWeight: "bold" }}>
                  先攻 {initMeta.count}
                </Typography>
              ) : (
                <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.45)", fontWeight: "bold" }}>
                  非先攻單位
                </Typography>
              )}
              {sheet.activeFormName && (
                <Typography sx={{ fontSize: 11, color: "#e9d5ff", fontWeight: "bold" }}>
                  ・{sheet.activeFormName}
                </Typography>
              )}
              {sheet.exhaustion > 0 && (
                <Typography sx={{ fontSize: 11, color: "#fda4af", fontWeight: "bold" }}>
                  ・力竭 Lv {sheet.exhaustion}
                </Typography>
              )}
            </Stack>
          </Box>
        </Stack>

        <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
          <FloatingHoverCard content="鏡頭定位至此單位" cardWidth={130}>
            <IconButton
              size="small"
              onClick={() => {
                playClickSound();
                panToItem(tokenItem.id);
              }}
              sx={{ color: "#7dd3fc", "&:hover": { bgcolor: "rgba(56,189,248,0.16)" } }}
            >
              <CenterFocusStrongRoundedIcon fontSize="small" />
            </IconButton>
          </FloatingHoverCard>
          <IconButton
            size="small"
            onClick={closeSelf}
            sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      {/* Scrollable Body */}
      <Box sx={{ flex: 1, overflowY: "auto", p: 2 }}>
        <Stack spacing={1.75}>
          {/* Vitals */}
          {sheet.hasSheet && sheet.maxHp > 0 && (
            <Box
              sx={{
                p: 1.5,
                borderRadius: 3,
                bgcolor: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              {canSeeExact ? (
                <Stack spacing={0.9}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "rgba(255,255,255,0.65)" }}>
                      生命與防禦
                    </Typography>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      {sheet.tempHp > 0 && (
                        <Chip
                          size="small"
                          label={`臨時 +${sheet.tempHp}`}
                          sx={{ height: 22, bgcolor: "rgba(16,185,129,0.2)", color: "#34d399", fontSize: 11, fontWeight: "bold" }}
                        />
                      )}
                      <Chip
                        size="small"
                        label={`AC ${sheet.ac}`}
                        sx={{ height: 22, bgcolor: "rgba(59,130,246,0.2)", color: "#93c5fd", fontSize: 11, fontWeight: "bold" }}
                      />
                    </Stack>
                  </Stack>

                  <Stack direction="row" alignItems="center" spacing={1.25}>
                    <Box sx={{ flex: 1, height: 8, borderRadius: 99, bgcolor: "rgba(0,0,0,0.4)", overflow: "hidden" }}>
                      <Box
                        sx={{
                          width: `${Math.max(0, Math.min(100, (sheet.hp / sheet.maxHp) * 100))}%`,
                          height: "100%",
                          bgcolor: fuzzy.color,
                          transition: "width 0.3s",
                        }}
                      />
                    </Box>
                    <Typography sx={{ fontSize: 15, fontWeight: 900, fontFamily: "monospace", color: "white" }}>
                      {sheet.hp} / {sheet.maxHp}
                    </Typography>
                  </Stack>
                </Stack>
              ) : (
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                  <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "rgba(255,255,255,0.65)" }}>
                    傷勢觀察
                  </Typography>
                  <Chip
                    size="small"
                    label={fuzzy.label}
                    sx={{ bgcolor: `${fuzzy.color}25`, color: fuzzy.color, fontWeight: 900, fontSize: 12 }}
                  />
                </Stack>
              )}
            </Box>
          )}

          {/* Concentration spell and linked targets overview */}
          {(sheet.concentratingSpell || linkedTargets.length > 0) && (
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              spacing={1.25}
              sx={{
                p: 1.5,
                borderRadius: 3,
                bgcolor: "rgba(16,185,129,0.1)",
                border: "1px solid rgba(52,211,153,0.4)",
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
                <AutoAwesomeRoundedIcon sx={{ fontSize: 18, color: "#34d399", flexShrink: 0 }} />
                <Box sx={{ minWidth: 0 }}>
                  <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap" useFlexGap>
                    <Typography sx={{ fontSize: 11, color: "#6ee7b7", fontWeight: "bold" }}>
                      {sheet.concentratingSpell ? "維持專注法術" : "專注連結中"}
                    </Typography>
                    {linkedTargets.length > 0 && (
                      <FloatingHoverCard
                        cardWidth={210}
                        content={
                          <Box>
                            <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#34d399", mb: 0.5 }}>
                              中斷專注將同步解除：
                            </Typography>
                            <Stack spacing={0.35}>
                              {linkedTargets.map((lt, idx) => (
                                <Typography key={`${lt.tokenId}-${lt.statusName}-${idx}`} sx={{ fontSize: 11, color: "#e2e8f0" }}>
                                  {lt.tokenName}・{lt.statusName}
                                </Typography>
                              ))}
                            </Stack>
                          </Box>
                        }
                      >
                        <Chip
                          size="small"
                          icon={<LinkRoundedIcon sx={{ fontSize: 12, color: "#34d399 !important" }} />}
                          label={`連結 ${uniqueLinkedTokenCount} 位目標`}
                          sx={{
                            height: 20,
                            bgcolor: "rgba(16,185,129,0.22)",
                            color: "#a7f3d0",
                            fontSize: 10,
                            fontWeight: "bold",
                            cursor: "help",
                          }}
                        />
                      </FloatingHoverCard>
                    )}
                  </Stack>
                  {sheet.concentratingSpell && (
                    <Typography sx={{ fontSize: 14, fontWeight: 900, color: "white", mt: 0.2 }} noWrap>
                      {sheet.concentratingSpell.name}
                      {sheet.concentratingSpell.castLevel ? `・${sheet.concentratingSpell.castLevel} 環` : ""}
                    </Typography>
                  )}
                </Box>
              </Stack>

              {canOperateSheet && (
                <Button
                  size="small"
                  onClick={async () => {
                    playClickSound();
                    const clearedCount = sheet.concentratingSpell
                      ? await clearCharacterConcentration(tokenItem.id)
                      : await clearLinkedConcentrationStatuses(tokenItem.id);
                    const suffix = clearedCount > 0 ? `，並同步移除 ${clearedCount} 項關聯狀態` : "";
                    OBR.notification.show(`已中斷 ${tokenName} 的專注${suffix}`, "INFO").catch(() => {});
                  }}
                  sx={{
                    borderRadius: 99,
                    fontSize: 11,
                    fontWeight: "bold",
                    px: 1.75,
                    flexShrink: 0,
                    bgcolor: "rgba(244,63,94,0.22)",
                    color: "#fda4af",
                    "&:hover": { bgcolor: "rgba(244,63,94,0.38)" },
                  }}
                >
                  中斷專注
                </Button>
              )}
            </Stack>
          )}

          {/* Death saves when downed */}
          {isDowned && (
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ p: 1.5, borderRadius: 3, bgcolor: "rgba(244,63,94,0.14)", border: "1px solid rgba(251,113,133,0.4)" }}
            >
              <Stack direction="row" spacing={1.5}>
                <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "#34d399" }}>
                  成功 {sheet.deathSaves.successes}/3
                </Typography>
                <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "#fb7185" }}>
                  失敗 {sheet.deathSaves.failures}/3
                </Typography>
              </Stack>
              <Button
                size="small"
                startIcon={<CasinoRoundedIcon sx={{ fontSize: 15 }} />}
                onClick={() => {
                  playRollSound();
                  const res = rollD20WithBonus(-(sheet.exhaustion * 2));
                  const next = { ...sheet.deathSaves };
                  if (res.raw === 20) {
                    OBR.notification.show(`${tokenName} 死亡豁免自然 20，恢復 1 點生命`, "SUCCESS").catch(() => {});
                  } else if (res.raw === 1) {
                    next.failures = Math.min(3, next.failures + 2);
                    updateCharacterDeathSaves(tokenItem.id, next);
                    OBR.notification.show(`${tokenName} 死亡豁免自然 1，累積兩次失敗`, "ERROR").catch(() => {});
                  } else if (res.total >= 10) {
                    next.successes = Math.min(3, next.successes + 1);
                    updateCharacterDeathSaves(tokenItem.id, next);
                    OBR.notification.show(`${tokenName} 死亡豁免 ${res.total}：成功`, "SUCCESS").catch(() => {});
                  } else {
                    next.failures = Math.min(3, next.failures + 1);
                    updateCharacterDeathSaves(tokenItem.id, next);
                    OBR.notification.show(`${tokenName} 死亡豁免 ${res.total}：失敗`, "WARNING").catch(() => {});
                  }
                }}
                sx={{
                  borderRadius: 99,
                  bgcolor: "#bb99ff",
                  color: "#0f172a",
                  fontWeight: "bold",
                  fontSize: 11,
                  px: 1.75,
                  "&:hover": { bgcolor: "#c9adff" },
                }}
              >
                擲死亡豁免
              </Button>
            </Stack>
          )}

          {/* Active statuses with inline GM tweaks */}
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "rgba(255,255,255,0.6)", mb: 0.9 }}>
              目前狀態（{statuses.length}）
            </Typography>
            {statuses.length === 0 ? (
              <Box sx={{ py: 2.5, textAlign: "center", borderRadius: 3, border: "1px dashed rgba(255,255,255,0.12)" }}>
                <Typography sx={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                  目前沒有附加狀態
                </Typography>
              </Box>
            ) : (
              <Stack spacing={0.9}>
                {statuses.map((st) => {
                  const def = findStatusDef(st.name, customStatuses);
                  const tone = (st.tone || def?.tone || "control") as StatusTone;
                  const style = STATUS_TONE_STYLES[tone];
                  const desc = st.description || def?.description || "無詳細規則說明。";

                  return (
                    <Box
                      key={st.name}
                      sx={{
                        p: 1.35,
                        borderRadius: 3,
                        bgcolor: style.bg,
                        border: `1px solid ${style.border}`,
                      }}
                    >
                      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.5} gap={1}>
                        <Stack direction="row" alignItems="center" spacing={0.9} sx={{ minWidth: 0 }}>
                          <StatusIcon
                            iconKey={st.iconKey || def?.iconKey}
                            iconUrl={st.iconUrl || def?.iconUrl}
                            tone={tone}
                            size={15}
                            showFrame={true}
                          />
                          <Typography sx={{ fontSize: 13, fontWeight: 900, color: style.color }} noWrap>
                            {st.name}
                          </Typography>
                          {st.linkedCasterName && (
                            <Chip
                              size="small"
                              icon={<LinkRoundedIcon sx={{ fontSize: 12, color: "#6ee7b7 !important" }} />}
                              label={st.linkedCasterName}
                              sx={{ height: 20, bgcolor: "rgba(16,185,129,0.2)", color: "#6ee7b7", fontSize: 10, fontWeight: "bold" }}
                            />
                          )}
                        </Stack>

                        {role === "GM" ? (
                          <Stack direction="row" alignItems="center" spacing={0.35} sx={{ flexShrink: 0 }}>
                            <Button
                              size="small"
                              onClick={() =>
                                handleMutateStatus(st.name, (s) => {
                                  if (s.duration < 0) return { ...s, duration: 1, unit: "round" };
                                  if ((s.unit || "round") === "round") return { ...s, duration: 10, unit: "minute" };
                                  return { ...s, duration: -1, unit: "round" };
                                })
                              }
                              sx={{
                                minWidth: 0,
                                px: 0.9,
                                py: 0.15,
                                borderRadius: 99,
                                fontSize: 10,
                                fontFamily: "monospace",
                                fontWeight: "bold",
                                bgcolor: "rgba(0,0,0,0.34)",
                                color: "white",
                                "&:hover": { bgcolor: "rgba(0,0,0,0.55)" },
                              }}
                            >
                              {formatStatusDuration(st.duration, st.unit)}
                            </Button>
                            {st.duration > 0 && (
                              <>
                                <Button
                                  size="small"
                                  onClick={() =>
                                    handleMutateStatus(st.name, (s) => ({
                                      ...s,
                                      duration: Math.max(1, s.duration - (s.unit === "minute" ? 10 : 1)),
                                    }))
                                  }
                                  sx={{ minWidth: 22, p: 0, color: "white", "&:hover": { bgcolor: "rgba(255,255,255,0.12)" } }}
                                >
                                  -
                                </Button>
                                <Button
                                  size="small"
                                  onClick={() =>
                                    handleMutateStatus(st.name, (s) => ({
                                      ...s,
                                      duration: s.duration + (s.unit === "minute" ? 10 : 1),
                                    }))
                                  }
                                  sx={{ minWidth: 22, p: 0, color: "white", "&:hover": { bgcolor: "rgba(255,255,255,0.12)" } }}
                                >
                                  +
                                </Button>
                              </>
                            )}
                            <IconButton
                              size="small"
                              onClick={() => handleMutateStatus(st.name, () => null)}
                              sx={{ p: 0.25, color: "rgba(255,255,255,0.65)", "&:hover": { color: "#f87171" } }}
                            >
                              <CloseIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Stack>
                        ) : (
                          <Chip
                            size="small"
                            label={formatStatusDuration(st.duration, st.unit)}
                            sx={{ height: 22, fontSize: 11, fontFamily: "monospace", fontWeight: "bold", bgcolor: "rgba(0,0,0,0.32)", color: "white" }}
                          />
                        )}
                      </Stack>
                      <Typography sx={{ fontSize: 11.5, color: "rgba(255,255,255,0.82)", lineHeight: 1.5 }}>
                        {desc}
                      </Typography>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>

          {/* DM inline one-click quick status toggle grid */}
          {role === "GM" && (
            <Box
              sx={{
                p: 1.5,
                borderRadius: 3,
                bgcolor: "rgba(0,0,0,0.22)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1} flexWrap="wrap" useFlexGap spacing={0.5}>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#94a3b8" }}>
                  快速套用與移除
                </Typography>
                <Stack direction="row" spacing={0.4}>
                  {QUICK_DURATIONS.map((d, idx) => (
                    <Chip
                      key={d.label}
                      size="small"
                      label={d.label}
                      onClick={() => {
                        playClickSound();
                        setPresetIdx(idx);
                      }}
                      sx={{
                        height: 22,
                        fontSize: 10,
                        fontWeight: "bold",
                        bgcolor: presetIdx === idx ? "#bb99ff" : "rgba(255,255,255,0.08)",
                        color: presetIdx === idx ? "#0f172a" : "rgba(255,255,255,0.75)",
                        "&:hover": { bgcolor: presetIdx === idx ? "#c9adff" : "rgba(255,255,255,0.16)" },
                      }}
                    />
                  ))}
                </Stack>
              </Stack>

              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 0.7 }}>
                {allStatusDefs.map((def) => {
                  const isActive = statuses.some((s) => s.name === def.name);
                  const style = STATUS_TONE_STYLES[def.tone];
                  return (
                    <Box
                      key={def.name}
                      onClick={() => handleQuickToggleStatus(def)}
                      sx={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 0.35,
                        py: 0.75,
                        px: 0.35,
                        borderRadius: 2,
                        cursor: "pointer",
                        bgcolor: isActive ? style.bg : "rgba(255,255,255,0.04)",
                        border: isActive ? `1.5px solid ${style.border}` : "1px solid rgba(255,255,255,0.06)",
                        transition: "all 0.14s",
                        "&:hover": {
                          bgcolor: isActive ? style.bg : "rgba(255,255,255,0.1)",
                          borderColor: style.border,
                        },
                      }}
                    >
                      <StatusIcon iconKey={def.iconKey} iconUrl={def.iconUrl} tone={def.tone} size={15} showFrame={true} />
                      <Typography sx={{ fontSize: 10, fontWeight: "bold", color: isActive ? style.color : "#cbd5e1" }} noWrap>
                        {def.name}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          )}
        </Stack>
      </Box>

      {/* Footer */}
      {role === "GM" && (
        <Stack
          direction="row"
          justifyContent="flex-end"
          sx={{ px: 2.5, py: 1.25, bgcolor: "#25293e", borderTop: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
        >
          <Button
            size="small"
            startIcon={<TuneRoundedIcon fontSize="small" />}
            onClick={async () => {
              await OBR.modal.close(UNIT_INSPECT_MODAL_ID).catch(() => {});
              await openStatusWorkshopModal(tokenItem.id);
            }}
            sx={{
              borderRadius: 99,
              px: 2.25,
              py: 0.6,
              bgcolor: "#bb99ff",
              color: "#0f172a",
              fontWeight: 900,
              fontSize: 12,
              "&:hover": { bgcolor: "#c9adff", color: "#0f172a" },
            }}
          >
            進階批次與專注工坊
          </Button>
        </Stack>
      )}
    </Box>
  );
}