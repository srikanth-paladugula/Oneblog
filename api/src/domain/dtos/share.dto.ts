// src/domain/dtos/share.dto.ts — Blog sharing request/response DTOs with Zod validation
import { z } from "zod";

/** Schema for sharing blogs with another user */
export const ShareBlogSchema = z.object({
  receiverId: z.string().uuid("Invalid user ID"),
  blogIds: z.array(z.string().uuid("Invalid blog ID")).min(1, "At least one blog is required").max(50, "Maximum 50 blogs per share"),
  message: z.string().trim().max(500, "Message must be 500 characters or less").optional(),
});
export type ShareBlogDto = z.infer<typeof ShareBlogSchema>;

/** Schema for bulk accept/dismiss actions */
export const BulkShareActionSchema = z.object({
  ids: z.array(z.string().uuid("Invalid share ID")).min(1, "At least one share is required").max(100),
  action: z.enum(["accept", "dismiss"]),
});
export type BulkShareActionDto = z.infer<typeof BulkShareActionSchema>;
