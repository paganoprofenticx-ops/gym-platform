"use client";

import { useState, useTransition } from "react";
import { CreditCard, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { startCheckoutAction } from "@/features/billing/actions";
import type { MemberHomeData } from "@/features/member/queries";
import { PAYMENT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";
import { formatCurrencyARS, formatDate, formatDateTime } from "@/lib/utils";

const PAYMENT_STATUS_META: Record<string, { message: string; variant: "success" | "warning" | "destructive" }> = {
  exito: {
    message: "Pago aprobado. Tu membresía se activará en cuanto Mercado Pago confirme el cobro.",
    variant: "success",
  },
  pendiente: {
    message: "El pago está en proceso. Te avisaremos cuando se confirme.",
    variant: "warning",
  },
  rechazado: {
    message: "El pago fue rechazado. Podés intentar nuevamente o comunicate con el gimnasio.",
    variant: "destructive",
  },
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
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  function beginCheckout(planId: string) {
    setCheckoutError(null);
    setCheckoutPlanId(planId);
    startTransition(async () => {
      try {
        const result = await withTimeout(
          startCheckoutAction(planId),
          PAYMENT_TIMEOUT_MS + 3_000,
          "Mercado Pago tardó demasiado en responder. Verificá tu conexión e intentá nuevamente.",
        );
        if (!result.ok) {
          setCheckoutError(result.error.message);
          toast.error(result.error.message);
          setCheckoutPlanId(null);
          return;
        }
        window.location.assign(result.data.initPoint);
      } catch (error) {
        const message = toAppError(error).message;
        setCheckoutError(message);
        toast.error(message);
        setCheckoutPlanId(null);
      }
    });
  }

  const statusMeta = paymentStatus ? PAYMENT_STATUS_META[paymentStatus] : undefined;
  const plans = data.plans ?? [];
  const payments = data.payments ?? [];

  return (
    <div className="space-y-4">
      {statusMeta ? <Alert variant={statusMeta.variant} className="text-xs">{statusMeta.message}</Alert> : null}
      {checkoutError ? <Alert variant="destructive" className="text-xs">{checkoutError}</Alert> : null}

      <Card className="kinetic-surface">
        <CardHeader className="pb-2">
          <CardTitle className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Tu membresía
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.membership ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-bold">{data.membership.plan_name}</span>
                <Badge>{data.membership.status === "active" ? "Activa" : data.membership.status}</Badge>
              </div>
              <p className="font-mono text-xs text-muted-foreground">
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
          <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Planes disponibles
          </h2>
          {plans.map((plan) => (
            <Card key={plan.id} className="overflow-hidden transition-colors hover:border-primary/30">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                    <CardDescription>{plan.description ?? `${plan.duration_days} días`}</CardDescription>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-bold text-primary tabular-nums">
                      {formatCurrencyARS(plan.price)}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {plan.duration_days} días
                    </p>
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
                    {checkoutPlanId === plan.id
                      ? "Conectando con Mercado Pago…"
                      : data.membership
                        ? "Renovar con Mercado Pago"
                        : "Pagar con Mercado Pago"}
                  </Button>
                ) : (
                  <Alert variant="warning" className="text-xs">
                    Los pagos online no están habilitados todavía. Comunicate con el gimnasio para
                    abonar.
                  </Alert>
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
            <div className="divide-y divide-white/[0.06]">
              {payments.map((payment) => (
                <div key={payment.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-mono font-semibold tabular-nums">
                      {formatCurrencyARS(payment.amount)}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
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
