import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { requirePermission } from "@/lib/auth/guards";
import { auditActionLabel, auditEntityLabel } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";
import { parsePositiveInt } from "@/lib/supabase/query";
import { formatDateTime } from "@/lib/utils";
import type { AuditAction } from "@/types/database";

export const metadata = { title: "Auditoría" };

const PAGE_SIZE = 25;
const ACTIONS: AuditAction[] = [
  "insert",
  "update",
  "delete",
  "publish",
  "confirm_payment",
  "role_change",
  "sync",
  "settings_change",
  "login",
  "logout",
  "invite",
];

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; entity?: string; page?: string }>;
}) {
  const context = await requirePermission("audit:read");
  const params = await searchParams;
  const action = ACTIONS.includes(params.action as AuditAction) ? (params.action as AuditAction) : "";
  const entity = (params.entity ?? "").trim().slice(0, 60);
  const page = parsePositiveInt(params.page, 1);
  const supabase = await createClient();

  let query = supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, actor_user_id, before_data, after_data, created_at", {
      count: "exact",
    })
    .eq("gym_id", context.gymId);
  if (action) query = query.eq("action", action);
  if (entity) query = query.ilike("entity_type", `%${entity.replace(/[%*,"'()\\]/g, "")}%`);

  const { data: logs, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw error;

  const actorIds = Array.from(new Set((logs ?? []).map((log) => log.actor_user_id).filter((id): id is string => Boolean(id))));
  const { data: profiles } = actorIds.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds)
    : { data: [] };
  const actorNames = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name?.trim() || p.email || p.id.slice(0, 8)]),
  );

  // Solicitudes de derechos (migración 0025). Se ignora 42P01 para no romper
  // despliegues donde la migración todavía no se aplicó.
  const { data: rightsRequests, error: rightsError } = await supabase
    .from("data_subject_requests")
    .select("id, request_type, status, created_at, user_id, details")
    .eq("gym_id", context.gymId)
    .order("created_at", { ascending: false })
    .limit(10);
  const visibleRightsRequests = rightsError?.code === "42P01" ? [] : (rightsRequests ?? []);

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (target: number) => {
    const sp = new URLSearchParams();
    if (action) sp.set("action", action);
    if (entity) sp.set("entity", entity);
    if (target > 1) sp.set("page", String(target));
    return `/auditoria${sp.toString() ? `?${sp.toString()}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Auditoría</h1>
        <p className="text-sm text-muted-foreground">
          Registro append-only de operaciones del gimnasio ({total} eventos).
        </p>
      </div>

      <form method="GET" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
        <div className="relative w-full min-w-0 flex-1 sm:min-w-[180px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="entity"
            defaultValue={entity}
            placeholder="Buscar entidad (students, routines...)"
            className="pl-9"
            aria-label="Buscar por entidad"
          />
        </div>
        <select
          name="action"
          defaultValue={action}
          aria-label="Filtrar por acción"
          className="h-11 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Todas las acciones</option>
          {ACTIONS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
        {action || entity ? (
          <Button asChild variant="ghost">
            <Link href="/auditoria">Limpiar</Link>
          </Button>
        ) : null}
      </form>

      {logs?.length ? (
        <div className="kinetic-mobile-cards overflow-visible rounded-xl border border-border bg-card sm:overflow-x-auto">
          <table className="w-full min-w-0 text-left text-sm sm:min-w-[720px]">
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Entidad</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-accent/40">
                  <td data-label="Fecha" className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td data-label="Acción" className="px-4 py-3">
                    <Badge variant="outline">{auditActionLabel(log.action)}</Badge>
                  </td>
                  <td data-label="Entidad" className="px-4 py-3">
                    <p className="font-medium">{auditEntityLabel(log.entity_type)}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{log.entity_type}</p>
                  </td>
                  <td data-label="Actor" className="px-4 py-3 text-muted-foreground">
                    {log.actor_user_id ? (actorNames.get(log.actor_user_id) ?? "Usuario") : "Sistema"}
                  </td>
                  <td data-label="Detalle" className="max-w-xs truncate px-4 py-3 font-mono text-xs text-muted-foreground">
                    {log.entity_id ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Search}
          title="Sin registros"
          description="No hay eventos que coincidan con los filtros."
        />
      )}

      {visibleRightsRequests.length > 0 ? (
        <section className="space-y-2 rounded-xl border border-border bg-card p-4">
          <div>
            <h2 className="font-display text-base font-semibold">Solicitudes de derechos de datos</h2>
            <p className="text-xs text-muted-foreground">
              Registro de ejercicio de derechos ARCO / portabilidad (responder en hasta 10 días hábiles).
            </p>
          </div>
          <div className="divide-y divide-border">
            {visibleRightsRequests.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{item.request_type}</Badge>
                  <Badge>{item.status}</Badge>
                  <span className="text-muted-foreground">
                    {actorNames.get(item.user_id) ?? item.user_id.slice(0, 8)}
                  </span>
                  {item.details ? (
                    <span className="text-muted-foreground">· {item.details.slice(0, 120)}</span>
                  ) : null}
                </div>
                <span className="font-mono text-muted-foreground">{formatDateTime(item.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            Página {page} de {totalPages} · {total} eventos
          </span>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="icon" aria-label="Página anterior">
              {page > 1 ? (
                <Link href={href(page - 1)}>
                  <ChevronLeft />
                </Link>
              ) : (
                <span className="opacity-40">
                  <ChevronLeft />
                </span>
              )}
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Página siguiente">
              {page < totalPages ? (
                <Link href={href(page + 1)}>
                  <ChevronRight />
                </Link>
              ) : (
                <span className="opacity-40">
                  <ChevronRight />
                </span>
              )}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
