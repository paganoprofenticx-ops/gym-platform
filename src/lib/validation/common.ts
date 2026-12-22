import { z } from "zod";

export const emailSchema = z.email({ error: "Ingresá un correo electrónico válido" });

export const phoneSchema = z
  .string()
  .trim()
  .max(30, "El teléfono es demasiado largo")
  .regex(/^[+\d\s()-]{6,30}$/, "Ingresá un teléfono válido")
  .optional()
  .or(z.literal(""));

export const uuidSchema = z.uuid({ error: "Identificador inválido" });

export const dateStringSchema = z.iso.date({ error: "Ingresá una fecha válida (AAAA-MM-DD)" });

export const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(72, "La contraseña es demasiado larga")
  .regex(/[A-ZÁÉÍÓÚ]/, "Debe incluir al menos una mayúscula")
  .regex(/\d/, "Debe incluir al menos un número");
