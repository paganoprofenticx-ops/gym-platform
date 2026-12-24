"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/shared/form-field";
import { updatePasswordAction } from "@/features/auth/actions";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validation/auth";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";

export function ResetPasswordForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema) });

  async function onSubmit(values: ResetPasswordInput) {
    setFormError(null);
    try {
      const result = await withTimeout(
        updatePasswordAction(values),
        DEFAULT_TIMEOUT_MS + 2_000,
        "No pudimos guardar tu contraseña a tiempo. Intentá nuevamente.",
      );
      if (!result.ok) {
        setFormError(result.error.message);
        return;
      }
      toast.success("Contraseña actualizada");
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
          <CardTitle className="font-display text-2xl font-bold tracking-tight">
            Definí tu contraseña
          </CardTitle>
          <span className="flex size-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted-foreground">
            <KeyRound className="size-4" />
          </span>
        </div>
        <CardDescription>Mínimo 8 caracteres, una mayúscula y un número.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError ? <Alert variant="destructive">{formError}</Alert> : null}
          <FormField label="Nueva contraseña" htmlFor="password" error={errors.password?.message}>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="pr-11"
                aria-invalid={Boolean(errors.password)}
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
          </FormField>
          <FormField
            label="Confirmar contraseña"
            htmlFor="confirmPassword"
            error={errors.confirmPassword?.message}
          >
            <Input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              {...register("confirmPassword")}
            />
          </FormField>
          <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : null}
            Guardar contraseña
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
