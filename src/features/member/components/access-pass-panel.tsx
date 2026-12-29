"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, QrCode, RefreshCw, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fetchWithTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";
import { formatDate } from "@/lib/utils";

type AccessPassPayload = {
  ok: true;
  token: string;
  qrDataUrl: string;
  issuedAt: number;
  expiresAt: number;
  serverNow: number;
  windowSeconds: number;
  student: { name: string; dni: string; status: string };
  gymName: string;
  membership: { status: "active" | "expired"; endDate: string } | null;
};

export function AccessPassPanel() {
  const [pass, setPass] = useState<AccessPassPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(20);
  const clockOffsetRef = useRef(0);
  const inFlightRef = useRef(false);

  const fetchPass = useCallback(async (isInitial = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const response = await fetchWithTimeout(
        "/api/access-pass",
        { method: "GET", cache: "no-store" },
        8_000,
        "No pudimos renovar tu pase QR a tiempo. Verificá tu conexión.",
      );
      const data = (await response.json().catch(() => null)) as
        | AccessPassPayload
        | { ok: false; error?: string }
        | null;

      if (!response.ok || !data || !data.ok) {
        setError(data && "error" in data && data.error ? data.error : "No se pudo obtener tu pase QR.");
        return;
      }

      clockOffsetRef.current = data.serverNow - Date.now();
      setPass(data);
      setSecondsLeft(Math.max(0, Math.ceil((data.expiresAt - data.serverNow) / 1000)));
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchPass(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [fetchPass]);

  useEffect(() => {
    if (!pass) return;
    const interval = window.setInterval(() => {
      // Pestaña en segundo plano: no renovar el pase hasta que vuelva a estar visible.
      if (document.visibilityState === "hidden") return;
      const serverNow = Date.now() + clockOffsetRef.current;
      const remainingMs = pass.expiresAt - serverNow;
      if (remainingMs <= 0) {
        setSecondsLeft(0);
        void fetchPass(false);
      } else {
        setSecondsLeft(Math.ceil(remainingMs / 1000));
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [pass, fetchPass]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        pass &&
        pass.expiresAt - (Date.now() + clockOffsetRef.current) <= 0
      ) {
        void fetchPass(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [pass, fetchPass]);

  const totalSec = pass?.windowSeconds ?? 20;
  const pct = Math.max(0, Math.min(100, (secondsLeft / totalSec) * 100));
  const membershipActive = pass?.membership?.status === "active";

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
            <QrCode className="size-5 text-primary" />
            Pase de acceso
          </h2>
          <p className="text-xs text-muted-foreground">
            Código dinámico anti-captura · se renueva cada {totalSec}s.
          </p>
        </div>
        <Button
          size="icon"
          variant="outline"
          className="size-9"
          disabled={loading || refreshing}
          onClick={() => void fetchPass(false)}
          aria-label="Renovar pase QR ahora"
        >
          <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {error ? (
        <Alert variant="destructive" className="text-xs">
          <div className="space-y-2">
            <p>{error}</p>
            <Button size="sm" variant="outline" onClick={() => void fetchPass(true)}>
              Reintentar
            </Button>
          </div>
        </Alert>
      ) : null}

      <Card className="kinetic-surface overflow-hidden border-primary/25">
        <div className="h-1 w-full bg-white/[0.06]">
          <div
            className={`h-full transition-all duration-300 ${
              secondsLeft <= 5 ? "bg-amber-400" : "bg-primary shadow-[0_0_12px_rgba(196,255,62,0.85)]"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <CardContent className="space-y-5 p-6">
          {/* Header credencial */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
                {pass?.gymName ?? "KINETIC"}
              </p>
              <p className="mt-0.5 truncate font-display text-xl font-bold">
                {pass?.student.name ?? "Cargando credencial…"}
              </p>
              {pass?.student.dni ? (
                <p className="font-mono text-[11px] text-muted-foreground">DNI {pass.student.dni}</p>
              ) : null}
            </div>
            {pass ? (
              <Badge variant={membershipActive ? "default" : "destructive"}>
                {membershipActive ? "Activa" : pass.membership ? "Vencida" : "Sin plan"}
              </Badge>
            ) : null}
          </div>

          {/* QR Container de alto contraste */}
          <div className="relative mx-auto flex aspect-square w-full max-w-[260px] items-center justify-center rounded-2xl bg-white p-3.5 shadow-[0_0_40px_-10px_rgba(196,255,62,0.28)]">
            {loading ? (
              <div className="flex flex-col items-center gap-2 text-zinc-700">
                <Loader2 className="size-8 animate-spin" />
                <span className="font-mono text-xs">Generando pase…</span>
              </div>
            ) : pass ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pass.qrDataUrl}
                alt="Código QR dinámico de acceso al gimnasio"
                className="size-full rounded-lg object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-zinc-500">
                <QrCode className="size-10" />
                <span className="text-xs">Sin conexión</span>
              </div>
            )}
          </div>

          {/* Footer cuenta regresiva */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 text-primary" />
              <span>
                {pass?.membership
                  ? `Vence ${formatDate(pass.membership.endDate)}`
                  : "Presentá este QR en recepción"}
              </span>
            </div>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                secondsLeft <= 5 ? "text-amber-400" : "text-primary"
              }`}
            >
              {secondsLeft}s
            </span>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
