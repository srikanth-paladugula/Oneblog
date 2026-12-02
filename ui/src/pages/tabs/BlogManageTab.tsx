// src/pages/tabs/BlogManageTab.tsx — Manage tracked blogs (add / list / delete / import / export / share)
import { useState } from "react";
import { Upload, Trash2, CheckSquare, X, AlertTriangle, Loader2, Share2 } from "lucide-react";
import { useBlogs, useDeleteBlogs } from "@/hooks/use-blogs";
import { useSharedBlogCount } from "@/hooks/use-shares";
import { BlogCard } from "@/components/blogs/BlogCard";
import { AddBlogForm } from "@/components/blogs/AddBlogForm";
import { ExportBlogDialog } from "@/components/blogs/ExportBlogDialog";
import { ImportBlogDialog } from "@/components/blogs/ImportBlogDialog";
import { ShareBlogDialog } from "@/components/blogs/ShareBlogDialog";
import { SharedBlogsTab } from "./SharedBlogsTab";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

export function BlogManageTab() {
  const { data: blogs, isLoading } = useBlogs("blog");
  const { data: sharedCount } = useSharedBlogCount();
  const [subTab, setSubTab] = useState<"my" | "shared">("my");
  const [importOpen, setImportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const deleteBlogsMut = useDeleteBlogs();

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!blogs) return;
    if (selectedIds.size === blogs.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(blogs.map((b) => b.id)));
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const handleBulkDelete = () => {
    deleteBlogsMut.mutate([...selectedIds], {
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        exitSelectMode();
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manage Blogs</h1>
          <p className="pt-1 text-xs text-muted-foreground">
            Add blog URLs to track. Posts are fetched automatically.
          </p>
        </div>
      </div>

      {/* Sub-tabs: My Blogs / Shared Blogs */}
      <div className="flex items-center gap-1 border-b border-black/[0.06] dark:border-white/[0.08]">
        <button
          type="button"
          onClick={() => { setSubTab("my"); exitSelectMode(); }}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            subTab === "my"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          My Blogs
        </button>
        <button
          type="button"
          onClick={() => { setSubTab("shared"); exitSelectMode(); }}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-2 ${
            subTab === "shared"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Shared Blogs
          {(sharedCount?.count ?? 0) > 0 && (
            <Badge className="h-5 min-w-5 px-1.5 text-[10px]">
              {sharedCount!.count}
            </Badge>
          )}
        </button>
      </div>

      {subTab === "shared" ? (
        <SharedBlogsTab />
      ) : (
        <>
          <div className="flex items-center justify-end gap-2">
            <ExportBlogDialog blogs={blogs ?? []} />
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="mr-1.5 h-4 w-4" />
              Import
            </Button>
            {blogs && blogs.length > 0 && !selectMode && (
              <Button variant="outline" size="sm" onClick={() => setSelectMode(true)}>
                <CheckSquare className="mr-1.5 h-4 w-4" />
                Select
              </Button>
            )}
          </div>

      {/* Selection toolbar */}
      {selectMode && (
        <div className="flex items-center gap-3 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] backdrop-blur-lg px-4 py-2">
          <Button variant="ghost" size="sm" onClick={toggleSelectAll}>
            {selectedIds.size === (blogs?.length ?? 0) ? "Deselect All" : "Select All"}
          </Button>
          <span className="text-sm text-muted-foreground">
            {selectedIds.size} selected
          </span>
          <div className="flex-1" />
          <Button
            variant="destructive"
            size="sm"
            disabled={selectedIds.size === 0}
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="mr-1.5 h-4 w-4" />
            Delete ({selectedIds.size})
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={selectedIds.size === 0}
            onClick={() => setShareOpen(true)}
          >
            <Share2 className="mr-1.5 h-4 w-4" />
            Share ({selectedIds.size})
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={exitSelectMode} aria-label="Exit select mode">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      <AddBlogForm />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : blogs && blogs.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {blogs.map((blog) => (
            <BlogCard
              key={blog.id}
              blog={blog}
              selectable={selectMode}
              selected={selectedIds.has(blog.id)}
              onToggleSelect={toggleSelect}
            />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center text-muted-foreground">
          <p className="text-lg">No blogs tracked yet</p>
          <p className="mt-1 text-sm">Use the form above to add your first blog.</p>
        </div>
      )}

      <ImportBlogDialog open={importOpen} onOpenChange={setImportOpen} />

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Remove {selectedIds.size} Blog{selectedIds.size !== 1 ? "s" : ""}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to remove {selectedIds.size} selected blog{selectedIds.size !== 1 ? "s" : ""}?
              All associated posts will be removed from your feed.
            </DialogDescription>
          </DialogHeader>
          <div className="text-sm text-muted-foreground max-h-40 overflow-y-auto space-y-1">
            <ul className="list-disc pl-5 space-y-0.5">
              {blogs
                ?.filter((b) => selectedIds.has(b.id))
                .map((b) => (
                  <li key={b.id}>
                    {b.users?.[0]?.customTitle || b.title || b.url}
                    <span className="text-muted-foreground/60"> — {b._count?.posts ?? 0} posts</span>
                  </li>
                ))}
            </ul>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteBlogsMut.isPending}
              onClick={handleBulkDelete}
            >
              {deleteBlogsMut.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Removing...
                </>
              ) : (
                `Remove ${selectedIds.size} Blog${selectedIds.size !== 1 ? "s" : ""}`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShareBlogDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        blogIds={[...selectedIds]}
        blogCount={selectedIds.size}
      />
        </>
      )}
    </div>
  );
}
