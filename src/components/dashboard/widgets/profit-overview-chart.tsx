"use client";

import { ComposedChart, Bar, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { inr, inrCompact } from "@/lib/format";
import type { CombinedMonthStat } from "@/lib/combined-reports";

/** Split out for `next/dynamic` code-splitting — see profit-overview-widget.tsx. */
export function ProfitOverviewChart({ data, chartKind }: { data: CombinedMonthStat[]; chartKind: "bar" | "line" }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickFormatter={(v) => inrCompact(v)} tickLine={false} axisLine={false} fontSize={10} />
        <Tooltip
          formatter={(v, name) => [inr(Number(v)), name]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        {chartKind === "bar" ? (
          <>
            <Bar dataKey="stitchingRevenue" name="Stitching Revenue" fill="#0ea5e9" radius={[3, 3, 0, 0]} maxBarSize={24} animationDuration={500} />
            <Bar dataKey="salesRevenue" name="Sales Revenue" fill="#8b5cf6" radius={[3, 3, 0, 0]} maxBarSize={24} animationDuration={500} />
            <Bar dataKey="totalCost" name="Total Costs" fill="#f97316" radius={[3, 3, 0, 0]} maxBarSize={24} animationDuration={500} />
          </>
        ) : (
          <>
            <Line type="monotone" dataKey="stitchingRevenue" name="Stitching Revenue" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} animationDuration={500} />
            <Line type="monotone" dataKey="salesRevenue" name="Sales Revenue" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 3 }} animationDuration={500} />
            <Line type="monotone" dataKey="totalCost" name="Total Costs" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} animationDuration={500} />
          </>
        )}
        <Line type="monotone" dataKey="netProfit" name="Profit" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} animationDuration={500} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
