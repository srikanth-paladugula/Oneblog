// src/components/blogs/ImportBlogDialog.tsx — Import blogs from CSV with real-time progress
import { useState, useRef } from "react";
import { Upload, Loader2, CheckCircle, XCircle, Link2, SkipForward, X, AlertCircle, FileText } from "lucide-react";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useImportBlogs, type ImportStatus } from "@/hooks/use-import-blogs";

type DialogState = "idle" | "preview" | "importing" | "complete";

interface ParsedRow {
  url: string;
  title?: string;
  valid: boolean;
}

export function ImportBlogDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [state, setState] = useState<DialogState>("idle");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { start, reset, progress, summary, isImporting, isComplete, error } = useImportBlogs();

  const handleClose = (nextOpen: boolean) => {
    if (isImporting) return; // block close during import
    if (!nextOpen) handleReset();
    onOpenChange(nextOpen);
  };

  const handleReset = () => {
    setState("idle");
    setRows([]);
    setFileError(null);
    reset();
  };

  const handleFile = (file: File) => {
    setFileError(null);

    if (file.size > 1024 * 1024) {
      setFileError("File too large. Maximum 1MB.");
      return;
    }

    if (!file.name.endsWith(".csv")) {
      setFileError("Only .csv files are supported.");
      return;
    }

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const parsed: ParsedRow[] = [];
        const seen = new Set<string>();

        for (const row of result.data as Record<string, string>[]) {
          const url = (row.url || row.URL || row.Url || "").trim();
          if (!url) continue;
          const norm = url.toLowerCase();
          if (seen.has(norm)) continue;
          seen.add(norm);

          let valid = false;
          try {
            const u = new URL(url);
            valid = u.protocol === "http:" || u.protocol === "https:";
          } catch {
            // invalid URL
          }

          parsed.push({
            url,
            title: (row.title || row.Title || row.name || row.Name || "").trim() || undefined,
            valid,
          });
        }

        if (parsed.length === 0) {
          setFileError("No valid rows found. CSV must have a 'url' column.");
          return;
        }

        if (parsed.length > 100) {
          setFileError("Maximum 100 blogs per import. Please split the file.");
          return;
        }

        setRows(parsed);
        setState("preview");
      },
      error: () => {
        setFileError("Failed to parse CSV file.");
      },
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleStartImport = () => {
    const validRows = rows.filter((r) => r.valid);
    if (validRows.length === 0) return;
    setState("importing");
    start(validRows.map((r) => ({ url: r.url, title: r.title })));
  };

  // Advance to complete state when import finishes
  if (state === "importing" && isComplete) {
    setState("complete");
  }

  const validCount = rows.filter((r) => r.valid).length;
  const invalidCount = rows.filter((r) => !r.valid).length;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {state === "idle" && "Import Blogs"}
            {state === "preview" && "Review Import"}
            {state === "importing" && "Importing..."}
            {state === "complete" && "Import Complete"}
          </DialogTitle>
          <DialogDescription>
            {state === "idle" && "Upload a CSV file with blog URLs to import."}
            {state === "preview" && `${validCount} valid blog${validCount !== 1 ? "s" : ""} found${invalidCount > 0 ? `, ${invalidCount} invalid` : ""}.`}
            {state === "importing" && "Processing blogs — please don't close this dialog."}
            {state === "complete" && "All blogs have been processed."}
          </DialogDescription>
        </DialogHeader>

        {/* IDLE: file drop zone */}
        {state === "idle" && (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-muted-foreground/30 p-10 text-center transition-colors hover:border-primary/50 hover:bg-accent/50"
          >
            <FileText className="h-10 w-10 text-muted-foreground/60" />
            <div>
              <p className="text-sm font-medium">
                Drop a CSV file here, or{" "}
                <button
                  type="button"
                  className="text-primary underline underline-offset-2"
                  onClick={() => fileRef.current?.click()}
                >
                  browse
                </button>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                CSV with <code className="rounded bg-muted px-1">url</code> column (and optional <code className="rounded bg-muted px-1">title</code>). Max 1MB, 100 blogs.
              </p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = "";
              }}
            />
            {fileError && (
              <p className="flex items-center gap-1.5 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                {fileError}
              </p>
            )}
          </div>
        )}

        {/* PREVIEW: parsed table */}
        {state === "preview" && (
          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background border-b">
                <tr>
                  <th className="text-left px-3 py-2 w-8">#</th>
                  <th className="text-left px-3 py-2">URL</th>
                  <th className="text-left px-3 py-2">Title</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b ${!row.valid ? "bg-red-50/50 dark:bg-red-500/5" : ""}`}
                  >
                    <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2 max-w-[300px]">
                      <span className={`truncate block ${!row.valid ? "text-destructive" : ""}`}>
                        {row.url}
                      </span>
                      {!row.valid && (
                        <span className="text-xs text-destructive">Invalid URL</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground truncate max-w-[150px]">
                      {row.title || "—"}
                    </td>
                    <td className="px-3 py-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => removeRow(i)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* IMPORTING: progress table */}
        {state === "importing" && (
          <div className="flex-1 overflow-y-auto">
            {/* Progress bar */}
            <div className="mb-3">
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{
                    width: `${((progress.filter((p) => ["added", "linked", "skipped", "error"].includes(p.status)).length) / rows.filter((r) => r.valid).length) * 100}%`,
                  }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {progress.filter((p) => ["added", "linked", "skipped", "error"].includes(p.status)).length} / {rows.filter((r) => r.valid).length} processed
              </p>
            </div>

            <div className="space-y-1">
              {rows.filter((r) => r.valid).map((row, i) => {
                const p = progress.find((pr) => pr.index === i);
                return (
                  <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm">
                    <StatusIcon status={p?.status} />
                    <span className="truncate flex-1 min-w-0">{row.url}</span>
                    <StatusText status={p?.status} reason={p?.reason} postsCount={p?.postsCount} />
                  </div>
                );
              })}
            </div>

            {error && (
              <p className="mt-3 flex items-center gap-1.5 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                {error}
              </p>
            )}
          </div>
        )}

        {/* COMPLETE: summary */}
        {state === "complete" && summary && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <SummaryCard
                icon={<CheckCircle className="h-5 w-5 text-green-500" />}
                label="Added"
                value={summary.added}
                detail={summary.newPostsTotal > 0 ? `${summary.newPostsTotal} posts scraped` : undefined}
              />
              <SummaryCard
                icon={<Link2 className="h-5 w-5 text-blue-500" />}
                label="Linked"
                value={summary.linked}
                detail={summary.existingPostsTotal > 0 ? `${summary.existingPostsTotal} existing posts` : undefined}
              />
              <SummaryCard
                icon={<SkipForward className="h-5 w-5 text-muted-foreground" />}
                label="Skipped"
                value={summary.skipped}
                detail="Already in your library"
              />
              <SummaryCard
                icon={<XCircle className="h-5 w-5 text-destructive" />}
                label="Failed"
                value={summary.failed}
              />
            </div>

            {/* Per-blog results */}
            <div className="max-h-48 overflow-y-auto space-y-1">
              {progress.map((p, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm">
                  <StatusIcon status={p.status} />
                  <span className="truncate flex-1 min-w-0">{p.url}</span>
                  <StatusText status={p.status} reason={p.reason} postsCount={p.postsCount} />
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          {state === "preview" && (
            <>
              <Button variant="outline" onClick={handleReset}>
                Cancel
              </Button>
              <Button onClick={handleStartImport} disabled={validCount === 0}>
                <Upload className="mr-1.5 h-4 w-4" />
                Import {validCount} blog{validCount !== 1 ? "s" : ""}
              </Button>
            </>
          )}
          {state === "complete" && (
            <Button onClick={() => handleClose(false)}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusIcon({ status }: { status?: ImportStatus }) {
  switch (status) {
    case "checking":
    case "validating":
    case "scraping":
      return <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />;
    case "added":
      return <CheckCircle className="h-4 w-4 text-green-500 shrink-0" />;
    case "linked":
      return <Link2 className="h-4 w-4 text-blue-500 shrink-0" />;
    case "skipped":
      return <SkipForward className="h-4 w-4 text-muted-foreground shrink-0" />;
    case "error":
      return <XCircle className="h-4 w-4 text-destructive shrink-0" />;
    default:
      return <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/30 shrink-0" />;
  }
}

function StatusText({ status, reason, postsCount }: { status?: ImportStatus; reason?: string; postsCount?: number }) {
  const cls = "text-xs text-muted-foreground shrink-0";
  switch (status) {
    case "checking":
      return <span className={cls}>Checking...</span>;
    case "validating":
      return <span className={cls}>Validating feed...</span>;
    case "scraping":
      return <span className={cls}>Scraping posts...</span>;
    case "added":
      return <span className="text-xs text-green-600 dark:text-green-400 shrink-0">Added{postsCount ? ` (${postsCount} posts)` : ""}</span>;
    case "linked":
      return <span className="text-xs text-blue-600 dark:text-blue-400 shrink-0">Linked{postsCount ? ` (${postsCount} posts)` : ""}</span>;
    case "skipped":
      return <span className={cls}>{reason || "Already tracking"}</span>;
    case "error":
      return <span className="text-xs text-destructive shrink-0">{reason || "Failed"}</span>;
    default:
      return <span className={cls}>Waiting...</span>;
  }
}

function SummaryCard({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: number; detail?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border p-3">
      {icon}
      <div>
        <p className="text-lg font-semibold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
        {detail && <p className="text-xs text-muted-foreground/80">{detail}</p>}
      </div>
    </div>
  );
}
