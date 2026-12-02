// src/infrastructure/scraping/txt.scraper.ts
// Strategy for plain-text / LLM-formatted daily digest feeds (e.g. 7min.ai)
import type { ScrapedPost } from "./rss.scraper.js";
import { clampToNow, SCRAPER_HEADERS } from "./utils.js";
import { withSpan } from "../../config/telemetry.js";
import { logger } from "../../config/logger.js";

/**
 * Parse a structured plain-text feed (markdown-like) into posts.
 *
 * For `llms.txt` feeds the individual items are very short (1-2 lines each),
 * so we group all items into a **single daily digest post** keyed by date.
 *
 * For other `.txt` feeds each `## Heading` becomes its own post.
 */
export async function parseTxtFeed(
  feedUrl: string,
  limit: number
): Promise<{ title: string; description: string; posts: ScrapedPost[] }> {
  return withSpan("scraper.parseTxtFeed", { "scraper.feedUrl": feedUrl, "scraper.limit": limit }, async (span) => {
    try {
      const res = await fetch(feedUrl, {
        headers: SCRAPER_HEADERS,
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${feedUrl}`);

      const text = await res.text();

      // Extract feed title from first # heading
      const titleMatch = text.match(/^#\s+(.+)$/m);
      const feedTitle = titleMatch?.[1]?.trim() ?? "";

      // Extract date from "Date: YYYY-MM-DD"
      const dateMatch = text.match(/Date:\s*(\d{4}-\d{2}-\d{2})/);
      const dateStr = dateMatch?.[1] ?? new Date().toISOString().slice(0, 10);
      const feedDate = clampToNow(new Date(dateStr));

      const isLlmsTxt = feedUrl.endsWith("llms.txt");
      span.setAttribute("scraper.isLlmsTxt", isLlmsTxt);

      let result;
      if (isLlmsTxt) {
        result = parseLlmsTxtAsDigest(text, feedUrl, feedTitle, dateStr, feedDate);
      } else {
        result = parseAsIndividualPosts(text, feedTitle, feedDate, limit);
      }

      span.setAttribute("scraper.postsCount", result.posts.length);
      logger.info(`Parsed TXT feed: ${feedTitle || feedUrl}`, undefined, { postsCount: result.posts.length, feedUrl });
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown TXT feed parser error";

      span.setAttribute("scraper.error", message);
      span.setAttribute("scraper.feedUrl", feedUrl);

      logger.error("Failed to parse TXT feed", undefined, {
        feedUrl,
        error: message,
      });

      throw err;
    }
  });
}

/**
 * Group all ## entries into a single daily digest post.
 * The content is the full markdown body of items joined together.
 */
function parseLlmsTxtAsDigest(
  text: string,
  feedUrl: string,
  feedTitle: string,
  dateStr: string,
  feedDate: Date
): { title: string; description: string; posts: ScrapedPost[] } {
  const sections = text.split(/^## /m).slice(1); // skip preamble
  if (sections.length === 0) return { title: feedTitle, description: "", posts: [] };

  const htmlItems: string[] = [];
  const summaries: string[] = [];
  const allTags = new Set<string>();

  for (const section of sections) {
    const lines = section.trim().split("\n");
    const heading = escapeHtml(lines[0]?.trim() ?? "");

    const linkMatch = section.match(/\[Read more\]\((https?:\/\/[^\s)]+)\)/i);
    const link = linkMatch?.[1] ?? "";

    // Collect description lines
    const descLines: string[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith("- [") || /^[\w\s]+·/.test(line)) break;
      if (line) descLines.push(escapeHtml(line));
    }

    // Extract tags
    const metaMatch = section.match(/^([\w\s]+)\s*·\s*[\d.]+\s*·\s*(.+)$/m);
    if (metaMatch?.[1]) allTags.add(metaMatch[1].trim());

    const desc = descLines.join(" ");
    summaries.push(heading);

    const readMore = link
      ? ` <a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Read more →</a>`
      : "";

    htmlItems.push(
      `<details><summary><strong>${heading}</strong></summary>` +
      `<p>${desc}</p>${readMore}</details>`
    );
  }

  const { origin } = new URL(feedUrl);
  const digestLink = `${origin}/d/${dateStr}/`;

  const post: ScrapedPost = {
    title: `${feedTitle || "Daily Digest"} — ${dateStr}`,
    link: digestLink,
    summary: summaries.slice(0, 3).join(" | ").slice(0, 500),
    content: htmlItems.join("\n"),
    author: "",
    tags: [...allTags],
    publishedAt: feedDate,
    externalId: digestLink,
    thumbnail: null,
  };

  return { title: feedTitle, description: "", posts: [post] };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Parse each ## heading as an individual post (for non-llms.txt feeds).
 */
function parseAsIndividualPosts(
  text: string,
  feedTitle: string,
  feedDate: Date,
  limit: number
): { title: string; description: string; posts: ScrapedPost[] } {
  const sections = text.split(/^## /m).slice(1);
  const posts: ScrapedPost[] = [];

  for (const section of sections) {
    if (posts.length >= limit) break;

    const lines = section.trim().split("\n");
    const title = lines[0]?.trim() ?? "(untitled)";

    const linkMatch = section.match(/\[Read more\]\((https?:\/\/[^\s)]+)\)/i);
    const link = linkMatch?.[1] ?? "";
    if (!link) continue;

    const descLines: string[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith("- [") || /^[\w\s]+·/.test(line)) break;
      if (line) descLines.push(line);
    }

    const metaMatch = section.match(/^([\w\s]+)\s*·\s*[\d.]+\s*·\s*(.+)$/m);
    const tags: string[] = [];
    if (metaMatch?.[1]) tags.push(metaMatch[1].trim());
    if (metaMatch?.[2]) tags.push(metaMatch[2].trim());

    posts.push({
      title,
      link,
      summary: descLines.join(" ").slice(0, 500),
      content: descLines.join("\n\n"),
      author: "",
      tags,
      publishedAt: feedDate,
      externalId: link,
      thumbnail: null,
    });
  }

  return { title: feedTitle, description: "", posts };
}
