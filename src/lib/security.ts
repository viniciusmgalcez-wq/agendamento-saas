/**
 * Cybersecurity helpers (OWASP Top 10):
 *  - SSRF protection for outbound webhooks
 *  - HTML escaping for transactional email templates
 */

const PRIVATE_IPV4_PATTERNS = [
  /^127\./, // Loopback
  /^10\./, // RFC 1918 Class A
  /^192\.168\./, // RFC 1918 Class C
  /^172\.(1[6-9]|2\d|3[0-1])\./, // RFC 1918 Class B
  /^169\.254\./, // Link-local / Cloud metadata (AWS/GCP/Azure IMDS)
  /^0\./, // Unspecified
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./, // CGNAT
];

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

/**
 * Validates that a webhook destination URL is safe against SSRF attacks.
 * Blocks loopback, RFC 1918 private networks, cloud metadata endpoints (169.254.169.254),
 * IPv6 private/link-local addresses, and internal hostnames.
 */
export function isSafeWebhookUrl(rawUrl: string): {
  safe: boolean;
  reason?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { safe: false, reason: "URL inválida." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      safe: false,
      reason: "Apenas protocolos HTTP/HTTPS são permitidos.",
    };
  }

  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    return {
      safe: false,
      reason: "Em produção, webhooks devem usar HTTPS obrigatoriamente.",
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return {
      safe: false,
      reason: "Destinos internos ou localhost são bloqueados (proteção SSRF).",
    };
  }

  if (PRIVATE_IPV4_PATTERNS.some((rx) => rx.test(host))) {
    return {
      safe: false,
      reason: "Endereços IP privados ou de metadados de nuvem são bloqueados (SSRF).",
    };
  }

  // Block IPv6 loopback (::1), unspecified (::), unique local (fc/fd), link-local (fe80)
  if (
    host === "::1" ||
    host === "::" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("::ffff:127.") ||
    host.startsWith("::ffff:10.") ||
    host.startsWith("::ffff:169.254.") ||
    host.startsWith("::ffff:192.168.")
  ) {
    return {
      safe: false,
      reason: "Endereços IPv6 locais/privados são bloqueados (proteção SSRF).",
    };
  }

  return { safe: true };
}

/**
 * Escapes HTML special characters to prevent HTML/XSS injection in emails.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Prevents Open Redirect vulnerabilities (OWASP A01 / ISO 27001 A.8.28).
 * Only allows safe relative paths starting with a single '/'.
 */
export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!nextPath) return fallback;
  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\r") ||
    trimmed.includes("\n")
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Hashes an IP address using SHA-256 (privacy-preserving audit trail for
 * ISO 27001 A.8.15 + LGPD data minimization).
 */
export async function hashIdentifier(value: string): Promise<string> {
  const data = new TextEncoder().encode(value.trim());
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}
