// src/application/services/share.service.ts
// Orchestrates blog sharing between users
import { ShareRepository } from "../../infrastructure/repositories/share.repository.js";
import { BlogRepository } from "../../infrastructure/repositories/blog.repository.js";
import { UserRepository } from "../../infrastructure/repositories/user.repository.js";

const shareRepo = new ShareRepository();
const blogRepo = new BlogRepository();
const userRepo = new UserRepository();

export class ShareService {
  /** Share blogs with another user, skipping blogs they already have or already-shared */
  async shareBlogs(
    senderId: string,
    receiverId: string,
    blogIds: string[],
    message?: string
  ): Promise<{ shared: number; skipped: number }> {
    if (senderId === receiverId) {
      throw new Error("Cannot share blogs with yourself");
    }

    const receiver = await userRepo.findById(receiverId);
    if (!receiver) {
      throw new Error("Recipient user not found");
    }

    // Filter to blogs the sender actually owns
    const shareable: { senderId: string; receiverId: string; blogId: string; message?: string }[] = [];
    let skipped = 0;

    for (const blogId of blogIds) {
      // Verify sender owns this blog
      const senderOwns = await blogRepo.isLinkedToUser(blogId, senderId);
      if (!senderOwns) {
        skipped++;
        continue;
      }

      // Skip if receiver already has this blog
      const receiverOwns = await blogRepo.isLinkedToUser(blogId, receiverId);
      if (receiverOwns) {
        skipped++;
        continue;
      }

      shareable.push({ senderId, receiverId, blogId, message });
    }

    if (shareable.length === 0) {
      return { shared: 0, skipped };
    }

    // createMany with skipDuplicates handles already-existing shares
    const result = await shareRepo.createMany(shareable);
    return { shared: result.count, skipped: skipped + (shareable.length - result.count) };
  }

  /** List shares received by a user */
  async getReceivedShares(userId: string, status?: string) {
    const validStatus = status === "PENDING" || status === "ACCEPTED" || status === "DISMISSED"
      ? status
      : undefined;
    return shareRepo.findByReceiver(userId, validStatus);
  }

  /** Count pending shares for badge */
  async getPendingShareCount(userId: string): Promise<number> {
    return shareRepo.countPending(userId);
  }

  /** Accept a shared blog — link it to the user's library */
  async acceptShare(shareId: string, userId: string) {
    const share = await shareRepo.findById(shareId);
    if (!share || share.receiverId !== userId) {
      throw new Error("Share not found");
    }
    if (share.status !== "PENDING") {
      throw new Error("Share has already been acted upon");
    }

    // Link the blog to the user (idempotent — if already linked, Prisma unique will fail)
    const alreadyLinked = await blogRepo.isLinkedToUser(share.blogId, userId);
    if (!alreadyLinked) {
      await blogRepo.linkToUser(share.blogId, userId);
    }

    await shareRepo.updateStatus(shareId, "ACCEPTED");
    return share;
  }

  /** Dismiss a shared blog */
  async dismissShare(shareId: string, userId: string) {
    const share = await shareRepo.findById(shareId);
    if (!share || share.receiverId !== userId) {
      throw new Error("Share not found");
    }
    if (share.status !== "PENDING") {
      throw new Error("Share has already been acted upon");
    }

    await shareRepo.updateStatus(shareId, "DISMISSED");
    return share;
  }

  /** Bulk accept or dismiss shares */
  async bulkAction(ids: string[], userId: string, action: "accept" | "dismiss") {
    if (action === "accept") {
      // Need to link each blog individually
      const shares = await shareRepo.findManyByIds(ids, userId);
      const pendingShares = shares.filter((s) => s.status === "PENDING");

      for (const share of pendingShares) {
        const alreadyLinked = await blogRepo.isLinkedToUser(share.blogId, userId);
        if (!alreadyLinked) {
          await blogRepo.linkToUser(share.blogId, userId);
        }
      }

      const pendingIds = pendingShares.map((s) => s.id);
      if (pendingIds.length > 0) {
        await shareRepo.updateManyStatus(pendingIds, userId, "ACCEPTED");
      }
      return { updated: pendingIds.length };
    } else {
      const result = await shareRepo.updateManyStatus(ids, userId, "DISMISSED");
      return { updated: result.count };
    }
  }
}
