// The origin (scheme + host) the browser used to reach this deployment, e.g.
// https://chucklesome-admin-metrics-ybuxjivc1-sohum5.vercel.app or http://localhost:3001.
//
// Used for the OAuth redirectTo and by the /auth/callback route, so login and callback always
// agree on the host. That matters because the PKCE code-verifier cookie is host-only: if the
// callback lands on any other host (or Supabase falls back to its Site URL because redirectTo
// was missing or not allow-listed), the code cannot be exchanged.
//
// Same header order as Next.js's own server-action origin check: x-forwarded-host, then host.
// On Vercel both carry the domain that was requested (production alias, preview or
// commit-specific URL), and x-forwarded-proto is https.

type HeaderSource = { get(name: string): string | null };

// One host name with an optional port; IPv6 in brackets. No paths, credentials or lists.
const HOST = /^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

const first = (value: string | null) => value?.split(",")[0]?.trim() || null;

export function getRequestOrigin(headers: HeaderSource): string | null {
  const host = first(headers.get("x-forwarded-host")) ?? first(headers.get("host"));
  if (!host || !HOST.test(host)) return null;

  const hostname = host.replace(/:\d+$/, "").toLowerCase();
  const forwardedProto = first(headers.get("x-forwarded-proto"))?.toLowerCase();
  const protocol =
    forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : LOCAL_HOSTNAMES.has(hostname)
        ? "http"
        : "https";

  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return null;
  }
}
