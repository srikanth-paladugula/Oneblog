// src/application/services/auth.service.ts
import * as argon2 from "argon2";
import * as crypto from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { UserRepository } from "../../infrastructure/repositories/user.repository.js";
import { sendVerificationEmail } from "../../config/email.js";
import { env } from "../../config/env.js";
import type { SignupDto, LoginDto, VerifyEmailDto } from "../../domain/dtos/auth.dto.js";
import type { AuthProvider } from "@prisma/client";

const userRepo = new UserRepository();

const ACCOUNT_LOCK_MINUTES = 15;
const MAX_FAILED_ATTEMPTS = 5;
const VERIFICATION_CODE_TTL_MIN = 15;
const REFRESH_TOKEN_DAYS = 7;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface OAuthProfile {
  email: string;
  firstName: string;
  lastName: string;
  providerId: string;
}

export class AccountLinkRequiredError extends Error {
  constructor(
    public email: string,
    public provider: AuthProvider,
    public profile: OAuthProfile
  ) {
    super("Account linking requires verification");
    this.name = "AccountLinkRequiredError";
  }
}

export class AuthService {
  constructor(
    private signJwt: (payload: object, options?: object) => string,
    private verifyJwt: (token: string) => { id: string; email: string }
  ) {}

  async signup(dto: SignupDto) {
    const existing = await userRepo.findByEmail(dto.email);

    if (existing && existing.emailVerified) {
      throw new Error("Email already registered");
    }

    const passwordHash = await argon2.hash(dto.password);

    let user: { id: string; email: string; firstName: string };

    if (existing && !existing.emailVerified && existing.provider === "LOCAL") {
      // Allow re-signup: update details and resend verification code
      await prisma.emailVerification.deleteMany({ where: { userId: existing.id } });
      user = await prisma.user.update({
        where: { id: existing.id },
        data: {
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName ?? "",
        },
      });
    } else if (existing) {
      throw new Error("Email already registered");
    } else {
      user = await userRepo.create({
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName ?? "",
        provider: "LOCAL",
      });
    }

    // Generate 6-digit verification code
    const code = crypto.randomInt(100_000, 999_999).toString();
    await prisma.emailVerification.create({
      data: {
        userId: user.id,
        code,
        expiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MIN * 60_000),
      },
    });

    await sendVerificationEmail(user.email, code, user.firstName);

    return { message: "Account created. Please check your email for the verification code." };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const user = await userRepo.findByEmail(dto.email);
    if (!user) throw new Error("Invalid email or code");

    const record = await prisma.emailVerification.findFirst({
      where: {
        userId: user.id,
        code: dto.code,
        expiresAt: { gt: new Date() },
      },
    });

    if (!record) throw new Error("Invalid or expired verification code");

    await userRepo.updateEmailVerified(user.id);

    // Clean up used and expired codes
    await prisma.emailVerification.deleteMany({ where: { userId: user.id } });

    return { message: "Email verified successfully. You can now sign in." };
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const user = await userRepo.findByEmail(dto.email);
    if (!user || !user.passwordHash) {
      throw new Error("Invalid email or password");
    }

    // Check account lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const remainingMin = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / 60_000
      );
      throw new Error(
        `Account locked. Try again in ${remainingMin} minute(s).`
      );
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      const attempts = user.failedLoginAttempts + 1;
      await userRepo.incrementFailedLogins(user.id);

      if (attempts >= MAX_FAILED_ATTEMPTS) {
        await userRepo.lockAccount(
          user.id,
          new Date(Date.now() + ACCOUNT_LOCK_MINUTES * 60_000)
        );
        throw new Error(
          `Account locked for ${ACCOUNT_LOCK_MINUTES} minutes due to too many failed attempts.`
        );
      }

      throw new Error("Invalid email or password");
    }

    if (!user.emailVerified) {
      throw new Error("Please verify your email before signing in");
    }

    // Reset failed login attempts on successful login
    if (user.failedLoginAttempts > 0) {
      await userRepo.resetLoginAttempts(user.id);
    }

    return this.generateTokens(user.id, user.email);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const record = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!record || record.expiresAt < new Date()) {
      // If expired or not found, clean up
      if (record) {
        await prisma.refreshToken.delete({ where: { id: record.id } });
      }
      throw new Error("Invalid or expired refresh token");
    }

    // Token rotation: delete old, issue new pair
    await prisma.refreshToken.delete({ where: { id: record.id } });

    return this.generateTokens(record.user.id, record.user.email);
  }

  async logout(refreshToken: string) {
    await prisma.refreshToken
      .delete({ where: { token: refreshToken } })
      .catch(() => {
        // Token may already be deleted — that's fine
      });
  }

  async oauthLogin(
    provider: AuthProvider,
    profile: OAuthProfile
  ): Promise<TokenPair> {
    // Try to find by provider + providerId first
    let user = await userRepo.findByProviderId(provider, profile.providerId);

    if (!user) {
      // Try to find by email (link existing account)
      user = await userRepo.findByEmail(profile.email);

      if (user) {
        // If existing LOCAL account with password, require verification before linking
        if (user.provider === "LOCAL" && user.passwordHash) {
          throw new AccountLinkRequiredError(user.email, provider, profile);
        }
        // Non-LOCAL or no password — safe to link directly
        await userRepo.linkOAuthProvider(user.id, provider, profile.providerId);
        if (!user.emailVerified) {
          await userRepo.updateEmailVerified(user.id);
        }
      } else {
        // Create new user from OAuth
        user = await userRepo.create({
          email: profile.email,
          firstName: profile.firstName,
          lastName: profile.lastName,
          provider,
          providerId: profile.providerId,
          emailVerified: true,
        });
      }
    }

    return this.generateTokens(user.id, user.email);
  }

  async initiateOAuthLink(email: string) {
    const user = await userRepo.findByEmail(email);
    if (!user) throw new Error("User not found");

    // Delete old codes
    await prisma.emailVerification.deleteMany({ where: { userId: user.id } });

    const code = crypto.randomInt(100_000, 999_999).toString();
    await prisma.emailVerification.create({
      data: {
        userId: user.id,
        code,
        expiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MIN * 60_000),
      },
    });

    await sendVerificationEmail(user.email, code, user.firstName);
  }

  async completeOAuthLink(
    email: string,
    code: string,
    provider: AuthProvider,
    providerId: string
  ): Promise<TokenPair> {
    const user = await userRepo.findByEmail(email);
    if (!user) throw new Error("Invalid email or code");

    const record = await prisma.emailVerification.findFirst({
      where: {
        userId: user.id,
        code,
        expiresAt: { gt: new Date() },
      },
    });

    if (!record) throw new Error("Invalid or expired verification code");

    // Link OAuth provider
    await userRepo.linkOAuthProvider(user.id, provider, providerId);
    if (!user.emailVerified) {
      await userRepo.updateEmailVerified(user.id);
    }

    // Clean up codes
    await prisma.emailVerification.deleteMany({ where: { userId: user.id } });

    return this.generateTokens(user.id, user.email);
  }

  async getMe(userId: string) {
    const user = await userRepo.findById(userId);
    if (!user) throw new Error("User not found");

    const [blogCount, postCount, bookmarkCount] = await Promise.all([
      prisma.userBlog.count({ where: { userId } }),
      prisma.post.count({ where: { blog: { users: { some: { userId } } } } }),
      prisma.bookmark.count({ where: { userId } }),
    ]);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      provider: user.provider,
      emailVerified: user.emailVerified,
      role: user.role,
      createdAt: user.createdAt,
      blogCount,
      postCount,
      bookmarkCount,
    };
  }

  async deleteAccount(userId: string, password?: string) {
    const user = await userRepo.findById(userId);
    if (!user) throw new Error("User not found");

    // LOCAL users must confirm with password
    if (user.provider === "LOCAL") {
      if (!password || !user.passwordHash) {
        throw new Error("Password required to delete account");
      }
      const valid = await argon2.verify(user.passwordHash, password);
      if (!valid) throw new Error("Invalid password");
    }

    await userRepo.deleteUser(userId);
  }

  async resendVerificationCode(email: string) {
    const user = await userRepo.findByEmail(email);
    if (!user || user.emailVerified) {
      // Don't reveal whether account exists
      return { message: "If the email is registered, a new code has been sent." };
    }

    // Delete old codes
    await prisma.emailVerification.deleteMany({ where: { userId: user.id } });

    const code = crypto.randomInt(100_000, 999_999).toString();
    await prisma.emailVerification.create({
      data: {
        userId: user.id,
        code,
        expiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MIN * 60_000),
      },
    });

    await sendVerificationEmail(user.email, code, user.firstName);

    return { message: "If the email is registered, a new code has been sent." };
  }

  private async generateTokens(
    userId: string,
    email: string
  ): Promise<TokenPair> {
    const accessToken = this.signJwt(
      { id: userId, email },
      { expiresIn: "15m" }
    );

    const refreshToken = crypto.randomBytes(48).toString("hex");
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId,
        expiresAt: new Date(
          Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
        ),
      },
    });

    return { accessToken, refreshToken };
  }
}
