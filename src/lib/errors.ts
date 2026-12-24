import { ZodError, type ZodIssue } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "SERVICE_UNAVAILABLE"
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
    case "SERVICE_UNAVAILABLE":
      return 503;
    case "TIMEOUT":
      return 504;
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

function isNetworkOrTimeoutMessage(msg: string): boolean {
  return /timeout|timed out|abort|econnrefused|econnreset|enotfound|etimedout|fetch failed|failed to fetch|network/i.test(
    msg,
  );
}

function isMailProviderMessage(msg: string): boolean {
  return /smtp|error sending|email.*send|mail.*service|not authorized.*email/i.test(msg);
}

/** Traduce errores de Supabase/Zod/red a un error de dominio sin filtrar detalles internos. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof ZodError) {
    return new AppError("VALIDATION_ERROR", "Revisá los datos ingresados", {
      fieldErrors: groupIssues(error.issues),
    });
  }

  if (error instanceof DOMException && error.name === "AbortError") {
    return new AppError(
      "TIMEOUT",
      "La solicitud tardó demasiado en responder. Intentá nuevamente.",
    );
  }

  if (typeof error === "object" && error !== null) {
    const errObj = error as { code?: string; status?: number; message?: string };
    const message = typeof errObj.message === "string" ? errObj.message : "";

    if (errObj.code) {
      switch (errObj.code) {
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
        case "over_email_send_rate_limit":
        case "over_request_rate_limit":
          return new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos minutos antes de reintentar");
        case "email_address_not_authorized":
          return new AppError(
            "SERVICE_UNAVAILABLE",
            "El servicio de correo no está habilitado para enviar a esa dirección.",
          );
        case "email_exists":
        case "user_already_exists":
          return new AppError("CONFLICT", "Ya existe una cuenta registrada con ese correo electrónico.");
        default:
          break;
      }
    }

    if (errObj.status === 429) {
      return new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos minutos antes de reintentar");
    }
    if (errObj.status === 504 || errObj.status === 408) {
      return new AppError(
        "TIMEOUT",
        "El servicio tardó demasiado en responder. Intentá nuevamente.",
      );
    }
    if (errObj.status === 503 || errObj.status === 502) {
      return new AppError(
        "SERVICE_UNAVAILABLE",
        "El servicio no está disponible en este momento. Probá nuevamente más tarde.",
      );
    }

    if (isMailProviderMessage(message)) {
      return new AppError(
        "SERVICE_UNAVAILABLE",
        "El servicio de mensajería por correo no está configurado o no respondió. Verificá la conexión SMTP.",
      );
    }
    if (isNetworkOrTimeoutMessage(message)) {
      return new AppError(
        "SERVICE_UNAVAILABLE",
        "No se pudo conectar con el servicio. Verificá tu conexión e intentá nuevamente.",
      );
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
