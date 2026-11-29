"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { inr, fmtDate } from "@/lib/format";
import type { ClosingHistoryRow } from "@/lib/day-book-insights";

/** Split out for `next/dynamic` code-splitting — see day-book-panels.tsx's VarianceHistoryCard. */
export function DayBookVarianceChart({ data, onPickDay }: { data: (ClosingHistoryRow & { label: string })[]; onPickDay?: (date: string) => void }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={10} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} fontSize={10} />
        <ReferenceLine y={0} stroke="currentColor" opacity={0.3} />
        <Tooltip formatter={(v) => inr(Number(v))} labelFormatter={(_l, p) => (p?.[0]?.payload ? fmtDate(p[0].payload.date) : "")} contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }} />
        {/* Click a bar to jump straight to that day in the Day Book — previously a red bar
            could only be read ("something was short that day"), not opened to see why. */}
        <Bar dataKey="variance" name="Variance" radius={[3, 3, 0, 0]} cursor={onPickDay ? "pointer" : undefined} onClick={(d: unknown) => onPickDay?.((d as { date: string }).date)}>
          {data.map((d) => (
            <Cell key={d.date} fill={d.variance === 0 ? "#94a3b8" : d.variance < 0 ? "#ef4444" : "#059669"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
