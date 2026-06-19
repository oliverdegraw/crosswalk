import { PostHog } from "posthog-node";

// Server-side PostHog client.
// Returns null if no key configured (dev / PostHog not set up yet).
export function PostHogClient(): PostHog | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "";
  if (!key) return null;

  const host = "https://app.posthog.com";
  return new PostHog(key, {
    host,
    flushAt: 1,
    flushInterval: 0,
  });
}
