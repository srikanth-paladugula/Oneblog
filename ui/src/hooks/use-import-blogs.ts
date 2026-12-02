// src/hooks/use-import-blogs.ts — SSE-based blog import hook
import { useState, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type ImportStatus = "checking" | "validating" | "scraping" | "linked" | "skipped" | "added" | "error";

export interface ImportProgress {
  index: number;
  url: string;
  status: ImportStatus;
  reason?: string;
  postsCount?: number;
}

export interface ImportSummary {
  total: number;
  added: number;
  linked: number;
  skipped: number;
  failed: number;
  newPostsTotal: number;
  existingPostsTotal: number;
}

export function useImportBlogs() {
  const qc = useQueryClient();
  const [progress, setProgress] = useState<ImportProgress[]>([]);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const start = useCallback(async (blogs: { url: string; title?: string }[]) => {
    setProgress([]);
    setSummary(null);
    setIsImporting(true);
    setIsComplete(false);
    setError(null);

    try {
      // Step 1: POST to create the import
      const { importId } = await api.startImport(blogs);

      // Step 2: Connect to SSE stream
      const es = new EventSource(`/api/blogs/import/${importId}/stream`, {
        withCredentials: true,
      });
      eventSourceRef.current = es;

      // EventSource doesn't send auth cookies by default with some setups,
      // but withCredentials: true handles it. However, Fastify may need
      // the cookie to be sent. We rely on the browser cookie jar here.

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === "progress") {
            setProgress((prev) => {
              const updated = [...prev];
              const existing = updated.findIndex((p) => p.index === data.index);
              const item: ImportProgress = {
                index: data.index,
                url: data.url,
                status: data.status,
                reason: data.reason,
                postsCount: data.postsCount,
              };
              if (existing >= 0) {
                updated[existing] = item;
              } else {
                updated.push(item);
              }
              return updated;
            });
          } else if (data.type === "complete") {
            setSummary(data.summary);
            setIsComplete(true);
            setIsImporting(false);
            es.close();
            eventSourceRef.current = null;
            // Invalidate caches
            qc.invalidateQueries({ queryKey: ["blogs"] });
            qc.invalidateQueries({ queryKey: ["posts"] });
          } else if (data.type === "error") {
            setError(data.message || "Import failed");
            setIsImporting(false);
            es.close();
            eventSourceRef.current = null;
          }
        } catch {
          // Ignore malformed events
        }
      };

      es.onerror = () => {
        if (!isComplete) {
          setError("Connection to import stream lost");
          setIsImporting(false);
        }
        es.close();
        eventSourceRef.current = null;
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start import");
      setIsImporting(false);
    }
  }, [qc]);

  const reset = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setProgress([]);
    setSummary(null);
    setIsImporting(false);
    setIsComplete(false);
    setError(null);
  }, []);

  return { start, reset, progress, summary, isImporting, isComplete, error };
}
