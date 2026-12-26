"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/shared/form-field";
import { sendMagicLinkAction, signInAction } from "@/features/auth/actions";
import { forgotPasswordSchema, loginSchema, type LoginInput } from "@/lib/validation/auth";
import { clearPrivatePageCache } from "@/lib/pwa/client";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";

export function LoginForm({ authError = false }: { authError?: boolean }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    authError
      ? "El enlace de acceso es inválido o expiró. Solicitá uno nuevo o ingresá con tu contraseña."
      : null,
  );
  const [magicMode, setMagicMode] = useState(false);
  const [magicEmail, setMagicEmail] = useState("");
  const [magicError, setMagicError] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);
  const [magicPending, setMagicPending] = useState(false);

  // Defensa en profundidad: al llegar a /login se descarta cualquier HTML
  // privado cacheado en este dispositivo antes de abrir otra sesión.
  useEffect(() => {
    void clearPrivatePageCache();
  }, []);

  async function onMagicSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMagicError(null);
    setMagicSent(false);
    const parsed = forgotPasswordSchema.safeParse({ email: magicEmail });
    if (!parsed.success) {
      setMagicError(parsed.error.issues[0]?.message ?? "Ingresá un correo válido");
      return;
    }
    setMagicPending(true);
    try {
      const result = await withTimeout(
        sendMagicLinkAction(parsed.data),
        DEFAULT_TIMEOUT_MS + 2_000,
        "El envío del enlace tardó demasiado. Verificá tu conexión e intentá nuevamente.",
      );
      if (!result.ok) {
        setMagicError(result.error.message);
        return;
      }
      setMagicSent(true);
      toast.success("Enlace de acceso enviado");
    } catch (error) {
      setMagicError(toAppError(error).message);
    } finally {
      setMagicPending(false);
    }
  }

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
      toast.success("Sesión iniciada");
      router.push("/");
      router.refresh();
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
      <CardContent>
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
              <p className="mt-1 font-mono text-[11px] text-amber-400">
                Bloq Mayús activado
              </p>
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

        <div className="mt-5 border-t border-white/[0.08] pt-4">
          {magicMode ? (
            <form onSubmit={onMagicSubmit} className="space-y-3" noValidate>
              <div className="space-y-1">
                <p className="text-sm font-semibold">Acceso sin contraseña</p>
                <p className="text-xs text-muted-foreground">
                  Te enviamos un enlace de un solo uso a tu correo registrado. No crea cuentas nuevas.
                </p>
              </div>
              {magicError ? <Alert variant="destructive">{magicError}</Alert> : null}
              {magicSent ? (
                <Alert>Te enviamos el enlace. Revisá tu correo y la carpeta de spam.</Alert>
              ) : null}
              <FormField label="Correo electrónico" htmlFor="magic_email">
                <Input
                  id="magic_email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="tu@correo.com"
                  value={magicEmail}
                  onChange={(e) => setMagicEmail(e.target.value)}
                  disabled={magicPending}
                />
              </FormField>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setMagicMode(false);
                    setMagicError(null);
                    setMagicSent(false);
                  }}
                  disabled={magicPending}
                >
                  Volver
                </Button>
                <Button type="submit" className="flex-1" disabled={magicPending}>
                  {magicPending ? <Loader2 className="animate-spin" /> : <Mail className="size-4" />}
                  Enviar enlace
                </Button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setMagicMode(true)}
              className="flex w-full items-center justify-center gap-2 text-xs font-medium text-primary/90 transition-colors hover:text-primary hover:underline"
            >
              <Mail className="size-3.5" />
              Enviarme un enlace de acceso (sin contraseña)
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
