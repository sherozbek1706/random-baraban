import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SECRET_PASSWORD,
  RozigrishEvent,
  generateEventSlug,
  loadAllEventsMap,
  saveAllEventsMap,
  saveEvent,
} from "@/utils/eventsStore";

function isAdminAuthorized(req: NextRequest): boolean {
  const headerPass = req.headers.get("x-admin-password");
  return headerPass === ADMIN_SECRET_PASSWORD;
}

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      { error: "Parol noto'g'ri" },
      { status: 401 }
    );
  }

  const map = await loadAllEventsMap();
  const list = Object.values(map).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return NextResponse.json({ events: list });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      { error: "Parol noto'g'ri" },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();

    // Client backup sync: restores any events from admin localStorage if server was ever cleared
    if (body.action === "sync_backup" && Array.isArray(body.events)) {
      const map = await loadAllEventsMap();
      let changed = false;
      for (const ev of body.events as RozigrishEvent[]) {
        if (ev && ev.id && !map[ev.id]) {
          map[ev.id] = ev;
          changed = true;
        }
      }
      if (changed) {
        await saveAllEventsMap(map);
      }
      const list = Object.values(map).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      return NextResponse.json({ events: list });
    }

    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "Bayram yoki tanlov nomini kiriting" },
        { status: 400 }
      );
    }

    const description = String(body.description || "").trim();
    const scheduledAt =
      body.scheduledAt || new Date(Date.now() + 3600 * 1000).toISOString();
    const targetWins = Math.max(1, Math.min(50, Number(body.targetWins) || 3));
    const paletteId = String(body.paletteId || "minimal-pastel");

    const newEvent: RozigrishEvent = {
      id: generateEventSlug(title),
      title,
      description,
      scheduledAt,
      targetWins,
      paletteId,
      status: "open",
      registrationClosed: false,
      winnerName: null,
      participants: [],
      spinHistory: [],
      createdAt: new Date().toISOString(),
    };

    await saveEvent(newEvent);
    return NextResponse.json({ event: newEvent }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Xatolik yuz berdi" },
      { status: 500 }
    );
  }
}
