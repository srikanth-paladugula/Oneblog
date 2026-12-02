// src/hooks/use-bookmarks.ts — React Query hooks for bookmark operations
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** List all bookmarks for the current user */
export function useBookmarks() {
  return useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api.getBookmarks(),
  });
}

/** Get a single bookmark with paginated posts */
export function useBookmark(id: string | null, page = 1) {
  return useQuery({
    queryKey: ["bookmark", id, page],
    queryFn: () => api.getBookmark(id!, page),
    enabled: !!id,
  });
}

/** Create a new bookmark */
export function useCreateBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (label: string) => api.createBookmark(label),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
    },
  });
}

/** Rename a bookmark */
export function useUpdateBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, label }: { id: string; label: string }) => api.updateBookmark(id, label),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
      qc.invalidateQueries({ queryKey: ["bookmark", id] });
    },
  });
}

/** Delete a bookmark */
export function useDeleteBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteBookmark(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
      qc.removeQueries({ queryKey: ["bookmark", id] });
    },
  });
}

/** Add a post to a bookmark */
export function useAddPostToBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ bookmarkId, postId }: { bookmarkId: string; postId: string }) =>
      api.addPostToBookmark(bookmarkId, postId),
    onSuccess: (_data, { bookmarkId, postId }) => {
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
      qc.invalidateQueries({ queryKey: ["bookmark", bookmarkId] });
      qc.invalidateQueries({ queryKey: ["post-bookmarks", postId] });
    },
  });
}

/** Remove a post from a bookmark */
export function useRemovePostFromBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ bookmarkId, postId }: { bookmarkId: string; postId: string }) =>
      api.removePostFromBookmark(bookmarkId, postId),
    onSuccess: (_data, { bookmarkId, postId }) => {
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
      qc.invalidateQueries({ queryKey: ["bookmark", bookmarkId] });
      qc.invalidateQueries({ queryKey: ["post-bookmarks", postId] });
    },
  });
}

/** Get which bookmarks contain a given post */
export function usePostBookmarks(postId: string | null) {
  return useQuery({
    queryKey: ["post-bookmarks", postId],
    queryFn: () => api.getPostBookmarks(postId!),
    enabled: !!postId,
  });
}
