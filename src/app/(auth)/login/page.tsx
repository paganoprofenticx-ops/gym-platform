import { LoginForm } from "@/features/auth/components/login-form";
import { getCurrentTenantBranding } from "@/lib/tenancy/server";

export async function generateMetadata() {
  const tenant = await getCurrentTenantBranding();
  return { title: tenant ? `Ingresar · ${tenant.name}` : "Iniciar sesión · KINETIC" };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string }>;
}) {
  const { error, reason } = await searchParams;
  return (
    <LoginForm
      authError={error === "auth" ? "auth" : error === "not_invited" ? "not_invited" : null}
      expired={reason === "expired"}
    />
  );
}
