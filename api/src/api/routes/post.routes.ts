// src/api/routes/post.routes.ts
// Fastify routes for aggregated post feed
import type { FastifyInstance } from "fastify";
import { PostService } from "../../application/services/post.service.js";
import { BookmarkService } from "../../application/services/bookmark.service.js";
import { PostQuerySchema, UpdatePostTagsSchema, UpdateReadProgressSchema } from "../../domain/dtos/post.dto.js";
import { formatZodError } from "../utils/format-zod-error.js";

const bookmarkService = new BookmarkService();

const postService = new PostService();

export async function postRoutes(app: FastifyInstance) {
  // ── GET /api/posts — aggregated, paginated feed ─────
  app.get("/api/posts", {
    schema: {
      tags: ["Posts"],
      summary: "Aggregated post feed with pagination & filters",
      querystring: {
        type: "object",
        properties: {
          page: { type: "integer", default: 1 },
          limit: { type: "integer", default: 20 },
          blogId: { type: "string" },
          tag: { type: "string" },
          blogType: { type: "string", enum: ["blog", "paper"] },
          from: { type: "string", format: "date-time" },
          to: { type: "string", format: "date-time" },
        },
      },
    },
    handler: async (req, reply) => {
      const parsed = PostQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const result = await postService.getPosts(parsed.data, req.user.id);
      return reply.send(result);
    },
  });

  // ── GET /api/posts/tags — all distinct tags ────────
  app.get<{ Querystring: { blogType?: string } }>("/api/posts/tags", {
    schema: {
      tags: ["Posts"],
      summary: "Get all distinct tags across posts",
      querystring: {
        type: "object",
        properties: {
          blogType: { type: "string", enum: ["blog", "paper"] },
        },
      },
    },
    handler: async (req, reply) => {
      const tags = await postService.getAllTags(req.query.blogType, req.user.id);
      return reply.send(tags);
    },
  });

  // ── GET /api/posts/:id — single post with full content ────
  app.get<{ Params: { id: string } }>("/api/posts/:id", {
    schema: {
      tags: ["Posts"],
      summary: "Get a single post by ID with full content",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const post = await postService.getPost(req.params.id, req.user.id);
      if (!post) return reply.status(404).send({ error: "Post not found" });
      return reply.send(post);
    },
  });

  // ── PATCH /api/posts/:id/tags — update tags on a post ────
  app.patch<{ Params: { id: string } }>("/api/posts/:id/tags", {
    schema: {
      tags: ["Posts"],
      summary: "Update tags on a post",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const parsed = UpdatePostTagsSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const post = await postService.updateTags(req.params.id, parsed.data.tags);
        return reply.send(post);
      } catch {
        return reply.status(404).send({ error: "Post not found" });
      }
    },
  });

  // ── PATCH /api/posts/:id/progress — update read progress ────
  app.patch<{ Params: { id: string } }>("/api/posts/:id/progress", {
    schema: {
      tags: ["Posts"],
      summary: "Update read progress on a post",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const parsed = UpdateReadProgressSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      const result = await postService.updateReadProgress(req.params.id, req.user.id, parsed.data.percentage);
      return reply.send(result);
    },
  });

  // ── POST /api/posts/:id/read — mark post as read ────
  app.post<{ Params: { id: string } }>("/api/posts/:id/read", {
    schema: {
      tags: ["Posts"],
      summary: "Mark a post as fully read",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const result = await postService.markAsRead(req.params.id, req.user.id);
      return reply.send(result);
    },
  });

  // ── DELETE /api/posts/:id/read — mark post as unread ────
  app.delete<{ Params: { id: string } }>("/api/posts/:id/read", {
    schema: {
      tags: ["Posts"],
      summary: "Mark a post as unread (reset progress)",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const result = await postService.markAsUnread(req.params.id, req.user.id);
      return reply.send(result);
    },
  });

  // ── GET /api/posts/:id/bookmarks — get which bookmarks contain this post ────
  app.get<{ Params: { id: string } }>("/api/posts/:id/bookmarks", {
    schema: {
      tags: ["Posts"],
      summary: "Get bookmarks that contain this post",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const bookmarks = await bookmarkService.getPostBookmarks(req.params.id, req.user.id);
      return reply.send(bookmarks);
    },
  });

  // ── POST /api/posts/:id/summary — generate AI summary ────
  app.post<{ Params: { id: string } }>("/api/posts/:id/summary", {
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    schema: {
      tags: ["Posts"],
      summary: "Generate AI summary for a post",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      try {
        const summary = await postService.generateSummary(req.params.id, req.user.id);
        return reply.send({ summary });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Summary generation failed";
        if (message === "SUMMARIZATION_NOT_CONFIGURED") {
          return reply.status(400).send({
            error: "Summarization API key not configured. Please set up your key in Settings.",
            code: "SUMMARIZATION_NOT_CONFIGURED",
          });
        }
        if (message === "Post not found") {
          return reply.status(404).send({ error: "Post not found" });
        }
        req.log.error(err, "Summary generation failed");
        return reply.status(500).send({ error: message });
      }
    },
  });
}
