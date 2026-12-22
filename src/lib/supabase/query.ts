/** Sanitiza texto para usarlo dentro de un filtro `.or()` de PostgREST. */
export function sanitizeOrValue(value: string): string {
  return value.replace(/[,()%*\\."']/g, " ").trim();
}

export function parsePositiveInt(value: string | undefined, fallback: number, max = 100): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}
