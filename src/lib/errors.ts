import { AppError, type ActionResult } from "@/lib/errors/app-error";
import { ERROR_RULES } from "@/lib/errors/translators";

export { AppError, success, type ActionResult, type ErrorCode } from "@/lib/errors/app-error";

/** Traduce errores de Supabase/Zod/red a un error de dominio sin filtrar detalles internos. */
export function toAppError(error: unknown): AppError {
  for (const rule of ERROR_RULES) {
    const translated = rule(error);
    if (translated) return translated;
  }
  return new AppError("UNKNOWN", "Ocurrió un error inesperado. Intentá nuevamente");
}

export function failure(error: unknown): ActionResult<never> {
  const appError = toAppError(error);
  return {
    ok: false,
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.fieldErrors ? { fieldErrors: appError.fieldErrors } : {}),
    },
  };
}
