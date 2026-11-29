"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { inr } from "@/lib/format";

// Duplicated in top-expenses-widget.tsx rather than imported from there — importing this file
// would pull its `recharts` import in statically, defeating the point of the dynamic import.
const DONUT_COLORS = ["#0ea5e9", "#f97316", "#10b981", "#8b5cf6", "#f59e0b", "#ef4444", "#06b6d4"];

/** Split out for `next/dynamic` code-splitting — see top-expenses-widget.tsx. */
export function TopExpensesChart({ data }: { data: { category: string; amount: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} cx="50%" cy="50%" innerRadius={42} outerRadius={70} dataKey="amount" nameKey="category" paddingAngle={2}>
          {data.map((_, i) => (
            <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(v) => [inr(Number(v)), ""]} contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
