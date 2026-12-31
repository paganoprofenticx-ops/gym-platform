"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import {
  bookTrainingSlotAction,
  cancelTrainingBookingAction,
  deleteTrainingSlotAction,
  saveTrainingSlotAction,
  setBookingAttendanceAction,
  toggleTrainingSlotAction,
} from "@/features/slots/actions";
import type { StaffSlotItem, StaffSlotsData } from "@/features/slots/queries";
import { WEEKDAY_OPTIONS, weekdayLabel } from "@/lib/validation/slots";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";
import type { TrainingModality } from "@/types/database";

type FormState = {
  id?: string;
  title: string;
  modality: TrainingModality;
  weekday: number;
  start_time: string;
  duration_minutes: number;
  capacity: number;
  trainer_id: string;
  plan_id: string;
  location: string;
  notes: string;
  is_active: boolean;
};

const EMPTY_FORM: FormState = {
  title: "",
  modality: "group",
  weekday: 1,
  start_time: "18:00",
  duration_minutes: 60,
  capacity: 6,
  trainer_id: "",
  plan_id: "",
  location: "",
  notes: "",
  is_active: true,
};

export function SlotsManager({
  data,
  weekDates,
}: {
  data: StaffSlotsData;
  weekDates: { date: string; weekday: number; label: string }[];
}) {
  const router = useRouter();
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaffSlotItem | null>(null);
  const [assignStudentBySlot, setAssignStudentBySlot] = useState<Record<string, string>>({});
  const [busy, startTransition] = useTransition();

  const activeDay = weekDates[selectedDayIndex] ?? weekDates[0]!;
  const slotsForDay = useMemo(
    () => data.slots.filter((s) => s.weekday === activeDay.weekday),
    [data.slots, activeDay.weekday],
  );

  function openNew() {
    setFormError(null);
    setForm({ ...EMPTY_FORM, weekday: activeDay.weekday });
    setFormOpen(true);
  }

  function openEdit(slot: StaffSlotItem) {
    setFormError(null);
    setForm({
      id: slot.id,
      title: slot.title,
      modality: slot.modality,
      weekday: slot.weekday,
      start_time: slot.start_time,
      duration_minutes: slot.duration_minutes,
      capacity: slot.capacity,
      trainer_id: slot.trainer_id ?? "",
      plan_id: slot.plan_id ?? "",
      location: slot.location ?? "",
      notes: slot.notes ?? "",
      is_active: slot.is_active,
    });
    setFormOpen(true);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const result = await withTimeout(
        saveTrainingSlotAction({
          ...form,
          trainer_id: form.trainer_id || null,
          plan_id: form.plan_id || null,
          location: form.location || null,
          notes: form.notes || null,
        }),
        DEFAULT_TIMEOUT_MS,
        "No se pudo guardar el turno a tiempo.",
      );
      if (!result.ok) {
        setFormError(result.error.message);
        return;
      }
      toast.success(form.id ? "Turno actualizado" : "Turno creado");
      setFormOpen(false);
      router.refresh();
    } catch (error) {
      setFormError(toAppError(error).message);
    } finally {
      setSaving(false);
    }
  }

  function handleToggle(slot: StaffSlotItem) {
    startTransition(async () => {
      try {
        const res = await withTimeout(
          toggleTrainingSlotAction(slot.id, !slot.is_active),
          DEFAULT_TIMEOUT_MS,
        );
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success(slot.is_active ? "Turno pausado" : "Turno habilitado");
        router.refresh();
      } catch (err) {
        toast.error(toAppError(err).message);
      }
    });
  }

  function handleAssignStudent(slotId: string) {
    const studentId = assignStudentBySlot[slotId];
    if (!studentId) return;
    startTransition(async () => {
      try {
        const res = await withTimeout(
          bookTrainingSlotAction({
            slotId,
            bookingDate: activeDay.date,
            studentId,
          }),
          DEFAULT_TIMEOUT_MS,
        );
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        setAssignStudentBySlot((prev) => ({ ...prev, [slotId]: "" }));
        toast.success("Alumno agendado en el turno");
        router.refresh();
      } catch (err) {
        toast.error(toAppError(err).message);
      }
    });
  }

  function handleAttendance(bookingId: string, attended: boolean) {
    startTransition(async () => {
      try {
        const res = await withTimeout(
          setBookingAttendanceAction(bookingId, attended),
          DEFAULT_TIMEOUT_MS,
        );
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        router.refresh();
      } catch (err) {
        toast.error(toAppError(err).message);
      }
    });
  }

  function handleCancelBooking(bookingId: string) {
    startTransition(async () => {
      try {
        const res = await withTimeout(
          cancelTrainingBookingAction(bookingId),
          DEFAULT_TIMEOUT_MS,
        );
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success("Reserva cancelada");
        router.refresh();
      } catch (err) {
        toast.error(toAppError(err).message);
      }
    });
  }

  async function confirmDelete() {
    if (!deleteTarget) return { ok: true as const };
    const res = await withTimeout(deleteTrainingSlotAction(deleteTarget.id), DEFAULT_TIMEOUT_MS);
    if (res.ok) {
      toast.success("Turno eliminado");
      router.refresh();
    }
    return res;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
            <span className="size-1.5 rounded-full bg-primary animate-kinetic-pulse" />
            Agenda semanal · Cupos limitados
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
            Turnos de entrenamiento
          </h1>
          <p className="text-sm text-muted-foreground">
            Definí horarios personalizados o grupales con cupo máximo. Los alumnos se anotan desde su
            app.
          </p>
        </div>
        <Button onClick={openNew} disabled={data.migrationPending}>
          <Plus />
          Nuevo turno
        </Button>
      </div>

      {data.migrationPending ? (
        <Alert variant="warning" className="text-xs">
          Las tablas de turnos todavía no existen en la base de datos. Ejecutá la migración{" "}
          <code>0019_training_slots.sql</code> en Supabase para habilitar la agenda y reservas con
          control de cupo.
        </Alert>
      ) : null}

      {/* Selector de día */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {weekDates.map((day, index) => {
          const count = data.slots.filter((s) => s.weekday === day.weekday && s.is_active).length;
          const active = index === selectedDayIndex;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedDayIndex(index)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                active
                  ? "border-primary/45 bg-primary/15 text-primary shadow-[0_0_20px_-8px_rgba(196,255,62,0.5)]"
                  : "border-white/[0.08] bg-card/80 text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{day.label}</span>
              <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px]">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {slotsForDay.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={`Sin turnos para ${weekdayLabel(activeDay.weekday)}`}
          description="Creá un horario personalizado o grupal para este día de la semana."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {slotsForDay.map((slot) => {
            const slotBookings = data.bookings.filter(
              (b) => b.slot_id === slot.id && b.booking_date === activeDay.date,
            );
            const pct = Math.min(100, Math.round((slotBookings.length / slot.capacity) * 100));
            const full = slotBookings.length >= slot.capacity;

            return (
              <Card
                key={slot.id}
                className={`kinetic-surface overflow-hidden ${!slot.is_active ? "opacity-65" : ""}`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={slot.modality === "personalized" ? "default" : "secondary"}>
                          {slot.modality === "personalized" ? "Personalizado" : "Grupal"}
                        </Badge>
                        {!slot.is_active ? <Badge variant="outline">Pausado</Badge> : null}
                        {slot.plan_name ? <Badge variant="outline">{slot.plan_name}</Badge> : null}
                      </div>
                      <CardTitle className="mt-2 truncate text-lg">{slot.title}</CardTitle>
                      <CardDescription className="mt-0.5 flex flex-wrap items-center gap-3 font-mono text-xs">
                        <span className="flex items-center gap-1 text-foreground">
                          <Clock className="size-3.5 text-primary" />
                          {slot.start_time} · {slot.duration_minutes} min
                        </span>
                        {slot.trainer_name ? <span>Prof. {slot.trainer_name}</span> : null}
                        {slot.location ? (
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3" />
                            {slot.location}
                          </span>
                        ) : null}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        onClick={() => openEdit(slot)}
                        aria-label="Editar turno"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteTarget(slot)}
                        aria-label="Eliminar turno"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  {/* Barra de cupo */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Users className="size-3.5 text-primary" />
                        Ocupación ({activeDay.date})
                      </span>
                      <span className={full ? "font-bold text-amber-400" : "font-bold text-primary"}>
                        {slotBookings.length}/{slot.capacity} lugares
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          full ? "bg-amber-400" : "bg-primary"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Lista de inscriptos */}
                  {slotBookings.length > 0 ? (
                    <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06] bg-black/20 px-3">
                      {slotBookings.map((b) => (
                        <li key={b.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-medium">{b.student_name}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">
                              DNI {b.student_dni}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant={b.status === "attended" ? "default" : "outline"}
                              className="h-7 px-2 text-[11px]"
                              disabled={busy}
                              onClick={() => handleAttendance(b.id, b.status !== "attended")}
                            >
                              <Check className="size-3" />
                              {b.status === "attended" ? "Asistió" : "Presente"}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7 text-muted-foreground hover:text-destructive"
                              disabled={busy}
                              onClick={() => handleCancelBooking(b.id)}
                              aria-label="Quitar reserva"
                            >
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-dashed border-white/[0.08] py-3 text-center text-xs text-muted-foreground">
                      Sin alumnos agendados para este día.
                    </p>
                  )}

                  {/* Anotar alumno manualmente + pausar/activar */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={assignStudentBySlot[slot.id] ?? ""}
                      onChange={(e) =>
                        setAssignStudentBySlot((prev) => ({ ...prev, [slot.id]: e.target.value }))
                      }
                      disabled={busy || full || !slot.is_active}
                      aria-label="Elegir alumno para agendar"
                      className="h-9 min-w-[160px] flex-1 rounded-lg border border-white/[0.1] bg-[#0b0f14] px-2.5 text-xs text-foreground focus-visible:border-primary/60 focus-visible:outline-none disabled:opacity-50"
                    >
                      <option value="">Anotar alumno…</option>
                      {data.students.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name} ({st.dni})
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy || full || !slot.is_active || !assignStudentBySlot[slot.id]}
                      onClick={() => handleAssignStudent(slot.id)}
                    >
                      <UserPlus className="size-3.5" />
                      Anotar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleToggle(slot)}
                    >
                      {slot.is_active ? "Pausar" : "Activar"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal crear/editar turno */}
      <Dialog open={formOpen} onOpenChange={(open) => !saving && setFormOpen(open)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Editar turno" : "Nuevo turno de entrenamiento"}</DialogTitle>
            <DialogDescription>
              Configurá un horario semanal recurrente con cupo máximo por sesión.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {formError ? <Alert variant="destructive">{formError}</Alert> : null}

            <FormField label="Nombre del turno" htmlFor="slot_title">
              <Input
                id="slot_title"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ej: Personalizado Mañana / Funcional Grupo A"
                disabled={saving}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Modalidad" htmlFor="slot_modality">
                <select
                  id="slot_modality"
                  value={form.modality}
                  disabled={saving}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, modality: e.target.value as TrainingModality }))
                  }
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
                >
                  <option value="group">Grupo reducido</option>
                  <option value="personalized">Personalizado</option>
                </select>
              </FormField>

              <FormField label="Día de la semana" htmlFor="slot_weekday">
                <select
                  id="slot_weekday"
                  value={form.weekday}
                  disabled={saving}
                  onChange={(e) => setForm((f) => ({ ...f, weekday: Number(e.target.value) }))}
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
                >
                  {WEEKDAY_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <FormField label="Hora inicio" htmlFor="slot_time">
                  <Input
                    id="slot_time"
                    type="time"
                    value={form.start_time}
                    onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
                    disabled={saving}
                  />
                </FormField>
              </div>
              <FormField label="Duración (min)" htmlFor="slot_duration">
                <Input
                  id="slot_duration"
                  type="number"
                  min={15}
                  max={240}
                  value={form.duration_minutes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, duration_minutes: Number(e.target.value) || 60 }))
                  }
                  disabled={saving}
                />
              </FormField>
              <FormField label="Cupo máx." htmlFor="slot_capacity">
                <Input
                  id="slot_capacity"
                  type="number"
                  min={1}
                  max={100}
                  value={form.capacity}
                  onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) || 1 }))}
                  disabled={saving}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Entrenador (opcional)" htmlFor="slot_trainer">
                <select
                  id="slot_trainer"
                  value={form.trainer_id}
                  disabled={saving}
                  onChange={(e) => setForm((f) => ({ ...f, trainer_id: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
                >
                  <option value="">Sin asignar</option>
                  {data.trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Sala / Zona (opcional)" htmlFor="slot_location">
                <Input
                  id="slot_location"
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  placeholder="Salon A / Box"
                  disabled={saving}
                />
              </FormField>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null}
                {saving ? "Guardando…" : form.id ? "Guardar cambios" : "Crear turno"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Eliminar turno"
        description={`Se eliminará "${deleteTarget?.title ?? ""}" y sus reservas asociadas.`}
        confirmLabel="Eliminar"
        action={confirmDelete}
      />
    </div>
  );
}
