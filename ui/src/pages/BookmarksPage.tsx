// src/pages/BookmarksPage.tsx — Bookmark collections with post viewer
import { useState, useEffect } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  X,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { FilterDropdown } from "@/components/posts/FilterDropdown";
import { PostRow } from "@/components/posts/PostRow";
import { PostReader } from "@/components/posts/PostReader";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { useResizePanel } from "@/hooks/use-resize-panel";
import {
  useBookmarks,
  useBookmark,
  useCreateBookmark,
  useUpdateBookmark,
  useDeleteBookmark,
} from "@/hooks/use-bookmarks";
import { cn } from "@/lib/utils";

export function BookmarksPage() {
  const [selectedBookmarkId, setSelectedBookmarkId] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [readerMaximized, setReaderMaximized] = useState(false);
  const [page, setPage] = useState(1);

  // Create / rename states
  const [isCreating, setIsCreating] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");

  const { width: feedWidth, onDragStart, isDragging } = useResizePanel({
    storageKey: "bookmark-feed-width",
    defaultWidth: 420,
    minWidth: 300,
    maxWidthFraction: 0.6,
  });

  const { data: bookmarks, isLoading: loadingBookmarks } = useBookmarks();
  const { data: bookmarkDetail, isLoading: loadingDetail } = useBookmark(selectedBookmarkId, page);

  const createMutation = useCreateBookmark();
  const updateMutation = useUpdateBookmark();
  const deleteMutation = useDeleteBookmark();

  const handleCreate = () => {
    if (!newLabel.trim()) return;
    createMutation.mutate(newLabel.trim(), {
      onSuccess: () => {
        setNewLabel("");
        setIsCreating(false);
      },
    });
  };

  const handleRename = (id: string) => {
    if (!editLabel.trim()) return;
    updateMutation.mutate(
      { id, label: editLabel.trim() },
      {
        onSuccess: () => setEditingId(null),
      }
    );
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id, {
      onSuccess: () => {
        if (selectedBookmarkId === id) {
          setSelectedBookmarkId(null);
        }
        setSelectedPostId(null);
      },
    });
  };

  // Auto-select first bookmark when bookmarks load or current selection is deleted
  useEffect(() => {
    if (bookmarks?.length && !selectedBookmarkId) {
      setSelectedBookmarkId(bookmarks[0].id);
    }
  }, [bookmarks, selectedBookmarkId]);

  // Auto-select first post when bookmark detail loads (desktop only)
  useEffect(() => {
    if (bookmarkDetail?.posts.length && !selectedPostId) {
      // Don't auto-open reader on mobile/tablet — no room to navigate back
      if (window.innerWidth >= 1280) {
        setSelectedPostId(bookmarkDetail.posts[0].id);
      }
    }
    // Clear selected post if it's no longer in the current bookmark
    if (bookmarkDetail && selectedPostId) {
      const stillExists = bookmarkDetail.posts.some((p) => p.id === selectedPostId);
      if (!stillExists) {
        setSelectedPostId(bookmarkDetail.posts[0]?.id ?? null);
      }
    }
  }, [bookmarkDetail, selectedPostId]);

  const readerOpen = selectedPostId !== null;

  useEffect(() => {
    if (readerOpen && window.innerWidth >= 1280) {
      document.getElementById('main-content')?.scrollTo(0, 0);
    }
  }, [readerOpen]);

  return (
    <div className="flex -mx-6 lg:-mx-10 -mt-6 lg:-mt-6 -mb-8 lg:-mb-8 h-[calc(100dvh-4rem)] overflow-hidden">
      <h1 className="sr-only">Bookmarks</h1>
      {/* Left: Bookmark list sidebar — flush with navbar */}
      <div className="hidden sm:flex relative z-[45] w-52 shrink-0 border-r border-black/[0.06] dark:border-white/[0.08] bg-white/40 dark:bg-white/[0.02] backdrop-blur-xl flex-col">
        <div className="flex items-center justify-between px-3 py-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Bookmarks</h2>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setIsCreating(true)}
            aria-label="New bookmark"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <Separator />

        {/* New bookmark input */}
        {isCreating && (
          <div className="flex items-center gap-1 px-3 py-2 border-b">
            <Input
              autoFocus
              placeholder="Label name..."
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
                if (e.key === "Escape") setIsCreating(false);
              }}
              className="h-8 text-sm"
              aria-label="Bookmark name"
            />
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={handleCreate} aria-label="Confirm create">
              <Check className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setIsCreating(false)} aria-label="Cancel create">
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Bookmark items */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-1" aria-label="Bookmark list">
          {loadingBookmarks ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : !bookmarks?.length ? (
            <p className="text-sm text-muted-foreground px-2 py-4 text-center">
              No bookmarks yet. Click + to create one.
            </p>
          ) : (
            bookmarks.map((bm) => (
              <div key={bm.id} className="group flex items-center gap-1 min-w-0">
                {editingId === bm.id ? (
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    <Input
                      autoFocus
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRename(bm.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="h-8 text-sm flex-1 min-w-0"
                      aria-label="Rename bookmark"
                    />
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleRename(bm.id)} aria-label="Confirm rename">
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingId(null)} aria-label="Cancel rename">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button
                      variant={selectedBookmarkId === bm.id ? "secondary" : "ghost"}
                      size="sm"
                      className="flex-1 justify-start gap-2 text-sm min-w-0 overflow-hidden"
                      onClick={() => {
                        setSelectedBookmarkId(bm.id);
                        setSelectedPostId(null);
                        setPage(1);
                      }}
                    >
                      {selectedBookmarkId === bm.id ? (
                        <BookmarkCheck className="h-4 w-4 shrink-0" />
                      ) : (
                        <Bookmark className="h-4 w-4 shrink-0" />
                      )}
                      <span className="truncate">{bm.label}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {bm._count.posts}
                      </span>
                    </Button>
                    <div className="hidden group-hover:flex items-center">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          setEditingId(bm.id);
                          setEditLabel(bm.label);
                        }}
                        aria-label="Rename bookmark"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => handleDelete(bm.id)}
                        aria-label="Delete bookmark"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </nav>
      </div>

      {/* Middle: Posts in selected bookmark */}
      <div
        className={cn(
          "relative min-w-0 flex-1 flex flex-col",
          readerOpen && !readerMaximized ? "xl:shrink-0 xl:![width:var(--feed-w)] xl:![flex:none]" : ""
        )}
        style={readerOpen && !readerMaximized ? { '--feed-w': `clamp(280px, ${feedWidth}px, calc(100% - 13rem - 380px))` } as React.CSSProperties : undefined}
      >
        {readerOpen && !readerMaximized && (
          <div className="hidden xl:block">
            <ResizeHandle onMouseDown={onDragStart} isDragging={isDragging} />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 pt-2 space-y-4">
          {/* Mobile bookmark selector */}
          <div className="sm:hidden">
            <FilterDropdown
              value={selectedBookmarkId ?? undefined}
              onChange={(v) => {
                setSelectedBookmarkId(v ?? null);
                setSelectedPostId(null);
                setPage(1);
              }}
              options={bookmarks?.map((bm) => ({
                value: bm.id,
                label: `${bm.label} (${bm._count.posts})`,
              })) ?? []}
              placeholder="Select a bookmark…"
              icon={<Bookmark className="h-3.5 w-3.5" />}
              fullWidth
            />
          </div>

          {!selectedBookmarkId ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <Bookmark className="h-12 w-12 mb-3 opacity-40" />
              <p>Select a bookmark to view its posts</p>
            </div>
          ) : loadingDetail ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : !bookmarkDetail?.posts.length ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <Bookmark className="h-10 w-10 mb-3 opacity-40" />
              <p>No posts in this bookmark yet</p>
              <p className="text-sm mt-1">Use the bookmark icon on posts to add them here</p>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold">{bookmarkDetail.label}</h2>
              <div className="grid gap-2">
                {bookmarkDetail.posts.map((post) => (
                  <PostRow
                    key={post.id}
                    post={post}
                    selected={post.id === selectedPostId}
                    onSelect={setSelectedPostId}
                  />
                ))}
              </div>

              {/* Pagination */}
              {bookmarkDetail.totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {bookmarkDetail.page} of {bookmarkDetail.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= bookmarkDetail.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right: Reader panel */}
      {readerOpen && (
        <>
          <div
            className={cn(
              "fixed inset-0 z-40 bg-black/40",
              readerMaximized ? "block" : "block xl:hidden"
            )}
            onClick={() => {
              if (readerMaximized) setReaderMaximized(false);
              else setSelectedPostId(null);
            }}
          />
          <aside
            className={cn(
              readerMaximized
                ? "fixed inset-0 z-50 bg-background"
                : [
                    "fixed right-0 top-0 z-50 h-full w-full sm:w-[420px] border-l border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-slate-900/90 backdrop-blur-2xl shadow-2xl shadow-black/5 dark:shadow-black/20 xl:shadow-none",
                    "xl:relative xl:z-auto xl:h-auto xl:flex-1 xl:min-w-[380px]",
                  ]
            )}
          >
            <PostReader
              postId={selectedPostId!}
              onClose={() => {
                setSelectedPostId(null);
                setReaderMaximized(false);
              }}
              maximized={readerMaximized}
              onToggleMaximize={() => setReaderMaximized((m) => !m)}
            />
          </aside>
        </>
      )}
    </div>
  );
}
