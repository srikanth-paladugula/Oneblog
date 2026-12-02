// src/api/routes/blog.routes.ts
// Fastify routes for blog management
import type { FastifyInstance } from "fastify";
import { BlogService } from "../../application/services/blog.service.js";
import { CreateBlogSchema, UpdateBlogSchema, ImportBlogSchema } from "../../domain/dtos/blog.dto.js";
import { formatZodError } from "../utils/format-zod-error.js";

const blogService = new BlogService();

// In-memory store for pending imports (short-lived, cleared after stream completes)
const pendingImports = new Map<string, { userId: string; blogs: { url: string; title?: string }[] }>();

export async function blogRoutes(app: FastifyInstance) {
  // ── POST /api/blogs/validate — check URL before adding ──
  app.post("/api/blogs/validate", {
    schema: {
      tags: ["Blogs"],
      summary: "Validate a blog URL (checks RSS, llms.txt, robots.txt)",
      body: {
        type: "object",
        properties: { url: { type: "string", format: "uri" } },
        required: ["url"],
      },
    },
    handler: async (req, reply) => {
      const { url } = req.body as { url: string };
      if (!url) return reply.status(400).send({ error: "URL is required" });
      try {
        const result = await blogService.validateUrl(url);
        return reply.send(result);
      } catch (err) {
        req.log.error(err, "Blog URL validation failed");
        return reply.status(500).send({ error: "Could not validate the URL. Please try again later." });
      }
    },
  });

  // ── GET /api/blogs — list all tracked blogs ──────────
  app.get<{ Querystring: { type?: string } }>("/api/blogs", {
    schema: {
      tags: ["Blogs"],
      summary: "List all tracked blogs",
      querystring: {
        type: "object",
        properties: { type: { type: "string", enum: ["blog", "paper"] } },
      },
      response: { 200: { type: "array" } },
    },
    handler: async (req, reply) => {
      const blogs = await blogService.listBlogs(req.user.id, req.query.type);
      return reply.send(blogs);
    },
  });

  // ── GET /api/blogs/:id — get a single blog ──────────
  app.get<{ Params: { id: string } }>("/api/blogs/:id", {
    schema: {
      tags: ["Blogs"],
      summary: "Get blog by ID",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
    },
    handler: async (req, reply) => {
      try {
        const blog = await blogService.getBlog(req.params.id, req.user.id);
        return reply.send(blog);
      } catch (err: unknown) {
        if (err instanceof Error && err.message === "Blog not found") {
          return reply.status(404).send({ error: "Blog not found" });
        }

        req.log.error(err, "Failed to get blog");
        return reply.status(500).send({ error: "Could not load blog. Please try again later." });
      }
    },
  });

  // ── POST /api/blogs — submit a new blog URL ─────────
  app.post("/api/blogs", {
    schema: {
      tags: ["Blogs"],
      summary: "Add a new blog to track",
      body: {
        type: "object",
        properties: {
          url: { type: "string", format: "uri" },
          title: { type: "string" },
          type: { type: "string", enum: ["blog", "paper"] },
        },
        required: ["url"],
      },
    },
    handler: async (req, reply) => {
      const parsed = CreateBlogSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const blog = await blogService.addBlog(parsed.data, req.user.id);
        return reply.status(201).send(blog);
      } catch (err: unknown) {
        req.log.error(err, "Failed to add blog");
        const message = err instanceof Error ? err.message : "Could not add blog. Please try again later.";
        return reply.status(409).send({ error: message });
      }
    },
  });

  // ── DELETE /api/blogs/:id — remove a tracked blog ───
  app.delete<{ Params: { id: string } }>("/api/blogs/:id", {
    schema: {
      tags: ["Blogs"],
      summary: "Remove a tracked blog",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
    },
    handler: async (req, reply) => {
      try {
        await blogService.removeBlog(req.params.id, req.user.id);
        return reply.status(204).send();
      } catch (err: unknown) {
        if (err instanceof Error && err.message === "Blog not found") {
          return reply.status(404).send({ error: "Blog not found" });
        }

        req.log.error(err, "Failed to remove blog");
        return reply.status(500).send({ error: "Could not remove blog. Please try again later." });
      }
    },
  });

  // ── DELETE /api/blogs — bulk-remove tracked blogs ───
  app.delete("/api/blogs", {
    schema: {
      tags: ["Blogs"],
      summary: "Remove multiple tracked blogs at once",
      body: {
        type: "object",
        properties: {
          ids: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 100 },
        },
        required: ["ids"],
      },
    },
    handler: async (req, reply) => {
      const { ids } = req.body as { ids: string[] };
      if (!Array.isArray(ids) || ids.length === 0) {
        return reply.status(400).send({ error: "ids array is required" });
      }
      const results = { removed: 0, failed: 0 };
      for (const id of ids) {
        try {
          await blogService.removeBlog(id, req.user.id);
          results.removed++;
        } catch (err: unknown) {
          req.log.warn({ id, err }, "Failed to remove blog during bulk delete");
          results.failed++;
        }
      }
      return reply.send(results);
    },
  });

  // ── GET /api/blogs/:id/delete-info — info about what will be affected ──
  app.get<{ Params: { id: string } }>("/api/blogs/:id/delete-info", {
    schema: {
      tags: ["Blogs"],
      summary: "Get info about what deleting this blog will affect",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
    },
    handler: async (req, reply) => {
      try {
        const info = await blogService.getBlogDeleteInfo(req.params.id, req.user.id);
        return reply.send(info);
      } catch (err: unknown) {
        if (err instanceof Error && err.message === "Blog not found") {
          return reply.status(404).send({ error: "Blog not found" });
        }

        req.log.error(err, "Failed to get blog delete info");
        return reply.status(500).send({ error: "Could not load delete info. Please try again later." });
      }
    },
  });

  // ── PATCH /api/blogs/:id — update blog details ──────
  app.patch<{ Params: { id: string } }>("/api/blogs/:id", {
    schema: {
      tags: ["Blogs"],
      summary: "Update blog title",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
      body: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
    },
    handler: async (req, reply) => {
      const parsed = UpdateBlogSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const blog = await blogService.updateBlog(req.params.id, parsed.data, req.user.id);
        return reply.send(blog);
      } catch (err: unknown) {
        if (err instanceof Error && err.message === "Blog not found") {
          return reply.status(404).send({ error: "Blog not found" });
        }

        req.log.error(err, "Failed to update blog");
        return reply.status(500).send({ error: "Could not update blog. Please try again later." });
      }
    },
  });

  // ── POST /api/blogs/:id/refresh — re-scrape a blog ──
  app.post<{ Params: { id: string } }>("/api/blogs/:id/refresh", {
    schema: {
      tags: ["Blogs"],
      summary: "Refresh posts for a specific blog",
      params: {
        type: "object",
        properties: { id: { type: "string" } },
        required: ["id"],
      },
    },
    handler: async (req, reply) => {
      try {
        const result = await blogService.refreshBlog(req.params.id, req.user.id);
        return reply.send(result);
      } catch (err: unknown) {
        if (err instanceof Error && err.message === "Blog not found") {
          return reply.status(404).send({ error: "Blog not found" });
        }

        req.log.error({ err, blogId: req.params.id }, "Failed to refresh blog");
        return reply.status(500).send({ error: "Could not refresh blog. Please try again later." });
      }
    },
  });

  // ── POST /api/blogs/import — initiate blog import ───
  app.post("/api/blogs/import", {
    schema: {
      tags: ["Blogs"],
      summary: "Submit blogs for import, returns an importId for SSE streaming",
      body: {
        type: "object",
        properties: {
          blogs: {
            type: "array",
            items: {
              type: "object",
              properties: {
                url: { type: "string", format: "uri" },
                title: { type: "string" },
              },
              required: ["url"],
            },
          },
        },
        required: ["blogs"],
      },
    },
    handler: async (req, reply) => {
      const parsed = ImportBlogSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }

      // Dedup URLs within the import
      const seen = new Set<string>();
      const deduped = parsed.data.blogs.filter((b) => {
        const norm = b.url.toLowerCase();
        if (seen.has(norm)) return false;
        seen.add(norm);
        return true;
      });

      const importId = crypto.randomUUID();
      pendingImports.set(importId, { userId: req.user.id, blogs: deduped });

      // Auto-expire after 5 minutes if not consumed
      setTimeout(() => pendingImports.delete(importId), 5 * 60 * 1000);

      return reply.send({ importId, count: deduped.length });
    },
  });

  // ── GET /api/blogs/import/:importId/stream — SSE progress ──
  app.get<{ Params: { importId: string } }>("/api/blogs/import/:importId/stream", {
    schema: {
      tags: ["Blogs"],
      summary: "Stream import progress via Server-Sent Events",
      params: {
        type: "object",
        properties: { importId: { type: "string" } },
        required: ["importId"],
      },
    },
    handler: async (req, reply) => {
      const pending = pendingImports.get(req.params.importId);
      if (!pending || pending.userId !== req.user.id) {
        return reply.status(404).send({ error: "Import not found" });
      }

      // Claim the import so it can't be replayed
      pendingImports.delete(req.params.importId);

      // Tell Fastify we're taking over the response
      reply.hijack();

      // Set SSE headers via raw response
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
      });

      const sendEvent = (data: unknown) => {
        reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      try {
        for await (const event of blogService.importBlogs(pending.userId, pending.blogs)) {
          sendEvent(event);
        }
      } catch (err) {
        req.log.error(err, "Blog import stream failed");
        sendEvent({ type: "error", message: "Import failed unexpectedly" });
      } finally {
        reply.raw.end();
      }
    },
  });
}
