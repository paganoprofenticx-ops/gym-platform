import { describe, expect, it } from "vitest";
import {
  exerciseCategorySchema,
  exerciseFormSchema,
  exerciseSchemaStrict,
  gymSchema,
  gymUpdateSchema,
  isValidGymLogoPath,
  routineSchema,
  studentSchema,
  trainerSchema,
} from "@/lib/validation/gym";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("validación de módulos del panel", () => {
  it("valida ficha de alumno y rechaza DNI corto o correo inválido", () => {
    const base = {
      first_name: "Ana",
      last_name: "Pérez",
      dni: "32123456",
      phone: "+54 9 11 5555-1234",
      status: "active" as const,
    };
    expect(studentSchema.safeParse(base).success).toBe(true);
    expect(studentSchema.safeParse({ ...base, dni: "123" }).success).toBe(false);
    expect(studentSchema.safeParse({ ...base, email: "no-es-email" }).success).toBe(false);
    expect(studentSchema.safeParse({ ...base, trainer_id: UUID, user_id: "" }).success).toBe(true);
    expect(studentSchema.safeParse({ ...base, trainer_id: "invalido" }).success).toBe(false);
  });

  it("valida entrenador y normaliza especialidades", () => {
    const base = {
      first_name: "Luis",
      last_name: "Gómez",
      phone: "1135551234",
      specialties: ["Fuerza", "Hipertrofia"],
    };
    const parsed = trainerSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.status).toBe("active");
      expect(parsed.data.specialties).toEqual(["Fuerza", "Hipertrofia"]);
    }
    expect(trainerSchema.safeParse({ ...base, specialties: [] }).success).toBe(true);
    expect(trainerSchema.safeParse({ ...base, specialties: Array(11).fill("A") }).success).toBe(false);
  });

  it("valida categorías y ejercicios con consistencia de media", () => {
    expect(exerciseCategorySchema.safeParse({ name: "Pecho", sort_order: "3" }).success).toBe(true);
    expect(exerciseCategorySchema.safeParse({ name: "A" }).success).toBe(false);

    const exercise = {
      name: "Press banca",
      primary_muscle: "Pecho",
      exercise_type: "strength" as const,
    };
    expect(exerciseSchemaStrict.safeParse(exercise).success).toBe(true);
    expect(exerciseSchemaStrict.safeParse({ ...exercise, media_path: "a.png" }).success).toBe(false);
    expect(
      exerciseSchemaStrict.safeParse({ ...exercise, media_path: "a.png", media_type: "image" }).success,
    ).toBe(true);
  });

  it("permite crear un ejercicio sin imagen ni video desde el formulario", () => {
    const formValues = {
      name: "Sentadilla",
      description: "",
      category_id: "",
      primary_muscle: "Piernas",
      secondary_muscles_text: "",
      exercise_type: "strength",
      equipment_text: "",
      media_path: "",
      media_type: "",
      technical_cues: "",
      difficulty: "beginner",
      is_active: true,
    };
    const parsed = exerciseFormSchema.safeParse(formValues);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.media_type).toBe("");
      expect(parsed.data.media_path).toBe("");
      // zodResolver entrega estos campos al onSubmit, que hace .split(",")
      expect(parsed.data.secondary_muscles_text).toBe("");
      expect(parsed.data.equipment_text).toBe("");
    }
    expect(exerciseFormSchema.safeParse({ ...formValues, media_path: "a.jpg" }).success).toBe(false);
    expect(
      exerciseFormSchema.safeParse({ ...formValues, media_path: "a.jpg", media_type: "image" }).success,
    ).toBe(true);
  });

  it("valida gimnasios: nombre y slug", () => {
    expect(gymSchema.safeParse({ name: "KINETIC", slug: "KINETIC Center" }).success).toBe(false);
    expect(gymSchema.safeParse({ name: "KINETIC", slug: "kinetic-center" }).success).toBe(true);
    expect(gymSchema.safeParse({ name: "K", slug: "kinetic" }).success).toBe(false);
  });

  it("valida la ruta del logo para el gimnasio correspondiente", () => {
    const logoPath = `${UUID}/logo-22222222-2222-4222-8222-222222222222.webp`;
    expect(isValidGymLogoPath(UUID, logoPath)).toBe(true);
    expect(isValidGymLogoPath("33333333-3333-4333-8333-333333333333", logoPath)).toBe(false);
    expect(isValidGymLogoPath(UUID, `${UUID}/logo-unsafe.svg`)).toBe(false);
    expect(gymUpdateSchema.safeParse({ name: "KINETIC", slug: "kinetic", logo_path: null }).success).toBe(true);
  });

  it("valida rutinas: día mínimo, fechas, plantillas y ejercicios", () => {
    const day = {
      name: "Día A",
      day_order: 1,
      exercises: [
        {
          exercise_id: UUID,
          position: 1,
          sets: 3,
          reps_target: "8-12",
          rest_seconds: 90,
        },
      ],
    };
    const base = { name: "Rutina A", split_type: "by_days" as const, days: [day] };
    expect(routineSchema.safeParse(base).success).toBe(true);
    expect(routineSchema.safeParse({ ...base, days: [] }).success).toBe(false);
    expect(
      routineSchema.safeParse({
        ...base,
        start_date: "2026-05-10",
        end_date: "2026-05-01",
      }).success,
    ).toBe(false);
    expect(routineSchema.safeParse({ ...base, is_template: true, student_id: UUID }).success).toBe(false);
    expect(
      routineSchema.safeParse({
        ...base,
        days: [{ ...day, exercises: [{ ...day.exercises[0], sets: 0 }] }],
      }).success,
    ).toBe(false);
  });
});
