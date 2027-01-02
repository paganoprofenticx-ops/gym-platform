"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logSystemAudit } from "@/lib/audit";
import { requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation/common";
import { createGymOwnerSchema, type CreateGymOwnerInput } from "@/lib/validation/auth";
import {
  gymSchema,
  gymUpdateSchema,
  isValidGymLogoPath,
  type GymInput,
  type GymUpdateInput,
} from "@/lib/validation/gym";
import { getGymBranding, isJsonObject } from "@/lib/tenancy/branding";
import { getCurrentHostname } from "@/lib/tenancy/server";
import { getHostContext } from "@/lib/tenancy/host";

/** Crea un gimnasio y registra al super_admin actual como dueño de plataforma. */
export async function createGymAction(input: GymInput): Promise<ActionResult<string>> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const parsed = gymSchema.parse(input);
    const admin = createAdminClient();

    const { data: gym, error } = await admin
      .from("gyms")
      .insert({
        name: parsed.name,
        slug: parsed.slug,
        settings: { branding: parsed.branding ?? getGymBranding(null) },
      })
      .select("id, name, slug")
      .single();
    if (error) {
      if (error.code === "23505") {
        throw new AppError("CONFLICT", "Ese identificador (slug) ya está en uso");
      }
      throw error;
    }

    const { error: memberError } = await admin.from("gym_members").insert({
      gym_id: gym.id,
      user_id: context.userId,
      role: "super_admin",
      status: "active",
    });
    if (memberError) throw memberError;

    await logSystemAudit({
      gymId: gym.id,
      actorUserId: context.userId,
      action: "insert",
      entityType: "gyms",
      entityId: gym.id,
      details: { name: gym.name, slug: gym.slug },
    });

    revalidatePath("/", "layout");
    return success(gym.id);
  } catch (error) {
    return failure(error);
  }
}

export async function updateGymAction(gymId: string, input: GymUpdateInput): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    const parsed = gymUpdateSchema.parse(input);
    if (parsed.logo_path && !isValidGymLogoPath(id, parsed.logo_path)) {
      throw new AppError("VALIDATION_ERROR", "La ruta del logo no es válida");
    }
    const admin = createAdminClient();

    const { data: previousGym, error: previousGymError } = await admin
      .from("gyms")
      .select("logo_path, settings")
      .eq("id", id)
      .maybeSingle();
    if (previousGymError) throw previousGymError;
    if (!previousGym) throw new AppError("NOT_FOUND", "No se encontró el gimnasio");

    const settings = isJsonObject(previousGym.settings) ? previousGym.settings : {};
    const branding = parsed.branding ?? getGymBranding(previousGym.settings);
    const { error } = await admin
      .from("gyms")
      .update({
        name: parsed.name,
        slug: parsed.slug,
        logo_path: parsed.logo_path,
        settings: { ...settings, branding },
      })
      .eq("id", id);
    if (error) {
      if (error.code === "23505") {
        throw new AppError("CONFLICT", "Ese identificador (slug) ya está en uso");
      }
      throw error;
    }

    if (previousGym.logo_path && previousGym.logo_path !== parsed.logo_path) {
      const { error: removeError } = await admin.storage
        .from("gym-logos")
        .remove([previousGym.logo_path]);
      if (removeError) {
        console.error("[gyms] No se pudo eliminar el logo anterior", removeError.message);
      }
    }

    await logSystemAudit({
      gymId: id,
      actorUserId: context.userId,
      action: "update",
      entityType: "gyms",
      entityId: id,
      details: { name: parsed.name, slug: parsed.slug },
    });

    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function setGymActiveAction(gymId: string, isActive: boolean): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    if (typeof isActive !== "boolean") {
      throw new AppError("VALIDATION_ERROR", "Estado del gimnasio inválido");
    }

    const admin = createAdminClient();
    const { data: gym, error } = await admin
      .from("gyms")
      .update({ is_active: isActive })
      .eq("id", id)
      .select("id, name")
      .maybeSingle();
    if (error) throw error;
    if (!gym) throw new AppError("NOT_FOUND", "No se encontró el gimnasio");

    await logSystemAudit({
      gymId: id,
      actorUserId: context.userId,
      action: "settings_change",
      entityType: "gyms",
      entityId: id,
      details: { is_active: isActive },
    });
    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/** Solo permite borrar gimnasios vacíos (sin personas ni datos de negocio). */
export async function deleteGymAction(gymId: string): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    if (id === context.gymId) {
      throw new AppError("CONFLICT", "No podés borrar el gimnasio que tenés activo");
    }
    const admin = createAdminClient();

    const { data: gym } = await admin.from("gyms").select("name, slug").eq("id", id).maybeSingle();
    if (!gym) throw new AppError("NOT_FOUND", "No se encontró el gimnasio");

    const { count: students } = await admin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", id);
    const { count: trainers } = await admin
      .from("trainers")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", id);
    const { count: owners } = await admin
      .from("gym_members")
      .select("user_id", { count: "exact", head: true })
      .eq("gym_id", id)
      .eq("role", "admin");
    if ((students ?? 0) > 0 || (trainers ?? 0) > 0 || (owners ?? 0) > 0) {
      throw new AppError(
        "CONFLICT",
        "El gimnasio tiene administradores, alumnos o entrenadores; no se puede borrar",
      );
    }

    const { error } = await admin.from("gyms").delete().eq("id", id);
    if (error) throw error;

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "delete",
      entityType: "gyms",
      entityId: id,
      details: { name: gym.name, slug: gym.slug },
    });

    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/**
 * Crea (o habilita, si hubo una invitación pendiente) al administrador dueño de un
 * gimnasio con contraseña directa: no depende de SMTP. Solo super_admin.
 */
export async function createGymOwnerAction(
  input: CreateGymOwnerInput,
): Promise<ActionResult<{ email: string; created: boolean }>> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const parsed = createGymOwnerSchema.parse(input);
    const email = parsed.email.toLowerCase();
    const admin = createAdminClient();

    const { data: gym } = await admin
      .from("gyms")
      .select("id, name, slug")
      .eq("id", parsed.gymId)
      .maybeSingle();
    if (!gym) throw new AppError("NOT_FOUND", "No se encontró el gimnasio");

    const metadata = { full_name: parsed.fullName, role: "admin", gym_id: gym.id };
    const { data: usersList } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const existing = (usersList?.users ?? []).find((u) => u.email?.toLowerCase() === email);

    let userId: string;
    let created = false;

    if (existing) {
      const { data: memberships } = await admin
        .from("gym_members")
        .select("gym_id, role")
        .eq("user_id", existing.id);
      if ((memberships ?? []).some((m) => m.role === "super_admin")) {
        throw new AppError("CONFLICT", "Ese correo pertenece a un super administrador de plataforma");
      }
      const ownerMembership = (memberships ?? []).find(
        (m) => m.gym_id === gym.id && m.role === "admin",
      );
      if (!ownerMembership) {
        throw new AppError(
          "CONFLICT",
          "Ya existe una cuenta con ese correo. Cambiá su rol desde Usuarios o elegí otro correo",
        );
      }
      // Invitación pendiente: habilitamos el acceso con contraseña sin enviar correo.
      const { error: updateError } = await admin.auth.admin.updateUserById(existing.id, {
        password: parsed.password,
        email_confirm: true,
        user_metadata: metadata,
      });
      if (updateError) throw updateError;
      userId = existing.id;
      await admin.from("profiles").update({ full_name: parsed.fullName, email }).eq("id", userId);
    } else {
      const { data: createdUser, error: createError } = await admin.auth.admin.createUser({
        email,
        password: parsed.password,
        email_confirm: true,
        user_metadata: metadata,
      });
      if (createError) throw createError;
      userId = createdUser.user.id;
      created = true;
    }

    // El trigger handle_new_auth_user ya crea profile, membresía y gimnasio activo;
    // el upsert garantiza el estado correcto incluso si la invitación existediera.
    const { error: memberError } = await admin.from("gym_members").upsert(
      { gym_id: gym.id, user_id: userId, role: "admin", status: "active" },
      { onConflict: "gym_id,user_id" },
    );
    if (memberError) throw memberError;

    const { error: activeError } = await admin
      .from("user_active_gym")
      .upsert({ user_id: userId, gym_id: gym.id }, { onConflict: "user_id" });
    if (activeError) throw activeError;

    await logSystemAudit({
      gymId: gym.id,
      actorUserId: context.userId,
      action: "insert",
      entityType: "auth.user",
      entityId: userId,
      details: { email, full_name: parsed.fullName, role: "admin", gym: gym.slug },
    });

    revalidatePath("/", "layout");
    return success({ email, created });
  } catch (error) {
    return failure(error);
  }
}

/** Cambia el gimnasio activo mediante el RPC SECURITY DEFINER (valida permisos en BD). */
export async function switchGymAction(gymId: string): Promise<ActionResult> {
  try {
    await requireActionPermission("gyms:manage");
    if (getHostContext(await getCurrentHostname()).kind === "tenant") {
      throw new AppError("FORBIDDEN", "El gimnasio no se puede cambiar desde el subdominio de una sede");
    }
    const id = uuidSchema.parse(gymId);
    const supabase = await createClient();
    const { error } = await supabase.rpc("select_active_gym", { p_gym_id: id });
    if (error) throw error;

    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
