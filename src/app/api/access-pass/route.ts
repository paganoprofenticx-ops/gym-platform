import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getAuthContext } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createAccessPassToken } from "@/lib/attendance/token";
import { checkRateLimit } from "@/lib/security";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";

export const dynamic = "force-dynamic";

export async function GET() {
  const context = await getAuthContext();
  if (!context) {
    return NextResponse.json({ ok: false, error: "Iniciá sesión para ver tu pase" }, { status: 401 });
  }
  if (context.role !== "student") {
    return NextResponse.json(
      { ok: false, error: "El pase QR está disponible para cuentas de alumno" },
      { status: 403 },
    );
  }

  const rate = checkRateLimit({
    key: `access-pass:${context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Demasiadas actualizaciones del pase. Esperá unos segundos." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  try {
    const supabase = await createClient();
    // Una sola ola paralela: el nombre del gym viene embebido en `students` y la
    // membresía no depende de la ficha del alumno.
    const [{ data: student }, { data: membership }] = await withTimeout(
      Promise.all([
        supabase
          .from("students")
          .select("id, first_name, last_name, dni, status, gyms(name)")
          .eq("gym_id", context.gymId)
          .eq("user_id", context.userId)
          .maybeSingle(),
        supabase
          .from("memberships")
          .select("end_date, status")
          .eq("gym_id", context.gymId)
          .order("end_date", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]),
      DEFAULT_TIMEOUT_MS,
      "No se pudo consultar tu credencial a tiempo.",
    );

    if (!student) {
      return NextResponse.json(
        { ok: false, error: "Tu cuenta todavía no está vinculada a una ficha de alumno." },
        { status: 404 },
      );
    }

    const nowMs = Date.now();
    const pass = createAccessPassToken({
      gymId: context.gymId,
      studentId: student.id,
      nowMs,
    });

    const qrDataUrl = await QRCode.toDataURL(pass.token, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
      color: {
        dark: "#07090b",
        light: "#ffffff",
      },
    });

    const todayStr = new Date(nowMs).toISOString().slice(0, 10);
    const membershipActive =
      Boolean(membership) && membership?.status === "active" && membership.end_date >= todayStr;

    return NextResponse.json(
      {
        ok: true,
        token: pass.token,
        qrDataUrl,
        issuedAt: pass.issuedAt,
        expiresAt: pass.expiresAt,
        serverNow: nowMs,
        windowSeconds: pass.windowSeconds,
        student: {
          name: `${student.first_name} ${student.last_name}`.trim(),
          dni: student.dni,
          status: student.status,
        },
        gymName: (student.gyms as unknown as { name: string } | null)?.name ?? "KINETIC",
        membership: membership
          ? {
              status: membershipActive ? "active" : "expired",
              endDate: membership.end_date,
            }
          : null,
      },
      {
        headers: {
          "Cache-Control": "private, no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("[access-pass]", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { ok: false, error: "No se pudo generar el pase QR en este momento." },
      { status: 500 },
    );
  }
}
