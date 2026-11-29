"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { COLOR_PALETTES } from "@/utils/stickers";
import { RozigrishEvent } from "@/utils/eventsStore";
import {
  getSavedAdminPassword,
  saveAdminPassword,
  getFutureLocalDatetimeIso,
} from "@/utils/device";
import {
  Lock,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Calendar,
  Trophy,
  Users,
  Send,
  LogOut,
  ArrowLeft,
  Sparkles,
} from "lucide-react";

const emptySubscribe = () => () => {};

export default function SecretAdminPage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  if (!isClient) {
    return <div className="min-h-screen bg-white dark:bg-zinc-950" />;
  }
  return <SecretAdminClient />;
}

function SecretAdminClient() {
  const [passwordInput, setPasswordInput] = useState("");
  const [adminPassword, setAdminPassword] = useState(() =>
    getSavedAdminPassword()
  );
  const [authError, setAuthError] = useState("");
  const [isLoading, setIsLoading] = useState(() =>
    Boolean(getSavedAdminPassword())
  );

  const [events, setEvents] = useState<RozigrishEvent[]>([]);

  // Form states for creating a new Bayram / Rozigrish
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetWins, setTargetWins] = useState<number>(3);
  const [paletteId, setPaletteId] = useState<string>(COLOR_PALETTES[0].id);
  const [scheduledAt, setScheduledAt] = useState<string>(() =>
    getFutureLocalDatetimeIso(60)
  );
  const [isCreating, setIsCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchEvents = useCallback(async (pass: string) => {
    if (!pass) return;
    try {
      const res = await fetch("/api/events", {
        headers: { "x-admin-password": pass },
      });
      if (res.status === 401) {
        saveAdminPassword("");
        setAdminPassword("");
        setAuthError("Parol noto'g'ri!");
      } else if (res.ok) {
        const data = await res.json();
        let serverEvents: RozigrishEvent[] = data.events || [];

        // Dual-layer safety: sync with admin localStorage backup if server was ever restarted
        const localBackupRaw =
          typeof window !== "undefined"
            ? localStorage.getItem("rb_admin_events_backup")
            : null;
        if (localBackupRaw) {
          try {
            const localEvents = JSON.parse(localBackupRaw) as RozigrishEvent[];
            if (Array.isArray(localEvents) && localEvents.length > 0) {
              const serverIds = new Set(serverEvents.map((e) => e.id));
              const missingOnServer = localEvents.filter(
                (e) => !serverIds.has(e.id)
              );
              if (missingOnServer.length > 0) {
                const syncRes = await fetch("/api/events", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "x-admin-password": pass,
                  },
                  body: JSON.stringify({
                    action: "sync_backup",
                    events: localEvents,
                  }),
                });
                if (syncRes.ok) {
                  const syncData = await syncRes.json();
                  if (syncData.events) {
                    serverEvents = syncData.events;
                  }
                }
              }
            }
          } catch {
            // Ignore parse error
          }
        }

        setEvents(serverEvents);
        if (serverEvents.length > 0 && typeof window !== "undefined") {
          localStorage.setItem(
            "rb_admin_events_backup",
            JSON.stringify(serverEvents)
          );
        }
        setAuthError("");
      }
    } catch {
      // Ignore network errors
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Poll events initially and every 5 seconds while in admin dashboard
  useEffect(() => {
    if (!adminPassword) return;
    const initialTimeout = setTimeout(() => {
      void fetchEvents(adminPassword);
    }, 0);
    const interval = setInterval(() => {
      void fetchEvents(adminPassword);
    }, 5000);
    return () => {
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
  }, [adminPassword, fetchEvents]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passwordInput.trim();
    if (!trimmed) return;

    setIsLoading(true);
    const res = await fetch("/api/events", {
      headers: { "x-admin-password": trimmed },
    });
    if (res.ok) {
      const data = await res.json();
      saveAdminPassword(trimmed);
      setAdminPassword(trimmed);
      setEvents(data.events || []);
      setAuthError("");
    } else {
      setAuthError("Parol noto'g'ri! Qaytadan urinib ko'ring.");
    }
    setIsLoading(false);
  };

  const handleQuickTimeOffset = (minutes: number) => {
    setScheduledAt(getFutureLocalDatetimeIso(minutes));
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !adminPassword) return;

    setIsCreating(true);
    try {
      const isoDate = new Date(
        scheduledAt || getFutureLocalDatetimeIso(60)
      ).toISOString();

      const res = await fetch("/api/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPassword,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          scheduledAt: isoDate,
          targetWins: Math.max(1, Number(targetWins) || 3),
          paletteId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setEvents((prev) => [data.event, ...prev]);
        setTitle("");
        setDescription("");
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!adminPassword) return;
    await fetch(`/api/events/${id}`, {
      method: "DELETE",
      headers: { "x-admin-password": adminPassword },
    });
    setEvents((prev) => {
      const updated = prev.filter((ev) => ev.id !== id);
      if (typeof window !== "undefined") {
        localStorage.setItem("rb_admin_events_backup", JSON.stringify(updated));
      }
      return updated;
    });
  };

  const getShareUrl = (id: string) => {
    if (typeof window === "undefined") return `/r/${id}`;
    return `${window.location.origin}/r/${id}`;
  };

  const handleCopyLink = (id: string) => {
    const url = getShareUrl(id);
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-zinc-500 dark:bg-zinc-950">
        <span className="text-sm">Yuklanmoqda...</span>
      </div>
    );
  }

  // PASSWORD GATE ("sensey1234")
  if (!adminPassword) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50/60 px-4 dark:bg-zinc-950">
        <div className="w-full max-w-sm rounded-3xl border border-zinc-200/90 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-900">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-center text-lg font-bold text-zinc-900 dark:text-white">
            Maxfiy Admin Panel
          </h1>
          <p className="mt-1 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Bayram va rozigrishlarni boshqarish uchun parolni kiriting
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-3">
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Admin paroli..."
              autoFocus
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:focus:border-zinc-300"
            />
            {authError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {authError}
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Kirish
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Asosiy barabanga qaytish</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50/40 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              title="Asosiy sahifa"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                Sensey Admin — Rozigrish va Bayramlar
              </h1>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Telegram kanallar uchun maxsus tanlov linklari yaratish va boshqarish
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              saveAdminPassword("");
              setAdminPassword("");
            }}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Chiqish</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT: CREATE NEW ROZIGRISH FORM (5 cols) */}
          <section className="lg:col-span-5">
            <div className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-6 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="flex items-center gap-2 pb-3.5 border-b border-zinc-100 dark:border-zinc-800">
                <Sparkles className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Yangi Bayram / Rozigrish Yaratish
                </h2>
              </div>

              <form onSubmit={handleCreateEvent} className="mt-4 space-y-4">
                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Bayram yoki musobaqa nomi *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Masalan: Yangi yil bayrami rozigrishi"
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/40 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Sovrin yoki qisqacha izoh (ixtiyoriy)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Masalan: G'olibga maxsus sovg'a beriladi!"
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/40 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                  />
                </div>

                {/* Target Wins: How many times a person must land on the wheel to win */}
                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Necha marta tushgan odam yutadi?
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={targetWins}
                      onChange={(e) =>
                        setTargetWins(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-24 rounded-xl border border-zinc-200 bg-zinc-50/40 px-3 py-2 text-center text-sm font-bold text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                    />
                    <div className="flex flex-wrap items-center gap-1">
                      {[1, 2, 3, 5, 7].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setTargetWins(num)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            targetWins === num
                              ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                              : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300"
                          }`}
                        >
                          {num} marta
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Barabanda kim birinchi bo&apos;lib{" "}
                    <strong>{targetWins} marta</strong> tushsa, o&apos;sha ishtirokchi g&apos;olib bo&apos;ladi.
                  </p>
                </div>

                {/* Scheduled Spin Date/Time */}
                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Baraban aylantiriladigan vaqt
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/40 px-3.5 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                  />
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {[
                      { label: "+15 daq", mins: 15 },
                      { label: "+30 daq", mins: 30 },
                      { label: "+1 soat", mins: 60 },
                      { label: "+3 soat", mins: 180 },
                      { label: "Ertaga", mins: 1440 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleQuickTimeOffset(preset.mins)}
                        className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Palette */}
                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Baraban rangi
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {COLOR_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPaletteId(p.id)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
                          paletteId === p.id
                            ? "border-zinc-900 bg-zinc-900/5 ring-1 ring-zinc-900 dark:border-white dark:bg-white/10 dark:ring-white"
                            : "border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-800/40"
                        }`}
                      >
                        <span className="truncate">{p.name}</span>
                        <div className="flex items-center gap-0.5">
                          {p.colors.slice(0, 3).map((c, idx) => (
                            <span
                              key={idx}
                              className="h-2.5 w-2.5 rounded-full border border-black/10"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isCreating || !title.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {isCreating ? "Yaratilmoqda..." : "Yaratish va Link Olish"}
                  </span>
                </button>
              </form>
            </div>
          </section>

          {/* RIGHT: LIST OF CREATED ROZIGRISH EVENTS (7 cols) */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                Tashkil qilingan Rozigrishlar ({events.length})
              </h2>
            </div>

            {events.length === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
                <Trophy className="h-9 w-9 text-zinc-300 dark:text-zinc-700" />
                <p className="mt-3 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Hozircha rozigrishlar yo&apos;q
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-400">
                  Chap tomondagi oynadan yangi bayram yoki tanlov yarating va linkni Telegram kanallarga ulashing.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {events.map((ev) => {
                  const shareUrl = getShareUrl(ev.id);
                  const tgShareLink = `https://t.me/share/url?url=${encodeURIComponent(
                    shareUrl
                  )}&text=${encodeURIComponent(
                    `🎉 "${ev.title}" rozigrishida qatnashing! Ismingizni kiriting va barabanga qo'shiling (G'olib bo'lish sharti: ${ev.targetWins} marta tushish):`
                  )}`;

                  return (
                    <div
                      key={ev.id}
                      className="rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-2xs transition-all dark:border-zinc-800 dark:bg-zinc-900/60"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                              {ev.title}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                ev.status === "finished"
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                              }`}
                            >
                              {ev.status === "finished"
                                ? `🏆 G'olib: ${ev.winnerName}`
                                : "Faol (Ismlar yig'ilmoqda)"}
                            </span>
                          </div>
                          {ev.description && (
                            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                              {ev.description}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          title="O'chirish"
                          className="rounded-xl p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Stats Pills */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-1 font-medium dark:bg-zinc-800">
                          <Users className="h-3.5 w-3.5 text-zinc-500" />
                          <span>
                            <strong>{ev.participants.length}</strong> ta ishtirokchi
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-1 font-medium dark:bg-zinc-800">
                          <Trophy className="h-3.5 w-3.5 text-amber-500" />
                          <span>
                            Shart: <strong>{ev.targetWins} marta</strong> tushish
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-1 font-medium dark:bg-zinc-800">
                          <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                          <span>
                            {new Date(ev.scheduledAt).toLocaleString("uz-UZ", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </span>
                      </div>

                      {/* Share Link Box & Actions */}
                      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3.5 border-t border-zinc-100 dark:border-zinc-800">
                        <div className="flex-1 flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs font-mono text-zinc-600 truncate dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400">
                          <span className="truncate">{shareUrl}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyLink(ev.id)}
                            className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                          >
                            {copiedId === ev.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                                <span>Nusxalandi</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Link</span>
                              </>
                            )}
                          </button>

                          <a
                            href={tgShareLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Telegram</span>
                          </a>

                          <Link
                            href={`/r/${ev.id}`}
                            className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                          >
                            <span>Kirish va Aylantirish</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
