// src/infrastructure/scheduler/index.ts
// Background job scheduler — simple interval-based approach
import { env } from "../../config/env.js";
import { PrismaClient } from "@prisma/client";
import { parseRssFeed, parseTxtFeed, scrapeHtmlPosts, getCrawlDelay, fetchArticleContent } from "../scraping/index.js";
import { withSpan, tracer, scraperRunCounter, scraperErrorCounter, scraperNewPostsCounter } from "../../config/telemetry.js";
import { logger, generateCorrelationId } from "../../config/logger.js";

const prisma = new PrismaClient();

async function refreshAllBlogs() {
  const correlationId = generateCorrelationId();
  const log = logger.child(correlationId);

  return withSpan("scheduler.refreshAllBlogs", { "scheduler.correlationId": correlationId }, async (rootSpan) => {
    log.info("Starting blog refresh cycle…");
    scraperRunCounter.add(1);

    const startTime = Date.now();
    let blogsProcessed = 0;
    let totalNewPosts = 0;

    try {
      const settings = await prisma.setting.findFirst({ where: { id: 1 } });
      const limit = settings?.postLimitDefault ?? 20;
      const blogs = await prisma.blog.findMany();
      rootSpan.setAttribute("scheduler.totalBlogs", blogs.length);

      for (const blog of blogs) {
        await withSpan("scheduler.refreshBlog", {
          "blog.id": blog.id,
          "blog.url": blog.url,
          "blog.feedType": blog.feedType ?? "unknown",
        }, async (blogSpan) => {
          try {
            log.info(`Refreshing: ${blog.title || blog.url}`, { blogId: blog.id, blogUrl: blog.url });

            // Respect robots.txt crawl-delay between blogs from the same domain
            const delay = await getCrawlDelay(blog.feedUrl || blog.url);
            if (delay > 0) {
              log.info(`Respecting crawl-delay of ${delay}ms for ${blog.url}`, { delay });
              await new Promise((resolve) => setTimeout(resolve, delay));
            }

            let scrapedPosts;
            if (blog.feedUrl && blog.feedType === "txt") {
              const feed = await parseTxtFeed(blog.feedUrl, limit);
              scrapedPosts = feed.posts;
            } else if (blog.feedUrl) {
              const feed = await parseRssFeed(blog.feedUrl, limit);
              scrapedPosts = feed.posts;
            } else {
              scrapedPosts = await scrapeHtmlPosts(blog.url, limit);
            }

            blogSpan.setAttribute("scraper.postsScraped", scrapedPosts.length);

            const existingRows = await prisma.post.findMany({
              where: { blogId: blog.id },
              select: { link: true },
            });
            const existingLinks = new Set(existingRows.map((r) => r.link));
            const newPosts = scrapedPosts.filter((p) => !existingLinks.has(p.link));

            if (newPosts.length > 0) {
              await prisma.post.createMany({
                data: newPosts.map((p) => ({
                  blogId: blog.id,
                  externalId: p.externalId,
                  title: p.title,
                  link: p.link,
                  summary: p.summary,
                  content: p.content,
                  author: p.author,
                  thumbnail: p.thumbnail,
                  tags: JSON.stringify(p.tags),
                  publishedAt: p.publishedAt,
                })),
              });
              log.info(`Added ${newPosts.length} new posts for ${blog.title || blog.url}`, {
                newPosts: newPosts.length,
                blogId: blog.id,
              });
              totalNewPosts += newPosts.length;
              scraperNewPostsCounter.add(newPosts.length, { blogId: blog.id });
            }

            blogSpan.setAttribute("scraper.newPosts", newPosts.length);
            blogsProcessed++;

            // Backfill content for posts with empty content
            const emptyContentPosts = await prisma.post.findMany({
              where: { blogId: blog.id, content: "" },
              select: { id: true, link: true, publishedAt: true, createdAt: true },
              take: 5, // Process up to 5 per cycle to avoid overloading
            });

            for (const emptyPost of emptyContentPosts) {
              try {
                const fetched = await fetchArticleContent(emptyPost.link);
                if (fetched) {
                  const updateData: { content: string; publishedAt?: Date } = { content: fetched.content };
                  // Fix publishedAt if it looks like it was set to scraping time
                  if (fetched.publishedAt && Math.abs(emptyPost.publishedAt.getTime() - emptyPost.createdAt.getTime()) < 2 * 60 * 1000) {
                    updateData.publishedAt = fetched.publishedAt;
                  }
                  await prisma.post.update({ where: { id: emptyPost.id }, data: updateData });
                }
              } catch {
                // Skip individual post failures
              }
            }

            if (emptyContentPosts.length > 0) {
              log.info(`Backfilled ${emptyContentPosts.length} empty posts for ${blog.title || blog.url}`);
            }

            await prisma.blog.update({
              where: { id: blog.id },
              data: { lastFetched: new Date() },
            });
          } catch (err) {
            scraperErrorCounter.add(1, { blogUrl: blog.url });
            log.error(`Error refreshing ${blog.url}`, { error: String(err), blogId: blog.id });
            blogSpan.recordException(err as Error);
          }
        });
      }

      const durationMs = Date.now() - startTime;
      rootSpan.setAttributes({
        "scheduler.blogsProcessed": blogsProcessed,
        "scheduler.totalNewPosts": totalNewPosts,
        "scheduler.durationMs": durationMs,
      });
      log.info("Blog refresh cycle complete", {
        blogsProcessed,
        totalNewPosts,
        durationMs,
      });
    } catch (err) {
      scraperErrorCounter.add(1, { phase: "cycle" });
      log.error("Error during refresh cycle", { error: String(err) });
      throw err;
    }
  });
}

/**
 * Starts the periodic blog-refresh scheduler.
 * The refresh runs at the interval specified in SCRAPE_INTERVAL_MINUTES.
 */
export function startScheduler() {
  const intervalMs = env.SCRAPE_INTERVAL_MINUTES * 60 * 1000;

  // Run once after a 10-second startup delay
  setTimeout(() => {
    refreshAllBlogs();
  }, 10_000);

  // Then repeat on interval
  setInterval(() => {
    refreshAllBlogs();
  }, intervalMs);

  logger.info(`Scheduler started — blogs refresh every ${env.SCRAPE_INTERVAL_MINUTES} min`);
}
