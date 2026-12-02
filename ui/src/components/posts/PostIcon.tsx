// src/components/posts/PostIcon.tsx — Deterministic colorful icon for posts
import {
  FileText,
  Lightbulb,
  Code,
  Bookmark,
  Cpu,
  Globe,
  Sparkles,
  Zap,
  Flame,
  Pen,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// Icon set — varied enough to feel distinct per post
const icons: LucideIcon[] = [
  FileText,
  Lightbulb,
  Code,
  Bookmark,
  Cpu,
  Globe,
  Sparkles,
  Zap,
  Flame,
  Pen,
];

// Theme-aware color pairs [bg, text] using HSL CSS variables + Tailwind classes
const colorPairs = [
  "bg-blue-100/80 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400",
  "bg-violet-100/80 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400",
  "bg-emerald-100/80 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  "bg-amber-100/80 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
  "bg-rose-100/80 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
  "bg-cyan-100/80 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400",
  "bg-pink-100/80 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400",
  "bg-teal-100/80 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400",
  "bg-orange-100/80 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400",
  "bg-indigo-100/80 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
];

/** Simple hash from string to pick icon + color deterministically */
function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

interface Props {
  title: string;
  /** "sm" for list rows, "lg" for grid cards */
  size?: "sm" | "lg";
}

export function PostIcon({ title, size = "sm" }: Props) {
  const h = hash(title);
  const Icon = icons[h % icons.length];
  const color = colorPairs[h % colorPairs.length];

  const sizeClasses =
    size === "lg"
      ? "h-12 w-12 rounded-2xl [&>svg]:h-6 [&>svg]:w-6"
      : "h-9 w-9 rounded-xl [&>svg]:h-4.5 [&>svg]:w-4.5";

  return (
    <div
      className={`flex flex-shrink-0 items-center justify-center ${sizeClasses} ${color}`}
    >
      <Icon />
    </div>
  );
}
