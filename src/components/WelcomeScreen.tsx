import { useEffect, useRef } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Box, Button, Chip, Stack, Typography, useTheme } from "@mui/material";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import ExploreRoundedIcon from "@mui/icons-material/ExploreRounded";
import TheatersRoundedIcon from "@mui/icons-material/TheatersRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import BackupRoundedIcon from "@mui/icons-material/BackupRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";

interface WelcomeScreenProps {
  role: "GM" | "PLAYER";
  onStart: () => void;
}

interface FeatureItem {
  title: string;
  desc: string;
  accent: string;
  icon: React.ReactNode;
}

export function WelcomeScreen({ role, onStart }: WelcomeScreenProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const isGM = role === "GM";
  const contentRef = useRef<HTMLDivElement | null>(null);

  // Sync popover height tightly to rendered content so no blank gap appears
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const syncHeight = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height);
      if (measured > 0) {
        const clamped = Math.max(300, Math.min(540, measured));
        OBR.action.setHeight(clamped).catch(() => {});
      }
    };

    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [role]);

  const features: FeatureItem[] = isGM
    ? [
        {
          title: "戰鬥先攻",
          desc: "批次擲骰、拖曳調序、事件與復原。",
          accent: "#bb99ff",
          icon: <ShieldRoundedIcon sx={{ fontSize: 16 }} />,
        },
        {
          title: "探索與休整",
          desc: "時間推進、環境規則與短長休。",
          accent: "#34d399",
          icon: <ExploreRoundedIcon sx={{ fontSize: 16 }} />,
        },
        {
          title: "劇情與劇場",
          desc: "廣播過場，幻燈片劇情。",
          accent: "#38bdf8",
          icon: <TheatersRoundedIcon sx={{ fontSize: 16 }} />,
        },
        {
          title: "備份中心",
          desc: "匯出還原自訂狀態、幻燈片與過場劇本。",
          accent: "#fbbf24",
          icon: <BackupRoundedIcon sx={{ fontSize: 16 }} />,
        },
      ]
    : [
        {
          title: "戰鬥先攻與提醒",
          desc: "綁定角色接收個人回合提醒，掌握行動順位。",
          accent: "#bb99ff",
          icon: <NotificationsActiveRoundedIcon sx={{ fontSize: 16 }} />,
        },
        {
          title: "狀態與環境",
          desc: "即時檢視增益減益、剩餘輪數與場景規則。",
          accent: "#fbbf24",
          icon: <AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />,
        },
        {
          title: "探索時間與休整",
          desc: "查看日數時段與計時器，安排休整時長。",
          accent: "#34d399",
          icon: <ExploreRoundedIcon sx={{ fontSize: 16 }} />,
        },
        {
          title: "劇情與地圖過場",
          desc: "觀賞劇情幻燈片、地圖運鏡與角色對話。",
          accent: "#38bdf8",
          icon: <TheatersRoundedIcon sx={{ fontSize: 16 }} />,
        },
      ];

  const bgMain = isDark
    ? "linear-gradient(165deg, #1b1f33 0%, #141726 100%)"
    : "linear-gradient(165deg, #f8fafc 0%, #eef2f7 100%)";
  const cardBg = isDark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.88)";
  const borderCol = isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.1)";
  const textMain = isDark ? "#f8fafc" : "#0f172a";
  const textMuted = isDark ? "rgba(255,255,255,0.62)" : "rgba(15,23,42,0.64)";

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: bgMain,
        color: textMain,
        overflow: "hidden",
      }}
    >
      <Stack ref={contentRef} spacing={1.25} sx={{ px: 1.75, py: 1.65 }}>
        {/* Compact horizontal header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: 2.25,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: "rgba(187,153,255,0.18)",
                border: "1px solid rgba(187,153,255,0.45)",
                color: "#bb99ff",
                flexShrink: 0,
              }}
            >
              <ShieldRoundedIcon sx={{ fontSize: 19 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 900, lineHeight: 1.2 }} noWrap>
                先攻與探索！
              </Typography>
              <Typography sx={{ fontSize: 10, color: textMuted, mt: 0.15 }} noWrap>
                戰鬥・探索・劇情
              </Typography>
            </Box>
          </Stack>

          <Chip
            size="small"
            label={isGM ? "你現在是...DM" : "你現在是...玩家"}
            sx={{
              height: 21,
              fontSize: 10,
              fontWeight: 900,
              flexShrink: 0,
              bgcolor: isGM ? "rgba(187,153,255,0.2)" : "rgba(56,189,248,0.18)",
              color: isGM ? (isDark ? "#d8b4fe" : "#6d28d9") : isDark ? "#7dd3fc" : "#0369a1",
              border: `1px solid ${isGM ? "rgba(187,153,255,0.45)" : "rgba(56,189,248,0.4)"}`,
            }}
          />
        </Stack>

        {/* Compact feature cards */}
        <Stack spacing={0.7}>
          {features.map((feat) => (
            <Box
              key={feat.title}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                px: 1.1,
                py: 0.8,
                borderRadius: 2.25,
                bgcolor: cardBg,
                border: `1px solid ${borderCol}`,
              }}
            >
              <Box
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: 1.75,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: `${feat.accent}20`,
                  color: feat.accent,
                  flexShrink: 0,
                }}
              >
                {feat.icon}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 900, lineHeight: 1.25 }}>
                  {feat.title}
                </Typography>
                <Typography sx={{ fontSize: 10.5, color: textMuted, lineHeight: 1.35, mt: 0.15 }}>
                  {feat.desc}
                </Typography>
              </Box>
            </Box>
          ))}
        </Stack>

        {/* Clean start CTA that silently unlocks audio on click */}
        <Button
          fullWidth
          size="small"
          onClick={onStart}
          sx={{
            mt: 0.25,
            borderRadius: 99,
            py: 0.85,
            fontSize: 13,
            fontWeight: 900,
            bgcolor: "#bb99ff",
            color: "#0f172a",
            boxShadow: "0 6px 18px rgba(187,153,255,0.32)",
            "&:hover": { bgcolor: "#c9adff" },
          }}
        >
          開始使用
        </Button>
      </Stack>
    </Box>
  );
}