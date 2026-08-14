import { labelItem, selectItem, panToItem, focusItem } from "../helpers/findItem";
import { useEffect, useState, useRef } from "react"; 

import Stack from "@mui/material/Stack";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";

import SkipPreviousRoundedIcon from "@mui/icons-material/SkipPreviousRounded";
import SkipNextRounded from "@mui/icons-material/SkipNextRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CloseIcon from "@mui/icons-material/Close";
import TipsAndUpdatesRoundedIcon from "@mui/icons-material/TipsAndUpdatesRounded";

import OBR, { isImage, Item, Metadata } from "@owlbear-rodeo/sdk";

import { InitiativeItem } from "../components/InitiativeItem";
import { InitiativeListItem } from "./InitiativeListItem";
import { getPluginId } from "../helpers/getPluginId";
import { InitiativeHeader } from "../components/InitiativeHeader";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, sortList, useOrder } from "./sceneOrder";
import { Icon, useTheme } from "@mui/material";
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
import { dndTips } from "../helpers/dndTips";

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

  // 【小提示控制】預設玩家開啟，且隨機抽選預設提示 index
  const [showTips, setShowTips] = useState(role === "PLAYER");
  const [tipIndex, setTipIndex] = useState(Math.floor(Math.random() * dndTips.length));

  const selection = useSelection();
  const prevItemsStringRef = useRef<string>("");

  // 點擊提示按鈕或關閉時，順帶解鎖音效播放權限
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
    if (initiativeItems.length > 1) {
      const index = sorted.findIndex((initiative) => initiative.active);
      const lastItem = index >= sorted.length - 1;
      if (lastItem) {
        const newRoundCount = roundCount + 1;
        updateRoundCount(newRoundCount, setRoundCount);
        broadcastRoundChangeEventMessage(newRoundCount);
      }
    }
    const nextIndex = 0;
    const now = Date.now();
    setInitiativeItems(
      sorted.map((item, index) => {
        const active = index === 0;
        if (selectActiveItem === 1 && active && role === "GM") selectItem(item.id);
        if (selectActiveItem === 2 && active) labelItem(item.id);
        return {
          ...item,
          active,
        };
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
          }
        }
      },
    );
  }

  function handleDirectionClick(next = true) {
    if (role === "PLAYER") return;
    const sorted = sortFromOrder(initiativeItems, order);
    let newIndex = sorted.findIndex((initiative) => initiative.active) + (next ? 1 : -1);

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
      } else {
        broadcastRoundChangeEventMessage(null);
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

  const order = useOrder();
  const sortedInitiativeItems = sortFromOrder(initiativeItems, order);
  const themeIsDark = useTheme().palette.mode === "dark";

  return (
    <Box sx={{ position: "relative", height: "100vh" }}>
      <Stack height="100%">
        <InitiativeHeader
          subtitle={initiativeItems.length === 0 ? "選擇一個角色以開始先攻" : undefined}
          action={
            <>
              {/* 【小提示按鈕】所有身份皆可開啟 */}
              <IconButton onClick={() => { unlockAudio(); setShowTips(true); }}>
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
              // 基礎高度計算
              let calculatedHeight = 66 + Math.max(64, height) + (advancedControls ? 56 : 0);
              
              // 【新增】如果正在顯示提示窗，強制給予至少 300px 的高度，避免破圖
              if (showTips && calculatedHeight < 300) {
                calculatedHeight = 300;
              }
              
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

      {/* 【小提示遮罩與左右切換選單】 */}
      {showTips && (
        <Box
          sx={{
            position: "absolute",
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: "rgba(0,0,0,0.65)",
            backdropFilter: "blur(3px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
          }}
        >
          <Paper 
            sx={{ 
              p: 2.5, 
              textAlign: "center", 
              borderRadius: 3, 
              width: "100%",
              minHeight: "220px", // 【新增】防止內部內容被壓扁
              backgroundColor: themeIsDark ? "#2C2C2C" : "#FFFFFF",
              boxShadow: 6,
              display: "flex",
              flexDirection: "column",
              gap: 1.5
            }}
          >
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
                冒險小提示 ({tipIndex + 1}/{dndTips.length})
              </Typography>
              <IconButton size="small" onClick={() => { unlockAudio(); setShowTips(false); }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>

            <Box sx={{ minHeight: "80px", display: "flex", alignItems: "center", justifyContent: "center", px: 1 }}>
              <Typography variant="body2" sx={{ opacity: 0.9, lineHeight: 1.6 }}>
                {dndTips[tipIndex]}
              </Typography>
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <IconButton 
                onClick={() => {
                  unlockAudio();
                  // 隨機抽取一個與當前不同的新提示
                  setTipIndex((prev) => {
                    let newTip;
                    do {
                      newTip = Math.floor(Math.random() * dndTips.length);
                    } while (newTip === prev);
                    return newTip;
                  });
                }}
              >
                <ChevronLeftRoundedIcon />
              </IconButton>
              
              <Button 
                variant="outlined" 
                size="small"
                onClick={() => { unlockAudio(); setShowTips(false); }} 
                sx={{ borderRadius: 999 }}
              >
                返回
              </Button>

              <IconButton 
                onClick={() => {
                  unlockAudio();
                  // 隨機抽取一個與當前不同的新提示
                  setTipIndex((prev) => {
                    let newTip;
                    do {
                      newTip = Math.floor(Math.random() * dndTips.length);
                    } while (newTip === prev);
                    return newTip;
                  });
                }}
              >
                <ChevronRightRoundedIcon />
              </IconButton>
            </Box>
          </Paper>
        </Box>
      )}
    </Box>
  );
}