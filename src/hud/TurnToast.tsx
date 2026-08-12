// src/hud/TurnToast.tsx
import { useEffect, useState } from "react";
import OBR, { isImage } from "@owlbear-rodeo/sdk";
import { Box, Avatar, Typography } from "@mui/material";
import DoubleArrowRoundedIcon from '@mui/icons-material/DoubleArrowRounded';

import { getPluginId } from "../helpers/getPluginId";
import { isPlainObject } from "../helpers/isPlainObject";
import { sortFromOrder, useOrder } from "../classicInitiative/sceneOrder";

function isMetadata(metadata: unknown): metadata is { count: string; active: boolean } {
  return isPlainObject(metadata) && typeof metadata.count === "string" && typeof metadata.active === "boolean";
}

// ❌ 刪除這裡的 turnAudio

export function TurnToast() {
  const [initiativeItems, setInitiativeItems] = useState<any[]>([]);
  const order = useOrder();

  useEffect(() => {
    // ❌ 刪除 turnAudio.play()，交給 InitiativeTracker 統一播放

    const fetchItems = async () => {
      const items = await OBR.scene.items.getItems();
      const list: any[] = [];
      for (const item of items) {
        if (isImage(item)) {
          const metadata = item.metadata[getPluginId("metadata")];
          if (isMetadata(metadata)) {
            list.push({
              id: item.id,
              count: metadata.count,
              url: item.image.url,
              name: item.text.plainText || item.name,
              active: metadata.active,
            });
          }
        }
      }
      setInitiativeItems(list);
    };
    fetchItems();
  }, []);

  const sortedItems = sortFromOrder(initiativeItems, order);
  const activeIndex = sortedItems.findIndex(i => i.active);

  if (activeIndex === -1 || sortedItems.length === 0) return null;

  const currentItem = sortedItems[activeIndex];
  const nextItem = sortedItems.length > 1 ? sortedItems[(activeIndex + 1) % sortedItems.length] : null;
  const nextNextItem = sortedItems.length > 2 ? sortedItems[(activeIndex + 2) % sortedItems.length] : null;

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
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, borderBottom: nextItem ? "1px solid rgba(255,255,255,0.1)" : "none", pb: nextItem ? 0.6 : 0, mb: nextItem ? 0.6 : 0 }}>
        <Avatar src={currentItem.url} sx={{ width: 36, height: 36, border: "2px solid #90caf9" }} />
        <Box sx={{ flex: 1, overflow: "hidden" }}>
          <Typography sx={{ fontSize: "10px", color: "#90caf9", fontWeight: "bold" }}>當前回合</Typography>
          <Typography sx={{ fontSize: "15px", fontWeight: "bold", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{currentItem.name}</Typography>
        </Box>
      </Box>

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