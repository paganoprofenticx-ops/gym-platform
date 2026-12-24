"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, SkipForward, Timer, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
    setTimeout(() => {
      void ctx.close();
    }, 600);
  } catch {
    // Algunos navegadores bloquean Web Audio si no hubo gesto previo.
  }
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function RestTimer({
  initialSeconds,
  onClose,
}: {
  initialSeconds: number;
  onClose: () => void;
}) {
  const safeInitial = Math.max(15, initialSeconds);
  const [duration, setDuration] = useState(safeInitial);
  const [remaining, setRemaining] = useState(safeInitial);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [done, setDone] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (paused || done) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          if (!finishedRef.current) {
            finishedRef.current = true;
            setDone(true);
            if (!muted) playBeep();
            if ("vibrate" in navigator) navigator.vibrate([160, 80, 160]);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused, done, muted]);

  function adjust(delta: number) {
    setDone(false);
    finishedRef.current = false;
    setRemaining((prev) => {
      const next = Math.max(5, prev + delta);
      if (next > duration) setDuration(next);
      return next;
    });
  }

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const progress = duration > 0 ? remaining / duration : 0;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      className={`kinetic-glass rounded-2xl border p-3.5 transition-all animate-kinetic-rise ${
        done
          ? "border-primary/60 shadow-[0_0_28px_-6px_rgba(196,255,62,0.55)]"
          : "border-primary/25 shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85)]"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative flex size-14 shrink-0 items-center justify-center">
            <svg className="size-14 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r={radius}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4"
                fill="none"
              />
              <circle
                cx="30"
                cy="30"
                r={radius}
                stroke="#c4ff3e"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 0.9s linear" }}
              />
            </svg>
            <span className="font-mono text-xs font-bold tabular-nums text-foreground">
              {formatTimer(remaining)}
            </span>
          </div>

          <div>
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
              <Timer className="size-3" />
              {done ? "¡Listo para la próxima!" : paused ? "Descanso en pausa" : "Descanso activo"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {done ? "Volvé a la serie cuando estés firme." : "Recuperá aire antes del siguiente set."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMuted((prev) => !prev)}
          aria-label={muted ? "Activar sonido" : "Silenciar aviso"}
          className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => adjust(-15)}>
            <Minus className="size-3" />
            15s
          </Button>
          <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => adjust(15)}>
            <Plus className="size-3" />
            15s
          </Button>
          {!done ? (
            <Button
              size="sm"
              variant="secondary"
              className="h-8 px-2.5 text-xs"
              onClick={() => setPaused((prev) => !prev)}
            >
              {paused ? <Play className="size-3" /> : <Pause className="size-3" />}
              {paused ? "Seguir" : "Pausa"}
            </Button>
          ) : null}
        </div>
        <Button size="sm" variant={done ? "default" : "ghost"} className="h-8 px-3 text-xs" onClick={onClose}>
          <SkipForward className="size-3" />
          {done ? "Continuar" : "Saltar"}
        </Button>
      </div>
    </div>
  );
}

