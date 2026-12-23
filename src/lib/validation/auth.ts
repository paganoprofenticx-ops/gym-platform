import { z } from "zod";
import { emailSchema, passwordSchema, uuidSchema } from "@/lib/validation/common";

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Ingresá tu contraseña"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirmá tu contraseña"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    error: "Las contraseñas no coinciden",
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const inviteUserSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, "Ingresá nombre y apellido").max(120),
  role: z.enum(["super_admin", "admin", "trainer", "student"]),
});

export type InviteUserInput = z.infer<typeof inviteUserSchema>;

/** Alta directa del dueño/admin de un gimnasio a cargo del super administrador. */
export const createGymOwnerSchema = z.object({
  gymId: uuidSchema,
  email: emailSchema,
  fullName: z.string().trim().min(2, "Ingresá nombre y apellido").max(120),
  password: passwordSchema,
});

export type CreateGymOwnerInput = z.infer<typeof createGymOwnerSchema>;
