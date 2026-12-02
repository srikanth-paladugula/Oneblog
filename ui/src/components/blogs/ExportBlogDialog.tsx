// src/components/blogs/ExportBlogDialog.tsx — Export selected blogs to CSV
import { useState } from "react";
import { Download, Check } from "lucide-react";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Blog } from "@/lib/api";

interface Props {
  blogs: Blog[];
}

export function ExportBlogDialog({ blogs }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set(blogs.map((b) => b.id)));

  const allSelected = selected.size === blogs.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(blogs.map((b) => b.id)));
    }
  };

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExport = () => {
    const rows = blogs
      .filter((b) => selected.has(b.id))
      .map((b) => ({
        url: b.url,
        title: b.users?.[0]?.customTitle || b.title || "",
      }));

    const csv = Papa.unparse(rows, { header: true });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oneblog-sources-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  };

  // Reset selection when dialog opens
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) setSelected(new Set(blogs.map((b) => b.id)));
    setOpen(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={blogs.length === 0}>
          <Download className="mr-1.5 h-4 w-4" />
          Export
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Export Blogs</DialogTitle>
          <DialogDescription>
            Select which blogs to include in the CSV export.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-1 py-2">
          {/* Select all toggle */}
          <button
            type="button"
            onClick={toggleAll}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-accent transition-colors"
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                allSelected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-muted-foreground/40"
              }`}
            >
              {allSelected && <Check className="h-3.5 w-3.5" />}
            </span>
            <span className="font-medium">Select All ({blogs.length})</span>
          </button>

          <div className="border-t my-1" />

          {blogs.map((blog) => {
            const checked = selected.has(blog.id);
            const displayTitle = blog.users?.[0]?.customTitle || blog.title || blog.url;
            return (
              <button
                key={blog.id}
                type="button"
                onClick={() => toggle(blog.id)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-accent transition-colors"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/40"
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </span>
                <div className="flex items-center gap-2 min-w-0">
                  {blog.faviconUrl && (
                    <img src={blog.faviconUrl} alt="" className="h-4 w-4 rounded shrink-0" />
                  )}
                  <span className="truncate">{displayTitle}</span>
                </div>
              </button>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={selected.size === 0}>
            <Download className="mr-1.5 h-4 w-4" />
            Export {selected.size} blog{selected.size !== 1 ? "s" : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
