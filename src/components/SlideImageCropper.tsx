import React, { useRef, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import ZoomInRoundedIcon from "@mui/icons-material/ZoomInRounded";
import { SlideCrop, DEFAULT_SLIDE_CROP } from "../helpers/slideshowStore";

export function SlideImageCropper({
  src,
  crop,
  onChange,
  height = 135,
  fit = "cover",
}: {
  src: string;
  crop?: SlideCrop;
  onChange: (next: SlideCrop) => void;
  height?: number;
  fit?: "cover" | "contain";
}) {
  const safeCrop: SlideCrop = {
    x: typeof crop?.x === "number" ? crop.x : DEFAULT_SLIDE_CROP.x,
    y: typeof crop?.y === "number" ? crop.y : DEFAULT_SLIDE_CROP.y,
    scale: typeof crop?.scale === "number" ? crop.scale : DEFAULT_SLIDE_CROP.scale,
  };

  const frameRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: safeCrop.x,
      startY: safeCrop.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    const sensitivity = 100 / Math.max(1, safeCrop.scale * 0.8);

    const nextX = clamp(
      Number((dragStartRef.current.startX - (dx / rect.width) * sensitivity).toFixed(1)),
      0,
      100
    );
    const nextY = clamp(
      Number((dragStartRef.current.startY - (dy / rect.height) * sensitivity).toFixed(1)),
      0,
      100
    );

    onChange({ ...safeCrop, x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    const nextScale = clamp(Number((safeCrop.scale + delta).toFixed(2)), 0.6, 3);
    onChange({ ...safeCrop, scale: nextScale });
  };

  return (
    <Stack spacing={0.75}>
      <Box
        ref={frameRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        sx={{
          width: "100%",
          height,
          borderRadius: 2,
          bgcolor: "rgba(0,0,0,0.45)",
          border: "1px solid rgba(255,255,255,0.12)",
          position: "relative",
          overflow: "hidden",
          userSelect: "none",
          touchAction: "none",
          cursor: dragging ? "grabbing" : "grab",
        }}
      >
        <img
          src={src}
          alt="構圖預覽"
          draggable={false}
          style={{
            width: "100%",
            height: "100%",
            objectFit: fit,
            objectPosition: `${safeCrop.x}% ${safeCrop.y}%`,
            transform: `scale(${safeCrop.scale})`,
            transformOrigin: `${safeCrop.x}% ${safeCrop.y}%`,
            pointerEvents: "none",
          }}
        />
        <Box
          sx={{
            position: "absolute",
            bottom: 6,
            left: 8,
            px: 1,
            py: 0.2,
            borderRadius: 99,
            bgcolor: "rgba(0,0,0,0.68)",
            pointerEvents: "none",
          }}
        >
          <Typography sx={{ fontSize: 10, fontWeight: "bold", color: "rgba(255,255,255,0.8)" }}>
            拖曳位移・滾輪縮放
          </Typography>
        </Box>
      </Box>

      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{ px: 1.25, py: 0.4, borderRadius: 99, bgcolor: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.08)" }}
      >
        <ZoomInRoundedIcon sx={{ fontSize: 15, color: "rgba(255,255,255,0.55)" }} />
        <input
          type="range"
          min="0.6"
          max="3"
          step="0.05"
          value={safeCrop.scale}
          onChange={(e) => onChange({ ...safeCrop, scale: parseFloat(e.target.value) })}
          className="flex-1 accent-[#bb99ff] cursor-pointer h-1"
        />
        <Typography sx={{ fontSize: 10, fontFamily: "monospace", fontWeight: "bold", color: "#cbd5e1", width: 34, textAlign: "right" }}>
          {Math.round(safeCrop.scale * 100)}%
        </Typography>
        <IconButton
          size="small"
          onClick={() => onChange({ ...DEFAULT_SLIDE_CROP })}
          sx={{ p: 0.25, color: "rgba(255,255,255,0.55)", "&:hover": { color: "white" } }}
        >
          <RestartAltRoundedIcon sx={{ fontSize: 15 }} />
        </IconButton>
      </Stack>
    </Stack>
  );
}