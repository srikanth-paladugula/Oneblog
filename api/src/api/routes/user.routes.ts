// src/api/routes/user.routes.ts
// Fastify routes for user search
import type { FastifyInstance } from "fastify";
import { UserRepository } from "../../infrastructure/repositories/user.repository.js";

const userRepo = new UserRepository();

/** Mask an email: show first 2 chars + *** + @domain */
function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export async function userRoutes(app: FastifyInstance) {
  // ── GET /api/users/search — search users by name or email ──
  app.get<{ Querystring: { q: string } }>("/api/users/search", {
    schema: {
      tags: ["Users"],
      summary: "Search users by name or email",
      querystring: {
        type: "object",
        properties: { q: { type: "string", minLength: 2 } },
        required: ["q"],
      },
    },
    handler: async (req, reply) => {
      const { q } = req.query;
      if (!q || q.trim().length < 2) {
        return reply.status(400).send({ error: "Query must be at least 2 characters" });
      }
      const users = await userRepo.searchUsers(q.trim(), req.user.id, 10);
      const masked = users.map((u) => ({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        maskedEmail: maskEmail(u.email),
      }));
      return reply.send(masked);
    },
  });
}
