// src/components/ui/skeleton.tsx — Loading skeleton placeholder
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-xl bg-black/[0.04] dark:bg-white/[0.06]", className)}
      {...props}
    />
  );
}

export { Skeleton };
