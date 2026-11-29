import { useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Box, Stack, Typography, Button } from "@mui/material";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import {
  THEATER_RETURN_BAR_ID,
  sendSlideshowBroadcast,
} from "../helpers/slideshowStore";
import { playClickSound } from "../helpers/sound";

export function TheaterReturnBar() {
  const [returning, setReturning] = useState(false);

  const handleReturnToTheater = async () => {
    if (returning) return;
    playClickSound();
    setReturning(true);
    try {
      const playerId = await OBR.player.getId();
      await sendSlideshowBroadcast({
        type: "THEATER_PLAYER_RETURN",
        playerId,
      });
      OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
    } catch {
      setReturning(false);
    }
  };

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        px: 2,
        bgcolor: "#1e2235",
        border: "1px solid rgba(187,153,255,0.55)",
        borderRadius: 3,
        color: "#f8fafc",
        boxShadow: "0 10px 28px rgba(0,0,0,0.65)",
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
        <TheatersRoundedIcon sx={{ color: "#bb99ff", fontSize: 18, flexShrink: 0 }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 12, fontWeight: 900, color: "#e9d5ff" }} noWrap>
            劇情過場暫離中
          </Typography>
          <Typography sx={{ fontSize: 10.5, color: "rgba(255,255,255,0.62)" }} noWrap>
            擲骰或檢視角色卡完成後可立即返回
          </Typography>
        </Box>
      </Stack>

      <Button
        size="small"
        disabled={returning}
        onClick={handleReturnToTheater}
        sx={{
          ml: 1.5,
          px: 1.75,
          py: 0.45,
          borderRadius: 99,
          fontSize: 11.5,
          fontWeight: 900,
          whiteSpace: "nowrap",
          flexShrink: 0,
          bgcolor: "#bb99ff",
          color: "#0f172a",
          "&:hover": { bgcolor: "#c9adff" },
        }}
      >
        {returning ? "返回中..." : "返回過場"}
      </Button>
    </Box>
  );
}