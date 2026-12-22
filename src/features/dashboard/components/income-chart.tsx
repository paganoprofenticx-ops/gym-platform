"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCurrencyARS } from "@/lib/utils";

export type IncomePoint = {
  key: string;
  label: string;
  income: number;
};

export function IncomeChart({ data }: { data: IncomePoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="kineticIncome" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#b8ff3c" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#b8ff3c" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#2a2f33" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fill: "#94a3b8", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={64}
            tickFormatter={(value: number) =>
              value >= 1000 ? `$${Math.round(value / 1000)}k` : `$${value}`
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0b0d0f",
              border: "1px solid #2a2f33",
              borderRadius: 8,
              color: "#f4f4f5",
              fontSize: 12,
            }}
            formatter={(value) => [formatCurrencyARS(Number(value ?? 0)), "Ingresos"]}
          />
          <Area
            type="monotone"
            dataKey="income"
            stroke="#b8ff3c"
            strokeWidth={2}
            fill="url(#kineticIncome)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
