// src/classicInitiative/InitiativeListItem.tsx
import Tooltip from "@mui/material/Tooltip";
import Stack from "@mui/material/Stack";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ListItem from "@mui/material/ListItem";
import Input from "@mui/material/Input";
import CloseIcon from "@mui/icons-material/Close";
import OBR from "@owlbear-rodeo/sdk";
import { InitiativeItem } from "../components/InitiativeItem";
import { IconButton, Typography } from "@mui/material";
import { Box } from "@mui/system";
import { useState } from "react";
import { getPluginId } from "../helpers/getPluginId";
import TokenImage from "../components/TokenImage";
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
      await panToItem(item.id);
      OBR.player.select([item.id]).catch(() => {});
    }
  };

  const hasConcentration = item.statuses?.some(s => s.name === "專注");

  return (
    <ListItem
      key={item.id}
      secondaryAction={
        <Stack direction="row" alignItems="center" spacing={0.5}>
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
          <Tooltip
            title={
              item.statuses && item.statuses.length > 0 ? (
                <Stack spacing={0.5} sx={{ p: 0.5 }}>
                  {item.statuses.map(s => (
                    <Typography key={s.name} variant="caption">
                      {s.name} ({s.duration === -1 ? "無限" : `${s.duration} 回合`})
                    </Typography>
                  ))}
                </Stack>
              ) : "狀態"
            }
          >
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                OBR.popover.open({
                  id: getPluginId("status-settings"),
                  url: `/src/status/status.html?id=${item.id}`,
                  height: 450,
                  width: 320,
                });
              }}
            >
              <ChevronRightRoundedIcon fontSize="small" sx={{ opacity: 0.6 }} />
            </IconButton>
          </Tooltip>
        </Stack>
      }
      divider
      selected={item.active}
      className={hasConcentration ? "concentration-effect" : ""}
      sx={{
        padding: "4px 8px",
        pr: "64px",
      }}
      onDoubleClick={() => focusItem(item.id)}
    >
      <Box
        component={"div"}
        className={cn("flex items-center gap-3 w-full overflow-hidden", {
          "opacity-50": !item.visible && showHidden,
        })}
      >
        <IconButton
          sx={{
            paddingX: 0,
            paddingY: 0,
            height: 32,
            width: 32,
            flexShrink: 0
          }}
          onClick={async (e) => {
            e.stopPropagation();
            if (role === "GM") {
              removeFromInitiative(item.id, item.active);
            } else {
              await panToItem(item.id);
              OBR.player.select([item.id]).catch(() => {});
            }
          }}
          tabIndex={-1}
        >
          <div className="group relative grid place-items-center cursor-pointer w-full h-full">
            <div className={cn("col-start-1 row-start-1 transition-opacity", role === "GM" && "group-hover:opacity-10")}>
              <TokenImage src={item.url} outline={selected} />
            </div>
            {role === "GM" && (
              <CloseIcon
                className="col-start-1 row-start-1 opacity-0 group-hover:opacity-100 absolute"
                sx={{ height: 20, width: 20 }}
              />
            )}
          </div>
        </IconButton>
        
        <Typography
          variant="body2"
          onClick={handleTurnSwitchOrPan}
          sx={{
            cursor: "pointer",
            fontWeight: item.active ? "bold" : "normal",
            fontSize: "15px",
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