// src/components/posts/PostCard.tsx — Card displaying a single blog post
import { Calendar, User } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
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

export function PostCard({ post, selected, onSelect }: Props) {
  const date = new Date(post.publishedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <Card
      data-post-id={post.id}
      className={cn(
        "animate-fade-in flex flex-col group cursor-pointer transition-all duration-300 relative overflow-hidden",
        selected && "ring-2 ring-primary/40 border-primary/30",
        post.isRead && "opacity-70"
      )}
      onClick={() => onSelect?.(post.id)}
      aria-label={post.title}
    >
      <span className="sr-only">{post.isRead ? "Read" : "Unread"}</span>
      <CardHeader className="flex-1 pr-12 sm:pr-16 pb-3">
        <div className="mb-2.5">
          <PostIcon title={post.title} size="lg" />
        </div>
        <CardTitle className="text-sm font-semibold leading-snug line-clamp-2">
          <span className="hover:text-primary transition-colors">
            {post.title}
          </span>
        </CardTitle>
        <CardDescription className="line-clamp-3 text-xs leading-relaxed mt-1">{post.summary}</CardDescription>
      </CardHeader>

      <CardContent className="pt-0 pb-3" onClick={(e) => e.stopPropagation()}>
        <TagEditor postId={post.id} tags={post.tags} variant="full" />
      </CardContent>

      <CardFooter className="flex items-center gap-2 text-[11px] text-muted-foreground/80">
        <div className="flex items-center gap-3">
          {/* Blog favicon + name */}
          {post.blog && (
            <span className="flex items-center gap-1">
              {post.blog.faviconUrl && (
                <img src={post.blog.faviconUrl} alt={post.blog.title} className="h-4 w-4 rounded" />
              )}
              <span className="font-medium">{post.blog.title}</span>
            </span>
          )}

          {/* Author */}
          {post.author && (
            <span className="flex items-center gap-1">
              <User className="h-3 w-3" />
              {post.author}
            </span>
          )}
        </div>
      </CardFooter>

      {/* Read progress — absolute top-right */}
      <div className="absolute top-2 right-2" onClick={(e) => e.stopPropagation()}>
        <ReadProgressIcon percentage={post.readPercentage ?? 0} />
      </div>

      {/* Date + Bookmark — absolute bottom-right */}
      <div className="absolute bottom-2 right-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Calendar className="h-3 w-3" />
          {date}
        </span>
        <BookmarkButton postId={post.id} />
      </div>
    </Card>
  );
}
