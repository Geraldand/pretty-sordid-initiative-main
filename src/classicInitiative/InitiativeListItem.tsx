import ListItem from "@mui/material/ListItem";
import Input from "@mui/material/Input";
import ListItemIcon from "@mui/material/ListItemIcon";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityOffRounded from "@mui/icons-material/VisibilityOffRounded";
import OBR from "@owlbear-rodeo/sdk";
import { InitiativeItem } from "../components/InitiativeItem";
import { IconButton, Typography } from "@mui/material";
import { Box } from "@mui/system";
import { useState } from "react";
import { getPluginId } from "../helpers/getPluginId";
import TokenImage from "../components/TokenImage";
// 加入 panToItem
import { focusItem, removeLabel, panToItem } from "../helpers/findItem";
import { cn } from "../helpers/utils";

type InitiativeListItemProps = {
  item: InitiativeItem;
  onCountChange: (count: string) => void;
  showHidden: boolean;
  darkMode: boolean;
  selected: boolean;
  role: "PLAYER" | "GM"; 
};

export function InitiativeListItem({
  item,
  onCountChange,
  showHidden,
  darkMode,
  selected,
  role,
}: InitiativeListItemProps) {
  const [inputHasFocus, setInputHasFocus] = useState(false);
  const [inputHasHover, setInputHasHover] = useState(false);

  if (!item.visible && !showHidden) {
    return null;
  }

  const handleFocus = (target: HTMLInputElement) => {
    target.select();
  };

  const handleTurnSwitchOrPan = async () => {
    if (role === "GM") {
      const items = await OBR.scene.items.getItems();
      const pluginId = getPluginId("metadata");
      const updates = items.filter(i => i.metadata[pluginId]);
      await OBR.scene.items.updateItems(updates, (itemsToUpdate) => {
        for (const i of itemsToUpdate) {
          const meta = i.metadata[pluginId] as any;
          if (meta) {
            meta.active = (i.id === item.id);
            if (i.id === item.id) meta.lastActiveTime = Date.now();
          }
        }
      });
    } else {
      // 玩家點擊名稱時，移動視角並選取該角色
      await panToItem(item.id);
      OBR.player.select([item.id]).catch(() => {});
    }
  };

  return (
    <ListItem
      key={item.id}
      secondaryAction={
        <Input
          disableUnderline
          disabled={role === "PLAYER"}
          sx={{ width: 40 }}
          onFocus={(evt) => {
            setInputHasFocus(true);
            handleFocus(evt.target as HTMLInputElement);
          }}
          onBlur={(e) => {
            setInputHasFocus(false);
            if (e.target.value.trim() === "") {
              onCountChange("0");
            }
          }}
          onMouseEnter={() => setInputHasHover(true)}
          onMouseLeave={() => setInputHasHover(false)}
          inputProps={{
            sx: {
              textAlign: "center",
              pt: "2px",
              fontSize: "14px",
            },
            style: {
              borderRadius: 6,
              backgroundColor: inputHasFocus
                ? darkMode
                  ? "rgba(0,0,0,0.4)"
                  : "rgba(255,255,255,0.24)"
                : inputHasHover
                  ? darkMode
                    ? "rgba(0,0,0,0.15)"
                    : "rgba(255,255,255,0.12)"
                  : "rgba(0,0,0,0)",
              transition: ".1s",
            },
          }}
          value={item.count}
          onChange={(e) => {
            const newCount = e.target.value;
            onCountChange(newCount);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        />
      }
      divider
      selected={item.active}
      sx={{
        padding: "4px 8px",
        pr: "48px",
      }}
      onDoubleClick={() => focusItem(item.id)}
    >
      <Box
        component={"div"}
        className={cn("grid grid-cols-[24px_1fr] items-center gap-2", {
          "grid-cols-[24px_20px_1fr]": !item.visible && showHidden,
        })}
      >
        <IconButton
          sx={{ 
            paddingX: 0, 
            paddingY: 0, 
            height: 24, 
            width: 24,
            // 降低懸停時的濾鏡顏色
            "&:hover": { backgroundColor: "rgba(255, 255, 255, 0.05)" }
          }}
          onClick={async (e) => {
             e.stopPropagation();
             if (role === "GM") {
               removeFromInitiative(item.id, item.active);
             } else {
               // 玩家點擊頭像時，移動視角並選取該角色
               await panToItem(item.id);
               OBR.player.select([item.id]).catch(() => {});
             }
          }}
          tabIndex={-1}
        >
          <div className="group grid place-items-center cursor-pointer">
            {/* 僅對 GM 保留完全透明的效果，玩家則保留頭像可見度 */}
            <div className={cn("col-start-1 row-start-1 transition-opacity", role === "GM" && "group-hover:opacity-10")}>
              <TokenImage src={item.url} outline={selected} />
            </div>
            {role === "GM" && (
              <CloseIcon
                className="col-start-1 row-start-1 opacity-0 group-hover:opacity-100"
                sx={{ height: 20, width: 20 }}
              />
            )}
          </div>
        </IconButton>

        {!item.visible && showHidden && (
          <ListItemIcon sx={{ minWidth: "20px", opacity: "0.5" }}>
            <VisibilityOffRounded sx={{ fontSize: 16 }} />
          </ListItemIcon>
        )}

        <Typography
          variant="body2"
          onClick={handleTurnSwitchOrPan}
          sx={{
            cursor: "pointer",
            fontWeight: item.active ? "bold" : "normal",
            fontSize: "14px",
            color: !item.visible && showHidden ? "text.disabled" : "text.primary",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            transition: "color 0.2s",
            "&:hover": { color: "#90caf9" }
          }}
        >
          {item.name}
        </Typography>
      </Box>
    </ListItem>
  );
}

function removeFromInitiative(itemId: string, isActive: boolean) {
  OBR.scene.items.getItems([itemId]).then((items) => {
    OBR.scene.items.updateItems(items, (items) => {
      for (const item of items) {
        delete item.metadata[getPluginId("metadata")];
      }
    });
  });
  if (isActive) {
    removeLabel();
  }
}