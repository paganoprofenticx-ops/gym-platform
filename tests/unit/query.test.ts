import { describe, expect, it } from "vitest";
import { parsePositiveInt, sanitizeOrValue } from "@/lib/supabase/query";

describe("helpers de consulta", () => {
  it("sanitiza caracteres especiales de filtros .or() de PostgREST", () => {
    expect(sanitizeOrValue('Ana (Pérez), "Lopez"%*\\')).toBe("Ana  Pérez    Lopez");
    expect(sanitizeOrValue("Juan   ")).toBe("Juan");
  });

  it("parsea enteros positivos con fallback y tope", () => {
    expect(parsePositiveInt(undefined, 1)).toBe(1);
    expect(parsePositiveInt("0", 1)).toBe(1);
    expect(parsePositiveInt("-3", 1)).toBe(1);
    expect(parsePositiveInt("abc", 1)).toBe(1);
    expect(parsePositiveInt("2.5", 1)).toBe(1);
    expect(parsePositiveInt("3", 1)).toBe(3);
    expect(parsePositiveInt("9999", 1, 100)).toBe(100);
  });
});
