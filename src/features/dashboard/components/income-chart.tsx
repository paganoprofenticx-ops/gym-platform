"use client";

import dynamic from "next/dynamic";

export type IncomePoint = {
  key: string;
  label: string;
  income: number;
};

// Recharts pesa ~392 KB: se carga bajo demanda para no penalizar la navegación
// inicial al panel ni la hidratación del resto de rutas.
const IncomeChartCanvas = dynamic(
  () => import("./income-chart-canvas").then((mod) => mod.IncomeChartCanvas),
  {
    ssr: false,
    loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-white/[0.05]" />,
  },
);

export function IncomeChart({ data }: { data: IncomePoint[] }) {
  return <IncomeChartCanvas data={data} />;
}
