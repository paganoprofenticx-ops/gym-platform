import type { AuditAction, Json } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Registra eventos de servidor que no son capturados por los triggers de tabla
 * (inicios de sesión, sincronización, invitaciones). La mutación de datos de
 * negocio ya queda auditada por `write_audit_log()` en PostgreSQL.
 */
export async function logSystemAudit(input: {
  gymId: string;
  actorUserId: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  details?: Json;
}): Promise<void> {
  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("audit_logs").insert({
      gym_id: input.gymId,
      actor_user_id: input.actorUserId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      after_data: input.details ?? {},
    });
    if (error) {
      console.error("[audit] No se pudo registrar el evento", error.message);
    }
  } catch (error) {
    console.error(
      "[audit] No se pudo registrar el evento",
      error instanceof Error ? error.message : error,
    );
  }
}
