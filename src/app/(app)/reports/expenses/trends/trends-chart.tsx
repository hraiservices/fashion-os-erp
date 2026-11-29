"use client";

import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from "recharts";
import { inr } from "@/lib/format";

// Duplicated in page.tsx rather than imported from there — importing this file would pull its
// `recharts` import in statically, defeating the point of the dynamic import.
const METHOD_COLORS = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#be185d"];

/** Split out for `next/dynamic` code-splitting — see page.tsx. */
export function TrendsChart({ data, methods }: { data: Record<string, string | number>[]; methods: string[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip
          formatter={(v) => inr(Number(v))}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        {methods.map((m, i) => (
          <Bar key={m} dataKey={m} stackId="expense" fill={METHOD_COLORS[i % METHOD_COLORS.length]} radius={i === methods.length - 1 ? [4, 4, 0, 0] : undefined}>
            {data.map((_, idx) => (
              <Cell key={idx} />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
