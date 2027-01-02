import { z } from "zod";
import { dateStringSchema, uuidSchema } from "@/lib/validation/common";

const money = z.number().min(0, "El importe no puede ser negativo").max(100_000_000);
const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();

export const platformSubscriptionSchema = z
  .object({
    plan_name: z.string().trim().min(2, "Ingresá el nombre del plan").max(80),
    amount: money,
    currency: z.literal("ARS").default("ARS"),
    billing_day: z.number().int().min(1, "El día de corte mínimo es 1").max(28, "El día de corte máximo es 28"),
    period_start: dateStringSchema,
    period_end: dateStringSchema,
    status: z.enum(["active", "past_due", "cancelled"]).default("active"),
    notes: optionalText(500),
  })
  .refine((value) => value.period_end >= value.period_start, {
    path: ["period_end"],
    error: "El vencimiento no puede ser anterior al inicio",
  });

export type PlatformSubscriptionInput = z.infer<typeof platformSubscriptionSchema>;

export const platformPaymentSchema = z
  .object({
    gym_id: uuidSchema,
    amount: money,
    period_start: dateStringSchema,
    period_end: dateStringSchema,
    method: z.enum(["transfer", "mercadopago", "card", "cash", "other"]).default("transfer"),
    external_reference: optionalText(120),
    notes: optionalText(500),
  })
  .refine((value) => value.period_end >= value.period_start, {
    path: ["period_end"],
    error: "El fin del período no puede ser anterior al inicio",
  });

export type PlatformPaymentInput = z.infer<typeof platformPaymentSchema>;
