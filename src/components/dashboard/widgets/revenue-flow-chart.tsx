"use client";

import { AreaChart, Area, ResponsiveContainer, XAxis, Tooltip, CartesianGrid } from "recharts";
import { inr } from "@/lib/format";
import type { MonthlyStat } from "@/lib/analytics";

/** Split out for `next/dynamic` code-splitting — see revenue-flow-widget.tsx. */
export function RevenueFlowChart({ data }: { data: MonthlyStat[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id="gBilled2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.2} />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="gCollected2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.2} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip
          formatter={(v, name) => [inr(Number(v)), name]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Area type="monotone" dataKey="billed" name="Billed" stroke="#0ea5e9" strokeWidth={2} fill="url(#gBilled2)" dot={{ r: 3, fill: "#0ea5e9" }} />
        <Area type="monotone" dataKey="collected" name="Collected" stroke="#10b981" strokeWidth={2} fill="url(#gCollected2)" dot={{ r: 3, fill: "#10b981" }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
