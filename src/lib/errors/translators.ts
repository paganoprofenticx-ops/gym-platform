import { ZodError, type ZodIssue } from "zod";
import { AppError, type ErrorCode } from "@/lib/errors/app-error";

/**
 * Regla de traducción de errores (patrón Chain of Responsibility / OCP):
 * cada regla reconoce un origen de error y devuelve un `AppError` o `null`
 * para delegar en la siguiente. Agregar un proveedor nuevo no modifica
 * `toAppError`.
 */
export type ErrorRule = (error: unknown) => AppError | null;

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

const POSTGRES_CODE_RULES: Record<string, { code: ErrorCode; message: string }> = {
  "42501": { code: "FORBIDDEN", message: "No tenés permiso para realizar esta operación" },
  "23505": { code: "CONFLICT", message: "Ya existe un registro con esos datos" },
  "23503": { code: "CONFLICT", message: "El registro está vinculado a otros datos" },
  "23514": { code: "VALIDATION_ERROR", message: "Los datos no cumplen las restricciones" },
  "PGRST116": { code: "NOT_FOUND", message: "No se encontró el registro" },
  "over_email_send_rate_limit": {
    code: "RATE_LIMITED",
    message: "Demasiados intentos. Esperá unos minutos antes de reintentar",
  },
  "over_request_rate_limit": {
    code: "RATE_LIMITED",
    message: "Demasiados intentos. Esperá unos minutos antes de reintentar",
  },
  "email_address_not_authorized": {
    code: "SERVICE_UNAVAILABLE",
    message: "El servicio de correo no está habilitado para enviar a esa dirección.",
  },
  "email_exists": {
    code: "CONFLICT",
    message: "Ya existe una cuenta registrada con ese correo electrónico.",
  },
  "user_already_exists": {
    code: "CONFLICT",
    message: "Ya existe una cuenta registrada con ese correo electrónico.",
  },
};

const HTTP_STATUS_RULES: Record<number, { code: ErrorCode; message: string }> = {
  429: {
    code: "RATE_LIMITED",
    message: "Demasiados intentos. Esperá unos minutos antes de reintentar",
  },
  408: { code: "TIMEOUT", message: "El servicio tardó demasiado en responder. Intentá nuevamente." },
  504: { code: "TIMEOUT", message: "El servicio tardó demasiado en responder. Intentá nuevamente." },
  502: {
    code: "SERVICE_UNAVAILABLE",
    message: "El servicio no está disponible en este momento. Probá nuevamente más tarde.",
  },
  503: {
    code: "SERVICE_UNAVAILABLE",
    message: "El servicio no está disponible en este momento. Probá nuevamente más tarde.",
  },
};

const appErrorRule: ErrorRule = (error) => (error instanceof AppError ? error : null);

const zodErrorRule: ErrorRule = (error) =>
  error instanceof ZodError
    ? new AppError("VALIDATION_ERROR", "Revisá los datos ingresados", {
        fieldErrors: groupIssues(error.issues),
      })
    : null;

const abortErrorRule: ErrorRule = (error) =>
  error instanceof DOMException && error.name === "AbortError"
    ? new AppError("TIMEOUT", "La solicitud tardó demasiado en responder. Intentá nuevamente.")
    : null;

const structuredErrorRule: ErrorRule = (error) => {
  if (typeof error !== "object" || error === null) return null;
  const errObj = error as { code?: string; status?: number; message?: string };
  const message = typeof errObj.message === "string" ? errObj.message : "";

  if (errObj.code && POSTGRES_CODE_RULES[errObj.code]) {
    const rule = POSTGRES_CODE_RULES[errObj.code]!;
    return new AppError(rule.code, rule.message);
  }
  if (errObj.status && HTTP_STATUS_RULES[errObj.status]) {
    const rule = HTTP_STATUS_RULES[errObj.status]!;
    return new AppError(rule.code, rule.message);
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
  return null;
};

/** Orden de precedencia: dominio → validación → abort → proveedor/red. */
export const ERROR_RULES: readonly ErrorRule[] = [
  appErrorRule,
  zodErrorRule,
  abortErrorRule,
  structuredErrorRule,
];
