// src/components/posts/TagEditor.tsx — Inline tag editor for a post
import { useState, useRef, useEffect, useMemo } from "react";
import { Plus, X, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useUpdatePostTags, useAllTags } from "@/hooks/use-posts";

interface Props {
  postId: string;
  tags: string[];
  /** compact = inline badges only; full = badges + add button */
  variant?: "compact" | "full";
}

export function TagEditor({ postId, tags, variant = "compact" }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [localTags, setLocalTags] = useState(tags);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const updateMut = useUpdatePostTags();
  const { data: allTags } = useAllTags();

  // Sync when props change (e.g. after mutation invalidation)
  useEffect(() => setLocalTags(tags), [tags]);
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!editing) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setEditing(false);
        setDraft("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [editing]);

  const suggestions = useMemo(() => {
    if (!draft.trim() || !allTags) return [];
    const lower = draft.toLowerCase();
    return allTags
      .filter((t) => t.toLowerCase().includes(lower) && !localTags.includes(t))
      .slice(0, 6);
  }, [draft, allTags, localTags]);

  const addTag = (tag: string) => {
    const trimmed = tag.trim().toLowerCase();
    if (!trimmed || localTags.includes(trimmed)) return;
    const next = [...localTags, trimmed];
    setLocalTags(next);
    setDraft("");
    updateMut.mutate({ id: postId, tags: next });
  };

  const removeTag = (tag: string) => {
    const next = localTags.filter((t) => t !== tag);
    setLocalTags(next);
    updateMut.mutate({ id: postId, tags: next });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (suggestions.length > 0) {
        addTag(suggestions[0]);
      } else if (draft.trim()) {
        addTag(draft);
      }
    }
    if (e.key === "Escape") {
      setEditing(false);
      setDraft("");
    }
  };

  const maxDisplay = variant === "compact" ? 3 : 10;

  return (
    <div className="flex flex-wrap items-center gap-1" ref={dropdownRef}>
      {localTags.slice(0, maxDisplay).map((tag) => (
        <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0 gap-0.5 group/tag">
          {tag}
          <button
            type="button"
            className="ml-0.5 opacity-0 group-hover/tag:opacity-100 transition-opacity"
            onClick={(e) => { e.stopPropagation(); removeTag(tag); }}
            aria-label={`Remove tag ${tag}`}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </Badge>
      ))}
      {localTags.length > maxDisplay && (
        <span className="text-[10px] text-muted-foreground">+{localTags.length - maxDisplay}</span>
      )}

      {editing ? (
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="add tag…"
            aria-label="Add tag"
            className="h-5 w-24 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.04] backdrop-blur-lg px-1.5 text-[11px] outline-none focus:ring-1 focus:ring-primary transition-all duration-200"
          />
          {suggestions.length > 0 && (
            <div className="absolute left-0 top-6 z-50 min-w-[120px] rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-slate-900/90 backdrop-blur-2xl p-1 shadow-xl shadow-black/5 dark:shadow-black/20" role="listbox" aria-label="Tag suggestions">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left transition-colors"
                  onClick={() => addTag(s)}
                >
                  <Tag className="h-3 w-3 text-muted-foreground" />
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => { e.stopPropagation(); setEditing(true); }}
          aria-label="Add tag"
        >
          <Plus className="h-3 w-3" />
        </Button>
      )}
    </div>
  );
}
