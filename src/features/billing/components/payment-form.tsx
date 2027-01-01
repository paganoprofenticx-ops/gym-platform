"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/shared/form-field";
import { savePaymentAction } from "@/features/billing/actions";
import { calculateProration } from "@/lib/billing/cutoff";
import { todayInTimeZone } from "@/lib/training/schedule";
import { formatCurrencyARS, formatDate } from "@/lib/utils";
import { paymentSchema, type PaymentInput } from "@/lib/validation/billing";
import type { BillingData } from "@/features/billing/queries";

export function PaymentForm({
  onOpenChange,
  students,
  plans,
  memberships,
  billingCutoffDay,
  defaultStudentId,
}: {
  onOpenChange: (open: boolean) => void;
  students: BillingData["students"];
  plans: BillingData["plans"];
  memberships: BillingData["memberships"];
  billingCutoffDay: number;
  defaultStudentId?: string;
}) {
  const [amountEdited, setAmountEdited] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PaymentInput>({
    resolver: zodResolver(paymentSchema) as Resolver<PaymentInput>,
    defaultValues: {
      student_id: defaultStudentId ?? "",
      plan_id: "",
      amount: 0,
      currency: "ARS",
      paid_at: new Date().toISOString(),
      method: "cash",
      status: "confirmed",
      period_start: todayInTimeZone(),
      period_end: "",
      notes: "",
    },
  });

  const studentId = useWatch({ control, name: "student_id" });
  const planId = useWatch({ control, name: "plan_id" }) ?? "";
  const method = useWatch({ control, name: "method" });
  const status = useWatch({ control, name: "status" });
  const periodStart = useWatch({ control, name: "period_start" }) ?? "";

  const selectedPlan = plans.find((plan) => plan.id === planId);
  const activeMembershipEndDate = useMemo(() => {
    const today = todayInTimeZone();
    return (
      memberships
        .filter(
          (m) => m.student_id === studentId && m.status === "active" && m.end_date >= today,
        )
        .sort((a, b) => b.end_date.localeCompare(a.end_date))[0]?.end_date ?? null
    );
  }, [memberships, studentId]);

  const proration = useMemo(
    () =>
      selectedPlan && /^\d{4}-\d{2}-\d{2}$/.test(periodStart)
        ? calculateProration({
            planPrice: selectedPlan.price,
            durationDays: selectedPlan.duration_days,
            startDate: periodStart,
            cutoffDay: billingCutoffDay,
            activeMembershipEndDate,
          })
        : null,
    [selectedPlan, periodStart, billingCutoffDay, activeMembershipEndDate],
  );

  useEffect(() => {
    if (!proration) return;
    setValue("period_end", proration.endDate);
    if (!amountEdited) setValue("amount", proration.amount);
  }, [proration, amountEdited, setValue]);

  const amountField = register("amount", { valueAsNumber: true });

  async function onSubmit(values: PaymentInput) {
    const result = await savePaymentAction(values);
    if (!result.ok) {
      if (result.error.fieldErrors) {
        for (const [field, messages] of Object.entries(result.error.fieldErrors)) {
          setError(field as keyof PaymentInput, { message: messages[0] });
        }
      }
      toast.error(result.error.message);
      return;
    }
    toast.success(
      values.status === "confirmed"
        ? "Pago confirmado y membresía actualizada"
        : "Pago registrado como pendiente",
    );
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar pago manual</DialogTitle>
          <DialogDescription>
            Un pago confirmado activa o renueva la membresía hasta el corte mensual del día{" "}
            {billingCutoffDay}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <input type="hidden" {...register("period_end")} />
          <FormField label="Alumno" htmlFor="payment-student" error={errors.student_id?.message}>
            <Select
              value={studentId}
              onValueChange={(value) => {
                setAmountEdited(false);
                setValue("student_id", value, { shouldValidate: true });
              }}
            >
              <SelectTrigger id="payment-student">
                <SelectValue placeholder="Seleccioná un alumno" />
              </SelectTrigger>
              <SelectContent>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.first_name} {student.last_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Plan" htmlFor="payment-plan" error={errors.plan_id?.message}>
            <Select
              value={planId}
              onValueChange={(value) => {
                setAmountEdited(false);
                setValue("plan_id", value, { shouldValidate: true });
              }}
            >
              <SelectTrigger id="payment-plan">
                <SelectValue placeholder="Opcional (requerido si se confirma)" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((plan) => (
                  <SelectItem key={plan.id} value={plan.id}>
                    {plan.name} · ${plan.price}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Importe (ARS)" htmlFor="payment-amount" error={errors.amount?.message}>
              <Input
                id="payment-amount"
                type="number"
                step="0.01"
                min="0"
                {...amountField}
                onChange={(event) => {
                  setAmountEdited(true);
                  void amountField.onChange(event);
                }}
              />
            </FormField>
            <FormField label="Método" htmlFor="payment-method" error={errors.method?.message}>
              <Select
                value={method}
                onValueChange={(value) =>
                  setValue("method", value as PaymentInput["method"], { shouldValidate: true })
                }
              >
                <SelectTrigger id="payment-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Efectivo</SelectItem>
                  <SelectItem value="transfer">Transferencia</SelectItem>
                  <SelectItem value="card">Tarjeta</SelectItem>
                  <SelectItem value="other">Otro</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Estado" htmlFor="payment-status" error={errors.status?.message}>
              <Select
                value={status}
                onValueChange={(value) =>
                  setValue("status", value as PaymentInput["status"], { shouldValidate: true })
                }
              >
                <SelectTrigger id="payment-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="confirmed">Confirmado</SelectItem>
                  <SelectItem value="pending">Pendiente</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Período abonado" htmlFor="payment-period-start">
              <Input id="payment-period-start" type="date" {...register("period_start")} />
            </FormField>
          </div>
          {proration ? (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                Vence el {formatDate(proration.endDate)}
                {proration.isProrated
                  ? ` · Proporcional: ${proration.chargedDays} de ${proration.cycleDays} días`
                  : " · Cuota completa"}
              </p>
              <p>
                Importe sugerido: {formatCurrencyARS(proration.amount)}
                {amountEdited ? " (ajustaste el importe manualmente)" : " (se precarga automáticamente)"}
              </p>
            </div>
          ) : null}
          <FormField label="Notas" htmlFor="payment-notes" error={errors.notes?.message}>
            <Input id="payment-notes" placeholder="Referencia, comprobante, etc." {...register("notes")} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
