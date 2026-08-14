import ListItem from "@mui/material/ListItem";
import Input from "@mui/material/Input";
import ListItemIcon from "@mui/material/ListItemIcon";
import CloseIcon from "@mui/icons-material/Close";

import VisibilityOffRounded from "@mui/icons-material/VisibilityOffRounded";

import OBR from "@owlbear-rodeo/sdk";

import { InitiativeItem } from "../components/InitiativeItem";
import { IconButton } from "@mui/material";
import { Box } from "@mui/system";
import { useState } from "react";
import { getPluginId } from "../helpers/getPluginId";
import TokenImage from "../components/TokenImage";
import { focusItem, removeLabel } from "../helpers/findItem";
import { cn } from "../helpers/utils";

type InitiativeListItemProps = {
  item: InitiativeItem;
  onCountChange: (count: string) => void;
  showHidden: boolean;
  darkMode: boolean;
  selected: boolean;
  role: "PLAYER" | "GM"; // 【新增】傳入角色類型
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

  return (
    <ListItem
      key={item.id}
      secondaryAction={
        <Input
          disableUnderline
          disabled={role === "PLAYER"} // 【權限限制】玩家禁止修改數值
          sx={{ width: 48 }}
          onFocus={(evt) => {
            setInputHasFocus(true);
            handleFocus(evt.target as HTMLInputElement);
          }}
          onBlur={() => setInputHasFocus(false)}
          onMouseEnter={() => setInputHasHover(true)}
          onMouseLeave={() => setInputHasHover(false)}
          inputProps={{
            sx: {
              textAlign: inputHasFocus ? "center" : "center",
              pt: "5px",
            },
            style: {
              borderRadius: 8,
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
        padding: 1,
        pl: "12px",
        pr: "64px",
      }}
      onDoubleClick={() => focusItem(item.id)}
    >
      <Box
        component={"div"}
        className={cn("grid grid-cols-[30px_1fr] items-center gap-2", {
          "grid-cols-[30px_20px_1fr]": !item.visible && showHidden,
        })}
      >
        <IconButton
          sx={{ paddingX: 0, paddingY: 0, height: 30, width: 30 }}
          // 【權限限制】玩家點擊無效，唯有 GM 可刪除
          onClick={() => role === "GM" && removeFromInitiative(item.id, item.active)}
          disabled={role === "PLAYER"}
          tabIndex={-1}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div className="group grid place-items-center">
            <div className="col-start-1 row-start-1 group-hover:opacity-0">
              <TokenImage src={item.url} outline={selected} />
            </div>
            {role === "GM" && (
              <CloseIcon
                className="col-start-1 row-start-1 opacity-0 group-hover:opacity-100"
                sx={{ height: 30, width: 30 }}
              />
            )}
          </div>
        </IconButton>

        {!item.visible && showHidden && (
          <ListItemIcon sx={{ minWidth: "20px", opacity: "0.5" }}>
            <VisibilityOffRounded fontSize="small" />
          </ListItemIcon>
        )}
        <Box
          component="div"
          sx={{
            color:
              !item.visible && showHidden ? "text.disabled" : "text.primary",
            pb: "2px",
          }}
        >
          {item.name}
        </Box>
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