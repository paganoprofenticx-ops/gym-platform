import { BillingManager } from "@/features/billing/components/billing-manager";
import { getBillingData } from "@/features/billing/queries";
import { uuidSchema } from "@/lib/validation/common";

export const metadata = { title: "Membresías y pagos" };
export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ alumno?: string }>;
}) {
  const params = await searchParams;
  const data = await getBillingData();
  const defaultStudentId =
    params.alumno && uuidSchema.safeParse(params.alumno).success ? params.alumno : undefined;
  return <BillingManager data={data} defaultStudentId={defaultStudentId} />;
}
