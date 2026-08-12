import { labelItem, selectItem, panToItem, focusItem } from "../helpers/findItem";
import { useEffect, useState, useRef } from "react"; // 【新增 useRef】

import Stack from "@mui/material/Stack";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import Box from "@mui/material/Box";

import SkipPreviousRoundedIcon from "@mui/icons-material/SkipPreviousRounded";
import SkipNextRounded from "@mui/icons-material/SkipNextRounded";
 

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
  
  // 【效能優化】用來儲存上一次的先攻陣列字串，避免 React 瘋狂重新渲染
  const prevItemsStringRef = useRef<string>("");

  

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

      // 效能優化：改用傳統 for 迴圈，速度比 for...of 快
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const metadata = item.metadata[pluginId];
        
        // 效能優化：提早過濾，先確認有沒有 metadata 再去判斷 isImage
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

      // 【效能優化核心】比對先攻列表是否真的有變動。若僅是 Token 移動座標，字串會完全相同，直接阻斷後續浪費資源的渲染。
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
          
          // 這裡不使用 await，讓它在背景執行，避免卡住 React 的 State 更新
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
    <Stack height="100vh">
      <InitiativeHeader
        subtitle={initiativeItems.length === 0 ? "選擇一個角色以開始先攻" : undefined}
        action={
          <>
            {role === "GM" && <SettingsButton></SettingsButton>}
            
            <IconButton onClick={handleSortClick}>
              <Icon>
                {sortAscending ? <SortAscendingIcon darkMode={themeIsDark} /> : <SortDescendingIcon darkMode={themeIsDark} />}
              </Icon>
            </IconButton>
            {!advancedControls && (
              <IconButton aria-label="next" onClick={() => handleDirectionClick()} disabled={initiativeItems.length === 0}>
                <SkipNextRounded />
              </IconButton>
            )}
          </>
        }
      />
      <Box sx={{ overflowY: "auto" }}>
        <HeightMonitor onChange={(height) => OBR.action.setHeight(66 + Math.max(64, height) + (advancedControls ? 56 : 0))}>
          <List>
            {sortedInitiativeItems.map((item) => (
              <InitiativeListItem
                key={item.id}
                item={item}
                darkMode={themeIsDark}
                onCountChange={(newCount) => handleInitiativeCountChange(item.id, newCount)}
                showHidden={role === "GM"}
                selected={selection.includes(item.id)}
              />
            ))}
          </List>
        </HeightMonitor>
      </Box>
      {advancedControls && (
        <Box sx={{ p: 1, display: "flex", justifyContent: "space-evenly", gap: 1 }}>
          <Box sx={{ outline: 1, outlineStyle: "solid", outlineColor: themeIsDark ? "rgba(255,255,255,0.1)" : "rgba(0, 0, 0, 0.12)", m: 0, borderRadius: 9999, display: "inline-flex" }}>
            <IconButton aria-label="previous" onClick={() => handleDirectionClick(false)} disabled={initiativeItems.length === 0}>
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
            <IconButton aria-label="next" onClick={() => handleDirectionClick()} disabled={initiativeItems.length === 0}>
              <SkipNextRounded />
            </IconButton>
          </Box>
        </Box>
      )}
    </Stack>
  );
}