"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  CalendarDays,
  Check,
  Clock,
  Loader2,
  Pencil,
  Plus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/shared/form-field";
import { EmptyState } from "@/components/shared/empty-state";
import {
  bookTrainingSlotAction,
  cancelTrainingBookingAction,
  saveTrainingSlotAction,
  setTrainingBookingAttendanceAction,
  setTrainingSlotActiveAction,
} from "@/features/training/actions";
import { trainingSlotFormSchema, type TrainingSlotInput } from "@/lib/validation/training";
import {
  formatBookingDate,
  formatSlotTime,
  slotEndTime,
  WEEKDAY_LABELS,
  WEEKDAY_SHORT,
  weekdayOfDate,
} from "@/lib/training/schedule";
import { cn } from "@/lib/utils";
import type { TrainingBookingStatus, TrainingModality } from "@/types/database";

export type TrainingSlotView = {
  id: string;
  title: string;
  modality: TrainingModality;
  weekday: number;
  start_time: string;
  duration_minutes: number;
  capacity: number;
  trainer_id: string | null;
  plan_id: string | null;
  location: string | null;
  notes: string | null;
  is_active: boolean;
  trainer_name: string | null;
  plan_name: string | null;
};

export type TrainingBookingView = {
  id: string;
  slot_id: string;
  student_id: string;
  student_name: string;
  student_dni: string;
  status: TrainingBookingStatus;
};

export type TrainingManagerData = {
  slots: TrainingSlotView[];
  trainers: { id: string; name: string }[];
  plans: { id: string; name: string }[];
  students: { id: string; name: string; dni: string }[];
  agendaDate: string;
  dates: string[];
  bookings: TrainingBookingView[];
};

type SlotFormValues = {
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

const NONE = "__none__";

function slotToForm(slot: TrainingSlotView): SlotFormValues {
  return {
    id: slot.id,
    title: slot.title,
    modality: slot.modality,
    weekday: slot.weekday,
    start_time: slot.start_time.slice(0, 5),
    duration_minutes: slot.duration_minutes,
    capacity: slot.capacity,
    trainer_id: slot.trainer_id ?? "",
    plan_id: slot.plan_id ?? "",
    location: slot.location ?? "",
    notes: slot.notes ?? "",
    is_active: slot.is_active,
  };
}

function emptyForm(): SlotFormValues {
  return {
    title: "",
    modality: "group",
    weekday: 1,
    start_time: "18:00",
    duration_minutes: 60,
    capacity: 8,
    trainer_id: "",
    plan_id: "",
    location: "",
    notes: "",
    is_active: true,
  };
}

function SlotDialog({
  open,
  onOpenChange,
  slot,
  data,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slot: TrainingSlotView | null;
  data: TrainingManagerData;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SlotFormValues>({
    resolver: zodResolver(trainingSlotFormSchema) as Resolver<SlotFormValues>,
    defaultValues: slot ? slotToForm(slot) : emptyForm(),
  });
  const modality = useWatch({ control, name: "modality" });
  const weekday = useWatch({ control, name: "weekday" });
  const trainerId = useWatch({ control, name: "trainer_id" });
  const planId = useWatch({ control, name: "plan_id" });

  async function onSubmit(values: SlotFormValues) {
    setServerError(null);
    const input: TrainingSlotInput & { id?: string } = {
      ...values,
      trainer_id: values.trainer_id || null,
      plan_id: values.plan_id || null,
    };
    const result = await saveTrainingSlotAction(input);
    if (!result.ok) {
      setServerError(result.error.message);
      return;
    }
    toast.success(slot ? "Horario actualizado" : "Turno creado");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{slot ? "Editar turno" : "Nuevo turno"}</DialogTitle>
          <DialogDescription>
            Definí día, horario, duración y cupo máximo. El alumno verá este horario en su agenda.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <Alert variant="destructive" className="text-xs">
              {serverError}
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre del turno" htmlFor="slot_title" error={errors.title?.message}>
              <Input id="slot_title" placeholder="Ej. Funcional grupo A" {...register("title")} />
            </FormField>
            <FormField label="Modalidad" htmlFor="slot_modality" error={errors.modality?.message}>
              <Select
                value={modality}
                onValueChange={(value) => setValue("modality", value as TrainingModality, { shouldDirty: true })}
              >
                <SelectTrigger id="slot_modality">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="group">Grupo reducido</SelectItem>
                  <SelectItem value="personalized">Personalizado</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Día de la semana" htmlFor="slot_weekday" error={errors.weekday?.message}>
              <Select
                value={String(weekday)}
                onValueChange={(value) => setValue("weekday", Number(value), { shouldDirty: true })}
              >
                <SelectTrigger id="slot_weekday">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEKDAY_LABELS.map((label, index) => (
                    <SelectItem key={label} value={String(index)}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Hora de inicio" htmlFor="slot_start" error={errors.start_time?.message}>
              <Input id="slot_start" type="time" {...register("start_time")} />
            </FormField>
            <FormField
              label="Duración (minutos)"
              htmlFor="slot_duration"
              error={errors.duration_minutes?.message}
            >
              <Input id="slot_duration" type="number" min={15} max={240} {...register("duration_minutes", { valueAsNumber: true })} />
            </FormField>
            <FormField label="Cupo máximo" htmlFor="slot_capacity" error={errors.capacity?.message}>
              <Input id="slot_capacity" type="number" min={1} max={100} {...register("capacity", { valueAsNumber: true })} />
            </FormField>
            <FormField label="Entrenador" htmlFor="slot_trainer" error={errors.trainer_id?.message}>
              <Select
                value={trainerId || NONE}
                onValueChange={(value) => setValue("trainer_id", value === NONE ? "" : value, { shouldDirty: true })}
              >
                <SelectTrigger id="slot_trainer">
                  <SelectValue placeholder="Sin entrenador asignado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin entrenador asignado</SelectItem>
                  {data.trainers.map((trainer) => (
                    <SelectItem key={trainer.id} value={trainer.id}>
                      {trainer.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              label="Plan requerido (opcional)"
              htmlFor="slot_plan"
              error={errors.plan_id?.message}
              hint="Si se elige, solo alumnos con ese plan activo pueden reservar"
            >
              <Select
                value={planId || NONE}
                onValueChange={(value) => setValue("plan_id", value === NONE ? "" : value, { shouldDirty: true })}
              >
                <SelectTrigger id="slot_plan">
                  <SelectValue placeholder="Cualquier plan activo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Cualquier plan activo</SelectItem>
                  {data.plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField label="Ubicación / sala" htmlFor="slot_location" error={errors.location?.message}>
            <Input id="slot_location" placeholder="Ej. Sala principal" {...register("location")} />
          </FormField>

          <FormField label="Notas para el alumno" htmlFor="slot_notes" error={errors.notes?.message}>
            <textarea
              id="slot_notes"
              rows={2}
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Ej. Traer mat y botella de agua"
              {...register("notes")}
            />
          </FormField>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-primary" {...register("is_active")} />
            Turno activo y visible para los alumnos
          </label>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {slot ? "Guardar cambios" : "Crear turno"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TrainingManager({ data }: { data: TrainingManagerData }) {
  const router = useRouter();
  const [section, setSection] = useState<"schedules" | "agenda">("schedules");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TrainingSlotView | null>(null);
  const [selectedDate, setSelectedDate] = useState(data.agendaDate);
  const [studentToBook, setStudentToBook] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const slotsByWeekday = useMemo(() => {
    const groups = new Map<number, TrainingSlotView[]>();
    for (const slot of data.slots) {
      const list = groups.get(slot.weekday) ?? [];
      list.push(slot);
      groups.set(slot.weekday, list);
    }
    for (const list of groups.values()) list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    return groups;
  }, [data.slots]);

  const agendaSlots = useMemo(
    () =>
      data.slots
        .filter((slot) => slot.is_active && slot.weekday === weekdayOfDate(selectedDate))
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [data.slots, selectedDate],
  );

  const bookingsBySlot = useMemo(() => {
    const map = new Map<string, TrainingBookingView[]>();
    for (const booking of data.bookings) {
      const list = map.get(booking.slot_id) ?? [];
      list.push(booking);
      map.set(booking.slot_id, list);
    }
    return map;
  }, [data.bookings]);

  function run(id: string, action: () => Promise<{ ok: boolean; error?: { message: string } }>) {
    setBusyId(id);
    startTransition(async () => {
      const result = await action();
      setBusyId(null);
      if (!result.ok) {
        toast.error("No se pudo completar", { description: result.error?.message });
        return;
      }
      toast.success("Turnos actualizados");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
            <CalendarDays className="size-3" />
            Turnos de entrenamiento
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight">Agenda y horarios</h1>
          <p className="text-xs text-muted-foreground">
            Administrá cupos por horario, modalidad y plan; consultá y gestioná las reservas por día.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="size-4" />
          Nuevo turno
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={section === "schedules" ? "default" : "secondary"}
          onClick={() => setSection("schedules")}
        >
          Horarios semanales ({data.slots.length})
        </Button>
        <Button
          size="sm"
          variant={section === "agenda" ? "default" : "secondary"}
          onClick={() => setSection("agenda")}
        >
          Agenda del día
        </Button>
      </div>

      {section === "schedules" ? (
        data.slots.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="Todavía no hay turnos configurados"
            description="Creá tu primer horario con día, hora y cupo máximo para que los alumnos puedan reservar."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {WEEKDAY_LABELS.map((label, index) => {
              const slots = slotsByWeekday.get(index) ?? [];
              if (slots.length === 0) return null;
              return (
                <Card key={label}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">{label}</CardTitle>
                    <CardDescription className="font-mono text-[11px]">
                      {slots.length} turno{slots.length === 1 ? "" : "s"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {slots.map((slot) => (
                      <div
                        key={slot.id}
                        className={cn(
                          "rounded-xl border border-white/[0.07] bg-white/[0.02] p-3",
                          !slot.is_active && "opacity-55",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-sm font-semibold">{slot.title}</p>
                            <p className="inline-flex items-center gap-1 font-mono text-[11px] text-primary">
                              <Clock className="size-3" />
                              {formatSlotTime(slot.start_time.slice(0, 5))} –{" "}
                              {formatSlotTime(slotEndTime(slot.start_time, slot.duration_minutes))}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <Users className="size-3" /> Cupo {slot.capacity}
                              </span>
                              <Badge variant={slot.modality === "personalized" ? "default" : "secondary"}>
                                {slot.modality === "personalized" ? "Personalizado" : "Grupo"}
                              </Badge>
                              {!slot.is_active ? <Badge variant="outline">Pausado</Badge> : null}
                            </div>
                            {(slot.trainer_name || slot.plan_name || slot.location) ? (
                              <p className="text-[11px] text-muted-foreground/80">
                                {[slot.trainer_name, slot.plan_name ? `Plan ${slot.plan_name}` : null, slot.location]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 flex-col gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busyId === slot.id && isPending}
                              onClick={() => {
                                setEditing(slot);
                                setDialogOpen(true);
                              }}
                              aria-label={`Editar ${slot.title}`}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyId === slot.id && isPending}
                              onClick={() =>
                                run(slot.id, () => setTrainingSlotActiveAction(slot.id, !slot.is_active))
                              }
                            >
                              {slot.is_active ? "Pausar" : "Activar"}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {data.dates.map((date) => (
              <Button
                key={date}
                size="sm"
                variant={date === selectedDate ? "default" : "secondary"}
                onClick={() => setSelectedDate(date)}
              >
                {formatBookingDate(date)}
              </Button>
            ))}
            <Input
              type="date"
              aria-label="Otra fecha"
              className="w-40"
              value={selectedDate}
              onChange={(event) => {
                if (event.target.value) setSelectedDate(event.target.value);
              }}
            />
          </div>

          {agendaSlots.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Sin turnos programados para este día"
              description="Creá o activá un horario para este día desde Horarios semanales."
            />
          ) : (
            <div className="space-y-3">
              {agendaSlots.map((slot) => {
                const bookings = bookingsBySlot.get(slot.id) ?? [];
                const activeBookings = bookings.filter((b) => b.status !== "cancelled");
                const full = activeBookings.length >= slot.capacity;
                return (
                  <Card key={slot.id}>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm">{slot.title}</CardTitle>
                          <CardDescription className="font-mono text-[11px] text-primary">
                            {formatSlotTime(slot.start_time.slice(0, 5))} –{" "}
                            {formatSlotTime(slotEndTime(slot.start_time, slot.duration_minutes))} ·{" "}
                            {WEEKDAY_SHORT[slot.weekday]}
                          </CardDescription>
                        </div>
                        <Badge variant={full ? "destructive" : "default"}>
                          {activeBookings.length}/{slot.capacity} reservas
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {activeBookings.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Todavía no hay reservas para este turno.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {activeBookings.map((booking) => (
                            <div
                              key={booking.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                            >
                              <span className="truncate font-medium">
                                {booking.student_name}{" "}
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  · {booking.student_dni}
                                </span>
                              </span>
                              <div className="flex items-center gap-1.5">
                                {booking.status === "attended" ? (
                                  <Badge variant="default">
                                    <Check className="size-3" /> Asistió
                                  </Badge>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busyId === booking.id && isPending}
                                  onClick={() =>
                                    run(booking.id, () =>
                                      setTrainingBookingAttendanceAction(
                                        booking.id,
                                        booking.status !== "attended",
                                      ),
                                    )
                                  }
                                >
                                  {booking.status === "attended" ? "Desmarcar" : "Asistió"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === booking.id && isPending}
                                  onClick={() =>
                                    run(booking.id, () =>
                                      cancelTrainingBookingAction({ bookingId: booking.id }),
                                    )
                                  }
                                  aria-label={`Cancelar reserva de ${booking.student_name}`}
                                >
                                  <X className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {!full ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                          <Select
                            value={studentToBook[slot.id] ?? NONE}
                            onValueChange={(value) =>
                              setStudentToBook((prev) => ({ ...prev, [slot.id]: value }))
                            }
                          >
                            <SelectTrigger className="w-56" aria-label="Alumno a reservar">
                              <SelectValue placeholder="Seleccionar alumno" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>Seleccionar alumno</SelectItem>
                              {data.students.map((student) => (
                                <SelectItem key={student.id} value={student.id}>
                                  {student.name} · {student.dni}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={
                              !studentToBook[slot.id] ||
                              studentToBook[slot.id] === NONE ||
                              (busyId === slot.id && isPending)
                            }
                            onClick={() =>
                              run(slot.id, () =>
                                bookTrainingSlotAction({
                                  slotId: slot.id,
                                  bookingDate: selectedDate,
                                  studentId: studentToBook[slot.id],
                                }),
                              )
                            }
                          >
                            {busyId === slot.id && isPending ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="size-3.5" />
                            )}
                            Reservar alumno
                          </Button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">Cupo completo para esta fecha.</p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {dialogOpen ? (
        <SlotDialog
          key={editing?.id ?? "new"}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          slot={editing}
          data={data}
        />
      ) : null}
    </div>
  );
}
