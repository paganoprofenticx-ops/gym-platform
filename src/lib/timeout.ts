import { AppError } from "@/lib/errors";

export const DEFAULT_TIMEOUT_MS = 10_000;
export const MAIL_TIMEOUT_MS = 10_000;
export const PAYMENT_TIMEOUT_MS = 10_000;
export const PUSH_TIMEOUT_MS = 7_000;
export const SYNC_TIMEOUT_MS = 15_000;

/**
 * Envuelve cualquier promesa con un límite de tiempo real.
 * Si vence, rechaza con `AppError("TIMEOUT")` para evitar estados colgados.
 */
export async function withTimeout<T>(
  promise: PromiseLike<T>,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  message = "La solicitud tardó demasiado en responder. Verificá tu conexión e intentá nuevamente.",
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AppError("TIMEOUT", message));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * `fetch` con `AbortController` real: corta la conexión TCP/HTTP al vencer el plazo
 * y traduce abortos/fallas de red a `AppError` comprensibles.
 */
export async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  timeoutMessage = "El servidor no respondió a tiempo. Intentá nuevamente en unos segundos.",
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      throw new AppError("TIMEOUT", timeoutMessage);
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new AppError("TIMEOUT", timeoutMessage);
    }
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "No se pudo conectar con el servidor. Revisá tu conexión a internet.",
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
