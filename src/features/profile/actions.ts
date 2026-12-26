"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { myProfileSchema, type MyProfileInput } from "@/lib/validation/profile";

function nullable(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function updateMyProfileAction(input: MyProfileInput): Promise<ActionResult> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para continuar");

    const parsed = myProfileSchema.parse(input);
    const supabase = await createClient();
    const fullName = `${parsed.first_name} ${parsed.last_name}`.trim();
    const phone = nullable(parsed.phone);
    const address = nullable(parsed.address);

    const { error: profileError } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone })
      .eq("id", context.userId);
    if (profileError) throw profileError;

    // Actualiza la ficha del alumno si existe (solo sus propios campos de contacto).
    if (context.role === "student") {
      const { error: studentError } = await supabase
        .from("students")
        .update({
          first_name: parsed.first_name,
          last_name: parsed.last_name,
          phone,
          address,
        })
        .eq("user_id", context.userId)
        .eq("gym_id", context.gymId);
      if (studentError) throw studentError;
    }

    // Actualiza la ficha del entrenador si existe para este usuario.
    const { error: trainerError } = await supabase
      .from("trainers")
      .update({
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        phone,
      })
      .eq("user_id", context.userId)
      .eq("gym_id", context.gymId);
    if (trainerError) throw trainerError;

    revalidatePath("/mi");
    revalidatePath("/panel");
    revalidatePath("/usuarios");
    revalidatePath("/alumnos");
    revalidatePath("/entrenadores");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
