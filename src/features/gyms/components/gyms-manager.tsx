"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  createGymAction,
  deleteGymAction,
  switchGymAction,
  updateGymAction,
} from "@/features/gyms/actions";
import { gymSchema } from "@/lib/validation/gym";
import { formatDate } from "@/lib/utils";

export type GymRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  members_count: number;
  students_count: number;
};

export function GymsManager({ gyms, activeGymId }: { gyms: GymRow[]; activeGymId: string }) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GymRow | undefined>();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<GymRow | undefined>();
  const [pending, startTransition] = useTransition();

  function openForm(gym?: GymRow) {
    setEditing(gym);
    setName(gym?.name ?? "");
    setSlug(gym?.slug ?? "");
    setFormError(null);
    setFormOpen(true);
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const parsed = gymSchema.safeParse({ name, slug });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Revisá los datos");
      return;
    }
    startTransition(async () => {
      const result = editing
        ? await updateGymAction(editing.id, parsed.data)
        : await createGymAction(parsed.data);
      if (!result.ok) {
        setFormError(result.error.message);
        return;
      }
      toast.success(editing ? "Gimnasio actualizado" : "Gimnasio creado");
      setFormOpen(false);
      router.refresh();
    });
  }

  function handleSwitch(gym: GymRow) {
    startTransition(async () => {
      const result = await switchGymAction(gym.id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Gimnasio activo: ${gym.name}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Gimnasios</h1>
          <p className="text-sm text-muted-foreground">
            Administración de plataforma: creá tenants, editá datos y elegí el gimnasio activo.
          </p>
        </div>
        <Button onClick={() => openForm()}>
          <Plus />
          Nuevo gimnasio
        </Button>
      </div>

      {gyms.length === 0 ? (
        <EmptyState icon={Building2} title="No hay gimnasios" description="Creá el primer gimnasio para empezar." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Gimnasio</th>
                <th className="px-4 py-3">Miembros</th>
                <th className="px-4 py-3">Alumnos</th>
                <th className="px-4 py-3">Creado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {gyms.map((gym) => (
                <tr key={gym.id} className="hover:bg-accent/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{gym.name}</span>
                      {gym.id === activeGymId ? <Badge>Activo</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{gym.slug}</p>
                  </td>
                  <td className="px-4 py-3">{gym.members_count}</td>
                  <td className="px-4 py-3">{gym.students_count}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(gym.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {gym.id === activeGymId ? null : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSwitch(gym)}
                          disabled={pending}
                        >
                          <Check />
                          Activar
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => openForm(gym)} disabled={pending}>
                        <Pencil />
                        Editar
                      </Button>
                      {gym.id === activeGymId || gym.students_count > 0 ? null : (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleting(gym)}
                          disabled={pending}
                          aria-label={`Eliminar ${gym.name}`}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar gimnasio" : "Nuevo gimnasio"}</DialogTitle>
            <DialogDescription>
              Cada gimnasio tiene sus propios datos, usuarios y aislamiento por RLS.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4" noValidate>
            {formError ? (
              <p className="text-sm text-destructive" role="alert">{formError}</p>
            ) : null}
            <FormField label="Nombre" htmlFor="gym_name">
              <Input
                id="gym_name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="KINETIC"
              />
            </FormField>
            <FormField label="Identificador (slug)" htmlFor="gym_slug">
              <Input
                id="gym_slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="kinetic"
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={pending}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                {editing ? "Guardar cambios" : "Crear gimnasio"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title={`Eliminar ${deleting?.name ?? ""}`}
        description="Se borrarán el gimnasio, sus membresías y su auditoría. Esta acción no se puede deshacer."
        confirmLabel="Eliminar gimnasio"
        action={async () => deleteGymAction(deleting?.id ?? "")}
      />
    </div>
  );
}
