// src/components/posts/BookmarkButton.tsx — Bookmark action dropdown for posts
import { useState, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Bookmark, BookmarkCheck, Plus, Check, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import {
  useBookmarks,
  usePostBookmarks,
  useAddPostToBookmark,
  useRemovePostFromBookmark,
  useCreateBookmark,
} from "@/hooks/use-bookmarks";
import { cn } from "@/lib/utils";

interface Props {
  postId: string;
  size?: "sm" | "md";
}

export function BookmarkButton({ postId, size = "sm" }: Props) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const btnRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const { data: bookmarks } = useBookmarks();
  const { data: postBookmarks, isLoading } = usePostBookmarks(postId);
  const addMutation = useAddPostToBookmark();
  const removeMutation = useRemovePostFromBookmark();
  const createMutation = useCreateBookmark();

  const isBookmarked = (postBookmarks?.length ?? 0) > 0;
  const bookmarkedIds = new Set(postBookmarks?.map((pb) => pb.bookmarkId) ?? []);

  const iconSize = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  const btnSize = size === "sm" ? "h-7 w-7" : "h-8 w-8";

  // Compute dropdown position when opened
  useLayoutEffect(() => {
    if (open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const dropdownWidth = 224; // w-56 = 14rem = 224px
      setPos({
        top: rect.bottom + 4,
        left: Math.max(4, rect.right - dropdownWidth),
      });
    }
  }, [open]);

  const handleToggle = (bookmarkId: string) => {
    if (bookmarkedIds.has(bookmarkId)) {
      removeMutation.mutate({ bookmarkId, postId });
    } else {
      addMutation.mutate({ bookmarkId, postId });
    }
  };

  const handleCreate = () => {
    if (!newLabel.trim()) return;
    createMutation.mutate(newLabel.trim(), {
      onSuccess: (bookmark) => {
        setNewLabel("");
        setCreating(false);
        addMutation.mutate({ bookmarkId: bookmark.id, postId });
      },
    });
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={btnRef}
            variant="ghost"
            size="icon"
            className={cn(btnSize, "shrink-0", isBookmarked && "text-blue-500 hover:text-blue-600")}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(!open);
            }}
            aria-label={isBookmarked ? "Bookmarked" : "Bookmark"}
            aria-pressed={isBookmarked}
            aria-expanded={open}
          >
            {isBookmarked ? (
              <BookmarkCheck className={cn(iconSize, "fill-blue-500")} />
            ) : (
              <Bookmark className={iconSize} />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{isBookmarked ? "Bookmarked" : "Bookmark"}</TooltipContent>
      </Tooltip>

      {/* Portal-rendered dropdown so it's never clipped by parent stacking context */}
      {open &&
        createPortal(
          <>
            {/* Backdrop */}
            <div className="fixed inset-0 z-[9998]" onClick={() => setOpen(false)} aria-hidden="true" />

            <div
              className="fixed z-[9999] w-56 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-slate-900/90 backdrop-blur-2xl text-foreground p-1 shadow-2xl shadow-black/10 dark:shadow-black/30"
              style={{ top: pos.top, left: pos.left }}
              onClick={(e) => e.stopPropagation()}
              role="menu"
              aria-label="Bookmark collections"
            >
              {isLoading ? (
                <div className="flex justify-center py-3">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : !bookmarks?.length && !creating ? (
                <div className="px-2 py-2 text-sm text-muted-foreground text-center">
                  No bookmarks yet
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto">
                  {bookmarks?.map((bm) => (
                    <button
                      key={bm.id}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors",
                        bookmarkedIds.has(bm.id) && "text-blue-600 dark:text-blue-400"
                      )}
                      onClick={() => handleToggle(bm.id)}
                    >
                      {bookmarkedIds.has(bm.id) ? (
                        <BookmarkCheck className="h-3.5 w-3.5 shrink-0 fill-blue-500 text-blue-500 dark:fill-blue-400 dark:text-blue-400" />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">{bm.label}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="border-t border-black/[0.06] dark:border-white/[0.08] mt-1 pt-1">
                {creating ? (
                  <div className="flex items-center gap-1 px-1">
                    <Input
                      autoFocus
                      placeholder="New label..."
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleCreate();
                        if (e.key === "Escape") setCreating(false);
                      }}
                      className="h-7 text-xs"
                      aria-label="New bookmark label"
                    />
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={handleCreate} aria-label="Confirm bookmark">
                      <Check className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setCreating(false)} aria-label="Cancel">
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <button
                    className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-muted-foreground transition-colors"
                    onClick={() => setCreating(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create new bookmark
                  </button>
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
}
