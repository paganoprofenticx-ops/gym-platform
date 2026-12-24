import { MemberSpace } from "@/features/member/components/member-space";
import { getMemberHomeData } from "@/features/member/queries";

export const metadata = { title: "Mi espacio" };
export const dynamic = "force-dynamic";

export default async function MemberHomePage({
  searchParams,
}: {
  searchParams: Promise<{ pago?: string }>;
}) {
  const params = await searchParams;
  const data = await getMemberHomeData();
  return <MemberSpace data={data} paymentStatus={params.pago} />;
}
