import { useEffect, useState } from "react";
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
  openCenteredSubModal,
} from "../helpers/roomCollabStore";
import { UNIT_INSPECT_MODAL_ID } from "../modals/UnitInspectModal";
import { STATUS_WORKSHOP_MODAL_ID } from "../settings/SettingsButton";
import { WelcomeScreen } from "../components/WelcomeScreen";
import { playClickSound, unlockAllAudio } from "../helpers/sound";

const addIcon = new URL("../assets/add.svg#icon", import.meta.url).toString();
const ROOM_BOOT_ID_KEY = "pretty-sordid-initiative/room-boot-id";
const WELCOME_ACCEPTED_KEY = "pretty-sordid-initiative/welcome-accepted";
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

  const [partyChoices, setPartyChoices] = useState<BindableCharacter[]>([]);
  const [boundTokenId, setLocalBoundTokenId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [sessionGate, setSessionGate] = useState<"checking" | "welcome" | "ready">("checking");
  const [bootToken, setBootToken] = useState<string>("");

  const theme = useTheme();
  addThemeToBody(theme.palette.mode);

  useEffect(() => {
    OBR.scene.isReady().then(setSceneReady);
    return OBR.scene.onReadyChange(setSceneReady);
  }, []);

  // Check room boot token written by background script on room entry or reload
  useEffect(() => {
    try {
      let bootId = sessionStorage.getItem(ROOM_BOOT_ID_KEY);
      if (!bootId) {
        bootId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem(ROOM_BOOT_ID_KEY, bootId);
      }
      const token = `${OBR.room.id}:${bootId}`;
      setBootToken(token);
      const accepted = sessionStorage.getItem(WELCOME_ACCEPTED_KEY);
      setSessionGate(accepted === token ? "ready" : "welcome");
    } catch {
      setSessionGate("welcome");
    }
  }, []);

  useEffect(() => {
    if (sessionGate === "welcome") {
      OBR.action.setHeight(435).catch(() => {});
    }
  }, [sessionGate]);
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
      setCollabState(parseCollabState(roomMetadata));
    };
    OBR.room.getMetadata().then(handleRoomMetadataChange);
    return OBR.room.onMetadataChange(handleRoomMetadataChange);
  }, []);

  // Load adventuring party members for player binding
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
      OBR.action.setHeight(590).catch(() => {});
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
      OBR.contextMenu.create({
        id: getPluginId("menu/status-quick"),
        icons: [
          {
            icon: "/icon.svg",
            label: role === "GM" ? "檢視與設定狀態" : "檢視單位狀態",
            filter: {
              some: [
                { key: "layer", value: "CHARACTER", coordinator: "||" },
                { key: "layer", value: "MOUNT" },
              ],
            },
          },
        ],
        async onClick(context) {
          const targets = context.items.filter(
            (item) => item.layer === "CHARACTER" || item.layer === "MOUNT"
          );
          if (targets.length === 0) return;

          if (targets.length === 1 || role !== "GM") {
            await openCenteredSubModal(
              UNIT_INSPECT_MODAL_ID,
              `inspect=true&id=${encodeURIComponent(targets[0].id)}`,
              460,
              620
            );
          } else {
            const [vw, vh] = await Promise.all([
              OBR.viewport.getWidth(),
              OBR.viewport.getHeight(),
            ]);
            const width = Math.min(780, Math.max(560, Math.floor(vw * 0.84)));
            const height = Math.min(600, Math.max(460, Math.floor(vh * 0.82)));
            const idsParam = targets.map((t) => t.id).join(",");
            await OBR.modal.open({
              id: STATUS_WORKSHOP_MODAL_ID,
              url: `/src/settings/settings.html?tokenIds=${encodeURIComponent(idsParam)}`,
              width,
              height,
              fullScreen: false,
            });
          }
        },
      });
    });
  }, [role]);
  const handleStartSession = () => {
    unlockAllAudio();
    playClickSound();
    try {
      if (bootToken) {
        sessionStorage.setItem(WELCOME_ACCEPTED_KEY, bootToken);
      }
    } catch {
      // Ignore storage errors
    }
    setSessionGate("ready");
  };

  if (sessionGate === "checking") {
    return <Box sx={{ height: "100vh", bgcolor: theme.palette.background.default }} />;
  }

  if (sessionGate === "welcome") {
    return <WelcomeScreen role={role} onStart={handleStartSession} />;
  }

  if (!sceneReady) {
    return <InitiativeHeader subtitle="開啟一個場景以使用指揮中樞" />;
  }

  const boundChar = partyChoices.find((c) => c.id === boundTokenId) || null;
  const currentPeriod = TIME_PERIODS[collabState.timeIndex] || TIME_PERIODS[1];
  const hasRestReadyActivity = collabState.campRest.readyTokenIds.length > 0;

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
            bgcolor: "rgba(0,0,0,0.32)",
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
              color: activeMode === "combat" ? "#0f172a" : "rgba(255,255,255,0.72)",
              "&:hover": {
                bgcolor: activeMode === "combat" ? "#c9adff" : "rgba(255,255,255,0.08)",
                color: activeMode === "combat" ? "#0f172a" : "white",
              },
            }}
          >
            先攻與日常
          </Button>
          <Button
            size="small"
            startIcon={<ExploreRoundedIcon sx={{ fontSize: 15 }} />}
            onClick={() => {
              playClickSound();
              setActiveMode("exploration");
            }}
            sx={{
              borderRadius: 99,
              fontSize: 12,
              fontWeight: "bold",
              py: 0.45,
              bgcolor: activeMode === "exploration" ? "#bb99ff" : "transparent",
              color: activeMode === "exploration" ? "#0f172a" : "rgba(255,255,255,0.72)",
              "&:hover": {
                bgcolor: activeMode === "exploration" ? "#c9adff" : "rgba(255,255,255,0.08)",
                color: activeMode === "exploration" ? "#0f172a" : "white",
              },
            }}
          >
            探索與時間
            {hasRestReadyActivity && activeMode !== "exploration" && (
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

        {/* Compact player self-binding bar for personal turn alerts */}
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
                  border: boundChar ? "1px solid rgba(56,189,248,0.32)" : "1px solid rgba(251,191,36,0.38)",
                  "&:hover": { filter: "brightness(1.12)" },
                }}
              >
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ minWidth: 0 }}>
                  {boundChar ? (
                    <Avatar src={boundChar.url} sx={{ width: 18, height: 18 }} />
                  ) : (
                    <PersonPinRoundedIcon sx={{ fontSize: 16, color: "#fcd34d" }} />
                  )}
                  <Typography sx={{ fontSize: 11, fontWeight: "bold", color: boundChar ? "#7dd3fc" : "#fcd34d" }} noWrap>
                    {boundChar ? `我的角色：${boundChar.name}` : "綁定角色以啟用回合提醒"}
                  </Typography>
                </Stack>
                <Typography sx={{ fontSize: 10, color: "rgba(255,255,255,0.55)", flexShrink: 0 }}>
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
                      "&:hover": { bgcolor: boundTokenId === ch.id ? "#7dd3fc" : "rgba(255,255,255,0.16)" },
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