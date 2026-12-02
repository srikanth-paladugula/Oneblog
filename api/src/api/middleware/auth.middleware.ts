// src/api/middleware/auth.middleware.ts
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { id: string; email: string };
    user: { id: string; email: string };
  }
}

export async function authenticate(
  req: FastifyRequest,
  reply: FastifyReply
) {
  try {
    const token = req.cookies.access_token;
    if (!token) {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    const payload = req.server.jwt.verify<{ id: string; email: string }>(token);
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Unauthorized" });
  }
}

/** Pre-handler that requires the authenticated user to have ADMIN role */
export async function requireAdmin(
  req: FastifyRequest,
  reply: FastifyReply
) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { role: true },
  });
  if (!user || user.role !== "ADMIN") {
    return reply.status(403).send({ error: "Forbidden: admin access required" });
  }
}

export function registerAuthHook(app: FastifyInstance) {
  app.addHook("onRequest", async (req, reply) => {
    // Skip auth for public routes
    const publicPrefixes = [
      "/api/auth/",
      "/api/health",
      "/docs",
    ];
    const isPublic = publicPrefixes.some((p) => req.url.startsWith(p));
    if (isPublic) return;

    // Also skip non-API routes
    if (!req.url.startsWith("/api/")) return;

    await authenticate(req, reply);
  });
}
