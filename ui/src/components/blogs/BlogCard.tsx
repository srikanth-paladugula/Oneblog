// src/components/blogs/BlogCard.tsx — Card displaying a tracked blog
import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { Trash2, RefreshCw, ExternalLink, Pencil, Check, X, AlertTriangle, Loader2, Share2 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useDeleteBlog, useRefreshBlog, useUpdateBlog, useBlogDeleteInfo } from "@/hooks/use-blogs";
import { ShareBlogDialog } from "@/components/blogs/ShareBlogDialog";
import { cn } from "@/lib/utils";
import type { Blog } from "@/lib/api";

interface Props {
  blog: Blog;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

export function BlogCard({ blog, selectable, selected, onToggleSelect }: Props) {
  const deleteMut = useDeleteBlog();
  const refreshMut = useRefreshBlog();
  const updateMut = useUpdateBlog();

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const deleteInfo = useBlogDeleteInfo(deleteDialogOpen ? blog.id : null);

  const displayTitle = blog.users?.[0]?.customTitle || blog.title || "";

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(displayTitle);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const saveTitle = () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === displayTitle) {
      setEditing(false);
      setDraft(displayTitle);
      return;
    }
    updateMut.mutate(
      { id: blog.id, title: trimmed },
      { onSuccess: () => setEditing(false) }
    );
  };

  const cancelEdit = () => {
    setEditing(false);
    setDraft(displayTitle);
  };

  const lastFetched = blog.lastFetched
    ? new Date(blog.lastFetched).toLocaleString()
    : "Never";

  return (
    <Card className={cn("animate-fade-in", selectable && selected && "ring-2 ring-primary/40 border-primary/30")}>
      <CardHeader>
        <div className="flex items-start gap-3">
          {selectable && (
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect?.(blog.id)}
              className="mt-1.5 h-4 w-4 rounded border-gray-300 accent-primary cursor-pointer"
              aria-label={`Select ${displayTitle || blog.url}`}
            />
          )}
          {blog.faviconUrl && (
            <img src={blog.faviconUrl} alt={`${blog.title || "Blog"} icon`} className="mt-1 h-8 w-8 rounded" />
          )}
          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="flex items-center gap-1">
                <Input
                  ref={inputRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveTitle();
                    if (e.key === "Escape") cancelEdit();
                  }}
                  className="h-7 text-sm"
                  aria-label="Blog title"
                />
                <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={saveTitle} disabled={updateMut.isPending} aria-label="Save title">
                  <Check className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={cancelEdit} aria-label="Cancel edit">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <CardTitle className="text-base flex items-center gap-1 group">
                <Link to={`/blogs/${blog.id}`} className="hover:text-primary transition-colors">
                  {displayTitle || blog.url}
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => { setDraft(displayTitle); setEditing(true); }}
                  aria-label="Edit blog title"
                >
                  <Pencil className="h-3 w-3" />
                </Button>
              </CardTitle>
            )}
            <CardDescription className="line-clamp-2 mt-1.5 text-xs leading-relaxed">
              {blog.description || blog.url}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardFooter className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span>{blog._count?.posts ?? 0} posts</span>
          <span>Last fetched: {lastFetched}</span>
        </div>
        <div className="flex items-center gap-1">
          <a href={blog.url} target="_blank" rel="noopener noreferrer">
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Open blog URL">
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </a>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={refreshMut.isPending}
            onClick={() => refreshMut.mutate(blog.id)}
            aria-label="Refresh blog"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshMut.isPending ? "animate-spin" : ""}`} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setShareDialogOpen(true)}
            aria-label="Share blog"
          >
            <Share2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:text-destructive"
            disabled={deleteMut.isPending}
            onClick={() => setDeleteDialogOpen(true)}
            aria-label="Delete blog"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardFooter>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Remove Blog Source
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to remove <strong>{displayTitle || blog.url}</strong>?
            </DialogDescription>
          </DialogHeader>

          <div className="text-sm text-muted-foreground space-y-1">
            {deleteInfo.isLoading ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking impact...
              </div>
            ) : deleteInfo.data ? (
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>{deleteInfo.data.postCount}</strong> post{deleteInfo.data.postCount !== 1 ? "s" : ""} will be
                  removed from your feed
                </li>
                {deleteInfo.data.bookmarkedPostCount > 0 && (
                  <li className="text-destructive font-medium">
                    <strong>{deleteInfo.data.bookmarkedPostCount}</strong> bookmarked post
                    {deleteInfo.data.bookmarkedPostCount !== 1 ? "s" : ""} will be removed from your bookmarks
                  </li>
                )}
              </ul>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMut.isPending || deleteInfo.isLoading}
              onClick={() => {
                deleteMut.mutate(blog.id, {
                  onSuccess: () => setDeleteDialogOpen(false),
                });
              }}
            >
              {deleteMut.isPending ? "Removing..." : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ShareBlogDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        blogIds={[blog.id]}
        blogCount={1}
      />
    </Card>
  );
}
