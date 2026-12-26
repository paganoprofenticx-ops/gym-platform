import { z } from "zod";
import { dateStringSchema, uuidSchema } from "@/lib/validation/common";

export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Lunes", short: "Lun" },
  { value: 2, label: "Martes", short: "Mar" },
  { value: 3, label: "Miércoles", short: "Mié" },
  { value: 4, label: "Jueves", short: "Jue" },
  { value: 5, label: "Viernes", short: "Vie" },
  { value: 6, label: "Sábado", short: "Sáb" },
  { value: 7, label: "Domingo", short: "Dom" },
] as const;

export function weekdayLabel(weekday: number): string {
  return WEEKDAY_OPTIONS.find((w) => w.value === weekday)?.label ?? "Día";
}

export const trainingSlotSchema = z.object({
  id: uuidSchema.optional(),
  title: z.string().trim().min(2, "Ingresá un nombre para el turno").max(100),
  modality: z.enum(["personalized", "group"]).default("group"),
  weekday: z.coerce.number().int().min(1).max(7),
  start_time: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Ingresá un horario válido (HH:MM)"),
  duration_minutes: z.coerce.number().int().min(15, "Mínimo 15 min").max(240, "Máximo 240 min"),
  capacity: z.coerce.number().int().min(1, "Cupo mínimo 1").max(100, "Cupo máximo 100"),
  trainer_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  plan_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  location: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  is_active: z.boolean().default(true),
});

export type TrainingSlotInput = z.infer<typeof trainingSlotSchema>;

export const bookingRequestSchema = z.object({
  slotId: uuidSchema,
  bookingDate: dateStringSchema,
  studentId: uuidSchema.optional(),
});

export type BookingRequestInput = z.infer<typeof bookingRequestSchema>;
