"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, Loader2, Pencil, Plus, Power, ShieldCheck, Trash2, UserPlus } from "lucide-react";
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
  createGymOwnerAction,
  deleteGymAction,
  setGymActiveAction,
  switchGymAction,
  updateGymAction,
} from "@/features/gyms/actions";
import { createGymOwnerSchema } from "@/lib/validation/auth";
import { gymSchema, gymUpdateSchema } from "@/lib/validation/gym";
import { formatDate } from "@/lib/utils";
import { GymLogoUpload } from "@/features/gyms/components/gym-logo-upload";

export type GymRow = {
  id: string;
  name: string;
  slug: string;
  logo_path: string | null;
  logo_url: string | null;
  is_active: boolean;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  welcome_message: string;
  created_at: string;
  members_count: number;
  admins_count: number;
  students_count: number;
};

export function GymsManager({
  gyms,
  activeGymId,
  tenantBaseDomain,
}: {
  gyms: GymRow[];
  activeGymId: string;
  tenantBaseDomain: string;
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GymRow | undefined>();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [primaryColor, setPrimaryColor] = useState("#c4ff3e");
  const [secondaryColor, setSecondaryColor] = useState("#182028");
  const [backgroundColor, setBackgroundColor] = useState("#07090b");
  const [welcomeMessage, setWelcomeMessage] = useState("Ingresá a tu espacio de entrenamiento o gestión.");
  const [formError, setFormError] = useState<string | null>(null);
  const [ownerGym, setOwnerGym] = useState<GymRow | undefined>();
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<GymRow | undefined>();
  const [pending, startTransition] = useTransition();

  function openOwnerForm(gym: GymRow) {
    setOwnerGym(gym);
    setOwnerName("");
    setOwnerEmail("");
    setOwnerPassword("");
    setOwnerError(null);
  }

  function handleCreateOwner(event: React.FormEvent) {
    event.preventDefault();
    if (!ownerGym) return;
    const parsed = createGymOwnerSchema.safeParse({
      gymId: ownerGym.id,
      fullName: ownerName,
      email: ownerEmail,
      password: ownerPassword,
    });
    if (!parsed.success) {
      setOwnerError(parsed.error.issues[0]?.message ?? "Revisá los datos");
      return;
    }
    startTransition(async () => {
      const result = await createGymOwnerAction(parsed.data);
      if (!result.ok) {
        setOwnerError(result.error.message);
        return;
      }
      toast.success(result.data.created ? "Administrador creado" : "Acceso habilitado", {
        description: `${result.data.email} ya puede ingresar con la contraseña definida.`,
      });
      setOwnerGym(undefined);
      router.refresh();
    });
  }

  function openForm(gym?: GymRow) {
    setEditing(gym);
    setName(gym?.name ?? "");
    setSlug(gym?.slug ?? "");
    setLogoPath(gym?.logo_path ?? null);
    setLogoUrl(gym?.logo_url ?? null);
    setPrimaryColor(gym?.primary_color ?? "#c4ff3e");
    setSecondaryColor(gym?.secondary_color ?? "#182028");
    setBackgroundColor(gym?.background_color ?? "#07090b");
    setWelcomeMessage(gym?.welcome_message ?? "Ingresá a tu espacio de entrenamiento o gestión.");
    setFormError(null);
    setFormOpen(true);
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const values = {
      name,
      slug,
      branding: { primaryColor, secondaryColor, backgroundColor, welcomeMessage },
    };
    startTransition(async () => {
      if (editing) {
        const parsed = gymUpdateSchema.safeParse({ ...values, logo_path: logoPath });
        if (!parsed.success) {
          setFormError(parsed.error.issues[0]?.message ?? "Revisá los datos");
          return;
        }
        const result = await updateGymAction(editing.id, parsed.data);
        if (!result.ok) {
          setFormError(result.error.message);
          return;
        }
      } else {
        const parsed = gymSchema.safeParse(values);
        if (!parsed.success) {
          setFormError(parsed.error.issues[0]?.message ?? "Revisá los datos");
          return;
        }
        const result = await createGymAction(parsed.data);
        if (!result.ok) {
          setFormError(result.error.message);
          return;
        }
      }
      toast.success(editing ? "Gimnasio actualizado" : "Gimnasio creado");
      setFormOpen(false);
      router.refresh();
    });
  }

  function handleSetActive(gym: GymRow) {
    startTransition(async () => {
      const result = await setGymActiveAction(gym.id, !gym.is_active);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(gym.is_active ? "Gimnasio desactivado" : "Gimnasio activado");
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
            Administración de plataforma: creá tenants, asigná el administrador dueño de cada gym y
            elegí el gimnasio activo.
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
        <div className="kinetic-mobile-cards overflow-visible rounded-xl border border-border bg-card sm:overflow-x-auto">
          <table className="w-full min-w-0 text-left text-sm sm:min-w-[720px]">
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Gimnasio</th>
                <th className="px-4 py-3">Admins</th>
                <th className="px-4 py-3">Miembros</th>
                <th className="px-4 py-3">Alumnos</th>
                <th className="px-4 py-3">Creado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {gyms.map((gym) => (
                <tr key={gym.id} className="hover:bg-accent/40">
                  <td data-label="Gimnasio" className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{gym.name}</span>
                      {gym.id === activeGymId ? <Badge>Activo</Badge> : null}
                      <Badge variant={gym.is_active ? "outline" : "secondary"}>
                        {gym.is_active ? "Habilitado" : "Deshabilitado"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{gym.slug}</p>
                    <a
                      href={`https://${gym.slug}.${tenantBaseDomain}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary underline-offset-4 hover:underline"
                    >
                      {gym.slug}.{tenantBaseDomain}
                    </a>
                  </td>
                  <td data-label="Admins" className="px-4 py-3">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="size-4 text-muted-foreground" />
                      {gym.admins_count}
                    </span>
                  </td>
                  <td data-label="Miembros" className="px-4 py-3">{gym.members_count}</td>
                  <td data-label="Alumnos" className="px-4 py-3">{gym.students_count}</td>
                  <td data-label="Creado" className="px-4 py-3 text-xs text-muted-foreground">{formatDate(gym.created_at)}</td>
                  <td data-label="" className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openOwnerForm(gym)}
                        disabled={pending}
                      >
                        <UserPlus />
                        {gym.admins_count > 0 ? "Otro admin" : "Asignar dueño"}
                      </Button>
                      {gym.id === activeGymId ? null : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSwitch(gym)}
                          disabled={pending || !gym.is_active}
                        >
                          <Check />
                          Activar
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => openForm(gym)} disabled={pending}>
                        <Pencil />
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleSetActive(gym)}
                        disabled={pending}
                      >
                        <Power />
                        {gym.is_active ? "Desactivar" : "Activar"}
                      </Button>
                      {gym.id === activeGymId || gym.students_count > 0 || gym.admins_count > 0 ? null : (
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
            {editing ? (
              <GymLogoUpload
                gymId={editing.id}
                logoPath={logoPath}
                logoUrl={logoUrl}
                onChange={({ path, url }) => {
                  setLogoPath(path);
                  setLogoUrl(url);
                }}
              />
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField label="Color principal" htmlFor="gym_primary_color">
                <Input
                  id="gym_primary_color"
                  type="color"
                  value={primaryColor}
                  onChange={(event) => setPrimaryColor(event.target.value)}
                />
              </FormField>
              <FormField label="Color secundario" htmlFor="gym_secondary_color">
                <Input
                  id="gym_secondary_color"
                  type="color"
                  value={secondaryColor}
                  onChange={(event) => setSecondaryColor(event.target.value)}
                />
              </FormField>
              <FormField label="Fondo" htmlFor="gym_background_color">
                <Input
                  id="gym_background_color"
                  type="color"
                  value={backgroundColor}
                  onChange={(event) => setBackgroundColor(event.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Bienvenida" htmlFor="gym_welcome_message">
              <Input
                id="gym_welcome_message"
                maxLength={160}
                value={welcomeMessage}
                onChange={(event) => setWelcomeMessage(event.target.value)}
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

      <Dialog open={Boolean(ownerGym)} onOpenChange={(open) => !open && setOwnerGym(undefined)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Administrador de {ownerGym?.name ?? ""}</DialogTitle>
            <DialogDescription>
              Creá la cuenta del dueño con contraseña directa (sin depender de correo). Podrá
              administrar su gimnasio e invitar entrenadores y alumnos desde «Usuarios».
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateOwner} className="space-y-4" noValidate>
            {ownerError ? (
              <p className="text-sm text-destructive" role="alert">{ownerError}</p>
            ) : null}
            <FormField label="Nombre y apellido" htmlFor="owner_name">
              <Input
                id="owner_name"
                autoComplete="name"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Ana Pérez"
              />
            </FormField>
            <FormField label="Correo electrónico" htmlFor="owner_email">
              <Input
                id="owner_email"
                type="email"
                autoComplete="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="dueno@ejemplo.com"
              />
            </FormField>
            <FormField
              label="Contraseña"
              htmlFor="owner_password"
              hint="Mínimo 8 caracteres, con mayúscula y número."
            >
              <Input
                id="owner_password"
                type="password"
                autoComplete="new-password"
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="ContraseñaSegura1"
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOwnerGym(undefined)}
                disabled={pending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Crear administrador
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
