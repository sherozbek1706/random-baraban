import fs from "fs";
import path from "path";

export const ADMIN_SECRET_PASSWORD = "sensey1234";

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
  // Try local project data folder first if writable, otherwise /tmp (for Vercel serverless)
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

export function loadAllEventsMap(): Record<string, RozigrishEvent> {
  if (globalThis.__rozigrishEventsCache) {
    // Also sync from disk if file exists so multi-worker dev mode stays consistent
    try {
      const filePath = getStorageFilePath();
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf-8");
        const parsed = JSON.parse(raw) as Record<string, RozigrishEvent>;
        globalThis.__rozigrishEventsCache = {
          ...globalThis.__rozigrishEventsCache,
          ...parsed,
        };
      }
    } catch {
      // Ignore disk read errors and use memory cache
    }
    return globalThis.__rozigrishEventsCache;
  }

  try {
    const filePath = getStorageFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(raw) as Record<string, RozigrishEvent>;
      globalThis.__rozigrishEventsCache = parsed;
      return parsed;
    }
  } catch {
    // Ignore read errors
  }

  globalThis.__rozigrishEventsCache = {};
  return globalThis.__rozigrishEventsCache;
}

export function saveAllEventsMap(map: Record<string, RozigrishEvent>): void {
  globalThis.__rozigrishEventsCache = map;
  try {
    const filePath = getStorageFilePath();
    fs.writeFileSync(filePath, JSON.stringify(map, null, 2), "utf-8");
  } catch {
    // On read-only filesystems without /tmp access, memory cache still holds the data
  }
}

export function getEventById(id: string): RozigrishEvent | null {
  const map = loadAllEventsMap();
  return map[id] || null;
}

export function saveEvent(event: RozigrishEvent): RozigrishEvent {
  const map = loadAllEventsMap();
  map[event.id] = event;
  saveAllEventsMap(map);
  return event;
}

export function deleteEventById(id: string): boolean {
  const map = loadAllEventsMap();
  if (!map[id]) return false;
  delete map[id];
  saveAllEventsMap(map);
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
