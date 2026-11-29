// Persistent Device Identification & Hardware Fingerprint for 1-device-1-entry protection

const DEVICE_STORAGE_KEY = "rb_device_uid_v1";
const ADMIN_PASS_STORAGE_KEY = "rb_sensey_admin_token";

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : null;
}

function setCookie(name: string, value: string, days: number = 365) {
  if (typeof document === "undefined") return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";

  try {
    const fromStorage = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    const fromCookie = getCookie(DEVICE_STORAGE_KEY);
    const existing = fromStorage || fromCookie;

    if (existing) {
      if (!fromStorage) window.localStorage.setItem(DEVICE_STORAGE_KEY, existing);
      if (!fromCookie) setCookie(DEVICE_STORAGE_KEY, existing);
      return existing;
    }

    const generated =
      typeof window.crypto?.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

    window.localStorage.setItem(DEVICE_STORAGE_KEY, generated);
    setCookie(DEVICE_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `fallback-${navigator.userAgent.length}`;
  }
}

/**
 * Generates a deterministic hardware + browser fingerprint hash
 * so clearing localStorage or using incognito on the same phone/computer
 * still produces the same hardware signature.
 */
export function getDeviceFingerprint(): string {
  if (typeof window === "undefined") return "";

  try {
    const nav = window.navigator;
    const scr = window.screen;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";

    let canvasHash = "";
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 32;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.textBaseline = "top";
        ctx.font = "14px 'Arial'";
        ctx.fillStyle = "#f60";
        ctx.fillRect(10, 1, 62, 20);
        ctx.fillStyle = "#069";
        ctx.fillText("RB-Device-Lock", 2, 12);
        canvasHash = canvas.toDataURL().slice(-48);
      }
    } catch {
      // Ignore canvas fingerprint errors
    }

    const raw = [
      nav.platform || "",
      nav.language || "",
      String(nav.hardwareConcurrency || ""),
      String((nav as unknown as { deviceMemory?: number }).deviceMemory || ""),
      String(nav.maxTouchPoints || 0),
      `${scr.width}x${scr.height}x${scr.colorDepth}`,
      tz,
      canvasHash,
    ].join("|");

    // FNV-1a 32-bit hash
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < raw.length; i++) {
      h1 ^= raw.charCodeAt(i);
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= raw.charCodeAt(raw.length - 1 - i);
      h2 = Math.imul(h2, 0x01000193);
    }

    return `fp-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
  } catch {
    return "";
  }
}

export function getSavedAdminPassword(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(ADMIN_PASS_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function saveAdminPassword(pass: string): void {
  if (typeof window === "undefined") return;
  try {
    if (pass) {
      window.localStorage.setItem(ADMIN_PASS_STORAGE_KEY, pass);
    } else {
      window.localStorage.removeItem(ADMIN_PASS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

export function getFutureLocalDatetimeIso(offsetMinutes: number): string {
  const now = new Date();
  const target = new Date(now.getTime() + offsetMinutes * 60 * 1000);
  return new Date(target.getTime() - target.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
