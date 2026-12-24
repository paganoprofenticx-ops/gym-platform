"use client";

import { useState, useTransition } from "react";
import { CreditCard, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { startCheckoutAction } from "@/features/billing/actions";
import type { MemberHomeData } from "@/features/member/queries";
import { formatCurrencyARS, formatDate, formatDateTime } from "@/lib/utils";

const PAYMENT_STATUS_MESSAGE: Record<string, string> = {
  exito: "Pago aprobado. Tu membresía se activará en cuanto Mercado Pago confirme el cobro.",
  pendiente: "El pago está en proceso. Te avisaremos cuando se confirme.",
  rechazado: "El pago fue rechazado. Podés intentar nuevamente o comunicate con el gimnasio.",
};

export function MembershipPanel({
  data,
  paymentStatus,
}: {
  data: MemberHomeData;
  paymentStatus?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);

  function beginCheckout(planId: string) {
    setCheckoutPlanId(planId);
    startTransition(async () => {
      const result = await startCheckoutAction(planId);
      if (!result.ok) {
        toast.error(result.error.message);
        setCheckoutPlanId(null);
        return;
      }
      window.location.assign(result.data.initPoint);
    });
  }

  const message = paymentStatus ? PAYMENT_STATUS_MESSAGE[paymentStatus] : undefined;
  const plans = data.plans ?? [];
  const payments = data.payments ?? [];

  return (
    <div className="space-y-4">
      {message ? (
        <div className="rounded-xl border border-primary/30 bg-accent/40 p-3 text-xs">{message}</div>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Tu membresía</CardTitle>
        </CardHeader>
        <CardContent>
          {data.membership ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{data.membership.plan_name}</span>
                <Badge>{data.membership.status === "active" ? "Activa" : data.membership.status}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {formatDate(data.membership.start_date)} → {formatDate(data.membership.end_date)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No tenés una membresía activa. Elegí un plan para inscribirte o comunicate con el
              gimnasio.
            </p>
          )}
        </CardContent>
      </Card>

      {plans.length ? (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Planes disponibles
          </h2>
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                    <CardDescription>{plan.description ?? `${plan.duration_days} días`}</CardDescription>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-primary tabular-nums">
                      {formatCurrencyARS(plan.price)}
                    </p>
                    <p className="text-xs text-muted-foreground">{plan.duration_days} días</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {plan.benefits.length ? (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {plan.benefits.map((benefit) => (
                      <li key={benefit}>· {benefit}</li>
                    ))}
                  </ul>
                ) : null}
                {data.mercadopagoConfigured ? (
                  <Button
                    size="sm"
                    className="w-full"
                    disabled={pending}
                    onClick={() => beginCheckout(plan.id)}
                  >
                    {checkoutPlanId === plan.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ExternalLink className="size-4" />
                    )}
                    {data.membership ? "Renovar con Mercado Pago" : "Pagar con Mercado Pago"}
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Los pagos online no están habilitados. Comunicate con el gimnasio para abonar.
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Pagos confirmados</CardTitle>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="Sin pagos registrados"
              description="Acá vas a ver tus cobros confirmados."
            />
          ) : (
            <div className="divide-y divide-border">
              {payments.map((payment) => (
                <div key={payment.id} className="flex items-center justify-between py-2 text-sm">
                  <div>
                    <p className="font-medium tabular-nums">{formatCurrencyARS(payment.amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(payment.paid_at)} · {payment.provider ?? payment.method}
                    </p>
                  </div>
                  <Badge variant="outline">Confirmado</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
