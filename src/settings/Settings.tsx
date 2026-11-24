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
import OBR, { Item, isImage } from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import "../tailwind.css";
import addThemeToBody from "../helpers/addThemeToBody";
import {
  DEFAULT_STATUSES,
  STATUS_TONE_STYLES,
  VECTOR_ICON_KEYS,
  CustomStatusDef,
  findStatusDef,
} from "../helpers/statusConfig";
import { StatusDurationUnit, StatusTone, TokenStatus, formatStatusDuration } from "../components/InitiativeItem";
import { StatusIcon } from "../components/StatusIcon";
import { FloatingHoverCard } from "../components/FloatingHoverCard";
import {
  extractCharacterSnapshot,
  CharacterSheetSnapshot,
  updateCharacterExhaustion,
} from "../helpers/characterSheetBridge";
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

export default function Settings(): JSX.Element {
  const [initiativeTokens, setInitiativeTokens] = useState<Item[]>([]);
  const [initiativeOrder, setInitiativeOrder] = useState<Record<string, string>>({});
  const [selectedTokenIds, setSelectedTokenIds] = useState<string[]>([]);
  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [presetIdx, setPresetIdx] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<string>("全部");
  const [showCustomManager, setShowCustomManager] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Custom status editor drafts
  const [editingCustomName, setEditingCustomName] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftCategory, setDraftCategory] = useState("自訂");
  const [draftTone, setDraftTone] = useState<StatusTone>("control");
  const [draftIconKey, setDraftIconKey] = useState<string>("sparkle");
  const [draftIconUrl, setDraftIconUrl] = useState<string>("");
  const [draftDesc, setDraftDesc] = useState("");
  const [initialApplied, setInitialApplied] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);
  addThemeToBody("dark");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 1800);
  };

  useEffect(() => {
    const fetchTokens = (items: Item[]) => {
      const tokens = items.filter(
        (i) => isImage(i) && i.metadata[getPluginId("metadata")] !== undefined
      );
      setInitiativeTokens(tokens);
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

  const sortedTokens = useMemo(() => {
    const values = Object.values(initiativeOrder);
    const ordered: Item[] = [];
    for (const id of values) {
      const found = initiativeTokens.find((t) => t.id === id);
      if (found) ordered.push(found);
    }
    for (const t of initiativeTokens) {
      if (!ordered.some((o) => o.id === t.id)) ordered.push(t);
    }
    return ordered;
  }, [initiativeTokens, initiativeOrder]);

  // Number duplicate monster names automatically for instant battlefield identification
  const displayNameMap = useMemo(() => {
    const totalCounts: Record<string, number> = {};
    for (const t of sortedTokens) {
      const raw = (t as any).text?.plainText || t.name || "未命名";
      totalCounts[raw] = (totalCounts[raw] || 0) + 1;
    }
    const seenCounts: Record<string, number> = {};
    const result: Record<string, string> = {};
    for (const t of sortedTokens) {
      const raw = (t as any).text?.plainText || t.name || "未命名";
      if (totalCounts[raw] > 1) {
        seenCounts[raw] = (seenCounts[raw] || 0) + 1;
        result[t.id] = `${raw} #${seenCounts[raw]}`;
      } else {
        result[t.id] = raw;
      }
    }
    return result;
  }, [sortedTokens]);

  const sheetMap = useMemo(() => {
    const map: Record<string, CharacterSheetSnapshot> = {};
    for (const t of sortedTokens) {
      map[t.id] = extractCharacterSnapshot(t);
    }
    return map;
  }, [sortedTokens]);

  const syncFromMapSelection = async (silent = false) => {
    const sel = await OBR.player.getSelection();
    if (!sel || sel.length === 0) {
      if (!silent) showToast("地圖上目前未框選任何單位");
      return false;
    }
    const validIds = sel.filter((id) => sortedTokens.some((t) => t.id === id));
    if (validIds.length === 0) {
      if (!silent) showToast("框選的棋子尚未加入先攻清單");
      return false;
    }
    setSelectedTokenIds(validIds);
    if (!silent) showToast(`已同步地圖選取 ${validIds.length} 個單位`);
    return true;
  };

  // Auto-select query token, or sync map selection, or fall back to first token
  useEffect(() => {
    if (initialApplied || sortedTokens.length === 0) return;
    const initSelect = async () => {
      const params = new URLSearchParams(window.location.search);
      const targetId = params.get("tokenId");
      if (targetId && sortedTokens.some((t) => t.id === targetId)) {
        setSelectedTokenIds([targetId]);
      } else {
        const synced = await syncFromMapSelection(true);
        if (!synced && sortedTokens[0]) {
          setSelectedTokenIds([sortedTokens[0].id]);
        }
      }
      setInitialApplied(true);
    };
    initSelect();
  }, [sortedTokens, initialApplied]);

  const selectedTokens = useMemo(
    () => sortedTokens.filter((t) => selectedTokenIds.includes(t.id)),
    [sortedTokens, selectedTokenIds]
  );

  // Aggregate statuses currently present on the selected tokens
  const activeStatusesOnSelected = useMemo(() => {
    if (selectedTokens.length === 0) return [];
    const byName = new Map<string, TokenStatus>();
    for (const t of selectedTokens) {
      const meta = t.metadata[getPluginId("metadata")] as any;
      const list: TokenStatus[] = Array.isArray(meta?.statuses)
        ? meta.statuses.filter((s: TokenStatus) => s.duration !== 0)
        : [];
      for (const st of list) {
        if (!byName.has(st.name)) byName.set(st.name, st);
      }
    }
    return Array.from(byName.values());
  }, [selectedTokens]);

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

  // SCHEME A: One-click instant apply or remove on all selected targets
  const handleInstantToggleStatus = async (def: {
    name: string;
    iconKey?: string;
    iconUrl?: string;
    tone?: StatusTone;
    description?: string;
  }) => {
    if (selectedTokenIds.length === 0) {
      showToast("請先由左側選取目標單位");
      return;
    }
    playClickSound();
    const preset = PRESET_DURATIONS[presetIdx] || PRESET_DURATIONS[0];
    const allHaveIt = selectedTokens.every((t) => {
      const meta = t.metadata[getPluginId("metadata")] as any;
      return Array.isArray(meta?.statuses) && meta.statuses.some((s: TokenStatus) => s.name === def.name && s.duration !== 0);
    });

    await OBR.scene.items.updateItems(selectedTokenIds, (items) => {
      for (const item of items) {
        const meta = item.metadata[getPluginId("metadata")] as any;
        if (!meta) continue;
        const cur: TokenStatus[] = Array.isArray(meta.statuses)
          ? meta.statuses.filter((s: TokenStatus) => s.duration !== 0)
          : [];
        if (allHaveIt) {
          meta.statuses = cur.filter((s) => s.name !== def.name);
        } else {
          const entry: TokenStatus = {
            name: def.name,
            duration: preset.duration,
            unit: preset.unit,
            iconKey: def.iconKey,
            iconUrl: def.iconUrl,
            tone: def.tone || "control",
            description: def.description,
            isConcentration: def.name === "專注",
          };
          const idx = cur.findIndex((s) => s.name === def.name);
          if (idx !== -1) cur[idx] = entry;
          else cur.push(entry);
          meta.statuses = cur;
        }
      }
    });
  };

  // Mutate an existing status across all selected targets immediately
  const mutateActiveStatus = async (
    statusName: string,
    updater: (s: TokenStatus) => TokenStatus | null
  ) => {
    if (selectedTokenIds.length === 0) return;
    playClickSound();
    await OBR.scene.items.updateItems(selectedTokenIds, (items) => {
      for (const item of items) {
        const meta = item.metadata[getPluginId("metadata")] as any;
        if (!meta || !Array.isArray(meta.statuses)) continue;
        const next: TokenStatus[] = [];
        for (const st of meta.statuses as TokenStatus[]) {
          if (st.name !== statusName) {
            next.push(st);
            continue;
          }
          const updated = updater(st);
          if (updated) next.push(updated);
        }
        meta.statuses = next;
      }
    });
  };

  const handleClearSelectedStatuses = async () => {
    if (selectedTokenIds.length === 0) return;
    playClickSound();
    await OBR.scene.items.updateItems(selectedTokenIds, (items) => {
      for (const item of items) {
        const meta = item.metadata[getPluginId("metadata")] as any;
        if (meta) meta.statuses = [];
      }
    });
    showToast("已清空所選單位狀態");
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

    const entry: CustomStatusDef = {
      name: trimmed,
      category: draftCategory.trim() || "自訂",
      tone: draftTone,
      iconKey: draftIconUrl ? undefined : draftIconKey,
      iconUrl: draftIconUrl || undefined,
      description: draftDesc.trim(),
    };

    const nextList = editingCustomName
      ? customStatuses.map((c) => (c.name === editingCustomName ? entry : c))
      : [...customStatuses, entry];

    setCustomStatuses(nextList);
    await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: nextList });
    setEditingCustomName(null);
    setDraftName("");
    setDraftDesc("");
    setDraftIconUrl("");
    showToast("已儲存自訂狀態");
  };

  const handleDeleteCustomStatus = async (name: string) => {
    playClickSound();
    const nextList = customStatuses.filter((c) => c.name !== name);
    setCustomStatuses(nextList);
    await OBR.room.setMetadata({ [getPluginId(CUSTOM_STATUSES_ID)]: nextList });
    showToast(`已刪除自訂狀態：${name}`);
  };

  const handleIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) setDraftIconUrl(ev.target.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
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
      ...DEFAULT_STATUSES.map((s) => ({ ...s, isCustom: false })),
      ...customStatuses.map((c) => ({
        name: c.name,
        conditionId: undefined,
        tone: (c.tone || "control") as StatusTone,
        iconKey: c.iconKey,
        iconUrl: c.iconUrl,
        category: c.category || "自訂",
        description: c.description || "",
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

  const filteredStatuses = combinedStatuses.filter(
    (s) => categoryFilter === "全部" || s.category === categoryFilter
  );

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#1e2235",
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
          <Typography sx={{ fontSize: 15, fontWeight: 900 }}>戰場狀態工坊</Typography>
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
            }}
          >
            {showCustomManager ? "返回套用" : "自訂庫"}
          </Button>
          <input ref={importInputRef} type="file" accept=".json" style={{ display: "none" }} onChange={handleImportCustom} />
          <FloatingHoverCard content="匯入自訂狀態" cardWidth={110}>
            <IconButton size="small" onClick={() => importInputRef.current?.click()} sx={{ color: "rgba(255,255,255,0.65)" }}>
              <UploadIcon fontSize="small" />
            </IconButton>
          </FloatingHoverCard>
          <FloatingHoverCard content="匯出自訂狀態" cardWidth={110}>
            <IconButton size="small" onClick={handleExportCustom} sx={{ color: "rgba(255,255,255,0.65)" }}>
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

      {/* Dual-column body */}
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "235px minmax(0, 1fr)", overflow: "hidden" }}>
        {/* Left: Smart token selector with map sync, auto numbering, and camera focus */}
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
          <Stack direction="row" spacing={0.6} mb={1.25}>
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
              }}
            >
              地圖框選
            </Button>
            <Button
              size="small"
              onClick={() => {
                playClickSound();
                setSelectedTokenIds(
                  selectedTokenIds.length === sortedTokens.length ? [] : sortedTokens.map((t) => t.id)
                );
              }}
              sx={{
                borderRadius: 99,
                fontSize: 11,
                fontWeight: "bold",
                minWidth: 48,
                bgcolor: "rgba(255,255,255,0.08)",
                color: "white",
              }}
            >
              {selectedTokenIds.length === sortedTokens.length ? "取消" : "全選"}
            </Button>
          </Stack>

          <Box sx={{ flex: 1, overflowY: "auto", pr: 0.4 }}>
            {sortedTokens.length === 0 ? (
              <Typography sx={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textAlign: "center", mt: 6 }}>
                先攻清單無單位
              </Typography>
            ) : (
              <Stack spacing={0.7}>
                {sortedTokens.map((token) => {
                  const isSelected = selectedTokenIds.includes(token.id);
                  const meta = token.metadata[getPluginId("metadata")] as any;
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
                          <Typography sx={{ fontSize: 10, fontFamily: "monospace", color: "#94a3b8" }}>
                            先{meta?.count || 0}
                          </Typography>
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

        {/* Right: Single-page instant-apply combat workshop OR custom status manager */}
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

                  <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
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
                          }}
                        />
                      );
                    })}
                    <Button
                      component="label"
                      size="small"
                      sx={{ ml: "auto", borderRadius: 99, fontSize: 11, fontWeight: "bold", bgcolor: "rgba(255,255,255,0.1)", color: "white", px: 1.5 }}
                    >
                      {draftIconUrl ? "已選圖片" : "上傳圖片"}
                      <input type="file" accept="image/*" hidden onChange={handleIconUpload} />
                    </Button>
                  </Stack>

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
                    placeholder="規則說明（選填）"
                    className="w-full rounded-full bg-black/35 border border-white/15 px-3 py-1.5 text-xs text-white outline-none focus:border-[#bb99ff]"
                  />

                  <Stack direction="row" justifyContent="flex-end" spacing={1}>
                    {editingCustomName && (
                      <Button
                        size="small"
                        onClick={() => {
                          setEditingCustomName(null);
                          setDraftName("");
                          setDraftDesc("");
                          setDraftIconUrl("");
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
                      sx={{ borderRadius: 99, fontSize: 11, fontWeight: "bold", px: 2, bgcolor: "#bb99ff", color: "#0f172a" }}
                    >
                      {editingCustomName ? "更新" : "新增"}
                    </Button>
                  </Stack>
                </Stack>
              </Box>

              {customStatuses.map((c) => (
                <Box key={c.name} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 1, borderRadius: 2, bgcolor: "rgba(255,255,255,0.04)" }}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <StatusIcon iconKey={c.iconKey} iconUrl={c.iconUrl} tone={c.tone || "control"} size={15} showFrame={true} />
                    <Typography sx={{ fontSize: 12, fontWeight: "bold" }}>{c.name}</Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.5}>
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
                      }}
                      sx={{ color: "rgba(255,255,255,0.6)" }}
                    >
                      <ModeEditRoundedIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => handleDeleteCustomStatus(c.name)} sx={{ color: "rgba(255,255,255,0.45)", "&:hover": { color: "#f87171" } }}>
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, p: 1.75, gap: 1.25 }}>
            {/* Top preset duration strip + synced 2024 exhaustion strip */}
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ flexShrink: 0 }}>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "rgba(255,255,255,0.55)", mr: 0.25 }}>
                  預設時效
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
                        color: singleSheet?.exhaustion === lvl ? "white" : "rgba(255,255,255,0.7)",
                      }}
                    >
                      {lvl}
                    </Button>
                  ))}
                </Stack>
              )}
            </Stack>

            {/* Category filter chips */}
            <Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap sx={{ flexShrink: 0 }}>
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
                    color: categoryFilter === cat ? "#e9d5ff" : "rgba(255,255,255,0.65)",
                    border: categoryFilter === cat ? "1px solid rgba(187,153,255,0.5)" : "1px solid transparent",
                  }}
                />
              ))}
            </Stack>

            {/* One-click instant status icon grid */}
            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.5 }}>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 0.9 }}>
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
                          py: 1.15,
                          px: 0.5,
                          borderRadius: 2.5,
                          cursor: "pointer",
                          bgcolor: isActive ? style.bg : "rgba(255,255,255,0.04)",
                          border: isActive ? `1.5px solid ${style.border}` : "1px solid rgba(255,255,255,0.06)",
                          boxShadow: isActive ? style.glow : "none",
                          transition: "all 0.14s",
                          "&:hover": { bgcolor: isActive ? style.bg : "rgba(255,255,255,0.09)" },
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
                pt: 1.1,
                borderTop: "1px solid rgba(255,255,255,0.08)",
                display: "flex",
                flexDirection: "column",
                gap: 0.75,
                flexShrink: 0,
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography sx={{ fontSize: 11, fontWeight: "bold", color: "rgba(255,255,255,0.55)" }}>
                  作用中狀態即時微調（{activeStatusesOnSelected.length}）
                </Typography>
                {activeStatusesOnSelected.length > 0 && (
                  <Button size="small" onClick={handleClearSelectedStatuses} sx={{ fontSize: 10, color: "#fda4af", minWidth: 0, p: 0 }}>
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
                        <Typography sx={{ fontSize: 11, fontWeight: "bold", color: style.color }}>{st.name}</Typography>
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