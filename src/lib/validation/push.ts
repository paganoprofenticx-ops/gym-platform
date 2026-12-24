import { z } from "zod";

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((value) => value.startsWith("https://"), "El endpoint debe usar HTTPS"),
  p256dh: z.string().min(40).max(256).regex(/^[A-Za-z0-9_-]+$/),
  auth: z.string().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/),
  user_agent: z.string().max(512).optional().nullable(),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
