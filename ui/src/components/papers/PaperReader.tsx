// src/components/papers/PaperReader.tsx — Right-side panel for viewing research papers as PDF
import { useState, useMemo } from "react";
import { X, ExternalLink, Calendar, User, Loader2, Maximize2, Minimize2, FileText } from "lucide-react";
import DOMPurify from "dompurify";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { usePost } from "@/hooks/use-posts";

/** Convert an abstract URL to a PDF URL (e.g. arxiv abs → pdf) */
function getPdfUrl(link: string): string {
  // arXiv: https://arxiv.org/abs/2602.11527 → https://arxiv.org/pdf/2602.11527
  if (link.includes("arxiv.org/abs/")) {
    return link.replace("/abs/", "/pdf/") + "#view=FitH";
  }
  // Fallback: return the link itself (might already be a PDF)
  return link + "#view=FitH";
}

/**
 * Detect devices where iframe PDF rendering doesn't work (iOS, Android).
 * iOS Safari and most mobile browsers only show the first page of an
 * iframe-embedded PDF with no scroll support.
 */
function useIsMobilePdf(): boolean {
  // Check once — UA won't change within a session
  const [isMobile] = useState(() => {
    const ua = navigator.userAgent;
    return /iPhone|iPad|iPod|Android/i.test(ua);
  });
  return isMobile;
}

interface Props {
  postId: string;
  onClose: () => void;
  maximized?: boolean;
  onToggleMaximize?: () => void;
}

export function PaperReader({ postId, onClose, maximized, onToggleMaximize }: Props) {
  const { data: post, isLoading } = usePost(postId);
  const isMobile = useIsMobilePdf();

  const sanitizedContent = useMemo(() => {
    if (!post || !isMobile) return "";
    const raw = post.content || post.summary || "";
    if (!raw) return "";
    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      if (node.tagName === "A") {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
      if (node.tagName !== "IMG" && node.tagName !== "A") {
        node.removeAttribute("style");
      }
    });
    const clean = DOMPurify.sanitize(raw, {
      ALLOWED_TAGS: [
        "p", "a", "strong", "em", "b", "i", "u", "br", "hr",
        "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6",
        "blockquote", "code", "pre", "img", "figure", "figcaption",
        "table", "thead", "tbody", "tr", "th", "td",
        "span", "div", "section", "article",
      ],
      ALLOWED_ATTR: [
        "href", "src", "alt", "title", "class", "target", "rel",
        "width", "height", "loading", "style",
      ],
    });
    DOMPurify.removeAllHooks();
    return clean;
  }, [post?.content, post?.summary, isMobile]);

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
        Paper not found
      </div>
    );
  }

  const pdfUrl = getPdfUrl(post.link);

  const date = new Date(post.publishedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center justify-between border-b px-4 py-2" role="toolbar" aria-label="Paper reader controls">
        <div className="flex flex-col min-w-0 flex-1 mr-2">
          <h2 className="text-sm font-semibold truncate">
            {post.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {post.author && (
              <span className="flex items-center gap-1">
                <User className="h-3 w-3" />
                <span className="truncate max-w-[200px]">{post.author}</span>
              </span>
            )}
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {date}
            </span>
            {post.tags.length > 0 && (
              <>
                <span className="text-muted-foreground/40">·</span>
                {post.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-[10px] py-0">
                    {tag}
                  </Badge>
                ))}
                {post.tags.length > 3 && (
                  <span className="text-[10px] text-muted-foreground">+{post.tags.length - 3}</span>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Open PDF in new tab">
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </a>
              </span>
            </TooltipTrigger>
            <TooltipContent>Open PDF in new tab</TooltipContent>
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

      {/* PDF viewer — iframe on desktop, fallback content + link on mobile */}
      {isMobile ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5">
          <div className={maximized ? "mx-auto max-w-3xl" : undefined}>
            {/* Prominent Open PDF button */}
            <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="block">
              <Button className="w-full gap-2" size="lg">
                <FileText className="h-5 w-5" />
                Open Full PDF
              </Button>
            </a>

            {/* Paper abstract / scraped content */}
            {sanitizedContent ? (
              <article
                className="prose prose-sm dark:prose-invert max-w-none prose-img:rounded-md prose-a:text-primary"
                dangerouslySetInnerHTML={{ __html: sanitizedContent }}
              />
            ) : post.summary ? (
              <p className="text-sm text-muted-foreground leading-relaxed">{post.summary}</p>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
          <iframe
            src={pdfUrl}
            className="h-full w-full border-0"
            title={post.title}
          />
        </div>
      )}
    </div>
  );
}
