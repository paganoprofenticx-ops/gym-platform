"use client";

import { useState, useTransition } from "react";
import {
  BadgeCheck,
  CreditCard,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PlanForm } from "@/features/billing/components/plan-form";
import { MembershipForm } from "@/features/billing/components/membership-form";
import { PaymentForm } from "@/features/billing/components/payment-form";
import {
  cancelMembershipAction,
  confirmPaymentAction,
  refreshMembershipStatusesAction,
  updateBillingCutoffDayAction,
  voidPaymentAction,
} from "@/features/billing/actions";
import type { BillingData, BillingPlan } from "@/features/billing/queries";
import { formatCurrencyARS, formatDate, formatDateTime } from "@/lib/utils";
import type { MembershipStatus, PaymentStatus } from "@/types/database";

type Tab = "planes" | "membresias" | "pagos";

const MEMBERSHIP_LABEL: Record<MembershipStatus, string> = {
  active: "Activa",
  expired: "Vencida",
  cancelled: "Cancelada",
};

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  void: "Anulado",
  refunded: "Reembolsado",
};

export function BillingManager({
  data,
  defaultStudentId,
}: {
  data: BillingData;
  defaultStudentId?: string;
}) {
  const [tab, setTab] = useState<Tab>(defaultStudentId ? "membresias" : "planes");
  const [planFormOpen, setPlanFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<BillingPlan | null>(null);
  const [membershipFormOpen, setMembershipFormOpen] = useState(false);
  const [paymentFormOpen, setPaymentFormOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<string | null>(null);
  const [cutoffDay, setCutoffDay] = useState(data.billingCutoffDay);
  const [pending, startTransition] = useTransition();

  function saveCutoff() {
    startTransition(async () => {
      const result = await updateBillingCutoffDayAction(cutoffDay);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Corte mensual configurado para el día ${cutoffDay}`);
    });
  }

  function refreshExpirations() {
    startTransition(async () => {
      const result = await refreshMembershipStatusesAction();
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Vencimientos actualizados");
    });
  }

  function confirmPayment(id: string) {
    startTransition(async () => {
      const result = await confirmPaymentAction(id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Pago confirmado y membresía actualizada");
    });
  }

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "planes", label: "Planes", count: data.plans.length },
    { key: "membresias", label: "Membresías", count: data.memberships.length },
    { key: "pagos", label: "Pagos", count: data.payments.length },
  ];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Membresías y pagos</h1>
          <p className="text-sm text-muted-foreground">
            Corte mensual el día {data.billingCutoffDay} de cada mes; los cobros confirmados activan
            o renuevan la membresía hasta ese día.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
            <span>Día de corte</span>
            <select
              aria-label="Día de corte mensual"
              value={cutoffDay}
              disabled={pending}
              onChange={(event) => setCutoffDay(Number(event.target.value))}
              className="rounded bg-transparent font-mono text-sm font-semibold text-foreground focus:outline-none"
            >
              {Array.from({ length: 28 }, (_, index) => index + 1).map((day) => (
                <option key={day} value={day}>
                  Día {day}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || cutoffDay === data.billingCutoffDay}
            onClick={saveCutoff}
          >
            Guardar corte
          </Button>
          <Badge variant={data.mercadopagoConfigured ? "default" : "outline"}>
            {data.mercadopagoConfigured ? "Mercado Pago configurado" : "Mercado Pago sin configurar"}
          </Badge>
          <Button variant="outline" onClick={refreshExpirations} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Actualizar vencimientos
          </Button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === item.key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {item.label} <span className="ml-1 opacity-70">{item.count}</span>
          </button>
        ))}
      </div>

      {tab === "planes" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Planes de membresía</CardTitle>
              <CardDescription>Precios en ARS y duración de cada abono.</CardDescription>
            </div>
            <Button
              size="sm"
              className="sm:shrink-0"
              onClick={() => {
                setEditingPlan(null);
                setPlanFormOpen(true);
              }}
            >
              <Plus /> Nuevo plan
            </Button>
          </CardHeader>
          <CardContent>
            {data.plans.length === 0 ? (
              <EmptyState icon={Layers} title="Todavía no creaste planes" description="Creá el primer plan para ofrecer membresías." />
            ) : (
              <div className="divide-y divide-border">
                {data.plans.map((plan) => (
                  <div key={plan.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{plan.name}</span>
                        <Badge variant={plan.is_active ? "default" : "outline"}>
                          {plan.is_active ? "Activo" : "Inactivo"}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {formatCurrencyARS(plan.price)} · {plan.duration_days} días
                        {plan.training_frequency ? ` · ${plan.training_frequency}x por semana` : ""}
                        {plan.description ? ` · ${plan.description}` : ""}
                      </p>
                      {plan.benefits.length ? (
                        <p className="text-xs text-muted-foreground">{plan.benefits.join(" · ")}</p>
                      ) : null}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingPlan(plan);
                        setPlanFormOpen(true);
                      }}
                    >
                      <Pencil /> Editar
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "membresias" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Membresías de alumnos</CardTitle>
              <CardDescription>Vencimientos, renovaciones y cancelaciones.</CardDescription>
            </div>
            <Button size="sm" className="sm:shrink-0" onClick={() => setMembershipFormOpen(true)}>
              <Plus /> Asignar membresía
            </Button>
          </CardHeader>
          <CardContent>
            {data.memberships.length === 0 ? (
              <EmptyState icon={BadgeCheck} title="Sin membresías" description="Asigná un plan o registrá un pago confirmado." />
            ) : (
              <div className="divide-y divide-border">
                {data.memberships.map((membership) => (
                  <div key={membership.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{membership.student_name}</span>
                        <Badge
                          variant={
                            membership.status === "active"
                              ? "default"
                              : membership.status === "expired"
                                ? "destructive"
                                : "outline"
                          }
                        >
                          {MEMBERSHIP_LABEL[membership.status]}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {membership.plan_name} · Inicio {formatDate(membership.start_date)} · Vence{" "}
                        {formatDate(membership.end_date)}
                      </p>
                    </div>
                    {membership.status === "active" ? (
                      <Button variant="outline" size="sm" onClick={() => setCancelTarget(membership.id)}>
                        <XCircle /> Cancelar
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "pagos" ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Historial de pagos</CardTitle>
              <CardDescription>
                Cobros manuales y pagos verificados por Mercado Pago (webhook firmado).
              </CardDescription>
            </div>
            <Button size="sm" className="sm:shrink-0" onClick={() => setPaymentFormOpen(true)}>
              <Plus /> Registrar pago
            </Button>
          </CardHeader>
          <CardContent>
            {data.payments.length === 0 ? (
              <EmptyState icon={CreditCard} title="Sin pagos registrados" description="Registrá un cobro manual o esperá un checkout." />
            ) : (
              <div className="divide-y divide-border">
                {data.payments.map((payment) => (
                  <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{payment.student_name}</span>
                        <span className="font-medium text-primary">{formatCurrencyARS(payment.amount)}</span>
                        <Badge
                          variant={
                            payment.status === "confirmed"
                              ? "default"
                              : payment.status === "pending"
                                ? "outline"
                                : "destructive"
                          }
                        >
                          {PAYMENT_LABEL[payment.status]}
                        </Badge>
                        {payment.provider ? <Badge variant="secondary">{payment.provider}</Badge> : null}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Fecha de pago: {formatDateTime(payment.paid_at)} · {payment.method}
                        {payment.plan_name ? ` · ${payment.plan_name}` : ""}
                        {payment.notes ? ` · ${payment.notes}` : ""}
                      </p>
                    </div>
                    {payment.status === "pending" ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => confirmPayment(payment.id)} disabled={pending}>
                          Confirmar
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setVoidTarget(payment.id)}>
                          Anular
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {planFormOpen ? (
        <PlanForm
          key={editingPlan?.id ?? "new"}
          onOpenChange={setPlanFormOpen}
          plan={editingPlan}
        />
      ) : null}
      {membershipFormOpen ? (
        <MembershipForm
          onOpenChange={setMembershipFormOpen}
          students={data.students}
          plans={data.plans}
          billingCutoffDay={data.billingCutoffDay}
          defaultStudentId={defaultStudentId}
        />
      ) : null}
      {paymentFormOpen ? (
        <PaymentForm
          onOpenChange={setPaymentFormOpen}
          students={data.students}
          plans={data.plans}
          memberships={data.memberships}
          billingCutoffDay={data.billingCutoffDay}
          defaultStudentId={defaultStudentId}
        />
      ) : null}
      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title="Cancelar membresía"
        description="La membresía dejará de estar activa. Esta acción no elimina el historial de pagos."
        confirmLabel="Cancelar membresía"
        action={async () => {
          const result = await cancelMembershipAction(cancelTarget!);
          if (!result.ok) toast.error(result.error.message);
          return result;
        }}
      />
      <ConfirmDialog
        open={voidTarget !== null}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        title="Anular pago pendiente"
        description="El pago quedará anulado y no activará ninguna membresía."
        confirmLabel="Anular pago"
        action={async () => {
          const result = await voidPaymentAction(voidTarget!);
          if (!result.ok) toast.error(result.error.message);
          return result;
        }}
      />
    </>
  );
}
