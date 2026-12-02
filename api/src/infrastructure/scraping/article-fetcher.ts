// src/infrastructure/scraping/article-fetcher.ts
// Shared utility: fetch full article content (and optionally published date) from a page URL
import type { CheerioAPI } from "cheerio";
import { SCRAPER_HEADERS } from "./utils.js";

/** Result of fetching an article page */
export interface FetchedArticle {
  content: string;
  publishedAt: Date | null;
}

/**
 * Fetch an article page and extract main content HTML plus published date.
 * Returns null if the page cannot be fetched or no content is found.
 */
export async function fetchArticleContent(url: string): Promise<FetchedArticle | null> {
  const { load } = await import("cheerio");

  const res = await fetch(url, {
    headers: SCRAPER_HEADERS,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;

  const html = await res.text();
  const $ = load(html);

  // Extract published date before removing elements
  const publishedAt = extractPublishedDate($);

  // Remove unwanted elements
  $("script, style, nav, header, footer, aside, .sidebar, .comments, .ad, .advertisement, iframe, .social-share, .related-posts").remove();

  // Try to find the article content using common selectors
  const selectors = [
    ".post__content",
    ".post-content",
    ".entry-content",
    ".article-content",
    ".article-body",
    ".article__body",
    ".post-body",
    ".content-body",
    "article",
    '[role="main"]',
    "main",
  ];

  for (const sel of selectors) {
    const el = $(sel).first();
    if (el.length && el.html()?.trim()) {
      return { content: el.html()!.trim(), publishedAt };
    }
  }

  return null;
}

/** Extract published date from common HTML patterns */
function extractPublishedDate($: CheerioAPI): Date | null {
  // 1. <meta property="article:published_time">
  const metaDate = $('meta[property="article:published_time"]').attr("content")
    ?? $('meta[name="date"]').attr("content")
    ?? $('meta[name="publish-date"]').attr("content")
    ?? $('meta[property="og:article:published_time"]').attr("content");
  if (metaDate) {
    const d = new Date(metaDate);
    if (!isNaN(d.getTime())) return d;
  }

  // 2. <time datetime="..."> in article context
  const timeEl = $("article time[datetime], .post time[datetime], .entry time[datetime], time[datetime]").first();
  const dt = timeEl.attr("datetime");
  if (dt) {
    const d = new Date(dt);
    if (!isNaN(d.getTime())) return d;
  }

  // 3. JSON-LD datePublished
  const ldScripts = $('script[type="application/ld+json"]');
  for (let i = 0; i < ldScripts.length; i++) {
    try {
      const ld = JSON.parse($(ldScripts[i]).html() ?? "");
      const dp = ld.datePublished ?? ld.dateCreated;
      if (dp) {
        const d = new Date(dp);
        if (!isNaN(d.getTime())) return d;
      }
    } catch { /* skip malformed LD+JSON */ }
  }

  // 4. Visible "Published [date]" text patterns (common on client-rendered sites)
  const bodyText = $("body").text();
  const publishedTextMatch = bodyText.match(
    /Published\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{1,2},?\s+\d{4})/i
  );
  if (publishedTextMatch) {
    const d = new Date(publishedTextMatch[1]);
    if (!isNaN(d.getTime())) return d;
  }

  // 5. Any "Month DD, YYYY" near top of page (first 2000 chars of text)
  const topText = bodyText.slice(0, 2000);
  const dateTextMatch = topText.match(
    /\b((?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},?\s+\d{4})\b/i
  );
  if (dateTextMatch) {
    const d = new Date(dateTextMatch[1]);
    if (!isNaN(d.getTime())) return d;
  }

  return null;
}
