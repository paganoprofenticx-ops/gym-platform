"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, History, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { MeasurementForm } from "@/features/member/components/measurement-form";
import type { MemberHomeData } from "@/features/member/queries";
import { formatDate, formatDateTime } from "@/lib/utils";

export function SessionHistory({
  sessions,
  measurements,
}: {
  sessions: MemberHomeData["sessions"];
  measurements: MemberHomeData["measurements"];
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

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <History className="size-5 text-primary" />
          Historial y progreso
        </h2>
      </div>

      {measurements.length > 0 ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm">Mediciones</CardTitle>
            <MeasurementForm />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-accent/40 p-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Peso</p>
                <p className="text-sm font-bold tabular-nums">
                  {latestWeight !== null ? `${latestWeight} kg` : "—"}
                </p>
              </div>
              <div className="rounded-lg bg-accent/40 p-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Variación</p>
                <p className="text-sm font-bold tabular-nums">
                  {weightDelta !== null ? `${weightDelta > 0 ? "+" : ""}${weightDelta} kg` : "—"}
                </p>
              </div>
              <div className="rounded-lg bg-accent/40 p-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">% Grasa</p>
                <p className="text-sm font-bold tabular-nums">
                  {measurements.find((item) => item.body_fat_pct !== null)?.body_fat_pct ?? "—"}
                </p>
              </div>
            </div>

            {volumeSeries.length > 0 ? (
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <TrendingUp className="size-3.5" />
                  Volumen por sesión (kg)
                </p>
                <div className="flex h-20 items-end gap-1.5">
                  {volumeSeries.map((session) => (
                    <div key={session.id} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className="w-full rounded-t bg-primary/80"
                        style={{ height: `${Math.max(4, (session.volume_kg / maxVolume) * 64)}px` }}
                        title={`${formatDateTime(session.started_at)}: ${session.volume_kg} kg`}
                      />
                      <span className="text-[9px] text-muted-foreground">
                        {formatDate(session.started_at).slice(0, 6)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <ul className="divide-y divide-border text-xs">
              {measurements.slice(0, 6).map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-1 py-2">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <CalendarDays className="size-3.5" />
                    {formatDate(item.measured_at)}
                  </span>
                  <span className="tabular-nums">
                    {[
                      item.weight !== null ? `${item.weight} kg` : null,
                      item.body_fat_pct !== null ? `${item.body_fat_pct}% grasa` : null,
                      item.waist_cm !== null ? `cintura ${item.waist_cm} cm` : null,
                      item.height_cm !== null ? `${item.height_cm} cm` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm">Mediciones</CardTitle>
            <MeasurementForm />
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Registrá tu peso o medidas para ver tu evolución.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Sesiones</h3>
        {sessions.length === 0 ? (
          <EmptyState
            icon={History}
            title="Todavía no entrenaste"
            description="Tu historial aparece acá cuando completes tu primera sesión."
            className="py-8"
          />
        ) : (
          sessions.map((session) => {
            const isOpen = expanded === session.id;
            return (
              <Card key={session.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 p-3 text-left"
                  onClick={() => setExpanded(isOpen ? null : session.id)}
                  aria-expanded={isOpen}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{formatDateTime(session.started_at)}</p>
                    <p className="text-xs text-muted-foreground">
                      {session.completed_sets}/{session.total_sets} series · {session.exercise_count} ejercicios ·{" "}
                      {session.volume_kg} kg
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={session.status === "completed" ? "default" : "outline"}>
                      {session.status === "completed"
                        ? "Completada"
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
                  <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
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
    </section>
  );
}
