"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CalendarDays,
  ClipboardList,
  CornerDownLeft,
  CreditCard,
  Dumbbell,
  LayoutDashboard,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { can, type Permission } from "@/lib/auth/permissions";
import type { MemberRole } from "@/types/database";

type CommandItem = {
  id: string;
  label: string;
  hint: string;
  group: "Navegación" | "Acciones rápidas";
  href: string;
  keywords: string;
  icon: typeof LayoutDashboard;
  permission: Permission | Permission[];
};

const COMMANDS: CommandItem[] = [
  {
    id: "panel",
    label: "Resumen del gimnasio",
    hint: "KPIs, ingresos y pulso operativo",
    group: "Navegación",
    href: "/panel",
    keywords: "home inicio dashboard metricas",
    icon: LayoutDashboard,
    permission: "dashboard:view",
  },
  {
    id: "asistencia",
    label: "Asistencia y escáner QR",
    hint: "Validar pase rotativo (20s) o marcar manual",
    group: "Acciones rápidas",
    href: "/asistencia",
    keywords: "qr camara check in asistencia ingreso pase",
    icon: QrCode,
    permission: "attendance:scan",
  },
  {
    id: "alumnos",
    label: "Alumnos",
    hint: "Fichas, estado y entrenadores",
    group: "Navegación",
    href: "/alumnos",
    keywords: "socios clientes miembros",
    icon: Users,
    permission: ["students:read:all", "students:read:assigned"],
  },
  {
    id: "turnos",
    label: "Turnos y horarios",
    hint: "Cupos, agendas y reservas",
    group: "Navegación",
    href: "/turnos",
    keywords: "turnos reservas horarios cupos agenda clases grupos",
    icon: CalendarDays,
    permission: "training_slots:write",
  },
  {
    id: "rutinas",
    label: "Rutinas",
    hint: "Constructor, plantillas y versiones",
    group: "Navegación",
    href: "/rutinas",
    keywords: "planes entrenamiento workout",
    icon: ClipboardList,
    permission: ["routines:write:all", "routines:read:assigned"],
  },
  {
    id: "nueva-rutina",
    label: "Crear nueva rutina",
    hint: "Abrir editor de rutinas",
    group: "Acciones rápidas",
    href: "/rutinas/nueva",
    keywords: "nuevo plan borrador",
    icon: Plus,
    permission: ["routines:write:all", "routines:write:assigned"],
  },
  {
    id: "membresias",
    label: "Membresías y pagos",
    hint: "Planes, vencimientos y cobros",
    group: "Navegación",
    href: "/membresias",
    keywords: "cuotas facturacion mercadopago",
    icon: CreditCard,
    permission: "memberships:manage",
  },
  {
    id: "ejercicios",
    label: "Biblioteca de ejercicios",
    hint: "Catálogo, técnica y media",
    group: "Navegación",
    href: "/ejercicios",
    keywords: "videos musculos catalogo",
    icon: Dumbbell,
    permission: "dashboard:view",
  },
  {
    id: "entrenadores",
    label: "Entrenadores",
    hint: "Staff y especialidades",
    group: "Navegación",
    href: "/entrenadores",
    keywords: "coaches profes equipo",
    icon: UserCog,
    permission: "dashboard:view",
  },
  {
    id: "usuarios",
    label: "Usuarios y roles",
    hint: "Invitaciones y permisos",
    group: "Navegación",
    href: "/usuarios",
    keywords: "accesos seguridad admin",
    icon: ShieldCheck,
    permission: "users:invite",
  },
  {
    id: "auditoria",
    label: "Registro de auditoría",
    hint: "Trazabilidad append-only",
    group: "Navegación",
    href: "/auditoria",
    keywords: "logs eventos seguridad historial",
    icon: Activity,
    permission: "audit:read",
  },
  {
    id: "gimnasios",
    label: "Gimnasios",
    hint: "Administración multi-tenant",
    group: "Navegación",
    href: "/gimnasios",
    keywords: "sedes sucursales tenants",
    icon: Building2,
    permission: "gyms:manage",
  },
];

function hasPermission(role: MemberRole, permission: Permission | Permission[]): boolean {
  return Array.isArray(permission) ? permission.some((p) => can(role, p)) : can(role, permission);
}

export function CommandPalette({ role }: { role: MemberRole }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const permitted = useMemo(
    () => COMMANDS.filter((item) => hasPermission(role, item.permission)),
    [role],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permitted;
    return permitted.filter((item) =>
      `${item.label} ${item.hint} ${item.keywords}`.toLowerCase().includes(q),
    );
  }, [permitted, query]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setActiveIndex(0);
          }
          return next;
        });
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  function openPalette() {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  function navigateTo(href: string) {
    setOpen(false);
    router.push(href);
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (filtered.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[activeIndex] ?? filtered[0];
      if (target) navigateTo(target.href);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openPalette}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs text-muted-foreground transition-all hover:border-primary/35 hover:bg-white/[0.04] hover:text-foreground"
        aria-label="Abrir paleta de comandos"
      >
        <span className="flex items-center gap-2">
          <Search className="size-3.5" />
          Ir a…
        </span>
        <kbd className="rounded border border-white/[0.1] bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Paleta de comandos"
          onClick={() => setOpen(false)}
        >
          <div
            className="kinetic-surface w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.12] shadow-2xl animate-kinetic-rise"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
              <Search className="size-4 shrink-0 text-primary" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Buscar módulo o acción rápida…"
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                aria-label="Cerrar"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No encontramos coincidencias para &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul role="listbox" className="space-y-0.5">
                  {filtered.map((item, idx) => {
                    const active = idx === activeIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => navigateTo(item.href)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                            active
                              ? "bg-primary/12 text-foreground"
                              : "text-muted-foreground hover:bg-white/[0.04]",
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={cn(
                                "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                                active
                                  ? "border-primary/35 bg-primary/15 text-primary"
                                  : "border-white/[0.07] bg-white/[0.02] text-muted-foreground",
                              )}
                            >
                              <item.icon className="size-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {item.label}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">{item.hint}</p>
                            </div>
                          </div>
                          {active ? (
                            <CornerDownLeft className="size-3.5 shrink-0 text-primary" />
                          ) : (
                            <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/60">
                              {item.group === "Acciones rápidas" ? "Acción" : "Ir"}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.06] bg-black/25 px-4 py-2 font-mono text-[10px] text-muted-foreground">
              <span>↑↓ navegar · Enter abrir</span>
              <span>ESC cerrar</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

