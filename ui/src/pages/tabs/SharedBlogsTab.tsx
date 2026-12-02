// src/pages/tabs/SharedBlogsTab.tsx — View and act on blogs shared with you
import { useState } from "react";
import { CheckSquare, X, Loader2, Inbox, MessageSquare, Check, XCircle, User } from "lucide-react";
import { useSharedBlogs, useAcceptShare, useDismissShare, useBulkShareAction } from "@/hooks/use-shares";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function SharedBlogsTab() {
  const { data: shares, isLoading } = useSharedBlogs("PENDING");
  const acceptMut = useAcceptShare();
  const dismissMut = useDismissShare();
  const bulkMut = useBulkShareAction();

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!shares) return;
    if (selectedIds.size === shares.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(shares.map((s) => s.id)));
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const handleBulkAccept = () => {
    bulkMut.mutate({ ids: [...selectedIds], action: "accept" }, {
      onSuccess: () => exitSelectMode(),
    });
  };

  const handleBulkDismiss = () => {
    bulkMut.mutate({ ids: [...selectedIds], action: "dismiss" }, {
      onSuccess: () => exitSelectMode(),
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (!shares || shares.length === 0) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <Inbox className="mx-auto h-12 w-12 mb-3 opacity-40" />
        <p className="text-lg">No shared blogs</p>
        <p className="mt-1 text-sm">When someone shares blogs with you, they&apos;ll appear here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Selection toolbar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {shares.length} blog{shares.length !== 1 ? "s" : ""} shared with you
        </p>
        {!selectMode && shares.length > 1 && (
          <Button variant="outline" size="sm" onClick={() => setSelectMode(true)}>
            <CheckSquare className="mr-1.5 h-4 w-4" />
            Select
          </Button>
        )}
      </div>

      {selectMode && (
        <div className="flex items-center gap-3 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] backdrop-blur-lg px-4 py-2">
          <Button variant="ghost" size="sm" onClick={toggleSelectAll}>
            {selectedIds.size === shares.length ? "Deselect All" : "Select All"}
          </Button>
          <span className="text-sm text-muted-foreground">
            {selectedIds.size} selected
          </span>
          <div className="flex-1" />
          <Button
            size="sm"
            disabled={selectedIds.size === 0 || bulkMut.isPending}
            onClick={handleBulkAccept}
          >
            {bulkMut.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-1.5 h-4 w-4" />
            )}
            Accept ({selectedIds.size})
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={selectedIds.size === 0 || bulkMut.isPending}
            onClick={handleBulkDismiss}
          >
            <XCircle className="mr-1.5 h-4 w-4" />
            Dismiss ({selectedIds.size})
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={exitSelectMode} aria-label="Exit select mode">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Share cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {shares.map((share) => {
          const blog = share.blog;
          const isAccepting = acceptMut.isPending && acceptMut.variables === share.id;
          const isDismissing = dismissMut.isPending && dismissMut.variables === share.id;

          return (
            <div
              key={share.id}
              className={`relative rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] backdrop-blur-lg p-4 transition-all ${
                selectMode ? "cursor-pointer" : ""
              } ${selectedIds.has(share.id) ? "ring-2 ring-primary" : ""}`}
              onClick={selectMode ? () => toggleSelect(share.id) : undefined}
            >
              {/* Selection checkbox */}
              {selectMode && (
                <div className="absolute top-3 right-3">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                      selectedIds.has(share.id)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40"
                    }`}
                  >
                    {selectedIds.has(share.id) && <Check className="h-3.5 w-3.5" />}
                  </span>
                </div>
              )}

              {/* Blog info */}
              <div className="flex items-start gap-3 mb-3">
                {blog.faviconUrl ? (
                  <img
                    src={blog.faviconUrl}
                    alt=""
                    className="h-8 w-8 rounded shrink-0"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                ) : (
                  <div className="h-8 w-8 rounded bg-muted flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-muted-foreground">
                      {blog.title?.charAt(0)?.toUpperCase() || "?"}
                    </span>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-sm truncate">{blog.title || blog.url}</h3>
                  {blog.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                      {blog.description}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">
                    {blog._count?.posts ?? 0} posts
                  </p>
                </div>
              </div>

              {/* Sender + message */}
              <div className="border-t border-black/[0.04] dark:border-white/[0.06] pt-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <User className="h-3 w-3" />
                  <span>
                    Shared by <span className="font-medium text-foreground">{share.sender.firstName} {share.sender.lastName}</span>
                  </span>
                  <span className="ml-auto">
                    {new Date(share.createdAt).toLocaleDateString()}
                  </span>
                </div>
                {share.message && (
                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground bg-accent/50 rounded-md px-2 py-1.5">
                    <MessageSquare className="h-3 w-3 mt-0.5 shrink-0" />
                    <span className="line-clamp-2">{share.message}</span>
                  </div>
                )}
              </div>

              {/* Actions */}
              {!selectMode && (
                <div className="flex items-center gap-2 mt-3">
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={isAccepting || isDismissing}
                    onClick={() => acceptMut.mutate(share.id)}
                  >
                    {isAccepting ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Add to My Blogs
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={isAccepting || isDismissing}
                    onClick={() => dismissMut.mutate(share.id)}
                  >
                    {isDismissing ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <XCircle className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Not Interested
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
