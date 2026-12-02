// src/components/posts/PostRow.tsx — Compact horizontal row for list view
import { Calendar, User } from "lucide-react";
import { PostIcon } from "./PostIcon";
import { TagEditor } from "./TagEditor";
import { BookmarkButton } from "./BookmarkButton";
import { ReadProgressIcon } from "./ReadProgressIcon";
import { cn } from "@/lib/utils";
import type { Post } from "@/lib/api";

interface Props {
  post: Post;
  selected?: boolean;
  onSelect?: (id: string) => void;
}

export function PostRow({ post, selected, onSelect }: Props) {
  const date = new Date(post.publishedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <div
      data-post-id={post.id}
      className={cn(
        "group flex items-start gap-3 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.04] backdrop-blur-xl p-3.5 pb-6 transition-all duration-300 hover:bg-white/80 dark:hover:bg-white/[0.07] hover:-translate-y-0.5 hover:shadow-lg cursor-pointer relative overflow-hidden",
        selected && "ring-2 ring-primary/40 border-primary/30 bg-white/80 dark:bg-white/[0.07]",
        post.isRead && "opacity-70"
      )}
      onClick={() => onSelect?.(post.id)}
      aria-label={post.title}
    >
      <span className="sr-only">{post.isRead ? "Read" : "Unread"}</span>
      {/* Post icon */}
      <PostIcon title={post.title} size="sm" />

      {/* Main content */}
      <div className="min-w-0 flex-1">
        <span className="text-sm font-semibold leading-snug hover:text-primary transition-colors line-clamp-1 cursor-pointer pr-12 sm:pr-16">
          {post.title}
        </span>

        {post.summary && (
          <p className="mt-1 text-xs text-muted-foreground/80 line-clamp-1 pr-12 sm:pr-16 leading-relaxed">
            {post.summary}
          </p>
        )}

        {/* Meta row: blog, author, tags */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground/80 pr-24 sm:pr-36">
            {post.blog && (
              <span className="flex items-center gap-1">
                {post.blog.faviconUrl && (
                  <img src={post.blog.faviconUrl} alt={post.blog.title} className="h-3.5 w-3.5 rounded" />
                )}
                <span className="font-medium">{post.blog.title}</span>
              </span>
            )}

            {post.author && (
              <span className="flex items-center gap-1">
                <User className="h-3 w-3" />
                {post.author}
              </span>
            )}

            <span onClick={(e) => e.stopPropagation()}>
              <TagEditor postId={post.id} tags={post.tags} variant="compact" />
            </span>
        </div>
      </div>

      {/* Read progress — absolute top-right */}
      <div className="absolute top-2 right-2" onClick={(e) => e.stopPropagation()}>
        <ReadProgressIcon percentage={post.readPercentage ?? 0} />
      </div>

      {/* Date + Bookmark — absolute bottom-right */}
      <div className="absolute bottom-1.5 right-1.5 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Calendar className="h-3 w-3" />
          {date}
        </span>
        <BookmarkButton postId={post.id} />
      </div>
    </div>
  );
}
