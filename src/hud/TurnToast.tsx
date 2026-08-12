import { useEffect, useState, useRef } from "react";
import OBR, { isImage, Item } from "@owlbear-rodeo/sdk";
import { Box, Avatar, Typography } from "@mui/material";
import DoubleArrowRoundedIcon from '@mui/icons-material/DoubleArrowRounded';

import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, useOrder } from "../classicInitiative/sceneOrder";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return isPlainObject(metadata) && typeof metadata.count === "string" && typeof metadata.active === "boolean";
}

const turnAudio = new Audio('/turn.mp3');
turnAudio.volume = 0.05;

export function TurnToast() {
  const [initiativeItems, setInitiativeItems] = useState<any[]>([]);
  const order = useOrder();

  // 【新增】用來防止音效重複，以及記錄當前玩家身分 (GM 或 PLAYER)
  const lastActiveIdRef = useRef<string | null>(null);
  const lastPlayTimeRef = useRef<number>(0);
  const roleRef = useRef<"GM" | "PLAYER">("PLAYER");

  // 【新增】一載入就取得身分，並持續監聽身分變化
  useEffect(() => {
    OBR.player.getRole().then((role) => { roleRef.current = role; });
    return OBR.player.onChange((player) => { roleRef.current = player.role; });
  }, []);

  useEffect(() => {
    const handleItemsChange = async (items: Item[]) => {
      const list: any[] = [];
      let currentActiveItem: Item | null = null;

      for (const item of items) {
        if (isImage(item)) {
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            // 【修正】這裡要加入 position，這樣等一下視角才知道要飛去哪裡
            list.push({
              id: item.id,
              count: metadata.count,
              url: item.image.url,
              name: item.text.plainText || item.name,
              active: metadata.active,
              position: item.position, 
            });

            if (metadata.active) {
              currentActiveItem = item;
            }
          }
        }
      }
      setInitiativeItems(list);

      // --- 核心邏輯：切換回合的特效與選取 ---
      if (currentActiveItem) {
        const now = Date.now();
        // 確保真的換人了，且距離上次發動超過 0.5 秒
        if (
          lastActiveIdRef.current !== null &&
          lastActiveIdRef.current !== currentActiveItem.id &&
          now - lastPlayTimeRef.current > 500
        ) {
          lastPlayTimeRef.current = now;

          // 1. 播放音效 (所有人)
          turnAudio.currentTime = 0;
          turnAudio.play().catch(() => console.log("等待玩家點擊介面解鎖音效"));

          // 2. 移動視角到 Token 身上 (所有人)
          OBR.viewport.animateTo({ scale: 1.5, center: currentActiveItem.position });

          // 3. 【關鍵】只有身分為 GM 的人，才會觸發選取外框！
          if (roleRef.current === "GM") {
            OBR.player.select([currentActiveItem.id]);
          }
        }
        lastActiveIdRef.current = currentActiveItem.id;
      }
    };

    // 第一次載入時抓取資料
    OBR.scene.items.getItems().then(handleItemsChange);
    
    // 【關鍵】加入 onChange 監聽器，這樣玩家的電腦才會隨時跟著 GM 同步更新名單與視角
    return OBR.scene.items.onChange(handleItemsChange);
  }, []);

  const sortedItems = sortFromOrder(initiativeItems, order);
  const activeIndex = sortedItems.findIndex(i => i.active);

  if (activeIndex === -1 || sortedItems.length === 0) return null;

  const currentItem = sortedItems[activeIndex];
  const nextItem = sortedItems.length > 1 ? sortedItems[(activeIndex + 1) % sortedItems.length] : null;
  const nextNextItem = sortedItems.length > 2 ? sortedItems[(activeIndex + 2) % sortedItems.length] : null;

  // 下方的 UI 完全保留你原本精美的設計
  return (
    <Box sx={{
      display: "flex", flexDirection: "column", justifyContent: "center",
      background: "#1c1c20", 
      color: "white", 
      width: "100%", 
      height: "100%", 
      p: 1.2, 
      boxSizing: "border-box",
      overflow: "hidden",
      border: "1px solid rgba(255,255,255,0.12)",
      borderRadius: "8px",
      scrollbarWidth: "none",
      "&::-webkit-scrollbar": { display: "none" }
    }}>
      {/* 👑 當前回合內容 */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, borderBottom: nextItem ? "1px solid rgba(255,255,255,0.1)" : "none", pb: nextItem ? 0.6 : 0, mb: nextItem ? 0.6 : 0 }}>
        <Avatar src={currentItem.url} sx={{ width: 36, height: 36, border: "2px solid #90caf9" }} />
        <Box sx={{ flex: 1, overflow: "hidden" }}>
          <Typography sx={{ fontSize: "10px", color: "#90caf9", fontWeight: "bold" }}>當前回合</Typography>
          <Typography sx={{ fontSize: "15px", fontWeight: "bold", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{currentItem.name}</Typography>
        </Box>
      </Box>

      {/* ⏭️ 下一回合預告 */}
      {nextItem && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, opacity: 0.85 }}>
          <Typography sx={{ fontSize: "10px", fontWeight: "bold", minWidth: "34px" }}>下一位</Typography>
          <Avatar src={nextItem.url} sx={{ width: 18, height: 18 }} />
          <Typography sx={{ fontSize: "11px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "70px" }}>{nextItem.name}</Typography>

          {nextNextItem && (
            <>
              <DoubleArrowRoundedIcon sx={{ fontSize: "11px", opacity: 0.5, ml: 0.2 }} />
              <Avatar src={nextNextItem.url} sx={{ width: 18, height: 18, ml: 0.2 }} />
            </>
          )}
        </Box>
      )}
    </Box>
  );
}