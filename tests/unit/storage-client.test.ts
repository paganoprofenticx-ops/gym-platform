import { describe, expect, it } from "vitest";
import { storageApiUrl } from "@/lib/storage/client";

describe("URL base de Storage", () => {
  it("incluye /storage/v1 y evita barras duplicadas", () => {
    expect(storageApiUrl("https://example.supabase.co")).toBe(
      "https://example.supabase.co/storage/v1",
    );
    expect(storageApiUrl("https://example.supabase.co/")).toBe(
      "https://example.supabase.co/storage/v1",
    );
  });
});
