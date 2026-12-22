import type { MemberRole } from "@/types/database";
import { AppError } from "@/lib/errors";

export type Permission =
  | "dashboard:view"
  | "students:read:all"
  | "students:write"
  | "students:read:assigned"
  | "students:read:self"
  | "students:update:self"
  | "trainers:write"
  | "exercises:write"
  | "routines:write:all"
  | "routines:write:assigned"
  | "routines:read:assigned"
  | "routines:read:self"
  | "workouts:write:self"
  | "workouts:read:assigned"
  | "progress:read:assigned"
  | "progress:write:self"
  | "memberships:manage"
  | "memberships:read:self"
  | "payments:manage"
  | "payments:read:self"
  | "settings:manage"
  | "users:invite"
  | "audit:read"
  | "notifications:broadcast";

const ADMIN_PERMISSIONS: readonly Permission[] = [
  "dashboard:view",
  "students:read:all",
  "students:write",
  "trainers:write",
  "exercises:write",
  "routines:write:all",
  "workouts:read:assigned",
  "progress:read:assigned",
  "memberships:manage",
  "payments:manage",
  "settings:manage",
  "users:invite",
  "audit:read",
  "notifications:broadcast",
];

const TRAINER_PERMISSIONS: readonly Permission[] = [
  "dashboard:view",
  "students:read:assigned",
  "routines:write:assigned",
  "routines:read:assigned",
  "workouts:read:assigned",
  "progress:read:assigned",
];

const STUDENT_PERMISSIONS: readonly Permission[] = [
  "students:read:self",
  "students:update:self",
  "routines:read:self",
  "workouts:write:self",
  "progress:write:self",
  "memberships:read:self",
  "payments:read:self",
];

export const ROLE_PERMISSIONS: Record<MemberRole, readonly Permission[]> = {
  admin: ADMIN_PERMISSIONS,
  trainer: TRAINER_PERMISSIONS,
  student: STUDENT_PERMISSIONS,
};

export function can(role: MemberRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function assertPermission(role: MemberRole, permission: Permission): void {
  if (!can(role, permission)) {
    throw new AppError("FORBIDDEN", "No tenés permiso para realizar esta operación");
  }
}

export function isStaff(role: MemberRole): boolean {
  return role === "admin" || role === "trainer";
}

export function roleLabel(role: MemberRole): string {
  switch (role) {
    case "admin":
      return "Administrador";
    case "trainer":
      return "Entrenador";
    case "student":
      return "Alumno";
  }
}
