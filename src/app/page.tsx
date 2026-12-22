import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/guards";
import { isStaff } from "@/lib/auth/permissions";

export default async function RootPage() {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  redirect(isStaff(context.role) ? "/panel" : "/mi");
}
