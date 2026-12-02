// src/application/services/bookmark.service.ts
// Service for bookmark CRUD and post-bookmark membership
import { prisma } from "../../config/prisma.js";
import type { CreateBookmarkDto, UpdateBookmarkDto } from "../../domain/dtos/bookmark.dto.js";

export class BookmarkService {
  /** Create a new bookmark label for the user */
  async createBookmark(userId: string, dto: CreateBookmarkDto) {
    const existing = await prisma.bookmark.findUnique({
      where: { userId_label: { userId, label: dto.label } },
    });
    if (existing) throw new Error("Bookmark label already exists");

    return prisma.bookmark.create({
      data: { label: dto.label, userId },
      include: { _count: { select: { posts: true } } },
    });
  }

  /** List all bookmarks for a user */
  async listBookmarks(userId: string) {
    return prisma.bookmark.findMany({
      where: { userId },
      orderBy: { label: "asc" },
      include: { _count: { select: { posts: true } } },
    });
  }

  /** Get a single bookmark with its posts */
  async getBookmark(id: string, userId: string, page = 1, limit = 20) {
    const bookmark = await prisma.bookmark.findFirst({
      where: { id, userId },
    });
    if (!bookmark) return null;

    const [items, total] = await Promise.all([
      prisma.bookmarkPost.findMany({
        where: { bookmarkId: id },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          post: {
            include: { blog: { select: { title: true, faviconUrl: true, url: true } } },
          },
        },
      }),
      prisma.bookmarkPost.count({ where: { bookmarkId: id } }),
    ]);

    const posts = items.map((bp) => ({
      ...bp.post,
      tags: safeParseTags(bp.post.tags),
    }));

    // Batch-fetch read progress for all posts
    const postIds = posts.map((p) => p.id);
    const progressRows = postIds.length
      ? await prisma.readProgress.findMany({
          where: { userId, postId: { in: postIds } },
        })
      : [];
    const progressMap = new Map(progressRows.map((rp) => [rp.postId, rp]));

    return {
      ...bookmark,
      posts: posts.map((p) => {
        const rp = progressMap.get(p.id);
        return {
          ...p,
          readPercentage: rp?.percentage ?? 0,
          isRead: rp?.isRead ?? false,
        };
      }),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** Rename a bookmark */
  async updateBookmark(id: string, userId: string, dto: UpdateBookmarkDto) {
    const bookmark = await prisma.bookmark.findFirst({ where: { id, userId } });
    if (!bookmark) throw new Error("Bookmark not found");

    // Check label uniqueness
    const dup = await prisma.bookmark.findFirst({
      where: { userId, label: dto.label, id: { not: id } },
    });
    if (dup) throw new Error("Bookmark label already exists");

    return prisma.bookmark.update({
      where: { id },
      data: { label: dto.label },
      include: { _count: { select: { posts: true } } },
    });
  }

  /** Delete a bookmark (cascade removes BookmarkPost entries) */
  async deleteBookmark(id: string, userId: string) {
    const bookmark = await prisma.bookmark.findFirst({ where: { id, userId } });
    if (!bookmark) throw new Error("Bookmark not found");
    await prisma.bookmark.delete({ where: { id } });
  }

  /** Add a post to a bookmark */
  async addPost(bookmarkId: string, postId: string, userId: string) {
    // Verify bookmark belongs to user
    const bookmark = await prisma.bookmark.findFirst({ where: { id: bookmarkId, userId } });
    if (!bookmark) throw new Error("Bookmark not found");

    // Verify post belongs to user's blogs
    const post = await prisma.post.findFirst({
      where: { id: postId, blog: { users: { some: { userId } } } },
    });
    if (!post) throw new Error("Post not found");

    // Upsert — idempotent
    await prisma.bookmarkPost.upsert({
      where: { bookmarkId_postId: { bookmarkId, postId } },
      create: { bookmarkId, postId },
      update: {},
    });

    return { bookmarkId, postId };
  }

  /** Remove a post from a bookmark */
  async removePost(bookmarkId: string, postId: string, userId: string) {
    const bookmark = await prisma.bookmark.findFirst({ where: { id: bookmarkId, userId } });
    if (!bookmark) throw new Error("Bookmark not found");

    await prisma.bookmarkPost.deleteMany({
      where: { bookmarkId, postId },
    });
  }

  /** Get which bookmarks contain a given post */
  async getPostBookmarks(postId: string, userId: string) {
    const entries = await prisma.bookmarkPost.findMany({
      where: {
        postId,
        bookmark: { userId },
      },
      include: {
        bookmark: { select: { id: true, label: true } },
      },
    });
    return entries.map((e) => ({
      bookmarkId: e.bookmark.id,
      label: e.bookmark.label,
    }));
  }
}

function safeParseTags(raw: string): string[] {
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}
