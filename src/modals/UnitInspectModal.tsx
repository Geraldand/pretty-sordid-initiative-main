import { useEffect, useState } from "react";
import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";
import {
  Box,
  Stack,
  Typography,
  Avatar,
  Chip,
  Button,
  IconButton,
  Tooltip,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CasinoRoundedIcon from "@mui/icons-material/CasinoRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import CenterFocusStrongRoundedIcon from "@mui/icons-material/CenterFocusStrongRounded";
import { getPluginId } from "../helpers/getPluginId";
import {
  StatusTone,
  TokenStatus,
  formatStatusDuration,
} from "../components/InitiativeItem";
import {
  CustomStatusDef,
  STATUS_TONE_STYLES,
  findStatusDef,
} from "../helpers/statusConfig";
import { StatusIcon } from "../components/StatusIcon";
import {
  CharacterSheetSnapshot,
  TurnEconomyState,
  DEFAULT_TURN_ECONOMY,
  extractCharacterSnapshot,
  getFuzzyHealthStatus,
  clearCharacterConcentration,
  updateCharacterDeathSaves,
  rollD20WithBonus,
} from "../helpers/characterSheetBridge";
import { playClickSound } from "../helpers/sound";
import { panToItem } from "../helpers/findItem";
import { openStatusWorkshopModal } from "../settings/SettingsButton";

export const UNIT_INSPECT_MODAL_ID = getPluginId("unit-inspect-modal");

export function UnitInspectModal({ forcedTokenId }: { forcedTokenId?: string }) {
  const params = new URLSearchParams(window.location.search);
  const tokenId = forcedTokenId || params.get("id") || "";

  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [tokenItem, setTokenItem] = useState<Item | null>(null);
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [concDmgInput, setConcDmgInput] = useState("");
  const [readyDraft, setReadyDraft] = useState("");
  const [editingReady, setEditingReady] = useState(false);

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

    const loadToken = async () => {
      const items = await OBR.scene.items.getItems([tokenId]);
      if (items.length > 0) setTokenItem(items[0]);
    };
    loadToken();

    const unsubScene = OBR.scene.items.onChange((items) => {
      const found = items.find((i) => i.id === tokenId);
      if (found) setTokenItem(found);
    });

    return () => {
      unsubRole();
      unsubRoom();
      unsubScene();
    };
  }, [tokenId]);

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

  const initMeta = (tokenItem.metadata[getPluginId("metadata")] as Record<string, any>) || {};
  const tokenName = (tokenItem as any).text?.plainText || tokenItem.name || "未命名";
  const tokenUrl = tokenItem.image.url;
  const statuses: TokenStatus[] = Array.isArray(initMeta.statuses)
    ? initMeta.statuses.filter((s: TokenStatus) => s.duration !== 0)
    : [];
  const economy: TurnEconomyState = initMeta.turnEconomy || DEFAULT_TURN_ECONOMY;
  const sheet: CharacterSheetSnapshot = extractCharacterSnapshot(tokenItem);

  const canSeeExact = role === "GM" || (sheet.hasSheet && sheet.sheetPermission === "edit");
  const canOperateEconomy = role === "GM" || (sheet.hasSheet && sheet.sheetPermission === "edit");
  const isDowned = canSeeExact && sheet.hasSheet && sheet.maxHp > 0 && sheet.hp <= 0;
  const fuzzy = getFuzzyHealthStatus(sheet.hp, sheet.maxHp);
  const parsedDmg = Math.max(0, parseInt(concDmgInput, 10) || 0);
  const concDc = Math.max(10, Math.floor(parsedDmg / 2));

  const updateEconomy = async (nextEconomy: TurnEconomyState) => {
    playClickSound();
    await OBR.scene.items.updateItems([tokenItem.id], (items) => {
      if (items.length === 0) return;
      const meta = (items[0].metadata[getPluginId("metadata")] as Record<string, any>) || {};
      meta.turnEconomy = nextEconomy;
      items[0].metadata[getPluginId("metadata")] = meta;
    });
  };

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
        sx={{ px: 2.5, py: 2, bgcolor: "#25293e", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
          <Avatar
            src={tokenUrl}
            sx={{
              width: 44,
              height: 44,
              border: initMeta.active ? "2px solid #bb99ff" : "2px solid rgba(255,255,255,0.18)",
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Typography sx={{ fontSize: 17, fontWeight: 900 }} noWrap>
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
            <Stack direction="row" spacing={0.75} mt={0.25} flexWrap="wrap" useFlexGap>
              {initMeta.count !== undefined && (
                <Typography sx={{ fontSize: 11, fontFamily: "monospace", color: "#bb99ff", fontWeight: "bold" }}>
                  先攻 {initMeta.count}
                </Typography>
              )}
              {sheet.activeFormName && (
                <Typography sx={{ fontSize: 11, color: "#e9d5ff", fontWeight: "bold" }}>
                  ・型態：{sheet.activeFormName}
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
          <Tooltip title="移動鏡頭至此單位">
            <IconButton
              size="small"
              onClick={() => {
                playClickSound();
                panToItem(tokenItem.id);
              }}
              sx={{ color: "#7dd3fc" }}
            >
              <CenterFocusStrongRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <IconButton
            size="small"
            onClick={closeSelf}
            sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      {/* Body */}
      <Box sx={{ flex: 1, overflowY: "auto", p: 2.25 }}>
        <Stack spacing={2}>
          {/* Vitals block respecting sheet permission */}
          {sheet.hasSheet && sheet.maxHp > 0 && (
            <Box
              sx={{
                p: 1.75,
                borderRadius: 3,
                bgcolor: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              {canSeeExact ? (
                <Stack spacing={1}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "rgba(255,255,255,0.65)" }}>
                      生命值與防禦
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center">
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
                    目前傷勢觀察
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

          {/* Concentration spell & quick damage DC save */}
          {sheet.concentratingSpell && (
            <Box
              sx={{
                p: 1.75,
                borderRadius: 3,
                bgcolor: "rgba(16,185,129,0.1)",
                border: "1px solid rgba(52,211,153,0.4)",
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={canOperateEconomy ? 1.25 : 0}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <AutoAwesomeRoundedIcon sx={{ fontSize: 18, color: "#34d399" }} />
                  <Box>
                    <Typography sx={{ fontSize: 11, color: "#6ee7b7", fontWeight: "bold" }}>
                      維持專注法術
                    </Typography>
                    <Typography sx={{ fontSize: 14, fontWeight: 900, color: "white" }}>
                      {sheet.concentratingSpell.name}
                      {sheet.concentratingSpell.castLevel ? `・${sheet.concentratingSpell.castLevel} 環` : ""}
                    </Typography>
                  </Box>
                </Stack>
              </Stack>

              {canOperateEconomy && (
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <input
                    type="number"
                    min={0}
                    value={concDmgInput}
                    onChange={(e) => setConcDmgInput(e.target.value)}
                    placeholder="輸入傷害"
                    className="w-24 rounded-full bg-black/40 border border-white/15 px-3 py-1 text-center text-xs font-bold text-white outline-none"
                  />
                  <Button
                    size="small"
                    onClick={() => {
                      playClickSound();
                      const res = rollD20WithBonus(sheet.conSaveBonus);
                      const ok = res.total >= concDc;
                      OBR.notification
                        .show(
                          `${tokenName} 專注檢定 DC ${concDc}：擲出 ${res.total}（${ok ? "維持專注" : "專注中斷"}）`,
                          ok ? "SUCCESS" : "WARNING"
                        )
                        .catch(() => {});
                    }}
                    sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", px: 1.75, bgcolor: "#10b981", color: "#0f172a" }}
                  >
                    DC {concDc} 體質豁免
                  </Button>
                  <Button
                    size="small"
                    onClick={() => {
                      playClickSound();
                      clearCharacterConcentration(tokenItem.id);
                    }}
                    sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", px: 1.25, bgcolor: "rgba(244,63,94,0.2)", color: "#fda4af" }}
                  >
                    中斷
                  </Button>
                </Stack>
              )}
            </Box>
          )}

          {/* Action economy for owner or GM */}
          {canOperateEconomy && initMeta.count !== undefined && (
            <Box
              sx={{
                p: 1.5,
                borderRadius: 3,
                bgcolor: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "rgba(255,255,255,0.55)", mb: 1 }}>
                本回合行動經濟
              </Typography>
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                {[
                  { key: "action", label: "主要動作", color: "#34d399" },
                  { key: "bonus", label: "附贈動作", color: "#fb923c" },
                  { key: "reaction", label: "反應動作", color: "#c084fc" },
                  { key: "movement", label: "移動力", color: "#38bdf8" },
                ].map((slot) => {
                  const avail = (economy as any)[slot.key] !== false;
                  return (
                    <Chip
                      key={slot.key}
                      size="small"
                      label={slot.label}
                      onClick={() => updateEconomy({ ...economy, [slot.key]: !avail })}
                      sx={{
                        fontSize: 11,
                        fontWeight: "bold",
                        bgcolor: avail ? `${slot.color}25` : "rgba(255,255,255,0.04)",
                        color: avail ? slot.color : "rgba(255,255,255,0.3)",
                        textDecoration: avail ? "none" : "line-through",
                        border: avail ? `1px solid ${slot.color}55` : "1px solid transparent",
                      }}
                    />
                  );
                })}
                <Chip
                  size="small"
                  label={economy.readyNote ? `預備：${economy.readyNote}` : "+ 預備動作"}
                  onClick={() => {
                    playClickSound();
                    setReadyDraft(economy.readyNote || "");
                    setEditingReady((p) => !p);
                  }}
                  sx={{
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: economy.readyNote ? "rgba(251,191,36,0.22)" : "rgba(255,255,255,0.07)",
                    color: economy.readyNote ? "#fcd34d" : "rgba(255,255,255,0.7)",
                  }}
                />
              </Stack>

              {editingReady && (
                <Stack direction="row" spacing={0.75} mt={1}>
                  <input
                    type="text"
                    value={readyDraft}
                    onChange={(e) => setReadyDraft(e.target.value)}
                    placeholder="輸入預備觸發條件..."
                    className="flex-1 rounded-full bg-black/35 border border-amber-400/40 px-3 py-1 text-xs text-white outline-none"
                  />
                  <Button
                    size="small"
                    onClick={() => {
                      updateEconomy({ ...economy, readyNote: readyDraft.trim() });
                      setEditingReady(false);
                    }}
                    sx={{ borderRadius: 99, bgcolor: "#fbbf24", color: "#0f172a", fontWeight: "bold", fontSize: 11, px: 1.5 }}
                  >
                    儲存
                  </Button>
                </Stack>
              )}
            </Box>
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
                  playClickSound();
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
                sx={{ borderRadius: 99, bgcolor: "#bb99ff", color: "#0f172a", fontWeight: "bold", fontSize: 11, px: 1.75 }}
              >
                擲死亡豁免
              </Button>
            </Stack>
          )}

          {/* Active statuses list with hover tooltips and detailed rules */}
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "rgba(255,255,255,0.6)", mb: 1 }}>
              目前狀態效果（{statuses.length}）
            </Typography>
            {statuses.length === 0 ? (
              <Box sx={{ py: 3, textAlign: "center", borderRadius: 3, border: "1px dashed rgba(255,255,255,0.12)" }}>
                <Typography sx={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                  目前沒有附加任何狀態
                </Typography>
              </Box>
            ) : (
              <Stack spacing={1}>
                {statuses.map((st) => {
                  const def = findStatusDef(st.name, customStatuses);
                  const tone = (st.tone || def?.tone || "control") as StatusTone;
                  const style = STATUS_TONE_STYLES[tone];
                  const desc = st.description || def?.description || "無詳細規則說明。";

                  return (
                    <Tooltip key={st.name} title={desc} placement="top" arrow>
                      <Box
                        sx={{
                          p: 1.5,
                          borderRadius: 3,
                          bgcolor: style.bg,
                          border: `1px solid ${style.border}`,
                        }}
                      >
                        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.5}>
                          <Stack direction="row" alignItems="center" spacing={1}>
                            <StatusIcon
                              iconKey={st.iconKey || def?.iconKey}
                              iconUrl={st.iconUrl || def?.iconUrl}
                              tone={tone}
                              size={16}
                              showFrame={true}
                            />
                            <Typography sx={{ fontSize: 14, fontWeight: 900, color: style.color }}>
                              {st.name}
                            </Typography>
                          </Stack>
                          <Chip
                            size="small"
                            label={formatStatusDuration(st.duration, st.unit)}
                            sx={{ height: 22, fontSize: 11, fontFamily: "monospace", fontWeight: "bold", bgcolor: "rgba(0,0,0,0.3)", color: "white" }}
                          />
                        </Stack>
                        <Typography sx={{ fontSize: 12, color: "rgba(255,255,255,0.8)", lineHeight: 1.5 }}>
                          {desc}
                        </Typography>
                      </Box>
                    </Tooltip>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Stack>
      </Box>

      {/* Footer */}
      {role === "GM" && (
        <Stack
          direction="row"
          justifyContent="flex-end"
          sx={{ px: 2.5, py: 1.5, bgcolor: "#25293e", borderTop: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}
        >
          <Button
            size="small"
            startIcon={<TuneRoundedIcon fontSize="small" />}
            onClick={async () => {
              await OBR.modal.close(UNIT_INSPECT_MODAL_ID).catch(() => {});
              await openStatusWorkshopModal(tokenItem.id);
            }}
            sx={{ borderRadius: 99, px: 2.5, bgcolor: "#bb99ff", color: "#0f172a", fontWeight: 900, fontSize: 12 }}
          >
            於狀態工坊編輯
          </Button>
        </Stack>
      )}
    </Box>
  );
}