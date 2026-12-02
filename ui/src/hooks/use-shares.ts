// src/hooks/use-shares.ts — React Query hooks for blog sharing
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Search users by name or email */
export function useSearchUsers(query: string) {
  return useQuery({
    queryKey: ["users", "search", query],
    queryFn: () => api.searchUsers(query),
    enabled: query.trim().length >= 2,
  });
}

/** Share blogs with another user */
export function useShareBlogs() {
  return useMutation({
    mutationFn: ({ receiverId, blogIds, message }: { receiverId: string; blogIds: string[]; message?: string }) =>
      api.shareBlogs(receiverId, blogIds, message),
  });
}

/** List received shared blogs */
export function useSharedBlogs(status?: string) {
  return useQuery({
    queryKey: ["sharedBlogs", status],
    queryFn: () => api.getSharedBlogs(status),
  });
}

/** Count of pending shared blogs (for badge) */
export function useSharedBlogCount() {
  return useQuery({
    queryKey: ["sharedBlogs", "count"],
    queryFn: () => api.getSharedBlogCount(),
    refetchOnWindowFocus: true,
  });
}

/** Accept a shared blog */
export function useAcceptShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.acceptSharedBlog(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sharedBlogs"] });
      qc.invalidateQueries({ queryKey: ["blogs"] });
    },
  });
}

/** Dismiss a shared blog */
export function useDismissShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.dismissSharedBlog(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sharedBlogs"] });
    },
  });
}

/** Bulk accept or dismiss shared blogs */
export function useBulkShareAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: "accept" | "dismiss" }) =>
      api.bulkShareAction(ids, action),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sharedBlogs"] });
      qc.invalidateQueries({ queryKey: ["blogs"] });
    },
  });
}
