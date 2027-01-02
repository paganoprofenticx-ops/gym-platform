import { z } from "zod";
import { dateStringSchema, emailSchema, phoneSchema, uuidSchema } from "@/lib/validation/common";

const entityStatusSchema = z.enum(["active", "inactive", "suspended"]);
const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();

export const studentSchema = z.object({
  first_name: z.string().trim().min(2, "Ingresá el nombre").max(80),
  last_name: z.string().trim().min(2, "Ingresá el apellido").max(80),
  dni: z.string().trim().min(6, "Ingresá un DNI válido").max(20),
  birth_date: dateStringSchema.optional().nullable().or(z.literal("")),
  phone: phoneSchema,
  email: z.union([emailSchema, z.literal("")]).optional().nullable(),
  address: optionalText(250),
  trainer_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  user_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  status: entityStatusSchema.default("active"),
  notes: optionalText(2000),
});

export type StudentInput = z.infer<typeof studentSchema>;

export const trainerSchema = z.object({
  first_name: z.string().trim().min(2, "Ingresá el nombre").max(80),
  last_name: z.string().trim().min(2, "Ingresá el apellido").max(80),
  dni: optionalText(20),
  phone: phoneSchema,
  email: z.union([emailSchema, z.literal("")]).optional().nullable(),
  specialties: z.array(z.string().trim().min(1).max(50)).max(10),
  bio: optionalText(1000),
  user_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  status: entityStatusSchema.default("active"),
  hired_at: dateStringSchema.optional().nullable(),
});

export type TrainerInput = z.infer<typeof trainerSchema>;

export const exerciseCategorySchema = z.object({
  name: z.string().trim().min(2, "Ingresá un nombre").max(60),
  icon: optionalText(40),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
});

export type ExerciseCategoryInput = z.infer<typeof exerciseCategorySchema>;

export const exerciseSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre del ejercicio").max(120),
  description: optionalText(1500),
  category_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  primary_muscle: z.string().trim().min(2, "Indicá el grupo muscular principal").max(60),
  secondary_muscles: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  exercise_type: z.enum(["strength", "cardio", "mobility", "bodyweight", "functional"]),
  equipment: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  media_path: optionalText(500),
  media_type: z.enum(["image", "video"]).optional().nullable(),
  technical_cues: optionalText(2000),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  is_active: z.boolean().default(true),
});

export const exerciseSchemaStrict = exerciseSchema.refine(
  (value) => !value.media_path || Boolean(value.media_type),
  { path: ["media_type"], error: "Indicá si el archivo es imagen o video" },
);

/**
 * Esquema del formulario: conserva los campos de texto separados por comas y
 * usa "" para «sin archivo» (la action lo convierte a null). No debe reutilizar
 * `exerciseSchema` porque zodResolver entrega el resultado parseado y descartaría
 * `secondary_muscles_text` y `equipment_text`.
 */
export const exerciseFormSchema = z
  .object({
    name: z.string().trim().min(2, "Ingresá el nombre del ejercicio").max(120),
    description: z.string().trim().max(1500),
    category_id: z.union([uuidSchema, z.literal("")]),
    primary_muscle: z.string().trim().min(2, "Indicá el grupo muscular principal").max(60),
    secondary_muscles_text: z.string().trim(),
    exercise_type: z.enum(["strength", "cardio", "mobility", "bodyweight", "functional"]),
    equipment_text: z.string().trim(),
    media_path: z.string().trim().max(500),
    media_type: z.union([z.enum(["image", "video"]), z.literal("")]),
    technical_cues: z.string().trim().max(2000),
    difficulty: z.enum(["beginner", "intermediate", "advanced"]),
    is_active: z.boolean(),
  })
  .refine((value) => !value.media_path || Boolean(value.media_type), {
    path: ["media_type"],
    error: "Indicá si el archivo es imagen o video",
  });

export type ExerciseFormInput = z.infer<typeof exerciseFormSchema>;

export type ExerciseInput = z.infer<typeof exerciseSchema>;

/** La ruta de media debe pertenecer al bucket privado del gimnasio activo. */
export function isValidExerciseMediaPath(gymId: string, path: string): boolean {
  const prefix = `${gymId}/exercises/`;
  if (!path.startsWith(prefix)) return false;
  const filename = path.slice(prefix.length);
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(filename) && !filename.includes("..");
}

export function isValidPublicExerciseMediaPath(path: string): boolean {
  const prefix = "/imagenes/";
  if (!path.startsWith(prefix)) return false;
  const filename = path.slice(prefix.length);
  if (!/^(?:[A-Za-z0-9._-]|%[A-Fa-f0-9]{2})+\.gif$/i.test(filename)) return false;

  try {
    const decodedFilename = decodeURIComponent(filename);
    return !decodedFilename.includes("/") &&
      !decodedFilename.includes("\\") &&
      !decodedFilename.includes("..");
  } catch {
    return false;
  }
}

export const EXERCISE_MEDIA_MAX_BYTES = 20 * 1024 * 1024;
export const EXERCISE_MEDIA_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
} as const;

export type ExerciseMediaMime = keyof typeof EXERCISE_MEDIA_MIME_TYPES;

export const routineExerciseSchema = z.object({
  id: z.string().optional(),
  exercise_id: uuidSchema,
  position: z.number().int().positive(),
  sets: z.number().int().min(1).max(20),
  reps_target: z.string().trim().max(40).optional().nullable(),
  weight_target: z.number().min(0).max(1000).optional().nullable(),
  rest_seconds: z.number().int().min(0).max(900),
  execution_type: z.enum(["normal", "superset", "drop_set", "timed", "circuit"]).default("normal"),
  superset_group: z.union([uuidSchema, z.literal("")]).optional().nullable(),
  notes: optionalText(500),
});

export const routineDaySchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Nombre del día requerido").max(80),
  day_order: z.number().int().positive(),
  weekday: z.number().int().min(1).max(7).optional().nullable(),
  muscle_focus: optionalText(80),
  exercises: z.array(routineExerciseSchema).max(60),
});

export const routineSchema = z
  .object({
    student_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
    name: z.string().trim().min(2, "Ingresá un nombre").max(120),
    goal: optionalText(500),
    split_type: z.enum(["by_days", "by_muscle_groups", "full_body", "push_pull_legs", "custom"]),
    start_date: z.union([dateStringSchema, z.literal("")]).optional().nullable(),
    end_date: z.union([dateStringSchema, z.literal("")]).optional().nullable(),
    is_template: z.boolean().default(false),
    notes: optionalText(2000),
    days: z.array(routineDaySchema).min(1, "Agregá al menos un día").max(14),
  })
  .refine(
    (value) =>
      !value.start_date || !value.end_date || value.end_date >= value.start_date,
    { path: ["end_date"], error: "La fecha de fin no puede ser anterior al inicio" },
  )
  .refine((value) => !value.is_template || !value.student_id, {
    path: ["student_id"],
    error: "Una plantilla no puede estar vinculada a un alumno",
  });

export type RoutineInput = z.infer<typeof routineSchema>;

const RESERVED_GYM_SLUGS = new Set([
  "admin", "api", "app", "auth", "cdn", "dashboard", "ftp", "help",
  "login", "mail", "panel", "smtp", "static", "status", "superadmin", "www",
]);

export const gymSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre del gimnasio").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usá minúsculas, números y guiones")
    .refine(
      (slug) => !RESERVED_GYM_SLUGS.has(slug),
      "Ese slug está reservado para la plataforma",
    ),
  branding: z.object({
    primaryColor: z.string().regex(/^#[\da-f]{6}$/i, "Ingresá un color hexadecimal válido"),
    secondaryColor: z.string().regex(/^#[\da-f]{6}$/i, "Ingresá un color hexadecimal válido"),
    backgroundColor: z.string().regex(/^#[\da-f]{6}$/i, "Ingresá un color hexadecimal válido"),
    welcomeMessage: z.string().trim().max(160, "El mensaje no puede superar 160 caracteres"),
  }).optional(),
});

export type GymInput = z.infer<typeof gymSchema>;

export const gymUpdateSchema = gymSchema.extend({
  logo_path: z.string().trim().max(120).nullable(),
});

export type GymUpdateInput = z.infer<typeof gymUpdateSchema>;

export const GYM_LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const GYM_LOGO_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type GymLogoMime = keyof typeof GYM_LOGO_MIME_TYPES;

export function isValidGymLogoPath(gymId: string, path: string): boolean {
  const prefix = `${gymId}/logo-`;
  if (!path.startsWith(prefix)) return false;
  return /^logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/.test(
    path.slice(gymId.length + 1),
  );
}
