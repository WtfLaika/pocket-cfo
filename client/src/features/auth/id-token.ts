import { z } from "zod";

const payloadSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

/**
 * Reads the email address out of an ID token, only to prefill a form. The
 * signature is not checked here: the API verifies every token it is given, and
 * nothing read from this one grants access.
 */
export function emailFromIdToken(idToken: string): string | null {
  const payload = idToken.split(".")[1];
  if (!payload) return null;
  try {
    const base64 = payload
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const parsed = payloadSchema.safeParse(JSON.parse(atob(base64)));
    return parsed.success ? parsed.data.email : null;
  } catch {
    return null;
  }
}
