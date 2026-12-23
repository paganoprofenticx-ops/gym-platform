// Cliente solamente: IndexedDB local para cola offline y caché de lectura.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { OfflineWorkout } from "@/lib/validation/member";

export type PendingWorkout = OfflineWorkout & {
  created_at: string;
  updated_at: string;
};

type CachedSnapshot = {
  key: string;
  data: unknown;
  updated_at: string;
};

interface KineticOfflineDB extends DBSchema {
  pending_workouts: {
    key: string;
    value: PendingWorkout;
    indexes: { "by-created": string };
  };
  snapshot: {
    key: string;
    value: CachedSnapshot;
  };
}

const DB_NAME = "kinetic-offline";
let dbPromise: Promise<IDBPDatabase<KineticOfflineDB>> | null = null;

function getDB(): Promise<IDBPDatabase<KineticOfflineDB>> {
  if (typeof window === "undefined") {
    throw new Error("IndexedDB solo está disponible en el navegador");
  }
  dbPromise ??= openDB<KineticOfflineDB>(DB_NAME, 1, {
    upgrade(db) {
      const queue = db.createObjectStore("pending_workouts", { keyPath: "client_uuid" });
      queue.createIndex("by-created", "created_at");
      db.createObjectStore("snapshot", { keyPath: "key" });
    },
  });
  return dbPromise;
}

/** Guarda o actualiza un entrenamiento en la cola, conservando su fecha de creación. */
export async function queueWorkout(payload: OfflineWorkout): Promise<void> {
  const now = new Date().toISOString();
  const db = await getDB();
  const existing = await db.get("pending_workouts", payload.client_uuid);
  await db.put("pending_workouts", {
    ...payload,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  });
}

export async function listPendingWorkouts(): Promise<PendingWorkout[]> {
  const db = await getDB();
  const rows = await db.getAllFromIndex("pending_workouts", "by-created");
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function removePendingWorkout(clientUuid: string): Promise<void> {
  const db = await getDB();
  await db.delete("pending_workouts", clientUuid);
}

export async function saveSnapshot<T>(key: string, data: T): Promise<void> {
  const db = await getDB();
  await db.put("snapshot", { key, data, updated_at: new Date().toISOString() });
}

export async function readSnapshot<T>(
  key: string,
): Promise<{ data: T; updated_at: string } | null> {
  const db = await getDB();
  const row = await db.get("snapshot", key);
  return row ? { data: row.data as T, updated_at: row.updated_at } : null;
}
