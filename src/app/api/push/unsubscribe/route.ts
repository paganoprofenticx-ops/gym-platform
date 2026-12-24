import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pushUnsubscribeSchema } from "@/lib/validation/push";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = pushUnsubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Endpoint inválido" }, { status: 400 });
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint)
    .eq("user_id", user.id);
  if (error) {
    return NextResponse.json({ ok: false, error: "No se pudo quitar la suscripción" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
