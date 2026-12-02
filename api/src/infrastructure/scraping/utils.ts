/** Clamp a date to the current time if it's in the future. */
export function clampToNow(date: Date): Date {
  const now = new Date();
  return date > now ? now : date;
}

/**
 * Browser-like headers for scraping requests.
 * Many sites return 403/406 when they see a bare bot User-Agent or missing Accept header.
 */
export const SCRAPER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (compatible; OneBlog/1.0; +https://oneblog.dev) AppleWebKit/537.36 (KHTML, like Gecko)",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};
