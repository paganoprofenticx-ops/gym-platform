/** Cliente liviano de Storage para subidas con URL firmada desde el navegador. */

/** `StorageClient` no agrega `/storage/v1`; hay que incluirlo en la URL base. */
export function storageApiUrl(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1`;
}

export async function getStorageClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) throw new Error("Variable de entorno faltante: NEXT_PUBLIC_SUPABASE_URL");
  // @supabase/storage-js pesa ~116 KB: solo se carga cuando se sube un archivo.
  const { StorageClient } = await import("@supabase/storage-js");
  return new StorageClient(storageApiUrl(supabaseUrl));
}
