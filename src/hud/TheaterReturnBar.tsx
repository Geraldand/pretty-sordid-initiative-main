import { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Box, Stack, Typography, Button, useTheme } from "@mui/material";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import {
  THEATER_RETURN_BAR_ID,
  MAP_THEATER_MODAL_ID,
  SLIDESHOW_MODAL_ID,
  sendSlideshowBroadcast,
  parseLiveTheaterBeacon,
  openDirectorStudioModal,
} from "../helpers/slideshowStore";
import { playClickSound } from "../helpers/sound";

export function TheaterReturnBar() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const params = new URLSearchParams(window.location.search);
  const queryRole = params.get("role");
  const queryMode = params.get("mode");

  const [isGM, setIsGM] = useState<boolean>(queryRole === "gm");
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    let mounted = true;
    OBR.player
      .getRole()
      .then((role) => {
        if (mounted) setIsGM(role === "GM");
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleReturnToTheater = async () => {
    if (returning) return;
    playClickSound();
    setReturning(true);
    try {
      if (isGM) {
        let mode = queryMode;
        if (mode !== "map" && mode !== "slideshow") {
          const roomMeta = await OBR.room.getMetadata();
          mode = parseLiveTheaterBeacon(roomMeta)?.mode || "map";
        }
        if (mode === "slideshow") {
          await openDirectorStudioModal(SLIDESHOW_MODAL_ID, "slideshow=true&mode=live");
        } else {
          await openDirectorStudioModal(MAP_THEATER_MODAL_ID, "maptheater=true");
        }
        OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      } else {
        const playerId = await OBR.player.getId();
        await sendSlideshowBroadcast({
          type: "THEATER_PLAYER_RETURN",
          playerId,
        });
        OBR.popover.close(THEATER_RETURN_BAR_ID).catch(() => {});
      }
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
        bgcolor: isDark ? "#1e2235" : theme.palette.background.paper,
        border: `1px solid ${isDark ? "rgba(187,153,255,0.55)" : theme.palette.primary.main}`,
        borderRadius: 3,
        color: theme.palette.text.primary,
        boxShadow: isDark ? "0 10px 28px rgba(0,0,0,0.65)" : "0 8px 24px rgba(15,23,42,0.18)",
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
        <TheatersRoundedIcon
          sx={{ color: isDark ? "#bb99ff" : theme.palette.primary.main, fontSize: 18, flexShrink: 0 }}
        />
        <Box sx={{ minWidth: 0 }}>
          <Typography
            sx={{
              fontSize: 12,
              fontWeight: 900,
              color: isDark ? "#e9d5ff" : theme.palette.text.primary,
            }}
            noWrap
          >
            劇情暫離中
          </Typography>
          <Typography
            sx={{
              fontSize: 10.5,
              color: isDark ? "rgba(255,255,255,0.62)" : theme.palette.text.secondary,
            }}
            noWrap
          >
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
          bgcolor: isDark ? "#bb99ff" : theme.palette.primary.main,
          color: isDark ? "#0f172a" : "#ffffff",
          "&:hover": { bgcolor: isDark ? "#c9adff" : theme.palette.primary.dark },
        }}
      >
        {returning ? "返回中..." : "返回過場"}
      </Button>
    </Box>
  );
}