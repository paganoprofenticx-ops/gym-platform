import { Bell, CalendarDays, ClipboardList, Dumbbell, History, QrCode } from "lucide-react";

export type MemberTab =
  | "train"
  | "turnos"
  | "rutinas"
  | "pass"
  | "history"
  | "membership"
  | "notifications";

const MEMBER_TABS: readonly MemberTab[] = [
  "train",
  "turnos",
  "pass",
  "rutinas",
  "history",
  "membership",
  "notifications",
];

export function parseMemberTab(value?: string): MemberTab | null {
  return MEMBER_TABS.find((tab) => tab === value) ?? null;
}

/** Tabs visibles en la barra inferior. «Plan» vive en el menú del nombre. */
export function getMemberNavItems({
  hasActiveMembership,
  unread = 0,
}: {
  hasActiveMembership: boolean;
  unread?: number;
}): { id: MemberTab; label: string; icon: typeof Dumbbell; badge?: number }[] {
  return [
    ...(hasActiveMembership
      ? ([
          { id: "train", label: "Entrenar", icon: Dumbbell },
          { id: "turnos", label: "Turnos", icon: CalendarDays },
          { id: "pass", label: "Pase", icon: QrCode },
        ] as const)
      : []),
    { id: "history", label: "Progreso", icon: History },
    { id: "rutinas", label: "Rutinas", icon: ClipboardList },
    { id: "notifications", label: "Avisos", icon: Bell, badge: unread },
  ];
}
