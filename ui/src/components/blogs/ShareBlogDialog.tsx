// src/components/blogs/ShareBlogDialog.tsx — Share selected blogs with another user
import { useState, useEffect, useMemo } from "react";
import { Share2, Search, Loader2, CheckCircle, User } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchUsers, useShareBlogs } from "@/hooks/use-shares";
import type { UserSearchResult } from "@/lib/api";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blogIds: string[];
  blogCount: number;
}

export function ShareBlogDialog({ open, onOpenChange, blogIds, blogCount }: Props) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ shared: number; skipped: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: users, isLoading: searchLoading } = useSearchUsers(debouncedQuery);
  const shareMut = useShareBlogs();

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Reset state when dialog opens/closes
  useEffect(() => {
    if (open) {
      setQuery("");
      setDebouncedQuery("");
      setSelectedUser(null);
      setMessage("");
      setResult(null);
      setError(null);
    }
  }, [open]);

  const handleShare = () => {
    if (!selectedUser) return;
    setError(null);
    shareMut.mutate(
      { receiverId: selectedUser.id, blogIds, message: message.trim() || undefined },
      {
        onSuccess: (data) => setResult(data),
        onError: (err) => setError(err instanceof Error ? err.message : "Could not share blogs"),
      }
    );
  };

  const filteredUsers = useMemo(() => users ?? [], [users]);

  // Success view
  if (result) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-500" />
              Blogs Shared
            </DialogTitle>
            <DialogDescription>
              {result.shared > 0
                ? `${result.shared} blog${result.shared !== 1 ? "s" : ""} shared with ${selectedUser?.firstName} ${selectedUser?.lastName}.`
                : "No new blogs were shared."}
              {result.skipped > 0 && ` ${result.skipped} skipped (already shared or in their library).`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-5 w-5" />
            Share {blogCount} Blog{blogCount !== 1 ? "s" : ""}
          </DialogTitle>
          <DialogDescription>
            Search for a user to share the selected blogs with.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* User search */}
          {!selectedUser ? (
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name or email..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                  autoFocus
                />
              </div>
              {searchLoading && debouncedQuery.length >= 2 && (
                <div className="flex items-center justify-center py-4 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Searching...
                </div>
              )}
              {filteredUsers.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-black/[0.06] dark:border-white/[0.08]">
                  {filteredUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => setSelectedUser(user)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent transition-colors text-left"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <User className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {user.firstName} {user.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {user.maskedEmail}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {debouncedQuery.length >= 2 && !searchLoading && filteredUsers.length === 0 && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  No users found matching &quot;{debouncedQuery}&quot;
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Selected user chip */}
              <div className="flex items-center gap-3 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-accent/50 px-3 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <User className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">
                    {selectedUser.firstName} {selectedUser.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {selectedUser.maskedEmail}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedUser(null)}
                  className="text-xs"
                >
                  Change
                </Button>
              </div>

              {/* Optional message */}
              <div>
                <label htmlFor="share-message" className="text-sm font-medium text-muted-foreground">
                  Message (optional)
                </label>
                <textarea
                  id="share-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Add a note about why you're sharing these blogs..."
                  maxLength={500}
                  rows={3}
                  className="mt-1.5 w-full rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-transparent px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <p className="mt-1 text-xs text-muted-foreground text-right">
                  {message.length}/500
                </p>
              </div>
            </div>
          )}

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!selectedUser || shareMut.isPending}
            onClick={handleShare}
          >
            {shareMut.isPending ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Sharing...
              </>
            ) : (
              <>
                <Share2 className="mr-1.5 h-4 w-4" />
                Share {blogCount} Blog{blogCount !== 1 ? "s" : ""}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
