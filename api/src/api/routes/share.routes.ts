// src/api/routes/share.routes.ts
// Fastify routes for blog sharing
import type { FastifyInstance } from "fastify";
import { ShareService } from "../../application/services/share.service.js";
import { ShareBlogSchema, BulkShareActionSchema } from "../../domain/dtos/share.dto.js";
import { formatZodError } from "../utils/format-zod-error.js";

const shareService = new ShareService();

export async function shareRoutes(app: FastifyInstance) {
  // ── POST /api/blogs/share — share blogs with another user ──
  app.post("/api/blogs/share", {
    schema: {
      tags: ["Sharing"],
      summary: "Share blogs with another user",
      body: {
        type: "object",
        properties: {
          receiverId: { type: "string" },
          blogIds: { type: "array", items: { type: "string" } },
          message: { type: "string" },
        },
        required: ["receiverId", "blogIds"],
      },
    },
    handler: async (req, reply) => {
      const parsed = ShareBlogSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const result = await shareService.shareBlogs(
          req.user.id,
          parsed.data.receiverId,
          parsed.data.blogIds,
          parsed.data.message
        );
        return reply.send(result);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Could not share blogs";
        return reply.status(400).send({ error: message });
      }
    },
  });

  // ── GET /api/blogs/shared/count — count pending shares (badge) ──
  app.get("/api/blogs/shared/count", {
    schema: {
      tags: ["Sharing"],
      summary: "Count pending shared blogs",
    },
    handler: async (req, reply) => {
      const count = await shareService.getPendingShareCount(req.user.id);
      return reply.send({ count });
    },
  });

  // ── GET /api/blogs/shared — list received shares ──
  app.get<{ Querystring: { status?: string } }>("/api/blogs/shared", {
    schema: {
      tags: ["Sharing"],
      summary: "List blogs shared with you",
      querystring: {
        type: "object",
        properties: { status: { type: "string", enum: ["PENDING", "ACCEPTED", "DISMISSED"] } },
      },
    },
    handler: async (req, reply) => {
      const shares = await shareService.getReceivedShares(req.user.id, req.query.status);
      return reply.send(shares);
    },
  });

  // ── POST /api/blogs/shared/:id/accept — accept a shared blog ──
  app.post<{ Params: { id: string } }>("/api/blogs/shared/:id/accept", {
    schema: {
      tags: ["Sharing"],
      summary: "Accept a shared blog",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
    },
    handler: async (req, reply) => {
      try {
        await shareService.acceptShare(req.params.id, req.user.id);
        return reply.send({ ok: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Could not accept share";
        return reply.status(400).send({ error: message });
      }
    },
  });

  // ── POST /api/blogs/shared/:id/dismiss — dismiss a shared blog ──
  app.post<{ Params: { id: string } }>("/api/blogs/shared/:id/dismiss", {
    schema: {
      tags: ["Sharing"],
      summary: "Dismiss a shared blog",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
    },
    handler: async (req, reply) => {
      try {
        await shareService.dismissShare(req.params.id, req.user.id);
        return reply.send({ ok: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Could not dismiss share";
        return reply.status(400).send({ error: message });
      }
    },
  });

  // ── POST /api/blogs/shared/bulk — bulk accept or dismiss ──
  app.post("/api/blogs/shared/bulk", {
    schema: {
      tags: ["Sharing"],
      summary: "Bulk accept or dismiss shared blogs",
      body: {
        type: "object",
        properties: {
          ids: { type: "array", items: { type: "string" } },
          action: { type: "string", enum: ["accept", "dismiss"] },
        },
        required: ["ids", "action"],
      },
    },
    handler: async (req, reply) => {
      const parsed = BulkShareActionSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const result = await shareService.bulkAction(parsed.data.ids, req.user.id, parsed.data.action);
        return reply.send(result);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Could not process shares";
        return reply.status(400).send({ error: message });
      }
    },
  });
}
