import { z } from "zod";

export const myProfileSchema = z.object({
  first_name: z.string().trim().min(2, "Ingresá tu nombre").max(80),
  last_name: z.string().trim().min(2, "Ingresá tu apellido").max(80),
  phone: z
    .string()
    .trim()
    .max(30, "El teléfono es demasiado largo")
    .refine((value) => value === "" || /^[+\d\s()-]{6,30}$/.test(value), "Ingresá un teléfono válido")
    .optional()
    .or(z.literal("")),
  address: z
    .string()
    .trim()
    .max(250, "La dirección es demasiado larga")
    .optional()
    .or(z.literal("")),
});

export type MyProfileInput = z.infer<typeof myProfileSchema>;
