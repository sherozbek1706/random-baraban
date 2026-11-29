import fs from "fs";
import path from "path";

export const ADMIN_SECRET_PASSWORD = "sensey1234";

// Persistent Cloud Key-Value store endpoint that works across all Vercel serverless instances
const CLOUD_STORE_URL =
  process.env.ROZIGRISH_CLOUD_STORE_URL ||
  "https://api.restful-api.dev/objects/ff808181a09d98f701a227b2e66a19a2";

export interface RozigrishParticipant {
  id: string;
  name: string;
  deviceId: string;
  fingerprint: string;
  ipHash: string;
  joinedAt: string;
  hits: number;
}

export interface RozigrishSpinRecord {
  id: string;
  participantName: string;
  hitsAfterSpin: number;
  targetWins: number;
  time: string;
  isWinningSpin: boolean;
}

export interface RozigrishEvent {
  id: string;
  title: string;
  description: string;
  scheduledAt: string; // ISO string
  targetWins: number; // e.g. 3 or 5 times landed to win
  paletteId: string;
  status: "open" | "Finished" | "finished";
  registrationClosed?: boolean;
  winnerName: string | null;
  participants: RozigrishParticipant[];
  spinHistory: RozigrishSpinRecord[];
  createdAt: string;
}

declare global {
  var __rozigrishEventsCache: Record<string, RozigrishEvent> | undefined;
}

function getStorageFilePath(): string {
  const localDir = path.join(process.cwd(), ".data");
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    const testFile = path.join(localDir, ".write-test");
    fs.writeFileSync(testFile, "ok");
    fs.unlinkSync(testFile);
    return path.join(localDir, "rozigrish-events.json");
  } catch {
    return "/tmp/random-baraban-rozigrish-events.json";
  }
}

function loadDiskFile(): Record<string, RozigrishEvent> {
  try {
    const filePath = getStorageFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(raw) as Record<string, RozigrishEvent>;
    }
  } catch {
    // Ignore read errors
  }
  return {};
}

function saveDiskFile(map: Record<string, RozigrishEvent>): void {
  try {
    const filePath = getStorageFilePath();
    fs.writeFileSync(filePath, JSON.stringify(map, null, 2), "utf-8");
  } catch {
    // Ignore write errors on read-only environments
  }
}

async function fetchFromCloudStore(): Promise<Record<string, RozigrishEvent> | null> {
  const redisUrl =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const redisToken =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  // 1. If Vercel KV / Upstash Redis is connected via environment variables
  if (redisUrl && redisToken) {
    try {
      const res = await fetch(`${redisUrl}/get/rozigrish_events_v1`, {
        headers: { Authorization: `Bearer ${redisToken}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.result) {
          const parsed =
            typeof json.result === "string"
              ? JSON.parse(json.result)
              : json.result;
          return parsed as Record<string, RozigrishEvent>;
        }
      }
    } catch {
      // Fallback to cloud REST store
    }
  }

  // 2. Global persistent cloud store
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(CLOUD_STORE_URL, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json.data && json.data.events) {
        return json.data.events as Record<string, RozigrishEvent>;
      }
    }
  } catch {
    // Ignore network error and fall back to disk/memory
  }

  return null;
}

async function saveToCloudStore(
  map: Record<string, RozigrishEvent>
): Promise<void> {
  const redisUrl =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const redisToken =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  // 1. If Vercel KV / Upstash Redis is connected
  if (redisUrl && redisToken) {
    try {
      await fetch(`${redisUrl}/set/rozigrish_events_v1`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(JSON.stringify(map)),
      });
      return;
    } catch {
      // Fallback to cloud REST store
    }
  }

  // 2. Global persistent cloud store
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    await fetch(CLOUD_STORE_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        name: "random-baraban-events-master",
        data: { events: map },
      }),
    });
    clearTimeout(timer);
  } catch {
    // Ignore network errors
  }
}

export async function loadAllEventsMap(): Promise<Record<string, RozigrishEvent>> {
  const cloudMap = await fetchFromCloudStore();
  if (cloudMap && typeof cloudMap === "object") {
    const disk = loadDiskFile();
    const merged = {
      ...disk,
      ...(globalThis.__rozigrishEventsCache || {}),
      ...cloudMap,
    };
    globalThis.__rozigrishEventsCache = merged;
    saveDiskFile(merged);
    return merged;
  }

  if (
    globalThis.__rozigrishEventsCache &&
    Object.keys(globalThis.__rozigrishEventsCache).length > 0
  ) {
    return globalThis.__rozigrishEventsCache;
  }

  const disk = loadDiskFile();
  globalThis.__rozigrishEventsCache = disk;
  return disk;
}

export async function saveAllEventsMap(
  map: Record<string, RozigrishEvent>
): Promise<void> {
  globalThis.__rozigrishEventsCache = map;
  saveDiskFile(map);
  await saveToCloudStore(map);
}

export async function getEventById(id: string): Promise<RozigrishEvent | null> {
  // First check fast memory/disk
  if (globalThis.__rozigrishEventsCache && globalThis.__rozigrishEventsCache[id]) {
    return globalThis.__rozigrishEventsCache[id];
  }
  const disk = loadDiskFile();
  if (disk[id]) {
    if (!globalThis.__rozigrishEventsCache) globalThis.__rozigrishEventsCache = {};
    globalThis.__rozigrishEventsCache[id] = disk[id];
    return disk[id];
  }

  // Not found locally? Load fresh from cloud
  const map = await loadAllEventsMap();
  return map[id] || null;
}

export async function saveEvent(event: RozigrishEvent): Promise<RozigrishEvent> {
  const map = await loadAllEventsMap();
  map[event.id] = event;
  await saveAllEventsMap(map);
  return event;
}

export async function deleteEventById(id: string): Promise<boolean> {
  const map = await loadAllEventsMap();
  if (!map[id]) return false;
  delete map[id];
  await saveAllEventsMap(map);
  return true;
}

export function generateEventSlug(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 18);
  const rand = Math.random().toString(36).substring(2, 7);
  return clean ? `${clean}-${rand}` : `bayram-${rand}`;
}
