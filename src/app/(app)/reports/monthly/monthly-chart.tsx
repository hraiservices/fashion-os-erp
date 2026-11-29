"use client";

import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { inr } from "@/lib/format";
import type { getStitchingPnl } from "@/lib/analytics";

type MonthlyRow = ReturnType<typeof getStitchingPnl>[number];

/** Split out for `next/dynamic` code-splitting — see page.tsx. */
export function MonthlyChart({ data }: { data: MonthlyRow[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip
          formatter={(v) => inr(Number(v))}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="billed" name="Billed" stroke="var(--color-primary)" strokeWidth={2} fill="var(--color-primary)" fillOpacity={0.12} />
        <Area type="monotone" dataKey="collected" name="Collected" stroke="#059669" strokeWidth={2} fill="#059669" fillOpacity={0.12} />
        <Area type="monotone" dataKey="netProfit" name="Net Profit" stroke="#7c3aed" strokeWidth={2} fill="#7c3aed" fillOpacity={0.1} />
        <Area type="monotone" dataKey="tailoringExpense" name="Tailoring Expense" stroke="#ef4444" strokeWidth={2} fill="#ef4444" fillOpacity={0.08} />
        <Area type="monotone" dataKey="tailorSalaryExpense" name="Salary Paid to Tailor" stroke="#f97316" strokeWidth={2} fill="#f97316" fillOpacity={0.08} />
        <Area type="monotone" dataKey="tailorPayrollCost" name="Tailor Payroll" stroke="#d946ef" strokeWidth={2} fill="#d946ef" fillOpacity={0.08} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
