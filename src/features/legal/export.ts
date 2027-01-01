import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { AuthContext } from "@/lib/auth/guards";
import { LEGAL_VERSION } from "@/lib/legal/content";

export type PersonalDataExport = {
  exportedAt: string;
  legalVersion: string;
  scope: { userId: string; gymId: string; role: string };
  sections: Record<string, unknown[]>;
  note: string;
};

type AnyClient = SupabaseClient<Database>;

async function selectRows(
  client: AnyClient,
  table: keyof Database["public"]["Tables"],
  filters: Array<{ column: string; value: string }>,
): Promise<unknown[]> {
  let query = client.from(table).select("*");
  for (const filter of filters) {
    query = query.eq(filter.column, filter.value);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/**
 * Compila un exportaje portátil de los datos propios del titular. Se apoya
 * siempre en RLS y en filtros explícitos de propiedad: nunca usa service_role.
 */
export async function buildPersonalDataExport(
  context: AuthContext,
  client: AnyClient,
): Promise<PersonalDataExport> {
  const scope = [
    { column: "user_id", value: context.userId },
    { column: "gym_id", value: context.gymId },
  ];
  const sections: Record<string, unknown[]> = {};

  sections.profile = await selectRows(client, "profiles", [
    { column: "id", value: context.userId },
  ]);
  sections.membership_in_gym = await selectRows(client, "gym_members", scope);
  sections.consents = await selectRows(client, "legal_consents", scope);
  sections.rights_requests = await selectRows(client, "data_subject_requests", scope);
  sections.notifications = await selectRows(client, "notifications", scope);
  sections.push_subscriptions = await selectRows(client, "push_subscriptions", scope);

  if (context.role === "student") {
    const students = await selectRows(client, "students", scope);
    sections.student_record = students;
    const studentId = (students[0] as { id?: string } | undefined)?.id;
    if (studentId) {
      const byStudent = [
        { column: "student_id", value: studentId },
        { column: "gym_id", value: context.gymId },
      ];
      sections.memberships = await selectRows(client, "memberships", byStudent);
      sections.confirmed_payments = await selectRows(client, "payments", byStudent);
      sections.workout_sessions = await selectRows(client, "workout_sessions", byStudent);
      sections.body_measurements = await selectRows(client, "body_measurements", byStudent);
      sections.attendance_logs = await selectRows(client, "attendance_logs", byStudent);
      sections.training_bookings = await selectRows(client, "training_bookings", byStudent);
    }
  } else {
    sections.trainer_record = await selectRows(client, "trainers", scope);
  }

  return {
    exportedAt: new Date().toISOString(),
    legalVersion: LEGAL_VERSION,
    scope: { userId: context.userId, gymId: context.gymId, role: context.role },
    sections,
    note:
      "Exportaje de datos personales propio (Ley 25.326 art. 14 y GDPR art. 20). " +
      "No incluye datos de otros titulares ni registros cuya conservación sea obligatoria por ley fiscal o contable.",
  };
}
