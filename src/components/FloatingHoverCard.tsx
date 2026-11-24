import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";

export function FloatingHoverCard({
  children,
  content,
  className = "",
  cardWidth = 220,
}: {
  children: React.ReactNode;
  content: React.ReactNode;
  className?: string;
  cardWidth?: number;
}) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    const width = Math.min(cardWidth, window.innerWidth - pad * 2);

    let left = rect.left + rect.width / 2 - width / 2;
    if (left < pad) left = pad;
    if (left + width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - width - pad);
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 150 && rect.top > 150;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;

    setCoords({ top, left, placeAbove });
  };

  return (
    <div
      ref={triggerRef}
      onMouseEnter={() => {
        updatePosition();
        setVisible(true);
      }}
      onMouseLeave={() => setVisible(false)}
      className={className}
      style={{ display: "inline-flex", alignItems: "center" }}
    >
      {children}
      {visible &&
        content &&
        createPortal(
          <div
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: Math.min(cardWidth, window.innerWidth - 20),
              transform: coords.placeAbove ? "translateY(-100%)" : "none",
              zIndex: 99999,
              pointerEvents: "none",
              borderRadius: 14,
              backgroundColor: "#25293e",
              color: "#f1f5f9",
              border: "1px solid rgba(255, 255, 255, 0.16)",
              boxShadow: "0 16px 32px rgba(0, 0, 0, 0.55)",
              padding: "10px 12px",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            {content}
          </div>,
          document.body
        )}
    </div>
  );
}