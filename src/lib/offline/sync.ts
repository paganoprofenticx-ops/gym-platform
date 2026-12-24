// Cliente solamente: drena la cola local hacia el servidor de forma idempotente.
import { listPendingWorkouts, removePendingWorkout } from "@/lib/offline/db";
import { syncWorkoutAction } from "@/features/member/actions";
import { SYNC_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";

let running = false;

export type SyncOutcome = { synced: number; errors: string[] };

/**
 * Sincroniza entrenamientos pendientes. Por defecto solo envía sesiones
 * finalizadas: las sesiones `in_progress` se guardan localmente en cada cambio
 * y se envían al finalizar o cuando el usuario pulsa "Sincronizar ahora".
 */
export async function syncPendingWorkouts(options?: {
  includeInProgress?: boolean;
}): Promise<SyncOutcome> {
  if (running) return { synced: 0, errors: [] };
  running = true;
  const errors: string[] = [];
  let synced = 0;

  try {
    const pending = await listPendingWorkouts();
    for (const workout of pending) {
      if (!options?.includeInProgress && workout.status !== "completed") continue;
      try {
        const result = await withTimeout(
          syncWorkoutAction(workout),
          SYNC_TIMEOUT_MS,
          "La sincronización tardó demasiado. Tus datos siguen guardados en este dispositivo.",
        );
        if (result.ok) {
          await removePendingWorkout(workout.client_uuid);
          synced += 1;
        } else {
          errors.push(result.error.message);
        }
      } catch (err) {
        errors.push(toAppError(err).message);
        break;
      }
    }
    return { synced, errors: [...new Set(errors)] };
  } catch (error) {
    return {
      synced,
      errors: [toAppError(error).message],
    };
  } finally {
    running = false;
  }
}
