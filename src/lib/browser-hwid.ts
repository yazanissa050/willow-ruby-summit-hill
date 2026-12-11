const HWID_KEY = "latch-browser-hwid";

export function storedBrowserHwid(): string | null {
  try {
    const value = localStorage.getItem(HWID_KEY);
    return value && value.trim().length >= 8 ? value : null;
  } catch {
    return null;
  }
}

export async function createBrowserHwid(): Promise<string> {
  const raw = [
    navigator.userAgent,
    navigator.language,
    String(screen.width),
    String(screen.height),
    String(screen.colorDepth),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    String(navigator.hardwareConcurrency ?? ""),
    crypto.randomUUID(),
  ].join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `browser-${hex.slice(0, 40)}`;
}

export function rememberBrowserHwid(value: string): void {
  try {
    localStorage.setItem(HWID_KEY, value);
  } catch {
    /* private mode */
  }
}
