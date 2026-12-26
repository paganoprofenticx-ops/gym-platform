import { LoginForm } from "@/features/auth/components/login-form";

export const metadata = { title: "Iniciar sesión · KINETIC" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <LoginForm
      authError={error === "auth" ? "auth" : error === "not_invited" ? "not_invited" : null}
    />
  );
}
