import { ZodError, type ZodIssue } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "STORAGE_ERROR"
  | "UNKNOWN";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    code: ErrorCode,
    message: string,
    options?: { status?: number; fieldErrors?: Record<string, string[]> },
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = options?.status ?? statusForCode(code);
    this.fieldErrors = options?.fieldErrors;
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: { code: ErrorCode; message: string; fieldErrors?: Record<string, string[]> };
    };

export function success<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

function statusForCode(code: ErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
      return 400;
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "CONFLICT":
      return 409;
    case "RATE_LIMITED":
      return 429;
    default:
      return 500;
  }
}

function groupIssues(issues: ZodIssue[]): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    const list = errors[key] ?? [];
    list.push(issue.message);
    errors[key] = list;
  }
  return errors;
}

/** Traduce errores de Supabase/Zod a un error de dominio sin filtrar detalles internos. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof ZodError) {
    return new AppError("VALIDATION_ERROR", "Revisá los datos ingresados", {
      fieldErrors: groupIssues(error.issues),
    });
  }

  if (typeof error === "object" && error !== null && "code" in error) {
    const pgError = error as { code?: string; message?: string };
    switch (pgError.code) {
      case "42501":
        return new AppError("FORBIDDEN", "No tenés permiso para realizar esta operación");
      case "23505":
        return new AppError("CONFLICT", "Ya existe un registro con esos datos");
      case "23503":
        return new AppError("CONFLICT", "El registro está vinculado a otros datos");
      case "23514":
        return new AppError("VALIDATION_ERROR", "Los datos no cumplen las restricciones");
      case "PGRST116":
        return new AppError("NOT_FOUND", "No se encontró el registro");
      case "429":
        return new AppError("RATE_LIMITED", "Demasiados intentos. Probá nuevamente más tarde");
      default:
        break;
    }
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
