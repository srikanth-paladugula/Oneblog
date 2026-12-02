// src/domain/dtos/post.dto.ts — Post response DTO
import { z } from "zod";

export const PostResponseSchema = z.object({
  id: z.string(),
  blogId: z.string(),
  title: z.string(),
  link: z.string(),
  summary: z.string(),
  author: z.string(),
  thumbnail: z.string().nullable(),
  tags: z.array(z.string()),
  publishedAt: z.string(),
  aiSummary: z.string().nullable().optional(),
});
export type PostResponseDto = z.infer<typeof PostResponseSchema>;

/** Query-string params for paginated post listing */
export const PostQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  blogId: z.string().optional(),
  tag: z.string().optional(),
  blogType: z.enum(["blog", "paper"]).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});
export type PostQueryDto = z.infer<typeof PostQuerySchema>;

/** Schema for updating tags on a post */
export const UpdatePostTagsSchema = z.object({
  tags: z.array(z.string().trim().max(100)).max(20),
});
export type UpdatePostTagsDto = z.infer<typeof UpdatePostTagsSchema>;

/** Schema for updating read progress on a post */
export const UpdateReadProgressSchema = z.object({
  percentage: z.number().int().min(0).max(100),
});
export type UpdateReadProgressDto = z.infer<typeof UpdateReadProgressSchema>;
