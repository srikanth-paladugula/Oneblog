// src/domain/dtos/bookmark.dto.ts — Bookmark validation schemas
import { z } from "zod";

export const CreateBookmarkSchema = z.object({
  label: z.string().trim().min(1, "Label is required").max(50),
});
export type CreateBookmarkDto = z.infer<typeof CreateBookmarkSchema>;

export const UpdateBookmarkSchema = z.object({
  label: z.string().trim().min(1, "Label is required").max(50),
});
export type UpdateBookmarkDto = z.infer<typeof UpdateBookmarkSchema>;

export const AddBookmarkPostSchema = z.object({
  postId: z.string().uuid("Invalid post ID"),
});
export type AddBookmarkPostDto = z.infer<typeof AddBookmarkPostSchema>;
