"use client";

import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { inr, inrCompact } from "@/lib/format";
import type { MonthlyStat } from "@/lib/analytics";

/** Split into its own module so `next/dynamic` can code-split Recharts out of the main bundle —
 *  see monthly-overview-widget.tsx, which only ever references this component when Light Weight
 *  mode is off. A static `import ... from "recharts"` inside that file would get bundled
 *  regardless of whether the chart ever renders; this file existing separately is what lets the
 *  dynamic import actually skip downloading it. */
export function MonthlyOverviewChart({ data }: { data: MonthlyStat[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barGap={2}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickFormatter={(v) => inrCompact(v)} tickLine={false} axisLine={false} fontSize={10} />
        <Tooltip
          formatter={(v, name) => [inr(Number(v)), name]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Bar dataKey="billed" name="Billed" fill="#0ea5e9" radius={[3, 3, 0, 0]} maxBarSize={32} />
        <Bar dataKey="collected" name="Collected" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={32} />
      </BarChart>
    </ResponsiveContainer>
  );
}
