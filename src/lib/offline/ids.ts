/**
 * Genera un UUID determinístico a partir de una semilla estable (por ejemplo
 * `client_uuid + posición + nro de serie`). Se usa únicamente como clave de
 * idempotencia para que el mismo entrenamiento offline se sincronice sin
 * duplicados; no es un identificador criptográfico ni un secreto.
 */
function hash32(input: string, salt: number): number {
  let hash = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  // Mezcla final (avalanche) para distribuir bits aunque las semillas se parezcan.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function deterministicUuid(seed: string): string {
  const hex = [0, 1, 2, 3]
    .map((index) => hash32(seed, Math.imul(index + 1, 0x9e3779b9)).toString(16).padStart(8, "0"))
    .join("");
  const variant = ((Number.parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

export function workoutExerciseId(clientUuid: string, position: number): string {
  return deterministicUuid(`kinetic:workout_exercise:${clientUuid}:${position}`);
}

export function workoutSetClientId(
  clientUuid: string,
  position: number,
  setNumber: number,
): string {
  return deterministicUuid(`kinetic:workout_set:${clientUuid}:${position}:${setNumber}`);
}
