"use client";

import { ComposedChart, Bar, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import type { PipelineVelocityBucket } from "@/lib/analytics";

/** Split out for `next/dynamic` code-splitting — see pipeline-velocity-widget.tsx. */
export function PipelineVelocityChart({ data, chartKind }: { data: PipelineVelocityBucket[]; chartKind: "bar" | "line" }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis yAxisId="days" tickLine={false} axisLine={false} fontSize={10} />
        <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} fontSize={10} />
        <Tooltip
          formatter={(v, name) => [name === "On-time %" ? `${v}%` : `${v} days`, name]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        {chartKind === "bar" ? (
          <Bar yAxisId="days" dataKey="avgDaysToReady" name="Avg days to Ready" fill="#0ea5e9" radius={[3, 3, 0, 0]} maxBarSize={28} animationDuration={500} />
        ) : (
          <Line yAxisId="days" type="monotone" dataKey="avgDaysToReady" name="Avg days to Ready" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} animationDuration={500} />
        )}
        <Line yAxisId="pct" type="monotone" dataKey="onTimePct" name="On-time %" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} animationDuration={500} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
