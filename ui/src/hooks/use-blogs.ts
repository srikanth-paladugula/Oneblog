// src/hooks/use-blogs.ts — React Query hooks for blog operations
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Fetch all tracked blogs, optionally filtered by type */
export function useBlogs(type?: string) {
  return useQuery({
    queryKey: ["blogs", type],
    queryFn: () => api.getBlogs(type),
  });
}

/** Fetch a single blog by ID */
export function useBlog(id: string) {
  return useQuery({
    queryKey: ["blogs", id],
    queryFn: () => api.getBlog(id),
    enabled: !!id,
  });
}

/** Validate a blog URL before adding */
export function useValidateBlog() {
  return useMutation({
    mutationFn: (url: string) => api.validateBlogUrl(url),
  });
}

/** Add a new blog URL */
export function useAddBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ url, title, type }: { url: string; title?: string; type?: string }) => api.addBlog(url, title, type),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["blogs"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

/** Update a blog's title */
export function useUpdateBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => api.updateBlog(id, { title }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["blogs"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

/** Delete a tracked blog */
export function useDeleteBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteBlog(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["blogs"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
    },
  });
}

/** Delete multiple tracked blogs at once */
export function useDeleteBlogs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.deleteBlogs(ids),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["blogs"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
    },
  });
}

/** Fetch info about what deleting a blog will affect */
export function useBlogDeleteInfo(id: string | null) {
  return useQuery({
    queryKey: ["blogs", id, "delete-info"],
    queryFn: () => api.getBlogDeleteInfo(id!),
    enabled: !!id,
  });
}

/** Manually refresh a blog's posts */
export function useRefreshBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.refreshBlog(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["blogs"] });
    },
  });
}
