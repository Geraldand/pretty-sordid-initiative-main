import { useEffect, useMemo, useState } from "react";
import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";
import { Avatar, Box, Button, Chip, IconButton, Stack, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ShuffleRoundedIcon from "@mui/icons-material/ShuffleRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { extractCharacterSnapshot } from "../helpers/characterSheetBridge";
import {
  RANDOM_PICK_MODAL_ID,
  RandomPickCandidate,
  broadcastRandomPick,
  pickUniqueRandomIds,
} from "../helpers/randomPickerStore";
import { playClickSound, unlockAllAudio } from "../helpers/sound";

interface CandidateWithCategory extends RandomPickCandidate {
  isParty: boolean;
}

export function RandomPickerModal() {
  const [candidates, setCandidates] = useState<CandidateWithCategory[]>([]);
  const [scope, setScope] = useState<"party" | "all">("party");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawCount, setDrawCount] = useState<number>(1);
  const [initialized, setInitialized] = useState<boolean>(false);

  useEffect(() => {
    const parseItems = (items: Item[]) => {
      const list: CandidateWithCategory[] = [];
      for (const item of items) {
        if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
        const meta = (item.metadata || {}) as Record<string, any>;
        if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
        const snap = extractCharacterSnapshot(item);
        const cat = (snap.sheetCategory || "").toLowerCase();
        const isParty =
          snap.hasSheet &&
          (cat === "player" ||
            cat === "pc" ||
            cat === "party" ||
            snap.sheetPermission === "edit");
        list.push({
          id: item.id,
          name: (item as any).text?.plainText || item.name || "未命名",
          url: item.image.url,
          isParty,
        });
      }
      setCandidates(list);
    };

    OBR.scene.items.getItems().then(parseItems).catch(() => {});
    return OBR.scene.items.onChange(parseItems);
  }, []);

  const visibleCandidates = useMemo(() => {
    if (scope === "all") return candidates;
    const partyOnly = candidates.filter((c) => c.isParty);
    return partyOnly.length > 0 ? partyOnly : candidates;
  }, [candidates, scope]);

  // Select all visible party candidates by default once loaded
  useEffect(() => {
    if (!initialized && visibleCandidates.length > 0) {
      setSelectedIds(visibleCandidates.map((c) => c.id));
      setInitialized(true);
    }
  }, [initialized, visibleCandidates]);

  const activePool = useMemo(
    () => visibleCandidates.filter((c) => selectedIds.includes(c.id)),
    [visibleCandidates, selectedIds]
  );

  // Keep drawCount clamped to active pool size
  useEffect(() => {
    const maxCount = Math.max(1, activePool.length);
    if (drawCount > maxCount) {
      setDrawCount(maxCount);
    }
  }, [activePool.length, drawCount]);

  const allSelected =
    visibleCandidates.length > 0 &&
    visibleCandidates.every((c) => selectedIds.includes(c.id));

  const handleToggleAll = () => {
    playClickSound();
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleCandidates.map((c) => c.id));
    }
  };

  const handleToggleCandidate = (id: string) => {
    playClickSound();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleStartDraw = async () => {
    if (activePool.length === 0) return;
    unlockAllAudio();
    playClickSound();

    const safeCount = Math.max(1, Math.min(activePool.length, drawCount));
    const winnerIds = pickUniqueRandomIds(activePool, safeCount);
    const payload = {
      drawId: `pick_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      candidates: activePool.map(({ id, name, url }) => ({ id, name, url })),
      winnerIds,
      drawCount: safeCount,
      startedAt: Date.now(),
    };

    await broadcastRandomPick(payload);
    OBR.modal.close(RANDOM_PICK_MODAL_ID).catch(() => {});
  };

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
      {/* Header */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{
          px: 2,
          py: 1.35,
          bgcolor: "#2d3143",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          flexShrink: 0,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={0.85}>
          <ShuffleRoundedIcon sx={{ color: "#bb99ff", fontSize: 20 }} />
          <Typography sx={{ fontSize: 15, fontWeight: 900 }}>隨機抽人</Typography>
        </Stack>
        <IconButton
          size="small"
          onClick={() => {
            playClickSound();
            OBR.modal.close(RANDOM_PICK_MODAL_ID).catch(() => {});
          }}
          sx={{
            bgcolor: "rgba(255,255,255,0.08)",
            color: "white",
            "&:hover": { bgcolor: "#ef4444" },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* Filter & Select-All Strip */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={0.75}
        sx={{
          px: 2,
          py: 1,
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
        }}
      >
        <Stack direction="row" spacing={0.5}>
          <Chip
            size="small"
            label="玩家小隊"
            onClick={() => {
              playClickSound();
              setScope("party");
            }}
            sx={{
              height: 24,
              fontSize: 11,
              fontWeight: 900,
              bgcolor: scope === "party" ? "#bb99ff" : "rgba(255,255,255,0.08)",
              color: scope === "party" ? "#0f172a" : "rgba(255,255,255,0.72)",
            }}
          />
          <Chip
            size="small"
            label="全部角色"
            onClick={() => {
              playClickSound();
              setScope("all");
            }}
            sx={{
              height: 24,
              fontSize: 11,
              fontWeight: 900,
              bgcolor: scope === "all" ? "#bb99ff" : "rgba(255,255,255,0.08)",
              color: scope === "all" ? "#0f172a" : "rgba(255,255,255,0.72)",
            }}
          />
        </Stack>

        <Stack direction="row" alignItems="center" spacing={0.75}>
          <Typography
            sx={{ fontSize: 11, fontFamily: "monospace", color: "rgba(255,255,255,0.6)" }}
          >
            {activePool.length} / {visibleCandidates.length}
          </Typography>
          <Chip
            size="small"
            label={allSelected ? "取消全選" : "全選"}
            onClick={handleToggleAll}
            sx={{
              height: 24,
              fontSize: 11,
              fontWeight: 900,
              bgcolor: allSelected ? "rgba(244,63,94,0.2)" : "rgba(52,211,153,0.2)",
              color: allSelected ? "#fda4af" : "#6ee7b7",
              border: allSelected
                ? "1px solid rgba(244,63,94,0.4)"
                : "1px solid rgba(52,211,153,0.4)",
            }}
          />
        </Stack>
      </Stack>

      {/* Candidate Grid */}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", p: 1.75 }}>
        {visibleCandidates.length === 0 ? (
          <Typography
            sx={{ textAlign: "center", fontSize: 12.5, color: "rgba(255,255,255,0.45)", py: 6 }}
          >
            場景中尚無可抽選的角色
          </Typography>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 0.9,
            }}
          >
            {visibleCandidates.map((cand) => {
              const checked = selectedIds.includes(cand.id);
              return (
                <Box
                  key={cand.id}
                  onClick={() => handleToggleCandidate(cand.id)}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    px: 1.15,
                    py: 0.85,
                    borderRadius: 2.5,
                    cursor: "pointer",
                    bgcolor: checked ? "rgba(187,153,255,0.18)" : "rgba(255,255,255,0.04)",
                    border: checked
                      ? "1.5px solid #bb99ff"
                      : "1px solid rgba(255,255,255,0.09)",
                    transition: "all 0.14s ease",
                    "&:hover": {
                      borderColor: "#bb99ff",
                      bgcolor: checked ? "rgba(187,153,255,0.24)" : "rgba(255,255,255,0.08)",
                    },
                  }}
                >
                  <Avatar
                    src={cand.url}
                    sx={{
                      width: 30,
                      height: 30,
                      flexShrink: 0,
                      border: checked ? "1.5px solid #bb99ff" : "1px solid rgba(255,255,255,0.18)",
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: 12.5,
                      fontWeight: checked ? 900 : 700,
                      color: checked ? "#f3e8ff" : "rgba(255,255,255,0.78)",
                      flex: 1,
                      minWidth: 0,
                    }}
                    noWrap
                  >
                    {cand.name}
                  </Typography>
                  {checked && (
                    <CheckCircleRoundedIcon sx={{ fontSize: 16, color: "#bb99ff", flexShrink: 0 }} />
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      {/* Bottom Controls: Draw Count + Start CTA */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1.25}
        sx={{
          px: 2,
          py: 1.35,
          bgcolor: "#2d3143",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          flexShrink: 0,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <Typography sx={{ fontSize: 12, fontWeight: 800, color: "rgba(255,255,255,0.72)" }}>
            抽取人數
          </Typography>
          <Stack
            direction="row"
            alignItems="center"
            sx={{
              bgcolor: "rgba(0,0,0,0.38)",
              borderRadius: 99,
              px: 0.5,
              py: 0.2,
              border: "1px solid rgba(255,255,255,0.14)",
            }}
          >
            <Button
              size="small"
              disabled={drawCount <= 1}
              onClick={() => {
                playClickSound();
                setDrawCount((v) => Math.max(1, v - 1));
              }}
              sx={{ minWidth: 26, p: 0, color: "white", fontWeight: 900 }}
            >
              -
            </Button>
            <Typography
              sx={{
                minWidth: 32,
                textAlign: "center",
                fontSize: 13,
                fontWeight: 900,
                fontFamily: "monospace",
                color: "#e9d5ff",
              }}
            >
              {drawCount}
            </Typography>
            <Button
              size="small"
              disabled={drawCount >= Math.max(1, activePool.length)}
              onClick={() => {
                playClickSound();
                setDrawCount((v) => Math.min(Math.max(1, activePool.length), v + 1));
              }}
              sx={{ minWidth: 26, p: 0, color: "white", fontWeight: 900 }}
            >
              +
            </Button>
          </Stack>
        </Stack>

        <Button
          size="small"
          disabled={activePool.length === 0}
          startIcon={<ShuffleRoundedIcon sx={{ fontSize: 16 }} />}
          onClick={handleStartDraw}
          sx={{
            borderRadius: 99,
            px: 2.4,
            py: 0.7,
            fontSize: 12.5,
            fontWeight: 900,
            bgcolor: "#bb99ff",
            color: "#0f172a",
            boxShadow: "0 6px 18px rgba(187,153,255,0.32)",
            "&:hover": { bgcolor: "#c9adff" },
            "&.Mui-disabled": {
              bgcolor: "rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.35)",
            },
          }}
        >
          開始抽選
        </Button>
      </Stack>
    </Box>
  );
}
