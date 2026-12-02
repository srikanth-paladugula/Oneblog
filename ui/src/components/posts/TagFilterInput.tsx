// src/components/posts/TagFilterInput.tsx — Tag filter with autocomplete dropdown
import { useState, useRef, useEffect, useMemo } from "react";
import { Tag, X } from "lucide-react";
import { useAllTags } from "@/hooks/use-posts";

interface Props {
  value: string;
  onChange: (value: string) => void;
  blogType?: string;
}

export function TagFilterInput({ value, onChange, blogType }: Props) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { data: allTags } = useAllTags(blogType);

  // Sync external value changes
  useEffect(() => setDraft(value), [value]);

  // Close on outside click
  useEffect(() => {
    if (!focused) return;
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [focused]);

  const suggestions = useMemo(() => {
    if (!allTags || !focused) return [];
    const lower = draft.toLowerCase();
    return allTags
      .filter((t) => !lower || t.toLowerCase().includes(lower))
      .slice(0, 8);
  }, [draft, allTags, focused]);

  const selectTag = (tag: string) => {
    setDraft(tag);
    onChange(tag);
    setFocused(false);
  };

  const clear = () => {
    setDraft("");
    onChange("");
    inputRef.current?.focus();
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <div className="flex items-center">
        <Tag className="absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          value={draft}
          placeholder="Filter by tag…"          aria-label="Filter by tag"          className="h-9 w-48 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.04] backdrop-blur-lg pl-8 pr-7 text-sm outline-none focus:ring-2 focus:ring-ring/50 transition-all duration-200"
          onChange={(e) => {
            setDraft(e.target.value);
            onChange(e.target.value);
          }}
          onFocus={() => setFocused(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setFocused(false);
              inputRef.current?.blur();
            }
            if (e.key === "Enter" && suggestions.length > 0) {
              e.preventDefault();
              selectTag(suggestions[0]);
            }
          }}
        />
        {draft && (
          <button
            type="button"
            className="absolute right-2 text-muted-foreground hover:text-foreground"
            onClick={clear}
            aria-label="Clear tag filter"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {focused && suggestions.length > 0 && (
        <div className="absolute left-0 top-10 z-50 w-full min-w-[180px] rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-slate-900/90 backdrop-blur-2xl text-card-foreground p-1 shadow-xl shadow-black/5 dark:shadow-black/20" role="listbox" aria-label="Tag suggestions">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left transition-colors"
              onClick={() => selectTag(tag)}
            >
              <Tag className="h-3.5 w-3.5 text-muted-foreground" />
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
