"use client";

import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { inr } from "@/lib/format";

/** Split out for `next/dynamic` code-splitting — see page.tsx. */
export function CombinedPlChart({ data }: { data: { label: string; revenue: number; totalCost: number; netProfit: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip
          formatter={(v) => inr(Number(v))}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#0ea5e9" strokeWidth={2} fill="#0ea5e9" fillOpacity={0.12} />
        <Area type="monotone" dataKey="totalCost" name="Cost" stroke="#ef4444" strokeWidth={2} fill="#ef4444" fillOpacity={0.12} />
        <Area type="monotone" dataKey="netProfit" name="Net Profit" stroke="#059669" strokeWidth={2} fill="#059669" fillOpacity={0.12} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
