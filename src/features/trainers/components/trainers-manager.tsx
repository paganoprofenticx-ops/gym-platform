"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { TrainerForm, type TrainerFormValues } from "@/features/trainers/components/trainer-form";
import { setTrainerStatusAction } from "@/features/trainers/actions";
import { getInitials } from "@/lib/utils";
import type { EntityStatus, Tables } from "@/types/database";

type Trainer = Tables<"trainers">;
type UserOption = { user_id: string; label: string };

function toFormValues(trainer: Trainer): TrainerFormValues & { id: string } {
  return {
    id: trainer.id,
    first_name: trainer.first_name,
    last_name: trainer.last_name,
    dni: trainer.dni ?? "",
    phone: trainer.phone ?? "",
    email: trainer.email ?? "",
    specialties: trainer.specialties ?? [],
    bio: trainer.bio ?? "",
    user_id: trainer.user_id ?? "",
    status: trainer.status,
    hired_at: trainer.hired_at,
  };
}

export function TrainersManager({
  trainers,
  users,
  canWrite,
}: {
  trainers: Trainer[];
  users: UserOption[];
  canWrite: boolean;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<(TrainerFormValues & { id: string }) | undefined>();
  const [pending, startTransition] = useTransition();

  function toggleStatus(trainer: Trainer) {
    const next: EntityStatus = trainer.status === "active" ? "inactive" : "active";
    startTransition(async () => {
      const result = await setTrainerStatusAction(trainer.id, next);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(next === "active" ? "Entrenador activado" : "Entrenador pausado");
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Entrenadores</h1>
          <p className="text-sm text-muted-foreground">Equipo responsable de las rutinas y el seguimiento.</p>
        </div>
        {canWrite ? (
          <Button
            onClick={() => {
              setEditing(undefined);
              setFormOpen(true);
            }}
          >
            <Plus />
            Nuevo entrenador
          </Button>
        ) : null}
      </div>

      {trainers.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title="No hay entrenadores"
          description="Cargá al primer entrenador para asignar alumnos y rutinas."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {trainers.map((trainer) => (
            <div key={trainer.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                    {getInitials(trainer.first_name, trainer.last_name)}
                  </span>
                  <div>
                    <p className="font-semibold">
                      {trainer.first_name} {trainer.last_name}
                    </p>
                    <p className="text-xs text-muted-foreground">{trainer.phone ?? "Sin teléfono"}</p>
                  </div>
                </div>
                <Badge variant={trainer.status === "active" ? "default" : "outline"}>
                  {trainer.status === "active" ? "Activo" : trainer.status === "inactive" ? "Inactivo" : "Suspendido"}
                </Badge>
              </div>

              {trainer.specialties.length ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {trainer.specialties.map((specialty) => (
                    <Badge key={specialty} variant="secondary">
                      {specialty}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {trainer.bio ? (
                <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{trainer.bio}</p>
              ) : null}
              <p className="mt-3 text-xs text-muted-foreground">
                {trainer.user_id ? "Vinculado a la app" : "Sin usuario de la app"}
              </p>

              {canWrite ? (
                <div className="mt-4 flex gap-2 border-t border-border pt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setEditing(toFormValues(trainer));
                      setFormOpen(true);
                    }}
                  >
                    <Pencil />
                    Editar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => toggleStatus(trainer)}
                  >
                    {trainer.status === "active" ? "Pausar" : "Activar"}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <TrainerForm
        open={formOpen}
        onOpenChange={setFormOpen}
        trainer={editing}
        users={users}
      />
    </>
  );
}
