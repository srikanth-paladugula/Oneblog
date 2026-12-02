// src/infrastructure/repositories/post.repository.ts
// Repository pattern — all Prisma queries for the Post model
import { prisma } from "../../config/prisma.js";
import type { Post, Prisma } from "@prisma/client";

export interface PostFilter {
  blogId?: string;
  tag?: string;
  blogType?: string; // filter by parent blog type ("blog" | "paper")
  from?: string; // ISO date
  to?: string;   // ISO date
  userId?: string; // multi-tenancy: scope to user's blogs
}

export class PostRepository {
  /** Bulk-insert posts (dedup is handled in the service / scheduler layer) */
  async createMany(data: Prisma.PostCreateManyInput[]): Promise<number> {
    const result = await prisma.post.createMany({ data });
    return result.count;
  }

  /** Paginated, filtered post listing across all blogs */
  async findPaginated(
    page: number,
    limit: number,
    filters: PostFilter = {}
  ): Promise<{ posts: Post[]; total: number }> {
    const where = this.buildWhere(filters);
    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: { publishedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: { blog: { select: { title: true, faviconUrl: true, url: true } } },
      }),
      prisma.post.count({ where }),
    ]);
    return { posts, total };
  }

  /** Get existing external IDs for a blog (used for dedup) */
  async getExistingLinks(blogId: string): Promise<Set<string>> {
    const rows = await prisma.post.findMany({
      where: { blogId },
      select: { link: true },
    });
    return new Set(rows.map((r) => r.link));
  }

  /** Delete all posts for a specific blog */
  async deleteByBlogId(blogId: string): Promise<void> {
    await prisma.post.deleteMany({ where: { blogId } });
  }

  /** Find a single post by ID (includes full content), optionally scoped to user */
  async findById(id: string, userId?: string): Promise<Post | null> {
    return prisma.post.findFirst({
      where: { id, ...(userId ? { blog: { users: { some: { userId } } } } : {}) },
      include: { blog: { select: { title: true, faviconUrl: true, url: true } } },
    });
  }

  /** Update the content field of a post (used for on-demand fetching) */
  async updateContent(id: string, content: string): Promise<void> {
    await prisma.post.update({ where: { id }, data: { content } });
  }

  /** Update the publishedAt field of a post (used when scraping date is corrected) */
  async updatePublishedAt(id: string, publishedAt: Date): Promise<void> {
    await prisma.post.update({ where: { id }, data: { publishedAt } });
  }

  /** Update tags for a single post */
  async updateTags(id: string, tags: string[]): Promise<Post> {
    return prisma.post.update({
      where: { id },
      data: { tags: JSON.stringify(tags) },
      include: { blog: { select: { title: true, faviconUrl: true, url: true } } },
    });
  }

  /** Update the AI-generated summary on a post */
  async updateAiSummary(id: string, aiSummary: string): Promise<void> {
    await prisma.post.update({ where: { id }, data: { aiSummary } });
  }

  /** Get all distinct tags, optionally filtered by blog type and user */
  async getAllTags(blogType?: string, userId?: string): Promise<string[]> {
    const where: Prisma.PostWhereInput = { tags: { not: "[]" } };
    const blogWhere: Prisma.BlogWhereInput = {};
    if (blogType) blogWhere.type = blogType;
    if (userId) (blogWhere as any).users = { some: { userId } };
    if (Object.keys(blogWhere).length > 0) where.blog = blogWhere;
    const rows = await prisma.post.findMany({
      select: { tags: true },
      where,
    });
    const set = new Set<string>();
    for (const row of rows) {
      try {
        const parsed: string[] = JSON.parse(row.tags);
        for (const t of parsed) set.add(t);
      } catch { /* skip malformed */ }
    }
    return Array.from(set).sort();
  }

  // ── Private helpers ───────────────────────────────────────
  private buildWhere(f: PostFilter): Prisma.PostWhereInput {
    const where: Prisma.PostWhereInput = {};
    if (f.blogId) where.blogId = f.blogId;
    if (f.tag) where.tags = { contains: f.tag };

    // Build blog relation filter (type + userId)
    const blogWhere: Prisma.BlogWhereInput = {};
    if (f.blogType) blogWhere.type = f.blogType;
    if (f.userId) (blogWhere as any).users = { some: { userId: f.userId } };
    if (Object.keys(blogWhere).length > 0) where.blog = blogWhere;

    if (f.from || f.to) {
      where.publishedAt = {};
      if (f.from) (where.publishedAt as Prisma.DateTimeFilter).gte = new Date(f.from);
      if (f.to) (where.publishedAt as Prisma.DateTimeFilter).lte = new Date(f.to);
    }
    return where;
  }
}
