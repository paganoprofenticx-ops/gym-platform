"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  CalendarDays,
  CreditCard,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { can, type Permission } from "@/lib/auth/permissions";
import type { MemberRole } from "@/types/database";

type NavGroup = "Operación" | "Entrenamiento" | "Sistema";

type NavItem = {
  href: string;
  label: string;
  group: NavGroup;
  icon: typeof LayoutDashboard;
  permission: Permission | Permission[];
};

const NAV_ITEMS: NavItem[] = [
  { href: "/panel", label: "Resumen", group: "Operación", icon: LayoutDashboard, permission: "dashboard:view" },
  { href: "/turnos", label: "Turnos", group: "Operación", icon: CalendarDays, permission: "training_slots:write" },
  { href: "/asistencia", label: "Asistencia QR", group: "Operación", icon: QrCode, permission: "attendance:scan" },
  {
    href: "/alumnos",
    label: "Alumnos",
    group: "Operación",
    icon: Users,
    permission: ["students:read:all", "students:read:assigned"],
  },
  { href: "/membresias", label: "Membresías", group: "Operación", icon: CreditCard, permission: "memberships:manage" },
  {
    href: "/rutinas",
    label: "Rutinas",
    group: "Entrenamiento",
    icon: ClipboardList,
    permission: ["routines:write:all", "routines:read:assigned"],
  },
  { href: "/ejercicios", label: "Ejercicios", group: "Entrenamiento", icon: Dumbbell, permission: "dashboard:view" },
  { href: "/entrenadores", label: "Entrenadores", group: "Entrenamiento", icon: UserCog, permission: "dashboard:view" },
  { href: "/usuarios", label: "Usuarios", group: "Sistema", icon: ShieldCheck, permission: "users:invite" },
  { href: "/auditoria", label: "Auditoría", group: "Sistema", icon: Activity, permission: "audit:read" },
  { href: "/gimnasios", label: "Gimnasios", group: "Sistema", icon: Building2, permission: "gyms:manage" },
];

const GROUPS: NavGroup[] = ["Operación", "Entrenamiento", "Sistema"];

function hasAccess(role: MemberRole, permission: Permission | Permission[]): boolean {
  return Array.isArray(permission)
    ? permission.some((p) => can(role, p))
    : can(role, permission);
}

export function DashboardNav({
  role,
  orientation = "vertical",
}: {
  role: MemberRole;
  orientation?: "vertical" | "horizontal";
}) {
  const pathname = usePathname();
  const items = NAV_ITEMS.filter((item) => hasAccess(role, item.permission));

  if (orientation === "horizontal") {
    return (
      <nav aria-label="Navegación principal" className="flex gap-1 overflow-x-auto pb-1">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                active
                  ? "bg-primary text-primary-foreground shadow-[0_0_16px_-4px_rgba(196,255,62,0.55)]"
                  : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
              )}
            >
              <item.icon className="size-3.5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Navegación principal" className="flex flex-col gap-5">
      {GROUPS.map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group} className="space-y-1">
            <p className="px-3 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground/65">
              {group}
            </p>
            {groupItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                    active
                      ? "bg-primary/12 text-foreground shadow-[inset_0_1px_0_rgba(196,255,62,0.18)]"
                      : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary shadow-[0_0_12px_rgba(196,255,62,0.8)]"
                    />
                  ) : null}
                  <item.icon
                    className={cn(
                      "size-4 shrink-0 transition-colors",
                      active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
                    )}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
