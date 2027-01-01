"use client";

import { useState, useTransition } from "react";
import { Download, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { exportMyDataAction, submitDataSubjectRequestAction } from "@/features/legal/actions";
import { DATA_REQUEST_TYPES } from "@/lib/validation/legal";

const REQUEST_LABELS: Record<(typeof DATA_REQUEST_TYPES)[number], string> = {
  access: "Acceso a mis datos",
  rectification: "Rectificación",
  deletion: "Supresión / baja",
  portability: "Portabilidad",
  objection: "Oposición al tratamiento",
  consent_revocation: "Revocar consentimiento (datos sensibles)",
};

export function DataRightsPanel({ contactEmail }: { contactEmail: string | null }) {
  const [isPending, startTransition] = useTransition();
  const [details, setDetails] = useState("");
  const [requestType, setRequestType] = useState<(typeof DATA_REQUEST_TYPES)[number]>("access");
  const [error, setError] = useState<string | null>(null);

  function onExport() {
    setError(null);
    startTransition(async () => {
      const result = await exportMyDataAction();
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      const blob = new Blob([JSON.stringify(result.data, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `kinetic-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("Descarga de tus datos iniciada");
    });
  }

  function onRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await submitDataSubjectRequestAction({ requestType, details });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setDetails("");
      toast.success("Solicitud registrada. Te respondemos dentro de los 10 días hábiles.");
    });
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Mis datos y derechos</CardTitle>
        <CardDescription>
          Ley 25.326 / 27.699 y normativa aplicable: podés acceder, rectificar, suprimir, oponerte,
          portar tus datos o revocar tu consentimiento. La baja de datos fiscales queda sujeta a los
          plazos legales de conservación.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <div className="text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Descargar copia de mis datos</p>
            <p className="mt-0.5">Exportación en JSON de la información asociada a tu cuenta.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onExport} disabled={isPending}>
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Exportar
          </Button>
        </div>

        <form onSubmit={onRequest} className="space-y-3">
          <label htmlFor="legal-request-type" className="block text-xs font-medium text-foreground">
            Tipo de solicitud
          </label>
          <select
            id="legal-request-type"
            value={requestType}
            onChange={(event) =>
              setRequestType(event.target.value as (typeof DATA_REQUEST_TYPES)[number])
            }
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {DATA_REQUEST_TYPES.map((type) => (
              <option key={type} value={type}>
                {REQUEST_LABELS[type]}
              </option>
            ))}
          </select>
          <label htmlFor="legal-request-details" className="block text-xs font-medium text-foreground">
            Detalle (opcional)
          </label>
          <Input
            id="legal-request-details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="Ej.: corregir mi teléfono o solicitar baja de medición"
            maxLength={2000}
          />
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {contactEmail ? (
                <>
                  También escribinos a{" "}
                  <a href={`mailto:${contactEmail}`} className="text-primary underline underline-offset-2">
                    {contactEmail}
                  </a>
                </>
              ) : (
                "Configurá el correo de privacidad en el Aviso Legal."
              )}
            </p>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Enviar solicitud
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
