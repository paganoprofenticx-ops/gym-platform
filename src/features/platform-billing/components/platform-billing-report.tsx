"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, CircleCheck, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import { Input } from "@/components/ui/input";
import {
  markPlatformSubscriptionPaidAction,
  savePlatformSubscriptionAction,
} from "@/features/platform-billing/actions";
import type { PlatformBillingReportRow } from "@/features/platform-billing/queries";
import {
  platformSubscriptionSchema,
  type PlatformSubscriptionInput,
} from "@/lib/validation/platform-billing";
import { formatCurrencyARS, formatDate } from "@/lib/utils";
import { nextCutoffDate } from "@/lib/billing/cutoff";
import { formatPlatformBillingDate } from "@/lib/billing/platform";

type EditableGym = Pick<PlatformBillingReportRow, "gymId" | "gymName" | "subscription">;

function statusLabel(row: PlatformBillingReportRow): string {
  if (!row.subscription) return "Sin configurar";
  if (row.alertLevel === "cancelled") return "Cancelado";
  if (row.alertLevel === "overdue") {
    const days = Math.abs(row.daysLeft ?? 0);
    return `Vencido hace ${days} ${days === 1 ? "día" : "días"}`;
  }
  if (row.alertLevel === "expiring") {
    if (row.daysLeft === 0) return "Vence hoy";
    if (row.daysLeft === 1) return "Vence mañana";
    return `Vence en ${row.daysLeft} días`;
  }
  return `Al día al ${formatDate(row.subscription.periodEnd)}`;
}

function statusVariant(row: PlatformBillingReportRow) {
  if (row.alertLevel === "overdue") return "destructive" as const;
  if (row.alertLevel === "expiring" || row.alertLevel === "unconfigured") return "outline" as const;
  return "secondary" as const;
}

export function PlatformBillingReport({
  rows,
  today,
}: {
  rows: PlatformBillingReportRow[];
  today: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<EditableGym | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(() => {
    const expiring = rows.filter((row) => row.alertLevel === "expiring");
    const overdue = rows.filter((row) => row.alertLevel === "overdue");
    return {
      expiringCount: expiring.length,
      expiringAmount: expiring.reduce((total, row) => total + (row.subscription?.amount ?? 0), 0),
      overdueCount: overdue.length,
      overdueAmount: overdue.reduce((total, row) => total + (row.subscription?.amount ?? 0), 0),
    };
  }, [rows]);

  function openEditor(row: EditableGym) {
    setError(null);
    setEditing(row);
  }

  function markPaid(row: PlatformBillingReportRow) {
    startTransition(async () => {
      const result = await markPlatformSubscriptionPaidAction(row.gymId);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(
        `Pago registrado para ${row.gymName}. Próximo vencimiento: ${formatPlatformBillingDate(
          result.data.periodEnd,
        )}.`,
      );
      router.refresh();
    });
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const formData = new FormData(event.currentTarget);
    const parsed = platformSubscriptionSchema.safeParse({
      plan_name: formData.get("plan_name"),
      amount: Number(formData.get("amount")),
      currency: "ARS",
      billing_day: Number(formData.get("billing_day")),
      period_start: formData.get("period_start"),
      period_end: formData.get("period_end"),
      status: formData.get("status"),
      notes: formData.get("notes") || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisá los datos ingresados");
      return;
    }
    const input: PlatformSubscriptionInput = parsed.data;
    startTransition(async () => {
      const result = await savePlatformSubscriptionAction(editing.gymId, input);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      toast.success(`Abono actualizado para ${editing.gymName}`);
      setEditing(null);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="size-5 text-primary" />
              Facturación de gimnasios a la plataforma
            </CardTitle>
            <CardDescription className="mt-1">
              Abonos vencidos y próximos a vencer en los siguientes 7 días.
            </CardDescription>
          </div>
        </div>
        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3">
            <p className="text-xs text-muted-foreground">Próximos 7 días</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
              {totals.expiringCount} gimnasios · {formatCurrencyARS(totals.expiringAmount)}
            </p>
          </div>
          <div className="rounded-xl border border-destructive/25 bg-destructive/[0.04] p-3">
            <p className="text-xs text-muted-foreground">Vencidos</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
              {totals.overdueCount} gimnasios · {formatCurrencyARS(totals.overdueAmount)}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState
            icon={CircleCheck}
            title="Todavía no hay gimnasios"
            description="Los gimnasios creados aparecerán en este informe."
          />
        ) : (
          <div className="kinetic-mobile-cards overflow-visible rounded-xl border border-border sm:overflow-x-auto">
            <table className="w-full min-w-0 text-left text-sm sm:min-w-[720px]">
              <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Gimnasio</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Vencimiento</th>
                  <th className="px-4 py-3">Importe</th>
                  <th className="px-4 py-3 text-right">Abono</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.gymId} className="hover:bg-accent/40">
                    <td data-label="Gimnasio" className="px-4 py-3 font-medium">{row.gymName}</td>
                    <td data-label="Estado" className="px-4 py-3">
                      <Badge variant={statusVariant(row)}>{statusLabel(row)}</Badge>
                    </td>
                    <td data-label="Vencimiento" className="px-4 py-3 text-muted-foreground">
                      {row.subscription ? formatDate(row.subscription.periodEnd) : "—"}
                    </td>
                    <td data-label="Importe" className="px-4 py-3 font-mono tabular-nums">
                      {row.subscription ? formatCurrencyARS(row.subscription.amount) : "—"}
                    </td>
                    <td data-label="Abono" className="px-4 py-3">
                      <div className="flex justify-end">
                        <div className="flex flex-wrap justify-end gap-2">
                          {row.subscription ? (
                            <Button
                              size="sm"
                              variant={row.subscription.paid ? "outline" : "default"}
                              onClick={() => markPaid(row)}
                              disabled={pending || row.subscription.paid}
                              title={row.subscription.paid ? "Este vencimiento ya figura como pagado" : undefined}
                            >
                              {row.subscription.paid ? <CircleCheck /> : <Check />}
                              Pagado
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditor(row)}
                            disabled={pending}
                          >
                            {row.subscription ? <Pencil /> : <Plus />}
                            {row.subscription ? "Editar" : "Configurar"}
                          </Button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing?.subscription ? "Editar abono" : "Configurar abono"}</DialogTitle>
            <DialogDescription>
              Fechas e importe del pago de {editing?.gymName ?? "este gimnasio"} a KINETIC.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <form key={editing.gymId} onSubmit={save} className="space-y-4" noValidate>
              {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
              <FormField label="Plan" htmlFor="platform-plan" required>
                <Input
                  id="platform-plan"
                  name="plan_name"
                  defaultValue={editing.subscription?.planName ?? "Abono mensual"}
                  maxLength={80}
                  required
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Importe (ARS)" htmlFor="platform-amount" required>
                  <Input
                    id="platform-amount"
                    name="amount"
                    type="number"
                    min="0"
                    max="100000000"
                    step="0.01"
                    defaultValue={editing.subscription?.amount ?? ""}
                    required
                  />
                </FormField>
                <FormField label="Día de vencimiento" htmlFor="platform-billing-day" required>
                  <Input
                    id="platform-billing-day"
                    name="billing_day"
                    type="number"
                    min="1"
                    max="28"
                    defaultValue={editing.subscription?.billingDay ?? 5}
                    required
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Inicio del período" htmlFor="platform-period-start" required>
                  <Input
                    id="platform-period-start"
                    name="period_start"
                    type="date"
                    defaultValue={editing.subscription?.periodStart ?? today}
                    required
                  />
                </FormField>
                <FormField label="Vencimiento" htmlFor="platform-period-end" required>
                  <Input
                    id="platform-period-end"
                    name="period_end"
                    type="date"
                    defaultValue={
                      editing.subscription?.periodEnd ??
                      nextCutoffDate(today, editing.subscription?.billingDay ?? 5)
                    }
                    required
                  />
                </FormField>
              </div>
              <FormField label="Estado" htmlFor="platform-status">
                <select
                  id="platform-status"
                  name="status"
                  defaultValue={editing.subscription?.status ?? "active"}
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                >
                  <option value="active">Activo</option>
                  <option value="past_due">Vencido</option>
                  <option value="cancelled">Cancelado</option>
                </select>
              </FormField>
              <FormField label="Notas" htmlFor="platform-notes">
                <textarea
                  id="platform-notes"
                  name="notes"
                  defaultValue={editing.subscription?.notes ?? ""}
                  maxLength={500}
                  rows={2}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3.5 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                />
              </FormField>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={pending}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? "Guardando..." : "Guardar abono"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
