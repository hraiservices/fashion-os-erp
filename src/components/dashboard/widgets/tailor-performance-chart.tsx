"use client";

import { ComposedChart, Bar, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { inr, inrCompact } from "@/lib/format";

export interface TailorPerformancePoint {
  name: string;
  revenue: number;
  reworkCount: number;
}

/** Split out for `next/dynamic` code-splitting — see tailor-performance-widget.tsx. */
export function TailorPerformanceChart({ data }: { data: TailorPerformancePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} interval={0} angle={-20} textAnchor="end" height={40} />
        <YAxis yAxisId="rev" tickFormatter={(v) => inrCompact(v)} tickLine={false} axisLine={false} fontSize={10} />
        <YAxis yAxisId="rework" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} fontSize={10} />
        <Tooltip
          formatter={(v, name) => [name === "Revenue" ? inr(Number(v)) : v, name]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Bar yAxisId="rev" dataKey="revenue" name="Revenue" fill="#0ea5e9" radius={[3, 3, 0, 0]} maxBarSize={32} animationDuration={500} />
        <Line yAxisId="rework" type="monotone" dataKey="reworkCount" name="Rework count" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} animationDuration={500} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
