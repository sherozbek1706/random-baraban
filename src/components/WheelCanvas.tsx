"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { ColorPalette, WheelEntry } from "@/utils/stickers";
import { soundEngine } from "@/utils/sound";
import { Play } from "lucide-react";

interface WheelCanvasProps {
  entries: WheelEntry[];
  palette: ColorPalette;
  spinDuration: number;
  isDark: boolean;
  isExpanded: boolean;
  isIdlePaused?: boolean;
  canSpin?: boolean;
  onSpinStart?: () => void;
  onWinnerSelected: (winner: WheelEntry, sliceColor: string) => void;
  externalSpinTrigger?: number;
}

export default function WheelCanvas({
  entries,
  palette,
  spinDuration,
  isDark,
  isExpanded,
  isIdlePaused = false,
  canSpin = true,
  onSpinStart,
  onWinnerSelected,
  externalSpinTrigger = 0,
}: WheelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<number>(0);
  const isSpinningRef = useRef<boolean>(false);
  const animFrameRef = useRef<number | null>(null);
  const lastSliceIndexRef = useRef<number>(-1);
  const pointerDeflectionRef = useRef<number>(0);
  const pointerVelocityRef = useRef<number>(0);

  const [isSpinning, setIsSpinning] = useState(false);
  const [currentPointedEntry, setCurrentPointedEntry] =
    useState<WheelEntry | null>(null);

  // Press-and-hold power charging state
  const [isCharging, setIsCharging] = useState(false);
  const [holdSeconds, setHoldSeconds] = useState(0);
  const [chargePower, setChargePower] = useState(0); // 0 to 100
  const isChargingRef = useRef(false);
  const chargeStartRef = useRef(0);
  const chargeFrameRef = useRef<number | null>(null);
  const lastChargeTickRef = useRef(0);
  const baseRotationBeforeChargeRef = useRef(0);

  const getSliceColor = useCallback(
    (index: number, total: number): string => {
      const colors = palette.colors;
      if (total <= 1) return colors[0];
      let colorIdx = index % colors.length;
      if (index === total - 1 && colorIdx === 0 && colors.length > 1) {
        colorIdx = 1;
      }
      return colors[colorIdx];
    },
    [palette]
  );

  const getSliceTextColor = useCallback(
    (index: number, total: number): string => {
      if (!palette.textColors || palette.textColors.length === 0) {
        return "#FFFFFF";
      }
      const textColors = palette.textColors;
      let colorIdx = index % textColors.length;
      if (index === total - 1 && colorIdx === 0 && textColors.length > 1) {
        colorIdx = 1;
      }
      return textColors[colorIdx];
    },
    [palette]
  );

  const getActiveIndexAtPointer = useCallback(
    (rotation: number, count: number): number => {
      if (count <= 0) return -1;
      const twoPi = Math.PI * 2;
      const sliceAngle = twoPi / count;
      const normalized = ((twoPi - (rotation % twoPi)) + twoPi) % twoPi;
      return Math.floor(normalized / sliceAngle) % count;
    },
    []
  );

  const drawWheel = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const displaySize = 680;

    if (
      canvas.width !== displaySize * dpr ||
      canvas.height !== displaySize * dpr
    ) {
      canvas.width = displaySize * dpr;
      canvas.height = displaySize * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, displaySize, displaySize);

    const cx = displaySize / 2;
    const cy = displaySize / 2;
    const outerRadius = displaySize / 2 - 36;
    const count = entries.length;

    // Subtle minimalist outer frame
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius + 8, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? "#18181b" : "#ffffff";
    ctx.shadowColor = isDark
      ? "rgba(0, 0, 0, 0.55)"
      : "rgba(24, 24, 27, 0.06)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius + 8, 0, Math.PI * 2);
    ctx.strokeStyle = isDark ? "#27272a" : "#e4e4e7";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (count === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = isDark ? "#18181b" : "#fafafa";
      ctx.fill();
      ctx.strokeStyle = isDark ? "#27272a" : "#e4e4e7";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = isDark ? "#71717a" : "#a1a1aa";
      ctx.font =
        '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Ro'yxatga so'z yoki ism kiriting", cx, cy - 70);
      ctx.restore();
      return;
    }

    const sliceAngle = (Math.PI * 2) / count;
    const currentRotation = rotationRef.current;

    for (let i = 0; i < count; i++) {
      const startAngle = currentRotation + i * sliceAngle;
      const endAngle = startAngle + sliceAngle;
      const midAngle = startAngle + sliceAngle / 2;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerRadius, startAngle, endAngle);
      ctx.closePath();

      ctx.fillStyle = getSliceColor(i, count);
      ctx.fill();

      ctx.strokeStyle = isDark
        ? "rgba(9, 9, 11, 0.5)"
        : "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = count > 24 ? 1.2 : 2.2;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(midAngle);

      const entry = entries[i];
      const textColor = getSliceTextColor(i, count);

      const fontFamily =
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

      const maxFontSize =
        count <= 4
          ? 24
          : count <= 6
            ? 22
            : count <= 8
              ? 20
              : count <= 12
                ? 17
                : count <= 16
                  ? 15
                  : count <= 24
                    ? 13
                    : 11;

      const minFontSize = Math.max(11, Math.round(maxFontSize * 0.72));
      const maxTextRadius = outerRadius - 28;
      const minTextRadius = 78;
      const availableWidth = Math.max(60, maxTextRadius - minTextRadius);

      const heartsBadge =
        typeof entry.lives === "number" && entry.lives > 0
          ? ` ${"❤️".repeat(entry.lives)}`
          : typeof entry.points === "number" && entry.points > 0
            ? ` ${"⭐".repeat(entry.points)}`
            : "";
      const fullSliceText = `${entry.label}${heartsBadge}`;

      let fontSize = maxFontSize;
      ctx.font = `600 ${fontSize}px ${fontFamily}`;
      while (
        fontSize > minFontSize &&
        ctx.measureText(fullSliceText).width > availableWidth
      ) {
        fontSize -= 1;
        ctx.font = `600 ${fontSize}px ${fontFamily}`;
      }

      ctx.fillStyle = textColor;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      let displayLabel = fullSliceText;
      if (ctx.measureText(displayLabel).width > availableWidth) {
        let truncated = entry.label;
        const suffix = heartsBadge ? `…${heartsBadge}` : "…";
        while (
          truncated.length > 2 &&
          ctx.measureText(truncated + suffix).width > availableWidth
        ) {
          truncated = truncated.slice(0, -1);
        }
        displayLabel = truncated + suffix;
      }

      ctx.fillText(displayLabel, maxTextRadius, 0);
      ctx.restore();
    }

    // Subtle outer border
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.strokeStyle = isDark
      ? "rgba(255, 255, 255, 0.08)"
      : "rgba(24, 24, 27, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Small boundary pins
    if (count <= 36) {
      for (let i = 0; i < count; i++) {
        const angle = currentRotation + i * sliceAngle;
        const px = cx + Math.cos(angle) * (outerRadius - 4);
        const py = cy + Math.sin(angle) * (outerRadius - 4);

        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? "#fafafa" : "#18181b";
        ctx.fill();
        ctx.strokeStyle = isDark ? "#18181b" : "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Minimalist right-side pointer (at 3 o'clock = 0 rad)
    // Takes the exact color of the slice it is currently pointing at
    const activePointerIdx = getActiveIndexAtPointer(currentRotation, count);
    const activeSliceColor =
      activePointerIdx >= 0
        ? getSliceColor(activePointerIdx, count)
        : isDark
          ? "#fafafa"
          : "#18181b";
    const activeAccentColor =
      activePointerIdx >= 0
        ? getSliceTextColor(activePointerIdx, count)
        : isDark
          ? "#18181b"
          : "#ffffff";

    ctx.save();
    const pointerPivotX = cx + outerRadius + 12;
    const pointerPivotY = cy;
    ctx.translate(pointerPivotX, pointerPivotY);
    ctx.rotate(pointerDeflectionRef.current);

    ctx.shadowColor = isDark
      ? "rgba(0, 0, 0, 0.55)"
      : "rgba(24, 24, 27, 0.22)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;

    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(6, -15);
    ctx.arc(6, 0, 15, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();

    ctx.fillStyle = activeSliceColor;
    ctx.fill();

    // Crisp outer border so the pointer stands out against the slice of the same color
    ctx.strokeStyle = isDark ? "#ffffff" : "#18181b";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner pivot dot
    ctx.beginPath();
    ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = activeAccentColor;
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }, [
    entries,
    getActiveIndexAtPointer,
    getSliceColor,
    getSliceTextColor,
    isDark,
  ]);

  useEffect(() => {
    const idx = getActiveIndexAtPointer(rotationRef.current, entries.length);
    setCurrentPointedEntry(idx >= 0 ? entries[idx] : null);
    drawWheel();
  }, [entries, palette, isDark, drawWheel, getActiveIndexAtPointer]);

  // Smooth, gentle idle rotation when the wheel is not actively spinning or charging
  useEffect(() => {
    if (entries.length === 0 || isIdlePaused) return;

    let idleFrameId: number | null = null;
    let lastTime = performance.now();
    const IDLE_SPEED_RAD_PER_SEC = 0.22; // Calm, smooth continuous rotation

    const tickIdle = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!isSpinningRef.current && !isChargingRef.current) {
        rotationRef.current =
          (rotationRef.current + IDLE_SPEED_RAD_PER_SEC * dt) % (Math.PI * 2);

        const activeIdx = getActiveIndexAtPointer(
          rotationRef.current,
          entries.length
        );
        if (activeIdx !== lastSliceIndexRef.current && activeIdx >= 0) {
          lastSliceIndexRef.current = activeIdx;
          setCurrentPointedEntry(entries[activeIdx]);
        }

        drawWheel();
      }

      idleFrameId = requestAnimationFrame(tickIdle);
    };

    idleFrameId = requestAnimationFrame(tickIdle);
    return () => {
      if (idleFrameId) {
        cancelAnimationFrame(idleFrameId);
      }
    };
  }, [entries, isIdlePaused, drawWheel, getActiveIndexAtPointer]);

  const spinWheel = useCallback(
    (powerRatio: number = 0) => {
      if (!canSpin || isSpinningRef.current || entries.length === 0) return;

      isSpinningRef.current = true;
      setIsSpinning(true);
      onSpinStart?.();

      const clampedPower = Math.max(0, Math.min(1, powerRatio));
      const startRotation = rotationRef.current;
      const randomBuffer = new Uint32Array(1);
      window.crypto.getRandomValues(randomBuffer);
      const randomFraction = randomBuffer[0] / (0xffffffff + 1);

      // Base spins: 6-9 rotations. With full press-and-hold charge: up to 24+ fast rotations!
      const baseSpins = 6 + Math.floor(randomFraction * 3);
      const bonusSpins = Math.round(clampedPower * 16);
      const extraSpins = baseSpins + bonusSpins;
      const totalDelta =
        extraSpins * Math.PI * 2 + randomFraction * Math.PI * 2;

      // Scale duration slightly when charged so the high velocity has room to decelerate naturally
      const effectiveDurationSec =
        spinDuration * (1 + clampedPower * 0.65);
      const durationMs = Math.max(1500, effectiveDurationSec * 1000);
      const startTime = performance.now();
      let lastFrameTime = startTime;

      lastSliceIndexRef.current = getActiveIndexAtPointer(
        startRotation,
        entries.length
      );
      pointerDeflectionRef.current = 0;
      pointerVelocityRef.current = 0;

      const twoPi = Math.PI * 2;
      const sliceAngle = twoPi / entries.length;
      const contactArc = Math.min(0.14, sliceAngle * 0.35);

      const animate = (now: number) => {
        const dt = Math.min(
          0.032,
          Math.max(0.001, (now - lastFrameTime) / 1000)
        );
        lastFrameTime = now;

        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);

        // Higher exponent when charged gives an even faster initial burst
        const easePower = 4.2 + clampedPower * 0.8;
        const eased = 1 - Math.pow(1 - t, easePower);
        const currentRot = startRotation + totalDelta * eased;
        rotationRef.current = currentRot;

        const instantSpeedRatio = Math.max(0, 1 - t);

        const normalized = ((twoPi - (currentRot % twoPi)) + twoPi) % twoPi;
        const angleIntoSlice = normalized % sliceAngle;
        const distToNextPeg = angleIntoSlice;

        const endReleaseFactor = t > 0.96 ? Math.max(0, (1 - t) / 0.04) : 1;

        if (
          t < 1 &&
          distToNextPeg < contactArc &&
          instantSpeedRatio < 0.45 &&
          endReleaseFactor > 0
        ) {
          const pushProgress = 1 - distToNextPeg / contactArc;
          const targetBend = -0.58 * pushProgress * endReleaseFactor;
          if (targetBend < pointerDeflectionRef.current) {
            pointerDeflectionRef.current = targetBend;
            pointerVelocityRef.current = 0;
          }
        } else {
          const stiffness = 420;
          const damping = 22;
          const accel =
            -stiffness * pointerDeflectionRef.current -
            damping * pointerVelocityRef.current;
          pointerVelocityRef.current += accel * dt;
          pointerDeflectionRef.current += pointerVelocityRef.current * dt;
        }

        const activeIdx = getActiveIndexAtPointer(currentRot, entries.length);
        if (activeIdx !== lastSliceIndexRef.current && activeIdx >= 0) {
          soundEngine.playTick(Math.max(0.05, instantSpeedRatio));
          const kickAngle = -(
            0.38 +
            0.24 * Math.min(1, instantSpeedRatio + 0.2)
          );
          pointerDeflectionRef.current = Math.min(
            pointerDeflectionRef.current,
            kickAngle
          );
          pointerVelocityRef.current = 7.5 + instantSpeedRatio * 6;
          lastSliceIndexRef.current = activeIdx;
          setCurrentPointedEntry(entries[activeIdx]);
        }

        drawWheel();

        const pointerStillSettling =
          Math.abs(pointerDeflectionRef.current) > 0.004 ||
          Math.abs(pointerVelocityRef.current) > 0.04;

        if (t < 1 || pointerStillSettling) {
          animFrameRef.current = requestAnimationFrame(animate);
        } else {
          pointerDeflectionRef.current = 0;
          pointerVelocityRef.current = 0;
          drawWheel();
          isSpinningRef.current = false;
          setIsSpinning(false);

          const winningIdx = getActiveIndexAtPointer(
            rotationRef.current,
            entries.length
          );
          if (winningIdx >= 0 && entries[winningIdx]) {
            soundEngine.playWin();
            const winColor = getSliceColor(winningIdx, entries.length);
            onWinnerSelected(entries[winningIdx], winColor);
          }
        }
      };

      animFrameRef.current = requestAnimationFrame(animate);
    },
    [
      entries,
      canSpin,
      spinDuration,
      onSpinStart,
      getActiveIndexAtPointer,
      drawWheel,
      getSliceColor,
      onWinnerSelected,
    ]
  );

  // Start press-and-hold charging on center Play button
  const handleChargeStart = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!canSpin || isSpinningRef.current || entries.length === 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);

      isChargingRef.current = true;
      setIsCharging(true);
      setHoldSeconds(0);
      setChargePower(0);
      chargeStartRef.current = performance.now();
      lastChargeTickRef.current = chargeStartRef.current;
      baseRotationBeforeChargeRef.current = rotationRef.current;

      const MAX_CHARGE_MS = 2800; // 2.8 seconds reaches 100% (3.5x turbo speed)

      const updateCharge = (now: number) => {
        if (!isChargingRef.current) return;
        const elapsedMs = now - chargeStartRef.current;
        const secs = elapsedMs / 1000;
        const ratio = Math.min(1, elapsedMs / MAX_CHARGE_MS);
        const pct = Math.round(ratio * 100);

        setHoldSeconds(secs);
        setChargePower(pct);

        // Subtle physical wind-up: pull wheel slightly backward as spring tension builds
        rotationRef.current =
          baseRotationBeforeChargeRef.current - ratio * 0.28;
        pointerDeflectionRef.current = ratio * 0.18;
        drawWheel();

        // Play soft mechanical ratchet click every ~130ms while charging
        if (now - lastChargeTickRef.current >= 130 - ratio * 45) {
          lastChargeTickRef.current = now;
          soundEngine.playChargeTick(ratio);
        }

        chargeFrameRef.current = requestAnimationFrame(updateCharge);
      };

      chargeFrameRef.current = requestAnimationFrame(updateCharge);
    },
    [canSpin, entries.length, drawWheel]
  );

  // Release button -> launch spin with accumulated power!
  const handleChargeRelease = useCallback(() => {
    if (!isChargingRef.current) return;
    isChargingRef.current = false;
    if (chargeFrameRef.current) {
      cancelAnimationFrame(chargeFrameRef.current);
      chargeFrameRef.current = null;
    }

    const elapsedMs = performance.now() - chargeStartRef.current;
    // Quick click (< 180ms) acts as a normal spin (powerRatio = 0)
    const powerRatio =
      elapsedMs < 180 ? 0 : Math.min(1, elapsedMs / 2800);

    setIsCharging(false);
    setHoldSeconds(0);
    setChargePower(0);

    spinWheel(powerRatio);
  }, [spinWheel]);

  const prevTriggerRef = useRef(externalSpinTrigger);
  useEffect(() => {
    if (externalSpinTrigger !== prevTriggerRef.current) {
      prevTriggerRef.current = externalSpinTrigger;
      spinWheel();
    }
  }, [externalSpinTrigger, spinWheel]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (chargeFrameRef.current) {
        cancelAnimationFrame(chargeFrameRef.current);
      }
    };
  }, []);

  const speedMultiplier = (1 + (chargePower / 100) * 2.5).toFixed(1);
  const chargeLevelLabel =
    chargePower < 25
      ? "Oddiy"
      : chargePower < 60
        ? "Kuchli"
        : chargePower < 90
          ? "Juda tez"
          : "Maksimal Turbo";

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Minimal Status / Hold-to-Charge Pill */}
      <div
        className={`mb-3 flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium shadow-2xs transition-all ${
          isCharging
            ? "border-amber-400/80 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-950/60 dark:text-amber-200 scale-105"
            : "border-zinc-200/80 bg-white text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
        }`}
      >
        <span
          className={`inline-block h-1.5 w-1.5 rounded-full ${
            isCharging
              ? "animate-ping bg-rose-500"
              : isSpinning
                ? "animate-ping bg-amber-500"
                : entries.length > 0
                  ? "bg-emerald-500"
                  : "bg-zinc-300 dark:bg-zinc-700"
          }`}
        />
        {isCharging ? (
          <div className="flex items-center gap-2">
            <span>
              Ushlab turildi: <strong>{holdSeconds.toFixed(1)}s</strong>
            </span>
            <span className="opacity-40">•</span>
            <span>
              Tezlik: <strong>{speedMultiplier}x</strong> ({chargePower}% —{" "}
              {chargeLevelLabel})
            </span>
          </div>
        ) : entries.length === 0 ? (
          <span>Ro&apos;yxat bo&apos;sh</span>
        ) : currentPointedEntry ? (
          <strong className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-[280px]">
            <span className="truncate">{currentPointedEntry.label}</span>
            {typeof currentPointedEntry.lives === "number" && (
              <span className="text-[11px] leading-none">
                {"❤️".repeat(Math.max(0, currentPointedEntry.lives))}
              </span>
            )}
            {typeof currentPointedEntry.points === "number" &&
              currentPointedEntry.points > 0 && (
                <span className="text-[11px] leading-none">
                  {"⭐".repeat(currentPointedEntry.points)}
                </span>
              )}
          </strong>
        ) : (
          <span>Tayyor</span>
        )}
      </div>

      {/* Wheel Canvas Container */}
      <div className="relative flex items-center justify-center">
        <canvas
          ref={canvasRef}
          onClick={() => spinWheel(0)}
          className={`transition-all duration-300 ${
            isExpanded
              ? "h-[360px] w-[360px] sm:h-[520px] sm:w-[520px] lg:h-[640px] lg:w-[640px]"
              : "h-[340px] w-[340px] sm:h-[460px] sm:w-[460px] lg:h-[540px] lg:w-[540px]"
          } ${
            entries.length > 0 && !isSpinning
              ? "cursor-pointer active:scale-[0.995]"
              : "cursor-default"
          }`}
        />

        {/* Minimalist Center Hub Button with Hold-to-Charge Power Ring */}
        <button
          type="button"
          onPointerDown={handleChargeStart}
          onPointerUp={handleChargeRelease}
          onPointerCancel={handleChargeRelease}
          disabled={!canSpin || isSpinning || entries.length === 0}
          title={
            canSpin
              ? "Bosib tursangiz yanada tezroq aylanadi"
              : "Faqat admin barabanni aylantira oladi"
          }
          className={`group absolute z-20 flex flex-col items-center justify-center rounded-full border-4 bg-white shadow-md transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-900 ${
            isCharging
              ? "scale-110 border-amber-500 dark:border-amber-400"
              : "border-zinc-200/90 hover:scale-105 hover:border-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-200"
          } ${
            isExpanded
              ? "h-20 w-20 sm:h-24 sm:w-24"
              : "h-16 w-16 sm:h-20 sm:w-20"
          }`}
        >
          {/* Circular Charge Progress Ring */}
          {isCharging && (
            <svg
              className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)] -rotate-90"
              viewBox="0 0 100 100"
            >
              <circle
                cx="50"
                cy="50"
                r="46"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
                strokeDasharray={`${(chargePower / 100) * 289} 289`}
                strokeLinecap="round"
                className={
                  chargePower > 80
                    ? "text-rose-500"
                    : chargePower > 40
                      ? "text-amber-500"
                      : "text-emerald-500"
                }
              />
            </svg>
          )}

          {isCharging ? (
            <div className="flex flex-col items-center leading-none">
              <span className="font-mono text-xs sm:text-sm font-bold text-zinc-900 dark:text-white">
                {speedMultiplier}x
              </span>
              <span className="mt-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {holdSeconds.toFixed(1)}s
              </span>
            </div>
          ) : (
            <Play className="h-5 w-5 sm:h-6 sm:w-6 fill-zinc-900 text-zinc-900 ml-0.5 dark:fill-zinc-100 dark:text-zinc-100" />
          )}
        </button>
      </div>
    </div>
  );
}
