import { z } from "zod";
import { dateStringSchema, uuidSchema } from "@/lib/validation/common";

export const offlineSetSchema = z.object({
  set_number: z.number().int().min(1).max(50),
  reps_done: z.number().int().min(0).max(1000).nullable(),
  weight: z.number().min(0).max(2000).nullable(),
  rpe: z.number().int().min(1).max(10).nullable(),
  rest_seconds: z.number().int().min(0).max(3600).nullable(),
  completed: z.boolean(),
  completed_at: z.string().nullable(),
  updated_at_client: z.string(),
});

export const offlineExerciseSchema = z
  .object({
    position: z.number().int().min(1).max(100),
    exercise_id: uuidSchema,
    routine_exercise_id: uuidSchema.nullable(),
    notes: z.string().trim().max(500).nullable(),
    sets: z.array(offlineSetSchema).min(1).max(50),
  })
  .superRefine((exercise, ctx) => {
    const seen = new Set<number>();
    exercise.sets.forEach((set, index) => {
      if (seen.has(set.set_number)) {
        ctx.addIssue({
          code: "custom",
          path: ["sets", index, "set_number"],
          message: "Número de serie duplicado",
        });
      }
      seen.add(set.set_number);
    });
  });

export const offlineWorkoutSchema = z
  .object({
    client_uuid: uuidSchema,
    routine_id: uuidSchema.nullable(),
    routine_version: z.number().int().min(1).nullable(),
    status: z.enum(["in_progress", "completed", "abandoned"]),
    started_at: z.string(),
    finished_at: z.string().nullable(),
    notes: z.string().trim().max(1000).nullable(),
    device_id: z.string().trim().min(1).max(120).nullable(),
    exercises: z.array(offlineExerciseSchema).max(100),
  })
  .superRefine((workout, ctx) => {
    const seen = new Set<number>();
    workout.exercises.forEach((exercise, index) => {
      if (seen.has(exercise.position)) {
        ctx.addIssue({
          code: "custom",
          path: ["exercises", index, "position"],
          message: "Posición de ejercicio duplicada",
        });
      }
      seen.add(exercise.position);
    });
    if (workout.finished_at && Date.parse(workout.finished_at) < Date.parse(workout.started_at)) {
      ctx.addIssue({
        code: "custom",
        path: ["finished_at"],
        message: "La hora de fin no puede ser anterior al inicio",
      });
    }
  });

export type OfflineSet = z.infer<typeof offlineSetSchema>;
export type OfflineExercise = z.infer<typeof offlineExerciseSchema>;
export type OfflineWorkout = z.infer<typeof offlineWorkoutSchema>;

export const measurementSchema = z
  .object({
    measured_at: dateStringSchema,
    weight: z.number().positive().max(500).nullable(),
    height_cm: z.number().positive().max(300).nullable(),
    body_fat_pct: z.number().min(0).max(100).nullable(),
    waist_cm: z.number().positive().max(300).nullable(),
    notes: z.string().trim().max(500).nullable(),
  })
  .refine(
    (value) =>
      value.weight !== null ||
      value.height_cm !== null ||
      value.body_fat_pct !== null ||
      value.waist_cm !== null,
    { error: "Ingresá al menos una medición" },
  );

export type MeasurementInput = z.infer<typeof measurementSchema>;
