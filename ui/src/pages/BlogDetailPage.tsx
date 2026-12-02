// src/pages/BlogDetailPage.tsx — View posts for a specific blog
import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { useBlog, useRefreshBlog } from "@/hooks/use-blogs";
import { usePosts } from "@/hooks/use-posts";
import { PostCard } from "@/components/posts/PostCard";
import { PostCardSkeleton } from "@/components/posts/PostCardSkeleton";
import { PostReader } from "@/components/posts/PostReader";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { useResizePanel } from "@/hooks/use-resize-panel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Responsive page size: fewer posts on mobile to reduce scrolling */
function usePageLimit(desktopLimit = 12) {
  const [limit, setLimit] = useState(() => (window.innerWidth < 768 ? 10 : desktopLimit));
  useEffect(() => {
    const onResize = () => setLimit(window.innerWidth < 768 ? 10 : desktopLimit);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [desktopLimit]);
  return limit;
}

export function BlogDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState(1);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [readerMaximized, setReaderMaximized] = useState(false);
  const { width: feedWidth, onDragStart, isDragging } = useResizePanel({
    storageKey: "blog-detail-feed-width",
    defaultWidth: 480,
    minWidth: 300,
    maxWidthFraction: 0.6,
  });

  const pageLimit = usePageLimit(12);
  const { data: blog, isLoading: blogLoading } = useBlog(id!);
  const { data, isLoading, isFetching } = usePosts({ page, limit: pageLimit, blogId: id });
  const refreshMut = useRefreshBlog();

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

  const readerOpen = selectedPostId !== null;

  useEffect(() => {
    if (readerOpen && window.innerWidth >= 1280) {
      document.getElementById('main-content')?.scrollTo(0, 0);
    }
  }, [readerOpen]);

  if (blogLoading) {
    return <div className="py-20 text-center text-muted-foreground">Loading…</div>;
  }

  if (!blog) {
    return (
      <div className="py-20 text-center text-muted-foreground">
        <p className="text-lg">Blog not found</p>
        <Link to="/blogs" className="mt-2 text-primary underline">
          Back to blogs
        </Link>
      </div>
    );
  }

  return (
    <div className={cn(
      "flex gap-0 -mx-6 -mb-8 lg:-mx-10 lg:-mb-8 overflow-x-hidden",
      readerOpen && !readerMaximized && "xl:-mt-8 xl:h-[100dvh] xl:overflow-hidden"
    )}>
      {/* ── Left: Post list column ────────────────────── */}
      <div
        className={cn(
          "relative min-w-0 space-y-6 px-6 lg:px-10 pb-8 transition-all duration-300",
          readerOpen && !readerMaximized
            ? "xl:shrink-0 xl:![width:var(--feed-w)] xl:overflow-y-auto xl:overflow-x-hidden xl:pt-8"
            : "flex-1"
        )}
        style={readerOpen && !readerMaximized ? { '--feed-w': `clamp(280px, ${feedWidth}px, calc(100% - 380px))` } as React.CSSProperties : undefined}
      >
        {/* Resize handle */}
        {readerOpen && !readerMaximized && (
          <div className="hidden xl:block">
            <ResizeHandle onMouseDown={onDragStart} isDragging={isDragging} />
          </div>
        )}

        {/* Header */}
        <div className="flex items-start gap-4">
          <Link to="/blogs">
            <Button variant="ghost" size="icon" aria-label="Go back to blogs">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>

          <div className="flex-1">
            <div className="flex items-center gap-3">
              {blog.faviconUrl && <img src={blog.faviconUrl} alt={`${blog.title} icon`} className="h-8 w-8 rounded" />}
              <h1 className="text-2xl font-bold tracking-tight">{blog.title}</h1>
            </div>
            {blog.description && (
              <p className="mt-1 text-sm text-muted-foreground">{blog.description}</p>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={refreshMut.isPending}
            onClick={() => refreshMut.mutate(blog.id)}
          >
            <RefreshCw className={`mr-1 h-4 w-4 ${refreshMut.isPending ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Posts */}
        {isLoading ? (
          <div className={cn(
            "grid gap-4",
            readerOpen ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3"
          )}>
            {Array.from({ length: 6 }).map((_, i) => (
              <PostCardSkeleton key={i} />
            ))}
          </div>
        ) : data && data.posts.length > 0 ? (
          <>
            <div className={cn(
              "grid gap-4",
              readerOpen ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3"
            )}>
              {data.posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  selected={post.id === selectedPostId}
                  onSelect={setSelectedPostId}
                />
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
                {isFetching && <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Load More
              </Button>
            </div>
          </>
        ) : (
          <div className="py-16 text-center text-muted-foreground">
            No posts found for this blog.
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
