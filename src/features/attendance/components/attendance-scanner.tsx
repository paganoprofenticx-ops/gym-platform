"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  QrCode,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  checkInByQrAction,
  checkInManualAction,
  type CheckInResult,
} from "@/features/attendance/actions";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/utils";

export type AttendanceLogItem = {
  id: string;
  studentName: string;
  studentDni: string;
  method: "qr" | "manual";
  status: "granted" | "warning";
  membershipStatus: string | null;
  checkedInAt: string;
};

export type StudentQuickOption = {
  id: string;
  name: string;
  dni: string;
  status: string;
};

function playFeedbackTone(kind: "granted" | "warning" | "error") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === "error" ? "sawtooth" : "sine";
    if (kind === "granted") {
      osc.frequency.setValueAtTime(784, ctx.currentTime);
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.09);
    } else if (kind === "warning") {
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(440, ctx.currentTime + 0.12);
    } else {
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.setValueAtTime(180, ctx.currentTime + 0.14);
    }
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    setTimeout(() => void ctx.close(), 450);
  } catch {
    // Web Audio puede estar bloqueado hasta el primer gesto.
  }
}

export function AttendanceScanner({
  initialLogs,
  students,
  gymName,
  migrationPending,
}: {
  initialLogs: AttendanceLogItem[];
  students: StudentQuickOption[];
  gymName: string;
  migrationPending: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const processingRef = useRef(false);
  const lastScannedRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  const [logs, setLogs] = useState<AttendanceLogItem[]>(initialLogs);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [lastResult, setLastResult] = useState<
    | { kind: "success"; data: CheckInResult }
    | { kind: "error"; message: string }
    | null
  >(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  const recordCheckIn = useCallback(async (action: () => Promise<{ ok: true; data: CheckInResult } | { ok: false; error: { message: string } }>) => {
    if (processingRef.current) return;
    processingRef.current = true;
    setBusy(true);
    try {
      const result = await withTimeout(
        action(),
        DEFAULT_TIMEOUT_MS,
        "La verificación de asistencia tardó demasiado. Intentá nuevamente.",
      );
      if (!result.ok) {
        setLastResult({ kind: "error", message: result.error.message });
        playFeedbackTone("error");
        if ("vibrate" in navigator) navigator.vibrate([120, 60, 120]);
        toast.error(result.error.message);
        return;
      }

      const data = result.data;
      setLastResult({ kind: "success", data });
      playFeedbackTone(data.outcome);
      if ("vibrate" in navigator) navigator.vibrate(data.outcome === "granted" ? 60 : [80, 50, 80]);

      if (!data.duplicate) {
        setLogs((prev) => [
          {
            id: data.id,
            studentName: data.student.name,
            studentDni: data.student.dni,
            method: data.method,
            status: data.outcome,
            membershipStatus: data.membership.status,
            checkedInAt: data.checkedInAt,
          },
          ...prev,
        ]);
      }

      if (data.duplicate) {
        toast.info(`${data.student.name} ya marcó asistencia hace menos de 1 minuto.`);
      } else if (data.outcome === "granted") {
        toast.success(`Asistencia registrada: ${data.student.name}`);
      } else {
        toast.warning(`Atención: ${data.student.name} (${data.membership.label})`);
      }
    } catch (error) {
      const message = toAppError(error).message;
      setLastResult({ kind: "error", message });
      playFeedbackTone("error");
      toast.error(message);
    } finally {
      setBusy(false);
      // Pequeña pausa para evitar re-escaneo instantáneo del mismo frame.
      setTimeout(() => {
        processingRef.current = false;
      }, 1500);
    }
  }, []);

  const handleQrDecoded = useCallback(
    (raw: string) => {
      const now = Date.now();
      if (raw === lastScannedRef.current.value && now - lastScannedRef.current.at < 3_500) {
        return;
      }
      lastScannedRef.current = { value: raw, at: now };
      void recordCheckIn(() => checkInByQrAction(raw));
    },
    [recordCheckIn],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Tu navegador no permite acceder a la cámara. Usá el código o búsqueda manual.");
      return;
    }

    try {
      const stream = await withTimeout(
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        }),
        DEFAULT_TIMEOUT_MS,
        "La cámara tardó demasiado en responder. Verificá los permisos del navegador.",
      );
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && !processingRef.current) {
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: "dontInvert",
            });
            if (decoded?.data) {
              handleQrDecoded(decoded.data);
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (error) {
      stopCamera();
      const message =
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Permiso de cámara denegado. Habilitalo en el navegador para escanear códigos QR."
          : toAppError(error).message;
      setCameraError(message);
    }
  }, [handleQrDecoded, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students.slice(0, 8);
    return students
      .filter((s) => `${s.name} ${s.dni}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [students, studentQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
            <span className="size-1.5 rounded-full bg-primary animate-kinetic-pulse" />
            Control de acceso · {gymName}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
            Asistencia y escáner QR
          </h1>
          <p className="text-sm text-muted-foreground">
            Validá pases rotativos de 20 segundos exclusivos de esta sede.
          </p>
        </div>
        <Badge variant="default" className="font-mono">
          {logs.length} ingreso{logs.length === 1 ? "" : "s"} hoy
        </Badge>
      </div>

      {migrationPending ? (
        <Alert variant="warning" className="text-xs">
          La tabla <code>attendance_logs</code> todavía no está creada en la base de datos. Ejecutá la
          migración <code>0018_attendance_and_isolation.sql</code> para persistir el historial completo
          de asistencias. Mientras tanto los escaneos se registran en auditoría.
        </Alert>
      ) : null}

      {/* Resultado inmediato del escaneo */}
      {lastResult ? (
        lastResult.kind === "success" ? (
          <Card
            className={`border-2 animate-kinetic-rise ${
              lastResult.data.outcome === "granted"
                ? "border-emerald-500/60 bg-emerald-500/[0.08]"
                : "border-amber-500/60 bg-amber-500/[0.08]"
            }`}
          >
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                {lastResult.data.outcome === "granted" ? (
                  <CheckCircle2 className="size-9 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="size-9 shrink-0 text-amber-400" />
                )}
                <div>
                  <p className="font-display text-lg font-bold">
                    {lastResult.data.student.name}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    DNI {lastResult.data.student.dni} · {lastResult.data.membership.label}
                    {lastResult.data.membership.endDate
                      ? ` (${formatDate(lastResult.data.membership.endDate)})`
                      : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className="rounded-md border border-white/10 bg-black/25 px-2 py-0.5">
                      {lastResult.data.studentProgress.visitsThisMonth} ingreso
                      {lastResult.data.studentProgress.visitsThisMonth === 1 ? "" : "s"} este mes
                    </span>
                    <span className="rounded-md border border-white/10 bg-black/25 px-2 py-0.5">
                      Racha {lastResult.data.studentProgress.streakDays}d
                    </span>
                    <span className="rounded-md border border-white/10 bg-black/25 px-2 py-0.5">
                      {lastResult.data.studentProgress.workoutSessions} sesión
                      {lastResult.data.studentProgress.workoutSessions === 1 ? "" : "es"}
                    </span>
                    {lastResult.data.studentProgress.lastVisitAt ? (
                      <span className="rounded-md border border-white/10 bg-black/25 px-2 py-0.5">
                        Último: {formatDateTime(lastResult.data.studentProgress.lastVisitAt)}
                      </span>
                    ) : null}
                  </div>
                  {lastResult.data.storageNotice ? (
                    <p className="mt-1 text-[11px] text-amber-300">{lastResult.data.storageNotice}</p>
                  ) : null}
                </div>
              </div>
              <Badge variant={lastResult.data.outcome === "granted" ? "default" : "destructive"}>
                {lastResult.data.duplicate
                  ? "Ya registrado"
                  : lastResult.data.outcome === "granted"
                    ? "Acceso OK"
                    : "Revisar cuota"}
              </Badge>
            </CardContent>
          </Card>
        ) : (
          <Alert variant="destructive" className="animate-kinetic-rise">
            <div className="flex items-center gap-2 font-medium">
              <XCircle className="size-4 shrink-0" />
              <span>{lastResult.message}</span>
            </div>
          </Alert>
        )
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Escáner de cámara */}
        <Card className="kinetic-surface overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <QrCode className="size-4 text-primary" />
                  Escáner en vivo
                </CardTitle>
                <CardDescription>Apuntá la cámara al pase dinámico del alumno</CardDescription>
              </div>
              <Button
                size="sm"
                variant={cameraActive ? "outline" : "default"}
                onClick={() => (cameraActive ? stopCamera() : void startCamera())}
                disabled={busy}
              >
                {cameraActive ? <CameraOff className="size-4" /> : <Camera className="size-4" />}
                {cameraActive ? "Detener" : "Abrir cámara"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {cameraError ? <Alert variant="destructive" className="text-xs">{cameraError}</Alert> : null}

            <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-white/[0.1] bg-black/70">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`size-full object-cover ${cameraActive ? "block" : "hidden"}`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {cameraActive ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative size-48 rounded-2xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(7,9,11,0.45)]" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 p-6 text-center text-muted-foreground">
                  <Camera className="size-10 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">Cámara en espera</p>
                  <p className="max-w-xs text-xs">
                    Tocá &ldquo;Abrir cámara&rdquo; para leer códigos QR desde la tablet, celular o
                    notebook de recepción.
                  </p>
                </div>
              )}

              {busy ? (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                  <div className="flex items-center gap-2 rounded-full border border-primary/35 bg-[#0b0f14] px-4 py-2 text-xs font-semibold text-primary">
                    <Loader2 className="size-4 animate-spin" />
                    Validando pase…
                  </div>
                </div>
              ) : null}
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualCode.trim()) return;
                void recordCheckIn(() => checkInByQrAction(manualCode)).then(() =>
                  setManualCode(""),
                );
              }}
            >
              <Input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Pegar código QR (K1.…)"
                className="font-mono text-xs"
                disabled={busy}
              />
              <Button type="submit" variant="secondary" disabled={busy || !manualCode.trim()}>
                Validar
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Check-in manual por búsqueda */}
        <Card className="kinetic-surface">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCheck className="size-4 text-primary" />
              Marcado manual
            </CardTitle>
            <CardDescription>
              Si el alumno no tiene batería o señal, buscalo por nombre o DNI.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Buscar alumno de esta sede…"
                className="pl-9"
              />
            </div>

            {filteredStudents.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No se encontraron alumnos en esta sede.
              </p>
            ) : (
              <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {filteredStudents.map((student) => (
                  <li
                    key={student.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{student.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">DNI {student.dni}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void recordCheckIn(() => checkInManualAction(student.id))}
                    >
                      Marcar
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Historial del día */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Ingresos registrados hoy</CardTitle>
          <CardDescription>Solo movimientos de esta sede</CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Todavía no se registraron asistencias en el día de hoy.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {logs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium">{log.studentName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      DNI {log.studentDni} · {formatDateTime(log.checkedInAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{log.method === "qr" ? "QR" : "Manual"}</Badge>
                    <Badge variant={log.status === "granted" ? "default" : "destructive"}>
                      {log.status === "granted" ? "OK" : "Alerta"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
