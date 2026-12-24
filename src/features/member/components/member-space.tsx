"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, CloudUpload, CreditCard, Dumbbell, History, Loader2, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkoutTracker } from "@/features/member/components/workout-tracker";
import { SessionHistory } from "@/features/member/components/session-history";
import { NotificationsPanel } from "@/features/member/components/notifications-panel";
import { MembershipPanel } from "@/features/member/components/membership-panel";
import { listPendingWorkouts, readSnapshot, saveSnapshot } from "@/lib/offline/db";
import { useOnline } from "@/lib/offline/online";
import { syncPendingWorkouts } from "@/lib/offline/sync";
import type { MemberHomeData } from "@/features/member/queries";
import { formatDate, formatDateTime } from "@/lib/utils";

type Tab = "train" | "history" | "membership" | "notifications";

export function MemberSpace({
  data,
  paymentStatus,
}: {
  data: MemberHomeData;
  paymentStatus?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("train");
  const online = useOnline();
  const [pending, setPending] = useState(0);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [syncing, startSync] = useTransition();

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

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-widest text-primary">Mi espacio</p>
        <h1 className="text-2xl font-bold tracking-tight">
          Hola, {data.student?.first_name ?? "atleta"}
        </h1>
        <p className="text-sm text-muted-foreground">Todo listo para tu próximo entrenamiento.</p>
      </div>

      {!online ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
          <WifiOff className="size-4 shrink-0" />
          <span>
            Sin conexión · tus entrenamientos se guardan en este dispositivo.
            {cachedAt ? ` Datos locales del ${formatDateTime(cachedAt)}.` : ""}
          </span>
        </div>
      ) : pending > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-accent/40 p-3 text-xs">
          <span className="flex items-center gap-2">
            <CloudUpload className="size-4 text-primary" />
            {pending} entrenamiento{pending === 1 ? "" : "s"} pendiente{pending === 1 ? "" : "s"} de sincronizar
          </span>
          <Button size="sm" variant="secondary" disabled={syncing} onClick={() => runSync(true)}>
            {syncing ? <Loader2 className="size-3.5 animate-spin" /> : null}
            Sincronizar
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-card p-1">
        {(
          [
            { id: "train", label: "Entrenar", icon: Dumbbell, badge: null },
            { id: "history", label: "Progreso", icon: History, badge: null },
            { id: "membership", label: "Membresía", icon: CreditCard, badge: null },
            { id: "notifications", label: "Avisos", icon: Bell, badge: unread },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
              tab === item.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <item.icon className="size-4" />
            {item.label}
            {item.badge ? (
              <Badge
                variant="secondary"
                className="size-4 justify-center p-0 text-[10px] leading-none"
              >
                {item.badge}
              </Badge>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "train" ? (
        <div className="space-y-4">
          <WorkoutTracker
            routine={data.routine}
            exercises={data.exercises}
            pending={pending}
            onQueueChange={refreshPending}
            onSyncNow={() => runSync(false)}
          />

          <div className="grid grid-cols-2 gap-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                  Membresía
                </CardTitle>
              </CardHeader>
              <CardContent>
                {data.membership ? (
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">{data.membership.plan_name}</p>
                    <p className="text-sm font-bold tabular-nums">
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
                <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
                  Estado
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  {online ? (
                    <>
                      <Wifi className="size-4 text-primary" /> En línea
                    </>
                  ) : (
                    <>
                      <WifiOff className="size-4 text-amber-400" /> Offline
                    </>
                  )}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {pending === 0 ? "Todo sincronizado" : `${pending} en cola`}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "history" ? (
        <SessionHistory sessions={data.sessions} measurements={data.measurements} />
      ) : null}

      {tab === "membership" ? (
        <MembershipPanel data={data} paymentStatus={paymentStatus} />
      ) : null}

      {tab === "notifications" ? (
        <NotificationsPanel
          notifications={data.notifications}
          pushPublicKey={data.pushPublicKey}
          pushEnabled={data.pushEnabled}
        />
      ) : null}

      {tab === "train" && !data.routine && data.exercises.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="Sin contenido disponible"
          description="Cuando tu entrenador publique una rutina o cargue ejercicios, vas a poder empezar."
        />
      ) : null}

      {tab === "train" && data.routine ? (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">{data.routine.name}</CardTitle>
              <span className="text-xs text-muted-foreground">v{data.routine.version}</span>
            </div>
            <CardDescription>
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
  );
}
