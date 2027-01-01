"use client";

import { CreditCard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { describeExpiryDate, daysUntilDate } from "@/lib/billing/expiry";
import type { MemberHomeData } from "@/features/member/queries";
import { todayInTimeZone } from "@/lib/training/schedule";
import { formatCurrencyARS, formatDate, formatDateTime } from "@/lib/utils";

export function MembershipPanel({ data }: { data: MemberHomeData }) {
  const plans = data.plans ?? [];
  const payments = data.payments ?? [];
  const today = todayInTimeZone(data.training.gymTimezone);
  const daysLeft = data.membership ? daysUntilDate(data.membership.end_date, today) : null;

  return (
    <div className="space-y-4">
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
              <p
                className={`text-xs font-medium ${
                  daysLeft !== null && daysLeft <= 7 ? "text-amber-300" : "text-muted-foreground"
                }`}
              >
                {describeExpiryDate(data.membership.end_date, today, formatDate(data.membership.end_date))}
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
              {plan.benefits.length ? (
                <CardContent>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {plan.benefits.map((benefit) => (
                      <li key={benefit}>· {benefit}</li>
                    ))}
                  </ul>
                </CardContent>
              ) : null}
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
