// src/infrastructure/scraping/robots.ts
// Fetches and caches robots.txt per domain, then checks path access.
import robotsParser from "robots-parser";
import { withSpan } from "../../config/telemetry.js";
import { logger } from "../../config/logger.js";

const USER_AGENT = "OneBlog/1.0";

/** In-memory cache: domain → parsed robots instance (or null on fetch failure) */
const cache = new Map<
  string,
  { robots: ReturnType<typeof robotsParser> | null; expiresAt: number }
>();

/** Cache TTL — re-fetch robots.txt once per hour */
const CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Fetch and parse the robots.txt for a given URL's origin.
 * Returns `null` if robots.txt cannot be fetched (treated as "allow all").
 */
async function fetchRobots(
  origin: string
): Promise<ReturnType<typeof robotsParser> | null> {
  return withSpan("scraper.fetchRobots", { "scraper.origin": origin }, async (span) => {
    const robotsUrl = `${origin}/robots.txt`;
    try {
      const res = await fetch(robotsUrl, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        span.setAttribute("scraper.robotsStatus", res.status);
        return null;
      }
      const body = await res.text();
      span.setAttribute("scraper.robotsFetched", true);
      return robotsParser(robotsUrl, body);
    } catch {
      span.setAttribute("scraper.robotsFetched", false);
      return null;
    }
  });
}

/**
 * Check whether our scraper is allowed to access `targetUrl` according to
 * the site's robots.txt.
 *
 * Returns `true` if access is allowed (or robots.txt is unavailable).
 */
export async function isAllowedByRobots(targetUrl: string): Promise<boolean> {
  const { origin } = new URL(targetUrl);

  let entry = cache.get(origin);
  if (!entry || Date.now() > entry.expiresAt) {
    const robots = await fetchRobots(origin);
    entry = { robots, expiresAt: Date.now() + CACHE_TTL_MS };
    cache.set(origin, entry);
  }

  // If we couldn't fetch robots.txt, default to allowed
  if (!entry.robots) return true;

  return entry.robots.isAllowed(targetUrl, USER_AGENT) ?? true;
}

/**
 * Return the crawl-delay (in milliseconds) specified for our user-agent,
 * or 0 if none is set.
 */
export async function getCrawlDelay(targetUrl: string): Promise<number> {
  const { origin } = new URL(targetUrl);

  let entry = cache.get(origin);
  if (!entry || Date.now() > entry.expiresAt) {
    const robots = await fetchRobots(origin);
    entry = { robots, expiresAt: Date.now() + CACHE_TTL_MS };
    cache.set(origin, entry);
  }

  if (!entry.robots) return 0;
  const delay = entry.robots.getCrawlDelay(USER_AGENT);
  return delay ? delay * 1000 : 0;
}
