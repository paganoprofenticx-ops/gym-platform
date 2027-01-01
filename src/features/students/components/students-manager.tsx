"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentForm, type StudentFormValues } from "@/features/students/components/student-form";
import { deleteStudentAction, setStudentStatusAction } from "@/features/students/actions";
import { formatDate, getInitials } from "@/lib/utils";
import type { EntityStatus, Tables } from "@/types/database";

type Student = Tables<"students">;
type TrainerOption = { id: string; first_name: string; last_name: string };
type UserOption = { user_id: string; label: string };

const STATUS_LABEL: Record<EntityStatus, string> = {
  active: "Activo",
  inactive: "Inactivo",
  suspended: "Suspendido",
};

function statusVariant(status: EntityStatus): "default" | "outline" | "destructive" {
  if (status === "active") return "default";
  if (status === "suspended") return "destructive";
  return "outline";
}

function toFormValues(student: Student): StudentFormValues & { id: string } {
  return {
    id: student.id,
    first_name: student.first_name,
    last_name: student.last_name,
    dni: student.dni,
    birth_date: student.birth_date ?? "",
    phone: student.phone ?? "",
    email: student.email ?? "",
    address: student.address ?? "",
    trainer_id: student.trainer_id ?? "",
    user_id: student.user_id ?? "",
    status: student.status,
    notes: student.notes ?? "",
  };
}

export function StudentsManager({
  students,
  trainers,
  users,
  canWrite,
  lastPaymentDates,
}: {
  students: Student[];
  trainers: TrainerOption[];
  users: UserOption[];
  canWrite: boolean;
  lastPaymentDates?: Record<string, string>;
}) {
  const canSeePayments = lastPaymentDates !== undefined;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<(StudentFormValues & { id: string }) | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [pendingStatus, startStatusTransition] = useTransition();

  function toggleStatus(student: Student) {
    const next: EntityStatus = student.status === "active" ? "inactive" : "active";
    startStatusTransition(async () => {
      const result = await setStudentStatusAction(student.id, next);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(next === "active" ? "Alumno activado" : "Alumno pausado");
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Alumnos</h1>
          <p className="text-sm text-muted-foreground">Gestioná la ficha y el estado de los socios.</p>
        </div>
        {canWrite ? (
          <Button
            onClick={() => {
              setEditing(undefined);
              setFormOpen(true);
            }}
          >
            <Plus />
            Nuevo alumno
          </Button>
        ) : null}
      </div>

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hay alumnos para mostrar"
          description="Ajustá los filtros o cargá el primer alumno del gimnasio."
        />
      ) : (
        <div className="kinetic-mobile-cards overflow-visible rounded-xl border border-border bg-card sm:overflow-x-auto">
          <table
            className={`w-full min-w-0 text-left text-sm ${
              canSeePayments ? "sm:min-w-[820px]" : "sm:min-w-[680px]"
            }`}
          >
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Alumno</th>
                <th className="px-4 py-3">DNI</th>
                <th className="px-4 py-3">Entrenador</th>
                <th className="px-4 py-3">Estado</th>
                {canSeePayments ? <th className="px-4 py-3">Último pago</th> : null}
                {canWrite ? <th className="px-4 py-3 text-right">Acciones</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((student) => {
                const trainer = trainers.find((t) => t.id === student.trainer_id);
                const lastPayment = lastPaymentDates?.[student.id];
                return (
                  <tr key={student.id} className="hover:bg-accent/40">
                    <td data-label="Alumno" className="px-4 py-3">
                      <Link href={`/alumnos/${student.id}`} className="flex items-center gap-3 hover:underline">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                          {getInitials(student.first_name, student.last_name)}
                        </span>
                        <span>
                          <span className="block font-medium">
                            {student.first_name} {student.last_name}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {student.phone ?? student.email ?? "Sin contacto"}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td data-label="DNI" className="px-4 py-3 tabular-nums text-muted-foreground">{student.dni}</td>
                    <td data-label="Entrenador" className="px-4 py-3 text-muted-foreground">
                      {trainer ? `${trainer.first_name} ${trainer.last_name}` : "Sin asignar"}
                    </td>
                    <td data-label="Estado" className="px-4 py-3">
                      <Badge variant={statusVariant(student.status)}>{STATUS_LABEL[student.status]}</Badge>
                    </td>
                    {canSeePayments ? (
                      <td data-label="Último pago" className="px-4 py-3 text-muted-foreground">
                        {lastPayment ? formatDate(lastPayment) : "Sin pagos"}
                      </td>
                    ) : null}
                    {canWrite ? (
                      <td data-label="" className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar a ${student.first_name}`}
                            onClick={() => {
                              setEditing(toFormValues(student));
                              setFormOpen(true);
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Cambiar estado de ${student.first_name}`}
                            title={student.status === "active" ? "Desactivar" : "Activar"}
                            disabled={pendingStatus}
                            onClick={() => toggleStatus(student)}
                          >
                            {student.status === "active" ? "Pausar" : "Activar"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Eliminar a ${student.first_name}`}
                            className="text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(student)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <StudentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        student={editing}
        trainers={trainers}
        users={users}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Eliminar alumno"
        description={`Se eliminará a ${deleteTarget?.first_name ?? ""} ${deleteTarget?.last_name ?? ""} junto con sus membresías, pagos y entrenamientos registrados. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar definitivamente"
        action={() => deleteStudentAction(deleteTarget!.id)}
      />
    </>
  );
}
