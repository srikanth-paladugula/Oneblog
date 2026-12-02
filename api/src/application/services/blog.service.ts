// src/application/services/blog.service.ts
// Orchestrates blog CRUD + initial scrape
import { BlogRepository } from "../../infrastructure/repositories/blog.repository.js";
import { PostRepository } from "../../infrastructure/repositories/post.repository.js";
import { SettingsRepository } from "../../infrastructure/repositories/settings.repository.js";
import {
  discoverFeedUrl,
  discoverTxtFeedUrl,
  checkRssFeedExists,
  checkTxtFeedExists,
  parseRssFeed,
  parseTxtFeed,
  scrapeHtmlPosts,
  isAllowedByRobots,
} from "../../infrastructure/scraping/index.js";
import { SCRAPER_HEADERS } from "../../infrastructure/scraping/utils.js";
import type { CreateBlogDto } from "../../domain/dtos/blog.dto.js";

export interface UrlValidationResult {
  valid: boolean;
  feedType: "rss" | "txt" | "html" | null;
  feedUrl: string | null;
  reason: string;
  checks: {
    rss: { found: boolean; url: string | null };
    llmsTxt: { found: boolean; url: string | null };
    robotsTxt: { exists: boolean; allowsAgent: boolean };
  };
}

const blogRepo = new BlogRepository();
const postRepo = new PostRepository();
const settingsRepo = new SettingsRepository();

export class BlogService {
  /** Validate a blog URL before adding — checks RSS, llms.txt, and robots.txt */
  async validateUrl(url: string): Promise<UrlValidationResult> {
    const checks = {
      rss: { found: false, url: null as string | null },
      llmsTxt: { found: false, url: null as string | null },
      robotsTxt: { exists: false, allowsAgent: false },
    };

    // Run all three checks in parallel for speed
    const [rssFeedUrl, txtFeedUrl, robotsAllowed, robotsTxtExists] =
      await Promise.all([
        checkRssFeedExists(url),
        checkTxtFeedExists(url),
        isAllowedByRobots(url),
        this.checkRobotsTxtExists(url),
      ]);

    checks.rss = { found: !!rssFeedUrl, url: rssFeedUrl };
    checks.llmsTxt = { found: !!txtFeedUrl, url: txtFeedUrl };
    checks.robotsTxt = { exists: robotsTxtExists, allowsAgent: robotsAllowed };

    // 1. RSS/Atom feed found — best case
    if (rssFeedUrl) {
      return {
        valid: true,
        feedType: "rss",
        feedUrl: rssFeedUrl,
        reason: "RSS/Atom feed discovered",
        checks,
      };
    }

    // 2. llms.txt structured feed found
    if (txtFeedUrl) {
      return {
        valid: true,
        feedType: "txt",
        feedUrl: txtFeedUrl,
        reason: "llms.txt feed discovered",
        checks,
      };
    }

    // 3. No feed, but robots.txt allows our agent — probe HTML scraping
    if (robotsAllowed) {
      // Quick probe: scrape just 1 post to verify content is extractable
      const probe = await scrapeHtmlPosts(url, 1);
      if (probe.length > 0) {
        return {
          valid: true,
          feedType: "html",
          feedUrl: null,
          reason:
            "No RSS or llms.txt feed found, but the site allows scraping. Posts will be extracted from HTML.",
          checks,
        };
      }

      // HTML scraping returned nothing — site likely requires JS rendering
      return {
        valid: false,
        feedType: null,
        feedUrl: null,
        reason:
          "No RSS feed found and the site returned no readable content. It may require JavaScript rendering or block automated access.",
        checks,
      };
    }

    // 4. robots.txt explicitly blocks our agent — reject
    return {
      valid: false,
      feedType: null,
      feedUrl: null,
      reason:
        "No RSS/Atom feed found. No llms.txt feed found. robots.txt blocks our agent (OneBlog/1.0) from accessing this site.",
      checks,
    };
  }

  /** Check if robots.txt physically exists at the URL's origin */
  private async checkRobotsTxtExists(url: string): Promise<boolean> {
    try {
      const { origin } = new URL(url);
      const res = await fetch(`${origin}/robots.txt`, {
        headers: SCRAPER_HEADERS,
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Submit a new blog URL — discover feed, scrape initial posts, or link to existing */
  async addBlog(dto: CreateBlogDto, userId: string) {
    // 1. Check if blog URL exists globally
    const existingGlobal = await blogRepo.findByUrlGlobal(dto.url);

    if (existingGlobal) {
      // Check if this user already tracks it
      const linked = await blogRepo.isLinkedToUser(existingGlobal.id, userId);
      if (linked) throw new Error("Blog already tracked");
      // Link existing blog to this user
      await blogRepo.linkToUser(existingGlobal.id, userId, dto.title || undefined);
      return existingGlobal;
    }

    // 2. Get post limit from settings
    const settings = await settingsRepo.get();
    const limit = settings.postLimitDefault;

    // 3. Discover RSS feed, then try txt feed, then fall back to HTML
    let feedUrl: string | null = await discoverFeedUrl(dto.url);
    let blogTitle = "";
    let blogDescription = "";
    let feedType: "rss" | "html" | "txt" = "rss";
    let scrapedPosts;

    if (feedUrl) {
      // RSS path
      const feed = await parseRssFeed(feedUrl, limit);
      blogTitle = feed.title;
      blogDescription = feed.description;
      scrapedPosts = feed.posts;
    } else {
      // Try plain-text feed before falling back to HTML
      const txtFeedUrl = await discoverTxtFeedUrl(dto.url);
      if (txtFeedUrl) {
        feedUrl = txtFeedUrl;
        feedType = "txt";
        const feed = await parseTxtFeed(txtFeedUrl, limit);
        blogTitle = feed.title;
        blogDescription = feed.description;
        scrapedPosts = feed.posts;
      } else {
        // Fallback to HTML scraping
        feedType = "html";
        scrapedPosts = await scrapeHtmlPosts(dto.url, limit);
      }
    }

    // If no feed was found and HTML scraping returned nothing, the blog is unavailable
    if (!feedUrl && scrapedPosts.length === 0) {
      throw new Error(
        "Unable to add this blog. No RSS feed or readable content was found. The site may require JavaScript rendering or block automated access."
      );
    }

    // 3b. If a feed URL was discovered, check if another blog already uses it
    if (feedUrl) {
      const existingByFeed = await blogRepo.findByFeedUrl(feedUrl);
      if (existingByFeed) {
        const linked = await blogRepo.isLinkedToUser(existingByFeed.id, userId);
        if (linked) throw new Error("Blog already tracked");
        await blogRepo.linkToUser(existingByFeed.id, userId, dto.title || undefined);
        return existingByFeed;
      }
    }

    // 4. Persist blog + link to user
    const blog = await blogRepo.create(
      {
        url: dto.url,
        feedUrl,
        title: dto.title || blogTitle || new URL(dto.url).hostname,
        description: blogDescription,
        feedType,
        type: dto.type,
        lastFetched: new Date(),
        faviconUrl: `https://www.google.com/s2/favicons?domain=${new URL(dto.url).hostname}&sz=64`,
      },
      userId,
      dto.title || undefined
    );

    // 5. Persist scraped posts
    if (scrapedPosts.length > 0) {
      await postRepo.createMany(
        scrapedPosts.map((p) => ({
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
        }))
      );
    }

    return blog;
  }

  /** Return all tracked blogs, optionally filtered by type */
  async listBlogs(userId: string, type?: string) {
    return blogRepo.findAll(userId, type);
  }

  /** Get a single blog by ID */
  async getBlog(id: string, userId: string) {
    const blog = await blogRepo.findById(id, userId);
    if (!blog) throw new Error("Blog not found");
    return blog;
  }

  /** Return info about what will be affected if the user deletes this blog */
  async getBlogDeleteInfo(id: string, userId: string) {
    const blog = await blogRepo.findById(id, userId);
    if (!blog) throw new Error("Blog not found");

    const bookmarkedPostCount = await blogRepo.countBookmarkedPostsForUser(id, userId);
    const postCount = await blogRepo.countPosts(id);

    return { postCount, bookmarkedPostCount };
  }

  /** Unlink a blog from user's library; clean up bookmarks; delete if no users remain */
  async removeBlog(id: string, userId: string) {
    const blog = await blogRepo.findById(id, userId);
    if (!blog) throw new Error("Blog not found");

    // Remove user's bookmarked posts that belong to this blog
    await blogRepo.removeUserBookmarkPostsForBlog(id, userId);

    await blogRepo.unlinkFromUser(id, userId);
  }

  /** Update the per-user custom title for a blog */
  async updateBlog(id: string, data: { title: string }, userId: string) {
    const blog = await blogRepo.findById(id, userId);
    if (!blog) throw new Error("Blog not found");
    await blogRepo.updateCustomTitle(id, userId, data.title);
    return blogRepo.findById(id, userId);
  }

  /** Re-scrape a single blog, adding only new posts */
  async refreshBlog(blogId: string, userId: string) {
    const blog = await blogRepo.findById(blogId, userId);
    if (!blog) throw new Error("Blog not found");

    const settings = await settingsRepo.get();
    const limit = settings.postLimitDefault;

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

    // Deduplicate: only insert posts whose link doesn't exist yet
    const existingLinks = await postRepo.getExistingLinks(blogId);
    const newPosts = scrapedPosts.filter((p) => !existingLinks.has(p.link));

    if (newPosts.length > 0) {
      await postRepo.createMany(
        newPosts.map((p) => ({
          blogId,
          externalId: p.externalId,
          title: p.title,
          link: p.link,
          summary: p.summary,
          content: p.content,
          author: p.author,
          thumbnail: p.thumbnail,
          tags: JSON.stringify(p.tags),
          publishedAt: p.publishedAt,
        }))
      );
    }

    await blogRepo.update(blogId, { lastFetched: new Date() });
    return { added: newPosts.length };
  }

  /** Import blogs from a list — async generator yielding progress events */
  async *importBlogs(
    userId: string,
    blogs: { url: string; title?: string }[]
  ): AsyncGenerator<ImportProgressEvent> {
    const summary = { total: blogs.length, added: 0, linked: 0, skipped: 0, failed: 0, newPostsTotal: 0, existingPostsTotal: 0 };

    for (let i = 0; i < blogs.length; i++) {
      const { url, title } = blogs[i];

      try {
        yield { type: "progress", index: i, url, status: "checking" };

        // 1. Check if blog URL exists globally
        const existingGlobal = await blogRepo.findByUrlGlobal(url);

        if (existingGlobal) {
          const linked = await blogRepo.isLinkedToUser(existingGlobal.id, userId);
          if (linked) {
            summary.skipped++;
            yield { type: "progress", index: i, url, status: "skipped", reason: "Already in your library" };
            continue;
          }

          // Link existing blog to this user
          await blogRepo.linkToUser(existingGlobal.id, userId, title || undefined);
          const postCount = await postRepo.getExistingLinks(existingGlobal.id);
          summary.linked++;
          summary.existingPostsTotal += postCount.size;
          yield { type: "progress", index: i, url, status: "linked", postsCount: postCount.size };
          continue;
        }

        // 2. Blog doesn't exist — validate
        yield { type: "progress", index: i, url, status: "validating" };
        const validation = await this.validateUrl(url);
        if (!validation.valid) {
          summary.failed++;
          yield { type: "progress", index: i, url, status: "error", reason: validation.reason };
          continue;
        }

        // 3. Scrape posts
        yield { type: "progress", index: i, url, status: "scraping" };
        const settings = await settingsRepo.get();
        const limit = settings.postLimitDefault;

        let feedUrl = validation.feedUrl;
        let blogTitle = "";
        let blogDescription = "";
        let feedType: "rss" | "html" | "txt" = validation.feedType as "rss" | "html" | "txt";
        let scrapedPosts;

        if (feedType === "rss" && feedUrl) {
          const feed = await parseRssFeed(feedUrl, limit);
          blogTitle = feed.title;
          blogDescription = feed.description;
          scrapedPosts = feed.posts;
        } else if (feedType === "txt" && feedUrl) {
          const feed = await parseTxtFeed(feedUrl, limit);
          blogTitle = feed.title;
          blogDescription = feed.description;
          scrapedPosts = feed.posts;
        } else {
          scrapedPosts = await scrapeHtmlPosts(url, limit);
        }

        // 4. Create blog + link + posts
        const blog = await blogRepo.create(
          {
            url,
            feedUrl,
            title: title || blogTitle || new URL(url).hostname,
            description: blogDescription,
            feedType,
            type: "blog",
            lastFetched: new Date(),
            faviconUrl: `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`,
          },
          userId,
          title || undefined
        );

        if (scrapedPosts.length > 0) {
          await postRepo.createMany(
            scrapedPosts.map((p) => ({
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
            }))
          );
        }

        summary.added++;
        summary.newPostsTotal += scrapedPosts.length;
        yield { type: "progress", index: i, url, status: "added", postsCount: scrapedPosts.length };
      } catch (err) {
        summary.failed++;
        const reason = err instanceof Error ? err.message : "Unknown error";
        yield { type: "progress", index: i, url, status: "error", reason };
      }
    }

    yield { type: "complete", summary };
  }
}

export interface ImportProgressEvent {
  type: "progress" | "complete";
  index?: number;
  url?: string;
  status?: "checking" | "validating" | "scraping" | "linked" | "skipped" | "added" | "error";
  reason?: string;
  postsCount?: number;
  summary?: {
    total: number;
    added: number;
    linked: number;
    skipped: number;
    failed: number;
    newPostsTotal: number;
    existingPostsTotal: number;
  };
}
