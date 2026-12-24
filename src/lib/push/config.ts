// Configuración VAPID: las claves privadas jamás se exponen al cliente.
function clean(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed && !trimmed.startsWith("<") ? trimmed : null;
}

export function getVapidPublicKey(): string | null {
  return clean(process.env.VAPID_PUBLIC_KEY);
}

export function getVapidPrivateKey(): string | null {
  return clean(process.env.VAPID_PRIVATE_KEY);
}

export function getVapidSubject(): string | null {
  return clean(process.env.VAPID_SUBJECT);
}

export function isPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && getVapidPrivateKey() && getVapidSubject());
}
