import { MemberSpace } from "@/features/member/components/member-space";
import { getMemberHomeData } from "@/features/member/queries";

export const metadata = { title: "Mi espacio" };
export const dynamic = "force-dynamic";

export default async function MemberHomePage() {
  const data = await getMemberHomeData();
  return <MemberSpace data={data} />;
}
