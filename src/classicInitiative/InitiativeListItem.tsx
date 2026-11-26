import { useState, useRef } from "react";
import Stack from "@mui/material/Stack";
import Input from "@mui/material/Input";
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import OBR from "@owlbear-rodeo/sdk";
import { IconButton, Typography } from "@mui/material";
import { Box } from "@mui/system";
import { InitiativeItem, StatusTone, formatStatusDuration } from "../components/InitiativeItem";
import { getPluginId } from "../helpers/getPluginId";
import TokenImage from "../components/TokenImage";
import { focusItem, removeLabel, panToItem } from "../helpers/findItem";
import { cn } from "../helpers/utils";
import { CustomStatusDef, STATUS_TONE_STYLES, findStatusDef } from "../helpers/statusConfig";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import {
  CharacterSheetSnapshot,
  DEFAULT_TURN_ECONOMY,
  getFuzzyHealthStatus,
} from "../helpers/characterSheetBridge";
import { openCenteredSubModal } from "../helpers/roomCollabStore";
import { UNIT_INSPECT_MODAL_ID } from "../modals/UnitInspectModal";
import { playClickSound } from "../helpers/sound";

type InitiativeListItemProps = {
  item: InitiativeItem;
  sheetInfo?: CharacterSheetSnapshot;
  customStatuses?: CustomStatusDef[];
  isBoundCharacter?: boolean;
  isOnDeck?: boolean;
  isDailyRow?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onCountChange?: (count: string) => void;
  onCountCommit?: (count: string) => void;
  showHidden: boolean;
  selected: boolean;
  role: "PLAYER" | "GM";
};

export function InitiativeListItem({
  item,
  sheetInfo,
  customStatuses = [],
  isBoundCharacter = false,
  isOnDeck = false,
  isDailyRow = false,
  isDragging = false,
  isDropTarget = false,
  onCountChange,
  onCountCommit,
  showHidden,
  selected,
  role,
}: InitiativeListItemProps) {
  const [inputHasFocus, setInputHasFocus] = useState(false);
  const initialCountRef = useRef<string>(item.count);

  if (!item.visible && !showHidden) {
    return null;
  }

  const activeStatuses = (item.statuses || []).filter((s) => s.duration !== 0);
  const hasConc = Boolean(sheetInfo?.concentratingSpell);
  const hasForm = Boolean(sheetInfo?.activeFormName);
  const hasExh = Boolean(sheetInfo && sheetInfo.exhaustion > 0);
  const hasInspiration = Boolean(sheetInfo?.heroicInspiration);

  const guideOrbs: Array<{ key: string; color: string; label: string; meta?: string }> = [];
  if (hasConc && sheetInfo?.concentratingSpell) {
    guideOrbs.push({ key: "conc", color: "#34d399", label: `專注：${sheetInfo.concentratingSpell.name}` });
  }
  if (hasForm && sheetInfo?.activeFormName) {
    guideOrbs.push({ key: "form", color: "#c084fc", label: `型態：${sheetInfo.activeFormName}` });
  }
  if (hasExh && sheetInfo) {
    guideOrbs.push({ key: "exh", color: "#fb7185", label: `力竭 Lv ${sheetInfo.exhaustion}` });
  }
  for (const st of activeStatuses) {
    const def = findStatusDef(st.name, customStatuses);
    const tone = (st.tone || def?.tone || "control") as StatusTone;
    guideOrbs.push({
      key: `st-${st.name}`,
      color: STATUS_TONE_STYLES[tone].color,
      label: st.name,
      meta: formatStatusDuration(st.duration, st.unit),
    });
  }

  const healthRatio =
    sheetInfo?.hasSheet && sheetInfo.maxHp > 0 ? sheetInfo.hp / sheetInfo.maxHp : null;
  const fuzzy =
    sheetInfo?.hasSheet && sheetInfo.maxHp > 0
      ? getFuzzyHealthStatus(sheetInfo.hp, sheetInfo.maxHp)
      : null;

  const factionColor =
    sheetInfo?.hasSheet && sheetInfo.sheetPermission === "edit"
      ? "#38bdf8"
      : sheetInfo?.hasSheet && sheetInfo.sheetCategory === "npc"
      ? "#34d399"
      : "#fb7185";

  const handleToggleVisibility = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (role !== "GM") return;
    playClickSound();
    const nextVisible = !item.visible;
    await OBR.scene.items.updateItems([item.id], (items) => {
      if (items.length > 0) items[0].visible = nextVisible;
    });
    if (nextVisible) {
      OBR.notification.show(`${item.name} 已現身於戰場`, "INFO").catch(() => {});
    }
  };

  const openUnitInspect = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    playClickSound();
    openCenteredSubModal(
      UNIT_INSPECT_MODAL_ID,
      `inspect=true&id=${encodeURIComponent(item.id)}`,
      460,
      620
    );
  };

  const handleTurnSwitchOrPan = async () => {
    playClickSound();
    if (role === "GM" && !isDailyRow) {
      const items = await OBR.scene.items.getItems();
      const pluginId = getPluginId("metadata");
      const updates = items.filter((i) => i.metadata[pluginId]);

      await OBR.scene.items.updateItems(updates, (itemsToUpdate) => {
        for (const i of itemsToUpdate) {
          const meta = i.metadata[pluginId] as any;
          if (meta) {
            meta.active = i.id === item.id;
            if (i.id === item.id) {
              meta.lastActiveTime = Date.now();
              meta.turnEconomy = { ...DEFAULT_TURN_ECONOMY };
            }
          }
        }
      });
    } else {
      await panToItem(item.id);
      OBR.player.select([item.id]).catch(() => {});
    }
  };

  return (
    <Box
      onDoubleClick={() => focusItem(item.id, true)}
      sx={{
        mx: 1.25,
        mb: 0.75,
        px: 1.15,
        py: 0.85,
        borderRadius: 3,
        display: "flex",
        alignItems: "center",
        gap: 1.1,
        bgcolor: isDropTarget
          ? "rgba(56,189,248,0.2)"
          : item.active
          ? "rgba(187,153,255,0.16)"
          : isOnDeck
          ? "rgba(251,191,36,0.12)"
          : isBoundCharacter
          ? "rgba(56,189,248,0.08)"
          : "rgba(255,255,255,0.04)",
        border: isDropTarget
          ? "1.5px solid #38bdf8"
          : item.active
          ? "1.5px solid rgba(187,153,255,0.75)"
          : isOnDeck
          ? "1px solid rgba(251,191,36,0.5)"
          : isBoundCharacter
          ? "1px solid rgba(56,189,248,0.35)"
          : "1px solid rgba(255,255,255,0.06)",
        borderLeft: `3px solid ${
          isDropTarget ? "#38bdf8" : item.active ? "#bb99ff" : isOnDeck ? "#fbbf24" : factionColor
        }`,
        boxShadow: isDropTarget
          ? "0 0 12px rgba(56,189,248,0.35)"
          : item.active
          ? "0 0 14px rgba(187,153,255,0.2)"
          : "none",
        opacity: isDragging ? 0.4 : !item.visible && showHidden ? 0.52 : 1,
        transition: "all 0.16s",
      }}
    >
      {/* Avatar with subtle golden halo when carrying Heroic Inspiration */}
      <FloatingHoverCard
        cardWidth={170}
        content={
          hasInspiration ? (
            <Box>
              <Typography sx={{ fontSize: 12, fontWeight: 900, color: "#fcd34d" }}>
                擁有英雄激勵
              </Typography>
              <Typography sx={{ fontSize: 11, color: "#cbd5e1", mt: 0.25 }}>
                檢定不理想時可消耗激勵重擲一顆骰子。
              </Typography>
            </Box>
          ) : null
        }
      >
        <IconButton
          className={hasInspiration ? "inspiration-halo" : undefined}
          sx={{
            p: 0,
            height: 34,
            width: 34,
            flexShrink: 0,
            borderRadius: "50%",
            border: hasInspiration
              ? "2px solid rgba(251,191,36,0.9)"
              : fuzzy
              ? `2px solid ${fuzzy.color}88`
              : "2px solid transparent",
          }}
          onClick={async (e) => {
            e.stopPropagation();
            playClickSound();
            if (role === "GM" && !isDailyRow) {
              removeFromInitiative(item.id, item.active);
            } else {
              await panToItem(item.id);
              OBR.player.select([item.id]).catch(() => {});
            }
          }}
          tabIndex={-1}
        >
          <div className="group relative grid place-items-center cursor-pointer w-full h-full">
            <div className={cn("col-start-1 row-start-1 transition-opacity", role === "GM" && !isDailyRow && "group-hover:opacity-15")}>
              <TokenImage src={item.url} outline={selected} />
            </div>
            {role === "GM" && !isDailyRow && (
              <CloseIcon
                className="col-start-1 row-start-1 opacity-0 group-hover:opacity-100 absolute text-rose-400"
                sx={{ height: 18, width: 18 }}
              />
            )}
          </div>
        </IconButton>
      </FloatingHoverCard>

      {/* Single-line name with bound or on-deck tag */}
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <Typography
            onClick={handleTurnSwitchOrPan}
            sx={{
              cursor: "pointer",
              fontWeight: item.active ? 900 : 700,
              fontSize: 14,
              color: healthRatio !== null && healthRatio <= 0 ? "#fda4af" : "white",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              "&:hover": { color: "#bb99ff" },
            }}
          >
            {item.name}
          </Typography>
          {isOnDeck ? (
            <Typography
              sx={{
                fontSize: 9,
                fontWeight: 900,
                px: 0.65,
                py: 0.1,
                borderRadius: 99,
                bgcolor: "rgba(251,191,36,0.22)",
                color: "#fcd34d",
                flexShrink: 0,
              }}
            >
              預備
            </Typography>
          ) : isBoundCharacter ? (
            <Typography
              sx={{
                fontSize: 9,
                fontWeight: 900,
                px: 0.65,
                py: 0.1,
                borderRadius: 99,
                bgcolor: "rgba(56,189,248,0.22)",
                color: "#7dd3fc",
                flexShrink: 0,
              }}
            >
              我
            </Typography>
          ) : null}
        </Stack>
      </Box>

      {/* DM quick reveal/hide toggle for ambushers */}
      {role === "GM" && !isDailyRow && (
        <FloatingHoverCard
          cardWidth={135}
          content={item.visible ? "點擊將此單位隱藏" : "伏兵隱藏中，點擊立即現身"}
        >
          <IconButton
            size="small"
            onClick={handleToggleVisibility}
            sx={{
              p: 0.35,
              color: item.visible ? "rgba(255,255,255,0.28)" : "#fbbf24",
              bgcolor: item.visible ? "transparent" : "rgba(251,191,36,0.16)",
              "&:hover": {
                color: item.visible ? "white" : "#fde68a",
                bgcolor: item.visible ? "rgba(255,255,255,0.1)" : "rgba(251,191,36,0.28)",
              },
            }}
          >
            {item.visible ? (
              <VisibilityRoundedIcon sx={{ fontSize: 15 }} />
            ) : (
              <VisibilityOffRoundedIcon sx={{ fontSize: 15 }} />
            )}
          </IconButton>
        </FloatingHoverCard>
      )}

      {/* Portal hover status guide orbs */}
      {guideOrbs.length > 0 ? (
        <FloatingHoverCard
          cardWidth={205}
          content={
            <Box>
              <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#bb99ff", borderBottom: "1px solid rgba(255,255,255,0.1)", pb: 0.5, mb: 0.6 }}>
                點擊開啟單位詳情
              </Typography>
              <Stack spacing={0.45}>
                {guideOrbs.map((o) => (
                  <Stack key={o.key} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                    <Typography sx={{ fontSize: 11, fontWeight: "bold", color: o.color }}>{o.label}</Typography>
                    {o.meta && (
                      <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: "#94a3b8" }}>{o.meta}</Typography>
                    )}
                  </Stack>
                ))}
              </Stack>
            </Box>
          }
        >
          <Box
            onClick={openUnitInspect}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.55,
              px: 0.9,
              py: 0.45,
              borderRadius: 99,
              cursor: "pointer",
              bgcolor: "rgba(0,0,0,0.34)",
              border: "1px solid rgba(255,255,255,0.14)",
              flexShrink: 0,
              "&:hover": { borderColor: "#bb99ff", bgcolor: "rgba(187,153,255,0.16)" },
            }}
          >
            {guideOrbs.slice(0, 3).map((orb) => (
              <span
                key={orb.key}
                className="status-orb-pulse"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: orb.color,
                  boxShadow: `0 0 8px ${orb.color}`,
                  display: "inline-block",
                }}
              />
            ))}
            {guideOrbs.length > 3 && (
              <Typography sx={{ fontSize: 10, fontFamily: "monospace", fontWeight: "bold", color: "#e2e8f0", ml: 0.2 }}>
                +{guideOrbs.length - 3}
              </Typography>
            )}
          </Box>
        </FloatingHoverCard>
      ) : (
        <IconButton
          size="small"
          onClick={openUnitInspect}
          sx={{
            p: 0.4,
            color: "rgba(255,255,255,0.28)",
            "&:hover": { color: "#bb99ff", bgcolor: "rgba(187,153,255,0.12)" },
          }}
        >
          <InfoOutlinedIcon sx={{ fontSize: 16 }} />
        </IconButton>
      )}

      {/* Initiative score pill */}
      {!isDailyRow && (
        <Box
          sx={{
            px: 0.65,
            py: 0.2,
            borderRadius: 2,
            bgcolor: inputHasFocus ? "rgba(187,153,255,0.25)" : "rgba(0,0,0,0.32)",
            border: "1px solid rgba(255,255,255,0.1)",
            flexShrink: 0,
          }}
        >
          <Input
            disableUnderline
            disabled={role === "PLAYER"}
            sx={{ width: 30 }}
            onFocus={(evt) => {
              setInputHasFocus(true);
              initialCountRef.current = item.count;
              (evt.target as HTMLInputElement).select();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (e.target as HTMLInputElement).blur();
              }
            }}
            onBlur={(e) => {
              setInputHasFocus(false);
              const normalized = e.target.value.trim() === "" ? "0" : e.target.value.trim();
              if (normalized !== item.count && onCountChange) {
                onCountChange(normalized);
              }
              if (normalized !== initialCountRef.current && onCountCommit) {
                onCountCommit(normalized);
              }
            }}
            inputProps={{
              sx: {
                textAlign: "center",
                p: 0,
                fontSize: 14,
                fontWeight: 900,
                fontFamily: "monospace",
                color: item.active ? "#bb99ff" : "white",
              },
            }}
            value={item.count}
            onChange={(e) => onCountChange && onCountChange(e.target.value)}
            onDoubleClick={(e) => e.stopPropagation()}
          />
        </Box>
      )}
    </Box>
  );
}

function removeFromInitiative(itemId: string, isActive: boolean) {
  OBR.scene.items.getItems([itemId]).then((items) => {
    OBR.scene.items.updateItems(items, (items) => {
      for (const item of items) {
        delete item.metadata[getPluginId("metadata")];
      }
    });
  });

  if (isActive) {
    removeLabel();
  }
}