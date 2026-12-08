const DEFAULT_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-Permitted-Cross-Domain-Policies": "none",
} as const;

/** Security headers suitable for the same-origin StudyFlow web application. */
export function getSecurityHeaders(isSecureTransport: boolean): Record<string, string> {
  return {
    ...DEFAULT_SECURITY_HEADERS,
    ...(isSecureTransport ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } : {}),
  };
}

function firstHeaderValue(value: string): string {
  return value.split(",")[0].trim();
}

/**
 * Browser-origin validation for state-changing cookie-authenticated requests.
 * Missing Origin is allowed for non-browser integrations; callers should also
 * reject Fetch Metadata explicitly marked as cross-site.
 */
export function isAllowedSameOrigin(
  origin: string | undefined,
  host: string,
  protocol: string,
): boolean {
  if (!origin) return true;
  const expectedHost = firstHeaderValue(host).toLowerCase();
  const expectedProtocol = firstHeaderValue(protocol).replace(/:$/, "").toLowerCase();
  if (!expectedHost || !["http", "https"].includes(expectedProtocol)) return false;
  try {
    const parsed = new URL(origin);
    return (parsed.protocol === "http:" || parsed.protocol === "https:")
      && parsed.host.toLowerCase() === expectedHost
      && parsed.protocol.slice(0, -1) === expectedProtocol;
  } catch {
    return false;
  }
}

/**
 * Redacts credentials, bearer tokens, DB passwords, and known API key prefixes
 * before writing operational diagnostics or error summaries.
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/(authorization\s*:\s*bearer\s+)[^\s,;]+/gi, "$1[REDACTED]")
    .replace(/(bearer\s+)[A-Za-z0-9._\-+/=]{8,}/gi, "$1[REDACTED]")
    .replace(/(mysql:\/\/[^:\s/@]+:)[^@\s/]+(@)/gi, "$1[REDACTED]$2")
    .replace(/([?&](?:key|token|access_token|secret|api_key)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\b(?:sk-or-v1-|sk-|nvapi-|AIza)[A-Za-z0-9_\-]{8,}/g, "[REDACTED]")
    .replace(/scrypt\$[a-f0-9]+\$[a-f0-9]+/gi, "scrypt$[REDACTED]");
}

