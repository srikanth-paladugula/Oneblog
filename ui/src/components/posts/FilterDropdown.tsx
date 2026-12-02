// src/components/posts/FilterDropdown.tsx — Styled searchable dropdown filter
import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, X, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface Option {
  value: string;
  label: string;
  icon?: React.ReactNode;
}

interface Props {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  options: Option[];
  placeholder: string;
  icon?: React.ReactNode;
  ariaLabel?: string;
  /** Show full width (e.g. for mobile selectors) */
  fullWidth?: boolean;
}

export function FilterDropdown({ value, onChange, options, placeholder, icon, ariaLabel, fullWidth }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    if (!search) return options;
    const lower = search.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(lower));
  }, [options, search]);

  return (
    <div className={cn("relative", fullWidth && "w-full")} ref={wrapperRef}>
      <button
        type="button"
        aria-label={ariaLabel ?? placeholder}
        className={cn(
          "flex h-9 items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.04] backdrop-blur-lg pl-2.5 pr-2 text-sm outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200 cursor-pointer",
          value ? "text-foreground" : "text-muted-foreground",
          fullWidth && "w-full"
        )}
        onClick={() => setOpen((v) => !v)}
      >
        {icon && <span className="shrink-0">{icon}</span>}
        <span className={cn("truncate", fullWidth ? "flex-1 text-left" : "max-w-[160px]")}>
          {selected ? selected.label : placeholder}
        </span>
        {value ? (
          <span
            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onChange(undefined);
              setSearch("");
            }}
          >
            <X className="h-3.5 w-3.5" />
          </span>
        ) : (
          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
        )}
      </button>

      {open && (
        <div
          className={cn(
            "absolute left-0 top-10 z-50 min-w-[200px] max-w-[calc(100vw-2rem)] max-h-[320px] rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-slate-900/90 backdrop-blur-2xl text-card-foreground shadow-xl shadow-black/5 dark:shadow-black/20 flex flex-col",
            fullWidth && "w-full"
          )}
        >
          {/* Search input */}
          {options.length > 5 && (
            <div className="flex items-center gap-2 px-2 pt-2 pb-1">
              <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setOpen(false);
                    setSearch("");
                  }
                }}
              />
            </div>
          )}

          <div className="overflow-y-auto p-1" role="listbox">
            {/* All / reset option */}
            <button
              type="button"
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-left transition-colors",
                !value
                  ? "bg-black/[0.04] dark:bg-white/[0.06] font-medium"
                  : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              )}
              onClick={() => {
                onChange(undefined);
                setOpen(false);
                setSearch("");
              }}
            >
              {placeholder}
            </button>
            {filtered.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-left transition-colors",
                  value === opt.value
                    ? "bg-black/[0.04] dark:bg-white/[0.06] font-medium"
                    : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                )}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  setSearch("");
                }}
              >
                {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                <span className="truncate">{opt.label}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-2 py-3 text-xs text-muted-foreground text-center">No results</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
