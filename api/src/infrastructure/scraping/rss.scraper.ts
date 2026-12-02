// src/infrastructure/scraping/rss.scraper.ts
// Primary strategy: parse RSS / Atom feeds for blog posts
import Parser from "rss-parser";
import * as cheerio from "cheerio";
import { clampToNow, SCRAPER_HEADERS } from "./utils.js";
import { withSpan } from "../../config/telemetry.js";
import { logger } from "../../config/logger.js";

export interface ScrapedPost {
  title: string;
  link: string;
  summary: string;
  content: string;
  author: string;
  tags: string[];
  publishedAt: Date;
  externalId: string | null;
  thumbnail: string | null;
}

const parser = new Parser({
  timeout: 15_000,
  headers: SCRAPER_HEADERS,
});

/**
 * Attempt to discover an RSS/Atom feed URL from a given page URL.
 * Returns the feed URL or null if no feed is found.
 */
export async function discoverFeedUrl(pageUrl: string): Promise<string | null> {
  return withSpan("scraper.discoverFeedUrl", { "scraper.pageUrl": pageUrl }, async (span) => {
  const base = pageUrl.replace(/\/$/, "");
  const { origin } = new URL(pageUrl);

  // 1. Common feed path conventions appended to the given URL
  const candidates = [
    base + "/feed",
    base + "/rss",
    base + "/feed.xml",
    base + "/rss.xml",
    base + "/atom.xml",
    base + "/index.xml",
  ];

  for (const url of candidates) {
    try {
      await parser.parseURL(url);
      span.setAttribute("scraper.discoveredFeedUrl", url);
      return url; // valid feed found
    } catch {
      // Not a valid feed — try next
    }
  }

  // Try parsing the page URL directly (might already be a feed)
  try {
    await parser.parseURL(pageUrl);
    span.setAttribute("scraper.discoveredFeedUrl", pageUrl);
    return pageUrl;
  } catch {
    // Not a feed — continue to root / autodiscovery
  }

  // 2. Try common feed paths at the site root (for sites like developers.openai.com/blog
  //    where the feed lives at the root /rss.xml rather than under /blog/)
  if (base !== origin) {
    const rootCandidates = [
      origin + "/feed",
      origin + "/rss",
      origin + "/feed.xml",
      origin + "/rss.xml",
      origin + "/atom.xml",
      origin + "/index.xml",
    ];

    for (const url of rootCandidates) {
      try {
        await parser.parseURL(url);
        span.setAttribute("scraper.discoveredFeedUrl", url);
        logger.info(`Feed discovered at site root: ${url}`);
        return url;
      } catch {
        // Not a valid feed — try next
      }
    }
  }

  // 3. HTML <link> autodiscovery — parse the page for <link rel="alternate" type="application/rss+xml|atom+xml">
  const autodiscovered = await discoverFeedFromHtml(pageUrl);
  if (autodiscovered) {
    try {
      await parser.parseURL(autodiscovered);
      span.setAttribute("scraper.discoveredFeedUrl", autodiscovered);
      logger.info(`Feed autodiscovered via <link> tag: ${autodiscovered}`);
      return autodiscovered;
    } catch {
      // Advertised feed URL is invalid — continue
    }
  }

  span.setAttribute("scraper.feedDiscovered", false);
  return null;
  });
}

/**
 * Attempt to discover a plain-text / LLM-formatted feed from a page URL.
 * Checks common `.txt` patterns and returns the URL if it looks like a
 * structured text digest (contains markdown ## headings).
 */
export async function discoverTxtFeedUrl(
  pageUrl: string
): Promise<string | null> {
  const base = pageUrl.replace(/\/$/, "");
  // Try specific feed paths before /llms.txt, which is typically a site index
  const candidates = [
    base + "/daily-ai-news-llms.txt",
    base + "/feed.txt",
    base + "/rss.txt",
    base + "/llms.txt",
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: SCRAPER_HEADERS,
        signal: AbortSignal.timeout(10_000),
      });
      const ct = res.headers.get("content-type") ?? "";
      if (!res.ok || !ct.includes("text/plain")) continue;
      const body = await res.text();
      // Must contain ## headings to be a structured text feed
      if (!(/^## .+/m.test(body))) continue;
      // For /llms.txt (site index), require actual feed content like [Read more]
      // links; skip if it only contains navigation lists (- [link] items)
      if (url.endsWith("/llms.txt")) {
        const hasReadMoreLinks = /\[Read more\]\(https?:\/\//i.test(body);
        if (!hasReadMoreLinks) continue;
      }
      return url;
    } catch {
      // Not a valid feed — try next
    }
  }
  return null;
}

/**
 * Check if an RSS/Atom feed exists at common paths — WITHOUT robots.txt gating.
 * Used for URL validation: we just want to know if a feed is present,
 * not whether robots.txt allows fetching it.
 */
export async function checkRssFeedExists(
  pageUrl: string
): Promise<string | null> {
  const base = pageUrl.replace(/\/$/, "");
  const { origin } = new URL(pageUrl);
  const candidates = [
    base + "/feed",
    base + "/rss",
    base + "/feed.xml",
    base + "/rss.xml",
    base + "/atom.xml",
    base + "/index.xml",
  ];

  for (const url of candidates) {
    try {
      await parser.parseURL(url);
      return url;
    } catch {
      // Not a valid feed — try next
    }
  }

  // Try parsing the page URL directly (might already be a feed)
  try {
    await parser.parseURL(pageUrl);
    return pageUrl;
  } catch {
    // Not a feed — continue to root / autodiscovery
  }

  // Try common feed paths at the site root
  if (base !== origin) {
    const rootCandidates = [
      origin + "/feed",
      origin + "/rss",
      origin + "/feed.xml",
      origin + "/rss.xml",
      origin + "/atom.xml",
      origin + "/index.xml",
    ];

    for (const url of rootCandidates) {
      try {
        await parser.parseURL(url);
        return url;
      } catch {
        // Not a valid feed — try next
      }
    }
  }

  // HTML <link> autodiscovery
  const autodiscovered = await discoverFeedFromHtml(pageUrl);
  if (autodiscovered) {
    try {
      await parser.parseURL(autodiscovered);
      return autodiscovered;
    } catch {
      // Advertised feed URL is invalid — continue
    }
  }

  return null;
}

/**
 * Check if a plain-text / LLM-formatted feed exists — WITHOUT robots.txt gating.
 * Used for URL validation only.
 */
export async function checkTxtFeedExists(
  pageUrl: string
): Promise<string | null> {
  const base = pageUrl.replace(/\/$/, "");
  // Try specific feed paths before /llms.txt, which is typically a site index
  const candidates = [
    base + "/daily-ai-news-llms.txt",
    base + "/feed.txt",
    base + "/rss.txt",
    base + "/llms.txt",
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: SCRAPER_HEADERS,
        signal: AbortSignal.timeout(10_000),
      });
      const ct = res.headers.get("content-type") ?? "";
      if (!res.ok || !ct.includes("text/plain")) continue;
      const body = await res.text();
      if (!(/^## .+/m.test(body))) continue;
      // For /llms.txt (site index), require actual feed content like [Read more]
      if (url.endsWith("/llms.txt")) {
        const hasReadMoreLinks = /\[Read more\]\(https?:\/\//i.test(body);
        if (!hasReadMoreLinks) continue;
      }
      return url;
    } catch {
      // Not a valid feed — try next
    }
  }
  return null;
}

/**
 * Fetch an HTML page and look for `<link rel="alternate" type="application/rss+xml|atom+xml">`
 * in the `<head>`. Returns the first valid absolute feed URL found, or null.
 */
async function discoverFeedFromHtml(pageUrl: string): Promise<string | null> {
  try {
    const res = await fetch(pageUrl, {
      headers: SCRAPER_HEADERS,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;

    const html = await res.text();
    const $ = cheerio.load(html);
    const feedLink = $('link[rel="alternate"][type="application/rss+xml"], link[rel="alternate"][type="application/atom+xml"]')
      .first()
      .attr("href");

    if (!feedLink) return null;

    // Resolve relative URLs against the page origin
    return feedLink.startsWith("http") ? feedLink : new URL(feedLink, pageUrl).toString();
  } catch {
    return null;
  }
}

/**
 * Parse an RSS/Atom feed and return normalised posts.
 * @param feedUrl - Absolute URL to an RSS or Atom feed
 * @param limit  - Max number of items to return
 */
export async function parseRssFeed(
  feedUrl: string,
  limit: number
): Promise<{ title: string; description: string; posts: ScrapedPost[] }> {
  return withSpan("scraper.parseRssFeed", { "scraper.feedUrl": feedUrl, "scraper.limit": limit }, async (span) => {
    try {
      const feed = await parser.parseURL(feedUrl);

      const posts: ScrapedPost[] = (feed.items ?? []).slice(0, limit).map((item) => {
        const contentText = pickLongest(item.content as string | undefined, item["content:encoded"] as string | undefined);
        const snippet = item.contentSnippet?.slice(0, 500) ?? "";
        // Fall back to stripping HTML from content when no plain-text snippet is available
        const summary = snippet || contentText.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
        return {
          title: item.title ?? "(untitled)",
          link: item.link ?? "",
          summary,
          content: contentText,
          author: item.creator ?? item["dc:creator"] ?? "",
          tags: (item.categories ?? []) as string[],
          publishedAt: clampToNow(
            item.isoDate ? new Date(item.isoDate)
            : item.pubDate ? new Date(item.pubDate)
            : new Date()
          ),
          externalId: item.guid ?? item.link ?? null,
          thumbnail: extractThumbnail(item),
        };
      });

      span.setAttribute("scraper.postsCount", posts.length);
      span.setAttribute("scraper.feedTitle", feed.title ?? "");
      logger.info(`Parsed RSS feed: ${feed.title ?? feedUrl}`, undefined, { postsCount: posts.length, feedUrl });

      return {
        title: feed.title ?? "",
        description: feed.description ?? "",
        posts,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown RSS parser error";
      const statusCode = extractStatusCode(message);

      span.setAttribute("scraper.error", message);
      span.setAttribute("scraper.feedUrl", feedUrl);
      if (statusCode !== null) {
        span.setAttribute("scraper.statusCode", statusCode);
      }

      logger.error("Failed to parse RSS feed", undefined, {
        feedUrl,
        statusCode: statusCode ?? "unknown",
        error: message,
      });

      throw err;
    }
  });
}

function extractStatusCode(message: string): number | null {
  const match = message.match(/Status code\s+(\d{3})/i);
  if (!match) return null;

  const code = Number.parseInt(match[1], 10);
  return Number.isNaN(code) ? null : code;
}

/** Pick the longer of two content strings — feeds often have a short excerpt in
 * `content` and the full article in `content:encoded`. */
function pickLongest(a: string | undefined, b: string | undefined): string {
  const sa = (a ?? "").trim();
  const sb = (b ?? "").trim();
  return sa.length >= sb.length ? sa : sb;
}

/** Best-effort thumbnail extraction from feed item */
function extractThumbnail(item: Record<string, unknown>): string | null {
  // media:thumbnail or enclosure
  const media = item["media:thumbnail"] as { $?: { url?: string } } | undefined;
  if (media?.$?.url) return media.$.url;

  const enclosure = item.enclosure as { url?: string; type?: string } | undefined;
  if (enclosure?.type?.startsWith("image")) return enclosure.url ?? null;

  return null;
}
