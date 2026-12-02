// src/lib/api.ts — Typed HTTP client for the backend API
const BASE = "/api";

/** Map HTTP status codes to user-friendly messages */
function friendlyStatusMessage(status: number): string {
  switch (status) {
    case 400:
      return "Please check your input and try again.";
    case 401:
      return "Please sign in again.";
    case 403:
      return "You don't have permission to perform this action.";
    case 404:
      return "The requested item was not found.";
    case 409:
      return "This item already exists.";
    case 429:
      return "Too many requests. Please wait a moment and try again.";
    default:
      return "Something went wrong. Please try again later.";
  }
}

/** Extract a human-readable error string from an API response body */
function extractErrorMessage(body: Record<string, unknown>, status: number): string {
  const err = body.error;
  if (typeof err === "string" && err.length > 0) return err;
  // Zod flatten objects or other non-string errors — fall back to friendly message
  return friendlyStatusMessage(status);
}

/** Event target for auth lifecycle events */
export const authEvents = new EventTarget();

/** Custom error class for 401 responses so callers can distinguish auth failures */
export class AuthError extends Error {
  status = 401;
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Single in-flight refresh promise shared across concurrent 401s.
 * Prevents a stampede of parallel refresh calls when multiple queries
 * hit 401 at the same time.
 */
let refreshPromise: Promise<boolean> | null = null;

function doRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/** Generic fetch wrapper with error handling and auto-refresh */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { ...init?.headers as Record<string, string> };
  if (init?.body) {
    headers["Content-Type"] = "application/json";
  }
  let res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  // Auto-refresh on 401 (except auth endpoints)
  if (res.status === 401 && !path.startsWith("/auth/")) {
    const refreshed = await doRefresh();
    if (refreshed) {
      // Retry original request with fresh token
      res = await fetch(`${BASE}${path}`, {
        ...init,
        headers,
        credentials: "include",
      });
    } else {
      // Refresh failed — broadcast immediately so the app can redirect
      authEvents.dispatchEvent(new Event("auth:expired"));
      throw new AuthError("Please sign in again.");
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(extractErrorMessage(body, res.status));
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

// ── Blog validation types ─────────────────────────────────
export interface UrlValidationResult {
  valid: boolean;
  feedType: "rss" | "txt" | "html" | null;
  feedUrl: string | null;
  reason: string;
  checks: {
    rss: { found: boolean; url: string | null };
    llmsTxt: { found: boolean; url: string | null };
    robotsTxt: { exists: boolean; allowsAgent: boolean };
  };
}

// ── Blog types ────────────────────────────────────────────
export interface Blog {
  id: string;
  url: string;
  feedUrl: string | null;
  title: string;
  description: string;
  faviconUrl: string | null;
  feedType: string;
  type: string;
  createdAt: string;
  updatedAt: string;
  lastFetched: string | null;
  _count?: { posts: number };
  users?: { customTitle: string | null }[];
}

// ── Post types ────────────────────────────────────────────
export interface Post {
  id: string;
  blogId: string;
  title: string;
  link: string;
  summary: string;
  content: string;
  author: string;
  thumbnail: string | null;
  tags: string[];
  publishedAt: string;
  readPercentage?: number;
  isRead?: boolean;
  aiSummary?: string | null;
  blog?: { title: string; faviconUrl: string | null; url: string };
}

export interface PaginatedPosts {
  posts: Post[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PostQuery {
  page?: number;
  limit?: number;
  blogId?: string;
  tag?: string;
  blogType?: string;
  from?: string;
  to?: string;
}

// ── User search types ─────────────────────────────────────
export interface UserSearchResult {
  id: string;
  firstName: string;
  lastName: string;
  maskedEmail: string;
}

// ── Share types ───────────────────────────────────────────
export interface BlogShare {
  id: string;
  senderId: string;
  receiverId: string;
  blogId: string;
  message: string | null;
  status: "PENDING" | "ACCEPTED" | "DISMISSED";
  createdAt: string;
  blog: Blog & { _count?: { posts: number } };
  sender: { id: string; firstName: string; lastName: string };
}

// ── Settings types ────────────────────────────────────────
export interface Settings {
  postLimitDefault: number;
  scrapeIntervalMinutes: number;
}

// ── Bookmark types ────────────────────────────────────────
export interface Bookmark {
  id: string;
  label: string;
  createdAt: string;
  updatedAt: string;
  _count: { posts: number };
}

export interface BookmarkWithPosts extends Bookmark {
  posts: Post[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PostBookmarkInfo {
  bookmarkId: string;
  label: string;
}

// ── API functions ─────────────────────────────────────────

export const api = {
  // Blogs
  getBlogs: (type?: string) => {
    const params = type ? `?type=${type}` : "";
    return request<Blog[]>(`/blogs${params}`);
  },
  getBlog: (id: string) => request<Blog>(`/blogs/${id}`),
  validateBlogUrl: (url: string) =>
    request<UrlValidationResult>("/blogs/validate", { method: "POST", body: JSON.stringify({ url }) }),
  addBlog: (url: string, title?: string, type?: string) =>
    request<Blog>("/blogs", { method: "POST", body: JSON.stringify({ url, ...(title ? { title } : {}), ...(type ? { type } : {}) }) }),
  deleteBlog: (id: string) => request<void>(`/blogs/${id}`, { method: "DELETE" }),
  deleteBlogs: (ids: string[]) =>
    request<{ removed: number; failed: number }>("/blogs", { method: "DELETE", body: JSON.stringify({ ids }) }),
  getBlogDeleteInfo: (id: string) => request<{ postCount: number; bookmarkedPostCount: number }>(`/blogs/${id}/delete-info`),
  updateBlog: (id: string, data: { title: string }) =>
    request<Blog>(`/blogs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  refreshBlog: (id: string) => request<{ added: number }>(`/blogs/${id}/refresh`, { method: "POST" }),
  startImport: (blogs: { url: string; title?: string }[]) =>
    request<{ importId: string; count: number }>("/blogs/import", { method: "POST", body: JSON.stringify({ blogs }) }),

  // User search
  searchUsers: (query: string) =>
    request<UserSearchResult[]>(`/users/search?q=${encodeURIComponent(query)}`),

  // Blog sharing
  shareBlogs: (receiverId: string, blogIds: string[], message?: string) =>
    request<{ shared: number; skipped: number }>("/blogs/share", {
      method: "POST",
      body: JSON.stringify({ receiverId, blogIds, ...(message ? { message } : {}) }),
    }),
  getSharedBlogs: (status?: string) => {
    const params = status ? `?status=${status}` : "";
    return request<BlogShare[]>(`/blogs/shared${params}`);
  },
  getSharedBlogCount: () =>
    request<{ count: number }>("/blogs/shared/count"),
  acceptSharedBlog: (id: string) =>
    request<{ ok: boolean }>(`/blogs/shared/${id}/accept`, { method: "POST" }),
  dismissSharedBlog: (id: string) =>
    request<{ ok: boolean }>(`/blogs/shared/${id}/dismiss`, { method: "POST" }),
  bulkShareAction: (ids: string[], action: "accept" | "dismiss") =>
    request<{ updated: number }>("/blogs/shared/bulk", { method: "POST", body: JSON.stringify({ ids, action }) }),

  // Posts
  getPosts: (query: PostQuery = {}) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined) params.set(k, String(v));
    });
    return request<PaginatedPosts>(`/posts?${params}`);
  },
  getPost: (id: string) => request<Post>(`/posts/${id}`),
  updatePostTags: (id: string, tags: string[]) =>
    request<Post>(`/posts/${id}/tags`, { method: "PATCH", body: JSON.stringify({ tags }) }),
  getAllTags: (blogType?: string) => {
    const params = blogType ? `?blogType=${blogType}` : "";
    return request<string[]>(`/posts/tags${params}`);
  },
  updateReadProgress: (id: string, percentage: number) =>
    request<void>(`/posts/${id}/progress`, { method: "PATCH", body: JSON.stringify({ percentage }) }),
  markAsRead: (id: string) =>
    request<void>(`/posts/${id}/read`, { method: "POST" }),
  markAsUnread: (id: string) =>
    request<void>(`/posts/${id}/read`, { method: "DELETE" }),
  getPostBookmarks: (id: string) =>
    request<PostBookmarkInfo[]>(`/posts/${id}/bookmarks`),

  // Bookmarks
  getBookmarks: () => request<Bookmark[]>("/bookmarks"),
  getBookmark: (id: string, page?: number, limit?: number) => {
    const params = new URLSearchParams();
    if (page) params.set("page", String(page));
    if (limit) params.set("limit", String(limit));
    const qs = params.toString();
    return request<BookmarkWithPosts>(`/bookmarks/${id}${qs ? `?${qs}` : ""}`);
  },
  createBookmark: (label: string) =>
    request<Bookmark>("/bookmarks", { method: "POST", body: JSON.stringify({ label }) }),
  updateBookmark: (id: string, label: string) =>
    request<Bookmark>(`/bookmarks/${id}`, { method: "PATCH", body: JSON.stringify({ label }) }),
  deleteBookmark: (id: string) =>
    request<void>(`/bookmarks/${id}`, { method: "DELETE" }),
  addPostToBookmark: (bookmarkId: string, postId: string) =>
    request<void>(`/bookmarks/${bookmarkId}/posts`, { method: "POST", body: JSON.stringify({ postId }) }),
  removePostFromBookmark: (bookmarkId: string, postId: string) =>
    request<void>(`/bookmarks/${bookmarkId}/posts/${postId}`, { method: "DELETE" }),

  // Settings
  getSettings: () => request<Settings>("/settings"),
  updateSettings: (data: Partial<Settings>) =>
    request<Settings>("/settings", { method: "PATCH", body: JSON.stringify(data) }),

  // Summarization settings
  getModelProviders: () => request<ProviderInfo[]>("/settings/model-providers"),
  setModelProviders: (providers: ProviderInfo[]) =>
    request<ProviderInfo[]>("/settings/model-providers", {
      method: "PUT",
      body: JSON.stringify({ providers }),
    }),
  getSummarizationKey: () => request<SummarizationKeyResponse>("/settings/summarization"),
  setSummarizationKey: (data: { provider: string; model: string; apiKey: string; endpointUrl?: string }) =>
    request<{ provider: string; model: string; maskedApiKey: string; endpointUrl?: string }>("/settings/summarization", {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  testApiKey: (data: { provider: string; model: string; apiKey: string; endpointUrl?: string }) =>
    request<TestApiKeyResponse>("/settings/summarization/test", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getSummarizationPrompt: () => request<SummarizationPromptResponse>("/settings/summarization-prompt"),
  setSummarizationPrompt: (prompt: string) =>
    request<SummarizationPromptResponse>("/settings/summarization-prompt", {
      method: "PUT",
      body: JSON.stringify({ prompt }),
    }),

  // Post summary generation
  generatePostSummary: (id: string) =>
    request<{ summary: string }>(`/posts/${id}/summary`, { method: "POST" }),

  // Auth
  signup: (data: { firstName: string; lastName?: string; email: string; password: string }) =>
    request<{ message: string }>("/auth/signup", { method: "POST", body: JSON.stringify(data) }),
  verifyEmail: (data: { email: string; code: string }) =>
    request<{ message: string }>("/auth/verify-email", { method: "POST", body: JSON.stringify(data) }),
  resendCode: (email: string) =>
    request<{ message: string }>("/auth/resend-code", { method: "POST", body: JSON.stringify({ email }) }),
  login: (data: { email: string; password: string }) =>
    request<{ message: string }>("/auth/login", { method: "POST", body: JSON.stringify(data) }),
  logout: () =>
    request<{ message: string }>("/auth/logout", { method: "POST" }),
  refreshToken: () =>
    request<{ message: string }>("/auth/refresh", { method: "POST" }),
  getMe: () =>
    request<AuthUser>("/auth/me"),
  deleteAccount: (data: { confirm: string; password?: string }) =>
    request<void>("/auth/account", { method: "DELETE", body: JSON.stringify(data) }),
  getAuthConfig: () =>
    request<{ google: boolean; microsoft: boolean }>("/auth/config"),
  getGoogleAuthUrl: (prompt?: string) => {
    const params = prompt ? `?prompt=${encodeURIComponent(prompt)}` : "";
    return `${BASE}/auth/google${params}`;
  },
  getMicrosoftAuthUrl: (prompt?: string) => {
    const params = prompt ? `?prompt=${encodeURIComponent(prompt)}` : "";
    return `${BASE}/auth/microsoft${params}`;
  },
  verifyOAuthLink: (code: string) =>
    request<{ message: string }>("/auth/oauth/verify-link", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  resendOAuthLinkCode: () =>
    request<{ message: string }>("/auth/oauth/resend-link-code", {
      method: "POST",
    }),
};

// ── Auth types ────────────────────────────────────────────
export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  provider: "LOCAL" | "GOOGLE" | "MICROSOFT";
  emailVerified: boolean;
  role: "USER" | "ADMIN";
  createdAt: string;
  blogCount?: number;
  postCount?: number;
  bookmarkCount?: number;
}

// ── Summarization types ───────────────────────────────────
export interface ModelInfo {
  id: string;
  name: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  models: ModelInfo[];
  customEndpoint?: boolean;
}

export interface SummarizationKeyResponse {
  configured: boolean;
  provider?: string;
  model?: string;
  maskedApiKey?: string;
  endpointUrl?: string;
}

export interface SummarizationPromptResponse {
  prompt: string;
  isDefault: boolean;
}

export interface TestApiKeyResponse {
  success: boolean;
  message: string;
}
