// src/infrastructure/scraping/html.scraper.ts
// Fallback strategy: scrape blog post links from HTML using Cheerio
import * as cheerio from "cheerio";
import type { ScrapedPost } from "./rss.scraper.js";
import { clampToNow, SCRAPER_HEADERS } from "./utils.js";
import { isAllowedByRobots } from "./robots.js";
import { withSpan } from "../../config/telemetry.js";
import { logger } from "../../config/logger.js";

/**
 * Scrape a blog homepage for article links when no RSS feed is found.
 * This is a best-effort heuristic scraper.
 */
export async function scrapeHtmlPosts(
  pageUrl: string,
  limit: number
): Promise<ScrapedPost[]> {
  return withSpan("scraper.scrapeHtmlPosts", { "scraper.pageUrl": pageUrl, "scraper.limit": limit }, async (span) => {
    if (!(await isAllowedByRobots(pageUrl))) {
      logger.warn(`robots.txt blocked scraping: ${pageUrl}`);
      span.setAttribute("scraper.blocked", true);
      return [];
    }

    const res = await fetch(pageUrl, {
      headers: SCRAPER_HEADERS,
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${pageUrl}`);

    const html = await res.text();
    const $ = cheerio.load(html);
    const posts: ScrapedPost[] = [];
    const base = new URL(pageUrl);

    // Heuristic: look for <article> tags first, then <a> inside common selectors
    const selectors = [
      "article",
      ".post",
      ".blog-post",
      ".entry",
      '[class*="post"]',
      '[class*="article"]',
    ];

    for (const sel of selectors) {
      $(sel).each((_, el) => {
        if (posts.length >= limit) return false;

        const anchor = $(el).find("a").first();
        const title =
          $(el).find("h1, h2, h3").first().text().trim() ||
          anchor.text().trim();
        const href = anchor.attr("href");
        if (!title || !href) return;

        const link = href.startsWith("http")
          ? href
          : new URL(href, base).toString();

        if (posts.some((p) => p.link === link)) return;

        posts.push({
          title,
          link,
          summary: $(el).find("p").first().text().trim().slice(0, 500),
          content: "",
          author: "",
          tags: [],
          publishedAt: clampToNow(extractDate($, el) ?? new Date()),
          externalId: link,
          thumbnail: $(el).find("img").first().attr("src") ?? null,
        });
      });

      if (posts.length > 0) break;
    }

    const result = posts.slice(0, limit);
    span.setAttribute("scraper.postsCount", result.length);
    logger.info(`HTML scraped ${result.length} posts from ${pageUrl}`);
    return result;
  });
}

/** Try to extract a date from common elements / attributes */
function extractDate(
  $: cheerio.CheerioAPI,
  el: Parameters<cheerio.CheerioAPI>[0]
): Date | null {
  // 1. <time datetime="...">
  const time = $(el).find("time").first();
  const dt = time.attr("datetime") ?? time.text();
  if (dt) {
    const parsed = new Date(dt);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // 2. Text containing "Published [date]" or date-like patterns within the element
  const text = $(el).text();
  const publishedMatch = text.match(
    /Published\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{1,2},?\s+\d{4})/i
  );
  if (publishedMatch) {
    const parsed = new Date(publishedMatch[1]);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // 3. Any "Month DD, YYYY" pattern
  const dateMatch = text.match(
    /\b((?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},?\s+\d{4})\b/i
  );
  if (dateMatch) {
    const parsed = new Date(dateMatch[1]);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  return null;
}
