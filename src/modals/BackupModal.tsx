// File: src/modals/BackupModal.tsx
import { useEffect, useState, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Box,
  Stack,
  Typography,
  Button,
  IconButton,
  Chip,
  Checkbox,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import UploadRoundedIcon from "@mui/icons-material/UploadRounded";
import BackupRoundedIcon from "@mui/icons-material/BackupRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import ExploreRoundedIcon from "@mui/icons-material/ExploreRounded";
import { getPluginId } from "../helpers/getPluginId";
import { CustomStatusDef } from "../helpers/statusConfig";
import {
  SlideshowChapter,
  CastPreset,
  SceneStylePreset,
  MapCutsceneScript,
  MapDirectorPreset,
  loadChaptersFromIDB,
  saveChaptersToIDB,
  loadCastPresetsFromIDB,
  saveCastPresetsToIDB,
  loadCustomStylePresetsFromIDB,
  saveCustomStylePresetsToIDB,
  loadMapScriptsFromIDB,
  saveMapScriptsToIDB,
  loadCustomMapPresetsFromIDB,
  saveCustomMapPresetsToIDB,
  sendSlideshowBroadcast,
} from "../helpers/slideshowStore";
import {
  RoomCollabState,
  DEFAULT_COLLAB_STATE,
  WEATHER_OPTIONS,
  parseCollabState,
  saveCollabState,
  formatClock24,
} from "../helpers/roomCollabStore";
import { playClickSound } from "../helpers/sound";

export const BACKUP_MODAL_ID = getPluginId("backup-center-modal");
const CUSTOM_STATUSES_KEY = getPluginId("customStatuses");

interface ProjectBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  customStatuses?: CustomStatusDef[];
  slideshowChapters?: SlideshowChapter[];
  castPresets?: CastPreset[];
  customStylePresets?: SceneStylePreset[];
  mapCutsceneScripts?: MapCutsceneScript[];
  customMapPresets?: MapDirectorPreset[];
  collabState?: RoomCollabState;
}

export function BackupModal() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [customStatuses, setCustomStatuses] = useState<CustomStatusDef[]>([]);
  const [chapters, setChapters] = useState<SlideshowChapter[]>([]);
  const [castPresets, setCastPresets] = useState<CastPreset[]>([]);
  const [stylePresets, setStylePresets] = useState<SceneStylePreset[]>([]);
  const [mapScripts, setMapScripts] = useState<MapCutsceneScript[]>([]);
  const [mapPresets, setMapPresets] = useState<MapDirectorPreset[]>([]);
  const [collabState, setCollabState] = useState<RoomCollabState>({ ...DEFAULT_COLLAB_STATE });

  const [includeStatuses, setIncludeStatuses] = useState(true);
  const [includeSlides, setIncludeSlides] = useState(true);
  const [includeMapTheater, setIncludeMapTheater] = useState(true);
  const [includeCollab, setIncludeCollab] = useState(true);
  const [restoreMode, setRestoreMode] = useState<"merge" | "overwrite">("merge");
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (text: string, tone: "ok" | "err" = "ok") => {
    setNotice({ text, tone });
    window.setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 3600);
  };

  const refreshData = async () => {
    const [
      roomMeta,
      loadedChapters,
      loadedCast,
      loadedStyles,
      loadedScripts,
      loadedPresets,
    ] = await Promise.all([
      OBR.room.getMetadata(),
      loadChaptersFromIDB(true),
      loadCastPresetsFromIDB(),
      loadCustomStylePresetsFromIDB(),
      loadMapScriptsFromIDB(),
      loadCustomMapPresetsFromIDB(),
    ]);
    const custom = roomMeta[CUSTOM_STATUSES_KEY] as CustomStatusDef[] | undefined;
    setCustomStatuses(Array.isArray(custom) ? custom : []);
    setChapters(loadedChapters);
    setCastPresets(loadedCast);
    setStylePresets(loadedStyles);
    setMapScripts(loadedScripts);
    setMapPresets(loadedPresets);
    setCollabState(parseCollabState(roomMeta));
  };

  useEffect(() => {
    refreshData();
  }, []);

  const totalSlides = chapters.reduce((acc, ch) => acc + (ch.slides?.length || 0), 0);
  const totalBeats = mapScripts.reduce((acc, sc) => acc + (sc.beats?.length || 0), 0);
  const statusKB = (new Blob([JSON.stringify(customStatuses)]).size / 1024).toFixed(1);
  const slidesKB = (
    new Blob([JSON.stringify({ chapters, castPresets, stylePresets })]).size / 1024
  ).toFixed(1);
  const mapKB = (
    new Blob([JSON.stringify({ mapScripts, mapPresets })]).size / 1024
  ).toFixed(1);
  const collabKB = (new Blob([JSON.stringify(collabState)]).size / 1024).toFixed(1);
  const totalKB = (
    (includeStatuses ? Number(statusKB) : 0) +
    (includeSlides ? Number(slidesKB) : 0) +
    (includeMapTheater ? Number(mapKB) : 0) +
    (includeCollab ? Number(collabKB) : 0)
  ).toFixed(1);

  const handleExport = () => {
    if (!includeStatuses && !includeSlides && !includeMapTheater && !includeCollab) {
      showNotice("請至少勾選一項匯出內容", "err");
      return;
    }
    playClickSound();

    const payload: ProjectBackupPayload = {
      schemaVersion: 4,
      exportedAt: new Date().toISOString(),
    };
    if (includeStatuses) payload.customStatuses = customStatuses;
    if (includeSlides) {
      payload.slideshowChapters = chapters;
      payload.castPresets = castPresets;
      payload.customStylePresets = stylePresets;
    }
    if (includeMapTheater) {
      payload.mapCutsceneScripts = mapScripts;
      payload.customMapPresets = mapPresets;
    }
    if (includeCollab) {
      payload.collabState = collabState;
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    a.href = url;
    a.download = `command_hub_backup_${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice("完整備份檔已匯出下載");
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const raw = JSON.parse(ev.target?.result as string);
        let incomingStatuses: CustomStatusDef[] | null = null;
        let incomingChapters: SlideshowChapter[] | null = null;
        let incomingCast: CastPreset[] | null = null;
        let incomingStyles: SceneStylePreset[] | null = null;
        let incomingScripts: MapCutsceneScript[] | null = null;
        let incomingPresets: MapDirectorPreset[] | null = null;
        let incomingCollab: Partial<RoomCollabState> | null = null;

        if (Array.isArray(raw)) {
          if (raw.length > 0 && Array.isArray(raw[0]?.slides)) {
            incomingChapters = raw as SlideshowChapter[];
          } else if (raw.length > 0 && Array.isArray(raw[0]?.beats)) {
            incomingScripts = raw as MapCutsceneScript[];
          } else {
            incomingStatuses = raw as CustomStatusDef[];
          }
        } else if (raw && typeof raw === "object") {
          if (Array.isArray(raw.customStatuses)) incomingStatuses = raw.customStatuses;
          if (Array.isArray(raw.slideshowChapters)) incomingChapters = raw.slideshowChapters;
          if (Array.isArray(raw.castPresets)) incomingCast = raw.castPresets;
          if (Array.isArray(raw.customStylePresets)) incomingStyles = raw.customStylePresets;
          if (Array.isArray(raw.mapCutsceneScripts)) incomingScripts = raw.mapCutsceneScripts;
          if (Array.isArray(raw.customMapPresets)) incomingPresets = raw.customMapPresets;
          if (raw.collabState && typeof raw.collabState === "object") {
            incomingCollab = raw.collabState as Partial<RoomCollabState>;
          }
        }

        if (
          !incomingStatuses &&
          !incomingChapters &&
          !incomingCast &&
          !incomingStyles &&
          !incomingScripts &&
          !incomingPresets &&
          !incomingCollab
        ) {
          showNotice("無法辨識的備份檔格式", "err");
          return;
        }

        const results: string[] = [];

        if (incomingStatuses && includeStatuses) {
          let nextStatuses: CustomStatusDef[];
          if (restoreMode === "overwrite") {
            nextStatuses = incomingStatuses;
          } else {
            const byName = new Map(customStatuses.map((s) => [s.name, s]));
            for (const s of incomingStatuses) {
              if (s && s.name) byName.set(s.name, s);
            }
            nextStatuses = Array.from(byName.values());
          }

          if (JSON.stringify(nextStatuses).length > 10000) {
            showNotice("自訂狀態總容量超過房間 10 kB 安全上限，已跳過狀態還原", "err");
          } else {
            await OBR.room.setMetadata({ [CUSTOM_STATUSES_KEY]: nextStatuses });
            setCustomStatuses(nextStatuses);
            results.push(`${nextStatuses.length} 項自訂狀態`);
          }
        }

        if (includeSlides && (incomingChapters || incomingCast || incomingStyles)) {
          if (incomingChapters) {
            let nextChapters: SlideshowChapter[];
            if (restoreMode === "overwrite") {
              nextChapters = incomingChapters;
            } else {
              const byId = new Map(chapters.map((c) => [c.id, c]));
              for (const ch of incomingChapters) {
                if (ch && ch.id && Array.isArray(ch.slides)) byId.set(ch.id, ch);
              }
              nextChapters = Array.from(byId.values());
            }

            await saveChaptersToIDB(true, nextChapters);
            setChapters(nextChapters);
            const publicOnly = nextChapters.filter((c) => c.unlocked);
            await sendSlideshowBroadcast({
              type: "SLIDESHOW_SYNC_LIBRARY",
              chapters: publicOnly,
            });
            results.push(`${nextChapters.length} 個幻燈片章節`);
          }

          if (incomingCast) {
            let nextCast: CastPreset[];
            if (restoreMode === "overwrite") {
              nextCast = incomingCast;
            } else {
              const byId = new Map(castPresets.map((c) => [c.id, c]));
              for (const item of incomingCast) {
                if (item && item.id && item.name) byId.set(item.id, item);
              }
              nextCast = Array.from(byId.values());
            }
            await saveCastPresetsToIDB(nextCast);
            setCastPresets(nextCast);
            results.push(`${nextCast.length} 名角色卡司`);
          }

          if (incomingStyles) {
            let nextStyles: SceneStylePreset[];
            if (restoreMode === "overwrite") {
              nextStyles = incomingStyles;
            } else {
              const byId = new Map(stylePresets.map((s) => [s.id, s]));
              for (const item of incomingStyles) {
                if (item && item.id && item.label) byId.set(item.id, item);
              }
              nextStyles = Array.from(byId.values());
            }
            await saveCustomStylePresetsToIDB(nextStyles);
            setStylePresets(nextStyles);
            results.push(`${nextStyles.length} 套風格包`);
          }
        }

        if (includeMapTheater && (incomingScripts || incomingPresets)) {
          if (incomingScripts) {
            let nextScripts: MapCutsceneScript[];
            if (restoreMode === "overwrite") {
              nextScripts = incomingScripts;
            } else {
              const byId = new Map(mapScripts.map((s) => [s.id, s]));
              for (const sc of incomingScripts) {
                if (sc && sc.id && Array.isArray(sc.beats)) byId.set(sc.id, sc);
              }
              nextScripts = Array.from(byId.values());
            }
            await saveMapScriptsToIDB(nextScripts);
            setMapScripts(nextScripts);
            results.push(`${nextScripts.length} 份地圖過場劇本`);
          }

          if (incomingPresets) {
            let nextPresets: MapDirectorPreset[];
            if (restoreMode === "overwrite") {
              nextPresets = incomingPresets;
            } else {
              const byId = new Map(mapPresets.map((p) => [p.id, p]));
              for (const pr of incomingPresets) {
                if (pr && pr.id && pr.label) byId.set(pr.id, pr);
              }
              nextPresets = Array.from(byId.values());
            }
            await saveCustomMapPresetsToIDB(nextPresets);
            setMapPresets(nextPresets);
            results.push(`${nextPresets.length} 套過場收藏情境`);
          }
        }

        if (includeCollab && incomingCollab) {
          const normalized = parseCollabState({ [getPluginId("collabState")]: incomingCollab });
          let nextCollab: RoomCollabState;
          if (restoreMode === "overwrite") {
            nextCollab = normalized;
          } else {
            // Merge timers, deadlines, and custom env rules while taking incoming clock and weather
            const timerMap = new Map(collabState.timers.map((t) => [t.id, t]));
            normalized.timers.forEach((t) => timerMap.set(t.id, t));
            const deadlineMap = new Map(collabState.deadlines.map((d) => [d.id, d]));
            normalized.deadlines.forEach((d) => deadlineMap.set(d.id, d));
            const ruleMap = new Map(collabState.envRules.map((r) => [r.id, r]));
            normalized.envRules.forEach((r) => ruleMap.set(r.id, r));
            nextCollab = {
              ...normalized,
              timers: Array.from(timerMap.values()),
              deadlines: Array.from(deadlineMap.values()),
              envRules: Array.from(ruleMap.values()),
            };
          }
          await saveCollabState(nextCollab);
          setCollabState(nextCollab);
          results.push("探索時間與環境規則");
        }

        if (results.length > 0) {
          showNotice(`還原完成：${results.join("、")}`);
        }
      } catch {
        showNotice("JSON 解析失敗，請確認檔案未損毀", "err");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const bgMain = isDark ? "#1e2235" : "#f8fafc";
  const bgHeader = isDark ? "#25293e" : "#eef2f6";
  const bgCard = isDark ? "rgba(255,255,255,0.04)" : "#ffffff";
  const borderCol = isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.12)";
  const textPrimary = isDark ? "#f8fafc" : "#0f172a";
  const textMuted = isDark ? "rgba(255,255,255,0.6)" : "rgba(15,23,42,0.62)";
  const weatherLabel = WEATHER_OPTIONS[collabState.weatherIndex] || WEATHER_OPTIONS[0];

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: bgMain,
        color: textPrimary,
        overflow: "hidden",
      }}
    >
      <input ref={fileInputRef} type="file" accept=".json" hidden onChange={handleImportFile} />

      {/* Header */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 2.5, py: 1.75, bgcolor: bgHeader, borderBottom: `1px solid ${borderCol}`, flexShrink: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <BackupRoundedIcon sx={{ color: "#bb99ff" }} />
          <Typography sx={{ fontSize: 16, fontWeight: 900 }}>專案統一備份與還原中心</Typography>
        </Stack>
        <IconButton
          size="small"
          onClick={() => {
            playClickSound();
            OBR.modal.close(BACKUP_MODAL_ID);
          }}
          sx={{
            bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)",
            color: textPrimary,
            "&:hover": { bgcolor: "#ef4444", color: "white" },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* Body */}
      <Box sx={{ flex: 1, overflowY: "auto", p: 2.5 }}>
        <Stack spacing={1.75}>
          {notice && (
            <Box
              sx={{
                px: 2,
                py: 1,
                borderRadius: 2.5,
                bgcolor: notice.tone === "ok" ? "rgba(16,185,129,0.18)" : "rgba(244,63,94,0.18)",
                border: `1px solid ${notice.tone === "ok" ? "#34d399" : "#fb7185"}`,
                color: notice.tone === "ok" ? (isDark ? "#6ee7b7" : "#047857") : isDark ? "#fda4af" : "#be123c",
                fontSize: 12,
                fontWeight: "bold",
              }}
            >
              {notice.text}
            </Box>
          )}

          {/* Inventory Summary & Selection */}
          <Box sx={{ p: 2, borderRadius: 3, bgcolor: bgCard, border: `1px solid ${borderCol}` }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.25}>
              <Typography sx={{ fontSize: 13, fontWeight: 900 }}>選擇備份與還原項目</Typography>
              <Chip
                size="small"
                label={`匯出檔約 ${totalKB} kB`}
                sx={{ height: 22, fontSize: 10, fontFamily: "monospace", fontWeight: "bold" }}
              />
            </Stack>
            <Stack spacing={1}>
              <Box
                onClick={() => {
                  playClickSound();
                  setIncludeStatuses((p) => !p);
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  p: 1.2,
                  borderRadius: 2.5,
                  cursor: "pointer",
                  border: `1px solid ${includeStatuses ? "#bb99ff" : borderCol}`,
                  bgcolor: includeStatuses ? "rgba(187,153,255,0.12)" : "transparent",
                }}
              >
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Checkbox
                    size="small"
                    checked={includeStatuses}
                    sx={{ p: 0.25, "&.Mui-checked": { color: "#bb99ff" } }}
                  />
                  <TuneRoundedIcon sx={{ fontSize: 18, color: "#bb99ff" }} />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: "bold" }}>自訂戰場狀態庫</Typography>
                    <Typography sx={{ fontSize: 11, color: textMuted }}>
                      儲存於房間，共 {customStatuses.length} 項，占用 {statusKB} kB / 16 kB 上限
                    </Typography>
                  </Box>
                </Stack>
              </Box>

              <Box
                onClick={() => {
                  playClickSound();
                  setIncludeSlides((p) => !p);
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  p: 1.2,
                  borderRadius: 2.5,
                  cursor: "pointer",
                  border: `1px solid ${includeSlides ? "#38bdf8" : borderCol}`,
                  bgcolor: includeSlides ? "rgba(56,189,248,0.12)" : "transparent",
                }}
              >
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Checkbox
                    size="small"
                    checked={includeSlides}
                    sx={{ p: 0.25, "&.Mui-checked": { color: "#38bdf8" } }}
                  />
                  <TheatersRoundedIcon sx={{ fontSize: 18, color: "#38bdf8" }} />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: "bold" }}>
                      跨房間劇情幻燈片、卡司與風格包
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: textMuted }}>
                      本機 IndexedDB，共 {chapters.length} 章、{totalSlides} 頁、{castPresets.length} 名卡司、{stylePresets.length} 套風格，約 {slidesKB} kB
                    </Typography>
                  </Box>
                </Stack>
              </Box>

              <Box
                onClick={() => {
                  playClickSound();
                  setIncludeMapTheater((p) => !p);
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  p: 1.2,
                  borderRadius: 2.5,
                  cursor: "pointer",
                  border: `1px solid ${includeMapTheater ? "#34d399" : borderCol}`,
                  bgcolor: includeMapTheater ? "rgba(52,211,153,0.12)" : "transparent",
                }}
              >
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Checkbox
                    size="small"
                    checked={includeMapTheater}
                    sx={{ p: 0.25, "&.Mui-checked": { color: "#34d399" } }}
                  />
                  <MapRoundedIcon sx={{ fontSize: 18, color: "#34d399" }} />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: "bold" }}>地圖過場劇本與個人情境收藏</Typography>
                    <Typography sx={{ fontSize: 11, color: textMuted }}>
                      本機 IndexedDB，共 {mapScripts.length} 份劇本、{totalBeats} 拍、{mapPresets.length} 套情境，約 {mapKB} kB
                    </Typography>
                  </Box>
                </Stack>
              </Box>

              <Box
                onClick={() => {
                  playClickSound();
                  setIncludeCollab((p) => !p);
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  p: 1.2,
                  borderRadius: 2.5,
                  cursor: "pointer",
                  border: `1px solid ${includeCollab ? "#fbbf24" : borderCol}`,
                  bgcolor: includeCollab ? "rgba(251,191,36,0.12)" : "transparent",
                }}
              >
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Checkbox
                    size="small"
                    checked={includeCollab}
                    sx={{ p: 0.25, "&.Mui-checked": { color: "#fbbf24" } }}
                  />
                  <ExploreRoundedIcon sx={{ fontSize: 18, color: "#fbbf24" }} />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: "bold" }}>房間探索時間與環境規則</Typography>
                    <Typography sx={{ fontSize: 11, color: textMuted }}>
                      第 {collabState.day} 天 {formatClock24(collabState.minuteOfDay)}・{weatherLabel}・{collabState.timers.length} 計時、{collabState.deadlines.length} 死線、{collabState.envRules.length} 條規則，約 {collabKB} kB
                    </Typography>
                  </Box>
                </Stack>
              </Box>
            </Stack>
          </Box>

          {/* Restore Mode Toggle */}
          <Box sx={{ p: 2, borderRadius: 3, bgcolor: bgCard, border: `1px solid ${borderCol}` }}>
            <Typography sx={{ fontSize: 13, fontWeight: 900, mb: 1 }}>匯入還原方式</Typography>
            <Stack direction="row" spacing={1}>
              <Button
                fullWidth
                size="small"
                onClick={() => {
                  playClickSound();
                  setRestoreMode("merge");
                }}
                sx={{
                  borderRadius: 99,
                  py: 0.7,
                  fontSize: 12,
                  fontWeight: "bold",
                  bgcolor: restoreMode === "merge" ? "#34d399" : isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.06)",
                  color: restoreMode === "merge" ? "#0f172a" : textMuted,
                  "&:hover": { bgcolor: restoreMode === "merge" ? "#6ee7b7" : "rgba(148,163,184,0.2)" },
                }}
              >
                合併保留既有資料
              </Button>
              <Button
                fullWidth
                size="small"
                onClick={() => {
                  playClickSound();
                  setRestoreMode("overwrite");
                }}
                sx={{
                  borderRadius: 99,
                  py: 0.7,
                  fontSize: 12,
                  fontWeight: "bold",
                  bgcolor: restoreMode === "overwrite" ? "#fb7185" : isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.06)",
                  color: restoreMode === "overwrite" ? "#0f172a" : textMuted,
                  "&:hover": { bgcolor: restoreMode === "overwrite" ? "#fda4af" : "rgba(148,163,184,0.2)" },
                }}
              >
                完全覆蓋取代
              </Button>
            </Stack>
          </Box>

          {/* Action Buttons */}
          <Stack direction="row" spacing={1.25}>
            <Button
              fullWidth
              startIcon={<DownloadRoundedIcon />}
              onClick={handleExport}
              sx={{
                borderRadius: 99,
                py: 1,
                fontSize: 13,
                fontWeight: 900,
                bgcolor: "#bb99ff",
                color: "#0f172a",
                "&:hover": { bgcolor: "#c9adff" },
              }}
            >
              匯出 JSON 備份
            </Button>
            <Button
              fullWidth
              startIcon={<UploadRoundedIcon />}
              onClick={() => {
                playClickSound();
                fileInputRef.current?.click();
              }}
              sx={{
                borderRadius: 99,
                py: 1,
                fontSize: 13,
                fontWeight: 900,
                bgcolor: isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.09)",
                color: textPrimary,
                "&:hover": { bgcolor: isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.16)" },
              }}
            >
              匯入 JSON 還原
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}