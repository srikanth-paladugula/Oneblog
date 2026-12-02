// src/hooks/use-resize-panel.ts — Hook for drag-resizable feed-list width
import { useState, useCallback, useRef } from "react";

interface UseResizePanelOptions {
  /** Storage key for persisting width across sessions */
  storageKey: string;
  /** Default width in pixels */
  defaultWidth?: number;
  /** Minimum width in pixels */
  minWidth?: number;
  /** Maximum width as fraction of viewport (0-1) */
  maxWidthFraction?: number;
}

/**
 * Tracks the width of the feed list panel.
 * The resize handle sits on its right edge:
 *   drag right → wider feed list (narrower reader)
 *   drag left  → narrower feed list (wider reader)
 */
export function useResizePanel({
  storageKey,
  defaultWidth = 420,
  minWidth = 300,
  maxWidthFraction = 0.6,
}: UseResizePanelOptions) {
  const [width, setWidth] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) return Math.max(minWidth, Number(stored));
    } catch { /* ignore */ }
    return defaultWidth;
  });
  const [isDragging, setIsDragging] = useState(false);

  const startX = useRef(0);
  const startWidth = useRef(0);
  const latestWidth = useRef(width);
  latestWidth.current = width;

  const onDragStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      startX.current = e.clientX;
      startWidth.current = latestWidth.current;
      setIsDragging(true);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMouseMove = (ev: MouseEvent) => {
        ev.preventDefault();
        const delta = ev.clientX - startX.current;
        const maxWidth = window.innerWidth * maxWidthFraction;
        const next = Math.min(maxWidth, Math.max(minWidth, startWidth.current + delta));
        setWidth(next);
        latestWidth.current = next;
      };

      const onMouseUp = () => {
        setIsDragging(false);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
        try {
          localStorage.setItem(storageKey, String(Math.round(latestWidth.current)));
        } catch { /* ignore */ }
      };

      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    },
    [maxWidthFraction, minWidth, storageKey],
  );

  return { width, onDragStart, isDragging };
}
