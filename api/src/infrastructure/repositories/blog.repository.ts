// src/infrastructure/repositories/blog.repository.ts
// Repository pattern — all Prisma queries for the Blog model
import { prisma } from "../../config/prisma.js";
import type { Blog, Prisma } from "@prisma/client";

export class BlogRepository {
  /** Create a new blog and link it to a user in a single transaction */
  async create(
    data: Omit<Prisma.BlogCreateInput, "users">,
    userId: string,
    customTitle?: string
  ): Promise<Blog> {
    return prisma.blog.create({
      data: {
        ...data,
        users: { create: { userId, customTitle } },
      },
    });
  }

  /** Find a blog by its primary key, optionally scoped to a user's library */
  async findById(id: string, userId?: string): Promise<Blog | null> {
    return prisma.blog.findFirst({
      where: { id, ...(userId ? { users: { some: { userId } } } : {}) },
    });
  }

  /** Find a blog by URL across all users (for import dedup) */
  async findByUrlGlobal(url: string): Promise<Blog | null> {
    return prisma.blog.findFirst({ where: { url } });
  }

  /** Find a blog by its discovered feed URL across all users */
  async findByFeedUrl(feedUrl: string): Promise<Blog | null> {
    return prisma.blog.findFirst({ where: { feedUrl } });
  }

  /** Return all blogs in a user's library, newest first, with post count */
  async findAll(userId: string, type?: string) {
    return prisma.blog.findMany({
      where: { users: { some: { userId } }, ...(type ? { type } : {}) },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { posts: true } },
        users: { where: { userId }, select: { customTitle: true } },
      },
    });
  }

  /** Update fields on a blog */
  async update(id: string, data: Prisma.BlogUpdateInput): Promise<Blog> {
    return prisma.blog.update({ where: { id }, data });
  }

  /** Unlink a blog from a user; delete the blog if no users remain */
  async unlinkFromUser(blogId: string, userId: string): Promise<void> {
    await prisma.userBlog.deleteMany({ where: { blogId, userId } });
    // Clean up orphaned blog
    const remaining = await prisma.userBlog.count({ where: { blogId } });
    if (remaining === 0) {
      await prisma.blog.delete({ where: { id: blogId } });
    }
  }

  /** Link an existing blog to a user */
  async linkToUser(blogId: string, userId: string, customTitle?: string): Promise<void> {
    await prisma.userBlog.create({
      data: { userId, blogId, customTitle },
    });
  }

  /** Check if a user is already tracking this blog */
  async isLinkedToUser(blogId: string, userId: string): Promise<boolean> {
    const link = await prisma.userBlog.findUnique({
      where: { userId_blogId: { userId, blogId } },
    });
    return !!link;
  }

  /** Update the per-user custom title for a blog */
  async updateCustomTitle(blogId: string, userId: string, customTitle: string): Promise<void> {
    await prisma.userBlog.update({
      where: { userId_blogId: { userId, blogId } },
      data: { customTitle },
    });
  }

  /** Count posts belonging to a blog */
  async countPosts(blogId: string): Promise<number> {
    return prisma.post.count({ where: { blogId } });
  }

  /** Count how many of this blog's posts are bookmarked by the user */
  async countBookmarkedPostsForUser(blogId: string, userId: string): Promise<number> {
    return prisma.bookmarkPost.count({
      where: {
        post: { blogId },
        bookmark: { userId },
      },
    });
  }

  /** Remove all bookmark-post links for a user's bookmarks where the post belongs to this blog */
  async removeUserBookmarkPostsForBlog(blogId: string, userId: string): Promise<void> {
    await prisma.bookmarkPost.deleteMany({
      where: {
        post: { blogId },
        bookmark: { userId },
      },
    });
  }
}
