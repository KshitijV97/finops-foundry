/**
 * Paths a signed-out visitor may reach. Everything else redirects to /login (see middleware).
 * The webhook is public because Intuit calls it; it authenticates by HMAC signature instead.
 */
const PUBLIC_PATHS = new Set(["/login", "/auth/callback", "/api/qbo/webhook"]);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

/** Only same-site absolute paths; anything else (protocol-relative, full URLs) becomes "/". */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}
