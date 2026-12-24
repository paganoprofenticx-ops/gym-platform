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
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="kineticIncome" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c4ff3e" stopOpacity={0.38} />
              <stop offset="55%" stopColor="#c4ff3e" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#c4ff3e" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#8f9ba6", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
            dy={6}
          />
          <YAxis
            tick={{ fill: "#8f9ba6", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
            width={66}
            tickFormatter={(value: number) =>
              value >= 1000 ? `$${Math.round(value / 1000)}k` : `$${value}`
            }
          />
          <Tooltip
            cursor={{ stroke: "rgba(196,255,62,0.35)", strokeWidth: 1, strokeDasharray: "4 4" }}
            contentStyle={{
              backgroundColor: "rgba(13, 17, 22, 0.96)",
              border: "1px solid rgba(196, 255, 62, 0.25)",
              borderRadius: 12,
              boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
              color: "#f2f5f7",
              fontSize: 12,
              fontFamily: "var(--font-mono)",
            }}
            formatter={(value) => [formatCurrencyARS(Number(value ?? 0)), "Ingresos"]}
          />
          <Area
            type="monotone"
            dataKey="income"
            stroke="#c4ff3e"
            strokeWidth={2.5}
            activeDot={{ r: 5, fill: "#c4ff3e", stroke: "#07090b", strokeWidth: 2 }}
            fill="url(#kineticIncome)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
