"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, Flame, History, LockKeyhole, TrendingUp, Zap } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { MeasurementForm } from "@/features/member/components/measurement-form";
import type { MemberHomeData } from "@/features/member/queries";
import { formatDate, formatDateTime } from "@/lib/utils";

const HEATMAP_DAYS = 84; // 12 semanas

function toDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function SessionHistory({
  sessions,
  measurements,
  canManageMeasurements,
}: {
  sessions: MemberHomeData["sessions"];
  measurements: MemberHomeData["measurements"];
  canManageMeasurements: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const latestWeight = measurements.find((item) => item.weight !== null)?.weight ?? null;
  const firstWeight = measurements.at(-1)?.weight ?? null;
  const weightDelta =
    latestWeight !== null && firstWeight !== null
      ? Math.round((latestWeight - firstWeight) * 10) / 10
      : null;

  const volumeSeries = useMemo(
    () =>
      sessions
        .filter((session) => session.status === "completed")
        .slice(0, 8)
        .reverse(),
    [sessions],
  );
  const maxVolume = Math.max(1, ...volumeSeries.map((s) => s.volume_kg));

  // Heatmap real de 12 semanas + racha + Kinetic Score
  const analytics = useMemo(() => {
    const completed = sessions.filter((s) => s.status === "completed");
    const volumeByDay = new Map<string, number>();
    for (const s of completed) {
      const key = s.started_at.slice(0, 10);
      volumeByDay.set(key, (volumeByDay.get(key) ?? 0) + Math.max(1, s.volume_kg));
    }

    const today = new Date();
    const cells: { key: string; level: 0 | 1 | 2 | 3; label: string }[] = [];
    const maxDayVol = Math.max(1, ...volumeByDay.values());
    let activeDaysLast30 = 0;

    for (let offset = HEATMAP_DAYS - 1; offset >= 0; offset--) {
      const date = new Date(today.getTime() - offset * 86_400_000);
      const key = toDayKey(date);
      const vol = volumeByDay.get(key) ?? 0;
      if (offset < 30 && vol > 0) activeDaysLast30 += 1;
      const ratio = vol / maxDayVol;
      const level: 0 | 1 | 2 | 3 =
        vol === 0 ? 0 : ratio < 0.35 ? 1 : ratio < 0.7 ? 2 : 3;
      cells.push({
        key,
        level,
        label: vol > 0 ? `${formatDate(date)}: ${Math.round(vol)} kg` : `${formatDate(date)}: descanso`,
      });
    }

    // Racha actual en días consecutivos (tolerando hoy sin entrenar aún)
    let streak = 0;
    for (let offset = 0; offset < 60; offset++) {
      const key = toDayKey(new Date(today.getTime() - offset * 86_400_000));
      if (volumeByDay.has(key)) {
        streak += 1;
      } else if (offset > 0) {
        break;
      }
    }

    // Kinetic Score (0-100): 16 días/mes = 100 pts de constancia
    const kineticScore = Math.min(100, Math.round((activeDaysLast30 / 16) * 100));

    return {
      cells,
      streak,
      kineticScore,
      totalCompleted: completed.length,
      totalVolume: Math.round(completed.reduce((sum, s) => sum + s.volume_kg, 0)),
    };
  }, [sessions]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
          <History className="size-5 text-primary" />
          Historial y progreso
        </h2>
      </div>

      {/* Kinetic Consistency Heatmap */}
      <Card className="kinetic-surface overflow-hidden">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Zap className="size-4 text-primary" />
                Mapa de constancia (12 semanas)
              </CardTitle>
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                {analytics.totalCompleted} sesiones · {analytics.totalVolume.toLocaleString("es-AR")} kg acumulados
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary">
              <span>{analytics.kineticScore}</span>
              <span className="text-[9px] uppercase text-primary/75">pts</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-12 gap-1">
            {analytics.cells.map((cell) => {
              const colorClass =
                cell.level === 0
                  ? "bg-white/[0.045]"
                  : cell.level === 1
                    ? "bg-primary/30"
                    : cell.level === 2
                      ? "bg-primary/65"
                      : "bg-primary shadow-[0_0_8px_rgba(196,255,62,0.5)]";
              return (
                <div
                  key={cell.key}
                  title={cell.label}
                  className={`aspect-square w-full rounded-[4px] transition-transform hover:scale-110 ${colorClass}`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1 text-foreground">
              <Flame className="size-3.5 text-amber-400" />
              Racha: <strong className="text-primary">{analytics.streak}d</strong>
            </span>
            <div className="flex items-center gap-1">
              <span>Menos</span>
              <span className="size-2.5 rounded-[2px] bg-white/[0.045]" />
              <span className="size-2.5 rounded-[2px] bg-primary/30" />
              <span className="size-2.5 rounded-[2px] bg-primary/65" />
              <span className="size-2.5 rounded-[2px] bg-primary" />
              <span>Más</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {!canManageMeasurements ? (
        <Alert variant="warning" className="text-xs">
          <span className="flex items-center gap-2">
            <LockKeyhole className="size-4 shrink-0 text-amber-400" />
            Activá tu membresía para registrar mediciones y ver tu historial de sesiones.
          </span>
        </Alert>
      ) : (
        <>
        {/* Mediciones */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm">Mediciones</CardTitle>
            <MeasurementForm />
          </CardHeader>
          <CardContent className="space-y-3">
            {measurements.length > 0 ? (
              <>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Peso
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                      {latestWeight !== null ? `${latestWeight} kg` : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Variación
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                      {weightDelta !== null ? `${weightDelta > 0 ? "+" : ""}${weightDelta} kg` : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      % Grasa
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                      {measurements.find((item) => item.body_fat_pct !== null)?.body_fat_pct ?? "—"}
                    </p>
                  </div>
                </div>

                {volumeSeries.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-muted-foreground">
                      <TrendingUp className="size-3.5 text-primary" />
                      Volumen por sesión (kg)
                    </p>
                    <div className="flex h-20 items-end gap-1.5">
                      {volumeSeries.map((session) => (
                        <div key={session.id} className="flex flex-1 flex-col items-center gap-1">
                          <div
                            className="w-full rounded-t-md bg-gradient-to-t from-primary/50 to-primary"
                            style={{ height: `${Math.max(4, (session.volume_kg / maxVolume) * 64)}px` }}
                            title={`${formatDateTime(session.started_at)}: ${session.volume_kg} kg`}
                          />
                          <span className="font-mono text-[9px] text-muted-foreground">
                            {formatDate(session.started_at).slice(0, 5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <ul className="divide-y divide-white/[0.06] text-xs">
                  {measurements.slice(0, 6).map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-1 py-2">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <CalendarDays className="size-3.5" />
                        {formatDate(item.measured_at)}
                      </span>
                      <span className="font-mono tabular-nums">
                        {[
                          item.weight !== null ? `${item.weight} kg` : null,
                          item.body_fat_pct !== null ? `${item.body_fat_pct}%` : null,
                          item.waist_cm !== null ? `${item.waist_cm} cm` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Registrá tu peso o medidas para ver tu evolución.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Sesiones */}
        <div className="space-y-2">
          <h3 className="font-display text-sm font-semibold">Sesiones</h3>
          {sessions.length === 0 ? (
            <EmptyState
              icon={History}
              title="Todavía no entrenaste"
              description="Tu historial y mapa de calor se activan con tu primera sesión."
              className="py-8"
            />
          ) : (
            sessions.map((session) => {
              const isOpen = expanded === session.id;
              return (
                <Card key={session.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 p-3.5 text-left"
                    onClick={() => setExpanded(isOpen ? null : session.id)}
                    aria-expanded={isOpen}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{formatDateTime(session.started_at)}</p>
                      <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {session.completed_sets}/{session.total_sets} series · {session.exercise_count} ej. ·{" "}
                        {session.volume_kg} kg
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={session.status === "completed" ? "default" : "outline"}>
                        {session.status === "completed"
                          ? "Hecha"
                          : session.status === "in_progress"
                            ? "En curso"
                            : "Abandonada"}
                      </Badge>
                      {isOpen ? (
                        <ChevronUp className="size-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="size-4 text-muted-foreground" />
                      )}
                    </div>
                  </button>
                  {isOpen ? (
                    <div className="border-t border-white/[0.06] px-3.5 py-2.5 text-xs text-muted-foreground">
                      {session.finished_at ? (
                        <p>Finalizó: {formatDateTime(session.finished_at)}</p>
                      ) : null}
                      {session.notes ? <p className="mt-1">Notas: {session.notes}</p> : null}
                      {!session.finished_at && !session.notes ? <p>Sin detalles adicionales.</p> : null}
                    </div>
                  ) : null}
                </Card>
              );
            })
          )}
        </div>
        </>
      )}
    </section>
  );
}
