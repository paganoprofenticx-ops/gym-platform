import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pushSubscriptionSchema } from "@/lib/validation/push";
import { checkRateLimit } from "@/lib/security";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  }

  const rate = checkRateLimit({
    key: `push:sub:${user.id}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Demasiados intentos" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const { data: gymId } = await supabase.rpc("current_gym_id");
  if (!gymId) {
    return NextResponse.json({ ok: false, error: "Sin gimnasio activo" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = pushSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Suscripción push inválida" },
      { status: 400 },
    );
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      gym_id: gymId,
      user_id: user.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.p256dh,
      auth: parsed.data.auth,
      user_agent:
        parsed.data.user_agent ?? request.headers.get("user-agent")?.slice(0, 512) ?? null,
    },
    { onConflict: "endpoint" },
  );
  if (error) {
    const status = error.code === "42501" || error.code === "23505" ? 403 : 500;
    return NextResponse.json({ ok: false, error: "No se pudo guardar la suscripción" }, { status });
  }

  return NextResponse.json({ ok: true });
}
