import { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "../helpers/getPluginId";
import {
  readLatestStatusExpiry,
  StatusExpiryEntry,
} from "../helpers/characterSheetBridge";

export const STATUS_EXPIRY_TOAST_ID = getPluginId("status-expiry-toast");

const REASON_LABELS: Record<string, string> = {
  round: "回合到期",
  time: "時效結束",
  concentration: "專注中斷",
  removed: "已移除",
};

export function StatusExpiryToast() {
  const [entries, setEntries] = useState<StatusExpiryEntry[]>(() => readLatestStatusExpiry());

  useEffect(() => {
    const refresh = () => {
      const latest = readLatestStatusExpiry();
      if (latest.length > 0) setEntries(latest);
    };
    window.addEventListener("storage", refresh);
    const timer = window.setTimeout(() => {
      OBR.popover.close(STATUS_EXPIRY_TOAST_ID).catch(() => {});
    }, 7000);
    return () => {
      window.removeEventListener("storage", refresh);
      window.clearTimeout(timer);
    };
  }, []);

  const primary = entries[0];
  const reasonLabel = primary?.reason ? REASON_LABELS[primary.reason] || "已結束" : "狀態結束";

  return (
    <div
      style={{
        height: "100%",
        width: "100%",
        background: "#222639",
        border: "1px solid rgba(187,153,255,0.45)",
        borderRadius: 14,
        padding: "11px 14px",
        color: "#f8fafc",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 6,
        position: "relative",
        boxSizing: "border-box",
        boxShadow: "0 10px 28px rgba(0,0,0,0.55)",
      }}
    >
      <button
        type="button"
        onClick={() => OBR.popover.close(STATUS_EXPIRY_TOAST_ID).catch(() => {})}
        aria-label="關閉提醒"
        style={{
          position: "absolute",
          right: 8,
          top: 8,
          background: "transparent",
          border: "none",
          color: "rgba(255,255,255,0.5)",
          cursor: "pointer",
          padding: 4,
          lineHeight: 1,
          fontSize: 14,
        }}
      >
        ✕
      </button>

      <div style={{ display: "flex", alignItems: "center", gap: 6, paddingRight: 18 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: "#bb99ff",
            boxShadow: "0 0 8px rgba(187,153,255,0.8)",
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: 12.5, fontWeight: 900, color: "#bb99ff" }}>
          狀態消失提醒
        </span>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: "#cbd5e1",
            background: "#2d3143",
            padding: "1px 7px",
            borderRadius: 99,
          }}
        >
          {reasonLabel}
        </span>
      </div>

      {entries.length === 0 ? (
        <div style={{ fontSize: 12, color: "#cbd5e1" }}>你的角色有狀態已結束。</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {entries.slice(0, 2).map((entry, idx) => (
            <div key={`${entry.tokenId}-${idx}`} style={{ fontSize: 12, lineHeight: 1.45 }}>
              <span style={{ fontWeight: 900, color: "#ffffff" }}>{entry.tokenName}</span>
              <span style={{ color: "#94a3b8", margin: "0 4px" }}>失去</span>
              <span style={{ fontWeight: 900, color: "#f9a8d4" }}>
                {entry.statuses.join("、")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
