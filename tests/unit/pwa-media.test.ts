import { describe, expect, it } from "vitest";
import {
  EXERCISE_MEDIA_MAX_BYTES,
  EXERCISE_MEDIA_MIME_TYPES,
  isValidExerciseMediaPath,
  isValidPublicExerciseMediaPath,
} from "@/lib/validation/gym";
import { pushSubscriptionSchema, pushUnsubscribeSchema } from "@/lib/validation/push";

const GYM_ID = "efda3744-2e4e-4512-b4ed-e564344f5375";

describe("Etapa 6: media de ejercicios y suscripciones push", () => {
  it("acepta solo rutas privadas del gimnasio activo dentro de exercises/", () => {
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/exercises/abc-123.png`)).toBe(true);
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/exercises/uuid.gif`)).toBe(true);
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/exercises/uuid.mp4`)).toBe(true);
    expect(isValidExerciseMediaPath(GYM_ID, "otro-gym/exercises/foto.png")).toBe(false);
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/profiles/foto.png`)).toBe(false);
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/exercises/../secreto.png`)).toBe(false);
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/exercises/`)).toBe(false);
    expect(isValidExerciseMediaPath(GYM_ID, `${GYM_ID}/exercises/a.png/extra`)).toBe(false);
  });

  it("limita formatos y tamaño a los del bucket exercise-media", () => {
    expect(EXERCISE_MEDIA_MAX_BYTES).toBe(20 * 1024 * 1024);
    expect(Object.keys(EXERCISE_MEDIA_MIME_TYPES).sort()).toEqual([
      "image/gif",
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "video/webm",
    ]);
  });

  it("permite imágenes GIF locales del catálogo sin aceptar rutas externas o traversal", () => {
    expect(isValidPublicExerciseMediaPath("/imagenes/Peck_deck.gif")).toBe(true);
    expect(isValidPublicExerciseMediaPath("/imagenes/Elevaci%C3%B3n_de_piernas.gif")).toBe(true);
    expect(isValidPublicExerciseMediaPath("/imagenes/../secreto.gif")).toBe(false);
    expect(isValidPublicExerciseMediaPath("https://example.com/ejercicio.gif")).toBe(false);
    expect(isValidPublicExerciseMediaPath("/imagenes/archivo.png")).toBe(false);
    expect(isValidPublicExerciseMediaPath("/imagenes/%2Fsecreto.gif")).toBe(false);
  });

  it("valida suscripciones push con claves base64url y endpoint HTTPS", () => {
    const endpoint = "https://fcm.googleapis.com/fcm/send/abc123";
    const p256dh = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
    const auth = "dGVzdC1hdXRoLWtleQ";
    expect(pushSubscriptionSchema.safeParse({ endpoint, p256dh, auth }).success).toBe(true);
    expect(pushSubscriptionSchema.safeParse({ endpoint: "http://inseguro/push", p256dh, auth }).success).toBe(false);
    expect(pushSubscriptionSchema.safeParse({ endpoint, p256dh: "corto", auth }).success).toBe(false);
    expect(pushSubscriptionSchema.safeParse({ endpoint, p256dh, auth: "clave+con+simbolos" }).success).toBe(false);
    expect(pushUnsubscribeSchema.safeParse({ endpoint }).success).toBe(true);
    expect(pushUnsubscribeSchema.safeParse({ endpoint: "no-url" }).success).toBe(false);
  });
});
