import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError, failure, success, toAppError } from "@/lib/errors";

describe("manejo centralizado de errores", () => {
  it("preserva AppError", () => {
    const original = new AppError("FORBIDDEN", "Sin acceso");
    expect(toAppError(original)).toBe(original);
  });

  it("traduce ZodError a errores por campo", () => {
    const parsed = z.object({ email: z.email() }).safeParse({ email: "invalido" });
    if (parsed.success) throw new Error("Se esperaba fallo");
    const error = toAppError(parsed.error);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.status).toBe(400);
    expect(error.fieldErrors?.email?.length).toBeGreaterThan(0);
  });

  it("traduce códigos de PostgreSQL y no expone detalles internos", () => {
    expect(toAppError({ code: "42501", message: "detalle sensible" }).code).toBe("FORBIDDEN");
    expect(toAppError({ code: "23505", message: "duplicate key" }).code).toBe("CONFLICT");
    const unknown = toAppError(new Error("stack trace interno"));
    expect(unknown.code).toBe("UNKNOWN");
    expect(unknown.message).not.toContain("stack trace");
  });

  it("envuelve resultados de Server Actions", () => {
    expect(success({ id: "1" })).toEqual({ ok: true, data: { id: "1" } });
    const result = failure(new AppError("NOT_FOUND", "No existe"));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("NOT_FOUND");
  });
});
