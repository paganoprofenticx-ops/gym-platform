import { SlotsManager } from "@/features/slots/components/slots-manager";
import { getStaffSlotsData, upcomingWeekDates } from "@/features/slots/queries";
import { requirePermission } from "@/lib/auth/guards";

export const metadata = { title: "Turnos" };
export const dynamic = "force-dynamic";

export default async function TurnosPage() {
  const context = await requirePermission("training_slots:write");
  const [data, weekDates] = await Promise.all([
    getStaffSlotsData(context.gymId),
    Promise.resolve(upcomingWeekDates()),
  ]);

  return <SlotsManager data={data} weekDates={weekDates} />;
}
