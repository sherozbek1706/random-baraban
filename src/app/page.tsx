"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  useSyncExternalStore,
} from "react";
import {
  COLOR_PALETTES,
  DEFAULT_NAMES,
  FunModeType,
  WheelEntry,
  parseLinesToEntries,
} from "@/utils/stickers";
import { soundEngine } from "@/utils/sound";
import WheelCanvas from "@/components/WheelCanvas";
import WinnerModal, { LifeHitInfo } from "@/components/WinnerModal";
import {
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Shuffle,
  ArrowDownAZ,
  Trash2,
  Play,
  Palette,
  Clock,
  History,
  PanelRightClose,
  PanelRightOpen,
  CheckCircle2,
  List,
  SlidersHorizontal,
  Heart,
  RotateCcw,
  Gamepad2,
  ArrowLeft,
  ChevronRight,
  Trophy,
  Zap,
} from "lucide-react";

interface WinnerRecord {
  id: string;
  label: string;
  time: string;
  note?: string;
}

const STORAGE_KEY = "random-baraban-state-v1";
const DEFAULT_INITIAL_TEXT = DEFAULT_NAMES.join("\n");

interface SavedState {
  rawText: string;
  isDark: boolean;
  isSidebarOpen: boolean;
  paletteId: string;
  spinDuration: number;
  history: WinnerRecord[];
  activeFunMode: FunModeType;
  maxLives: number;
  livesMap: Record<string, number>;
  pointsMap: Record<string, number>;
  targetPoints: number;
  eliminatedNames: string[];
}

function loadSavedState(): Partial<SavedState> {
  if (typeof window === "undefined") return {};
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved) as Partial<SavedState>;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

const emptySubscribe = () => () => {};

export default function HomePage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isClient) {
    return <div className="min-h-screen bg-white dark:bg-zinc-950" />;
  }

  return <RandomBarabanApp />;
}

function RandomBarabanApp() {
  const [isDark, setIsDark] = useState<boolean>(
    () => loadSavedState().isDark ?? false
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(
    () => loadSavedState().isSidebarOpen ?? true
  );
  const [sidebarTab, setSidebarTab] = useState<
    "list" | "fun" | "results" | "settings"
  >("list");

  // Inside "Qiziqarli" tab: null = show catalog of fun modes; otherwise opened sub-view
  const [openedFunGame, setOpenedFunGame] = useState<
    "hearts" | "points" | "elimination" | null
  >(null);

  const [rawText, setRawText] = useState<string>(
    () => loadSavedState().rawText ?? DEFAULT_INITIAL_TEXT
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const [paletteId, setPaletteId] = useState<string>(
    () => loadSavedState().paletteId ?? COLOR_PALETTES[0].id
  );
  const [spinDuration, setSpinDuration] = useState<number>(
    () => loadSavedState().spinDuration ?? 4
  );
  const [spinTrigger, setSpinTrigger] = useState<number>(0);

  // Qiziqarli Modes State
  const [activeFunMode, setActiveFunMode] = useState<FunModeType>(
    () => loadSavedState().activeFunMode ?? "none"
  );
  const [maxLives, setMaxLives] = useState<number>(
    () => loadSavedState().maxLives ?? 3
  );
  const [livesMap, setLivesMap] = useState<Record<string, number>>(
    () => loadSavedState().livesMap ?? {}
  );
  const [pointsMap, setPointsMap] = useState<Record<string, number>>(
    () => loadSavedState().pointsMap ?? {}
  );
  const [targetPoints, setTargetPoints] = useState<number>(
    () => loadSavedState().targetPoints ?? 3
  );
  const [eliminatedNames, setEliminatedNames] = useState<string[]>(
    () => loadSavedState().eliminatedNames ?? []
  );

  const [winnerModalData, setWinnerModalData] = useState<{
    winner: WheelEntry;
    color: string;
    lifeHitInfo?: LifeHitInfo | null;
  } | null>(null);
  const [history, setHistory] = useState<WinnerRecord[]>(
    () => loadSavedState().history ?? []
  );

  useEffect(() => {
    try {
      const payload: SavedState = {
        rawText,
        isDark,
        isSidebarOpen,
        paletteId,
        spinDuration,
        history,
        activeFunMode,
        maxLives,
        livesMap,
        pointsMap,
        targetPoints,
        eliminatedNames,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [
    rawText,
    isDark,
    isSidebarOpen,
    paletteId,
    spinDuration,
    history,
    activeFunMode,
    maxLives,
    livesMap,
    pointsMap,
    targetPoints,
    eliminatedNames,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [isDark]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.enabled = next;
  };

  const activePalette = useMemo(
    () => COLOR_PALETTES.find((p) => p.id === paletteId) || COLOR_PALETTES[0],
    [paletteId]
  );

  const entries = useMemo(
    () =>
      parseLinesToEntries(
        rawText,
        activeFunMode,
        livesMap,
        maxLives,
        pointsMap,
        targetPoints
      ),
    [rawText, activeFunMode, livesMap, maxLives, pointsMap, targetPoints]
  );

  const allRawLines = useMemo(() => rawText.split("\n"), [rawText]);

  const lineMetaMap = useMemo(() => {
    const map = new Map<number, { sliceIndex: number; color: string }>();
    const colors = activePalette.colors;
    const total = entries.length;

    entries.forEach((entry, idx) => {
      let colorIdx = idx % colors.length;
      if (idx === total - 1 && colorIdx === 0 && colors.length > 1) {
        colorIdx = 1;
      }
      map.set(entry.lineIndex, {
        sliceIndex: idx + 1,
        color: colors[colorIdx],
      });
    });
    return map;
  }, [entries, activePalette]);

  const handleTextareaScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleShuffleLines = () => {
    const nonEmpty = rawText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (nonEmpty.length <= 1) return;

    const copy = [...nonEmpty];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setRawText(copy.join("\n"));
  };

  const handleSortLines = () => {
    const nonEmpty = rawText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (nonEmpty.length <= 1) return;

    const sorted = [...nonEmpty].sort((a, b) =>
      a.localeCompare(b, "uz", { sensitivity: "base" })
    );
    setRawText(sorted.join("\n"));
  };

  const handleResetFunGame = (newMaxLives: number = maxLives) => {
    setLivesMap({});
    setPointsMap({});
    if (eliminatedNames.length > 0) {
      setRawText((prev) => {
        const existing = new Set(
          prev
            .split("\n")
            .map((l) => l.trim().toLowerCase())
            .filter(Boolean)
        );
        const toRestore = eliminatedNames.filter(
          (name) => !existing.has(name.trim().toLowerCase())
        );
        if (toRestore.length === 0) return prev;
        return prev.trim()
          ? `${prev.trim()}\n${toRestore.join("\n")}`
          : toRestore.join("\n");
      });
      setEliminatedNames([]);
    }
    setMaxLives(newMaxLives);
  };

  const handleSetPlayerLives = (label: string, nextLives: number) => {
    const key = label.trim().toLowerCase();
    if (nextLives <= 0) {
      setRawText((prev) =>
        prev
          .split("\n")
          .filter((line) => line.trim().toLowerCase() !== key)
          .join("\n")
      );
      setEliminatedNames((prev) =>
        prev.includes(label) ? prev : [...prev, label]
      );
      setLivesMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } else {
      setLivesMap((prev) => ({
        ...prev,
        [key]: Math.min(maxLives, nextLives),
      }));
    }
  };

  const handleWinnerSelected = useCallback(
    (winner: WheelEntry, sliceColor: string) => {
      const now = new Date();
      const timeStr = now.toLocaleTimeString("uz-UZ", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const key = winner.label.trim().toLowerCase();

      if (activeFunMode === "hearts") {
        const prevLives =
          typeof livesMap[key] === "number" ? livesMap[key] : maxLives;
        const remainingLives = Math.max(0, prevLives - 1);
        const eliminated = remainingLives === 0;
        let lastSurvivor: string | null = null;

        if (eliminated) {
          const remainingEntries = entries.filter(
            (e) => e.label.trim().toLowerCase() !== key
          );
          if (remainingEntries.length === 1) {
            lastSurvivor = remainingEntries[0].label;
          }

          setRawText((prev) =>
            prev
              .split("\n")
              .filter((line) => line.trim().toLowerCase() !== key)
              .join("\n")
          );
          setEliminatedNames((prev) =>
            prev.includes(winner.label) ? prev : [...prev, winner.label]
          );
          setLivesMap((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        } else {
          setLivesMap((prev) => ({
            ...prev,
            [key]: remainingLives,
          }));
        }

        const lifeHitInfo: LifeHitInfo = {
          mode: "hearts",
          previousLives: prevLives,
          remainingLives,
          maxLives,
          eliminated,
          lastSurvivor,
        };

        setWinnerModalData({
          winner,
          color: sliceColor,
          lifeHitInfo,
        });

        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            label: winner.label,
            time: timeStr,
            note: eliminated
              ? "💔 O'yindan chiqdi (0 jon)"
              : `❤️ ${remainingLives}/${maxLives} jon qoldi`,
          },
          ...prev.slice(0, 19),
        ]);
      } else if (activeFunMode === "elimination") {
        const remainingEntries = entries.filter(
          (e) => e.label.trim().toLowerCase() !== key
        );
        const lastSurvivor =
          remainingEntries.length === 1 ? remainingEntries[0].label : null;

        setRawText((prev) =>
          prev
            .split("\n")
            .filter((line) => line.trim().toLowerCase() !== key)
            .join("\n")
        );
        setEliminatedNames((prev) =>
          prev.includes(winner.label) ? prev : [...prev, winner.label]
        );

        setWinnerModalData({
          winner,
          color: sliceColor,
          lifeHitInfo: {
            mode: "elimination",
            previousLives: 1,
            remainingLives: 0,
            maxLives: 1,
            eliminated: true,
            lastSurvivor,
          },
        });

        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            label: winner.label,
            time: timeStr,
            note: "⚡ O'yindan chiqdi",
          },
          ...prev.slice(0, 19),
        ]);
      } else if (activeFunMode === "points") {
        const prevPts =
          typeof pointsMap[key] === "number" ? pointsMap[key] : 0;
        const nextPts = prevPts + 1;
        const reachedGoal = nextPts >= targetPoints;

        setPointsMap((prev) => ({
          ...prev,
          [key]: nextPts,
        }));

        setWinnerModalData({
          winner,
          color: sliceColor,
          lifeHitInfo: {
            mode: "points",
            previousLives: prevPts,
            remainingLives: nextPts,
            maxLives: targetPoints,
            eliminated: false,
            lastSurvivor: reachedGoal ? winner.label : null,
          },
        });

        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            label: winner.label,
            time: timeStr,
            note: reachedGoal
              ? `🏆 ${nextPts}/${targetPoints} ball — G'olib!`
              : `⭐ ${nextPts}/${targetPoints} ball`,
          },
          ...prev.slice(0, 19),
        ]);
      } else {
        setWinnerModalData({ winner, color: sliceColor, lifeHitInfo: null });
        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            label: winner.label,
            time: timeStr,
          },
          ...prev.slice(0, 19),
        ]);
      }
    },
    [
      activeFunMode,
      livesMap,
      maxLives,
      pointsMap,
      targetPoints,
      entries,
    ]
  );

  const winnerOccurrenceCount = useMemo(() => {
    if (!winnerModalData?.winner) return 0;
    const target = winnerModalData.winner.label.trim().toLowerCase();
    return entries.filter((e) => e.label.trim().toLowerCase() === target)
      .length;
  }, [winnerModalData, entries]);

  const handleRemoveSingleWinner = (winner: WheelEntry) => {
    setRawText((prev) => {
      const lines = prev.split("\n");
      if (winner.lineIndex >= 0 && winner.lineIndex < lines.length) {
        lines.splice(winner.lineIndex, 1);
      }
      return lines.join("\n");
    });
    setWinnerModalData(null);
  };

  const handleRemoveAllOccurrences = (winner: WheelEntry) => {
    const target = winner.label.trim().toLowerCase();
    const matchingLineIndices = new Set(
      entries
        .filter((e) => e.label.trim().toLowerCase() === target)
        .map((e) => e.lineIndex)
    );

    setRawText((prev) => {
      const lines = prev.split("\n");
      return lines
        .filter((_, idx) => !matchingLineIndices.has(idx))
        .join("\n");
    });
    setWinnerModalData(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        setSpinTrigger((n) => n + 1);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900 transition-colors duration-200 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Minimalist Top Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-white dark:text-zinc-900">
              RB
            </div>
            <h1 className="text-sm sm:text-base font-semibold tracking-tight text-zinc-900 dark:text-white">
              Random Baraban
            </h1>
            {activeFunMode !== "none" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:bg-rose-950/50 dark:border-rose-900/60 dark:text-rose-400">
                <span>
                  {activeFunMode === "hearts"
                    ? "❤️ Yurakchalik rejim"
                    : activeFunMode === "points"
                      ? "⭐ Ball yig'ish"
                      : "⚡ Oxirgi qolgan"}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Ovozni o'chirish" : "Ovozni yoqish"}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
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
              className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-all hover:bg-zinc-50 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Oq rejim</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-zinc-600" />
                  <span className="hidden sm:inline">Dark mode</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              title="Yon panelni ochish/yopish (⌘ + B)"
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all active:scale-95 ${
                isSidebarOpen
                  ? "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  : "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800 dark:border-white dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
              }`}
            >
              {isSidebarOpen ? (
                <>
                  <PanelRightClose className="h-3.5 w-3.5" />
                  <span>Panelni yashirish</span>
                </>
              ) : (
                <>
                  <PanelRightOpen className="h-3.5 w-3.5" />
                  <span>Ro&apos;yxatni ochish ({entries.length})</span>
                </>
              )}
              <kbd className="ml-0.5 hidden sm:inline-block rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                ⌘B
              </kbd>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex-1 flex flex-col w-full max-w-7xl px-4 py-5 sm:px-6">
        <div
          className={`flex-1 grid grid-cols-1 gap-6 transition-all duration-300 ${
            isSidebarOpen
              ? "lg:grid-cols-12 lg:items-stretch"
              : "lg:grid-cols-1"
          }`}
        >
          {/* WHEEL SECTION */}
          <section
            className={`flex flex-col items-center justify-center rounded-3xl border border-zinc-200/70 bg-zinc-50/30 p-5 sm:p-8 transition-all dark:border-zinc-800/70 dark:bg-zinc-900/20 ${
              isSidebarOpen ? "lg:col-span-7" : "mx-auto w-full max-w-4xl"
            }`}
          >
            <WheelCanvas
              entries={entries}
              palette={activePalette}
              spinDuration={spinDuration}
              isDark={isDark}
              isExpanded={!isSidebarOpen}
              isIdlePaused={Boolean(winnerModalData)}
              onWinnerSelected={handleWinnerSelected}
              externalSpinTrigger={spinTrigger}
            />
          </section>

          {/* COLLAPSIBLE SIDE PANEL WITH 4 TABS: Ro'yxat | Qiziqarli | Natijalar | Sozlamalar */}
          {isSidebarOpen && (
            <section className="flex flex-col lg:col-span-5 min-h-[600px] lg:min-h-[calc(100vh-7.5rem)]">
              <div className="flex-1 flex flex-col rounded-3xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/90 dark:bg-zinc-900/50">
                {/* Top Segmented Tab Bar */}
                <div className="grid grid-cols-4 gap-1 rounded-2xl bg-zinc-100/90 p-1 dark:bg-zinc-800/80">
                  <button
                    type="button"
                    onClick={() => setSidebarTab("list")}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition-all ${
                      sidebarTab === "list"
                        ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    <List className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Ro&apos;yxat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSidebarTab("fun")}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition-all ${
                      sidebarTab === "fun"
                        ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    <Gamepad2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        activeFunMode !== "none" ? "text-rose-500" : ""
                      }`}
                    />
                    <span className="truncate">Qiziqarli</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSidebarTab("results")}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition-all ${
                      sidebarTab === "results"
                        ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    <History className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Natijalar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSidebarTab("settings")}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition-all ${
                      sidebarTab === "settings"
                        ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Sozlama</span>
                  </button>
                </div>

                {/* TAB 1: RO'YXAT */}
                {sidebarTab === "list" && (
                  <div className="mt-4 flex-1 flex flex-col">
                    <div className="relative flex-1 min-h-[420px] flex overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50/30 focus-within:border-zinc-900 focus-within:bg-white dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus-within:border-zinc-400 dark:focus-within:bg-zinc-950">
                      <div
                        ref={gutterRef}
                        aria-hidden="true"
                        className="w-11 shrink-0 select-none overflow-hidden border-r border-zinc-200/60 bg-zinc-100/50 py-3 px-2 text-right font-mono text-xs leading-7 text-zinc-400 dark:border-zinc-800/70 dark:bg-zinc-900/50 dark:text-zinc-500"
                      >
                        {allRawLines.map((_, lineIdx) => {
                          const meta = lineMetaMap.get(lineIdx);
                          return (
                            <div
                              key={lineIdx}
                              className="flex h-7 items-center justify-end gap-1.5"
                            >
                              {meta ? (
                                <>
                                  <span
                                    className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: meta.color }}
                                  />
                                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {meta.sliceIndex}
                                  </span>
                                </>
                              ) : (
                                <span className="text-[10px] opacity-30">·</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <textarea
                        ref={textareaRef}
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        onScroll={handleTextareaScroll}
                        placeholder={"Azizbek\nMalika\nSardor"}
                        spellCheck={false}
                        className="flex-1 resize-none bg-transparent py-3 px-3.5 text-sm leading-7 text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-600"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleShuffleLines}
                          disabled={entries.length <= 1}
                          className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          <span>Aralashtirish</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSortLines}
                          disabled={entries.length <= 1}
                          className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <ArrowDownAZ className="h-3.5 w-3.5" />
                          <span>A–Z</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setRawText("")}
                          disabled={!rawText.trim()}
                          className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Tozalash</span>
                        </button>
                      </div>

                      <span className="flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                        <span>{entries.length} ta</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSpinTrigger((n) => n + 1)}
                      disabled={entries.length === 0}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Aylantirish</span>
                    </button>
                  </div>
                )}

                {/* TAB 2: QIZIQARLI REJIMLAR HUB (Choose a mode first -> then enter it) */}
                {sidebarTab === "fun" && (
                  <div className="mt-4 flex-1 flex flex-col">
                    {openedFunGame === null ? (
                      /* LEVEL 1: CATALOG OF FUN MODES */
                      <div className="flex-1 flex flex-col justify-between">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                Qiziqarli o&apos;yin rejimlari
                              </h3>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                O&apos;zingizga mos o&apos;yin turini tanlab ichiga kiring
                              </p>
                            </div>
                            {activeFunMode !== "none" && (
                              <button
                                type="button"
                                onClick={() => setActiveFunMode("none")}
                                className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                              >
                                Oddiy rejimga qaytish
                              </button>
                            )}
                          </div>

                          {/* Card 1: Yurakchalik rejim (Hearts / Lives) */}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenedFunGame("hearts");
                              setActiveFunMode("hearts");
                            }}
                            className={`group flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-all hover:border-zinc-400 dark:hover:border-zinc-600 ${
                              activeFunMode === "hearts"
                                ? "border-rose-500 bg-rose-50/40 dark:border-rose-500/80 dark:bg-rose-950/25"
                                : "border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-800/30"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
                                <Heart className="h-5 w-5 fill-current" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Yurakchalik rejim
                                  </span>
                                  {activeFunMode === "hearts" && (
                                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                                      Faol
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                  Har bir ishtirokchida yurakchalar (jon) bo&apos;ladi. Tushgan odamdan 1 ta jon ketadi, joni tugagan o&apos;yindan chiqadi.
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
                          </button>

                          {/* Card 2: Ball yig'ish poygasi */}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenedFunGame("points");
                              setActiveFunMode("points");
                            }}
                            className={`group flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-all hover:border-zinc-400 dark:hover:border-zinc-600 ${
                              activeFunMode === "points"
                                ? "border-amber-500 bg-amber-50/40 dark:border-amber-500/80 dark:bg-amber-950/25"
                                : "border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-800/30"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400">
                                <Trophy className="h-5 w-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Yulduzcha yig&apos;ish poygasi
                                  </span>
                                  {activeFunMode === "points" && (
                                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                                      Faol
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                  Kimga tushsa +1 yulduzcha (⭐) oladi. Belgilangan ballga birinchi bo&apos;lib yetgan ishtirokchi g&apos;olib bo&apos;ladi.
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
                          </button>

                          {/* Card 3: Tezkor chiqarish (Battle Royale) */}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenedFunGame("elimination");
                              setActiveFunMode("elimination");
                            }}
                            className={`group flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-all hover:border-zinc-400 dark:hover:border-zinc-600 ${
                              activeFunMode === "elimination"
                                ? "border-zinc-900 bg-zinc-100/80 dark:border-white dark:bg-zinc-800"
                                : "border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-800/30"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-200/80 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                                <Zap className="h-5 w-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    Oxirgi qolgan g&apos;olib
                                  </span>
                                  {activeFunMode === "elimination" && (
                                    <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-zinc-900">
                                      Faol
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                  Har safar tushgan ishtirokchi darhol barabandan chiqib ketadi. Eng oxirgi qolgan 1 kishi yutadi.
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
                          </button>
                        </div>
                      </div>
                    ) : openedFunGame === "hearts" ? (
                      /* LEVEL 2A: YURAKCHALIK REJIM INNER VIEW */
                      <div className="flex-1 flex flex-col">
                        <div className="mb-3 flex items-center justify-between pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => setOpenedFunGame(null)}
                            className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Barcha rejimlar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveFunMode((prev) =>
                                prev === "hearts" ? "none" : "hearts"
                              )
                            }
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                              activeFunMode === "hearts"
                                ? "bg-rose-500 text-white"
                                : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                            }`}
                          >
                            {activeFunMode === "hearts"
                              ? "❤️ Rejim yoqilgan"
                              : "Rejimni yoqish"}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200/70 bg-zinc-50/50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                            Boshlang&apos;ich jonlar:
                          </span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((count) => (
                              <button
                                key={count}
                                type="button"
                                onClick={() => handleResetFunGame(count)}
                                className={`flex items-center gap-0.5 rounded-lg border px-2 py-1 text-xs font-semibold transition-all ${
                                  maxLives === count
                                    ? "border-rose-500 bg-rose-500 text-white"
                                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300"
                                }`}
                              >
                                <span>{count}</span>
                                <span className="text-[10px]">❤️</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-3 flex-1 flex flex-col min-h-[300px]">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              Ishtirokchilar jonlari ({entries.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleResetFunGame(maxLives)}
                              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Qayta tiklash</span>
                            </button>
                          </div>

                          <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[360px] pr-1">
                            {entries.map((entry) => {
                              const key = entry.label.trim().toLowerCase();
                              const currentLives =
                                typeof livesMap[key] === "number"
                                  ? livesMap[key]
                                  : maxLives;
                              const meta = lineMetaMap.get(entry.lineIndex);

                              return (
                                <div
                                  key={entry.id}
                                  className="flex items-center justify-between rounded-xl border border-zinc-200/70 bg-zinc-50/50 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-800/30"
                                >
                                  <div className="flex items-center gap-2 truncate">
                                    <span
                                      className="h-2 w-2 rounded-full shrink-0"
                                      style={{
                                        backgroundColor:
                                          meta?.color || "#a1a1aa",
                                      }}
                                    />
                                    <span className="text-xs font-semibold text-zinc-900 truncate dark:text-zinc-100">
                                      {entry.label}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {Array.from({ length: maxLives }).map(
                                      (_, hIdx) => {
                                        const active = hIdx < currentLives;
                                        return (
                                          <button
                                            key={hIdx}
                                            type="button"
                                            onClick={() =>
                                              handleSetPlayerLives(
                                                entry.label,
                                                active ? hIdx : hIdx + 1
                                              )
                                            }
                                            className={`text-sm transition-transform hover:scale-125 ${
                                              active
                                                ? "opacity-100"
                                                : "opacity-25 grayscale"
                                            }`}
                                          >
                                            ❤️
                                          </button>
                                        );
                                      }
                                    )}
                                  </div>
                                </div>
                              );
                            })}

                            {eliminatedNames.length > 0 && (
                              <div className="mt-4 pt-3 border-t border-zinc-200/70 dark:border-zinc-800">
                                <span className="block mb-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                  Yutqazganlar ({eliminatedNames.length})
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {eliminatedNames.map((name, i) => (
                                    <span
                                      key={`${name}-${i}`}
                                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-100/70 px-2.5 py-1 text-xs text-zinc-400 line-through dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-500"
                                    >
                                      <span>💔</span>
                                      <span>{name}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (activeFunMode !== "hearts")
                              setActiveFunMode("hearts");
                            setSpinTrigger((n) => n + 1);
                          }}
                          disabled={entries.length === 0}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-rose-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Aylantirish (-1 ❤️)</span>
                        </button>
                      </div>
                    ) : openedFunGame === "points" ? (
                      /* LEVEL 2B: YULDUZCHA YIG'ISH INNER VIEW */
                      <div className="flex-1 flex flex-col">
                        <div className="mb-3 flex items-center justify-between pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => setOpenedFunGame(null)}
                            className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Barcha rejimlar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetFunGame(maxLives)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Ballarni nolga tushirish</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200/70 bg-zinc-50/50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                            G&apos;alaba uchun ball:
                          </span>
                          <div className="flex items-center gap-1">
                            {[2, 3, 5].map((goal) => (
                              <button
                                key={goal}
                                type="button"
                                onClick={() => setTargetPoints(goal)}
                                className={`flex items-center gap-0.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                                  targetPoints === goal
                                    ? "border-amber-500 bg-amber-500 text-white"
                                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300"
                                }`}
                              >
                                <span>{goal} ⭐</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto max-h-[380px] pr-1">
                          {entries.map((entry) => {
                            const key = entry.label.trim().toLowerCase();
                            const pts = pointsMap[key] || 0;
                            const meta = lineMetaMap.get(entry.lineIndex);
                            return (
                              <div
                                key={entry.id}
                                className="flex items-center justify-between rounded-xl border border-zinc-200/70 bg-zinc-50/50 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-800/30"
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <span
                                    className="h-2 w-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: meta?.color || "#a1a1aa",
                                    }}
                                  />
                                  <span className="text-xs font-semibold text-zinc-900 truncate dark:text-zinc-100">
                                    {entry.label}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 text-sm">
                                  {Array.from({ length: targetPoints }).map(
                                    (_, idx) => (
                                      <span
                                        key={idx}
                                        className={
                                          idx < pts
                                            ? "opacity-100"
                                            : "opacity-25 grayscale"
                                        }
                                      >
                                        ⭐
                                      </span>
                                    )
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (activeFunMode !== "points")
                              setActiveFunMode("points");
                            setSpinTrigger((n) => n + 1);
                          }}
                          disabled={entries.length === 0}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-amber-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Aylantirish (+1 ⭐)</span>
                        </button>
                      </div>
                    ) : (
                      /* LEVEL 2C: OXIRGI QOLGAN G'OLIB (ELIMINATION) INNER VIEW */
                      <div className="flex-1 flex flex-col">
                        <div className="mb-3 flex items-center justify-between pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
                          <button
                            type="button"
                            onClick={() => setOpenedFunGame(null)}
                            className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Barcha rejimlar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetFunGame(maxLives)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Chiqib ketganlarni qaytarish</span>
                          </button>
                        </div>

                        <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[400px] pr-1">
                          <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
                            Qolgan ishtirokchilar: <strong>{entries.length}</strong> ta
                          </p>
                          {entries.map((entry) => {
                            const meta = lineMetaMap.get(entry.lineIndex);
                            return (
                              <div
                                key={entry.id}
                                className="flex items-center justify-between rounded-xl border border-zinc-200/70 bg-zinc-50/50 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-800/30"
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <span
                                    className="h-2 w-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: meta?.color || "#a1a1aa",
                                    }}
                                  />
                                  <span className="text-xs font-semibold text-zinc-900 truncate dark:text-zinc-100">
                                    {entry.label}
                                  </span>
                                </div>
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                  O&apos;yinda
                                </span>
                              </div>
                            );
                          })}

                          {eliminatedNames.length > 0 && (
                            <div className="mt-4 pt-3 border-t border-zinc-200/70 dark:border-zinc-800">
                              <span className="block mb-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                Chiqib ketganlar ({eliminatedNames.length})
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {eliminatedNames.map((name, i) => (
                                  <span
                                    key={`${name}-${i}`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-100/70 px-2.5 py-1 text-xs text-zinc-400 line-through dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-500"
                                  >
                                    <span>{name}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (activeFunMode !== "elimination")
                              setActiveFunMode("elimination");
                            setSpinTrigger((n) => n + 1);
                          }}
                          disabled={entries.length === 0}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-zinc-900"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Aylantirish</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: NATIJALAR */}
                {sidebarTab === "results" && (
                  <div className="mt-4 flex-1 flex flex-col">
                    {history.length === 0 ? (
                      <div className="flex-1 min-h-[420px] flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200/80 bg-zinc-50/40 p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                        <History className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                        <p className="mt-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          Hozircha natijalar yo&apos;q
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                          Baraban aylantirilganda g&apos;oliblar shu yerda saqlanadi
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            Jami {history.length} ta natija
                          </span>
                          <button
                            type="button"
                            onClick={() => setHistory([])}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Tarixni tozalash</span>
                          </button>
                        </div>

                        <div className="flex-1 space-y-2 max-h-[520px] overflow-y-auto pr-1">
                          {history.map((item, idx) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between rounded-xl border border-zinc-200/70 bg-zinc-50/60 px-3.5 py-2.5 text-xs dark:border-zinc-800/80 dark:bg-zinc-800/40"
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-200/70 font-mono text-[10px] font-semibold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                                  {history.length - idx}
                                </span>
                                <div className="truncate">
                                  <span className="font-semibold text-zinc-900 truncate dark:text-zinc-100">
                                    {item.label}
                                  </span>
                                  {item.note && (
                                    <span className="ml-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                                      ({item.note})
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="font-mono text-[11px] text-zinc-400">
                                {item.time}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* TAB 4: SOZLAMALAR (RANG VA VAQT) */}
                {sidebarTab === "settings" && (
                  <div className="mt-4 space-y-5">
                    <div>
                      <label className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                        <Palette className="h-3.5 w-3.5 text-zinc-500" />
                        <span>Baraban ranglari</span>
                      </label>
                      <div className="grid grid-cols-1 gap-2">
                        {COLOR_PALETTES.map((p) => {
                          const isSelected = p.id === paletteId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setPaletteId(p.id)}
                              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                                isSelected
                                  ? "border-zinc-900 bg-zinc-900/5 ring-1 ring-zinc-900 dark:border-white dark:bg-white/10 dark:ring-white"
                                  : "border-zinc-200/80 bg-zinc-50/50 hover:bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-800/40 dark:hover:bg-zinc-800"
                              }`}
                            >
                              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                {p.name}
                              </span>
                              <div className="flex items-center gap-1">
                                {p.colors.slice(0, 6).map((hex, i) => (
                                  <span
                                    key={i}
                                    className="h-3.5 w-3.5 rounded-full border border-black/10 dark:border-white/15"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                      <label className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                        <Clock className="h-3.5 w-3.5 text-zinc-500" />
                        <span>Aylanish vaqti (sekund)</span>
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {[2, 4, 7, 10].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setSpinDuration(sec)}
                            className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                              spinDuration === sec
                                ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                : "border-zinc-200/80 bg-zinc-50/60 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            }`}
                          >
                            {sec} sek
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      <WinnerModal
        winner={winnerModalData?.winner ?? null}
        sliceColor={winnerModalData?.color ?? "#18181b"}
        occurrenceCount={winnerOccurrenceCount}
        lifeHitInfo={winnerModalData?.lifeHitInfo}
        onClose={() => setWinnerModalData(null)}
        onRemoveSingleWinner={handleRemoveSingleWinner}
        onRemoveAllOccurrences={handleRemoveAllOccurrences}
        onSpinAgain={() => {
          setWinnerModalData(null);
          setTimeout(() => setSpinTrigger((n) => n + 1), 80);
        }}
      />
    </div>
  );
}
