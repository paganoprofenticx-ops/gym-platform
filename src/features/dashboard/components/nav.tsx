"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  CreditCard,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { can, type Permission } from "@/lib/auth/permissions";
import type { MemberRole } from "@/types/database";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission: Permission | Permission[];
};

const NAV_ITEMS: NavItem[] = [
  { href: "/panel", label: "Resumen", icon: LayoutDashboard, permission: "dashboard:view" },
  {
    href: "/alumnos",
    label: "Alumnos",
    icon: Users,
    permission: ["students:read:all", "students:read:assigned"],
  },
  {
    href: "/rutinas",
    label: "Rutinas",
    icon: ClipboardList,
    permission: ["routines:write:all", "routines:read:assigned"],
  },
  { href: "/membresias", label: "Membresías", icon: CreditCard, permission: "memberships:manage" },
  { href: "/ejercicios", label: "Ejercicios", icon: Dumbbell, permission: "dashboard:view" },
  { href: "/entrenadores", label: "Entrenadores", icon: UserCog, permission: "dashboard:view" },
  { href: "/usuarios", label: "Usuarios", icon: ShieldCheck, permission: "users:invite" },
  { href: "/auditoria", label: "Auditoría", icon: Activity, permission: "audit:read" },
  { href: "/gimnasios", label: "Gimnasios", icon: Building2, permission: "gyms:manage" },
];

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

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        orientation === "horizontal"
          ? "flex gap-1 overflow-x-auto pb-1"
          : "flex flex-col gap-1",
      )}
    >
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <item.icon className="size-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
