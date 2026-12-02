// src/infrastructure/repositories/user.repository.ts
import { prisma } from "../../config/prisma.js";
import type { AuthProvider, User, Prisma } from "@prisma/client";

export class UserRepository {
  async create(data: Prisma.UserCreateInput): Promise<User> {
    return prisma.user.create({ data });
  }

  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  }

  async findByProviderId(
    provider: AuthProvider,
    providerId: string
  ): Promise<User | null> {
    return prisma.user.findFirst({ where: { provider, providerId } });
  }

  async updateEmailVerified(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { emailVerified: true },
    });
  }

  async updateProviderId(id: string, providerId: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { providerId },
    });
  }

  async linkOAuthProvider(
    id: string,
    provider: AuthProvider,
    providerId: string
  ): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { provider, providerId },
    });
  }

  async incrementFailedLogins(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { failedLoginAttempts: { increment: 1 } },
    });
  }

  async lockAccount(id: string, until: Date): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { lockedUntil: until },
    });
  }

  async resetLoginAttempts(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  async searchUsers(query: string, excludeId: string, limit = 10) {
    return prisma.user.findMany({
      where: {
        OR: [
          { firstName: { contains: query, mode: "insensitive" } },
          { lastName: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
        ],
        NOT: { id: excludeId },
      },
      select: { id: true, firstName: true, lastName: true, email: true },
      take: limit,
    });
  }

  async deleteUser(id: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      // Get blog IDs linked to this user
      const userBlogs = await tx.userBlog.findMany({ where: { userId: id }, select: { blogId: true } });
      const blogIds = userBlogs.map((ub) => ub.blogId);

      await tx.refreshToken.deleteMany({ where: { userId: id } });
      await tx.emailVerification.deleteMany({ where: { userId: id } });
      await tx.readProgress.deleteMany({ where: { userId: id } });
      await tx.bookmark.deleteMany({ where: { userId: id } });
      await tx.userBlog.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });

      // Clean up orphaned blogs (no remaining users)
      if (blogIds.length > 0) {
        for (const blogId of blogIds) {
          const remaining = await tx.userBlog.count({ where: { blogId } });
          if (remaining === 0) {
            await tx.blog.delete({ where: { id: blogId } });
          }
        }
      }
    });
  }
}
