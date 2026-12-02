// src/api/routes/bookmark.routes.ts
// Fastify routes for bookmark CRUD and post-bookmark membership
import type { FastifyInstance } from "fastify";
import { BookmarkService } from "../../application/services/bookmark.service.js";
import {
  CreateBookmarkSchema,
  UpdateBookmarkSchema,
  AddBookmarkPostSchema,
} from "../../domain/dtos/bookmark.dto.js";
import { formatZodError } from "../utils/format-zod-error.js";

const bookmarkService = new BookmarkService();

export async function bookmarkRoutes(app: FastifyInstance) {
  // ── GET /api/bookmarks — list all bookmarks ──────
  app.get("/api/bookmarks", {
    schema: {
      tags: ["Bookmarks"],
      summary: "List all bookmarks for the current user",
    },
    handler: async (req, reply) => {
      const bookmarks = await bookmarkService.listBookmarks(req.user.id);
      return reply.send(bookmarks);
    },
  });

  // ── POST /api/bookmarks — create bookmark ────────
  app.post("/api/bookmarks", {
    schema: {
      tags: ["Bookmarks"],
      summary: "Create a new bookmark label",
    },
    handler: async (req, reply) => {
      const parsed = CreateBookmarkSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const bookmark = await bookmarkService.createBookmark(req.user.id, parsed.data);
        return reply.status(201).send(bookmark);
      } catch (err: unknown) {
        req.log.error(err, "Failed to create bookmark");
        const message = err instanceof Error ? err.message : "Could not create bookmark.";
        return reply.status(409).send({ error: message });
      }
    },
  });

  // ── GET /api/bookmarks/:id — get bookmark with posts ──
  app.get<{ Params: { id: string }; Querystring: { page?: string; limit?: string } }>(
    "/api/bookmarks/:id",
    {
      schema: {
        tags: ["Bookmarks"],
        summary: "Get a bookmark with its posts (paginated)",
        params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
        querystring: {
          type: "object",
          properties: {
            page: { type: "integer", default: 1 },
            limit: { type: "integer", default: 20 },
          },
        },
      },
      handler: async (req, reply) => {
        const page = Number(req.query.page) || 1;
        const limit = Math.min(Number(req.query.limit) || 20, 100);
        const result = await bookmarkService.getBookmark(req.params.id, req.user.id, page, limit);
        if (!result) return reply.status(404).send({ error: "Bookmark not found" });
        return reply.send(result);
      },
    }
  );

  // ── PATCH /api/bookmarks/:id — rename bookmark ───
  app.patch<{ Params: { id: string } }>("/api/bookmarks/:id", {
    schema: {
      tags: ["Bookmarks"],
      summary: "Rename a bookmark",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const parsed = UpdateBookmarkSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const bookmark = await bookmarkService.updateBookmark(req.params.id, req.user.id, parsed.data);
        return reply.send(bookmark);
      } catch (err: unknown) {
        req.log.error(err, "Failed to update bookmark");
        const message = err instanceof Error ? err.message : "Could not update bookmark.";
        const status = message.includes("not found") ? 404 : 409;
        return reply.status(status).send({ error: message });
      }
    },
  });

  // ── DELETE /api/bookmarks/:id — delete bookmark ───
  app.delete<{ Params: { id: string } }>("/api/bookmarks/:id", {
    schema: {
      tags: ["Bookmarks"],
      summary: "Delete a bookmark and remove all post associations",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      try {
        await bookmarkService.deleteBookmark(req.params.id, req.user.id);
        return reply.status(204).send();
      } catch (err: unknown) {
        req.log.error(err, "Failed to delete bookmark");
        const message = err instanceof Error ? err.message : "Bookmark not found.";
        return reply.status(404).send({ error: message });
      }
    },
  });

  // ── POST /api/bookmarks/:id/posts — add post to bookmark ──
  app.post<{ Params: { id: string } }>("/api/bookmarks/:id/posts", {
    schema: {
      tags: ["Bookmarks"],
      summary: "Add a post to a bookmark",
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    handler: async (req, reply) => {
      const parsed = AddBookmarkPostSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const result = await bookmarkService.addPost(req.params.id, parsed.data.postId, req.user.id);
        return reply.status(201).send(result);
      } catch (err: unknown) {
        req.log.error(err, "Failed to add post to bookmark");
        const message = err instanceof Error ? err.message : "Could not add post to bookmark.";
        return reply.status(404).send({ error: message });
      }
    },
  });

  // ── DELETE /api/bookmarks/:id/posts/:postId — remove post from bookmark ──
  app.delete<{ Params: { id: string; postId: string } }>(
    "/api/bookmarks/:id/posts/:postId",
    {
      schema: {
        tags: ["Bookmarks"],
        summary: "Remove a post from a bookmark",
        params: {
          type: "object",
          properties: { id: { type: "string" }, postId: { type: "string" } },
          required: ["id", "postId"],
        },
      },
      handler: async (req, reply) => {
        try {
          await bookmarkService.removePost(req.params.id, req.params.postId, req.user.id);
          return reply.status(204).send();
        } catch (err: unknown) {
          req.log.error(err, "Failed to remove post from bookmark");
          const message = err instanceof Error ? err.message : "Could not remove post from bookmark.";
          return reply.status(404).send({ error: message });
        }
      },
    }
  );
}
