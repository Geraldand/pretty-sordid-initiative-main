import React from "react";
import { StatusTone } from "./InitiativeItem";
import { STATUS_TONE_STYLES } from "../helpers/statusConfig";

function renderVectorGlyph(iconKey: string, size: number) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.1,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (iconKey) {
    case "concentration":
      return (
        <svg {...props}>
          <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "bless":
      return (
        <svg {...props}>
          <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4Z" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3Z" />
        </svg>
      );
    case "invisible":
      return (
        <svg {...props}>
          <path d="M12 3a7 7 0 0 0-7 7v9l2.5-1.8L10 19l2-1.8L14 19l2.5-1.8L19 19v-9a7 7 0 0 0-7-7Z" />
          <circle cx="9.5" cy="10" r="1" />
          <circle cx="14.5" cy="10" r="1" />
        </svg>
      );
    case "flame":
      return (
        <svg {...props}>
          <path d="M12 3c2 3 5 5.2 5 9.5a5 5 0 0 1-10 0c0-2.5 1.3-4.6 2.7-6.2.2 1.7 1.1 2.7 2.3 2.7-.5-2.1-.6-4.1 0-6Z" />
        </svg>
      );
    case "bolt":
      return (
        <svg {...props}>
          <polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" />
        </svg>
      );
    case "curse":
      return (
        <svg {...props}>
          <path d="M12 3l8 14H4L12 3Z" />
          <circle cx="12" cy="13" r="2" />
        </svg>
      );
    case "restrained":
      return (
        <svg {...props}>
          <path d="M8 7a3 3 0 0 1 6 0v2H8V7Z" />
          <rect x="6" y="9" width="12" height="10" rx="2" />
          <path d="M12 13v3" />
        </svg>
      );
    case "grappled":
      return (
        <svg {...props}>
          <path d="M7 11V6a1.5 1.5 0 0 1 3 0v4" />
          <path d="M10 10V5a1.5 1.5 0 0 1 3 0v5" />
          <path d="M13 10V6a1.5 1.5 0 0 1 3 0v5" />
          <path d="M16 11V8a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-2a5 5 0 0 1-5-5v-2a1.5 1.5 0 0 1 3 0" />
        </svg>
      );
    case "charmed":
      return (
        <svg {...props}>
          <path d="M12 20s-7-4.6-8.5-9A4.8 4.8 0 0 1 12 6.8 4.8 4.8 0 0 1 20.5 11C19 15.4 12 20 12 20Z" />
        </svg>
      );
    case "prone":
      return (
        <svg {...props}>
          <circle cx="6.5" cy="14" r="2.2" />
          <path d="M10 15h9" />
          <path d="M14 15l3 3" />
          <path d="M4 19h16" />
        </svg>
      );
    case "frightened":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 10h.01" />
          <path d="M15 10h.01" />
          <path d="M9 16c1-1.3 2-2 3-2s2 .7 3 2" />
        </svg>
      );
    case "poisoned":
      return (
        <svg {...props}>
          <path d="M12 3c-3 4.2-6 7.4-6 11a6 6 0 0 0 12 0c0-3.6-3-6.8-6-11Z" />
          <path d="M10 14h4" />
          <path d="M12 12v4" />
        </svg>
      );
    case "blinded":
      return (
        <svg {...props}>
          <path d="M3 3l18 18" />
          <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
          <path d="M6.5 6.8C4.3 8.2 2.8 10.2 2 12c1.6 3.5 5.4 6.5 10 6.5 1.8 0 3.5-.4 5-1.2" />
          <path d="M9.5 5.8A10.7 10.7 0 0 1 12 5.5c4.6 0 8.4 3 10 6.5-.5 1.1-1.3 2.2-2.3 3.2" />
        </svg>
      );
    case "deafened":
      return (
        <svg {...props}>
          <path d="M3 3l18 18" />
          <path d="M11 6.5a5 5 0 0 1 6 5c0 2-1.2 3.2-2 4.3" />
          <path d="M9 15.5c.8 1.6 2 2.5 3.5 2.5 1.2 0 2.1-.6 2.5-1.5" />
        </svg>
      );
    case "exhaustion":
      return (
        <svg {...props}>
          <path d="M6 3h12" />
          <path d="M6 21h12" />
          <path d="M7 3v4l5 5-5 5v4" />
          <path d="M17 3v4l-5 5 5 5v4" />
        </svg>
      );
    case "incapacitated":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M6.5 6.5l11 11" />
        </svg>
      );
    case "stunned":
      return (
        <svg {...props}>
          <path d="M12 4a8 8 0 1 0 7.5 10.7" />
          <path d="M12 8a4 4 0 1 0 3.7 5.5" />
          <path d="M16 4l1.5 3 3 .5-2.2 2 .6 3L16 11l-2.9 1.5.6-3-2.2-2 3-.5L16 4Z" />
        </svg>
      );
    case "paralyzed":
      return (
        <svg {...props}>
          <path d="M12 3v18" />
          <path d="M5 7l14 10" />
          <path d="M19 7L5 17" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      );
    case "petrified":
      return (
        <svg {...props}>
          <polygon points="12 3 20 8 18 19 6 19 4 8 12 3" />
          <path d="M12 3v8l5 3" />
          <path d="M12 11l-5 3" />
        </svg>
      );
    case "unconscious":
      return (
        <svg {...props}>
          <path d="M4 8h6l-6 6h6" />
          <path d="M13 5h7l-7 7h7" />
          <path d="M14 16h5l-5 4h5" />
        </svg>
      );
    case "heart":
      return (
        <svg {...props}>
          <path d="M12 20s-7.5-4.7-9-9.2A5 5 0 0 1 12 6.5a5 5 0 0 1 9 4.3C19.5 15.3 12 20 12 20Z" />
        </svg>
      );
    case "sparkle":
      return (
        <svg {...props}>
          <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z" />
          <path d="M18.5 16l.8 2.2L21.5 19l-2.2.8-.8 2.2-.8-2.2L15.5 19l2.2-.8Z" />
        </svg>
      );
    case "skull":
    default:
      return (
        <svg {...props}>
          <circle cx="9.5" cy="11.5" r="1.2" />
          <circle cx="14.5" cy="11.5" r="1.2" />
          <path d="M8.5 19v2h7v-2" />
          <path d="M16 19a3 3 0 0 0 2-2.8V11a6 6 0 1 0-12 0v5.2A3 3 0 0 0 8 19" />
        </svg>
      );
  }
}

export function StatusIcon({
  iconKey,
  iconUrl,
  tone = "control",
  size = 16,
  showFrame = false,
}: {
  iconKey?: string;
  iconUrl?: string;
  tone?: StatusTone;
  size?: number;
  showFrame?: boolean;
}) {
  const style = STATUS_TONE_STYLES[tone] || STATUS_TONE_STYLES.control;

  // Prefer crisp vector icon when iconKey is set, otherwise fall back to custom uploaded image
  const content =
    iconKey ? (
      <span style={{ color: style.color, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        {renderVectorGlyph(iconKey, size)}
      </span>
    ) : iconUrl ? (
      <img
        src={iconUrl}
        alt="status"
        style={{
          width: size,
          height: size,
          objectFit: "cover",
          borderRadius: "50%",
          display: "block",
        }}
      />
    ) : (
      <span style={{ color: style.color, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        {renderVectorGlyph("sparkle", size)}
      </span>
    );

  if (!showFrame) return content;

  const boxSize = Math.round(size * 1.75);
  return (
    <span
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: "50%",
        backgroundColor: style.bg,
        border: `1px solid ${style.border}`,
        boxShadow: style.glow,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {content}
    </span>
  );
}