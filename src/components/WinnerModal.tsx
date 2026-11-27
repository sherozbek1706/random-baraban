"use client";

import React, { useEffect } from "react";
import confetti from "canvas-confetti";
import { WheelEntry } from "@/utils/stickers";
import {
  RotateCw,
  Trash2,
  Check,
  X,
  Layers,
  HeartCrack,
  Trophy,
} from "lucide-react";

export interface LifeHitInfo {
  mode: "hearts" | "points" | "elimination";
  previousLives: number;
  remainingLives: number;
  maxLives: number;
  eliminated: boolean;
  lastSurvivor?: string | null;
}

interface WinnerModalProps {
  winner: WheelEntry | null;
  sliceColor: string;
  occurrenceCount: number;
  lifeHitInfo?: LifeHitInfo | null;
  onClose: () => void;
  onRemoveSingleWinner: (winner: WheelEntry) => void;
  onRemoveAllOccurrences: (winner: WheelEntry) => void;
  onSpinAgain: () => void;
}

export default function WinnerModal({
  winner,
  sliceColor,
  occurrenceCount,
  lifeHitInfo,
  onClose,
  onRemoveSingleWinner,
  onRemoveAllOccurrences,
  onSpinAgain,
}: WinnerModalProps) {
  useEffect(() => {
    if (!winner) return;

    if (!lifeHitInfo || lifeHitInfo.lastSurvivor) {
      try {
        confetti({
          particleCount: 60,
          spread: 60,
          origin: { x: 0.3, y: 0.6 },
        });
        confetti({
          particleCount: 60,
          spread: 60,
          origin: { x: 0.7, y: 0.6 },
        });
      } catch {
        // Ignore confetti errors
      }
    }
  }, [winner, lifeHitInfo]);

  if (!winner) return null;

  const isRepeated = occurrenceCount > 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl transition-all dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: sliceColor || "#18181b" }}
        />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>

        {lifeHitInfo ? (
          <>
            {lifeHitInfo.mode === "points" ? (
              <>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>
                    {lifeHitInfo.lastSurvivor
                      ? "G'olib aniqlandi!"
                      : "+1 Yulduzcha olindi"}
                  </span>
                </span>

                <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 break-words dark:text-white">
                  {winner.label}
                </h2>

                <div className="mt-4 flex items-center justify-center gap-2 text-2xl">
                  {Array.from({ length: lifeHitInfo.maxLives }).map((_, i) => {
                    const earned = i < lifeHitInfo.remainingLives;
                    return (
                      <span
                        key={i}
                        className={earned ? "scale-110" : "opacity-25 grayscale"}
                      >
                        ⭐
                      </span>
                    );
                  })}
                </div>

                <p className="mt-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Ball: {lifeHitInfo.remainingLives} / {lifeHitInfo.maxLives}
                </p>
              </>
            ) : (
              <>
                <span
                  className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wider uppercase ${
                    lifeHitInfo.eliminated
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  }`}
                >
                  <HeartCrack className="h-3.5 w-3.5" />
                  <span>
                    {lifeHitInfo.eliminated
                      ? "O'yindan chiqdi!"
                      : "-1 Jon ketdi"}
                  </span>
                </span>

                <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 break-words dark:text-white">
                  {winner.label}
                </h2>

                {lifeHitInfo.mode === "hearts" && (
                  <div className="mt-4 flex items-center justify-center gap-2 text-2xl">
                    {Array.from({ length: lifeHitInfo.maxLives }).map(
                      (_, i) => {
                        const isAlive = i < lifeHitInfo.remainingLives;
                        const justLost = i === lifeHitInfo.remainingLives;
                        return (
                          <span
                            key={i}
                            className={`transition-transform ${
                              justLost
                                ? "scale-125 animate-bounce"
                                : isAlive
                                  ? "scale-100"
                                  : "opacity-30 grayscale"
                            }`}
                          >
                            {isAlive ? "❤️" : justLost ? "💔" : "🖤"}
                          </span>
                        );
                      }
                    )}
                  </div>
                )}

                <p className="mt-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {lifeHitInfo.eliminated
                    ? `${winner.label} barabandan chiqarildi.`
                    : `Yana ${lifeHitInfo.remainingLives} ta jon qoldi.`}
                </p>
              </>
            )}

            {lifeHitInfo.lastSurvivor && (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  🏆 Mutlaq G&apos;olib
                </p>
                <p className="mt-0.5 text-lg font-bold text-emerald-900 dark:text-emerald-200">
                  {lifeHitInfo.lastSurvivor}
                </p>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <Check className="h-4 w-4" />
                <span>Davom etish</span>
              </button>

              <button
                type="button"
                onClick={onSpinAgain}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                <RotateCw className="h-4 w-4" />
                <span>Yana aylantirish</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="mt-2 inline-flex items-center rounded-full bg-zinc-100 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              Tanlangan natija
            </span>

            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 break-words dark:text-white">
              {winner.label}
            </h2>

            {isRepeated && (
              <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                Bu nom ro&apos;yxatda {occurrenceCount} marta takrorlangan
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <Check className="h-4 w-4" />
                  <span>Qoldirish</span>
                </button>

                <button
                  type="button"
                  onClick={onSpinAgain}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <RotateCw className="h-4 w-4" />
                  <span>Yana aylantirish</span>
                </button>
              </div>

              {isRepeated ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onRemoveSingleWinner(winner)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100/80 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Faqat bittasini o&apos;chirish</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveAllOccurrences(winner)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100/80 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-950/70"
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                    <span>Hammasini o&apos;chirish</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onRemoveSingleWinner(winner)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-100/80 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-950/70"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Ro&apos;yxatdan o&apos;chirish</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
