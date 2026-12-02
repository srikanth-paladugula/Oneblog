// src/components/posts/ReadProgressIcon.tsx — Battery-style icon showing read percentage
import { cn } from "@/lib/utils";

interface Props {
  percentage: number;
  className?: string;
}

export function ReadProgressIcon({ percentage, className }: Props) {
  const pct = Math.round(Math.min(Math.max(percentage, 0), 100));
  const isComplete = pct >= 100;

  // Battery dimensions
  const bodyW = 22;
  const bodyH = 12;
  const bodyR = 2;       // border-radius
  const tipW = 2;
  const tipH = 5;
  const pad = 1.5;       // inner padding
  const fillMaxW = bodyW - pad * 2;
  const fillW = (pct / 100) * fillMaxW;

  const fillColor = isComplete
    ? "text-green-500"
    : pct >= 20
      ? "text-primary"
      : "text-red-500";

  const strokeColor = isComplete
    ? "text-green-500"
    : "text-muted-foreground/50";

  return (
    <div
      className={cn("inline-flex items-center gap-1 shrink-0", className)}
      role="img"
      aria-label={isComplete ? "Read" : `${pct}% read`}
      title={isComplete ? "Read" : `${pct}% read`}
    >
      <svg
        width={bodyW + tipW + 1}
        height={bodyH}
        viewBox={`0 0 ${bodyW + tipW + 1} ${bodyH}`}
      >
        {/* Battery body outline */}
        <rect
          x={0.5}
          y={0.5}
          width={bodyW - 1}
          height={bodyH - 1}
          rx={bodyR}
          ry={bodyR}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          className={strokeColor}
        />
        {/* Battery tip (positive terminal) */}
        <rect
          x={bodyW}
          y={(bodyH - tipH) / 2}
          width={tipW}
          height={tipH}
          rx={0.5}
          ry={0.5}
          fill="currentColor"
          className={strokeColor}
        />
        {/* Fill level */}
        {fillW > 0 && (
          <rect
            x={pad}
            y={pad}
            width={fillW}
            height={bodyH - pad * 2}
            rx={1}
            ry={1}
            fill="currentColor"
            className={fillColor}
          />
        )}
      </svg>
      <span
        className={cn(
          "text-[10px] font-medium",
          isComplete ? "text-green-500" : pct >= 20 ? "text-muted-foreground" : "text-red-500"
        )}
      >
        {pct}%
      </span>
    </div>
  );
}
