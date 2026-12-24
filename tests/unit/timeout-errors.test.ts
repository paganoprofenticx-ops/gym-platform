import { describe, expect, it, vi } from "vitest";
import { AppError, toAppError } from "@/lib/errors";
import { fetchWithTimeout, withTimeout } from "@/lib/timeout";

describe("timeouts and resilient error mapping", () => {
  it("resolves before timeout and rejects with TIMEOUT when exceeding limit", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 100)).resolves.toBe("ok");

    const never = new Promise<string>(() => undefined);
    await expect(withTimeout(never, 20, "Tiempo agotado")).rejects.toMatchObject({
      name: "AppError",
      code: "TIMEOUT",
      status: 504,
      message: "Tiempo agotado",
    });
  });

  it("aborts slow fetch requests cleanly with AppError TIMEOUT", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    try {
      await expect(
        fetchWithTimeout("https://example.com/slow", {}, 25, "Se agotó la espera"),
      ).rejects.toMatchObject({
        code: "TIMEOUT",
        message: "Se agotó la espera",
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("maps SMTP, network, rate-limit and timeout errors to user-friendly Spanish messages", () => {
    const smtp = toAppError({ message: "Error sending recovery email via SMTP" });
    expect(smtp.code).toBe("SERVICE_UNAVAILABLE");
    expect(smtp.status).toBe(503);
    expect(smtp.message).toMatch(/correo/i);

    const net = toAppError({ message: "fetch failed: ECONNREFUSED" });
    expect(net.code).toBe("SERVICE_UNAVAILABLE");

    const limit = toAppError({ code: "over_email_send_rate_limit" });
    expect(limit.code).toBe("RATE_LIMITED");
    expect(limit.status).toBe(429);

    const timeout = toAppError({ status: 504, message: "Gateway Timeout" });
    expect(timeout.code).toBe("TIMEOUT");

    const passthrough = new AppError("TIMEOUT", "Propio");
    expect(toAppError(passthrough)).toBe(passthrough);
  });
});
