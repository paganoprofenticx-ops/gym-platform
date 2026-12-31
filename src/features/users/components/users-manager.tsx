"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck, Plus, Send, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import { inviteUserAction } from "@/features/auth/actions";
import {
  deleteUserAction,
  resendUserInviteAction,
  setMemberStatusAction,
  updateMemberRoleAction,
} from "@/features/users/actions";
import { inviteUserSchema, type InviteUserInput } from "@/lib/validation/auth";
import { roleLabel } from "@/lib/auth/permissions";
import { DEFAULT_TIMEOUT_MS, MAIL_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";
import { formatDate, getInitials } from "@/lib/utils";
import type { EntityStatus, MemberRole } from "@/types/database";

export type MemberRow = {
  id: string;
  user_id: string;
  role: MemberRole;
  status: EntityStatus;
  joined_at: string;
  full_name: string;
  email: string | null;
  confirmed?: boolean;
};

const BASE_ROLES: MemberRole[] = ["admin", "trainer", "student"];
const STATUSES: EntityStatus[] = ["active", "inactive", "suspended"];

export function UsersManager({
  members,
  currentUserId,
  canManageSuperAdmins = false,
}: {
  members: MemberRow[];
  currentUserId: string;
  canManageSuperAdmins?: boolean;
}) {
  const roles: MemberRole[] = canManageSuperAdmins ? ["super_admin", ...BASE_ROLES] : BASE_ROLES;
  const router = useRouter();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<MemberRole>("student");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [invitePending, setInvitePending] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MemberRow | null>(null);
  const [pending, startTransition] = useTransition();

  async function handleInvite(event: React.FormEvent) {
    event.preventDefault();
    setInviteError(null);
    const parsed = inviteUserSchema.safeParse({ email, fullName, role });
    if (!parsed.success) {
      setInviteError(parsed.error.issues[0]?.message ?? "Revisá los datos");
      return;
    }
    setInvitePending(true);
    try {
      const result: Awaited<ReturnType<typeof inviteUserAction>> = await withTimeout(
        inviteUserAction(parsed.data satisfies InviteUserInput),
        MAIL_TIMEOUT_MS + 2_000,
        "El envío de la invitación tardó demasiado. Verificá que el servicio de correo (SMTP) esté conectado e intentá nuevamente.",
      );
      if (!result.ok) {
        setInviteError(result.error.message);
        toast.error("No se pudo enviar la invitación", { description: result.error.message });
        return;
      }
      toast.success("Invitación enviada", {
        description: "El usuario recibirá un correo para definir su contraseña.",
      });
      setEmail("");
      setFullName("");
      setRole("student");
      setInviteOpen(false);
      router.refresh();
    } catch (error) {
      const message = toAppError(error).message;
      setInviteError(message);
      toast.error("Error de envío", { description: message });
    } finally {
      setInvitePending(false);
    }
  }

  async function handleResendInvite(member: MemberRow) {
    setResendingId(member.id);
    try {
      const result = await withTimeout(
        resendUserInviteAction(member.id),
        MAIL_TIMEOUT_MS + 2_000,
        "El reenvío tardó demasiado. Verificá que el servicio de correo (SMTP) esté conectado.",
      );
      if (!result.ok) {
        toast.error("No se pudo reenviar la invitación", { description: result.error.message });
        return;
      }
      toast.success(
        result.data.mode === "recovery"
          ? `Enlace de acceso enviado a ${member.email ?? member.full_name}`
          : `Invitación reenviada a ${member.email ?? member.full_name}`,
      );
    } catch (error) {
      toast.error("Error al reenviar", { description: toAppError(error).message });
    } finally {
      setResendingId(null);
    }
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return { ok: true as const };
    const res = await withTimeout(
      deleteUserAction(deleteTarget.id),
      DEFAULT_TIMEOUT_MS,
      "No se pudo eliminar el usuario a tiempo.",
    );
    if (res.ok) {
      toast.success(
        res.data.deletedAuthUser
          ? "Usuario e invitación eliminados por completo"
          : "Usuario quitado de esta sede",
      );
      router.refresh();
    }
    return res;
  }

  function changeRole(member: MemberRow, next: MemberRole) {
    if (next === member.role) return;
    startTransition(async () => {
      try {
        const result = await withTimeout(
          updateMemberRoleAction(member.id, next),
          DEFAULT_TIMEOUT_MS,
          "No se pudo actualizar el rol a tiempo. Reintentá en unos segundos.",
        );
        if (!result.ok) {
          toast.error(result.error.message);
          return;
        }
        toast.success("Rol actualizado");
      } catch (error) {
        toast.error(toAppError(error).message);
      }
    });
  }

  function changeStatus(member: MemberRow, next: EntityStatus) {
    if (next === member.status) return;
    startTransition(async () => {
      try {
        const result = await withTimeout(
          setMemberStatusAction(member.id, next),
          DEFAULT_TIMEOUT_MS,
          "No se pudo actualizar el estado a tiempo. Reintentá en unos segundos.",
        );
        if (!result.ok) {
          toast.error(result.error.message);
          return;
        }
        toast.success("Estado actualizado");
      } catch (error) {
        toast.error(toAppError(error).message);
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Usuarios y accesos</h1>
          <p className="text-sm text-muted-foreground">
            Invitaciones, roles y estados de esta sede. El registro público está desactivado.
          </p>
        </div>
        <Button
          onClick={() => {
            setInviteError(null);
            setInviteOpen(true);
          }}
        >
          <UserPlus />
          Invitar usuario
        </Button>
      </div>

      {members.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No hay usuarios"
          description="Invitá al primer administrador, entrenador o alumno."
        />
      ) : (
        <div className="kinetic-mobile-cards kinetic-surface overflow-visible rounded-2xl sm:overflow-x-auto">
          <table className="w-full min-w-0 text-left text-sm sm:min-w-[760px]">
            <thead className="border-b border-white/[0.07] font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Acceso</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Ingreso</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {members.map((member) => {
                const isSelf = member.user_id === currentUserId;
                const isPendingInvite = member.confirmed === false;
                return (
                  <tr key={member.id} className="transition-colors hover:bg-white/[0.025]">
                    <td data-label="Usuario" className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/12 font-mono text-xs font-bold text-primary">
                          {getInitials(member.full_name || "U", member.email?.split("@")[0] ?? "")}
                        </span>
                        <div>
                          <p className="font-medium">
                            {member.full_name || member.email || "Sin nombre"}
                            {isSelf ? (
                              <span className="ml-2 font-mono text-[10px] uppercase text-primary/80">
                                vos
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-muted-foreground">{member.email ?? "Sin correo"}</p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Acceso" className="px-4 py-3">
                      {isPendingInvite ? (
                        <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-300">
                          Pendiente
                        </Badge>
                      ) : (
                        <Badge variant="default" className="gap-1">
                          <MailCheck className="size-3" />
                          Activo
                        </Badge>
                      )}
                    </td>
                    <td data-label="Rol" className="px-4 py-3">
                      <select
                        aria-label={`Rol de ${member.email ?? member.full_name}`}
                        value={member.role}
                        disabled={pending || (member.role === "super_admin" && !canManageSuperAdmins)}
                        onChange={(event) => changeRole(member, event.target.value as MemberRole)}
                        className="h-9 rounded-lg border border-white/[0.1] bg-[#0b0f14] px-2.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none disabled:opacity-60"
                      >
                        {roles.map((r) => (
                          <option key={r} value={r}>
                            {roleLabel(r)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Estado" className="px-4 py-3">
                      <select
                        aria-label={`Estado de ${member.email ?? member.full_name}`}
                        value={member.status}
                        disabled={pending || (member.role === "super_admin" && !canManageSuperAdmins)}
                        onChange={(event) => changeStatus(member, event.target.value as EntityStatus)}
                        className="h-9 rounded-lg border border-white/[0.1] bg-[#0b0f14] px-2.5 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none disabled:opacity-60"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s === "active" ? "Activo" : s === "inactive" ? "Inactivo" : "Suspendido"}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Ingreso" className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {formatDate(member.joined_at)}
                    </td>
                    <td data-label="" className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {!isSelf && member.email ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resendingId === member.id}
                            onClick={() => void handleResendInvite(member)}
                            title="Reenviar invitación o enlace de acceso"
                          >
                            {resendingId === member.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Send className="size-3.5" />
                            )}
                            {isPendingInvite ? "Reenviar" : "Enviar acceso"}
                          </Button>
                        ) : null}
                        {!isSelf && (canManageSuperAdmins || isPendingInvite) ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(member)}
                            aria-label={`Eliminar usuario ${member.email ?? member.full_name}`}
                            title="Eliminar usuario"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Los cambios de rol/estado se aplican de inmediato a los permisos. Para vincular un usuario a una
        ficha de alumno o entrenador, usá el selector «Usuario de la app» en esos módulos.
      </p>

      <Dialog open={inviteOpen} onOpenChange={(open) => !invitePending && setInviteOpen(open)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Invitar usuario</DialogTitle>
            <DialogDescription>
              Se enviará un correo de invitación para que configure su contraseña. Requiere SMTP
              conectado.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-4" noValidate>
            {inviteError ? <Alert variant="destructive">{inviteError}</Alert> : null}
            <FormField label="Nombre y apellido" htmlFor="invite_name">
              <Input
                id="invite_name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ana Pérez"
                disabled={invitePending}
              />
            </FormField>
            <FormField label="Correo electrónico" htmlFor="invite_email">
              <Input
                id="invite_email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ana@ejemplo.com"
                disabled={invitePending}
              />
            </FormField>
            <FormField label="Rol" htmlFor="invite_role">
              <select
                id="invite_role"
                value={role}
                disabled={invitePending}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)} disabled={invitePending}>
                Cancelar
              </Button>
              <Button type="submit" disabled={invitePending}>
                {invitePending ? <Loader2 className="animate-spin" /> : <Plus />}
                {invitePending ? "Enviando…" : "Enviar invitación"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Eliminar usuario"
        description={`Se quitará a ${deleteTarget?.full_name || deleteTarget?.email || "este usuario"} de la sede. Si no pertenece a ningún otro gimnasio, también se eliminará su cuenta de acceso para que puedas volver a invitarlo.`}
        confirmLabel="Eliminar"
        action={confirmDeleteUser}
      />
    </div>
  );
}
