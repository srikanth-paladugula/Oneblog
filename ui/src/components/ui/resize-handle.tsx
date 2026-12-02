// src/components/ui/resize-handle.tsx — Draggable edge handle for resizable panels
import { cn } from "@/lib/utils";
import { GripVertical } from "lucide-react";

interface ResizeHandleProps {
  onMouseDown: (e: React.MouseEvent) => void;
  isDragging?: boolean;
  className?: string;
}

/**
 * A vertical resize handle rendered on the right edge of a container.
 * Shows a subtle grip icon on hover with a col-resize cursor.
 * When dragging, renders a full-screen transparent overlay to prevent
 * iframes from stealing mouse events.
 */
export function ResizeHandle({ onMouseDown, isDragging, className }: ResizeHandleProps) {
  return (
    <>
      {/* Full-screen overlay during drag to capture mouse over iframes */}
      {isDragging && (
        <div className="fixed inset-0 z-[9999] cursor-col-resize" />
      )}
      <div
        onMouseDown={onMouseDown}
        className={cn(
          "group absolute right-0 top-0 z-10 flex h-full w-2 cursor-col-resize items-center justify-center",
          "hover:bg-primary/10 transition-colors",
          className,
        )}
        role="separator"
        aria-orientation="vertical"
        aria-label="Drag to resize"
        tabIndex={0}
      >
        {/* Visible grip icon — appears on hover */}
        <div className="flex h-8 w-4 items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 transition-opacity bg-white/60 dark:bg-white/[0.06] backdrop-blur-lg border border-black/[0.06] dark:border-white/[0.08] shadow-sm">
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
        </div>
      </div>
    </>
  );
}
