"use client";

import { BarChart, Bar, ResponsiveContainer, XAxis, Tooltip, CartesianGrid } from "recharts";
import { inr } from "@/lib/format";
import type { MonthPurchase } from "@/components/purchases/vendor-purchase-chart";

/** Split out for `next/dynamic` code-splitting — see vendor-purchase-chart.tsx. */
export function VendorPurchaseChartImpl({ data }: { data: MonthPurchase[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip
          formatter={(v) => [inr(Number(v)), "Purchases"]}
          contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }}
        />
        <Bar dataKey="total" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
