"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MoreHorizontal, UserRound, X } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { Badge } from "@/components/ui/badge";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { DashboardNav, getDashboardNavItems } from "@/features/dashboard/components/nav";
import { cn } from "@/lib/utils";
import { roleLabel } from "@/lib/auth/permissions";
import type { MemberRole } from "@/types/database";

// Accesos rápidos de la barra inferior móvil: las 4 acciones más usadas en el
// gimnasio, con "Más" para el resto del menú completo.
const QUICK_PATHS: Record<MemberRole, string[]> = {
  super_admin: ["/asistencia", "/alumnos", "/membresias", "/gimnasios"],
  admin: ["/asistencia", "/rutinas", "/ejercicios", "/membresias"],
  trainer: ["/asistencia", "/rutinas", "/ejercicios", "/turnos"],
  student: ["/panel"],
};

// Etiquetas cortas para que ningún acceso se trunque en 5 ranuras estrechas.
const QUICK_LABELS: Record<string, string> = {
  "/asistencia": "Asistencia",
  "/gimnasios": "Sedes",
};

export function getQuickNavItems(role: MemberRole) {
  const allowed = getDashboardNavItems(role);
  return QUICK_PATHS[role]
    .map((href) => allowed.find((item) => item.href === href))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({
      href: item.href,
      label: QUICK_LABELS[item.href] ?? item.label,
      fullLabel: item.label,
      icon: item.icon,
    }));
}

export function DashboardMobileNav({
  role,
  gymName,
  gymLogoUrl,
  displayName,
  email,
}: {
  role: MemberRole;
  gymName?: string | null;
  gymLogoUrl?: string | null;
  displayName: string;
  email?: string | null;
}) {
  // Se cierra automáticamente cuando cambia la ruta (incluso con back/forward)
  // sin necesidad de un efecto que dispare un render adicional.
  const [openAtPath, setOpenAtPath] = useState<string | null>(null);
  const pathname = usePathname();
  const open = openAtPath === pathname;
  const openMenu = () => setOpenAtPath(pathname);
  const close = () => setOpenAtPath(null);
  const quickItems = getQuickNavItems(role);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      {/* Botón de apertura del drawer en el header */}
      <button
        type="button"
        aria-label="Abrir menú de navegación"
        aria-expanded={open}
        onClick={openMenu}
        className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
      >
        <Menu className="size-5" />
      </button>

      {/* Drawer lateral con el menú completo agrupado */}
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={close}
            className="absolute inset-0 bg-black/75 backdrop-blur-xs"
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(86vw,20rem)] animate-kinetic-slide-in flex-col border-r border-white/[0.08] bg-[#0a0d11]/95 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
              <Brand gymName={gymName} gymLogoUrl={gymLogoUrl} />
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={close}
                className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                <Badge className="shrink-0">{roleLabel(role)}</Badge>
                <span className="truncate text-xs text-muted-foreground" title={displayName}>
                  {displayName}
                </span>
              </div>

              <DashboardNav role={role} onNavigate={close} />
            </div>

            <div className="shrink-0 space-y-3 border-t border-white/[0.06] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Link
                href="/perfil"
                prefetch={false}
                onClick={close}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
              >
                <UserRound className="size-4 shrink-0" />
                <span>Mi perfil</span>
              </Link>
              <p className="truncate px-3 font-mono text-[11px] text-muted-foreground" title={email ?? undefined}>
                {email}
              </p>
              <div className="[&>button]:w-full">
                <SignOutButton />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Barra inferior flotante de accesos rápidos, consistente con /mi */}
      <nav
        aria-label="Accesos rápidos"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="kinetic-glass kinetic-member-nav rounded-2xl border border-white/[0.1] p-1.5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85)]">
          {quickItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-label={item.fullLabel}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition-all duration-150 active:scale-95",
                  active
                    ? "bg-primary text-primary-foreground shadow-[0_0_20px_-6px_rgba(196,255,62,0.65)]"
                    : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
                )}
              >
                <item.icon className="size-4 shrink-0" />
                <span className="w-full truncate text-center leading-tight">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={openMenu}
            aria-label="Ver todo el menú"
            aria-expanded={open}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition-all duration-150 active:scale-95",
              open
                ? "bg-primary text-primary-foreground shadow-[0_0_20px_-6px_rgba(196,255,62,0.65)]"
                : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
            )}
          >
            <MoreHorizontal className="size-4 shrink-0" />
            <span className="w-full truncate text-center leading-tight">Más</span>
          </button>
        </div>
      </nav>
    </>
  );
}
