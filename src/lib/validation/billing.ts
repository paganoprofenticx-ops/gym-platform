import { z } from "zod";
import { dateStringSchema, uuidSchema } from "@/lib/validation/common";

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();
const optionalDate = z.union([dateStringSchema, z.literal("")]).optional().nullable();
const money = z.number().min(0, "El importe no puede ser negativo").max(100_000_000);

export const membershipPlanSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre del plan").max(80),
  description: optionalText(500),
  price: money,
  duration_days: z
    .number()
    .int("La duración debe ser en días enteros")
    .min(1, "La duración mínima es 1 día")
    .max(3650, "La duración máxima es 10 años"),
  training_frequency: z
    .number()
    .int()
    .min(1)
    .max(7)
    .nullable()
    .optional(),
  benefits: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  is_active: z.boolean().default(true),
});

export type MembershipPlanInput = z.infer<typeof membershipPlanSchema>;

export const membershipSchema = z
  .object({
    student_id: uuidSchema,
    plan_id: uuidSchema,
    start_date: dateStringSchema,
    end_date: dateStringSchema,
    auto_renew: z.boolean().default(false),
  })
  .refine((value) => value.end_date >= value.start_date, {
    path: ["end_date"],
    error: "El vencimiento no puede ser anterior al inicio",
  });

export type MembershipInput = z.infer<typeof membershipSchema>;

export const paymentSchema = z
  .object({
    student_id: uuidSchema,
    plan_id: z.union([uuidSchema, z.literal("")]).optional().nullable(),
    amount: money,
    currency: z.literal("ARS").default("ARS"),
    paid_at: z.iso.datetime({ offset: true, error: "Ingresá una fecha y hora válida" }),
    method: z.enum(["cash", "transfer", "card", "other"]),
    status: z.enum(["pending", "confirmed"]).default("confirmed"),
    period_start: optionalDate,
    period_end: optionalDate,
    notes: optionalText(500),
  })
  .refine(
    (value) =>
      !value.period_start ||
      !value.period_end ||
      value.period_end >= value.period_start,
    { path: ["period_end"], error: "El fin del período no puede ser anterior al inicio" },
  );

export type PaymentInput = z.infer<typeof paymentSchema>;

export const checkoutSchema = z.object({
  plan_id: uuidSchema,
});
