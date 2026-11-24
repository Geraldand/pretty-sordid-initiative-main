import { useEffect, useState, useRef } from "react";
import OBR, { isImage, Item, Metadata, Player } from "@owlbear-rodeo/sdk";
import { Avatar, Box, Button, Chip, Stack, Typography, useTheme } from "@mui/material";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import ExploreRoundedIcon from "@mui/icons-material/ExploreRounded";
import PersonPinRoundedIcon from "@mui/icons-material/PersonPinRounded";
import { InitiativeHeader } from "../components/InitiativeHeader";
import { InitiativeTracker } from "../classicInitiative/InitiativeTracker";
import {
  readBooleanFromMetadata,
  ZIPPER_INITIATIVE_ENABLED_METADATA_ID,
} from "../helpers/metadataHelpers";
import { ZipperInitiative } from "../zipperInitiative/ZipperInitiative";
import { ExplorationPanel } from "../exploration/ExplorationPanel";
import { getPluginId } from "../helpers/getPluginId";
import addThemeToBody from "../helpers/addThemeToBody";
import { extractCharacterSnapshot } from "../helpers/characterSheetBridge";
import {
  DEFAULT_COLLAB_STATE,
  TIME_PERIODS,
  RoomCollabState,
  parseCollabState,
  getBoundTokenId,
  setBoundTokenId,
} from "../helpers/roomCollabStore";
import { playClickSound } from "../helpers/sound";

const addIcon = new URL("../assets/add.svg#icon", import.meta.url).toString();

interface BindableCharacter {
  id: string;
  name: string;
  url: string;
}

export function App() {
  const [sceneReady, setSceneReady] = useState(false);
  const [zipperInitiativeEnabled, setZipperInitiativeEnabled] = useState(false);
  const [role, setRole] = useState<"GM" | "PLAYER">("PLAYER");
  const [activeMode, setActiveMode] = useState<"combat" | "exploration">("combat");
  const [collabState, setCollabState] = useState<RoomCollabState>(DEFAULT_COLLAB_STATE);
  const [hasUnreadExploration, setHasUnreadExploration] = useState(false);

  const [partyChoices, setPartyChoices] = useState<BindableCharacter[]>([]);
  const [boundTokenId, setLocalBoundTokenId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const lastSeenCheckIdRef = useRef<string>("");
  const theme = useTheme();
  addThemeToBody(theme.palette.mode);

  useEffect(() => {
    OBR.scene.isReady().then(setSceneReady);
    return OBR.scene.onReadyChange(setSceneReady);
  }, []);

  useEffect(() => {
    const handlePlayerChange = (player: Player) => setRole(player.role);
    OBR.player.getRole().then(setRole);
    return OBR.player.onChange(handlePlayerChange);
  }, []);

  useEffect(() => {
    const handleRoomMetadataChange = (roomMetadata: Metadata) => {
      setZipperInitiativeEnabled(
        readBooleanFromMetadata(
          roomMetadata,
          ZIPPER_INITIATIVE_ENABLED_METADATA_ID,
          zipperInitiativeEnabled
        )
      );
      const parsed = parseCollabState(roomMetadata);
      setCollabState(parsed);

      if (
        parsed.groupCheck.active &&
        parsed.groupCheck.checkId &&
        parsed.groupCheck.checkId !== lastSeenCheckIdRef.current
      ) {
        lastSeenCheckIdRef.current = parsed.groupCheck.checkId;
        setHasUnreadExploration(true);
      }
    };
    OBR.room.getMetadata().then(handleRoomMetadataChange);
    return OBR.room.onMetadataChange(handleRoomMetadataChange);
  }, []);

  useEffect(() => {
    if (!sceneReady) return;
    setLocalBoundTokenId(getBoundTokenId());

    const parseParty = (items: Item[]) => {
      const candidates: Array<BindableCharacter & { isPlayerCat: boolean }> = [];
      for (const item of items) {
        if (!isImage(item) || (item.layer !== "CHARACTER" && item.layer !== "MOUNT")) continue;
        if (!item.visible) continue;
        const meta = (item.metadata || {}) as Record<string, any>;
        if (Object.keys(meta).some((k) => k.startsWith("eu.armindo.embers"))) continue;
        const snap = extractCharacterSnapshot(item);
        if (!snap.hasSheet || snap.sheetPermission !== "edit") continue;
        candidates.push({
          id: item.id,
          name: (item as any).text?.plainText || item.name || "未命名",
          url: item.image.url,
          isPlayerCat: snap.sheetCategory === "player",
        });
      }
      const prioritized = candidates.some((c) => c.isPlayerCat)
        ? candidates.filter((c) => c.isPlayerCat)
        : candidates;
      setPartyChoices(prioritized);
    };

    OBR.scene.items.getItems().then(parseParty);
    return OBR.scene.items.onChange(parseParty);
  }, [sceneReady]);

  useEffect(() => {
    if (activeMode === "exploration") {
      setHasUnreadExploration(false);
      OBR.action.setHeight(580).catch(() => {});
    }
  }, [activeMode]);

  useEffect(() => {
    OBR.onReady(() => {
      OBR.contextMenu.create({
        id: getPluginId("menu/toggle"),
        icons: [
          {
            icon: addIcon,
            label: "切換先攻狀態",
            filter: {
              some: [
                { key: "layer", value: "CHARACTER", coordinator: "||" },
                { key: "layer", value: "MOUNT" },
              ],
              permissions: ["UPDATE"],
            },
          },
        ],
        async onClick(context) {
          const characterItems = context.items.filter(
            (item) => item.layer === "CHARACTER" || item.layer === "MOUNT"
          );
          if (characterItems.length === 0) return;

          const hasUnadded = characterItems.some(
            (item) => item.metadata[getPluginId("metadata")] === undefined
          );

          if (hasUnadded) {
            OBR.scene.items.updateItems(characterItems, (items) => {
              for (const item of items) {
                if (item.metadata[getPluginId("metadata")] === undefined) {
                  item.metadata[getPluginId("metadata")] = {
                    count: "0",
                    active: false,
                    group: role === "GM" ? 1 : 0,
                  };
                }
              }
            });
          } else {
            const selectedIds = characterItems.map((item) => item.id);
            await OBR.scene.items.updateItems(characterItems, (items) => {
              for (const item of items) {
                delete item.metadata[getPluginId("metadata")];
              }
            });
            const attachments = await OBR.scene.items.getItemAttachments(selectedIds);
            const turnTextsToDelete = attachments
              .filter((att) => ((att as any).text?.plainText || att.name || "").toLowerCase().includes("your turn"))
              .map((att) => att.id);
            if (turnTextsToDelete.length > 0) await OBR.scene.items.deleteItems(turnTextsToDelete);
          }
        },
      });
    });
  }, [role]);

  if (!sceneReady) {
    return <InitiativeHeader subtitle="開啟一個場景以使用指揮中樞" />;
  }

  const boundChar = partyChoices.find((c) => c.id === boundTokenId) || null;
  const currentPeriod = TIME_PERIODS[collabState.timeIndex] || TIME_PERIODS[1];

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: currentPeriod.pageBackground,
        transition: "background 0.6s ease",
        overflow: "hidden",
      }}
    >
      {/* Top mode switcher */}
      <Box sx={{ px: 1.5, pt: 1.15, pb: 0.75, flexShrink: 0 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 0.5,
            p: 0.45,
            borderRadius: 99,
            bgcolor: "rgba(0,0,0,0.3)",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Button
            size="small"
            startIcon={<ShieldRoundedIcon sx={{ fontSize: 15 }} />}
            onClick={() => {
              playClickSound();
              setActiveMode("combat");
            }}
            sx={{
              borderRadius: 99,
              fontSize: 12,
              fontWeight: "bold",
              py: 0.45,
              bgcolor: activeMode === "combat" ? "#bb99ff" : "transparent",
              color: activeMode === "combat" ? "#0f172a" : "rgba(255,255,255,0.68)",
              "&:hover": { bgcolor: activeMode === "combat" ? "#a78bfa" : "rgba(255,255,255,0.06)" },
            }}
          >
            戰鬥先攻
          </Button>
          <Button
            size="small"
            startIcon={<ExploreRoundedIcon sx={{ fontSize: 15 }} />}
            onClick={() => {
              playClickSound();
              setActiveMode("exploration");
              setHasUnreadExploration(false);
            }}
            sx={{
              borderRadius: 99,
              fontSize: 12,
              fontWeight: "bold",
              py: 0.45,
              bgcolor: activeMode === "exploration" ? "#bb99ff" : "transparent",
              color: activeMode === "exploration" ? "#0f172a" : "rgba(255,255,255,0.68)",
              "&:hover": { bgcolor: activeMode === "exploration" ? "#a78bfa" : "rgba(255,255,255,0.06)" },
            }}
          >
            探索中樞
            {hasUnreadExploration && activeMode !== "exploration" && (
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
        </Box>

        {/* Compact player self-binding bar */}
        {role === "PLAYER" && partyChoices.length > 0 && (
          <Box sx={{ mt: 0.7 }}>
            {!pickerOpen ? (
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                onClick={() => {
                  playClickSound();
                  setPickerOpen(true);
                }}
                sx={{
                  px: 1.25,
                  py: 0.45,
                  borderRadius: 99,
                  cursor: "pointer",
                  bgcolor: boundChar ? "rgba(56,189,248,0.12)" : "rgba(251,191,36,0.14)",
                  border: boundChar ? "1px solid rgba(56,189,248,0.3)" : "1px solid rgba(251,191,36,0.35)",
                }}
              >
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ minWidth: 0 }}>
                  {boundChar ? (
                    <Avatar src={boundChar.url} sx={{ width: 18, height: 18 }} />
                  ) : (
                    <PersonPinRoundedIcon sx={{ fontSize: 16, color: "#fcd34d" }} />
                  )}
                  <Typography sx={{ fontSize: 11, fontWeight: "bold", color: boundChar ? "#7dd3fc" : "#fcd34d" }} noWrap>
                    {boundChar ? `我的角色：${boundChar.name}` : "點此綁定你的冒險角色"}
                  </Typography>
                </Stack>
                <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.5)", flexShrink: 0 }}>
                  切換
                </Typography>
              </Stack>
            ) : (
              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ p: 0.75, borderRadius: 2.5, bgcolor: "rgba(0,0,0,0.32)" }}>
                {partyChoices.map((ch) => (
                  <Chip
                    key={ch.id}
                    size="small"
                    avatar={<Avatar src={ch.url} />}
                    label={ch.name}
                    onClick={() => {
                      playClickSound();
                      setBoundTokenId(ch.id);
                      setLocalBoundTokenId(ch.id);
                      setPickerOpen(false);
                    }}
                    sx={{
                      fontSize: 11,
                      fontWeight: "bold",
                      bgcolor: boundTokenId === ch.id ? "#38bdf8" : "rgba(255,255,255,0.08)",
                      color: boundTokenId === ch.id ? "#0f172a" : "white",
                    }}
                  />
                ))}
              </Stack>
            )}
          </Box>
        )}
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        {activeMode === "exploration" ? (
          <ExplorationPanel role={role} boundTokenId={boundTokenId} />
        ) : zipperInitiativeEnabled ? (
          <ZipperInitiative role={role} />
        ) : (
          <InitiativeTracker role={role} boundTokenId={boundTokenId} />
        )}
      </Box>
    </Box>
  );
}