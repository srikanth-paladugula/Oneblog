// src/application/services/post.service.ts
// Service for paginated post queries
import { PostRepository } from "../../infrastructure/repositories/post.repository.js";
import { UserSettingService } from "./user-setting.service.js";
import { callLLM } from "../../infrastructure/llm/llm-client.js";
import { fetchArticleContent } from "../../infrastructure/scraping/index.js";
import { prisma } from "../../config/prisma.js";
import type { PostQueryDto } from "../../domain/dtos/post.dto.js";

const postRepo = new PostRepository();
const userSettingService = new UserSettingService();

const MAX_CONTENT_CHARS = 32_000;

export class PostService {
  /** Paginated, filtered post aggregation */
  async getPosts(query: PostQueryDto, userId: string) {
    const { page, limit, blogId, tag, blogType, from, to } = query;
    const { posts, total } = await postRepo.findPaginated(page, limit, {
      blogId,
      tag,
      blogType,
      from,
      to,
      userId,
    });

    // Batch-fetch read progress for all posts at once
    const postIds = posts.map((p) => p.id);
    const progressRows = await prisma.readProgress.findMany({
      where: { userId, postId: { in: postIds } },
    });
    const progressMap = new Map(progressRows.map((r) => [r.postId, r]));

    // Parse serialised tags back to arrays for the response
    const mapped = posts.map((p) => {
      const rp = progressMap.get(p.id);
      return {
        ...p,
        summary: p.summary || stripHtmlToText(p.content).slice(0, 300),
        tags: safeParseTags(p.tags),
        readPercentage: rp?.percentage ?? 0,
        isRead: rp?.isRead ?? false,
        aiSummary: p.aiSummary ?? null,
      };
    });

    return {
      posts: mapped,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** Get a single post by ID with full content — fetches on demand if empty */
  async getPost(id: string, userId: string) {
    const post = await postRepo.findById(id, userId);
    if (!post) return null;

    // If content is empty or just matches the summary (RSS gave no real content), fetch the full article
    const needsFetch = !post.content || post.content === post.summary || post.content.length < 300;
    if (needsFetch && post.link) {
      try {
        const fetched = await fetchArticleContent(post.link);
        if (fetched) {
          await postRepo.updateContent(id, fetched.content);
          post.content = fetched.content;

          // If publishedAt looks like scraping time (close to createdAt), update with extracted date
          if (fetched.publishedAt && looksLikeScrapingDate(post.publishedAt, post.createdAt)) {
            await postRepo.updatePublishedAt(id, fetched.publishedAt);
            post.publishedAt = fetched.publishedAt;
          }
        }
      } catch {
        // Silently fail — reader will show summary + link
      }
    }

    const rp = await prisma.readProgress.findUnique({
      where: { userId_postId: { userId, postId: id } },
    });

    return {
      ...post,
      tags: safeParseTags(post.tags),
      readPercentage: rp?.percentage ?? 0,
      isRead: rp?.isRead ?? false,
      aiSummary: post.aiSummary ?? null,
    };
  }

  /** Update tags on a single post */
  async updateTags(id: string, tags: string[]) {
    const post = await postRepo.updateTags(id, tags);
    return { ...post, tags: safeParseTags(post.tags) };
  }

  /** Get all distinct tags (optionally filtered by blog type) */
  async getAllTags(blogType?: string, userId?: string) {
    return postRepo.getAllTags(blogType, userId);
  }

  /** Update read progress for a post (upsert) */
  async updateReadProgress(postId: string, userId: string, percentage: number) {
    const isRead = percentage >= 100;
    return prisma.readProgress.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId, percentage, isRead },
      update: { percentage, ...(isRead ? { isRead: true } : {}) },
    });
  }

  /** Mark a post as fully read */
  async markAsRead(postId: string, userId: string) {
    return prisma.readProgress.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId, percentage: 100, isRead: true },
      update: { percentage: 100, isRead: true },
    });
  }

  /** Mark a post as unread (reset progress) */
  async markAsUnread(postId: string, userId: string) {
    return prisma.readProgress.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId, percentage: 0, isRead: false },
      update: { percentage: 0, isRead: false },
    });
  }

  /** Generate an AI summary for a post using the user's configured LLM key */
  async generateSummary(postId: string, userId: string): Promise<string> {
    // 1. Get user's summarization key
    const keyConfig = await userSettingService.getRawSummarizationKey(userId);
    if (!keyConfig) {
      throw new Error("SUMMARIZATION_NOT_CONFIGURED");
    }

    // 2. Fetch post content
    const post = await postRepo.findById(postId, userId);
    if (!post) {
      throw new Error("Post not found");
    }

    // Fetch content on-demand if empty
    let content = post.content || post.summary;
    if ((!post.content || post.content === post.summary || post.content.length < 300) && post.link) {
      try {
        const fetched = await fetchArticleContent(post.link);
        if (fetched) {
          await postRepo.updateContent(postId, fetched.content);
          content = fetched.content;
        }
      } catch {
        // Use existing content/summary
      }
    }

    // Strip HTML tags for LLM input
    const textContent = content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const truncated = textContent.slice(0, MAX_CONTENT_CHARS);

    // 3. Get user's prompt
    const { prompt: systemPrompt } = await userSettingService.getSummarizationPrompt(userId);

    // 4. Call LLM
    const summary = await callLLM({
      provider: keyConfig.provider,
      model: keyConfig.model,
      apiKey: keyConfig.apiKey,
      systemPrompt,
      userPrompt: `Article title: ${post.title}\n\n${truncated}`,
      ...(keyConfig.endpointUrl ? { endpointUrl: keyConfig.endpointUrl } : {}),
    });

    // 5. Store and return
    await postRepo.updateAiSummary(postId, summary);
    return summary;
  }
}

function safeParseTags(raw: string): string[] {
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** Strip HTML tags and decode entities to produce a plain-text excerpt */
function stripHtmlToText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ")       // strip tags
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")           // collapse whitespace
    .trim();
}

/** Check if publishedAt is likely the scraping timestamp rather than the real date.
 *  Heuristic: publishedAt is within 2 minutes of createdAt (both set during same scrape). */
function looksLikeScrapingDate(publishedAt: Date, createdAt: Date): boolean {
  return Math.abs(publishedAt.getTime() - createdAt.getTime()) < 2 * 60 * 1000;
}
