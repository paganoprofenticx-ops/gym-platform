"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import {
  exerciseSchemaStrict,
  exerciseCategorySchema,
  EXERCISE_MEDIA_MAX_BYTES,
  EXERCISE_MEDIA_MIME_TYPES,
  isValidExerciseMediaPath,
  type ExerciseMediaMime,
} from "@/lib/validation/gym";
import { uuidSchema } from "@/lib/validation/common";
import type { ExerciseInput, ExerciseCategoryInput } from "@/lib/validation/gym";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_EXERCISES,
  normalizeCatalogName,
} from "@/lib/catalog/exercise-catalog";

function nullable(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function saveCategoryAction(
  input: ExerciseCategoryInput & { id?: string },
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("exercises:write");
    const parsed = exerciseCategorySchema.parse(input);
    const supabase = await createClient();
    const row = {
      name: parsed.name,
      slug: slugify(parsed.name),
      icon: nullable(parsed.icon),
      sort_order: parsed.sort_order,
    };
    if (!row.slug) throw new AppError("VALIDATION_ERROR", "El nombre debe incluir letras o números");

    if (input.id) {
      const id = uuidSchema.parse(input.id);
      const { data, error } = await supabase
        .from("exercise_categories")
        .update(row)
        .eq("id", id)
        .eq("gym_id", context.gymId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (data) {
        revalidatePath("/ejercicios");
        return success({ id: data.id });
      }
      // Categoría base (gym_id null) u otra no editable: se crea una copia para este gym.
      const { data: source } = await supabase
        .from("exercise_categories")
        .select("id, gym_id")
        .eq("id", id)
        .is("gym_id", null)
        .maybeSingle();
      if (!source) throw new AppError("NOT_FOUND", "No se encontró la categoría");
      const { data: inserted, error: insertError } = await supabase
        .from("exercise_categories")
        .insert({ ...row, gym_id: context.gymId })
        .select("id")
        .single();
      if (insertError) throw insertError;
      revalidatePath("/ejercicios");
      return success({ id: inserted.id });
    }

    const { data, error } = await supabase
      .from("exercise_categories")
      .insert({ ...row, gym_id: context.gymId })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/ejercicios");
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("exercises:write");
    const categoryId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("exercise_categories")
      .delete()
      .eq("id", categoryId)
      .eq("gym_id", context.gymId);
    if (error) throw error;
    revalidatePath("/ejercicios");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function saveExerciseAction(
  input: ExerciseInput & { id?: string },
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("exercises:write");
    const parsed = exerciseSchemaStrict.parse(input);
    if (parsed.media_path && !isValidExerciseMediaPath(context.gymId, parsed.media_path)) {
      throw new AppError("VALIDATION_ERROR", "La ruta de media no pertenece a este gimnasio");
    }
    const supabase = await createClient();

    if (parsed.category_id) {
      const { data: category } = await supabase
        .from("exercise_categories")
        .select("id")
        .eq("id", parsed.category_id)
        .or(`gym_id.is.null,gym_id.eq.${context.gymId}`)
        .maybeSingle();
      if (!category) throw new AppError("VALIDATION_ERROR", "La categoría seleccionada no está disponible");
    }

    const row = {
      name: parsed.name,
      description: nullable(parsed.description),
      category_id: nullable(parsed.category_id),
      primary_muscle: parsed.primary_muscle,
      secondary_muscles: parsed.secondary_muscles,
      exercise_type: parsed.exercise_type,
      equipment: parsed.equipment,
      media_path: nullable(parsed.media_path),
      media_type: parsed.media_type ?? null,
      technical_cues: nullable(parsed.technical_cues),
      difficulty: parsed.difficulty,
      is_active: parsed.is_active,
    };

    if (input.id) {
      const id = uuidSchema.parse(input.id);
      const { data, error } = await supabase
        .from("exercises")
        .update(row)
        .eq("id", id)
        .eq("gym_id", context.gymId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (data) {
        revalidatePath("/ejercicios");
        return success({ id: data.id });
      }
      // Compatibilidad: si llegara un ejercicio no editable, no se pisa; se informa.
      throw new AppError("NOT_FOUND", "No se encontró el ejercicio en tu gimnasio");
    }

    const { data, error } = await supabase
      .from("exercises")
      .insert({ ...row, gym_id: context.gymId, created_by: context.userId })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/ejercicios");
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

/**
 * Genera una URL firmada de subida para `exercise-media`. La subida se hace
 * directo a Storage con el token, sin depender de las cookies del navegador;
 * los permisos y el tamaño se validan acá con la sesión del servidor.
 */
export async function createExerciseMediaUploadUrlAction(input: {
  mimeType: string;
  sizeBytes: number;
}): Promise<ActionResult<{ path: string; token: string }>> {
  try {
    const context = await requireActionPermission("exercises:write");
    const extension = EXERCISE_MEDIA_MIME_TYPES[input.mimeType as ExerciseMediaMime];
    if (!extension) {
      throw new AppError("VALIDATION_ERROR", "Formato no admitido. Usá JPG, PNG, GIF, WebP, MP4 o WebM.");
    }
    if (input.sizeBytes <= 0 || input.sizeBytes > EXERCISE_MEDIA_MAX_BYTES) {
      throw new AppError("VALIDATION_ERROR", "El archivo supera el límite de 20 MB o está vacío.");
    }

    const path = `${context.gymId}/exercises/${crypto.randomUUID()}.${extension}`;
    if (!isValidExerciseMediaPath(context.gymId, path)) {
      throw new AppError("VALIDATION_ERROR", "Ruta de archivo inválida");
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .storage
      .from("exercise-media")
      .createSignedUploadUrl(path);
    if (error) {
      throw new AppError("STORAGE_ERROR", `No se autorizó la subida: ${error.message}`);
    }
    return success({ path, token: data.token });
  } catch (error) {
    return failure(error);
  }
}

/** Devuelve una URL firmada temporal para ver media privada del gimnasio activo. */
export async function getExerciseMediaUrlAction(
  mediaPath: string,
): Promise<ActionResult<{ url: string }>> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para ver este archivo");
    if (!isValidExerciseMediaPath(context.gymId, mediaPath)) {
      throw new AppError("FORBIDDEN", "El archivo no pertenece a este gimnasio");
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .storage
      .from("exercise-media")
      .createSignedUrl(mediaPath, 3600);
    if (error) throw error;
    return success({ url: data.signedUrl });
  } catch (error) {
    return failure(error);
  }
}

export async function seedExerciseCatalogAction(): Promise<ActionResult<{ categories: number; exercises: number }>> {
  try {
    const context = await requireActionPermission("exercises:write");
    const supabase = await createClient();

    const [{ data: existingCategories, error: catErr }, { data: existingExercises, error: exErr }] =
      await Promise.all([
        supabase.from("exercise_categories").select("id, name, slug").eq("gym_id", context.gymId),
        supabase.from("exercises").select("name").eq("gym_id", context.gymId),
      ]);
    if (catErr) throw catErr;
    if (exErr) throw exErr;

    const categoriesByKey = new Map<string, string>();
    for (const category of existingCategories ?? []) {
      categoriesByKey.set(normalizeCatalogName(category.name), category.id);
      categoriesByKey.set(category.slug, category.id);
    }

    const toCreate = DEFAULT_CATEGORIES.filter((category) => {
      const key = normalizeCatalogName(category.name);
      return !categoriesByKey.has(key) && !categoriesByKey.has(category.slug);
    });
    if (toCreate.length) {
      const { data: inserted, error } = await supabase
        .from("exercise_categories")
        .insert(
          toCreate.map((category) => ({
            gym_id: context.gymId,
            name: category.name,
            slug: category.slug,
            icon: category.icon,
            sort_order: category.sort_order,
          })),
        )
        .select("id, name, slug");
      if (error) throw error;
      for (const category of inserted ?? []) {
        categoriesByKey.set(normalizeCatalogName(category.name), category.id);
        categoriesByKey.set(category.slug, category.id);
      }
    }

    const existingNames = new Set((existingExercises ?? []).map((e) => normalizeCatalogName(e.name)));
    const exercisesToCreate = DEFAULT_EXERCISES.filter((exercise) => !existingNames.has(normalizeCatalogName(exercise.name))).map(
      (exercise) => ({
        gym_id: context.gymId,
        created_by: context.userId,
        category_id: categoriesByKey.get(exercise.category_slug) ?? null,
        name: exercise.name,
        description: null,
        primary_muscle: exercise.primary_muscle,
        secondary_muscles: exercise.secondary_muscles,
        exercise_type: exercise.exercise_type,
        equipment: exercise.equipment,
        media_path: null,
        media_type: null,
        technical_cues: exercise.technical_cues ?? null,
        difficulty: exercise.difficulty,
        is_active: true,
      }),
    );

    if (exercisesToCreate.length) {
      const { error } = await supabase.from("exercises").insert(exercisesToCreate);
      if (error) throw error;
    }

    revalidatePath("/ejercicios");
    revalidatePath("/rutinas");
    return success({ categories: toCreate.length, exercises: exercisesToCreate.length });
  } catch (error) {
    return failure(error);
  }
}

export async function deleteExerciseAction(id: string): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("exercises:write");
    const exerciseId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("exercises")
      .delete()
      .eq("id", exerciseId)
      .eq("gym_id", context.gymId);
    if (error) {
      if (error.code === "23503") {
        throw new AppError("CONFLICT", "El ejercicio está usado en rutinas; desactivalo en lugar de eliminarlo");
      }
      throw error;
    }
    revalidatePath("/ejercicios");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
