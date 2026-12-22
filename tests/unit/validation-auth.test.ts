import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  inviteUserSchema,
  loginSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";

describe("validación de autenticación", () => {
  it("acepta credenciales válidas y rechaza correos inválidos", () => {
    expect(loginSchema.safeParse({ email: "ana@gym.com", password: "secreto" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "no-es-correo", password: "secreto" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "ana@gym.com", password: "" }).success).toBe(false);
  });

  it("exige contraseña segura y confirmación igual", () => {
    expect(resetPasswordSchema.safeParse({
      password: "Segura123",
      confirmPassword: "Segura123",
    }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({
      password: "debil",
      confirmPassword: "debil",
    }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({
      password: "Segura123",
      confirmPassword: "Otra1234",
    }).success).toBe(false);
  });

  it("valida el rol en invitaciones de usuario", () => {
    expect(inviteUserSchema.safeParse({
      email: "coach@gym.com",
      fullName: "Juan Pérez",
      role: "trainer",
    }).success).toBe(true);
    expect(inviteUserSchema.safeParse({
      email: "coach@gym.com",
      fullName: "Juan Pérez",
      role: "superadmin",
    }).success).toBe(false);
  });

  it("valida el correo de recuperación", () => {
    expect(forgotPasswordSchema.safeParse({ email: "ana@gym.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "" }).success).toBe(false);
  });
});
