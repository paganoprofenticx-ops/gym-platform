import { z } from "zod";
import { dateStringSchema, uuidSchema } from "@/lib/validation/common";

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `No puede superar ${max} caracteres`)
    .optional()
    .nullable()
    .transform((value) => (value && value.trim().length > 0 ? value.trim() : null));

export const trainingSlotSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "El nombre del turno debe tener al menos 2 caracteres")
    .max(80, "El nombre es demasiado largo"),
  modality: z.enum(["personalized", "group"]),
  weekday: z.number().int().min(0, "Día inválido").max(6, "Día inválido"),
  start_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ingresá una hora válida (HH:MM)"),
  duration_minutes: z
    .number()
    .int("La duración debe ser un número entero")
    .min(15, "La duración mínima es de 15 minutos")
    .max(240, "La duración máxima es de 4 horas"),
  capacity: z
    .number()
    .int("El cupo debe ser un número entero")
    .min(1, "El cupo mínimo es 1 persona")
    .max(100, "El cupo máximo es 100 personas"),
  trainer_id: uuidSchema.optional().nullable(),
  plan_id: uuidSchema.optional().nullable(),
  location: nullableText(80),
  notes: nullableText(300),
  is_active: z.boolean().default(true),
});

export type TrainingSlotInput = z.infer<typeof trainingSlotSchema>;

/** Variante para el formulario: los selects usan "" para "sin asignar". */
export const trainingSlotFormSchema = trainingSlotSchema
  .omit({ trainer_id: true, plan_id: true })
  .extend({
    trainer_id: z.union([uuidSchema, z.literal("")]),
    plan_id: z.union([uuidSchema, z.literal("")]),
  });

export const saveTrainingSlotSchema = trainingSlotSchema.extend({
  id: uuidSchema.optional(),
});

export const bookTrainingSlotSchema = z.object({
  slotId: uuidSchema,
  bookingDate: dateStringSchema,
  studentId: uuidSchema.optional(),
});

export const cancelTrainingBookingSchema = z.object({
  bookingId: uuidSchema,
});
