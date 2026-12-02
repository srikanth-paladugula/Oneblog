// src/api/routes/auth.routes.ts
import type { FastifyInstance, FastifyReply } from "fastify";
import * as crypto from "node:crypto";
import { AuthService, AccountLinkRequiredError } from "../../application/services/auth.service.js";
import type { AuthProvider } from "@prisma/client";
import {
  SignupSchema,
  LoginSchema,
  VerifyEmailSchema,
  DeleteAccountSchema,
} from "../../domain/dtos/auth.dto.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { env } from "../../config/env.js";
import { formatZodError } from "../utils/format-zod-error.js";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

// OAuth state store (in-memory, short-lived)
const oauthStates = new Map<string, { expiresAt: number }>();

function generateState(): string {
  const state = crypto.randomBytes(32).toString("hex");
  oauthStates.set(state, { expiresAt: Date.now() + 10 * 60_000 }); // 10 min TTL
  return state;
}

function validateState(state: string): boolean {
  const entry = oauthStates.get(state);
  if (!entry || entry.expiresAt < Date.now()) {
    oauthStates.delete(state);
    return false;
  }
  oauthStates.delete(state);
  return true;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}${local[1]}${"*".repeat(Math.min(local.length - 2, 5))}@${domain}`;
}

async function handleAccountLinkRequired(
  app: FastifyInstance,
  authService: AuthService,
  err: AccountLinkRequiredError,
  reply: FastifyReply
) {
  await authService.initiateOAuthLink(err.email);
  const linkToken = app.jwt.sign(
    {
      purpose: "oauth_link",
      provider: err.provider,
      email: err.profile.email,
      providerId: err.profile.providerId,
    } as unknown as { id: string; email: string },
    { expiresIn: "15m" }
  );
  const masked = maskEmail(err.email);
  return reply
    .setCookie("oauth_link_token", linkToken, {
      ...COOKIE_OPTIONS,
      maxAge: 15 * 60,
    })
    .redirect(
      `${env.APP_URL}/oauth/callback?error=account_link_required&email=${encodeURIComponent(masked)}`
    );
}

export async function authRoutes(app: FastifyInstance) {
  const authService = new AuthService(
    (payload, options) =>
      app.jwt.sign(payload as { id: string; email: string }, options),
    (token) => app.jwt.verify(token)
  );

  // ── GET /api/auth/config ───────────────────────────
  app.get("/api/auth/config", {
    schema: { tags: ["Auth"], summary: "Get available auth providers" },
    handler: async (_req, reply) => {
      return reply.send({
        google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        microsoft: !!(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET && env.MICROSOFT_TENANT_ID),
      });
    },
  });

  // ── POST /api/auth/signup ──────────────────────────
  app.post("/api/auth/signup", {
    config: { rateLimit: { max: 3, timeWindow: "1 minute" } },
    schema: {
      tags: ["Auth"],
      summary: "Create a new account",
      body: {
        type: "object",
        properties: {
          firstName: { type: "string" },
          lastName: { type: "string" },
          email: { type: "string", format: "email" },
          password: { type: "string" },
        },
        required: ["firstName", "email", "password"],
      },
    },
    handler: async (req, reply) => {
      const parsed = SignupSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const result = await authService.signup(parsed.data);
        return reply.status(201).send(result);
      } catch (err: unknown) {
        req.log.error(err, "Signup failed");
        const message = err instanceof Error ? err.message : "Signup failed. Please try again later.";
        return reply.status(409).send({ error: message });
      }
    },
  });

  // ── POST /api/auth/verify-email ────────────────────
  app.post("/api/auth/verify-email", {
    schema: {
      tags: ["Auth"],
      summary: "Verify email with 6-digit code",
      body: {
        type: "object",
        properties: {
          email: { type: "string", format: "email" },
          code: { type: "string" },
        },
        required: ["email", "code"],
      },
    },
    handler: async (req, reply) => {
      const parsed = VerifyEmailSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const result = await authService.verifyEmail(parsed.data);
        return reply.send(result);
      } catch (err: unknown) {
        req.log.error(err, "Email verification failed");
        const message = err instanceof Error ? err.message : "Verification failed. Please try again.";
        return reply.status(400).send({ error: message });
      }
    },
  });

  // ── POST /api/auth/resend-code ─────────────────────
  app.post<{ Body: { email: string } }>("/api/auth/resend-code", {
    config: { rateLimit: { max: 2, timeWindow: "1 minute" } },
    schema: {
      tags: ["Auth"],
      summary: "Resend email verification code",
      body: {
        type: "object",
        properties: { email: { type: "string", format: "email" } },
        required: ["email"],
      },
    },
    handler: async (req, reply) => {
      const result = await authService.resendVerificationCode(req.body.email);
      return reply.send(result);
    },
  });

  // ── POST /api/auth/login ───────────────────────────
  app.post("/api/auth/login", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      tags: ["Auth"],
      summary: "Sign in with email and password",
      body: {
        type: "object",
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string" },
        },
        required: ["email", "password"],
      },
    },
    handler: async (req, reply) => {
      const parsed = LoginSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        const tokens = await authService.login(parsed.data);
        return reply
          .setCookie("access_token", tokens.accessToken, {
            ...COOKIE_OPTIONS,
            maxAge: 15 * 60, // 15 minutes
          })
          .setCookie("refresh_token", tokens.refreshToken, {
            ...COOKIE_OPTIONS,
            path: "/api/auth/refresh",
            maxAge: 7 * 24 * 60 * 60, // 7 days
          })
          .send({ message: "Logged in successfully" });
      } catch (err: unknown) {
        req.log.error(err, "Login failed");
        const message = err instanceof Error ? err.message : "Login failed. Please try again later.";
        return reply.status(401).send({ error: message });
      }
    },
  });

  // ── POST /api/auth/refresh ─────────────────────────
  app.post("/api/auth/refresh", {
    schema: { tags: ["Auth"], summary: "Refresh access token" },
    handler: async (req, reply) => {
      const token = req.cookies.refresh_token;
      if (!token) {
        return reply.status(401).send({ error: "No refresh token" });
      }
      try {
        const tokens = await authService.refresh(token);
        return reply
          .setCookie("access_token", tokens.accessToken, {
            ...COOKIE_OPTIONS,
            maxAge: 15 * 60,
          })
          .setCookie("refresh_token", tokens.refreshToken, {
            ...COOKIE_OPTIONS,
            path: "/api/auth/refresh",
            maxAge: 7 * 24 * 60 * 60,
          })
          .send({ message: "Token refreshed" });
      } catch (err: unknown) {
        req.log.error(err, "Token refresh failed");
        const message = err instanceof Error ? err.message : "Session expired. Please sign in again.";
        return reply.status(401).send({ error: message });
      }
    },
  });

  // ── POST /api/auth/logout ──────────────────────────
  app.post("/api/auth/logout", {
    schema: { tags: ["Auth"], summary: "Sign out" },
    handler: async (req, reply) => {
      const token = req.cookies.refresh_token;
      if (token) {
        await authService.logout(token);
      }
      return reply
        .clearCookie("access_token", COOKIE_OPTIONS)
        .clearCookie("refresh_token", { ...COOKIE_OPTIONS, path: "/api/auth/refresh" })
        .send({ message: "Logged out" });
    },
  });

  // ── GET /api/auth/me ───────────────────────────────
  app.get("/api/auth/me", {
    preHandler: [authenticate],
    schema: { tags: ["Auth"], summary: "Get current user profile" },
    handler: async (req, reply) => {
      try {
        const user = await authService.getMe(req.user.id);
        return reply.send(user);
      } catch {
        return reply.status(401).send({ error: "Unauthorized" });
      }
    },
  });

  // ── DELETE /api/auth/account ───────────────────────
  app.delete("/api/auth/account", {
    preHandler: [authenticate],
    schema: {
      tags: ["Auth"],
      summary: "Delete account and all associated data",
      body: {
        type: "object",
        properties: {
          confirm: { type: "string" },
          password: { type: "string" },
        },
        required: ["confirm"],
      },
    },
    handler: async (req, reply) => {
      const parsed = DeleteAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: formatZodError(parsed.error) });
      }
      try {
        await authService.deleteAccount(req.user.id, parsed.data.password);
        return reply
          .clearCookie("access_token", COOKIE_OPTIONS)
          .clearCookie("refresh_token", {
            ...COOKIE_OPTIONS,
            path: "/api/auth/refresh",
          })
          .status(204)
          .send();
      } catch (err: unknown) {
        req.log.error(err, "Account deletion failed");
        const message = err instanceof Error ? err.message : "Account deletion failed. Please try again.";
        return reply.status(400).send({ error: message });
      }
    },
  });

  // ═══════════════════════════════════════════════════
  //  OAuth — Google
  // ═══════════════════════════════════════════════════

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  app.get<{ Querystring: { prompt?: string } }>("/api/auth/google", {
    schema: {
      tags: ["Auth"],
      summary: "Redirect to Google OAuth",
      querystring: {
        type: "object",
        properties: {
          prompt: { type: "string" },
        },
      },
    },
    handler: async (req, reply) => {
      const state = generateState();
      const params = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID ?? "",
        redirect_uri: `${env.APP_URL}/api/auth/google/callback`,
        response_type: "code",
        scope: "openid email profile",
        state,
      });
      // Pass prompt parameter if provided (e.g. "none" for silent auth)
      if (req.query.prompt) {
        params.set("prompt", req.query.prompt);
      }
      return reply.redirect(
        `https://accounts.google.com/o/oauth2/v2/auth?${params}`
      );
    },
  });

  app.get<{ Querystring: { code?: string; state: string; error?: string } }>(
    "/api/auth/google/callback",
    {
      schema: {
        tags: ["Auth"],
        summary: "Handle Google OAuth callback",
        querystring: {
          type: "object",
          properties: {
            code: { type: "string" },
            state: { type: "string" },
            error: { type: "string" },
          },
          required: ["state"],
        },
      },
      handler: async (req, reply) => {
        if (!validateState(req.query.state)) {
          return reply.status(403).send({ error: "Invalid OAuth state" });
        }

        // Handle OAuth error responses (e.g. from prompt=none silent auth)
        if (req.query.error || !req.query.code) {
          const error = req.query.error ?? "oauth_cancelled";
          return reply.redirect(
            `${env.APP_URL}/oauth/callback?error=${encodeURIComponent(error)}`
          );
        }

        try {
          // Exchange code for tokens
          const tokenRes = await fetch(
            "https://oauth2.googleapis.com/token",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                code: req.query.code,
                client_id: env.GOOGLE_CLIENT_ID,
                client_secret: env.GOOGLE_CLIENT_SECRET,
                redirect_uri: `${env.APP_URL}/api/auth/google/callback`,
                grant_type: "authorization_code",
              }),
            }
          );

          if (!tokenRes.ok) {
            throw new Error("Failed to exchange Google auth code");
          }

          const tokenData = (await tokenRes.json()) as {
            access_token: string;
          };

          // Fetch user profile
          const profileRes = await fetch(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            {
              headers: {
                Authorization: `Bearer ${tokenData.access_token}`,
              },
            }
          );

          if (!profileRes.ok) {
            throw new Error("Failed to fetch Google profile");
          }

          const profile = (await profileRes.json()) as {
            id: string;
            email: string;
            given_name?: string;
            family_name?: string;
          };

          const tokens = await authService.oauthLogin("GOOGLE", {
            email: profile.email,
            firstName: profile.given_name ?? "",
            lastName: profile.family_name ?? "",
            providerId: profile.id,
          });

          return reply
            .setCookie("access_token", tokens.accessToken, {
              ...COOKIE_OPTIONS,
              maxAge: 15 * 60,
            })
            .setCookie("refresh_token", tokens.refreshToken, {
              ...COOKIE_OPTIONS,
              path: "/api/auth/refresh",
              maxAge: 7 * 24 * 60 * 60,
            })
            .redirect(`${env.APP_URL}/oauth/callback?success=true`);
        } catch (err: unknown) {
          if (err instanceof AccountLinkRequiredError) {
            return handleAccountLinkRequired(app, authService, err, reply);
          }
          const message =
            err instanceof Error ? err.message : "OAuth failed";
          app.log.error({ err }, "Google OAuth error");
          return reply.redirect(
            `${env.APP_URL}/login?error=${encodeURIComponent(message)}`
          );
        }
      },
    }
  );
  } // end Google OAuth

  // ═══════════════════════════════════════════════════
  //  OAuth — Microsoft Entra ID
  // ═══════════════════════════════════════════════════

  if (env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET && env.MICROSOFT_TENANT_ID) {
  app.get<{ Querystring: { prompt?: string } }>("/api/auth/microsoft", {
    schema: {
      tags: ["Auth"],
      summary: "Redirect to Microsoft OAuth",
      querystring: {
        type: "object",
        properties: {
          prompt: { type: "string" },
        },
      },
    },
    handler: async (req, reply) => {
      const state = generateState();
      const params = new URLSearchParams({
        client_id: env.MICROSOFT_CLIENT_ID ?? "",
        redirect_uri: `${env.APP_URL}/api/auth/microsoft/callback`,
        response_type: "code",
        scope: "openid email profile User.Read",
        state,
        response_mode: "query",
      });
      // Pass prompt parameter if provided (e.g. "none" for silent auth)
      if (req.query.prompt) {
        params.set("prompt", req.query.prompt);
      }
      return reply.redirect(
        `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize?${params}`
      );
    },
  });

  app.get<{ Querystring: { code?: string; state: string; error?: string; error_description?: string } }>(
    "/api/auth/microsoft/callback",
    {
      schema: {
        tags: ["Auth"],
        summary: "Handle Microsoft Entra ID OAuth callback",
        querystring: {
          type: "object",
          properties: {
            code: { type: "string" },
            state: { type: "string" },
            error: { type: "string" },
            error_description: { type: "string" },
          },
          required: ["state"],
        },
      },
      handler: async (req, reply) => {
        if (!validateState(req.query.state)) {
          return reply.status(403).send({ error: "Invalid OAuth state" });
        }

        // Handle OAuth error responses (e.g. from prompt=none silent auth)
        if (req.query.error || !req.query.code) {
          const error = req.query.error ?? "oauth_cancelled";
          if (req.query.error_description) {
            app.log.warn({ error, description: req.query.error_description }, "Microsoft OAuth error response");
          }
          return reply.redirect(
            `${env.APP_URL}/oauth/callback?error=${encodeURIComponent(error)}`
          );
        }

        try {
          // Exchange code for tokens
          const tokenRes = await fetch(
            `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/token`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: new URLSearchParams({
                code: req.query.code,
                client_id: env.MICROSOFT_CLIENT_ID ?? "",
                client_secret: env.MICROSOFT_CLIENT_SECRET ?? "",
                redirect_uri: `${env.APP_URL}/api/auth/microsoft/callback`,
                grant_type: "authorization_code",
                scope: "openid email profile User.Read",
              }),
            }
          );

          if (!tokenRes.ok) {
            throw new Error("Failed to exchange Microsoft auth code");
          }

          const tokenData = (await tokenRes.json()) as {
            access_token: string;
          };

          // Fetch user profile from Microsoft Graph
          const profileRes = await fetch(
            "https://graph.microsoft.com/v1.0/me",
            {
              headers: {
                Authorization: `Bearer ${tokenData.access_token}`,
              },
            }
          );

          if (!profileRes.ok) {
            throw new Error("Failed to fetch Microsoft profile");
          }

          const profile = (await profileRes.json()) as {
            id: string;
            mail?: string;
            userPrincipalName: string;
            givenName?: string;
            surname?: string;
          };

          const tokens = await authService.oauthLogin("MICROSOFT", {
            email: profile.mail ?? profile.userPrincipalName,
            firstName: profile.givenName ?? "",
            lastName: profile.surname ?? "",
            providerId: profile.id,
          });

          return reply
            .setCookie("access_token", tokens.accessToken, {
              ...COOKIE_OPTIONS,
              maxAge: 15 * 60,
            })
            .setCookie("refresh_token", tokens.refreshToken, {
              ...COOKIE_OPTIONS,
              path: "/api/auth/refresh",
              maxAge: 7 * 24 * 60 * 60,
            })
            .redirect(`${env.APP_URL}/oauth/callback?success=true`);
        } catch (err: unknown) {
          if (err instanceof AccountLinkRequiredError) {
            return handleAccountLinkRequired(app, authService, err, reply);
          }
          const message =
            err instanceof Error ? err.message : "OAuth failed";
          app.log.error({ err }, "Microsoft OAuth error");
          return reply.redirect(
            `${env.APP_URL}/login?error=${encodeURIComponent(message)}`
          );
        }
      },
    }
  );
  } // end Microsoft OAuth

  // ═══════════════════════════════════════════════════
  //  OAuth — Account Link Verification
  // ═══════════════════════════════════════════════════

  app.post<{ Body: { code: string } }>("/api/auth/oauth/verify-link", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      tags: ["Auth"],
      summary: "Verify code and link OAuth account to existing local account",
      body: {
        type: "object",
        properties: { code: { type: "string" } },
        required: ["code"],
      },
    },
    handler: async (req, reply) => {
      const linkToken = req.cookies.oauth_link_token;
      if (!linkToken) {
        return reply.status(400).send({ error: "No pending account link" });
      }
      try {
        const payload = app.jwt.verify<{
          purpose: string;
          provider: string;
          email: string;
          providerId: string;
        }>(linkToken);

        if (payload.purpose !== "oauth_link") {
          return reply.status(400).send({ error: "Invalid link token" });
        }

        const tokens = await authService.completeOAuthLink(
          payload.email,
          req.body.code,
          payload.provider as AuthProvider,
          payload.providerId
        );

        return reply
          .clearCookie("oauth_link_token", COOKIE_OPTIONS)
          .setCookie("access_token", tokens.accessToken, {
            ...COOKIE_OPTIONS,
            maxAge: 15 * 60,
          })
          .setCookie("refresh_token", tokens.refreshToken, {
            ...COOKIE_OPTIONS,
            path: "/api/auth/refresh",
            maxAge: 7 * 24 * 60 * 60,
          })
          .send({ message: "Account linked successfully" });
      } catch (err: unknown) {
        req.log.error(err, "OAuth link verification failed");
        const message = err instanceof Error ? err.message : "Verification failed";
        return reply.status(400).send({ error: message });
      }
    },
  });

  app.post("/api/auth/oauth/resend-link-code", {
    config: { rateLimit: { max: 2, timeWindow: "1 minute" } },
    schema: {
      tags: ["Auth"],
      summary: "Resend verification code for OAuth account linking",
    },
    handler: async (req, reply) => {
      const linkToken = req.cookies.oauth_link_token;
      if (!linkToken) {
        return reply.status(400).send({ error: "No pending account link" });
      }
      try {
        const payload = app.jwt.verify<{
          purpose: string;
          email: string;
        }>(linkToken);

        if (payload.purpose !== "oauth_link") {
          return reply.status(400).send({ error: "Invalid link token" });
        }

        await authService.initiateOAuthLink(payload.email);
        return reply.send({ message: "Verification code sent" });
      } catch (err: unknown) {
        req.log.error(err, "OAuth link resend failed");
        return reply.status(400).send({ error: "Failed to resend code" });
      }
    },
  });
}
