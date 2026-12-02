import type { ZodError } from "zod";

/**
 * Convert a ZodError into a single human-readable string.
 * Extracts the individual field messages defined in the Zod schema
 * (e.g. "Invalid email address", "Password must be at least 8 characters")
 * and joins them with "; ".
 */
export function formatZodError(error: ZodError): string {
  return error.issues.map((issue) => issue.message).join("; ");
}
