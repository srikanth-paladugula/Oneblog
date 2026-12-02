// src/pages/tabs/BlogFeedTab.tsx — Feed view for blogs (was HomePage)
import { useMemo, useState, useEffect } from "react";
import { Loader2, Calendar, LayoutGrid, List, ChevronDown } from "lucide-react";
import { usePosts } from "@/hooks/use-posts";
import { useBlogs } from "@/hooks/use-blogs";
import { PostCard } from "@/components/posts/PostCard";
import { PostRow } from "@/components/posts/PostRow";
import { PostCardSkeleton } from "@/components/posts/PostCardSkeleton";
import { PostReader } from "@/components/posts/PostReader";
import { TagFilterInput } from "@/components/posts/TagFilterInput";
import { FilterDropdown } from "@/components/posts/FilterDropdown";
import { Button } from "@/components/ui/button";
import type { Post } from "@/lib/api";
import { Separator } from "@/components/ui/separator";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { useResizePanel } from "@/hooks/use-resize-panel";
import { cn } from "@/lib/utils";

type ViewMode = "grid" | "list";

/** Responsive page size: fewer posts on mobile to reduce scrolling */
function usePageLimit() {
  const [limit, setLimit] = useState(() => (window.innerWidth < 768 ? 10 : 24));
  useEffect(() => {
    const onResize = () => setLimit(window.innerWidth < 768 ? 10 : 24);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return limit;
}

export function BlogFeedTab() {
  const [page, setPage] = useState(1);
  const [blogFilter, setBlogFilter] = useState<string | undefined>();
  const [tagFilter, setTagFilter] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const pageLimit = usePageLimit();
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [readerMaximized, setReaderMaximized] = useState(false);
  const { width: feedWidth, onDragStart, isDragging } = useResizePanel({
    storageKey: "blog-feed-width",
    defaultWidth: 420,
    minWidth: 300,
    maxWidthFraction: 0.6,
  });

  // Close reader on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (readerMaximized) setReaderMaximized(false);
        else setSelectedPostId(null);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [readerMaximized]);

  const toggleSection = (label: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const { data: blogs } = useBlogs("blog");
  const { data, isLoading, isFetching } = usePosts({
    page,
    limit: pageLimit,
    blogId: blogFilter,
    tag: tagFilter || undefined,
    blogType: "blog",
  });

  // Group posts by date
  const groupedPosts = useMemo(() => {
    if (!data?.posts) return [];
    const map = new Map<string, Post[]>();
    for (const post of data.posts) {
      const label = new Date(post.publishedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(post);
    }
    return Array.from(map, ([label, posts]) => ({ label, posts }));
  }, [data?.posts]);

  // Flat list of visible post IDs for keyboard navigation
  const flatPostIds = useMemo(() => {
    return groupedPosts
      .filter((g) => !collapsedSections.has(g.label))
      .flatMap((g) => g.posts.map((p) => p.id));
  }, [groupedPosts, collapsedSections]);

  // Navigate posts with arrow keys
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (flatPostIds.length === 0) return;
        e.preventDefault();
        setSelectedPostId((current) => {
          const idx = current ? flatPostIds.indexOf(current) : -1;
          if (e.key === "ArrowDown") {
            if (idx >= flatPostIds.length - 1) return current;
            return flatPostIds[idx + 1];
          } else {
            if (idx <= 0) return current;
            return flatPostIds[idx - 1];
          }
        });
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [flatPostIds]);

  // Scroll selected post into view
  useEffect(() => {
    if (!selectedPostId) return;
    const el = document.querySelector(`[data-post-id="${selectedPostId}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedPostId]);

  const readerOpen = selectedPostId !== null;

  // Scroll main to top when reader opens so the 100dvh flex fills the viewport
  useEffect(() => {
    if (readerOpen && window.innerWidth >= 1280) {
      document.getElementById('main-content')?.scrollTo(0, 0);
    }
  }, [readerOpen]);

  return (
    <div className={cn(
      "flex gap-0 -mx-6 -mb-8 lg:-mx-10 lg:-mb-8 overflow-x-hidden",
      readerOpen && !readerMaximized && "xl:-mt-8 xl:h-[100dvh] xl:overflow-hidden"
    )}>
      {/* ── Left: Feed column ────────────────────────── */}
      <div
        className={cn(
          "relative min-w-0 space-y-6 px-6 lg:px-10 pb-8 transition-all duration-300",
          readerOpen && !readerMaximized
            ? "xl:shrink-0 xl:![width:var(--feed-w)] xl:overflow-y-auto xl:overflow-x-hidden xl:pt-8"
            : "flex-1"
        )}
        style={readerOpen && !readerMaximized ? { '--feed-w': `clamp(280px, ${feedWidth}px, calc(100% - 380px))` } as React.CSSProperties : undefined}
      >
        {/* Resize handle on right edge of feed list */}
        {readerOpen && !readerMaximized && (
          <div className="hidden xl:block">
            <ResizeHandle onMouseDown={onDragStart} isDragging={isDragging} />
          </div>
        )}
        {/* Header + count */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Latest Posts</h1>
          <p className="pt-1 text-xs text-muted-foreground">
            Aggregated from {blogs?.length ?? 0} tracked blogs
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <FilterDropdown
            value={blogFilter}
            onChange={(v) => {
              setBlogFilter(v);
              setPage(1);
            }}
            options={blogs?.map((b) => ({
              value: b.id,
              label: b.title || b.url,
              icon: b.faviconUrl ? <img src={b.faviconUrl} alt="" className="h-4 w-4 rounded" /> : undefined,
            })) ?? []}
            placeholder="All Blogs"
            ariaLabel="Filter by blog"
          />

          <TagFilterInput
            value={tagFilter}
            onChange={(v) => {
              setTagFilter(v);
              setPage(1);
            }}
            blogType="blog"
          />

          <div className="flex-1" />

          {/* View mode toggle */}
          <div className="flex items-center rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white/40 dark:bg-white/[0.03] backdrop-blur-lg overflow-hidden">
            <Button
              variant={viewMode === "list" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 px-2.5 rounded-r-none rounded-l-xl"
              onClick={() => setViewMode("list")}
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 px-2.5 rounded-l-none rounded-r-xl"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Post list */}
        {isLoading ? (
          <div
            className={cn(
              "grid gap-4",
              readerOpen ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            )}
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <PostCardSkeleton key={i} />
            ))}
          </div>
        ) : data && data.posts.length > 0 ? (
          <>
            <div className="space-y-6">
              {groupedPosts.map((group) => (
                <section key={group.label}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 mb-3 group/header cursor-pointer hover:opacity-80 transition-opacity"
                    onClick={() => toggleSection(group.label)}
                    aria-expanded={!collapsedSections.has(group.label)}
                  >
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" />
                    <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      {group.label}
                    </h2>
                    <span className="text-[10px] text-muted-foreground/50 font-medium">
                      ({group.posts.length})
                    </span>
                    <Separator className="flex-1" />
                    <ChevronDown
                      className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${
                        collapsedSections.has(group.label) ? "-rotate-90" : ""
                      }`}
                    />
                  </button>

                  {!collapsedSections.has(group.label) && (
                    <>
                      {viewMode === "grid" ? (
                        <div
                          className={cn(
                            "grid gap-4",
                            readerOpen
                              ? "grid-cols-1"
                              : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                          )}
                        >
                          {group.posts.map((post) => (
                            <PostCard
                              key={post.id}
                              post={post}
                              selected={post.id === selectedPostId}
                              onSelect={setSelectedPostId}
                            />
                          ))}
                        </div>
                      ) : (
                        <div
                          className={cn(
                            "grid gap-3",
                            readerOpen ? "grid-cols-1" : "lg:grid-cols-2"
                          )}
                        >
                          {group.posts.map((post) => (
                            <PostRow
                              key={post.id}
                              post={post}
                              selected={post.id === selectedPostId}
                              onSelect={setSelectedPostId}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>
              ))}
            </div>

            {/* Pagination */}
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
                Page {data.page} of {data.totalPages}
                {isFetching && (
                  <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />
                )}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </>
        ) : (
          <div className="py-20 text-center text-muted-foreground">
            <p className="text-lg">No posts yet</p>
            <p className="mt-1 text-sm">
              Switch to the <strong>Manage</strong> tab and add a blog URL to get started.
            </p>
          </div>
        )}
      </div>

      {/* ── Right: Reading panel ─────────────────────── */}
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
              postId={selectedPostId}
              onClose={() => {
                setSelectedPostId(null);
                setReaderMaximized(false);
              }}
              maximized={readerMaximized}
              onToggleMaximize={() => setReaderMaximized((v) => !v)}
            />
          </aside>
        </>
      )}
    </div>
  );
}
