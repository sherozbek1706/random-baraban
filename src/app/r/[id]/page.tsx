"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  Suspense,
} from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { COLOR_PALETTES, WheelEntry } from "@/utils/stickers";
import { RozigrishEvent } from "@/utils/eventsStore";
import {
  getOrCreateDeviceId,
  getDeviceFingerprint,
  getSavedAdminPassword,
  saveAdminPassword,
} from "@/utils/device";
import { soundEngine } from "@/utils/sound";
import WheelCanvas from "@/components/WheelCanvas";
import WinnerModal, { LifeHitInfo } from "@/components/WinnerModal";
import {
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Trophy,
  Clock,
  Users,
  CheckCircle2,
  Lock,
  Play,
  RotateCcw,
  UserPlus,
  Trash2,
  Share2,
  Check,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

export default function RozigrishPublicAndAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-zinc-500 dark:bg-zinc-950">
          <span className="text-sm">Yuklanmoqda...</span>
        </div>
      }
    >
      <RozigrishPublicAndAdminClient />
    </Suspense>
  );
}

function RozigrishPublicAndAdminClient() {
  const params = useParams<{ id: string }>();
  const eventId = params?.id || "";

  const [isDark, setIsDark] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [event, setEvent] = useState<RozigrishEvent | null>(null);
  const [myEntry, setMyEntry] = useState<{
    id: string;
    name: string;
    hits: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);

  // Participant Registration Form (1 device = 1 entry)
  const [nameInput, setNameInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  // Admin state on this page
  const [adminPassword, setAdminPassword] = useState(() =>
    getSavedAdminPassword()
  );
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminPassInput, setAdminPassInput] = useState("");
  const [adminAuthError, setAdminAuthError] = useState("");
  const [customTargetWins, setCustomTargetWins] = useState<number>(3);
  const [adminAddName, setAdminAddName] = useState("");

  // Wheel Spin & Winner Modal
  const [spinTrigger, setSpinTrigger] = useState(0);
  const [spinDuration, setSpinDuration] = useState(4);
  const [winnerModalData, setWinnerModalData] = useState<{
    winner: WheelEntry;
    color: string;
    lifeHitInfo: LifeHitInfo;
  } | null>(null);

  // Countdown timer string
  const [countdownText, setCountdownText] = useState("");
  const [isTimeReached, setIsTimeReached] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [isDark]);

  const fetchEventData = useCallback(async () => {
    if (!eventId) return;
    try {
      const deviceId = getOrCreateDeviceId();
      const fingerprint = getDeviceFingerprint();
      const res = await fetch(`/api/events/${eventId}`, {
        headers: {
          "x-device-id": deviceId,
          "x-fingerprint": fingerprint,
        },
      });
      if (res.status === 404) {
        setNotFoundError(true);
        setLoading(false);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setEvent(data.event);
        setCustomTargetWins(data.event.targetWins);
        if (data.myEntry) {
          setMyEntry(data.myEntry);
        }
      }
    } catch {
      // Ignore network hiccups during polling
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const initialTimeout = setTimeout(() => {
      void fetchEventData();
    }, 0);
    const interval = setInterval(() => {
      void fetchEventData();
    }, 2500);
    return () => {
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
  }, [fetchEventData]);

  // Live countdown to scheduled spin time
  useEffect(() => {
    if (!event?.scheduledAt) return;

    const updateTimer = () => {
      const target = new Date(event.scheduledAt).getTime();
      const diff = target - Date.now();
      if (diff <= 0) {
        setIsTimeReached(true);
        setCountdownText("Aylantirish vaqti keldi!");
        return;
      }
      setIsTimeReached(false);
      const totalSeconds = Math.floor(diff / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const mins = Math.floor((totalSeconds % 3600) / 60);
      const secs = totalSeconds % 60;

      const pad = (n: number) => String(n).padStart(2, "0");
      setCountdownText(
        hours > 0
          ? `${pad(hours)}:${pad(mins)}:${pad(secs)}`
          : `${pad(mins)}:${pad(secs)}`
      );
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);
    return () => clearInterval(timerId);
  }, [event?.scheduledAt]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.enabled = next;
  };

  // Submit participant name (1 device = 1 entry)
  const handleJoinRozigrish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || isJoining) return;

    setIsJoining(true);
    setJoinError("");

    try {
      const deviceId = getOrCreateDeviceId();
      const fingerprint = getDeviceFingerprint();

      const res = await fetch(`/api/events/${eventId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "join",
          name: nameInput.trim(),
          deviceId,
          fingerprint,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || "Xatolik yuz berdi");
        if (data.myEntry) {
          setMyEntry(data.myEntry);
        }
      } else {
        setMyEntry(data.myEntry);
        setNameInput("");
        fetchEventData();
      }
    } catch {
      setJoinError("Tarmoq xatoligi, qaytadan urinib ko'ring");
    } finally {
      setIsJoining(false);
    }
  };

  // Admin Login right from this page
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const pass = adminPassInput.trim();
    if (!pass) return;

    const res = await fetch("/api/events", {
      headers: { "x-admin-password": pass },
    });
    if (res.ok) {
      saveAdminPassword(pass);
      setAdminPassword(pass);
      setShowAdminModal(false);
      setAdminPassInput("");
      setAdminAuthError("");
    } else {
      setAdminAuthError("Parol noto'g'ri!");
    }
  };

  const activePalette = useMemo(() => {
    const pid = event?.paletteId || COLOR_PALETTES[0].id;
    return COLOR_PALETTES.find((p) => p.id === pid) || COLOR_PALETTES[0];
  }, [event?.paletteId]);

  const entries: WheelEntry[] = useMemo(() => {
    if (!event) return [];
    return event.participants.map((p, idx) => ({
      id: p.id,
      rawLine: p.name,
      lineIndex: idx,
      label: p.name,
      points: p.hits,
      targetPoints: event.targetWins,
    }));
  }, [event]);

  // When Admin spins the wheel and it lands on someone
  const handleWinnerSelected = useCallback(
    async (winner: WheelEntry, sliceColor: string) => {
      if (!event || !adminPassword) return;

      try {
        const res = await fetch(`/api/events/${eventId}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-password": adminPassword,
          },
          body: JSON.stringify({
            action: "record_spin",
            participantName: winner.label,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setEvent(data.event);
          const hit = data.hitParticipant;

          setWinnerModalData({
            winner,
            color: sliceColor,
            lifeHitInfo: {
              mode: "points",
              previousLives: Math.max(0, hit.hits - 1),
              remainingLives: hit.hits,
              maxLives: hit.targetWins,
              eliminated: false,
              lastSurvivor: hit.isWinningSpin ? hit.name : null,
            },
          });
        }
      } catch {
        // Ignore error
      }
    },
    [event, eventId, adminPassword]
  );

  const handleUpdateTargetWins = async (newTarget: number) => {
    if (!adminPassword) return;
    const clamped = Math.max(1, Math.min(50, newTarget));
    setCustomTargetWins(clamped);
    const res = await fetch(`/api/events/${eventId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        action: "update_settings",
        targetWins: clamped,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setEvent(data.event);
    }
  };

  const handleResetScores = async () => {
    if (!adminPassword) return;
    const res = await fetch(`/api/events/${eventId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({ action: "reset_scores" }),
    });
    if (res.ok) {
      const data = await res.json();
      setEvent(data.event);
    }
  };

  const handleRemoveParticipant = async (participantId: string) => {
    if (!adminPassword) return;
    const res = await fetch(`/api/events/${eventId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        action: "remove_participant",
        participantId,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setEvent(data.event);
    }
  };

  const handleAdminAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword || !adminAddName.trim()) return;
    const res = await fetch(`/api/events/${eventId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        action: "admin_add_participant",
        name: adminAddName.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setEvent(data.event);
      setAdminAddName("");
    }
  };

  const handleCopyShareLink = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-zinc-500 dark:bg-zinc-950">
        <span className="text-sm">Yuklanmoqda...</span>
      </div>
    );
  }

  if (notFoundError || !event) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white px-4 text-center dark:bg-zinc-950">
        <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
          Rozigrish topilmadi
        </h1>
        <p className="mt-1 text-xs text-zinc-500">
          Bu havola o&apos;chirilgan yoki mavjud emas.
        </p>
        <Link
          href="/"
          className="mt-4 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
        >
          Asosiy sahifaga o&apos;tish
        </Link>
      </div>
    );
  }

  const isAdmin = Boolean(adminPassword);

  // Sort leaderboard by hits descending
  const sortedParticipants = [...event.participants].sort(
    (a, b) => b.hits - a.hits
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900 transition-colors duration-200 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-white dark:text-zinc-900">
              RB
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 dark:text-white">
                  {event.title}
                </h1>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Admin</span>
                  </span>
                )}
              </div>
              {event.description && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {event.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="hidden sm:inline">Nusxalandi</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ulashish</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleSound}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4 text-zinc-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {isAdmin ? (
              <Link
                href="/admin"
                className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                <span>Admin Panel</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setShowAdminModal(true)}
                title="Admin kirish"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex-1 w-full max-w-7xl px-4 py-6 sm:px-6">
        {/* Top Champion Banner if Rozigrish has a Final Winner */}
        {event.status === "finished" && event.winnerName && (
          <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-3xl border border-emerald-200 bg-emerald-50/90 px-6 py-4 dark:border-emerald-900/60 dark:bg-emerald-950/40">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-sm">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  🏆 Rozigrish G&apos;olibi Aniqlandi!
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white">
                  {event.winnerName}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Barabanda {event.targetWins} marta tushib mutlaq g&apos;olib bo&apos;ldi!
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={handleResetScores}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Qaytadan o&apos;ynash</span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* LEFT: BARABAN WHEEL (7 cols) */}
          <section className="flex flex-col items-center justify-center rounded-3xl border border-zinc-200/70 bg-zinc-50/30 p-5 sm:p-8 lg:col-span-7 dark:border-zinc-800/70 dark:bg-zinc-900/20">
            {/* Top Info Strip: Countdown & Target Wins Rule */}
            <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
              <div className="flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white px-3.5 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  Shart: <strong>{event.targetWins} marta</strong> tushgan yutadi
                </span>
              </div>

              <div
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-medium ${
                  isTimeReached
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-zinc-200/80 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{countdownText}</span>
              </div>
            </div>

            <WheelCanvas
              entries={entries}
              palette={activePalette}
              spinDuration={spinDuration}
              isDark={isDark}
              isExpanded={false}
              isIdlePaused={Boolean(winnerModalData)}
              canSpin={isAdmin && event.status !== "finished"}
              onWinnerSelected={handleWinnerSelected}
              externalSpinTrigger={spinTrigger}
            />

            {!isAdmin && (
              <p className="mt-4 text-center text-xs text-zinc-400 dark:text-zinc-500">
                Belgilangan vaqtda admin barabanni aylantiradi va natijalar shu yerda jonli ko&apos;rinadi.
              </p>
            )}
          </section>

          {/* RIGHT: 1-DEVICE REGISTRATION + ADMIN CONTROLS + LIVE LEADERBOARD (5 cols) */}
          <section className="flex flex-col gap-4 lg:col-span-5">
            {/* CARD 1: PARTICIPANT REGISTRATION (1 DEVICE = 1 ENTRY) */}
            <div className="rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-2xs dark:border-zinc-800/90 dark:bg-zinc-900/50">
              {myEntry ? (
                <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                      Siz barabanga qo&apos;shildingiz!
                    </h3>
                    <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                      Kiritilgan ism: <strong>{myEntry.name}</strong>
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                      Har bir qurilmadan faqat 1 marta ism kiritish mumkin.
                    </p>
                  </div>
                </div>
              ) : event.status === "finished" || event.registrationClosed ? (
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-center dark:border-zinc-800 dark:bg-zinc-800/40">
                  <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                    Ism kiritish yakunlangan
                  </p>
                </div>
              ) : (
                <form onSubmit={handleJoinRozigrish} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                      Rozigrishga qo&apos;shilish
                    </h2>
                    <span className="text-[11px] text-zinc-400">
                      1 qurilma = 1 ism
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      maxLength={45}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Ismingizni kiriting..."
                      className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={isJoining || !nameInput.trim()}
                      className="flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>Qo&apos;shish</span>
                    </button>
                  </div>

                  {joinError && (
                    <div className="flex items-start gap-1.5 rounded-xl bg-rose-50 p-2.5 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{joinError}</span>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* CARD 2: ADMIN CONTROLS (ONLY VISIBLE WHEN LOGGED IN WITH sensey1234) */}
            {isAdmin && (
              <div className="rounded-3xl border border-zinc-900/20 bg-zinc-50/80 p-5 dark:border-white/15 dark:bg-zinc-900/70">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200/70 dark:border-zinc-800">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <span>Admin Boshqaruvi</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleResetScores}
                    className="flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Ballarni nolga tushirish</span>
                  </button>
                </div>

                {/* Big Spin Button for Admin */}
                <button
                  type="button"
                  onClick={() => setSpinTrigger((n) => n + 1)}
                  disabled={
                    entries.length === 0 || event.status === "finished"
                  }
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {event.status === "finished"
                      ? `G'olib aniqlandi (${event.winnerName})`
                      : "Barabanni Aylantirish"}
                  </span>
                </button>

                {/* Change how many hits needed to win on the fly */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Necha marta tushsa yutadi:
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={customTargetWins}
                      onChange={(e) =>
                        handleUpdateTargetWins(Number(e.target.value) || 1)
                      }
                      className="w-16 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-center text-xs font-bold dark:border-zinc-700 dark:bg-zinc-800"
                    />
                    {[1, 3, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handleUpdateTargetWins(n)}
                        className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                          event.targetWins === n
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "bg-white text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {n}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Spin duration selector */}
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Aylanish vaqti:
                  </span>
                  <div className="flex items-center gap-1">
                    {[2, 4, 7].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSpinDuration(sec)}
                        className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                          spinDuration === sec
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "bg-white text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Admin Manual Add Participant */}
                <form
                  onSubmit={handleAdminAddParticipant}
                  className="mt-3 flex gap-1.5 pt-3 border-t border-zinc-200/70 dark:border-zinc-800"
                >
                  <input
                    type="text"
                    value={adminAddName}
                    onChange={(e) => setAdminAddName(e.target.value)}
                    placeholder="Admin sifatida qo'lda ism qo'shish..."
                    className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
                  >
                    + Qo&apos;shish
                  </button>
                </form>
              </div>
            )}

            {/* CARD 3: LIVE PARTICIPANTS & SCOREBOARD */}
            <div className="flex-1 flex flex-col rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-2xs dark:border-zinc-800/90 dark:bg-zinc-900/50">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-zinc-500" />
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                    Ishtirokchilar va Natijalar
                  </h2>
                </div>
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {event.participants.length} kishi
                </span>
              </div>

              {sortedParticipants.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                  <Users className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                  <p className="mt-2 text-xs font-medium text-zinc-500">
                    Hozircha hech kim ism kiritmadi
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Birinchi bo&apos;lib ismingizni kiriting!
                  </p>
                </div>
              ) : (
                <div className="mt-3 flex-1 space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {sortedParticipants.map((p, idx) => {
                    const isMe = myEntry?.id === p.id;
                    const isChampion =
                      event.winnerName &&
                      event.winnerName.toLowerCase() === p.name.toLowerCase();

                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition-all ${
                          isChampion
                            ? "border-emerald-400 bg-emerald-50/70 dark:border-emerald-600 dark:bg-emerald-950/40"
                            : isMe
                              ? "border-zinc-900 bg-zinc-50 dark:border-zinc-300 dark:bg-zinc-800/80"
                              : "border-zinc-200/70 bg-zinc-50/40 dark:border-zinc-800/80 dark:bg-zinc-800/30"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-200/70 font-mono text-[10px] font-semibold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-zinc-900 truncate dark:text-zinc-100">
                            {p.name}
                          </span>
                          {isMe && (
                            <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[9px] font-semibold text-white dark:bg-white dark:text-zinc-900">
                              Siz
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-xs font-bold text-zinc-700 dark:text-zinc-200">
                              {p.hits} / {event.targetWins}
                            </span>
                            {p.hits > 0 && (
                              <span className="text-xs">
                                {"⭐".repeat(Math.min(5, p.hits))}
                              </span>
                            )}
                          </div>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleRemoveParticipant(p.id)}
                              title="O'chirish"
                              className="text-zinc-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Admin Password Modal on /r/[id] */}
      {showAdminModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-xs"
          onClick={() => setShowAdminModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-zinc-900 dark:text-white">
              Admin sifatida kirish
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              Barabanni aylantirish va boshqarish uchun parolni kiriting
            </p>
            <form onSubmit={handleAdminLogin} className="mt-4 space-y-3">
              <input
                type="password"
                value={adminPassInput}
                onChange={(e) => setAdminPassInput(e.target.value)}
                placeholder="Parol..."
                autoFocus
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              />
              {adminAuthError && (
                <p className="text-xs text-rose-600">{adminAuthError}</p>
              )}
              <button
                type="submit"
                className="w-full rounded-xl bg-zinc-900 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                Tasdiqlash
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Spin Result / Winner Celebration Modal */}
      <WinnerModal
        winner={winnerModalData?.winner ?? null}
        sliceColor={winnerModalData?.color ?? "#18181b"}
        occurrenceCount={1}
        lifeHitInfo={winnerModalData?.lifeHitInfo}
        onClose={() => setWinnerModalData(null)}
        onRemoveSingleWinner={() => setWinnerModalData(null)}
        onRemoveAllOccurrences={() => setWinnerModalData(null)}
        onSpinAgain={() => {
          setWinnerModalData(null);
          if (event.status !== "finished") {
            setTimeout(() => setSpinTrigger((n) => n + 1), 80);
          }
        }}
      />
    </div>
  );
}
