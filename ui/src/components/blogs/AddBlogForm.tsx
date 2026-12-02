// src/components/blogs/AddBlogForm.tsx — Form to submit a blog URL
import { useState } from "react";
import { Plus, Loader2, CheckCircle, XCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAddBlog, useValidateBlog } from "@/hooks/use-blogs";
import type { UrlValidationResult } from "@/lib/api";

export function AddBlogForm() {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [validation, setValidation] = useState<UrlValidationResult | null>(null);
  const addBlog = useAddBlog();
  const validateBlog = useValidateBlog();

  const handleValidate = async () => {
    if (!url.trim()) return;
    setValidation(null);
    try {
      const result = await validateBlog.mutateAsync(url.trim());
      setValidation(result);
    } catch {
      // Error available via validateBlog.error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    // If not yet validated, validate first
    if (!validation) {
      await handleValidate();
      return;
    }

    // Only allow submit if validation passed
    if (!validation.valid) return;

    try {
      await addBlog.mutateAsync({ url: url.trim(), title: title.trim() || undefined });
      setUrl("");
      setTitle("");
      setValidation(null);
    } catch {
      // Error is available via addBlog.error
    }
  };

  const handleUrlChange = (value: string) => {
    setUrl(value);
    // Reset validation when URL changes
    if (validation) setValidation(null);
  };

  const isValidating = validateBlog.isPending;
  const isAdding = addBlog.isPending;
  const showAddButton = validation?.valid;

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Input
          type="url"
          placeholder="https://example.com/blog"
          value={url}
          onChange={(e) => handleUrlChange(e.target.value)}
          required
          className="flex-1 min-w-[200px]"
          aria-label="Blog URL"
        />
        <Input
          type="text"
          placeholder="Blog name (optional)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-48"
          aria-label="Blog name"
        />
        {!showAddButton ? (
          <Button
            type="button"
            onClick={handleValidate}
            disabled={isValidating || !url.trim()}
          >
            {isValidating ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Search className="mr-1 h-4 w-4" />
            )}
            Validate URL
          </Button>
        ) : (
          <Button type="submit" disabled={isAdding}>
            {isAdding ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-1 h-4 w-4" />
            )}
            Add Blog
          </Button>
        )}
      </div>

      {/* Validation result feedback */}
      {validation && (
        <div
          className={`rounded-2xl border p-3 text-sm backdrop-blur-lg ${
            validation.valid
              ? "border-green-200/60 bg-green-50/80 text-green-800 dark:border-green-500/20 dark:bg-green-500/10 dark:text-green-200"
              : "border-red-200/60 bg-red-50/80 text-red-800 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200"
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 font-medium">
            {validation.valid ? (
              <CheckCircle className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {validation.valid ? "URL is valid — ready to add" : "URL cannot be added"}
          </div>
          <p className="mt-1 text-xs opacity-80">{validation.reason}</p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            <span>
              RSS Feed: {validation.checks.rss.found ? "✓ Found" : "✗ Not found"}
            </span>
            <span>
              llms.txt: {validation.checks.llmsTxt.found ? "✓ Found" : "✗ Not found"}
            </span>
            <span>
              robots.txt:{" "}
              {validation.checks.robotsTxt.exists
                ? validation.checks.robotsTxt.allowsAgent
                  ? "✓ Allows agent"
                  : "✗ Blocks agent"
                : "✗ Not found"}
            </span>
          </div>
        </div>
      )}

      {/* Validation fetch error */}
      {validateBlog.isError && (
        <p className="text-sm text-destructive">
          Validation failed: {validateBlog.error.message}
        </p>
      )}

      {/* Add blog error */}
      {addBlog.isError && (
        <p className="text-sm text-destructive">{addBlog.error.message}</p>
      )}
    </form>
  );
}
