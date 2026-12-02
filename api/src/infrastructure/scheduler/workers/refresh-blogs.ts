// src/infrastructure/scheduler/workers/refresh-blogs.ts
// Worker script executed by Bree — refreshes all tracked blogs
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import {
  parseRssFeed,
  parseTxtFeed,
  scrapeHtmlPosts,
} from "../../scraping/index.js";

const prisma = new PrismaClient();

async function refreshAll() {
  console.log("[Worker] Starting blog refresh cycle…");

  const settings = await prisma.setting.findFirst({ where: { id: 1 } });
  const limit = settings?.postLimitDefault ?? 20;

  // Refresh ALL blogs across all users (system-level job)
  const blogs = await prisma.blog.findMany();

  for (const blog of blogs) {
    try {
      console.log(`[Worker] Refreshing: ${blog.title || blog.url}`);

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

      // Get existing links for dedup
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
            author: p.author,
            thumbnail: p.thumbnail,
            tags: JSON.stringify(p.tags),
            publishedAt: p.publishedAt,
          })),
          skipDuplicates: true,
        });
        console.log(`[Worker]   ✅ Added ${newPosts.length} new posts`);
      } else {
        console.log(`[Worker]   — No new posts`);
      }

      await prisma.blog.update({
        where: { id: blog.id },
        data: { lastFetched: new Date() },
      });
    } catch (err) {
      console.error(`[Worker]   ❌ Error refreshing ${blog.url}:`, err);
    }
  }

  console.log("[Worker] Refresh cycle complete.");
}

refreshAll()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
