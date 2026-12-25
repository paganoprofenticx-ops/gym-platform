import { describe, expect, it } from "vitest";
import {
  assertPermission,
  can,
  isAdminRole,
  isStaff,
  ROLE_PERMISSIONS,
  roleLabel,
} from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors";

describe("matriz de permisos", () => {
  it("otorga a super_admin todos los permisos de admin más gestión de plataforma", () => {
    for (const permission of ROLE_PERMISSIONS.admin) {
      expect(can("super_admin", permission)).toBe(true);
    }
    expect(can("super_admin", "gyms:manage")).toBe(true);
    expect(can("super_admin", "super_admins:manage")).toBe(true);
    expect(can("super_admin", "audit:read")).toBe(true);
    expect(can("admin", "gyms:manage")).toBe(false);
    expect(can("admin", "super_admins:manage")).toBe(false);
    expect(isAdminRole("super_admin")).toBe(true);
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("trainer")).toBe(false);
    expect(isStaff("super_admin")).toBe(true);
    expect(roleLabel("super_admin")).toBe("Super administrador");
  });

  it("otorga acceso completo al administrador", () => {
    expect(can("admin", "payments:manage")).toBe(true);
    expect(can("admin", "settings:manage")).toBe(true);
    expect(can("admin", "users:invite")).toBe(true);
    expect(can("admin", "audit:read")).toBe(true);
    expect(can("admin", "students:write")).toBe(true);
    expect(can("admin", "training_slots:write")).toBe(true);
    expect(can("admin", "training_bookings:manage")).toBe(true);
  });

  it("limita al entrenador a sus alumnos y rutinas asignadas", () => {
    expect(can("trainer", "students:read:assigned")).toBe(true);
    expect(can("trainer", "routines:write:assigned")).toBe(true);
    expect(can("trainer", "workouts:read:assigned")).toBe(true);
    expect(can("trainer", "payments:manage")).toBe(false);
    expect(can("trainer", "settings:manage")).toBe(false);
    expect(can("trainer", "students:write")).toBe(false);
    expect(can("trainer", "audit:read")).toBe(false);
    expect(can("trainer", "training_slots:write")).toBe(true);
    expect(can("trainer", "training_bookings:manage")).toBe(true);
  });

  it("limita al alumno a su propia información y entrenamientos", () => {
    expect(can("student", "routines:read:self")).toBe(true);
    expect(can("student", "workouts:write:self")).toBe(true);
    expect(can("student", "payments:read:self")).toBe(true);
    expect(can("student", "payments:manage")).toBe(false);
    expect(can("student", "routines:write:assigned")).toBe(false);
    expect(can("student", "students:read:assigned")).toBe(false);
    expect(can("student", "training_bookings:book:self")).toBe(true);
    expect(can("student", "training_slots:write")).toBe(false);
    expect(can("student", "training_bookings:manage")).toBe(false);
  });

  it("lanza AppError FORBIDDEN ante permisos insuficientes", () => {
    expect(() => assertPermission("trainer", "payments:manage")).toThrow(AppError);
    try {
      assertPermission("student", "settings:manage");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("FORBIDDEN");
    }
  });

  it("identifica roles de staff y etiquetas", () => {
    expect(isStaff("admin")).toBe(true);
    expect(isStaff("trainer")).toBe(true);
    expect(isStaff("student")).toBe(false);
    expect(roleLabel("trainer")).toBe("Entrenador");
  });
});
