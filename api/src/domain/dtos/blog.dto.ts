// src/domain/dtos/blog.dto.ts — Blog request/response DTOs with Zod validation
import { z } from "zod";

/** Schema for creating / submitting a new blog */
export const CreateBlogSchema = z.object({
  url: z.string().url("Must be a valid URL"),
  title: z.string().trim().max(200).optional(),
  type: z.enum(["blog", "paper"]).default("blog"),
});
export type CreateBlogDto = z.infer<typeof CreateBlogSchema>;

/** Schema for updating a blog's per-user title */
export const UpdateBlogSchema = z.object({
  title: z.string().trim().min(1).max(200),
});
export type UpdateBlogDto = z.infer<typeof UpdateBlogSchema>;

/** Schema for importing blogs via CSV */
export const ImportBlogSchema = z.object({
  blogs: z
    .array(
      z.object({
        url: z.string().url("Must be a valid URL"),
        title: z.string().trim().max(200).optional(),
      })
    )
    .min(1, "At least one blog is required")
    .max(100, "Maximum 100 blogs per import"),
});
export type ImportBlogDto = z.infer<typeof ImportBlogSchema>;

/** Schema for the blog response sent to clients */
export const BlogResponseSchema = z.object({
  id: z.string(),
  url: z.string(),
  feedUrl: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  faviconUrl: z.string().nullable(),
  feedType: z.string(),
  customTitle: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastFetched: z.string().nullable(),
  _count: z
    .object({ posts: z.number() })
    .optional(),
});
export type BlogResponseDto = z.infer<typeof BlogResponseSchema>;
