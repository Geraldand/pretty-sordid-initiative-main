import { useEffect, useRef, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  RANDOM_PICK_CHANNEL,
  RANDOM_PICK_TOAST_ID,
  RandomPickCandidate,
  RandomPickPayload,
  readLatestRandomPick,
  storeLatestRandomPick,
} from "../helpers/randomPickerStore";
import { playRollSound, playSwitchSound } from "../helpers/sound";

// Smooth decelerating step intervals (ms) for slot/roulette feel (~2.4s total)
const ROLL_STEP_DELAYS = [
  65, 70, 75, 80, 85, 95, 105, 118, 132, 150, 175, 205, 245, 300, 380,
];

export function RandomPickToast() {
  const [payload, setPayload] = useState<RandomPickPayload | null>(() => readLatestRandomPick());
  const [phase, setPhase] = useState<"rolling" | "done">("rolling");
  const [highlightIdx, setHighlightIdx] = useState<number>(0);

  const timersRef = useRef<number[]>([]);
  const activeDrawIdRef = useRef<string>("");

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  // Listen for new draws via broadcast or localStorage update
  useEffect(() => {
    const onStorage = () => {
      const latest = readLatestRandomPick();
      if (latest && latest.drawId !== activeDrawIdRef.current) {
        setPayload(latest);
      }
    };
    window.addEventListener("storage", onStorage);

    const unsub = OBR.broadcast.onMessage(RANDOM_PICK_CHANNEL, (event) => {
      const msg = event.data as { type?: string; payload?: RandomPickPayload } | undefined;
      if (msg?.type === "RANDOM_PICK_START" && msg.payload) {
        storeLatestRandomPick(msg.payload);
        setPayload(msg.payload);
      }
    });

    return () => {
      window.removeEventListener("storage", onStorage);
      unsub();
    };
  }, []);

  // Run decelerating roulette jump animation + dice roll sound whenever a new draw arrives
  useEffect(() => {
    clearTimers();
    if (!payload || payload.candidates.length === 0) return;
    activeDrawIdRef.current = payload.drawId;

    const candidates = payload.candidates;
    const primaryWinnerIdx = Math.max(
      0,
      candidates.findIndex((c) => c.id === payload.winnerIds[0])
    );

    // If only 1 candidate in pool, still give a quick satisfying beat then reveal
    if (candidates.length === 1) {
      setPhase("rolling");
      setHighlightIdx(0);
      playRollSound();
      const t = window.setTimeout(() => {
        setPhase("done");
        playSwitchSound();
      }, 650);
      timersRef.current.push(t);
      return clearTimers;
    }

    setPhase("rolling");
    let currentIdx = Math.floor(Math.random() * candidates.length);
    setHighlightIdx(currentIdx);

    let elapsed = 0;
    let lastSoundTime = -999;

    // Trigger initial roll sound right away
    playRollSound();
    lastSoundTime = 0;

    ROLL_STEP_DELAYS.forEach((delay, step) => {
      elapsed += delay;
      const isLastStep = step === ROLL_STEP_DELAYS.length - 1;

      const t = window.setTimeout(() => {
        if (isLastStep) {
          setHighlightIdx(primaryWinnerIdx);
          setPhase("done");
          playSwitchSound();
          return;
        }

        // Advance to a different avatar index so every jump visibly moves
        let nextIdx = (currentIdx + 1 + Math.floor(Math.random() * (candidates.length - 1))) % candidates.length;
        // On the penultimate step, avoid landing on the winner prematurely
        if (step === ROLL_STEP_DELAYS.length - 2 && nextIdx === primaryWinnerIdx) {
          nextIdx = (primaryWinnerIdx + 1) % candidates.length;
        }
        currentIdx = nextIdx;
        setHighlightIdx(nextIdx);

        // Play dice roll sound rhythmically without harsh rapid clipping
        if (elapsed - lastSoundTime >= 210 || delay >= 175) {
          playRollSound();
          lastSoundTime = elapsed;
        }
      }, elapsed);

      timersRef.current.push(t);
    });

    return clearTimers;
  }, [payload]);

  const candidates = payload?.candidates || [];
  const winners: RandomPickCandidate[] = payload
    ? payload.winnerIds
        .map((id) => candidates.find((c) => c.id === id))
        .filter((c): c is RandomPickCandidate => Boolean(c))
    : [];

  const highlighted = candidates[highlightIdx] || candidates[0] || null;
  const isDone = phase === "done";

  return (
    <div
      style={{
        height: "100%",
        width: "100%",
        background: "linear-gradient(160deg, #25293e 0%, #1c1f31 100%)",
        border: isDone
          ? "1.5px solid rgba(187,153,255,0.78)"
          : "1px solid rgba(187,153,255,0.38)",
        borderRadius: 16,
        padding: "12px 14px",
        color: "#f8fafc",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        position: "relative",
        boxSizing: "border-box",
        boxShadow: isDone
          ? "0 12px 34px rgba(0,0,0,0.68), 0 0 22px rgba(187,153,255,0.28)"
          : "0 10px 28px rgba(0,0,0,0.58)",
        transition: "border-color 0.25s ease, box-shadow 0.25s ease",
        overflow: "hidden",
      }}
    >
      {/* Top-right close button */}
      <button
        type="button"
        onClick={() => OBR.popover.close(RANDOM_PICK_TOAST_ID).catch(() => {})}
        aria-label="關閉"
        style={{
          position: "absolute",
          right: 8,
          top: 8,
          width: 24,
          height: 24,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.08)",
          border: "none",
          color: "rgba(255,255,255,0.72)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          lineHeight: 1,
        }}
      >
        ✕
      </button>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 7, paddingRight: 28 }}>
        <span
          className={!isDone ? "status-orb-pulse" : undefined}
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: isDone ? "#fbbf24" : "#bb99ff",
            boxShadow: isDone
              ? "0 0 10px rgba(251,191,36,0.9)"
              : "0 0 8px rgba(187,153,255,0.85)",
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontSize: 12.5,
            fontWeight: 900,
            color: isDone ? "#fde68a" : "#d8b4fe",
            letterSpacing: 0.4,
          }}
        >
          {isDone ? "抽選結果" : "隨機抽選中…"}
        </span>
        {payload && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              color: "#cbd5e1",
              background: "rgba(0,0,0,0.34)",
              padding: "2px 8px",
              borderRadius: 99,
              fontFamily: "monospace",
            }}
          >
            抽 {payload.drawCount} / {candidates.length} 人
          </span>
        )}
      </div>

      {/* Candidate Avatar Roulette Strip */}
      {candidates.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexWrap: "wrap",
            gap: 6,
            padding: "4px 2px",
          }}
        >
          {candidates.map((cand, idx) => {
            const isHighlighted = !isDone && idx === highlightIdx;
            const isWinner = isDone && payload?.winnerIds.includes(cand.id);
            return (
              <div
                key={cand.id}
                title={cand.name}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  overflow: "hidden",
                  border: isWinner
                    ? "2.5px solid #fbbf24"
                    : isHighlighted
                    ? "2.5px solid #bb99ff"
                    : "1.5px solid rgba(255,255,255,0.14)",
                  transform: isWinner
                    ? "scale(1.16)"
                    : isHighlighted
                    ? "scale(1.18)"
                    : "scale(0.94)",
                  opacity: isDone ? (isWinner ? 1 : 0.34) : isHighlighted ? 1 : 0.45,
                  boxShadow: isWinner
                    ? "0 0 14px rgba(251,191,36,0.75)"
                    : isHighlighted
                    ? "0 0 14px rgba(187,153,255,0.85)"
                    : "none",
                  transition: "transform 0.08s ease, opacity 0.1s ease, border-color 0.1s ease",
                  background: "#151828",
                  flexShrink: 0,
                }}
              >
                <img
                  src={cand.url}
                  alt={cand.name}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Spotlight / Result Card */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          borderRadius: 12,
          background: isDone ? "rgba(187,153,255,0.14)" : "rgba(0,0,0,0.28)",
          border: isDone
            ? "1px solid rgba(187,153,255,0.45)"
            : "1px solid rgba(255,255,255,0.08)",
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          overflowY: "auto",
        }}
      >
        {!isDone && highlighted ? (
          <div style={{ display: "flex", alignItems: "center", gap: 11, maxWidth: "100%" }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                overflow: "hidden",
                border: "2.5px solid #bb99ff",
                boxShadow: "0 0 16px rgba(187,153,255,0.55)",
                flexShrink: 0,
                background: "#151828",
              }}
            >
              <img
                src={highlighted.url}
                alt={highlighted.name}
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: "#bb99ff" }}>命運輪盤轉動中</div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 900,
                  color: "#ffffff",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: 195,
                }}
              >
                {highlighted.name}
              </div>
            </div>
          </div>
        ) : isDone && winners.length === 1 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12, maxWidth: "100%" }}>
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: "50%",
                overflow: "hidden",
                border: "2.5px solid #fbbf24",
                boxShadow: "0 0 18px rgba(251,191,36,0.55)",
                flexShrink: 0,
                background: "#151828",
              }}
            >
              <img
                src={winners[0].url}
                alt={winners[0].name}
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 10.5, fontWeight: 900, color: "#fcd34d" }}>中選角色</div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 900,
                  color: "#ffffff",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: 190,
                }}
              >
                {winners[0].name}
              </div>
            </div>
          </div>
        ) : isDone && winners.length > 1 ? (
          <div
            style={{
              width: "100%",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            {winners.map((w) => (
              <div
                key={w.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 10px 4px 5px",
                  borderRadius: 99,
                  background: "rgba(0,0,0,0.36)",
                  border: "1px solid rgba(251,191,36,0.55)",
                  maxWidth: "100%",
                }}
              >
                <img
                  src={w.url}
                  alt={w.name}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    objectFit: "cover",
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: 12.5,
                    fontWeight: 900,
                    color: "#fef08a",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    maxWidth: 110,
                  }}
                >
                  {w.name}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)" }}>等待抽選結果…</div>
        )}
      </div>
    </div>
  );
}
