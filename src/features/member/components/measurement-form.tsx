"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { saveMeasurementAction } from "@/features/member/actions";
import { measurementSchema, type MeasurementInput } from "@/lib/validation/member";

function todayAR(): string {
  // Fecha actual en America/Argentina/Buenos_Aires (YYYY-MM-DD).
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function MeasurementForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<MeasurementInput>({
    resolver: zodResolver(measurementSchema),
    defaultValues: {
      measured_at: todayAR(),
      weight: null,
      height_cm: null,
      body_fat_pct: null,
      waist_cm: null,
      notes: null,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await saveMeasurementAction(values);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Medición registrada");
      form.reset({ ...form.getValues(), notes: null });
      setOpen(false);
      router.refresh();
    });
  });

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus />
        Registrar medición
      </Button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-border bg-card p-3">
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Fecha" htmlFor="measured_at" error={form.formState.errors.measured_at?.message}>
          <Input id="measured_at" type="date" {...form.register("measured_at")} />
        </FormField>
        <FormField
          label="Peso (kg)"
          htmlFor="weight"
          error={form.formState.errors.weight?.message}
        >
          <Input
            id="weight"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="75.5"
            {...form.register("weight", { setValueAs: (v) => (v === "" ? null : Number(v)) })}
          />
        </FormField>
        <FormField
          label="Altura (cm)"
          htmlFor="height_cm"
          error={form.formState.errors.height_cm?.message}
        >
          <Input
            id="height_cm"
            type="number"
            step="0.1"
            min="0"
            inputMode="decimal"
            placeholder="178"
            {...form.register("height_cm", { setValueAs: (v) => (v === "" ? null : Number(v)) })}
          />
        </FormField>
        <FormField
          label="% Grasa"
          htmlFor="body_fat_pct"
          error={form.formState.errors.body_fat_pct?.message}
        >
          <Input
            id="body_fat_pct"
            type="number"
            step="0.1"
            min="0"
            max="100"
            inputMode="decimal"
            placeholder="18"
            {...form.register("body_fat_pct", { setValueAs: (v) => (v === "" ? null : Number(v)) })}
          />
        </FormField>
        <FormField
          label="Cintura (cm)"
          htmlFor="waist_cm"
          error={form.formState.errors.waist_cm?.message}
        >
          <Input
            id="waist_cm"
            type="number"
            step="0.1"
            min="0"
            inputMode="decimal"
            placeholder="82"
            {...form.register("waist_cm", { setValueAs: (v) => (v === "" ? null : Number(v)) })}
          />
        </FormField>
      </div>
      <FormField label="Notas" htmlFor="measurement_notes" error={form.formState.errors.notes?.message}>
        <Input id="measurement_notes" placeholder="Opcional" {...form.register("notes")} />
      </FormField>
      {typeof form.formState.errors.root?.message === "string" ? (
        <p className="text-xs text-destructive" role="alert">
          {form.formState.errors.root.message}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Guardar
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
