// src/components/posts/PostReader.tsx — Right-side reading panel for a selected post
import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { X, ExternalLink, Calendar, User, Loader2, Maximize2, Minimize2, CheckCircle2, Sparkles, ChevronDown, ChevronUp, AlertCircle, RefreshCw } from "lucide-react";
import DOMPurify from "dompurify";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { PostIcon } from "./PostIcon";
import { BookmarkButton } from "./BookmarkButton";
import { usePost, useUpdateReadProgress, useMarkAsRead, useMarkAsUnread, useGenerateSummary } from "@/hooks/use-posts";
import { cn } from "@/lib/utils";

// SVG icon strings for the copy button (avoids needing React components in static HTML)
const COPY_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
const CHECK_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

/** Wrap <pre> blocks in the HTML string with macOS-style code windows */
function wrapPreBlocks(html: string): string {
  const titlebar = `<div class="code-window-titlebar"><div style="display:flex;align-items:center;gap:6px"><span class="code-dot code-dot-red"></span><span class="code-dot code-dot-yellow"></span><span class="code-dot code-dot-green"></span></div><button type="button" class="code-copy-btn" aria-label="Copy code">${COPY_ICON}</button></div>`;
  // Wrap each <pre>...</pre> in a code-window container with a titlebar
  return html.replace(/<pre(\s|>)/g, `<div class="code-window">${titlebar}<pre$1`).replace(/<\/pre>/g, `</pre></div>`);
}

/** Resolve relative URLs in HTML to absolute URLs based on the post origin */
function resolveRelativeUrls(html: string, baseUrl: string): string {
  let origin: string;
  try {
    const u = new URL(baseUrl);
    origin = u.origin;      // e.g. https://example.com
  } catch {
    return html;             // invalid URL — return as-is
  }

  // Fix src="/..." and href="/..."  (protocol-relative and root-relative)
  return html
    .replace(/(src|href)="\/\//g, `$1="https://`)          // //cdn.example.com → https://
    .replace(/(src|href)="\/(?!\/)/g, `$1="${origin}/`);    // /images/foo.png  → https://example.com/images/foo.png
}

interface Props {
  postId: string;
  onClose: () => void;
  maximized?: boolean;
  onToggleMaximize?: () => void;
}

function StableHtmlContent({ html }: { html: string }) {
  const contentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.innerHTML = html;
  }, [html]);

  return (
    <article
      ref={contentRef}
      className="prose prose-sm dark:prose-invert max-w-none prose-img:rounded-md prose-a:text-primary"
    />
  );
}

export function PostReader({ postId, onClose, maximized, onToggleMaximize }: Props) {
  const { data: post, isLoading } = usePost(postId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSentRef = useRef(0);
  const progressPausedRef = useRef(false);
  const updateProgress = useUpdateReadProgress();
  const markAsReadMutation = useMarkAsRead();
  const markAsUnreadMutation = useMarkAsUnread();

  const date = post
    ? new Date(post.publishedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "";

  const sanitizedContent = useMemo(() => {
    if (!post) return "";
    const raw = post.content || post.summary;
    const resolved = resolveRelativeUrls(raw, post.link);

    // Add afterSanitizeAttributes hook to handle broken images gracefully
    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      if (node.tagName === "IMG") {
        node.setAttribute("loading", "lazy");
        // Hide broken images via CSS fallback (no onerror for security)
        if (!node.getAttribute("alt")) node.setAttribute("alt", "");
      }
      if (node.tagName === "A") {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
      // Strip inline styles from all elements so our prose CSS applies consistently.
      // Source blogs (especially Google Docs-based ones like MIT Tech Review) inject
      // font-size, font-family, line-height, margins, white-space, etc. that override
      // our theme. Only preserve styles on links (text-decoration).
      if (node.tagName !== "A") {
        node.removeAttribute("style");
      }
    });

    const clean = DOMPurify.sanitize(resolved, {
      ALLOWED_TAGS: [
        "p", "a", "strong", "em", "b", "i", "u", "br", "hr",
        "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6",
        "blockquote", "code", "pre", "img", "figure", "figcaption",
        "table", "thead", "tbody", "tr", "th", "td",
        "span", "div", "section", "article",
        "details", "summary",
      ],
      ALLOWED_ATTR: [
        "href", "src", "alt", "title", "class", "target", "rel",
        "width", "height", "loading", "style",
      ],
      // Allow safe inline CSS (needed for syntax-highlighted code blocks)
      ALLOW_UNKNOWN_PROTOCOLS: false,
    });

    DOMPurify.removeAllHooks();
    return wrapPreBlocks(clean);
  }, [post?.content, post?.summary, post?.link]);

  // Event delegation for copy buttons inside code windows
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const handleClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".code-copy-btn");
      if (!btn) return;
      const pre = btn.closest(".code-window")?.querySelector("pre");
      if (!pre) return;

      navigator.clipboard.writeText(pre.textContent ?? "").then(() => {
        btn.innerHTML = CHECK_ICON;
        btn.setAttribute("aria-label", "Copied");
        setTimeout(() => {
          btn.innerHTML = COPY_ICON;
          btn.setAttribute("aria-label", "Copy code");
        }, 2000);
      });
    };

    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, []);

  // Scroll-based read progress tracking (debounced every 3s)
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !postId || progressPausedRef.current) return;
    const pct = Math.min(
      100,
      Math.round(((el.scrollTop + el.clientHeight) / el.scrollHeight) * 100)
    );
    // Only send if changed by at least 5% to reduce API calls
    if (pct - lastSentRef.current >= 5 || pct === 100) {
      clearTimeout(progressTimerRef.current);
      progressTimerRef.current = setTimeout(() => {
        lastSentRef.current = pct;
        updateProgress.mutate({ id: postId, percentage: pct });
      }, 3000);
    }
  }, [postId, updateProgress]);

  // Reset scroll position when switching posts
  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [postId]);

  // Reset tracking state when post changes
  useEffect(() => {
    lastSentRef.current = post?.readPercentage ?? 0;
    // Resume scroll tracking when post changes or is marked read again
    if (!post?.isRead) {
      // Keep paused if we just marked unread (progressPausedRef stays true)
    } else {
      progressPausedRef.current = false;
    }
    return () => clearTimeout(progressTimerRef.current);
  }, [postId, post?.readPercentage, post?.isRead]);

  // Reset pause when switching posts
  useEffect(() => {
    progressPausedRef.current = false;
  }, [postId]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        Post not found
      </div>
    );
  }

  const hasContent = sanitizedContent.trim().length > 0;

  return (
    <div className="flex h-full flex-col">
      {/* Header bar */}
      <div className="flex items-center gap-2 border-b border-black/[0.06] dark:border-white/[0.08] px-4 py-2 bg-white/40 dark:bg-white/[0.02] backdrop-blur-lg" role="toolbar" aria-label="Reader controls">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {post.blog?.faviconUrl && (
            <img src={post.blog.faviconUrl} alt={post.blog.title ?? "Blog"} className="h-4 w-4 rounded shrink-0" />
          )}
          <span className="text-sm font-medium truncate">
            {post.title}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <BookmarkButton postId={post.id} size="sm" />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-8 w-8", post.isRead && "text-green-500")}
                aria-label={post.isRead ? "Mark as unread" : "Mark as read"}
                disabled={markAsReadMutation.isPending || markAsUnreadMutation.isPending}
                onClick={() => {
                  if (post.isRead) {
                    // Pause scroll tracking so it doesn't immediately re-mark as read
                    progressPausedRef.current = true;
                    clearTimeout(progressTimerRef.current);
                    markAsUnreadMutation.mutate(post.id);
                  } else {
                    markAsReadMutation.mutate(post.id);
                  }
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{post.isRead ? "Mark as unread" : "Mark as read"}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <a href={post.link} target="_blank" rel="noopener noreferrer">
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Open original article">
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </a>
              </span>
            </TooltipTrigger>
            <TooltipContent>Open original</TooltipContent>
          </Tooltip>
          {onToggleMaximize && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onToggleMaximize} aria-label={maximized ? "Minimize reader" : "Maximize reader"}>
                  {maximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{maximized ? "Minimize" : "Maximize"}</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Close reader">
                <X className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Close</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Read progress bar */}
      <div className="h-1 bg-black/[0.04] dark:bg-white/[0.06]" role="progressbar" aria-valuenow={post.readPercentage ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label="Read progress">
        <div
          className={cn(
            "h-full transition-all duration-300",
            post.isRead ? "bg-green-500" : "bg-gradient-to-r from-blue-500 to-indigo-500"
          )}
          style={{ width: `${post.readPercentage ?? 0}%` }}
        />
      </div>

      {/* Scrollable content */}
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-6 py-5">
        <div className={maximized ? "mx-auto max-w-3xl" : undefined}>
        {/* Title row with inline icon */}
        <div className="flex items-start gap-3 mb-3">
          <PostIcon title={post.title} size="sm" />
          <h1 className="text-lg font-bold leading-snug tracking-tight">{post.title}</h1>
        </div>

        {/* Meta + tags — compact single row */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground/80 mb-4">
          {post.author && (
            <span className="flex items-center gap-1">
              <User className="h-3 w-3" />
              {post.author}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {date}
          </span>
          {post.tags.length > 0 && (
            <>
              <span className="text-muted-foreground/40">·</span>
              {post.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="text-[10px] py-0">
                  {tag}
                </Badge>
              ))}
            </>
          )}
        </div>

        <Separator className="mb-5" />

        {/* AI Summary section */}
        <AiSummarySection postId={post.id} aiSummary={post.aiSummary ?? null} />

        {/* Article content */}
        {hasContent ? (
          <StableHtmlContent html={sanitizedContent} />
        ) : (
          <div className="space-y-3 text-muted-foreground">
            <p>{post.summary || "No content available for this post."}</p>
            <a
              href={post.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Read on original site
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  AI Summary collapsible section
// ═══════════════════════════════════════════════════════════

function AiSummarySection({ postId, aiSummary }: { postId: string; aiSummary: string | null }) {
  const [expanded, setExpanded] = useState(false);
  const generateMut = useGenerateSummary();
  const navigate = useNavigate();

  const hasStoredSummary = !!aiSummary;
  const isNotConfigured = generateMut.error?.message?.includes("not configured");

  return (
    <div className="mb-5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-gradient-to-r from-violet-500/[0.03] to-blue-500/[0.03]">
      {/* Toggle header */}
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors rounded-lg"
        onClick={() => setExpanded(!expanded)}
      >
        <Sparkles className="h-4 w-4 text-violet-500 shrink-0" />
        <span>AI Summary</span>
        {hasStoredSummary && (
          <Badge variant="secondary" className="text-[10px] py-0 ml-1">Available</Badge>
        )}
        <span className="ml-auto">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* Show stored summary */}
          {hasStoredSummary && (
            <div className="rounded-md bg-background/60 p-3 text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown>{aiSummary}</ReactMarkdown>
            </div>
          )}

          {/* Not configured error */}
          {isNotConfigured && (
            <div className="flex items-start gap-2 rounded-md bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <div>
                <p>Summarization API key not configured.</p>
                <button
                  type="button"
                  className="mt-1 text-xs underline hover:no-underline"
                  onClick={() => navigate("/settings")}
                >
                  Configure in Settings
                </button>
              </div>
            </div>
          )}

          {/* General error (not "not configured") */}
          {generateMut.isError && !isNotConfigured && (
            <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <p>{generateMut.error?.message ?? "Summary generation failed"}</p>
            </div>
          )}

          {/* Loading state */}
          {generateMut.isPending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating summary…
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-2">
            {!hasStoredSummary && !generateMut.isPending && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => generateMut.mutate(postId)}
                disabled={generateMut.isPending}
              >
                <Sparkles className="mr-1 h-3.5 w-3.5" />
                Generate Summary
              </Button>
            )}
            {hasStoredSummary && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => generateMut.mutate(postId)}
                disabled={generateMut.isPending}
              >
                <RefreshCw className="mr-1 h-3.5 w-3.5" />
                Regenerate
              </Button>
            )}
            {generateMut.isError && !isNotConfigured && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => generateMut.mutate(postId)}
                disabled={generateMut.isPending}
              >
                <RefreshCw className="mr-1 h-3.5 w-3.5" />
                Try Again
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
