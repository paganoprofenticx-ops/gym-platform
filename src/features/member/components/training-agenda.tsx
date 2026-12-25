"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, Clock, Loader2, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import {
  bookTrainingSlotAction,
  cancelTrainingBookingAction,
} from "@/features/training/actions";
import {
  formatBookingDate,
  formatSlotTime,
  slotEndTime,
  todayInTimeZone,
  upcomingDates,
  weekdayOfDate,
  WEEKDAY_SHORT,
} from "@/lib/training/schedule";
import type { MemberHomeData } from "@/features/member/queries";
import { cn } from "@/lib/utils";

type TrainingData = MemberHomeData["training"];

export function TrainingAgenda({
  training,
  hasActiveMembership,
  online,
  onChanged,
}: {
  training: TrainingData;
  hasActiveMembership: boolean;
  online: boolean;
  onChanged: () => void;
}) {
  const router = useRouter();
  const dates = useMemo(() => upcomingDates(7, training.gymTimezone), [training.gymTimezone]);
  const [selectedDate, setSelectedDate] = useState<string>(
    () => dates[0] ?? todayInTimeZone(training.gymTimezone),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const slotsForDay = useMemo(
    () =>
      training.slots
        .filter((slot) => slot.weekday === weekdayOfDate(selectedDate))
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [training.slots, selectedDate],
  );

  const availabilityBySlot = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of training.availability) {
      if (row.booking_date === selectedDate) map.set(row.slot_id, row.reserved);
    }
    return map;
  }, [training.availability, selectedDate]);

  const myBookingBySlot = useMemo(() => {
    const map = new Map<string, MemberHomeData["training"]["bookings"][number]>();
    for (const booking of training.bookings) {
      if (booking.booking_date === selectedDate) map.set(booking.slot_id, booking);
    }
    return map;
  }, [training.bookings, selectedDate]);

  const upcomingBookings = useMemo(
    () =>
      training.bookings
        .slice()
        .sort((a, b) => a.booking_date.localeCompare(b.booking_date)),
    [training.bookings],
  );

  function mutate(id: string, action: () => Promise<{ ok: boolean; error?: { message: string } }>) {
    if (!online) {
      toast.error("Sin conexión", { description: "Las reservas requieren conexión a internet." });
      return;
    }
    setBusyId(id);
    startTransition(async () => {
      const result = await action();
      setBusyId(null);
      if (!result.ok) {
        toast.error("No se pudo completar", { description: result.error?.message });
        return;
      }
      toast.success("Agenda actualizada");
      onChanged();
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
          <CalendarDays className="size-3" />
          Agenda de turnos
        </p>
        <h2 className="font-display text-lg font-bold tracking-tight">Reservá tu lugar</h2>
        <p className="text-xs text-muted-foreground">
          Horarios semanales con cupo limitado para planes personalizados y grupos reducidos.
        </p>
      </div>

      {!online ? (
        <Alert variant="warning" className="text-xs">
          Mostrando horarios guardados. Para reservar o cancelar necesitás conexión.
        </Alert>
      ) : !hasActiveMembership ? (
        <Alert variant="warning" className="text-xs">
          Necesitás una membresía activa para reservar turnos. Consultá la pestaña Plan.
        </Alert>
      ) : null}

      {/* Selección de día dentro de los próximos 7 días */}
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Días disponibles">
        {dates.map((date) => {
          const active = date === selectedDate;
          const dayLabel = WEEKDAY_SHORT[weekdayOfDate(date)];
          const dayNum = Number(date.slice(8, 10));
          const reservedCount = training.bookings.filter((b) => b.booking_date === date).length;
          return (
            <button
              key={date}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDate(date)}
              className={cn(
                "flex w-14 shrink-0 flex-col items-center rounded-xl border px-2 py-2 transition-all",
                active
                  ? "border-primary/40 bg-primary/15 text-foreground shadow-[0_0_16px_-6px_rgba(196,255,62,0.6)]"
                  : "border-white/[0.08] bg-white/[0.02] text-muted-foreground hover:bg-white/[0.05]",
              )}
            >
              <span className="font-mono text-[10px] uppercase">{dayLabel}</span>
              <span className="font-display text-base font-bold tabular-nums">{dayNum}</span>
              {reservedCount > 0 ? (
                <span className="size-1 rounded-full bg-primary" aria-label="Tenés reserva" />
              ) : (
                <span className="size-1" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold capitalize text-foreground/90">
          {formatBookingDate(selectedDate)}
        </p>
        <Badge variant="outline">{slotsForDay.length} turnos</Badge>
      </div>

      {slotsForDay.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Sin turnos este día"
          description="Probá otro día de la semana o consultá con tu entrenador."
        />
      ) : (
        <div className="space-y-2.5">
          {slotsForDay.map((slot) => {
            const myBooking = myBookingBySlot.get(slot.id);
            const reserved = availabilityBySlot.get(slot.id) ?? 0;
            const free = Math.max(0, slot.capacity - reserved);
            const busy = busyId === slot.id && isPending;
            return (
              <Card key={slot.id} className={myBooking ? "border-primary/35" : undefined}>
                <CardContent className="space-y-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-semibold">{slot.title}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Clock className="size-3" />
                          {formatSlotTime(slot.start_time)} – {formatSlotTime(slotEndTime(slot.start_time, slot.duration_minutes))}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3" />
                          {free}/{slot.capacity} libres
                        </span>
                      </div>
                    </div>
                    <Badge variant={slot.modality === "personalized" ? "default" : "secondary"}>
                      {slot.modality === "personalized" ? "Personalizado" : "Grupo"}
                    </Badge>
                  </div>

                  {(slot.trainer_name || slot.location || slot.plan_name) ? (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {slot.trainer_name ? <span>Con {slot.trainer_name}</span> : null}
                      {slot.location ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />
                          {slot.location}
                        </span>
                      ) : null}
                      {slot.plan_name ? <span>Plan: {slot.plan_name}</span> : null}
                    </div>
                  ) : null}

                  {slot.notes ? <p className="text-[11px] text-muted-foreground/80">{slot.notes}</p> : null}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {myBooking ? (
                      <Badge variant="default">
                        <Check className="size-3" />
                        {myBooking.status === "attended" ? "Asistido" : "Reservado"}
                      </Badge>
                    ) : (
                      <Badge variant={free > 0 ? "outline" : "destructive"}>
                        {free > 0 ? `${free} lugar${free === 1 ? "" : "es"}` : "Completo"}
                      </Badge>
                    )}
                    {myBooking ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy || !online || myBooking.status === "attended"}
                        onClick={() =>
                          mutate(myBooking.id, () => cancelTrainingBookingAction({ bookingId: myBooking.id }))
                        }
                      >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                        Cancelar
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy || !online || !hasActiveMembership || free === 0}
                        onClick={() =>
                          mutate(slot.id, () =>
                            bookTrainingSlotAction({ slotId: slot.id, bookingDate: selectedDate }),
                          )
                        }
                      >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                        Reservar
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {upcomingBookings.length > 0 ? (
        <Card>
          <CardContent className="space-y-2 p-3.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Mis próximas reservas
            </p>
            {upcomingBookings.map((booking) => {
              const slot = training.slots.find((s) => s.id === booking.slot_id);
              return (
                <div
                  key={booking.id}
                  className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-xs"
                >
                  <span className="truncate">
                    <span className="font-semibold text-primary">
                      {formatBookingDate(booking.booking_date)}
                    </span>{" "}
                    · {slot ? `${formatSlotTime(slot.start_time)} ${slot.title}` : "Turno"}
                  </span>
                  <Badge variant={booking.status === "attended" ? "secondary" : "outline"}>
                    {booking.status === "attended" ? "Asistido" : "Confirmado"}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
