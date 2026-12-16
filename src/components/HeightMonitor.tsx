import React, { useEffect, useRef } from "react";

function useHeightMonitor(setHeight: (height: number) => void) {
  const heightReferenceDivRef = useRef<HTMLDivElement>(null);
  const setHeightRef = useRef(setHeight);
  setHeightRef.current = setHeight;

  useEffect(() => {
    const el = heightReferenceDivRef.current;
    if (!el) return;
    const resizeObserver = new ResizeObserver((entries) => {
      if (entries.length > 0) {
        const height = entries[0].borderBoxSize[0].blockSize;
        setHeightRef.current(height);
      }
    });
    resizeObserver.observe(el);
    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  return heightReferenceDivRef;
}

export default function HeightMonitor({
  children,
  onChange,
}: {
  children: React.ReactNode;
  onChange: (height: number) => void;
}) {
  const heightReferenceDivRef = useHeightMonitor(onChange);

  return <div ref={heightReferenceDivRef}>{children}</div>;
}
