"use client";

import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from "recharts";
import { fmtMinutes } from "@/lib/format";
import type { StageTimingBucket } from "@/hooks/use-stage-timing";

const BAR_COLOR = "#0ea5e9";

/** Split out for `next/dynamic` code-splitting — see stage-timing-widget.tsx. */
export function StageTimingChart({ data }: { data: StageTimingBucket[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} fontSize={10} width={32} />
        <Tooltip
          formatter={(v) => [fmtMinutes(Number(v)), "Avg time in stage"]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Bar dataKey="avgMinutes" radius={[4, 4, 0, 0]} maxBarSize={40} animationDuration={500}>
          {data.map((b) => (
            <Cell key={b.stage} fill={BAR_COLOR} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
