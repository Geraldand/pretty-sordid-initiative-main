import { useEffect, useState, useRef, useMemo } from "react";
import { Typography, Box, Stack, Avatar, Checkbox, IconButton, Button, Chip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import UploadIcon from "@mui/icons-material/Upload";
import DownloadIcon from "@mui/icons-material/Download";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import StarOutlineRoundedIcon from "@mui/icons-material/StarOutlineRounded";
import ModeEditRoundedIcon from "@mui/icons-material/ModeEditRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import MyLocationRoundedIcon from "@mui/icons-material/MyLocationRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import OBR, { Item, isImage } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import "../tailwind.css";
import addThemeToBody from "../helpers/addThemeToBody";
import {
  DEFAULT_STATUSES,
  STATUS_TONE_STYLES,
  VECTOR_ICON_KEYS,
  STATUS_ROLL_TARGET_OPTIONS,
  CustomStatusDef,
  findStatusDef,
  formatStatusEffectsTags,
} from "../helpers/statusConfig";
import {
  StatusDurationUnit,
  StatusTone,
  TokenStatus,
  StatusMechanicalEffects,
  formatStatusDuration,
  cleanTokenStatus,
} from "../components/InitiativeItem";
import { StatusIcon } from "../components/StatusIcon";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import {
  extractCharacterSnapshot,
  CharacterSheetSnapshot,
  updateCharacterExhaustion,
  applyStatusTempHpIfNeeded,
} from "../helpers/characterSheetBridge";
import { getUtf8ByteLength } from "../helpers/roomCollabStore";
import { panToItem } from "../helpers/findItem";
import { playClickSound } from "../helpers/sound";
import { STATUS_WORKSHOP_MODAL_ID } from "./SettingsButton";

const CUSTOM_STATUSES_ID = "customStatuses";

const PRESET_DURATIONS: Array<{ label: string; duration: number; unit: StatusDurationUnit }> = [
  { label: "1 回", duration: 1, unit: "round" },
  { label: "3 回", duration: 3, unit: "round" },
  { label: "10 分", duration: 10, unit: "minute" },
  { label: "1 時", duration: 60, unit: "minute" },
  { label: "常駐", duration: -1, unit: "round" },
];

// Compress uploaded custom status icon to lightweight 72px WebP
function compressStatusIcon(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const size = 72;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL("image/webp", 0.72));
      };
      img.onerror = reject;
      img.src = ev.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
interface CasterMenuItem {
  id: string;
  name: string;
  avatarUrl?: string;
  concSpell?: string;
}

interface CasterMenuGroup {
  key: string;
  label: string;
  color: string;
  order: number;
  items: CasterMenuItem[];
}

function resolveSheetCategoryGroup(
  snap?: CharacterSheetSnapshot
): Omit<CasterMenuGroup, "items"> {
  if (!snap || !snap.hasSheet) {
    return { key: "uncategorized", label: "未分類單位", color: "#94a3b8", order: 6 };
  }
  const raw = (snap.sheetCategory || "").trim();
  const lower = raw.toLowerCase();

  if (
    lower === "player" ||
    lower === "pc" ||
    lower === "party" ||
    raw.includes("玩家") ||
    raw.includes("主角") ||
    raw.includes("小隊")
  ) {
    return { key: "player", label: "玩家角色", color: "#34d399", order: 1 };
  }
  if (
    lower === "ally" ||
    lower === "companion" ||
    raw.includes("盟友") ||
    raw.includes("隊友") ||
    raw.includes("夥伴")
  ) {
    return { key: "ally", label: "盟友單位", color: "#38bdf8", order: 2 };
  }
  if (
    lower === "enemy" ||
    lower === "monster" ||
    lower === "boss" ||
    lower === "foe" ||
    lower === "hostile" ||
    raw.includes("敵") ||
    raw.includes("怪") ||
    raw.includes("首領") ||
    raw.includes("反派")
  ) {
    return { key: "enemy", label: "敵方單位", color: "#fb7185", order: 3 };
  }
  if (
    lower === "npc" ||
    lower === "neutral" ||
    raw.includes("中立") ||
    raw.includes("居民")
  ) {
    return { key: "npc", label: "中立與 NPC", color: "#fbbf24", order: 4 };
  }
  if (!raw || lower === "uncategorized" || raw === "未分類") {
    return { key: "uncategorized", label: "未分類單位", color: "#94a3b8", order: 6 };
  }
  return { key: `custom:${raw}`, label: raw, color: "#bb99ff", order: 5 };
}

// Custom dark frosted dropdown menu grouped by character sheet category
function FrostedCasterMenu({
  value,
  groups,
  onChange,
}: {
  value: string;
  groups: CasterMenuGroup[];
  onChange: (nextId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDocDown);
    return () => window.removeEventListener("mousedown", onDocDown);
  }, [open]);

  const selectedEntry = useMemo(() => {
    for (const grp of groups) {
      const hit = grp.items.find((it) => it.id === value);
      if (hit) return { item: hit, color: grp.color };
    }
    return null;
  }, [groups, value]);

  return (
    <Box ref={wrapRef} sx={{ position: "relative", flex: 1, minWidth: 0 }}>
      <Button
        fullWidth
        size="small"
        onClick={() => {
          playClickSound();
          setOpen((p) => !p);
        }}
        endIcon={
          <KeyboardArrowDownRoundedIcon
            sx={{
              fontSize: 16,
              color: "rgba(255,255,255,0.7)",
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 0.16s",
            }}
          />
        }
        sx={{
          justifyContent: "space-between",
          px: 1.25,
          py: 0.45,
          borderRadius: 99,
          textTransform: "none",
          bgcolor: "rgba(0,0,0,0.36)",
          border: `1px solid ${open ? "#34d399" : "rgba(255,255,255,0.14)"}`,
          color: "#f8fafc",
          "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
        }}
      >
        <Stack direction="row" alignItems="center" spacing={0.75} sx={{ minWidth: 0 }}>
          {selectedEntry?.item.avatarUrl && (
            <Avatar src={selectedEntry.item.avatarUrl} sx={{ width: 18, height: 18, flexShrink: 0 }} />
          )}
          <Typography
            sx={{
              fontSize: 11.5,
              fontWeight: 800,
              color: selectedEntry ? "#f8fafc" : "rgba(255,255,255,0.8)",
            }}
            noWrap
          >
            {selectedEntry ? selectedEntry.item.name : "不綁定，獨立計算時效"}
          </Typography>
          {selectedEntry?.item.concSpell && (
            <Chip
              size="small"
              label={`專注：${selectedEntry.item.concSpell}`}
              sx={{
                height: 18,
                fontSize: 9.5,
                fontWeight: "bold",
                bgcolor: "rgba(52,211,153,0.2)",
                color: "#6ee7b7",
                maxWidth: 130,
              }}
            />
          )}
        </Stack>
      </Button>

      {open && (
        <Box
          sx={{
            position: "absolute",
            left: 0,
            right: 0,
            top: "calc(100% + 6px)",
            zIndex: 130,
            p: 0.65,
            borderRadius: 2.5,
            bgcolor: "rgba(22,26,42,0.97)",
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(255,255,255,0.14)",
            boxShadow: "0 16px 38px rgba(0,0,0,0.72)",
            maxHeight: 270,
            overflowY: "auto",
          }}
        >
          <Stack spacing={0.55}>
            <Box
              onClick={() => {
                playClickSound();
                onChange("");
                setOpen(false);
              }}
              sx={{
                px: 1.15,
                py: 0.65,
                borderRadius: 1.75,
                cursor: "pointer",
                bgcolor: !value ? "rgba(52,211,153,0.2)" : "transparent",
                border: !value ? "1px solid rgba(52,211,153,0.55)" : "1px solid transparent",
                "&:hover": { bgcolor: !value ? "rgba(52,211,153,0.28)" : "rgba(255,255,255,0.08)" },
              }}
            >
              <Typography
                sx={{
                  fontSize: 11.5,
                  fontWeight: !value ? 900 : 600,
                  color: !value ? "#6ee7b7" : "#e2e8f0",
                }}
              >
                不綁定，獨立計算時效
              </Typography>
            </Box>

            {groups.map((grp) => (
              <Box key={grp.key}>
                <Stack direction="row" alignItems="center" spacing={0.6} sx={{ px: 0.9, pt: 0.45, pb: 0.3 }}>
                  <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: grp.color, flexShrink: 0 }} />
                  <Typography sx={{ fontSize: 10, fontWeight: 900, color: grp.color, letterSpacing: 0.4 }}>
                    {grp.label}
                  </Typography>
                  <Typography sx={{ fontSize: 9.5, color: "rgba(255,255,255,0.4)", fontFamily: "monospace" }}>
                    {grp.items.length}
                  </Typography>
                </Stack>

                <Stack spacing={0.25}>
                  {grp.items.map((item) => {
                    const selected = item.id === value;
                    return (
                      <Box
                        key={item.id}
                        onClick={() => {
                          playClickSound();
                          onChange(item.id);
                          setOpen(false);
                        }}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 0.85,
                          px: 1.05,
                          py: 0.58,
                          borderRadius: 1.75,
                          cursor: "pointer",
                          bgcolor: selected ? `${grp.color}26` : "transparent",
                          border: selected ? `1px solid ${grp.color}66` : "1px solid transparent",
                          "&:hover": { bgcolor: selected ? `${grp.color}34` : "rgba(255,255,255,0.08)" },
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={0.8} sx={{ minWidth: 0 }}>
                          <Avatar src={item.avatarUrl} sx={{ width: 20, height: 20, flexShrink: 0 }} />
                          <Typography
                            sx={{
                              fontSize: 11.5,
                              fontWeight: selected ? 900 : 600,
                              color: selected ? grp.color : "#f8fafc",
                            }}
                            noWrap
                          >
                            {item.name}
                          </Typography>
                        </Stack>

                        {item.concSpell && (
                          <Chip
                            size="small"
                            label={`專注：${item.concSpell}`}
                            sx={{
                              height: 18,
                              fontSize: 9.5,
                              fontWeight: "bold",
                              flexShrink: 0,
                              bgcolor: "rgba(52,211,153,0.18)",
                              color: "#6ee7b7",
                              border: "1px solid rgba(52,211,153,0.35)",
                            }}
                          />
                        )}
                      </Box>
                    );
                  })}
                </Stack>
              </Box>
            ))}
          </Stack>
        </Box>
      )}
    </Box>
  );
}
interface DraftRollEffectRow {
  id: string;
  target: string;
  flatBonus: number;
  bonusDice: string;
  rollMode: "none" | "advantage" | "disadvantage";
}

const ROLL_TARGET_GROUPS = ["通用與戰鬥", "豁免檢定", "屬性檢定", "指定技能"] as const;

function FrostedRollTargetSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextTarget: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  const currentLabel =
    STATUS_ROLL_TARGET_OPTIONS.find((o) => o.id === value)?.label || value || "選擇目標";

  return (
    <Box ref={rootRef} sx={{ position: "relative", flex: 1, minWidth: 132 }}>
      <Button
        fullWidth
        size="small"
        onClick={() => {
          playClickSound();
          setOpen((v) => !v);
        }}
        endIcon={
          <KeyboardArrowDownRoundedIcon
            sx={{
              fontSize: 16,
              color: "#bb99ff",
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 0.16s ease",
            }}
          />
        }
        sx={{
          justifyContent: "space-between",
          textTransform: "none",
          borderRadius: 99,
          px: 1.4,
          py: 0.45,
          minHeight: 30,
          bgcolor: "rgba(15,18,30,0.72)",
          color: "#f8fafc",
          border: open ? "1px solid #bb99ff" : "1px solid rgba(255,255,255,0.14)",
          "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
        }}
      >
        <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: "#f8fafc" }} noWrap>
          {currentLabel}
        </Typography>
      </Button>

      {open && (
        <Box
          sx={{
            position: "absolute",
            left: 0,
            right: 0,
            minWidth: 210,
            top: "calc(100% + 5px)",
            zIndex: 180,
            p: 0.65,
            borderRadius: 2.5,
            bgcolor: "rgba(22,26,42,0.98)",
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(255,255,255,0.15)",
            boxShadow: "0 16px 38px rgba(0,0,0,0.75)",
            maxHeight: 240,
            overflowY: "auto",
          }}
        >
          <Stack spacing={0.5}>
            {ROLL_TARGET_GROUPS.map((grp) => {
              const opts = STATUS_ROLL_TARGET_OPTIONS.filter((o) => o.group === grp);
              return (
                <Box key={grp}>
                  <Typography
                    sx={{
                      px: 0.9,
                      pt: 0.4,
                      pb: 0.25,
                      fontSize: 9.5,
                      fontWeight: 900,
                      color: "#bb99ff",
                      letterSpacing: 0.4,
                    }}
                  >
                    {grp}
                  </Typography>
                  <Stack spacing={0.2}>
                    {opts.map((opt) => {
                      const active = opt.id === value;
                      return (
                        <Box
                          key={opt.id}
                          onClick={() => {
                            playClickSound();
                            onChange(opt.id);
                            setOpen(false);
                          }}
                          sx={{
                            px: 1.05,
                            py: 0.5,
                            borderRadius: 1.5,
                            cursor: "pointer",
                            bgcolor: active ? "rgba(187,153,255,0.22)" : "transparent",
                            border: active ? "1px solid rgba(187,153,255,0.55)" : "1px solid transparent",
                            "&:hover": {
                              bgcolor: active ? "rgba(187,153,255,0.28)" : "rgba(255,255,255,0.08)",
                            },
                          }}
                        >
                          <Typography
                            sx={{
                              fontSize: 11.5,
                              fontWeight: active ? 900 : 600,
                              color: active ? "#e9d5ff" : "#f1f5f9",
                            }}
                          >
                            {opt.label}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </Box>
      )}
    </Box>
  );
}

export default function Settings(): JSX.Element {
  const [sceneTokens, setSceneTokens] = useState<Item[]>([]);
  const [initiativeOrder, setInitiativeOrder] = useState<Record<string, string>>({});
  const [tokenFilter, setTokenFilter] = useState<"initiative" | "party" | "all">("initiative");
  const [selectedTokenIds, setSelectedTokenIds] = useState<string[]>([]);
  const [linkedCasterId, setLinkedCasterId] = useState<string>("");
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [presetIdx, setPresetIdx] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<string>("全部");
  const [tokenSearch, setTokenSearch] = useState<string>("");
  const [statusSearch, setStatusSearch] = useState<string>("");
  const [showCustomManager, setShowCustomManager] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Custom status drafts
  const [editingCustomName, setEditingCustomName] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftCategory, setDraftCategory] = useState("自訂");
  const [draftTone, setDraftTone] = useState<StatusTone>("control");
  const [draftIconKey, setDraftIconKey] = useState<string>("sparkle");
  const [draftIconUrl, setDraftIconUrl] = useState<string>("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftRollEffects, setDraftRollEffects] = useState<DraftRollEffectRow[]>([]);
  const [draftAcMod, setDraftAcMod] = useState<number>(0);
  const [draftSpeedMod, setDraftSpeedMod] = useState<number>(0);
  const [draftTempHp, setDraftTempHp] = useState<number>(0);
  const [initialApplied, setInitialApplied] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);
  addThemeToBody("dark");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2000);
  };

  useEffect(() => {
    const fetchTokens = (items: Item[]) => {
      const tokens = items.filter((i) => {
        if (!isImage(i) || (i.layer !== "CHARACTER" && i.layer !== "MOUNT")) return false;
        const meta = (i.metadata || {}) as Record<string, any>;
        if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) return false;
        return true;
      });
      setSceneTokens(tokens);
    };

    OBR.scene.items.getItems().then(fetchTokens);
    const unsubScene = OBR.scene.items.onChange(fetchTokens);

    const loadRoomData = async () => {
      const meta = await OBR.room.getMetadata();
      const custom = meta[getPluginId(CUSTOM_STATUSES_ID)] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    };
    loadRoomData();

    const unsubRoom = OBR.room.onMetadataChange((meta) => {
      const custom = meta[getPluginId(CUSTOM_STATUSES_ID)] as CustomStatusDef[] | undefined;
      if (Array.isArray(custom)) setCustomStatuses(custom);
    });

    const loadOrder = async () => {
      const meta = await OBR.scene.getMetadata();
      setInitiativeOrder((meta[getPluginId("order")] as Record<string, string>) || {});
    };
    loadOrder();

    const unsubOrder = OBR.scene.onMetadataChange((meta) => {
      setInitiativeOrder((meta[getPluginId("order")] as Record<string, string>) || {});
    });

    return () => {
      unsubScene();
      unsubRoom();
      unsubOrder();
    };
  }, []);

  const sheetMap = useMemo(() => {
    const map: Record<string, CharacterSheetSnapshot> = {};
    for (const t of sceneTokens) {
      map[t.id] = extractCharacterSnapshot(t);
    }
    return map;
  }, [sceneTokens]);

  const initKey = getPluginId("metadata");

  const initiativeTokens = useMemo(() => {
    const inInit = sceneTokens.filter((t) => {
      const m = t.metadata[initKey] as any;
      return m && typeof m.count === "string";
    });
    const values = Object.values(initiativeOrder);
    const ordered: Item[] = [];
    for (const id of values) {
      const found = inInit.find((t) => t.id === id);
      if (found) ordered.push(found);
    }
    for (const t of inInit) {
      if (!ordered.some((o) => o.id === t.id)) ordered.push(t);
    }
    return ordered;
  }, [sceneTokens, initiativeOrder, initKey]);

  const partyTokens = useMemo(() => {
    const editable = sceneTokens.filter(
      (t) => sheetMap[t.id]?.hasSheet && sheetMap[t.id].sheetPermission === "edit"
    );
    const explicit = editable.filter((t) => sheetMap[t.id]?.sheetCategory === "player");
    return explicit.length > 0 ? explicit : editable;
  }, [sceneTokens, sheetMap]);

  const visibleTokens = useMemo(() => {
    const base =
      tokenFilter === "initiative"
        ? initiativeTokens
        : tokenFilter === "party"
        ? partyTokens
        : sceneTokens;
    const kw = tokenSearch.trim().toLowerCase();
    if (!kw) return base;
    return base.filter((t) => {
      const name = ((t as any).text?.plainText || t.name || "").toLowerCase();
      return name.includes(kw);
    });
  }, [tokenFilter, initiativeTokens, partyTokens, sceneTokens, tokenSearch]);

  const displayNameMap = useMemo(() => {
    const totalCounts: Record<string, number> = {};
    for (const t of sceneTokens) {
      const raw = (t as any).text?.plainText || t.name || "未命名";
      totalCounts[raw] = (totalCounts[raw] || 0) + 1;
    }
    const seenCounts: Record<string, number> = {};
    const result: Record<string, string> = {};
    for (const t of sceneTokens) {
      const raw = (t as any).text?.plainText || t.name || "未命名";
      if (totalCounts[raw] > 1) {
        seenCounts[raw] = (seenCounts[raw] || 0) + 1;
        result[t.id] = `${raw} #${seenCounts[raw]}`;
      } else {
        result[t.id] = raw;
      }
    }
    return result;
  }, [sceneTokens]);
const groupedCasterOptions = useMemo<CasterMenuGroup[]>(() => {
    const map = new Map<string, CasterMenuGroup>();
    for (const t of sceneTokens) {
      const snap = sheetMap[t.id];
      const meta = resolveSheetCategoryGroup(snap);
      if (!map.has(meta.key)) {
        map.set(meta.key, { ...meta, items: [] });
      }
      map.get(meta.key)!.items.push({
        id: t.id,
        name: displayNameMap[t.id] || "未命名",
        avatarUrl: (t as any).image?.url,
        concSpell: snap?.concentratingSpell?.name,
      });
    }

    const groups = Array.from(map.values()).sort((a, b) => a.order - b.order);
    for (const grp of groups) {
      grp.items.sort((a, b) => {
        if (a.concSpell && !b.concSpell) return -1;
        if (!a.concSpell && b.concSpell) return 1;
        return a.name.localeCompare(b.name, "zh-Hant");
      });
    }
    return groups;
  }, [sceneTokens, sheetMap, displayNameMap]);
  const syncFromMapSelection = async (silent = false) => {
    const sel = await OBR.player.getSelection();
    if (!sel || sel.length === 0) {
      if (!silent) showToast("地圖上目前未框選任何棋子");
      return false;
    }
    const validIds = sel.filter((id) => sceneTokens.some((t) => t.id === id));
    if (validIds.length === 0) {
      if (!silent) showToast("框選的物件非角色棋子");
      return false;
    }
    const allInInit = validIds.every((id) => initiativeTokens.some((t) => t.id === id));
    if (!allInInit) setTokenFilter("all");
    setSelectedTokenIds(validIds);
    if (!silent) showToast(`已同步地圖選取 ${validIds.length} 個單位`);
    return true;
  };

  useEffect(() => {
    if (initialApplied || sceneTokens.length === 0) return;
    const initSelect = async () => {
      const params = new URLSearchParams(window.location.search);
      const multiIds = (params.get("tokenIds") || "")
        .split(",")
        .map((s) => s.trim())
        .filter((id) => sceneTokens.some((t) => t.id === id));
      const singleId = params.get("tokenId");

      if (multiIds.length > 0) {
        setSelectedTokenIds(multiIds);
        if (!multiIds.every((id) => initiativeTokens.some((t) => t.id === id))) {
          setTokenFilter("all");
        }
      } else if (singleId && sceneTokens.some((t) => t.id === singleId)) {
        setSelectedTokenIds([singleId]);
        if (!initiativeTokens.some((t) => t.id === singleId)) {
          setTokenFilter("all");
        }
      } else {
        const synced = await syncFromMapSelection(true);
        if (!synced) {
          if (initiativeTokens.length > 0) {
            setSelectedTokenIds([initiativeTokens[0].id]);
          } else {
            setTokenFilter(partyTokens.length > 0 ? "party" : "all");
            const fallback = partyTokens[0] || sceneTokens[0];
            if (fallback) setSelectedTokenIds([fallback.id]);
          }
        }
      }
      setInitialApplied(true);
    };
    initSelect();
  }, [sceneTokens, initiativeTokens, partyTokens, initialApplied]);

  const selectedTokens = useMemo(
    () => sceneTokens.filter((t) => selectedTokenIds.includes(t.id)),
    [sceneTokens, selectedTokenIds]
  );

  const activeStatusesOnSelected = useMemo(() => {
    if (selectedTokens.length === 0) return [];
    const byName = new Map<string, TokenStatus>();
    for (const t of selectedTokens) {
      const meta = t.metadata[initKey] as any;
      const list: TokenStatus[] = Array.isArray(meta?.statuses)
        ? meta.statuses.filter((s: TokenStatus) => s.duration !== 0)
        : [];
      for (const st of list) {
        if (!byName.has(st.name)) byName.set(st.name, st);
      }
    }
    return Array.from(byName.values());
  }, [selectedTokens, initKey]);

  const handleSelectSingleAndLocate = (tokenId: string) => {
    playClickSound();
    setSelectedTokenIds([tokenId]);
    panToItem(tokenId).catch(() => {});
    OBR.player.select([tokenId]).catch(() => {});
  };

  const handleToggleTargetCheckbox = (tokenId: string) => {
    playClickSound();
    setSelectedTokenIds((prev) =>
      prev.includes(tokenId) ? prev.filter((x) => x !== tokenId) : [...prev, tokenId]
    );
  };

  const handleInstantToggleStatus = async (def: {
    id?: string;
    name: string;
    iconKey?: string;
    iconUrl?: string;
    tone?: StatusTone;
    description?: string;
    effects?: StatusMechanicalEffects;
    isCustom?: boolean;
  }) => {
    if (selectedTokenIds.length === 0) {
      showToast("請先選取目標單位");
      return;
    }
    playClickSound();
    const preset = PRESET_DURATIONS[presetIdx] || PRESET_DURATIONS[0];
    const allHaveIt = selectedTokens.every((t) => {
      const meta = t.metadata[initKey] as any;
      return Array.isArray(meta?.statuses) && meta.statuses.some((s: TokenStatus) => s.name === def.name && s.duration !== 0);
    });

    const casterName = linkedCasterId ? displayNameMap[linkedCasterId] || "施法者" : undefined;

    await OBR.scene.items.updateItems(selectedTokenIds, (items) => {
      for (const item of items) {
        const meta = (item.metadata[initKey] as Record<string, any>) || {};
        const cur: TokenStatus[] = Array.isArray(meta.statuses)
          ? meta.statuses.filter((s: TokenStatus) => s.duration !== 0)
          : [];
        if (allHaveIt) {
          const next = cur.filter((s) => s.name !== def.name).map(cleanTokenStatus);
          if (next.length === 0 && meta.count === undefined) {
            delete item.metadata[initKey];
          } else {
            item.metadata[initKey] = { ...meta, statuses: next };
          }
        } else {
          const entry = cleanTokenStatus({
            name: def.name,
            duration: preset.duration,
            unit: preset.unit,
            iconKey: def.iconKey,
            customStatusId: def.isCustom ? def.id || def.name : undefined,
            iconUrl: def.isCustom ? undefined : def.iconUrl,
            tone: def.tone || "control",
            description: def.description,
            effects: def.effects,
            source: "DM 設定",
            isConcentration: def.name === "專注",
            linkedCasterId: linkedCasterId || undefined,
            linkedCasterName: casterName,
          });
          const next = cur.map(cleanTokenStatus);
          const idx = next.findIndex((s) => s.name === def.name);
          if (idx !== -1) next[idx] = entry;
          else next.push(entry);
          item.metadata[initKey] = { ...meta, statuses: next };
        }
      }
    });

    if (!allHaveIt && def.effects?.tempHp && def.effects.tempHp > 0) {
      await applyStatusTempHpIfNeeded(selectedTokenIds, def.effects.tempHp, def.name);
    }
  };

  const mutateActiveStatus = async (
    statusName: string,
    updater: (s: TokenStatus) => TokenStatus | null
  ) => {
    if (selectedTokenIds.length === 0) return;
    playClickSound();
    await OBR.scene.items.updateItems(selectedTokenIds, (items) => {
      for (const item of items) {
        const meta = item.metadata[initKey] as Record<string, any> | undefined;
        if (!meta || !Array.isArray(meta.statuses)) continue;
        const next: TokenStatus[] = [];
        for (const st of meta.statuses as TokenStatus[]) {
          if (st.name !== statusName) {
            next.push(cleanTokenStatus(st));
            continue;
          }
          const updated = updater(st);
          if (updated) next.push(cleanTokenStatus(updated));
        }
        if (next.length === 0 && meta.count === undefined) {
          delete item.metadata[initKey];
        } else {
          item.metadata[initKey] = { ...meta, statuses: next };
        }
      }
    });
  };

  const handleClearSelectedStatuses = async () => {
    if (selectedTokenIds.length === 0) return;
    playClickSound();
    await OBR.scene.items.updateItems(selectedTokenIds, (items) => {
      for (const item of items) {
        const meta = item.metadata[initKey] as Record<string, any> | undefined;
        if (!meta) continue;
        if (meta.count === undefined) {
          delete item.metadata[initKey];
        } else {
          item.metadata[initKey] = { ...meta, statuses: [] };
        }
      }
    });
    showToast("已清空所選單位狀態");
  };

  const handlePickGalleryIcon = async () => {
    playClickSound();
    try {
      const assets = await OBR.assets.downloadImages(false);
      if (assets && assets.length > 0 && (assets[0] as any).image?.url) {
        setDraftIconUrl((assets[0] as any).image.url);
      }
    } catch {
      // Cancelled asset selection
    }
  };

  const handleSaveCustomStatus = async () => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    playClickSound();

    if (
      editingCustomName !== trimmed &&
      (DEFAULT_STATUSES.some((s) => s.name === trimmed) ||
        customStatuses.some((c) => c.name === trimmed))
    ) {
      showToast("狀態名稱重複");
      return;
    }

    const validRollEffects = draftRollEffects
      .filter((r) => r.flatBonus !== 0 || r.bonusDice.trim() !== "" || r.rollMode !== "none")
      .map((r) => ({
        target: r.target,
        ...(r.flatBonus !== 0 ? { flatBonus: r.flatBonus } : {}),
        ...(r.bonusDice.trim() ? { bonusDice: r.bonusDice.trim() } : {}),
        ...(r.rollMode !== "none" ? { rollMode: r.rollMode } : {}),
      }));
    const effects: StatusMechanicalEffects = {};
    if (validRollEffects.length > 0) {
      effects.rollEffects = validRollEffects;
    }
    if (draftAcMod !== 0) effects.acMod = draftAcMod;
    if (draftSpeedMod !== 0) effects.speedMod = draftSpeedMod;
    if (draftTempHp > 0) effects.tempHp = draftTempHp;

    const existingId = editingCustomName
      ? customStatuses.find((c) => c.name === editingCustomName)?.id
      : undefined;
    const entry: CustomStatusDef = {
      id: existingId || `cst_${Date.now().toString(36)}`,
      name: trimmed,
      category: draftCategory.trim() || "自訂",
      tone: draftTone,
      description: draftDesc.trim(),
      ...(Object.keys(effects).length > 0 ? { effects } : {}),
    };
    if (draftIconUrl) entry.iconUrl = draftIconUrl;
    else entry.iconKey = draftIconKey;

    const nextList = editingCustomName
      ? customStatuses.map((c) => (c.name === editingCustomName ? entry : c))
      : [...customStatuses, entry];

    if (getUtf8ByteLength(nextList) > 6500) {
      showToast("自訂狀態總容量已達安全上限 (6.5KB)，請改用向量圖騰");
      return;
    }

    const currentRoomMeta = await OBR.room.getMetadata();
    const projectedBytes = getUtf8ByteLength({
      ...currentRoomMeta,
      [getPluginId(CUSTOM_STATUSES_ID)]: nextList,
    });
    if (projectedBytes > 14500) {
      showToast("房間共享上限將超過 16KB，請精簡狀態圖示後再儲存");
      return;
    }

    setCustomStatuses(nextList);
    await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: nextList });
    setEditingCustomName(null);
    setDraftName("");
    setDraftDesc("");
    setDraftIconUrl("");
    setDraftRollEffects([]);
    setDraftAcMod(0);
    setDraftSpeedMod(0);
    setDraftTempHp(0);
    showToast("已儲存自訂狀態");
  };

  const handleDeleteCustomStatus = async (name: string) => {
    playClickSound();
    const nextList = customStatuses.filter((c) => c.name !== name);
    setCustomStatuses(nextList);
    await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: nextList });
    showToast(`已刪除自訂狀態：${name}`);
  };

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressStatusIcon(file);
      setDraftIconUrl(compressed);
    } catch {
      showToast("圖片壓縮失敗");
    } finally {
      e.target.value = "";
    }
  };

  const handleExportCustom = () => {
    playClickSound();
    const blob = new Blob([JSON.stringify(customStatuses, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "battlefield_custom_statuses.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportCustom = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (!Array.isArray(parsed)) return;
        if (getUtf8ByteLength(parsed) > 6500) {
          showToast("匯入檔案容量超過安全上限 (6.5KB)");
          return;
        }
        setCustomStatuses(parsed);
        await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: parsed });
        showToast(`已匯入 ${parsed.length} 項自訂狀態`);
      } catch {
        showToast("JSON 格式無效");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const singleSheet = selectedTokenIds.length === 1 ? sheetMap[selectedTokenIds[0]] : null;

  const combinedStatuses = useMemo(
    () => [
      ...DEFAULT_STATUSES.map((s) => ({ ...s, id: undefined as string | undefined, isCustom: false })),
      ...customStatuses.map((c) => ({
        id: c.id || c.name,
        name: c.name,
        conditionId: undefined,
        tone: (c.tone || "control") as StatusTone,
        iconKey: c.iconKey,
        iconUrl: c.iconUrl,
        category: c.category || "自訂",
        description: c.description || "",
        effects: c.effects,
        isCustom: true,
      })),
    ],
    [customStatuses]
  );

  const categories = useMemo(
    () => [
      "全部",
      "增益",
      "控場",
      "減益",
      "致命",
      ...Array.from(new Set(customStatuses.map((c) => c.category || "自訂"))),
    ],
    [customStatuses]
  );

  const filteredStatuses = combinedStatuses.filter((s) => {
    const matchCategory = categoryFilter === "全部" || s.category === categoryFilter;
    if (!matchCategory) return false;
    const kw = statusSearch.trim().toLowerCase();
    if (!kw) return true;
    return (
      s.name.toLowerCase().includes(kw) ||
      s.category.toLowerCase().includes(kw) ||
      (s.description || "").toLowerCase().includes(kw)
    );
  });

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#222639",
        color: "#f8fafc",
        overflow: "hidden",
      }}
    >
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
            boxShadow: 6,
          }}
        >
          {toastMsg}
        </Box>
      )}

      {/* Top header */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{
          px: 2.25,
          py: 1.4,
          bgcolor: "#25293e",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          flexShrink: 0,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <Typography sx={{ fontSize: 15, fontWeight: 900 }}>狀態工坊</Typography>
          <Chip
            size="small"
            label={`已選 ${selectedTokenIds.length}`}
            sx={{ height: 22, bgcolor: "rgba(187,153,255,0.2)", color: "#bb99ff", fontWeight: "bold", fontSize: 11 }}
          />
        </Stack>

        <Stack direction="row" alignItems="center" spacing={0.75}>
          <Button
            size="small"
            startIcon={<TuneRoundedIcon sx={{ fontSize: 14 }} />}
            onClick={() => {
              playClickSound();
              setShowCustomManager((p) => !p);
            }}
            sx={{
              borderRadius: 99,
              px: 1.5,
              fontSize: 11,
              fontWeight: "bold",
              bgcolor: showCustomManager ? "#bb99ff" : "rgba(255,255,255,0.08)",
              color: showCustomManager ? "#0f172a" : "white",
              "&:hover": {
                bgcolor: showCustomManager ? "#c9adff" : "rgba(255,255,255,0.16)",
              },
            }}
          >
            {showCustomManager ? "返回套用" : "自訂庫"}
          </Button>
          <input ref={importInputRef} type="file" accept=".json" style={{ display: "none" }} onChange={handleImportCustom} />
          <FloatingHoverCard content="匯入自訂狀態" cardWidth={110}>
            <IconButton size="small" onClick={() => importInputRef.current?.click()} sx={{ color: "rgba(255,255,255,0.65)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>
              <UploadIcon fontSize="small" />
            </IconButton>
          </FloatingHoverCard>
          <FloatingHoverCard content="匯出自訂狀態" cardWidth={110}>
            <IconButton size="small" onClick={handleExportCustom} sx={{ color: "rgba(255,255,255,0.65)", "&:hover": { bgcolor: "rgba(255,255,255,0.1)" } }}>
              <DownloadIcon fontSize="small" />
            </IconButton>
          </FloatingHoverCard>
          <IconButton
            size="small"
            onClick={() => OBR.modal.close(STATUS_WORKSHOP_MODAL_ID)}
            sx={{ bgcolor: "rgba(255,255,255,0.08)", color: "white", "&:hover": { bgcolor: "#ef4444" } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      {/* Responsive dual-column body */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: { xs: "200px minmax(0, 1fr)", sm: "245px minmax(0, 1fr)" },
          overflow: "hidden",
        }}
      >
        {/* Left: Target token selector */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            borderRight: "1px solid rgba(255,255,255,0.08)",
            bgcolor: "rgba(0,0,0,0.16)",
            p: 1.4,
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          {/* 3-source scope switcher */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 0.4,
              p: 0.35,
              mb: 1,
              borderRadius: 99,
              bgcolor: "rgba(0,0,0,0.34)",
              flexShrink: 0,
            }}
          >
            {(
              [
                { id: "initiative", label: "先攻" },
                { id: "party", label: "小隊" },
                { id: "all", label: "全場" },
              ] as const
            ).map((tab) => {
              const active = tokenFilter === tab.id;
              return (
                <Button
                  key={tab.id}
                  size="small"
                  onClick={() => {
                    playClickSound();
                    setTokenFilter(tab.id);
                  }}
                  sx={{
                    minWidth: 0,
                    py: 0.3,
                    borderRadius: 99,
                    fontSize: 11,
                    fontWeight: "bold",
                    bgcolor: active ? "#bb99ff" : "transparent",
                    color: active ? "#0f172a" : "rgba(255,255,255,0.65)",
                    "&:hover": { bgcolor: active ? "#c9adff" : "rgba(255,255,255,0.08)" },
                  }}
                >
                  {tab.label}
                </Button>
              );
            })}
          </Box>

          <Stack direction="row" spacing={0.6} mb={1}>
            <Button
              size="small"
              fullWidth
              startIcon={<MyLocationRoundedIcon sx={{ fontSize: 13 }} />}
              onClick={() => {
                playClickSound();
                syncFromMapSelection(false);
              }}
              sx={{
                borderRadius: 99,
                fontSize: 11,
                fontWeight: "bold",
                bgcolor: "rgba(56,189,248,0.18)",
                color: "#7dd3fc",
                whiteSpace: "nowrap",
                "&:hover": { bgcolor: "rgba(56,189,248,0.32)" },
              }}
            >
              地圖框選
            </Button>
            <Button
              size="small"
              onClick={() => {
                playClickSound();
                const visIds = visibleTokens.map((t) => t.id);
                const allVisSelected = visIds.length > 0 && visIds.every((id) => selectedTokenIds.includes(id));
                setSelectedTokenIds(allVisSelected ? [] : visIds);
              }}
              sx={{
                borderRadius: 99,
                fontSize: 11,
                fontWeight: "bold",
                minWidth: 48,
                bgcolor: "rgba(255,255,255,0.08)",
                color: "white",
                "&:hover": { bgcolor: "rgba(255,255,255,0.18)" },
              }}
            >
              全選
            </Button>
          </Stack>

          {/* Unit quick search input */}
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.5}
            sx={{
              px: 1.1,
              py: 0.4,
              mb: 1,
              borderRadius: 99,
              bgcolor: "rgba(0,0,0,0.34)",
              border: "1px solid rgba(255,255,255,0.1)",
              flexShrink: 0,
            }}
          >
            <SearchRoundedIcon sx={{ fontSize: 15, color: "rgba(255,255,255,0.45)" }} />
            <input
              type="text"
              value={tokenSearch}
              onChange={(e) => setTokenSearch(e.target.value)}
              placeholder="搜尋單位名稱..."
              className="flex-1 min-w-0 bg-transparent text-xs text-white outline-none placeholder:text-white/35"
            />
          </Stack>

          <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
            {visibleTokens.length === 0 ? (
              <Typography sx={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textAlign: "center", mt: 6 }}>
                此分類目前無單位
              </Typography>
            ) : (
              <Stack spacing={0.7}>
                {visibleTokens.map((token) => {
                  const isSelected = selectedTokenIds.includes(token.id);
                  const meta = token.metadata[initKey] as any;
                  const activeCount = (meta?.statuses || []).filter((s: TokenStatus) => s.duration !== 0).length;
                  const snap = sheetMap[token.id];
                  const numberedName = displayNameMap[token.id] || "未命名";

                  return (
                    <Box
                      key={token.id}
                      onClick={() => handleSelectSingleAndLocate(token.id)}
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 0.9,
                        p: 0.9,
                        borderRadius: 2.5,
                        cursor: "pointer",
                        bgcolor: isSelected ? "rgba(187,153,255,0.18)" : "rgba(255,255,255,0.04)",
                        border: isSelected ? "1px solid #bb99ff" : "1px solid transparent",
                        "&:hover": {
                          bgcolor: isSelected ? "rgba(187,153,255,0.24)" : "rgba(255,255,255,0.08)",
                        },
                      }}
                    >
                      <Checkbox
                        size="small"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => handleToggleTargetCheckbox(token.id)}
                        sx={{ p: 0.2, color: "rgba(255,255,255,0.35)", "&.Mui-checked": { color: "#bb99ff" } }}
                      />
                      <Avatar src={(token as any).image?.url} sx={{ width: 28, height: 28 }} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontSize: 12, fontWeight: "bold", color: "white" }} noWrap>
                          {numberedName}
                        </Typography>
                        <Stack direction="row" spacing={0.6} alignItems="center">
                          {meta?.count !== undefined && (
                            <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: "#94a3b8" }}>
                              先{meta.count}
                            </Typography>
                          )}
                          {snap?.hasSheet && snap.maxHp > 0 && (
                            <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: "#34d399" }}>
                              HP {snap.hp}/{snap.maxHp}
                            </Typography>
                          )}
                          {activeCount > 0 && (
                            <Typography sx={{ fontSize: 10, color: "#93c5fd", fontWeight: "bold" }}>
                              {activeCount}態
                            </Typography>
                          )}
                        </Stack>
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Box>

        {/* Right: Single-page instant workshop OR custom status manager */}
        {showCustomManager ? (
          <Box sx={{ p: 2, overflowY: "auto", minWidth: 0 }}>
            <Stack spacing={1.5}>
              <Box sx={{ p: 1.5, borderRadius: 3, bgcolor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <Stack spacing={1.2}>
                  <Stack direction="row" spacing={1}>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="自訂狀態名稱"
                      className="flex-1 min-w-0 rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                    />
                    <input
                      type="text"
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      placeholder="分類"
                      className="w-24 rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-[#bb99ff]"
                    />
                  </Stack>

                  <Stack direction="row" spacing={0.65} alignItems="center" flexWrap="wrap" useFlexGap>
                    {(["buff", "control", "debuff", "lethal"] as StatusTone[]).map((t) => {
                      const st = STATUS_TONE_STYLES[t];
                      const active = draftTone === t;
                      return (
                        <Chip
                          key={t}
                          size="small"
                          label={st.label}
                          onClick={() => {
                            playClickSound();
                            setDraftTone(t);
                          }}
                          sx={{
                            fontSize: 11,
                            fontWeight: "bold",
                            bgcolor: active ? st.bg : "rgba(255,255,255,0.05)",
                            color: active ? st.color : "rgba(255,255,255,0.55)",
                            border: active ? `1px solid ${st.border}` : "1px solid transparent",
                            "&:hover": { bgcolor: st.bg, color: st.color },
                          }}
                        />
                      );
                    })}

                    <Stack direction="row" spacing={0.5} sx={{ ml: "auto" }}>
                      <Button
                        size="small"
                        startIcon={<ImageRoundedIcon sx={{ fontSize: 14 }} />}
                        onClick={handlePickGalleryIcon}
                        sx={{
                          borderRadius: 99,
                          fontSize: 11,
                          fontWeight: "bold",
                          bgcolor: "rgba(187,153,255,0.18)",
                          color: "#e9d5ff",
                          px: 1.4,
                          "&:hover": { bgcolor: "rgba(187,153,255,0.32)" },
                        }}
                      >
                        圖庫選圖
                      </Button>
                      <Button
                        component="label"
                        size="small"
                        sx={{
                          borderRadius: 99,
                          fontSize: 11,
                          fontWeight: "bold",
                          bgcolor: "rgba(255,255,255,0.1)",
                          color: "white",
                          px: 1.4,
                          "&:hover": { bgcolor: "rgba(255,255,255,0.2)" },
                        }}
                      >
                        {draftIconUrl ? "已選圖片" : "本機上傳"}
                        <input type="file" accept="image/*" hidden onChange={handleIconUpload} />
                      </Button>
                    </Stack>
                  </Stack>

                  {draftIconUrl && (
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <img src={draftIconUrl} alt="custom" style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover" }} />
                      <Button size="small" onClick={() => setDraftIconUrl("")} sx={{ fontSize: 11, color: "#fda4af" }}>
                        改回向量圖騰
                      </Button>
                    </Stack>
                  )}

                  <Box sx={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 0.75 }}>
                    {VECTOR_ICON_KEYS.map((key) => {
                      const selected = !draftIconUrl && draftIconKey === key;
                      return (
                        <Box
                          key={key}
                          onClick={() => {
                            playClickSound();
                            setDraftIconUrl("");
                            setDraftIconKey(key);
                          }}
                          sx={{
                            aspectRatio: "1",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 1.5,
                            cursor: "pointer",
                            bgcolor: selected ? "rgba(187,153,255,0.22)" : "rgba(0,0,0,0.25)",
                            border: selected ? "1px solid #bb99ff" : "1px solid transparent",
                            "&:hover": { bgcolor: "rgba(187,153,255,0.16)" },
                          }}
                        >
                          <StatusIcon iconKey={key} tone={draftTone} size={16} />
                        </Box>
                      );
                    })}
                  </Box>

                  <input
                    type="text"
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="規則說明"
                    className="w-full rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs text-white outline-none focus:border-[#bb99ff]"
                  />

                  {/* Mechanical Roll & Stat Effects */}
                  <Box
                    sx={{
                      p: 1.2,
                      borderRadius: 2.5,
                      bgcolor: "rgba(187,153,255,0.07)",
                      border: "1px solid rgba(187,153,255,0.26)",
                    }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.85}>
                      <Typography sx={{ fontSize: 11, fontWeight: 900, color: "#d8b4fe" }}>
                        效果與擲骰加值（同步角色卡與 3D 骰子）
                      </Typography>
                      <Button
                        size="small"
                        startIcon={<AddRoundedIcon sx={{ fontSize: 14 }} />}
                        onClick={() => {
                          playClickSound();
                          setDraftRollEffects((prev) => [
                            ...prev,
                            {
                              id: `re_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                              target: "skill_perception",
                              flatBonus: 1,
                              bonusDice: "",
                              rollMode: "none",
                            },
                          ]);
                        }}
                        sx={{
                          borderRadius: 99,
                          fontSize: 10.5,
                          fontWeight: 800,
                          px: 1.25,
                          py: 0.25,
                          bgcolor: "rgba(187,153,255,0.2)",
                          color: "#e9d5ff",
                          "&:hover": { bgcolor: "rgba(187,153,255,0.34)" },
                        }}
                      >
                        新增項目
                      </Button>
                    </Stack>

                    <Stack spacing={0.75}>
                      {draftRollEffects.map((row) => {
                        const cycleMode = () => {
                          playClickSound();
                          const nextMode =
                            row.rollMode === "none"
                              ? "advantage"
                              : row.rollMode === "advantage"
                              ? "disadvantage"
                              : "none";
                          setDraftRollEffects((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, rollMode: nextMode } : x))
                          );
                        };
                        return (
                          <Stack
                            key={row.id}
                            direction="row"
                            spacing={0.55}
                            alignItems="center"
                            sx={{
                              p: 0.65,
                              borderRadius: 2,
                              bgcolor: "rgba(0,0,0,0.25)",
                              border: "1px solid rgba(255,255,255,0.08)",
                            }}
                          >
                            <FrostedRollTargetSelect
                              value={row.target}
                              onChange={(nextTarget) =>
                                setDraftRollEffects((prev) =>
                                  prev.map((x) => (x.id === row.id ? { ...x, target: nextTarget } : x))
                                )
                              }
                            />
                            <input
                              type="number"
                              value={row.flatBonus === 0 ? "" : row.flatBonus}
                              onChange={(e) => {
                                const v = Number(e.target.value) || 0;
                                setDraftRollEffects((prev) =>
                                  prev.map((x) => (x.id === row.id ? { ...x, flatBonus: v } : x))
                                );
                              }}
                              placeholder="±加值"
                              className="w-14 rounded-full bg-[#191d2e] border border-white/15 px-2 py-1 text-center text-[11px] font-mono font-bold text-white outline-none focus:border-[#bb99ff]"
                            />
                            <input
                              type="text"
                              value={row.bonusDice}
                              onChange={(e) => {
                                const v = e.target.value;
                                setDraftRollEffects((prev) =>
                                  prev.map((x) => (x.id === row.id ? { ...x, bonusDice: v } : x))
                                );
                              }}
                              placeholder="1d4"
                              className="w-16 rounded-full bg-[#191d2e] border border-white/15 px-2 py-1 text-center text-[11px] font-mono font-bold text-white outline-none focus:border-[#bb99ff]"
                            />
                            <Button
                              size="small"
                              onClick={cycleMode}
                              sx={{
                                minWidth: 44,
                                px: 1,
                                py: 0.35,
                                borderRadius: 99,
                                fontSize: 10.5,
                                fontWeight: 900,
                                bgcolor:
                                  row.rollMode === "advantage"
                                    ? "rgba(52,211,153,0.22)"
                                    : row.rollMode === "disadvantage"
                                    ? "rgba(251,113,133,0.22)"
                                    : "rgba(255,255,255,0.08)",
                                color:
                                  row.rollMode === "advantage"
                                    ? "#6ee7b7"
                                    : row.rollMode === "disadvantage"
                                    ? "#fda4af"
                                    : "rgba(255,255,255,0.7)",
                                border:
                                  row.rollMode === "advantage"
                                    ? "1px solid rgba(52,211,153,0.45)"
                                    : row.rollMode === "disadvantage"
                                    ? "1px solid rgba(251,113,133,0.45)"
                                    : "1px solid rgba(255,255,255,0.12)",
                              }}
                            >
                              {row.rollMode === "advantage"
                                ? "優勢"
                                : row.rollMode === "disadvantage"
                                ? "劣勢"
                                : "無"}
                            </Button>
                            <IconButton
                              size="small"
                              onClick={() => {
                                playClickSound();
                                setDraftRollEffects((prev) => prev.filter((x) => x.id !== row.id));
                              }}
                              sx={{ p: 0.35, color: "rgba(255,255,255,0.45)", "&:hover": { color: "#f87171" } }}
                            >
                              <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Stack>
                        );
                      })}

                      <Stack direction="row" spacing={0.65} alignItems="center">
                        <input
                          type="number"
                          value={draftAcMod || ""}
                          onChange={(e) => setDraftAcMod(Number(e.target.value) || 0)}
                          placeholder="AC 加減"
                          className="flex-1 min-w-0 rounded-full bg-[#191d2e] border border-white/15 px-2.5 py-1 text-center text-[11px] font-mono font-bold text-white outline-none focus:border-[#bb99ff]"
                        />
                        <input
                          type="number"
                          value={draftSpeedMod || ""}
                          onChange={(e) => setDraftSpeedMod(Number(e.target.value) || 0)}
                          placeholder="速度(呎)"
                          className="flex-1 min-w-0 rounded-full bg-[#191d2e] border border-white/15 px-2.5 py-1 text-center text-[11px] font-mono font-bold text-white outline-none focus:border-[#bb99ff]"
                        />
                        <input
                          type="number"
                          min={0}
                          value={draftTempHp || ""}
                          onChange={(e) => setDraftTempHp(Math.max(0, Number(e.target.value) || 0))}
                          placeholder="臨時HP"
                          className="flex-1 min-w-0 rounded-full bg-[#191d2e] border border-white/15 px-2.5 py-1 text-center text-[11px] font-mono font-bold text-white outline-none focus:border-[#bb99ff]"
                        />
                      </Stack>
                    </Stack>
                  </Box>

                  <Stack direction="row" justifyContent="flex-end" spacing={1}>
                    {editingCustomName && (
                      <Button
                        size="small"
                        onClick={() => {
                          setEditingCustomName(null);
                          setDraftName("");
                          setDraftDesc("");
                          setDraftIconUrl("");
                          setDraftRollEffects([]);
                          setDraftAcMod(0);
                          setDraftSpeedMod(0);
                          setDraftTempHp(0);
                        }}
                        sx={{ borderRadius: 99, fontSize: 11, color: "rgba(255,255,255,0.6)" }}
                      >
                        取消
                      </Button>
                    )}
                    <Button
                      size="small"
                      startIcon={<AddRoundedIcon />}
                      onClick={handleSaveCustomStatus}
                      disabled={!draftName.trim()}
                      sx={{
                        borderRadius: 99,
                        fontSize: 11,
                        fontWeight: "bold",
                        px: 2,
                        bgcolor: "#bb99ff",
                        color: "#0f172a",
                        "&:hover": { bgcolor: "#c9adff" },
                      }}
                    >
                      {editingCustomName ? "更新" : "新增"}
                    </Button>
                  </Stack>
                </Stack>
              </Box>

              {customStatuses.map((c) => {
                const effTags = formatStatusEffectsTags(c.effects, c.name);
                return (
                <Box key={c.name} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 1, borderRadius: 2, bgcolor: "rgba(255,255,255,0.04)", gap: 1 }}>
                  <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
                    <StatusIcon iconKey={c.iconKey} iconUrl={c.iconUrl} tone={c.tone || "control"} size={15} showFrame={true} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 12, fontWeight: "bold" }} noWrap>{c.name}</Typography>
                      {effTags.length > 0 && (
                        <Typography sx={{ fontSize: 10, color: "#d8b4fe" }} noWrap>
                          {effTags.join(" · ")}
                        </Typography>
                      )}
                    </Box>
                  </Stack>
                  <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
                    <IconButton
                      size="small"
                      onClick={() => {
                        playClickSound();
                        setEditingCustomName(c.name);
                        setDraftName(c.name);
                        setDraftCategory(c.category || "自訂");
                        setDraftTone(c.tone || "control");
                        setDraftIconKey(c.iconKey || "sparkle");
                        setDraftIconUrl(c.iconUrl || "");
                        setDraftDesc(c.description || "");
                        setDraftRollEffects(
                          Array.isArray(c.effects?.rollEffects)
                            ? c.effects!.rollEffects.map((re, idx) => ({
                                id: `re_${idx}_${Date.now().toString(36)}`,
                                target: re.target || "all_d20",
                                flatBonus: re.flatBonus || 0,
                                bonusDice: re.bonusDice || "",
                                rollMode: re.rollMode || "none",
                              }))
                            : []
                        );
                        setDraftAcMod(c.effects?.acMod || 0);
                        setDraftSpeedMod(c.effects?.speedMod || 0);
                        setDraftTempHp(c.effects?.tempHp || 0);
                      }}
                      sx={{ color: "rgba(255,255,255,0.6)", "&:hover": { color: "white" } }}
                    >
                      <ModeEditRoundedIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => handleDeleteCustomStatus(c.name)} sx={{ color: "rgba(255,255,255,0.45)", "&:hover": { color: "#f87171" } }}>
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Box>
              );
              })}
            </Stack>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, p: 1.75, gap: 1.1 }}>
            {/* Top preset duration strip + synced exhaustion strip */}
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ flexShrink: 0 }}>
              <Stack direction="row" alignItems="center" spacing={0.45}>
                <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "rgba(255,255,255,0.55)", mr: 0.2 }}>
                  時效
                </Typography>
                {PRESET_DURATIONS.map((p, idx) => (
                  <Chip
                    key={p.label}
                    size="small"
                    label={p.label}
                    onClick={() => {
                      playClickSound();
                      setPresetIdx(idx);
                    }}
                    sx={{
                      height: 24,
                      fontSize: 11,
                      fontWeight: "bold",
                      bgcolor: presetIdx === idx ? "#bb99ff" : "rgba(255,255,255,0.07)",
                      color: presetIdx === idx ? "#0f172a" : "rgba(255,255,255,0.75)",
                      "&:hover": {
                        bgcolor: presetIdx === idx ? "#c9adff" : "rgba(255,255,255,0.16)",
                      },
                    }}
                  />
                ))}
              </Stack>

              {selectedTokenIds.length > 0 && (
                <Stack direction="row" alignItems="center" spacing={0.35} sx={{ bgcolor: "rgba(244,63,94,0.12)", px: 1, py: 0.35, borderRadius: 99, border: "1px solid rgba(244,63,94,0.3)" }}>
                  <Typography sx={{ fontSize: 10, fontWeight: "bold", color: "#fda4af", mr: 0.25 }}>
                    力竭
                  </Typography>
                  {[0, 1, 2, 3, 4, 5, 6].map((lvl) => (
                    <Button
                      key={lvl}
                      size="small"
                      onClick={() => {
                        playClickSound();
                        updateCharacterExhaustion(selectedTokenIds, lvl);
                      }}
                      sx={{
                        minWidth: 20,
                        height: 20,
                        p: 0,
                        borderRadius: "50%",
                        fontSize: 10,
                        fontWeight: "bold",
                        bgcolor: singleSheet?.exhaustion === lvl ? "#f43f5e" : "rgba(255,255,255,0.08)",
                        color: singleSheet?.exhaustion === lvl ? "white" : "rgba(255,255,255,0.72)",
                        "&:hover": {
                          bgcolor: singleSheet?.exhaustion === lvl ? "#fb7185" : "rgba(244,63,94,0.3)",
                        },
                      }}
                    >
                      {lvl}
                    </Button>
                  ))}
                </Stack>
              )}
            </Stack>

            {/* Concentration caster binding strip */}
            <Stack
              direction="row"
              alignItems="center"
              spacing={0.75}
              sx={{
                position: "relative",
                zIndex: 30,
                px: 1.25,
                py: 0.65,
                borderRadius: 2.5,
                bgcolor: linkedCasterId ? "rgba(16,185,129,0.14)" : "rgba(0,0,0,0.22)",
                border: linkedCasterId ? "1px solid rgba(52,211,153,0.45)" : "1px solid rgba(255,255,255,0.08)",
                flexShrink: 0,
              }}
            >
              <LinkRoundedIcon sx={{ fontSize: 16, color: linkedCasterId ? "#34d399" : "rgba(255,255,255,0.45)" }} />
              <Typography sx={{ fontSize: 11, fontWeight: "bold", color: linkedCasterId ? "#6ee7b7" : "rgba(255,255,255,0.65)", flexShrink: 0 }}>
                綁定專注來源
              </Typography>
              <FrostedCasterMenu
                value={linkedCasterId}
                groups={groupedCasterOptions}
                onChange={setLinkedCasterId}
              />
            </Stack>

            {/* Category filter chips and quick status search */}
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ flexShrink: 0 }}>
              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                {categories.map((cat) => (
                  <Chip
                    key={cat}
                    size="small"
                    label={cat}
                    onClick={() => {
                      playClickSound();
                      setCategoryFilter(cat);
                    }}
                    sx={{
                      height: 24,
                      fontSize: 11,
                      fontWeight: "bold",
                      bgcolor: categoryFilter === cat ? "rgba(187,153,255,0.24)" : "rgba(255,255,255,0.05)",
                      color: categoryFilter === cat ? "#e9d5ff" : "rgba(255,255,255,0.68)",
                      border: categoryFilter === cat ? "1px solid rgba(187,153,255,0.5)" : "1px solid transparent",
                      "&:hover": { bgcolor: "rgba(187,153,255,0.2)", color: "white" },
                    }}
                  />
                ))}
              </Stack>

              <Stack
                direction="row"
                alignItems="center"
                spacing={0.5}
                sx={{
                  px: 1.1,
                  py: 0.3,
                  borderRadius: 99,
                  bgcolor: "rgba(0,0,0,0.34)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  width: 145,
                }}
              >
                <SearchRoundedIcon sx={{ fontSize: 14, color: "rgba(255,255,255,0.45)" }} />
                <input
                  type="text"
                  value={statusSearch}
                  onChange={(e) => setStatusSearch(e.target.value)}
                  placeholder="搜尋狀態..."
                  className="flex-1 min-w-0 bg-transparent text-xs text-white outline-none placeholder:text-white/35"
                />
              </Stack>
            </Stack>

            {/* Responsive one-click instant status icon grid */}
            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.5 }}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "repeat(3, 1fr)", sm: "repeat(4, 1fr)", md: "repeat(5, 1fr)" },
                  gap: 0.9,
                }}
              >
                {filteredStatuses.map((def) => {
                  const isActive = activeStatusesOnSelected.some((s) => s.name === def.name);
                  const style = STATUS_TONE_STYLES[def.tone];
                  const immuneCount = def.conditionId
                    ? selectedTokenIds.filter((id) =>
                        sheetMap[id]?.conditionImmunities.includes(def.conditionId!)
                      ).length
                    : 0;

                  return (
                    <FloatingHoverCard
                      key={def.name}
                      cardWidth={210}
                      content={
                        <Box>
                          <Typography sx={{ fontSize: 12, fontWeight: "bold", color: style.color, mb: 0.35 }}>
                            {def.name}
                          </Typography>
                          <Typography sx={{ fontSize: 11, color: "#cbd5e1" }}>
                            {def.description || "點一下立即套用或移除"}
                          </Typography>
                          {immuneCount > 0 && (
                            <Typography sx={{ fontSize: 11, color: "#fbbf24", fontWeight: "bold", mt: 0.5 }}>
                              警告：有 {immuneCount} 個目標免疫此狀態
                            </Typography>
                          )}
                        </Box>
                      }
                    >
                      <Box
                        onClick={() => handleInstantToggleStatus(def)}
                        sx={{
                          width: "100%",
                          position: "relative",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 0.55,
                          py: 1.1,
                          px: 0.5,
                          borderRadius: 2.5,
                          cursor: "pointer",
                          bgcolor: isActive ? style.bg : "rgba(255,255,255,0.04)",
                          border: isActive ? `1.5px solid ${style.border}` : "1px solid rgba(255,255,255,0.06)",
                          boxShadow: isActive ? style.glow : "none",
                          transition: "all 0.14s",
                          "&:hover": {
                            bgcolor: isActive ? style.bg : "rgba(255,255,255,0.1)",
                            borderColor: style.border,
                          },
                        }}
                      >
                        {immuneCount > 0 && (
                          <WarningAmberRoundedIcon sx={{ position: "absolute", top: 4, right: 4, fontSize: 13, color: "#fbbf24" }} />
                        )}
                        <StatusIcon iconKey={def.iconKey} iconUrl={def.iconUrl} tone={def.tone} size={18} showFrame={true} />
                        <Typography sx={{ fontSize: 11, fontWeight: "bold", color: isActive ? style.color : "#e2e8f0" }} noWrap>
                          {def.name}
                        </Typography>
                      </Box>
                    </FloatingHoverCard>
                  );
                })}
              </Box>
            </Box>

            {/* Bottom live active statuses quick-tweak strip */}
            <Box
              sx={{
                pt: 1,
                borderTop: "1px solid rgba(255,255,255,0.08)",
                display: "flex",
                flexDirection: "column",
                gap: 0.65,
                flexShrink: 0,
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "rgba(255,255,255,0.55)" }}>
                  作用中狀態（{activeStatusesOnSelected.length}）
                </Typography>
                {activeStatusesOnSelected.length > 0 && (
                  <Button
                    size="small"
                    onClick={handleClearSelectedStatuses}
                    sx={{ fontSize: 10, color: "#fda4af", minWidth: 0, px: 1, "&:hover": { bgcolor: "rgba(244,63,94,0.16)" } }}
                  >
                    全部清空
                  </Button>
                )}
              </Stack>

              {activeStatusesOnSelected.length === 0 ? (
                <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>
                  點擊上方圖示即可立即套用
                </Typography>
              ) : (
                <Stack direction="row" spacing={0.75} sx={{ overflowX: "auto", pb: 0.25 }}>
                  {activeStatusesOnSelected.map((st) => {
                    const def = findStatusDef(st.name, customStatuses);
                    const tone = (st.tone || def?.tone || "control") as StatusTone;
                    const style = STATUS_TONE_STYLES[tone];
                    return (
                      <Stack
                        key={st.name}
                        direction="row"
                        alignItems="center"
                        spacing={0.4}
                        sx={{
                          px: 1,
                          py: 0.4,
                          borderRadius: 99,
                          bgcolor: style.bg,
                          border: `1px solid ${style.border}`,
                          flexShrink: 0,
                        }}
                      >
                        <StatusIcon iconKey={st.iconKey || def?.iconKey} iconUrl={st.iconUrl || def?.iconUrl} tone={tone} size={13} />
                        <Typography sx={{ fontSize: 11, fontWeight: "bold", color: style.color }}>
                          {st.name}
                          {st.linkedCasterName ? `・${st.linkedCasterName}` : ""}
                        </Typography>
                        <IconButton
                          size="small"
                          onClick={() =>
                            mutateActiveStatus(st.name, (s) => ({ ...s, isConcentration: !s.isConcentration }))
                          }
                          sx={{ p: 0.15 }}
                        >
                          {st.isConcentration ? (
                            <StarRoundedIcon sx={{ fontSize: 14, color: "#fbbf24" }} />
                          ) : (
                            <StarOutlineRoundedIcon sx={{ fontSize: 14, color: "rgba(255,255,255,0.35)" }} />
                          )}
                        </IconButton>
                        <Button
                          size="small"
                          onClick={() =>
                            mutateActiveStatus(st.name, (s) => {
                              if (s.duration < 0) return { ...s, duration: 1, unit: "round" };
                              if ((s.unit || "round") === "round") return { ...s, duration: 10, unit: "minute" };
                              return { ...s, duration: -1, unit: "round" };
                            })
                          }
                          sx={{ minWidth: 0, px: 0.6, py: 0, fontSize: 10, fontFamily: "monospace", fontWeight: "bold", color: "white" }}
                        >
                          {formatStatusDuration(st.duration, st.unit)}
                        </Button>
                        {st.duration > 0 && (
                          <>
                            <Button
                              size="small"
                              onClick={() =>
                                mutateActiveStatus(st.name, (s) => {
                                  const step = s.unit === "minute" ? 10 : 1;
                                  return { ...s, duration: Math.max(1, s.duration - step) };
                                })
                              }
                              sx={{ minWidth: 18, p: 0, color: "white", fontWeight: "bold" }}
                            >
                              -
                            </Button>
                            <Button
                              size="small"
                              onClick={() =>
                                mutateActiveStatus(st.name, (s) => {
                                  const step = s.unit === "minute" ? 10 : 1;
                                  return { ...s, duration: s.duration + step };
                                })
                              }
                              sx={{ minWidth: 18, p: 0, color: "white", fontWeight: "bold" }}
                            >
                              +
                            </Button>
                          </>
                        )}
                        <IconButton
                          size="small"
                          onClick={() => mutateActiveStatus(st.name, () => null)}
                          sx={{ p: 0.15, color: "rgba(255,255,255,0.6)", "&:hover": { color: "#f87171" } }}
                        >
                          <CloseIcon sx={{ fontSize: 13 }} />
                        </IconButton>
                      </Stack>
                    );
                  })}
                </Stack>
              )}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}