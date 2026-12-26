"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { updateMyProfileAction } from "@/features/profile/actions";
import { myProfileSchema, type MyProfileInput } from "@/lib/validation/profile";
import type { MyProfile } from "@/features/profile/queries";

export function ProfileForm({ profile }: { profile: MyProfile }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<MyProfileInput>({
    resolver: zodResolver(myProfileSchema),
    defaultValues: {
      first_name: profile.first_name,
      last_name: profile.last_name,
      phone: profile.phone ?? "",
      address: profile.address ?? "",
    },
  });

  async function onSubmit(values: MyProfileInput) {
    setServerError(null);
    const result = await updateMyProfileAction(values);
    if (!result.ok) {
      setServerError(result.error.message);
      return;
    }
    toast.success("Perfil actualizado");
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Mis datos personales</CardTitle>
        <CardDescription>
          Actualizá tu nombre, teléfono y dirección. El correo se gestiona desde tu cuenta.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          {serverError ? <p className="text-sm text-destructive" role="alert">{serverError}</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="first_name" error={errors.first_name?.message}>
              <Input id="first_name" autoComplete="given-name" {...register("first_name")} />
            </FormField>
            <FormField label="Apellido" htmlFor="last_name" error={errors.last_name?.message}>
              <Input id="last_name" autoComplete="family-name" {...register("last_name")} />
            </FormField>
          </div>
          <FormField label="Teléfono" htmlFor="phone" error={errors.phone?.message} hint="Opcional">
            <Input id="phone" type="tel" autoComplete="tel" placeholder="+54 9 11 ..." {...register("phone")} />
          </FormField>
          {profile.role === "student" ? (
            <FormField label="Dirección" htmlFor="address" error={errors.address?.message} hint="Opcional">
              <Input id="address" autoComplete="street-address" {...register("address")} />
            </FormField>
          ) : null}
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs text-muted-foreground">
            Correo de acceso: <span className="font-medium text-foreground/90">{profile.email ?? "Sin correo"}</span>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting || !isDirty}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : <Save className="size-4" />}
              Guardar cambios
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
