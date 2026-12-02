// src/pages/tabs/PaperManageTab.tsx — Manage paper feed sources (add / list / delete)
import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useBlogs, useAddBlog } from "@/hooks/use-blogs";
import { BlogCard } from "@/components/blogs/BlogCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function PaperManageTab() {
  const { data: feeds, isLoading } = useBlogs("paper");

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const addFeed = useAddBlog();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    try {
      await addFeed.mutateAsync({
        url: url.trim(),
        title: title.trim() || undefined,
        type: "paper",
      });
      setUrl("");
      setTitle("");
    } catch {
      // Error available via addFeed.error
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Manage Paper Feeds</h1>
        <p className="pt-1 text-xs text-muted-foreground">
          Add paper feed URLs (e.g. arXiv RSS). Papers are fetched automatically.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <Input
          type="url"
          placeholder="https://rss.arxiv.org/rss/cs.ai"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
          className="flex-1 min-w-[200px]"
          aria-label="Paper feed URL"
        />
        <Input
          type="text"
          placeholder="Feed name (optional)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-48"
          aria-label="Feed name"
        />
        <Button type="submit" disabled={addFeed.isPending}>
          {addFeed.isPending ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Plus className="mr-1 h-4 w-4" />
          )}
          Add Feed
        </Button>
        {addFeed.isError && (
          <p className="w-full text-sm text-destructive">
            {addFeed.error.message}
          </p>
        )}
      </form>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-lg" />
          ))}
        </div>
      ) : feeds && feeds.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {feeds.map((feed) => (
            <BlogCard key={feed.id} blog={feed} />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center text-muted-foreground">
          <p className="text-lg">No paper feeds yet</p>
          <p className="mt-1 text-sm">
            Use the form above to add an arXiv or other paper RSS feed.
          </p>
        </div>
      )}
    </div>
  );
}
