// src/infrastructure/repositories/share.repository.ts
// Repository pattern — all Prisma queries for the BlogShare model
import { prisma } from "../../config/prisma.js";
import type { BlogShareStatus } from "@prisma/client";

export class ShareRepository {
  /** Bulk-create share records, skipping duplicates */
  async createMany(
    shares: { senderId: string; receiverId: string; blogId: string; message?: string }[]
  ) {
    return prisma.blogShare.createMany({
      data: shares.map((s) => ({
        senderId: s.senderId,
        receiverId: s.receiverId,
        blogId: s.blogId,
        message: s.message,
        status: "PENDING" as BlogShareStatus,
      })),
      skipDuplicates: true,
    });
  }

  /** Find shares received by a user, optionally filtered by status */
  async findByReceiver(userId: string, status?: BlogShareStatus) {
    return prisma.blogShare.findMany({
      where: { receiverId: userId, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      include: {
        blog: {
          include: {
            _count: { select: { posts: true } },
          },
        },
        sender: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  /** Count pending shares for a user (badge) */
  async countPending(userId: string): Promise<number> {
    return prisma.blogShare.count({
      where: { receiverId: userId, status: "PENDING" },
    });
  }

  /** Find a single share by ID */
  async findById(id: string) {
    return prisma.blogShare.findUnique({
      where: { id },
      include: {
        blog: true,
        sender: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  /** Update status of a single share */
  async updateStatus(id: string, status: BlogShareStatus) {
    return prisma.blogShare.update({
      where: { id },
      data: { status },
    });
  }

  /** Bulk update status of multiple shares */
  async updateManyStatus(ids: string[], userId: string, status: BlogShareStatus) {
    return prisma.blogShare.updateMany({
      where: { id: { in: ids }, receiverId: userId },
      data: { status },
    });
  }

  /** Find multiple shares by IDs, scoped to a receiver */
  async findManyByIds(ids: string[], userId: string) {
    return prisma.blogShare.findMany({
      where: { id: { in: ids }, receiverId: userId },
      include: { blog: true },
    });
  }
}
