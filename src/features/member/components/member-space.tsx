"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarClock, CalendarDays, CloudUpload, CreditCard, Dumbbell, History, Loader2, LockKeyhole, QrCode, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkoutTracker } from "@/features/member/components/workout-tracker";
import { AccessPassPanel } from "@/features/member/components/access-pass-panel";
import { SessionHistory } from "@/features/member/components/session-history";
import { NotificationsPanel } from "@/features/member/components/notifications-panel";
import { MembershipPanel } from "@/features/member/components/membership-panel";
import { TrainingAgenda } from "@/features/member/components/training-agenda";
import { listPendingWorkouts, readSnapshot, saveSnapshot } from "@/lib/offline/db";
import { useOnline } from "@/lib/offline/online";
import { syncPendingWorkouts } from "@/lib/offline/sync";
import type { MemberHomeData } from "@/features/member/queries";
import { describeMembershipExpiry, daysUntilDate } from "@/lib/billing/expiry";
import { formatDate, formatDateTime } from "@/lib/utils";
import { todayInTimeZone } from "@/lib/training/schedule";

type Tab = "train" | "turnos" | "pass" | "history" | "membership" | "notifications";

export function MemberSpace({ data }: { data: MemberHomeData }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(() =>
    data.membership &&
    data.membership.status === "active" &&
    data.membership.end_date >= todayInTimeZone(data.training.gymTimezone)
      ? "train"
      : "membership",
  );
  const online = useOnline();
  const [pending, setPending] = useState(0);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [syncing, startSync] = useTransition();

  const today = todayInTimeZone(data.training.gymTimezone);
  const daysLeft = data.membership ? daysUntilDate(data.membership.end_date, today) : null;
  const hasActiveMembership =
    Boolean(data.membership) &&
    data.membership?.status === "active" &&
    daysLeft !== null &&
    daysLeft >= 0;
  const activeTab: Tab =
    hasActiveMembership || !["train", "turnos", "pass"].includes(tab) ? tab : "membership";

  const snapshotKey = `member-home:${data.gymId}:${data.userId}`;
  const unread = data.notifications.filter((item) => !item.read_at).length;

  const refreshPending = useCallback(() => {
    listPendingWorkouts()
      .then((items) => setPending(items.length))
      .catch(() => undefined);
  }, []);

  const runSync = useCallback(
    (includeInProgress = false) => {
      if (!navigator.onLine) return;
      startSync(async () => {
        const outcome = await syncPendingWorkouts({ includeInProgress });
        refreshPending();
        if (outcome.synced > 0) {
          toast.success(
            `${outcome.synced} entrenamiento${outcome.synced === 1 ? "" : "s"} sincronizado${outcome.synced === 1 ? "" : "s"}`,
          );
          router.refresh();
        }
        if (outcome.errors.length > 0) {
          toast.error("No se pudo sincronizar", { description: outcome.errors[0] });
        }
      });
    },
    [refreshPending, router],
  );

  useEffect(() => {
    refreshPending();
    if (online) {
      saveSnapshot(snapshotKey, data).catch(() => undefined);
    } else {
      readSnapshot<MemberHomeData>(snapshotKey)
        .then((snapshot) => setCachedAt(snapshot?.updated_at ?? null))
        .catch(() => undefined);
    }
  }, [snapshotKey, data, online, refreshPending]);

  useEffect(() => {
    if (!online) return;
    runSync(false);
  }, [online, runSync]);

  const navItems: { id: Tab; label: string; icon: typeof Dumbbell; badge?: number }[] = [
    ...(hasActiveMembership
      ? ([
          { id: "train", label: "Entrenar", icon: Dumbbell },
          { id: "turnos", label: "Turnos", icon: CalendarDays },
          { id: "pass", label: "Pase", icon: QrCode },
        ] as const)
      : []),
    { id: "history", label: "Progreso", icon: History },
    { id: "membership", label: "Plan", icon: CreditCard },
    { id: "notifications", label: "Avisos", icon: Bell, badge: unread },
  ];

  return (
    <>
      <div className="space-y-5 pb-28 animate-kinetic-rise">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
              <span className="size-1.5 rounded-full bg-primary animate-kinetic-pulse" />
              Mi espacio
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Hola, {data.displayName}
            </h1>
            <p className="text-xs text-muted-foreground">
              {hasActiveMembership
                ? "Todo listo para superar tu marca hoy."
                : "Activá tu membresía para acceder a todos los beneficios."}
            </p>
          </div>
          <span
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold ${
              online
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            {online ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}
            {online ? "Live" : "Offline"}
          </span>
        </div>

        {hasActiveMembership && data.membership && daysLeft !== null && daysLeft <= 7 ? (
          <Alert variant="warning" className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 text-xs">
              <CalendarClock className="size-4 shrink-0 text-amber-400" />
              {describeMembershipExpiry(
                data.membership.end_date,
                today,
                formatDate(data.membership.end_date),
              )}
            </span>
            <Button size="sm" variant="outline" className="shrink-0" onClick={() => setTab("membership")}>
              Ver planes
            </Button>
          </Alert>
        ) : null}

        {!hasActiveMembership ? (
          <Alert variant="warning" className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 text-xs">
              <LockKeyhole className="size-4 shrink-0 text-amber-400" />
              {data.membership
                ? `${describeMembershipExpiry(data.membership.end_date, today, formatDate(data.membership.end_date))} Elegí un plan para habilitar entrenamientos, turnos, pase QR y mediciones.`
                : "Tu membresía no está activa. Elegí un plan para habilitar entrenamientos, turnos, pase QR y mediciones."}
            </span>
            <Button size="sm" variant="outline" className="shrink-0" onClick={() => setTab("membership")}>
              Ver planes
            </Button>
          </Alert>
        ) : null}

        {!online ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
            <WifiOff className="size-4 shrink-0 text-amber-400" />
            <span>
              Sin conexión · tus entrenamientos se guardan localmente.
              {cachedAt ? ` Snapshot del ${formatDateTime(cachedAt)}.` : ""}
            </span>
          </div>
        ) : pending > 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/[0.06] p-3 text-xs">
            <span className="flex items-center gap-2">
              <CloudUpload className="size-4 text-primary" />
              {pending} entreno{pending === 1 ? "" : "s"} pendiente{pending === 1 ? "" : "s"}
            </span>
            <Button size="sm" variant="secondary" disabled={syncing} onClick={() => runSync(true)}>
              {syncing ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Sincronizar
            </Button>
          </div>
        ) : null}

        {activeTab === "train" && hasActiveMembership ? (
          <div className="space-y-4">
            <WorkoutTracker
              routine={data.routine}
              exercises={data.exercises}
              pending={pending}
              hasActiveMembership={hasActiveMembership}
              onQueueChange={refreshPending}
              onSyncNow={() => runSync(false)}
            />

            <div className="grid grid-cols-2 gap-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Membresía
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {data.membership ? (
                    <div className="space-y-1">
                      <p className="truncate text-sm font-semibold">{data.membership.plan_name}</p>
                      <p className="font-mono text-xs font-bold tabular-nums text-foreground/90">
                        {formatDate(data.membership.end_date)}
                      </p>
                      <Badge variant={data.membership.status === "active" ? "default" : "destructive"}>
                        {data.membership.status === "active" ? "Activa" : data.membership.status}
                      </Badge>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Sin membresía activa</p>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Sincronización
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    {online ? (
                      <>
                        <Wifi className="size-4 text-primary" /> Conectado
                      </>
                    ) : (
                      <>
                        <WifiOff className="size-4 text-amber-400" /> Offline
                      </>
                    )}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    {pending === 0 ? "Todo sincronizado" : `${pending} en cola`}
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : null}

        {activeTab === "turnos" && hasActiveMembership ? (
          <TrainingAgenda
            training={data.training}
            hasActiveMembership={hasActiveMembership}
            online={online}
            onChanged={refreshPending}
          />
        ) : null}

        {activeTab === "pass" && hasActiveMembership ? <AccessPassPanel /> : null}

        {activeTab === "history" ? (
          <SessionHistory
            sessions={data.sessions}
            attendances={data.attendances}
            measurements={data.measurements}
            canManageMeasurements={hasActiveMembership}
            gymTimezone={data.training.gymTimezone}
          />
        ) : null}

        {activeTab === "membership" ? <MembershipPanel data={data} /> : null}

        {activeTab === "notifications" ? (
          <NotificationsPanel
            notifications={data.notifications}
            pushPublicKey={data.pushPublicKey}
            pushEnabled={data.pushEnabled}
          />
        ) : null}

        {activeTab === "train" && !data.routine && data.exercises.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title="Sin contenido disponible"
            description="Cuando tu entrenador publique una rutina o cargue ejercicios, vas a poder empezar."
          />
        ) : null}

        {activeTab === "train" && data.routine ? (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">{data.routine.name}</CardTitle>
                <Badge variant="outline">v{data.routine.version}</Badge>
              </div>
              <CardDescription className="text-xs">
                {data.routine.goal ?? "Rutina asignada"}
                {data.routine.start_date || data.routine.end_date
                  ? ` · ${data.routine.start_date ? formatDate(data.routine.start_date) : "Sin inicio"} → ${
                      data.routine.end_date ? formatDate(data.routine.end_date) : "Sin fin"
                    }`
                  : ""}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}
      </div>

      {/* Bottom Navigation Bar flotante estilo app nativa (fuera del contenedor animado
          para que position: fixed se ancle al viewport y no al transform de la animación) */}
      <nav
        aria-label="Navegación del alumno"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="kinetic-glass kinetic-member-nav rounded-2xl border border-white/[0.1] p-1.5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85)]">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition-all duration-150 active:scale-95 ${
                  active
                    ? "bg-primary text-primary-foreground shadow-[0_0_20px_-6px_rgba(196,255,62,0.65)]"
                    : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
                }`}
              >
                <item.icon className="size-4 shrink-0" />
                <span className="w-full truncate text-center leading-tight">{item.label}</span>
                {item.badge ? (
                  <span
                    className={`absolute right-3 top-1.5 flex size-4 items-center justify-center rounded-full font-mono text-[9px] font-bold ${
                      active
                        ? "bg-primary-foreground text-primary"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
