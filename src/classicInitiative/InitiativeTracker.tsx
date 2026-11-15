import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import { labelItem, selectItem, panToItem, focusItem, removeLabel } from "../helpers/findItem";
import { useEffect, useState, useRef } from "react"; 

import Stack from "@mui/material/Stack";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import Box from "@mui/material/Box";
import Icon from "@mui/material/Icon";

import SkipPreviousRoundedIcon from "@mui/icons-material/SkipPreviousRounded";
import SkipNextRounded from "@mui/icons-material/SkipNextRounded";
import TipsAndUpdatesRoundedIcon from "@mui/icons-material/TipsAndUpdatesRounded";

import OBR, { isImage, Item, Metadata } from "@owlbear-rodeo/sdk";

import { InitiativeItem } from "../components/InitiativeItem";
import { InitiativeListItem } from "./InitiativeListItem";
import { getPluginId } from "../helpers/getPluginId";
import { InitiativeHeader } from "../components/InitiativeHeader";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, sortList, useOrder } from "./sceneOrder";
import { useTheme } from "@mui/material";
import {
  ADVANCED_CONTROLS_METADATA_ID,
  DISABLE_NOTIFICATION_METADATA_ID,
  DISPLAY_ROUND_METADATA_ID,
  readBooleanFromMetadata,
  readNumberFromMetadata,
  ROUND_COUNT_METADATA_ID,
  SELECT_ACTIVE_ITEM_METADATA_ID,
  SORT_ASCENDING_METADATA_ID,
  updateRoundCount,
} from "../helpers/metadataHelpers";
import SortAscendingIcon from "../assets/SortAscendingIcon";
import SortDescendingIcon from "../assets/SortDescendingIcon";
import SettingsButton from "../settings/SettingsButton";

import useSelection from "../helpers/useSelection";
import HeightMonitor from "../components/HeightMonitor";
import { RoundControl } from "../components/RoundControl";
import { broadcastRoundChangeEventMessage } from "../helpers/broadcastRoundImplementation";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return (
    isPlainObject(metadata) &&
    typeof metadata.count === "string" &&
    typeof metadata.active === "boolean"
  );
}

let globalLastActiveId: string | null = null;
let globalLastPlayTime: number = 0;

const turnAudio = new Audio(`${import.meta.env.BASE_URL}turn.mp3`); 
turnAudio.volume = 0.05;

export function InitiativeTracker({ role }: { role: "PLAYER" | "GM" }) {
  const [selectActiveItem, setSelectActiveItem] = useState(0);
  const [sortAscending, setSortAscending] = useState(false);
  const [advancedControls, setAdvancedControls] = useState(true);
  const [displayRound, setDisplayRound] = useState(true);
  const [disableNotifications, setDisableNotifications] = useState(false);

  const [initiativeItems, setInitiativeItems] = useState<InitiativeItem[]>([]);
  const [roundCount, setRoundCount] = useState(1);

  const selection = useSelection();
  const prevItemsStringRef = useRef<string>("");
  const tipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  function handleClearInitiative() {
    if (role === "PLAYER") return;
    
    // 兩段式確認邏輯
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000); // 3秒後自動恢復
      return;
    }

    OBR.scene.items.getItems().then((items) => {
      const updates = items.filter(i => i.metadata[getPluginId("metadata")]);
      OBR.scene.items.updateItems(updates, (itemsToUpdate) => {
        for (const i of itemsToUpdate) {
          delete i.metadata[getPluginId("metadata")];
        }
      });
    });
    removeLabel();
    setConfirmClear(false);
  }
  function unlockAudio() {
    turnAudio.play().then(() => {
      turnAudio.pause();
      turnAudio.currentTime = 0;
    }).catch(() => {});
  }

  useEffect(() => {
    const handleSceneMetadataChange = (sceneMetadata: Metadata) => {
      setRoundCount(readNumberFromMetadata(sceneMetadata, ROUND_COUNT_METADATA_ID, roundCount));
    };
    OBR.scene.getMetadata().then(handleSceneMetadataChange);
    return OBR.scene.onMetadataChange(handleSceneMetadataChange);
  }, []);

  useEffect(() => {
    const handleRoomMetadataChange = (roomMetadata: Metadata) => {
      setSortAscending(readBooleanFromMetadata(roomMetadata, SORT_ASCENDING_METADATA_ID, sortAscending));
      setAdvancedControls(readBooleanFromMetadata(roomMetadata, ADVANCED_CONTROLS_METADATA_ID, advancedControls));
      setDisplayRound(readBooleanFromMetadata(roomMetadata, DISPLAY_ROUND_METADATA_ID, displayRound));
      setDisableNotifications(readBooleanFromMetadata(roomMetadata, DISABLE_NOTIFICATION_METADATA_ID, disableNotifications));
      setSelectActiveItem(readNumberFromMetadata(roomMetadata, SELECT_ACTIVE_ITEM_METADATA_ID, selectActiveItem));
    };
    OBR.room.getMetadata().then(handleRoomMetadataChange);
    return OBR.room.onMetadataChange(handleRoomMetadataChange);
  }, []);

  useEffect(() => {
    const handleItemsChange = async (items: Item[]) => {
      const list: InitiativeItem[] = [];
      let currentActiveItem: Item | null = null;
      const pluginId = getPluginId("metadata");

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const metadata = item.metadata[pluginId];
        
        if (metadata && isImage(item) && isMetadata(metadata)) {
          list.push({
            id: item.id,
            count: metadata.count,
            url: item.image.url,
            name: item.text.plainText || item.name,
            active: metadata.active,
            visible: item.visible,
            ready: true,
            group: 0,
            groupIndex: 0,
          });
          
          if (metadata.active) {
            currentActiveItem = item;
          }
        }
      }

      const newItemsString = JSON.stringify(list);
      if (prevItemsStringRef.current === newItemsString) {
        return; 
      }
      prevItemsStringRef.current = newItemsString;

      if (currentActiveItem) {
        const now = Date.now();
        if (
          globalLastActiveId !== null && 
          globalLastActiveId !== currentActiveItem.id &&
          now - globalLastPlayTime > 500
        ) {
          globalLastPlayTime = now;
          turnAudio.currentTime = 0;
          turnAudio.play().catch(() => {});
          
          const currentRealRole = await OBR.player.getRole();
          
          if (currentRealRole === "PLAYER") {
            panToItem(currentActiveItem.id);
          } else {
            focusItem(currentActiveItem.id);
          }
        }
        globalLastActiveId = currentActiveItem.id;
      }

      setInitiativeItems(list);
    };

    OBR.scene.items.getItems().then(handleItemsChange);
    return OBR.scene.items.onChange(handleItemsChange);
  }, []);

  function handleResetInitiative() {
    if (role === "PLAYER") return;
    const sorted = sortFromOrder(initiativeItems, order);
    if (sorted.length > 0) {
      const now = Date.now();
      setInitiativeItems(
        sorted.map((item, index) => {
          const active = index === 0;
          if (selectActiveItem === 1 && active && role === "GM") selectItem(item.id);
          if (selectActiveItem === 2 && active) labelItem(item.id);
          return { ...item, active };
        })
      );
      OBR.scene.items.updateItems(
        sorted.map((init) => init.id),
        (items) => {
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const metadata = item.metadata[getPluginId("metadata")];
            if (isMetadata(metadata)) {
              metadata.active = i === 0;
              if (i === 0) {
                (metadata as any).lastActiveTime = now;
              }
            }
          }
        }
      );
    }
  }

  function handleSortClick() {
    if (role === "PLAYER") return;
    const sorted = sortList(initiativeItems, sortAscending);
    let shouldDecrement = false;
    
    if (initiativeItems.length > 1) {
      const index = sorted.findIndex((initiative) => initiative.active);
      const lastItem = index >= sorted.length - 1;
      if (lastItem) {
        const newRoundCount = roundCount + 1;
        updateRoundCount(newRoundCount, setRoundCount);
        broadcastRoundChangeEventMessage(newRoundCount);
        shouldDecrement = true; // 標記為需要倒數，移除原先的 decrementStatuses
      }
    }
    const nextIndex = 0;
    const now = Date.now();
    setInitiativeItems(
      sorted.map((item, index) => {
        const active = index === 0;
        if (selectActiveItem === 1 && active && role === "GM") selectItem(item.id);
        if (selectActiveItem === 2 && active) labelItem(item.id);
        return { ...item, active };
      }),
    );
    OBR.scene.items.updateItems(
      sorted.map((init) => init.id),
      (items) => {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            metadata.active = i === nextIndex;
            if (i === nextIndex) {
              (metadata as any).lastActiveTime = now;
            }
            // 整合倒數邏輯以避免競合
            if (shouldDecrement && (metadata as any).statuses) {
              const updatedStatuses = ((metadata as any).statuses as any[])
                .map(status => {
                  if (status.duration > 0) return { ...status, duration: status.duration - 1 };
                  return status;
                })
                .filter(status => status.duration !== 0);
              (metadata as any).statuses = updatedStatuses;
            }
          }
        }
      },
    );
  }

  function handleDirectionClick(next = true) {
    if (role === "PLAYER") return;
    const sorted = sortFromOrder(initiativeItems, order);
    let newIndex = sorted.findIndex((initiative) => initiative.active) + (next ? 1 : -1);
    let shouldDecrement = false;

    if (newIndex < 0) {
      newIndex = sorted.length + newIndex;
      if (roundCount > 1) {
        if (advancedControls && displayRound) {
          const newRoundCount = roundCount - 1;
          updateRoundCount(newRoundCount, setRoundCount);
          broadcastRoundChangeEventMessage(newRoundCount);
        } else {
          broadcastRoundChangeEventMessage(null);
        }
      }
    } else if (newIndex >= sorted.length) {
      newIndex = newIndex % sorted.length;
      if (advancedControls && displayRound) {
        const newRoundCount = roundCount + 1;
        updateRoundCount(newRoundCount, setRoundCount);
        broadcastRoundChangeEventMessage(newRoundCount);
        shouldDecrement = true; // 標記需要倒數
      } else {
        broadcastRoundChangeEventMessage(null);
        shouldDecrement = true;
      }
    }
    const now = Date.now();
    setInitiativeItems(
      sorted.map((item, index) => {
        const active = index === newIndex;
        if (selectActiveItem === 1 && active && role === "GM") selectItem(item.id);
        if (selectActiveItem === 2 && active) labelItem(item.id);
        return { ...item, active };
      }),
    );
    OBR.scene.items.updateItems(
      sorted.map((init) => init.id),
      (items) => {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            metadata.active = i === newIndex;
            if (i === newIndex) {
              (metadata as any).lastActiveTime = now;
            }
            // 整合倒數邏輯以避免競合
            if (shouldDecrement && (metadata as any).statuses) {
              const updatedStatuses = ((metadata as any).statuses as any[])
                .map(status => {
                  if (status.duration > 0) return { ...status, duration: status.duration - 1 };
                  return status;
                })
                .filter(status => status.duration !== 0);
              (metadata as any).statuses = updatedStatuses;
            }
          }
        }
      },
    );
  }

  function handleInitiativeCountChange(id: string, newCount: string) {
    if (role === "PLAYER") return;
    setInitiativeItems((prev) =>
      prev.map((item) => {
        if (item.id === id) return { ...item, count: newCount };
        else return item;
      })
    );
    OBR.scene.items.updateItems([id], (items) => {
      for (const item of items) {
        const metadata = item.metadata[getPluginId("metadata")];
        if (isMetadata(metadata)) metadata.count = newCount;
      }
    });
  }

  // Trigger floating Tip Toast and manage timeout
  function showTipToast() {
    unlockAudio();
    
    // Clear the previous timeout if it exists
    if (tipTimeoutRef.current) {
      clearTimeout(tipTimeoutRef.current);
    }

    // Append a timestamp to force the iframe to reload and generate a new tip
    OBR.popover.open({
      id: getPluginId("tip-toast"),
      url: `/src/action/action.html?tip=true&t=${Date.now()}`,
      height: 180, // Increased height
      width: 380,  // Increased width
      disableClickAway: true,
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
    }).catch(() => {});
    
    // Automatically close after 15 seconds
    tipTimeoutRef.current = setTimeout(() => {
      OBR.popover.close(getPluginId("tip-toast")).catch(() => {});
    }, 15000);
  }

  const order = useOrder();
  const sortedInitiativeItems = sortFromOrder(initiativeItems, order);
  const themeIsDark = useTheme().palette.mode === "dark";

  return (
    // 在此處加入 backgroundColor 設定
    <Box sx={{ position: "relative", height: "100vh", backgroundColor: "#222639" }}>
      <Stack height="100%">
        <InitiativeHeader
          subtitle={initiativeItems.length === 0 ? "選擇一個角色以開始先攻" : undefined}
          action={
            <>
              <IconButton onClick={showTipToast}>
                <TipsAndUpdatesRoundedIcon color="primary" />
              </IconButton>

              {role === "GM" && (
                <>
                  <SettingsButton></SettingsButton>
                  <IconButton onClick={handleSortClick}>
                    <Icon>
                      {sortAscending ? <SortAscendingIcon darkMode={themeIsDark} /> : <SortDescendingIcon darkMode={themeIsDark} />}
                    </Icon>
                  </IconButton>
                  <IconButton 
                    onClick={handleClearInitiative} 
                    color={confirmClear ? "warning" : "error"}
                    sx={{ transition: "0.2s" }}
                  >
                    <DeleteSweepRoundedIcon />
                  </IconButton>
                </>
              )}

              {!advancedControls && role === "GM" && (
                <IconButton aria-label="next" onClick={() => handleDirectionClick()} disabled={initiativeItems.length === 0}>
                  <SkipNextRounded />
                </IconButton>
              )}
            </>
          }
        />
        <Box sx={{ overflowY: "auto" }}>
          <HeightMonitor 
            onChange={(height) => {
              let calculatedHeight = 66 + Math.max(64, height) + (advancedControls ? 56 : 0);
              OBR.action.setHeight(calculatedHeight);
            }}
          >
            <List>
              {sortedInitiativeItems.map((item) => (
                <InitiativeListItem
                  key={item.id}
                  item={item}
                  darkMode={themeIsDark}
                  onCountChange={(newCount) => handleInitiativeCountChange(item.id, newCount)}
                  showHidden={role === "GM"}
                  selected={selection.includes(item.id)}
                  role={role}
                />
              ))}
            </List>
          </HeightMonitor>
        </Box>
        {advancedControls && (
          <Box sx={{ p: 1, display: "flex", justifyContent: "space-evenly", gap: 1 }}>
            <Box sx={{ outline: 1, outlineStyle: "solid", outlineColor: themeIsDark ? "rgba(255,255,255,0.1)" : "rgba(0, 0, 0, 0.12)", m: 0, borderRadius: 9999, display: "inline-flex" }}>
              <IconButton 
                aria-label="previous" 
                onClick={() => handleDirectionClick(false)} 
                disabled={role === "PLAYER" || initiativeItems.length === 0}
              >
                <SkipPreviousRoundedIcon />
              </IconButton>
              {displayRound && (
                <RoundControl 
                  playerRole={role} 
                  roundCount={roundCount} 
                  setRoundCount={setRoundCount} 
                  disableNotifications={disableNotifications} 
                  onResetInitiative={handleResetInitiative}
                />
              )}
              <IconButton 
                aria-label="next" 
                onClick={() => handleDirectionClick()} 
                disabled={role === "PLAYER" || initiativeItems.length === 0}
              >
                <SkipNextRounded />
              </IconButton>
            </Box>
          </Box>
        )}
      </Stack>
    </Box>
  );
}