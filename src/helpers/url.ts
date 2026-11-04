/**
 * Normalizes a URL or domain string to a clean, lowercase domain name.
 * Examples:
 * - "https://www.youtube.com/watch?v=123" -> "youtube.com"
 * - "HTTP://M.FACEBOOK.COM/" -> "m.facebook.com"
 * - "tiktok.com" -> "tiktok.com"
 * - "WWW.ROBLOX.COM" -> "roblox.com"
 */
export const normalizeDomain = (input: string): string => {
  if (!input) return "";

  let cleaned = input.trim().toLowerCase();

  // If input lacks protocol, temporarily prepend http:// so URL parser can parse it
  if (!cleaned.startsWith("http://") && !cleaned.startsWith("https://")) {
    cleaned = `http://${cleaned}`;
  }

  try {
    const parsed = new URL(cleaned);
    let hostname = parsed.hostname.toLowerCase();

    // Strip leading www. if present
    if (hostname.startsWith("www.")) {
      hostname = hostname.slice(4);
    }

    return hostname;
  } catch {
    // Fallback regex cleaning if URL constructor fails
    let domain = input.trim().toLowerCase();
    domain = domain.replace(/^https?:\/\//, "");
    domain = domain.replace(/^www\./, "");
    domain = domain.split("/")[0].split("?")[0].split(":")[0];
    return domain;
  }
};

