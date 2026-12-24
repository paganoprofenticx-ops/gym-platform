"use client";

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
import { paymentSchema, type PaymentInput } from "@/lib/validation/billing";
import type { BillingData } from "@/features/billing/queries";

export function PaymentForm({
  onOpenChange,
  students,
  plans,
  defaultStudentId,
}: {
  onOpenChange: (open: boolean) => void;
  students: BillingData["students"];
  plans: BillingData["plans"];
  defaultStudentId?: string;
}) {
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
      period_start: "",
      period_end: "",
      notes: "",
    },
  });

  const studentId = useWatch({ control, name: "student_id" });
  const planId = useWatch({ control, name: "plan_id" }) ?? "";
  const method = useWatch({ control, name: "method" });
  const status = useWatch({ control, name: "status" });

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
            Un pago confirmado activa o renueva la membresía del alumno en forma atómica.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormField label="Alumno" htmlFor="payment-student" error={errors.student_id?.message}>
            <Select
              value={studentId}
              onValueChange={(value) => setValue("student_id", value, { shouldValidate: true })}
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
                const plan = plans.find((item) => item.id === value);
                setValue("plan_id", value);
                if (plan) setValue("amount", plan.price, { shouldValidate: true });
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
                {...register("amount", { valueAsNumber: true })}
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
