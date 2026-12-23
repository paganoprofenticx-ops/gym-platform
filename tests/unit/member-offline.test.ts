import { describe, expect, it } from "vitest";
import { deterministicUuid, workoutExerciseId, workoutSetClientId } from "@/lib/offline/ids";
import { offlineWorkoutSchema, measurementSchema } from "@/lib/validation/member";

const UUID_V4 = "11111111-1111-4111-8111-111111111111";
const UUID_V4_B = "22222222-2222-4222-8222-222222222222";

function validWorkout() {
  return {
    client_uuid: UUID_V4,
    routine_id: null,
    routine_version: null,
    status: "completed" as const,
    started_at: "2026-12-23T10:00:00.000Z",
    finished_at: "2026-12-23T11:00:00.000Z",
    notes: null,
    device_id: null,
    exercises: [
      {
        position: 1,
        exercise_id: UUID_V4_B,
        routine_exercise_id: null,
        notes: null,
        sets: [
          {
            set_number: 1,
            reps_done: 10,
            weight: 40,
            rpe: 8,
            rest_seconds: 90,
            completed: true,
            completed_at: "2026-12-23T10:05:00.000Z",
            updated_at_client: "2026-12-23T10:05:00.000Z",
          },
        ],
      },
    ],
  };
}

describe("ids offline determinísticos", () => {
  it("devuelve UUIDs válidos, estables y distintos por semilla", () => {
    const first = deterministicUuid("semilla-a");
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(deterministicUuid("semilla-a")).toBe(first);
    expect(deterministicUuid("semilla-b")).not.toBe(first);
  });

  it("distingue posiciones y números de serie", () => {
    expect(workoutExerciseId(UUID_V4, 1)).not.toBe(workoutExerciseId(UUID_V4, 2));
    expect(workoutSetClientId(UUID_V4, 1, 1)).not.toBe(workoutSetClientId(UUID_V4, 1, 2));
    expect(workoutSetClientId(UUID_V4, 1, 1)).not.toBe(workoutSetClientId(UUID_V4, 2, 1));
  });
});

describe("validación de entrenamientos offline", () => {
  it("acepta un payload válido", () => {
    expect(offlineWorkoutSchema.safeParse(validWorkout()).success).toBe(true);
  });

  it("rechaza posiciones o series duplicadas", () => {
    const duplicatePosition = validWorkout();
    duplicatePosition.exercises.push({ ...duplicatePosition.exercises[0]! });
    expect(offlineWorkoutSchema.safeParse(duplicatePosition).success).toBe(false);

    const duplicateSet = validWorkout();
    duplicateSet.exercises[0]!.sets.push({ ...duplicateSet.exercises[0]!.sets[0]! });
    expect(offlineWorkoutSchema.safeParse(duplicateSet).success).toBe(false);
  });

  it("rechaza fin anterior al inicio y RPE fuera de rango", () => {
    const badFinish = validWorkout();
    badFinish.finished_at = "2026-12-23T09:00:00.000Z";
    expect(offlineWorkoutSchema.safeParse(badFinish).success).toBe(false);

    const badRpe = validWorkout();
    badRpe.exercises[0]!.sets[0]!.rpe = 11;
    expect(offlineWorkoutSchema.safeParse(badRpe).success).toBe(false);
  });
});

describe("validación de mediciones", () => {
  it("exige al menos una medición", () => {
    expect(
      measurementSchema.safeParse({
        measured_at: "2026-12-23",
        weight: null,
        height_cm: null,
        body_fat_pct: null,
        waist_cm: null,
        notes: "solo notas",
      }).success,
    ).toBe(false);
  });

  it("acepta peso válido", () => {
    expect(
      measurementSchema.safeParse({
        measured_at: "2026-12-23",
        weight: 75.4,
        height_cm: null,
        body_fat_pct: null,
        waist_cm: null,
        notes: null,
      }).success,
    ).toBe(true);
  });
});
