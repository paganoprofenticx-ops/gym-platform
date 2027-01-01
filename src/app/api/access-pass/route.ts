import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getAuthContext } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { createAccessPassToken } from "@/lib/attendance/token";
import { checkRateLimit } from "@/lib/security";
import { withTimeout } from "@/lib/timeout";
import { todayInTimeZone } from "@/lib/training/schedule";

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
    const { data: student } = await withTimeout(
      supabase
        .from("students")
        .select("id, first_name, last_name, dni, status, gyms(name, timezone)")
        .eq("gym_id", context.gymId)
        .eq("user_id", context.userId)
        .maybeSingle(),
    );

    if (!student) {
      return NextResponse.json(
        { ok: false, error: "Tu cuenta todavía no está vinculada a una ficha de alumno." },
        { status: 404 },
      );
    }

    const gym = (student.gyms as unknown as { name: string; timezone: string | null } | null) ?? null;
    const { data: membership } = await withTimeout(
      supabase
        .from("memberships")
        .select("end_date, status")
        .eq("gym_id", context.gymId)
        .eq("student_id", student.id)
        .eq("status", "active")
        .gte("end_date", todayInTimeZone(gym?.timezone ?? undefined))
        .order("end_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
    );

    if (!membership) {
      return NextResponse.json(
        { ok: false, error: "Necesitás una membresía activa para generar tu pase QR." },
        { status: 403 },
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
        gymName: gym?.name ?? "KINETIC",
        membership: { status: "active" as const, endDate: membership.end_date },
      },
      {
        headers: {
          "Cache-Control": "private, no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("[access-pass]", error instanceof Error ? error.message : error);
    const status = error instanceof AppError && error.code === "TIMEOUT" ? 504 : 500;
    return NextResponse.json(
      { ok: false, error: "No se pudo generar el pase QR en este momento." },
      { status },
    );
  }
}
