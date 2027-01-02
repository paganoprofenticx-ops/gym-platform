import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_EXERCISES } from "@/lib/catalog/exercise-catalog";

describe("media del catálogo base de ejercicios", () => {
  it("asocia cada GIF provisto a un ejercicio y conserva sin imagen solo movilidad de cadera", () => {
    const withoutImage = DEFAULT_EXERCISES.filter((exercise) => !exercise.media_path);

    expect(withoutImage.map((exercise) => exercise.name)).toEqual(["Movilidad de cadera"]);
    for (const exercise of DEFAULT_EXERCISES) {
      if (!exercise.media_path) continue;
      const filename = decodeURIComponent(exercise.media_path.replace(/^\/imagenes\//, ""));
      expect(existsSync(resolve(process.cwd(), "public", "imagenes", filename))).toBe(true);
    }
  });

  it("incluye Peck deck y excluye el estiramiento de isquiotibiales", () => {
    const names = DEFAULT_EXERCISES.map((exercise) => exercise.name);
    expect(names).toContain("Peck deck");
    expect(names).not.toContain("Estiramiento de isquiotibiales");
  });
});
