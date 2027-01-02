import type { ReactNode } from "react";
import { ShieldCheck, WifiOff, Zap } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { LegalFooter } from "@/components/legal/legal-footer";
import { AuthHashHandler } from "@/features/auth/components/auth-hash-handler";
import { gymBrandingStyles } from "@/lib/tenancy/branding";
import { getCurrentTenantBranding } from "@/lib/tenancy/server";

export const metadata = { title: { default: "Acceso al gimnasio", template: "%s" } };

const PILLARS = [
  {
    icon: Zap,
    title: "Entrenamiento de precisión",
    detail: "HUD en vivo, temporizador de descanso inteligente y cálculo de 1RM instantáneo.",
  },
  {
    icon: WifiOff,
    title: "Entrenamiento sin conexión",
    detail: "Ingresá una vez con conexión y seguí registrando series sin señal; sincronización idempotente automática.",
  },
  {
    icon: ShieldCheck,
    title: "Seguridad zero-trust",
    detail: "RLS por gimnasio, CSP con nonce dinámico y auditoría append-only.",
  },
];

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const tenant = await getCurrentTenantBranding();
  return (
    <div
      style={tenant ? gymBrandingStyles(tenant.branding) : undefined}
      className="relative min-h-dvh overflow-hidden bg-background"
    >
      <AuthHashHandler />
      <div aria-hidden="true" className="kinetic-grid-bg pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/4 size-[520px] -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 size-[420px] translate-x-1/4 translate-y-1/4 rounded-full bg-sky-500/8 blur-[120px]"
      />

      <div className={`relative mx-auto grid min-h-dvh max-w-6xl grid-cols-1 items-center gap-10 px-5 py-10 lg:gap-16 lg:px-10 ${tenant ? "justify-items-center" : "lg:grid-cols-[1.15fr_0.85fr]"}`}>
        {/* Panel editorial (solo desktop) */}
        <section className={`hidden flex-col justify-between space-y-12 lg:flex ${tenant ? "!hidden" : ""}`}>
          <div className="space-y-8">
            <Brand />
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
                <span className="size-1.5 rounded-full bg-primary animate-kinetic-pulse" />
                Sistema operativo para gimnasios
              </div>
              <h1 className="font-display text-5xl font-bold leading-[1.03] tracking-tight text-foreground xl:text-[3.4rem]">
                Donde la gestión se encuentra con el{" "}
                <span className="kinetic-text-gradient">alto rendimiento</span>.
              </h1>
              <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
                Controlá socios, membresías, cobros y rutinas desde un solo lugar mientras tus
                alumnos entrenan con una experiencia diseñada para el piso de pesas.
              </p>
            </div>
          </div>

          <div className="grid gap-3">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-sm"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                  <pillar.icon className="size-4" />
                </div>
                <div>
                  <p className="font-display text-sm font-semibold text-foreground">{pillar.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{pillar.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-6 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground/80">
            <span>TLS + HSTS</span>
            <span className="text-border">•</span>
            <span>Multi-tenant RLS</span>
            <span className="text-border">•</span>
            <span>PWA Instalable</span>
          </div>
        </section>

        {/* Columna de autenticación */}
        <section className="mx-auto w-full max-w-md space-y-6">
          {tenant ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <Brand gymName={tenant.name} gymLogoUrl={tenant.logoUrl} />
              <p className="max-w-xs text-sm text-muted-foreground">{tenant.branding.welcomeMessage}</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center lg:hidden">
              <Brand />
              <p className="max-w-xs text-xs text-muted-foreground">
                Gestión integral y seguimiento inteligente para tu gimnasio.
              </p>
            </div>
          )}
          <div className="animate-kinetic-rise">{children}</div>
          {tenant ? (
            <p className="text-center font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground/75">
              Powered by KINETIC
            </p>
          ) : (
            <p className="flex items-center justify-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground/75">
              <ShieldCheck className="size-3.5 text-primary/80" />
              Conexión cifrada · Acceso por invitación
            </p>
          )}
        </section>
      </div>
      <LegalFooter compact />
    </div>
  );
}
