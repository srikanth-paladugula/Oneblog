// src/hooks/use-posts.ts — React Query hooks for post operations
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type BookmarkWithPosts, type PaginatedPosts, type Post, type PostQuery } from "@/lib/api";

function applyReadProgress(post: Post, percentage: number): Post {
  const safePercentage = Math.max(0, Math.min(100, percentage));
  return {
    ...post,
    readPercentage: safePercentage,
    // Keep read state sticky once complete unless explicitly marked unread.
    isRead: post.isRead || safePercentage >= 100,
  };
}

function patchPaginatedPosts(
  data: PaginatedPosts | undefined,
  id: string,
  percentage: number
): PaginatedPosts | undefined {
  if (!data) return data;
  let changed = false;
  const posts = data.posts.map((post) => {
    if (post.id !== id) return post;
    changed = true;
    return applyReadProgress(post, percentage);
  });
  return changed ? { ...data, posts } : data;
}

function patchBookmarkPosts(
  data: BookmarkWithPosts | undefined,
  id: string,
  percentage: number
): BookmarkWithPosts | undefined {
  if (!data) return data;
  let changed = false;
  const posts = data.posts.map((post) => {
    if (post.id !== id) return post;
    changed = true;
    return applyReadProgress(post, percentage);
  });
  return changed ? { ...data, posts } : data;
}

/** Paginated, filtered post feed */
export function usePosts(query: PostQuery = {}) {
  return useQuery({
    queryKey: ["posts", query],
    queryFn: () => api.getPosts(query),
    placeholderData: (prev) => prev, // keep previous data while loading next page
  });
}

/** Single post by ID (full content) */
export function usePost(id: string | null) {
  return useQuery({
    queryKey: ["post", id],
    queryFn: () => api.getPost(id!),
    enabled: !!id,
  });
}

/** Get all distinct tags (optionally filtered by blog type) */
export function useAllTags(blogType?: string) {
  return useQuery({
    queryKey: ["tags", blogType],
    queryFn: () => api.getAllTags(blogType),
    staleTime: 30_000,
  });
}

/** Update tags on a post */
export function useUpdatePostTags() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, tags }: { id: string; tags: string[] }) => api.updatePostTags(id, tags),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["tags"] });
    },
  });
}

/** Update read progress on a post */
export function useUpdateReadProgress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, percentage }: { id: string; percentage: number }) =>
      api.updateReadProgress(id, percentage),
    onMutate: async ({ id, percentage }) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: ["post", id] }),
        qc.cancelQueries({ queryKey: ["posts"] }),
        qc.cancelQueries({ queryKey: ["bookmark"] }),
      ]);

      const previousPost = qc.getQueryData<Post>(["post", id]);
      const previousPosts = qc.getQueriesData<PaginatedPosts>({ queryKey: ["posts"] });
      const previousBookmarks = qc.getQueriesData<BookmarkWithPosts>({ queryKey: ["bookmark"] });

      if (previousPost) {
        qc.setQueryData<Post>(["post", id], applyReadProgress(previousPost, percentage));
      }

      for (const [key, data] of previousPosts) {
        qc.setQueryData<PaginatedPosts>(key, patchPaginatedPosts(data, id, percentage));
      }

      for (const [key, data] of previousBookmarks) {
        qc.setQueryData<BookmarkWithPosts>(key, patchBookmarkPosts(data, id, percentage));
      }

      return { previousPost, previousPosts, previousBookmarks, id };
    },
    onError: (_error, _variables, context) => {
      if (!context) return;

      qc.setQueryData(["post", context.id], context.previousPost);
      for (const [key, data] of context.previousPosts) {
        qc.setQueryData(key, data);
      }
      for (const [key, data] of context.previousBookmarks) {
        qc.setQueryData(key, data);
      }
    },
    onSettled: (_data, _error, { id }) => {
      // Keep updates cheap during active reading; only refresh the specific post cache.
      qc.invalidateQueries({ queryKey: ["post", id], exact: true });
    },
  });
}

/** Mark a post as fully read */
export function useMarkAsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.markAsRead(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["post", id] });
      qc.invalidateQueries({ queryKey: ["bookmark"] });
    },
  });
}

/** Mark a post as unread */
export function useMarkAsUnread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.markAsUnread(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["post", id] });
      qc.invalidateQueries({ queryKey: ["bookmark"] });
    },
  });
}

/** Generate AI summary for a post */
export function useGenerateSummary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.generatePostSummary(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["post", id] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}
