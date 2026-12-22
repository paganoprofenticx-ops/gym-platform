"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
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
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import { inviteUserAction } from "@/features/auth/actions";
import { setMemberStatusAction, updateMemberRoleAction } from "@/features/users/actions";
import { inviteUserSchema, type InviteUserInput } from "@/lib/validation/auth";
import { roleLabel } from "@/lib/auth/permissions";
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
      const result: Awaited<ReturnType<typeof inviteUserAction>> = await inviteUserAction(
        parsed.data satisfies InviteUserInput,
      );
      if (!result.ok) {
        setInviteError(result.error.message);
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
    } finally {
      setInvitePending(false);
    }
  }

  function changeRole(member: MemberRow, next: MemberRole) {
    if (next === member.role) return;
    startTransition(async () => {
      const result = await updateMemberRoleAction(member.id, next);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Rol actualizado");
    });
  }

  function changeStatus(member: MemberRow, next: EntityStatus) {
    if (next === member.status) return;
    startTransition(async () => {
      const result = await setMemberStatusAction(member.id, next);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Estado actualizado");
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Usuarios y accesos</h1>
          <p className="text-sm text-muted-foreground">
            Invitaciones, roles y estados del equipo. El registro público está desactivado.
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
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Ingreso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-accent/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                        {getInitials(member.full_name || "U", member.email?.split("@")[0] ?? "")}
                      </span>
                      <div>
                        <p className="font-medium">
                          {member.full_name || member.email || "Sin nombre"}
                          {member.user_id === currentUserId ? (
                            <span className="ml-2 text-xs text-muted-foreground">(vos)</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground">{member.email ?? "Sin correo"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Rol de ${member.email ?? member.full_name}`}
                      value={member.role}
                      disabled={pending || (member.role === "super_admin" && !canManageSuperAdmins)}
                      onChange={(event) => changeRole(member, event.target.value as MemberRole)}
                      className="h-9 rounded-lg border border-input bg-card px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                      {roles.map((r) => (
                        <option key={r} value={r}>
                          {roleLabel(r)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Estado de ${member.email ?? member.full_name}`}
                      value={member.status}
                      disabled={pending || (member.role === "super_admin" && !canManageSuperAdmins)}
                      onChange={(event) => changeStatus(member, event.target.value as EntityStatus)}
                      className="h-9 rounded-lg border border-input bg-card px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s === "active" ? "Activo" : s === "inactive" ? "Inactivo" : "Suspendido"}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatDate(member.joined_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Los cambios de rol/estado se aplican de inmediato a los permisos. Para vincular un usuario a una
        ficha de alumno o entrenador, usá el selector «Usuario de la app» en esos módulos.
      </p>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Invitar usuario</DialogTitle>
            <DialogDescription>
              Se enviará un correo de invitación para que configure su contraseña.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-4" noValidate>
            {inviteError ? (
              <p className="text-sm text-destructive" role="alert">{inviteError}</p>
            ) : null}
            <FormField label="Nombre y apellido" htmlFor="invite_name">
              <Input
                id="invite_name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ana Pérez"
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
              />
            </FormField>
            <FormField label="Rol" htmlFor="invite_role">
              <select
                id="invite_role"
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                Enviar invitación
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
