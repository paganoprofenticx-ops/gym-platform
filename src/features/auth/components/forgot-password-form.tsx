"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/shared/form-field";
import { requestPasswordResetAction } from "@/features/auth/actions";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/lib/validation/auth";
import { MAIL_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });

  async function onSubmit(values: ForgotPasswordInput) {
    setFormError(null);
    try {
      const result = await withTimeout(
        requestPasswordResetAction(values),
        MAIL_TIMEOUT_MS + 2_000,
        "El servicio de correo no respondió a tiempo. Es posible que la mensajería todavía no esté conectada.",
      );
      if (!result.ok) {
        setFormError(result.error.message);
        return;
      }
      setSent(true);
      toast.success("Solicitud enviada");
    } catch (error) {
      const message = toAppError(error).message;
      setFormError(message);
      toast.error("No se pudo enviar el correo", { description: message });
    }
  }

  return (
    <Card className="kinetic-surface overflow-hidden border-white/[0.1]">
      <div className="h-px w-full bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="font-display text-2xl font-bold tracking-tight">
            Recuperar contraseña
          </CardTitle>
          <span className="flex size-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted-foreground">
            <Mail className="size-4" />
          </span>
        </div>
        <CardDescription>
          Te enviaremos un enlace para definir una nueva contraseña.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <div className="space-y-4">
            <Alert variant="success">
              Si el correo está registrado, vas a recibir las instrucciones en breve. Revisá también
              tu carpeta de spam.
            </Alert>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">
                <ArrowLeft className="size-4" /> Volver al inicio de sesión
              </Link>
            </Button>
          </div>
        ) : (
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
            <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {isSubmitting ? "Enviando…" : "Enviar enlace"}
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href="/login">
                <ArrowLeft className="size-4" /> Volver
              </Link>
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
