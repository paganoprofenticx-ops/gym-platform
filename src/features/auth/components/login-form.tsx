"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/shared/form-field";
import { signInAction } from "@/features/auth/actions";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { clearPrivatePageCache } from "@/lib/pwa/client";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";

export function LoginForm({
  authError = null,
  expired = false,
}: {
  authError?: "auth" | "not_invited" | null;
  expired?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    authError === "not_invited"
      ? "Tu cuenta no está invitada ni asignada a ningún gimnasio. Pedile acceso al administrador de tu sede."
      : expired
        ? "El enlace venció. Pedile al administrador que te reenvíe la invitación, o ingresá con tu contraseña."
        : authError === "auth"
          ? "El enlace de acceso es inválido o expiró. Pedile al administrador que te reenvíe la invitación o ingresá con tu contraseña."
          : null,
  );

  // Defensa en profundidad: al llegar a /login se descarta cualquier HTML
  // privado cacheado en este dispositivo antes de abrir otra sesión.
  useEffect(() => {
    void clearPrivatePageCache();
  }, []);

  // Si el enlace trae tokens en #access_token, el manejador de hash los está
  // validando; no mostramos el aviso de "enlace inválido" mientras se procesa.
  useEffect(() => {
    const clearError = () => setFormError(null);
    window.addEventListener("kinetic:auth-hash-detected", clearError);
    return () => window.removeEventListener("kinetic:auth-hash-detected", clearError);
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginInput) {
    setFormError(null);
    try {
      const result = await withTimeout(
        signInAction(values),
        DEFAULT_TIMEOUT_MS + 2_000,
        "El inicio de sesión tardó demasiado en responder. Revisá tu conexión e intentá nuevamente.",
      );
      if (!result.ok) {
        setFormError(result.error.message);
        return;
      }
      // Navegación completa (no RSC) para que el Service Worker controle el
      // documento y guarde la página privada en caché: así se puede reabrir la
      // app sin conexión en el primer ingreso, sin necesitar una recarga extra.
      toast.success("Sesión iniciada");
      if ("serviceWorker" in navigator) {
        await Promise.race([
          navigator.serviceWorker.ready.catch(() => null),
          new Promise((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      }
      window.location.assign(result.data);
    } catch (error) {
      setFormError(toAppError(error).message);
    }
  }

  return (
    <Card className="kinetic-surface overflow-hidden border-white/[0.1]">
      <div className="h-px w-full bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="font-display text-2xl font-bold tracking-tight">Iniciá sesión</CardTitle>
          <span className="flex size-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted-foreground">
            <LockKeyhole className="size-4" />
          </span>
        </div>
        <CardDescription>Accedé a tu espacio de entrenamiento o gestión.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError ? <Alert variant="destructive">{formError}</Alert> : null}

          <FormField label="Correo electrónico" htmlFor="email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="tu@correo.com"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
          </FormField>

          <FormField label="Contraseña" htmlFor="password" error={errors.password?.message}>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                className="pr-11"
                aria-invalid={Boolean(errors.password)}
                onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {capsLock ? (
              <p className="mt-1 font-mono text-[11px] text-amber-400">Bloq Mayús activado</p>
            ) : null}
          </FormField>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary/90 transition-colors hover:text-primary hover:underline"
            >
              Olvidé mi contraseña
            </Link>
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : null}
            Ingresar
            {!isSubmitting ? <ArrowRight className="size-4" /> : null}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
