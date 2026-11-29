import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SECRET_PASSWORD,
  deleteEventById,
  getEventById,
  saveEvent,
} from "@/utils/eventsStore";

function isAdminAuthorized(req: NextRequest): boolean {
  const headerPass = req.headers.get("x-admin-password");
  return headerPass === ADMIN_SECRET_PASSWORD;
}

function getClientIpSignature(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const ip = forwarded.split(",")[0].trim() || "local";
  const ua = (req.headers.get("user-agent") || "").slice(0, 120);
  return `${ip}::${ua}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = await getEventById(id);
  if (!event) {
    return NextResponse.json(
      { error: "Bunday tanlov topilmadi" },
      { status: 404 }
    );
  }

  const deviceId = req.headers.get("x-device-id") || "";
  const fingerprint = req.headers.get("x-fingerprint") || "";

  // Check if this device has already registered in this event
  const myParticipant = event.participants.find(
    (p) =>
      (deviceId && p.deviceId === deviceId) ||
      (fingerprint && p.fingerprint === fingerprint)
  );

  // Strip sensitive device identifiers from public participant list
  const publicParticipants = event.participants.map((p) => ({
    id: p.id,
    name: p.name,
    joinedAt: p.joinedAt,
    hits: p.hits,
  }));

  return NextResponse.json({
    event: {
      ...event,
      participants: publicParticipants,
    },
    myEntry: myParticipant
      ? {
          id: myParticipant.id,
          name: myParticipant.name,
          hits: myParticipant.hits,
        }
      : null,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = await getEventById(id);
  if (!event) {
    return NextResponse.json(
      { error: "Bunday tanlov topilmadi" },
      { status: 404 }
    );
  }

  try {
    const body = await req.json();
    const action = String(body.action || "join");

    // PUBLIC ACTION: Participant joins from Telegram link (1 entry per device!)
    if (action === "join") {
      if (event.status === "finished" || event.registrationClosed) {
        return NextResponse.json(
          { error: "Ro'yxatdan o'tish yakunlangan" },
          { status: 400 }
        );
      }

      const name = String(body.name || "").trim();
      if (!name || name.length < 2) {
        return NextResponse.json(
          { error: "Iltimos, ismingizni to'liq kiriting (kamida 2 ta harf)" },
          { status: 400 }
        );
      }
      if (name.length > 45) {
        return NextResponse.json(
          { error: "Ism juda uzun (maksimal 45 ta belgi)" },
          { status: 400 }
        );
      }

      const deviceId = String(body.deviceId || "").trim();
      const fingerprint = String(body.fingerprint || "").trim();
      const ipSig = getClientIpSignature(req);

      if (!deviceId) {
        return NextResponse.json(
          { error: "Qurilma identifikatori topilmadi" },
          { status: 400 }
        );
      }

      // Enforce 1 submission per device (checks deviceId AND hardware fingerprint)
      const existingByDevice = event.participants.find(
        (p) =>
          p.deviceId === deviceId ||
          (fingerprint && p.fingerprint === fingerprint)
      );

      if (existingByDevice) {
        return NextResponse.json(
          {
            error: `Bu qurilmadan allaqachon "${existingByDevice.name}" ismi kiritilgan! Har bir qurilmadan faqat 1 marta qatnashish mumkin.`,
            myEntry: {
              id: existingByDevice.id,
              name: existingByDevice.name,
              hits: existingByDevice.hits,
            },
          },
          { status: 409 }
        );
      }

      // Also check if exact same name already exists
      const duplicateName = event.participants.find(
        (p) => p.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicateName) {
        return NextResponse.json(
          {
            error: `"${name}" ismi allaqachon kiritilgan. Iltimos, familiyangiz yoki belgi qo'shib yozing.`,
          },
          { status: 409 }
        );
      }

      const newParticipant = {
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        deviceId,
        fingerprint,
        ipHash: ipSig,
        joinedAt: new Date().toISOString(),
        hits: 0,
      };

      event.participants.push(newParticipant);
      await saveEvent(event);

      return NextResponse.json({
        myEntry: {
          id: newParticipant.id,
          name: newParticipant.name,
          hits: newParticipant.hits,
        },
        totalParticipants: event.participants.length,
      });
    }

    // ADMIN ACTIONS BELOW: Require sensey1234 password
    if (!isAdminAuthorized(req)) {
      return NextResponse.json(
        { error: "Faqat admin (sensey1234) bu amalni bajara oladi" },
        { status: 401 }
      );
    }

    if (action === "record_spin") {
      const participantName = String(body.participantName || "").trim();
      const target = event.participants.find(
        (p) => p.name.trim().toLowerCase() === participantName.toLowerCase()
      );
      if (!target) {
        return NextResponse.json(
          { error: "Ishtirokchi topilmadi" },
          { status: 404 }
        );
      }

      target.hits += 1;
      const isWinningSpin = target.hits >= event.targetWins;

      const nowStr = new Date().toLocaleTimeString("uz-UZ", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      event.spinHistory.unshift({
        id: `spin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        participantName: target.name,
        hitsAfterSpin: target.hits,
        targetWins: event.targetWins,
        time: nowStr,
        isWinningSpin,
      });

      if (isWinningSpin) {
        event.winnerName = target.name;
        event.status = "finished";
      }

      await saveEvent(event);
      return NextResponse.json({
        event,
        hitParticipant: {
          id: target.id,
          name: target.name,
          hits: target.hits,
          targetWins: event.targetWins,
          isWinningSpin,
        },
      });
    }

    if (action === "reset_scores") {
      event.participants.forEach((p) => {
        p.hits = 0;
      });
      event.spinHistory = [];
      event.winnerName = null;
      event.status = "open";
      await saveEvent(event);
      return NextResponse.json({ event });
    }

    if (action === "toggle_registration") {
      event.registrationClosed = Boolean(body.registrationClosed);
      await saveEvent(event);
      return NextResponse.json({ event });
    }

    if (action === "update_settings") {
      if (typeof body.targetWins === "number") {
        event.targetWins = Math.max(1, Math.min(50, body.targetWins));
      }
      if (typeof body.scheduledAt === "string") {
        event.scheduledAt = body.scheduledAt;
      }
      if (typeof body.title === "string" && body.title.trim()) {
        event.title = body.title.trim();
      }
      await saveEvent(event);
      return NextResponse.json({ event });
    }

    if (action === "remove_participant") {
      const participantId = String(body.participantId || "");
      event.participants = event.participants.filter(
        (p) => p.id !== participantId
      );
      await saveEvent(event);
      return NextResponse.json({ event });
    }

    if (action === "admin_add_participant") {
      const name = String(body.name || "").trim();
      if (name) {
        event.participants.push({
          id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          deviceId: `admin-${Date.now()}-${Math.random()}`,
          fingerprint: "",
          ipHash: "admin",
          joinedAt: new Date().toISOString(),
          hits: 0,
        });
        await saveEvent(event);
      }
      return NextResponse.json({ event });
    }

    return NextResponse.json({ error: "Noma'lum amal" }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "Server xatoligi" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      { error: "Ruxsat yo'q" },
      { status: 401 }
    );
  }
  const { id } = await context.params;
  await deleteEventById(id);
  return NextResponse.json({ ok: true });
}
