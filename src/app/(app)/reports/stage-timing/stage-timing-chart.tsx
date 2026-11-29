"use client";

import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from "recharts";
import { fmtMinutes } from "@/lib/format";

const STAGE_BAR_COLOR = "#0ea5e9";

/** Split out for `next/dynamic` code-splitting — see page.tsx. */
export function ReportStageTimingChart({ data }: { data: { stage: string; label: string; avgMinutes: number; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip
          formatter={(v, _n, item) => [fmtMinutes(Number(v)), `Avg (${item.payload.count} change${item.payload.count === 1 ? "" : "s"})`]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Bar dataKey="avgMinutes" radius={[4, 4, 0, 0]}>
          {data.map((b) => (
            <Cell key={b.stage} fill={STAGE_BAR_COLOR} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
