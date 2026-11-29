"use client";

import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from "recharts";
import { inr } from "@/lib/format";
import type { DayBookModule } from "@/lib/day-book";

/** Split out for `next/dynamic` code-splitting — see page.tsx's "Charts & Staff" section. */
export function FinancialSummaryChart({ data, onBarClick }: { data: { name: string; value: number; color: string }[]; onBarClick: (name: string) => void }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip formatter={(v) => inr(Number(v))} contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }} />
        <Bar
          dataKey="value"
          radius={[4, 4, 0, 0]}
          cursor="pointer"
          onClick={(d: unknown) => onBarClick((d as { name?: string }).name || "")}
        >
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RangeBilledVsCollectedChart({ data }: { data: { label: string; totalBilled: number; payments: number; expenses: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} fontSize={11} />
        <Tooltip formatter={(v) => inr(Number(v))} contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }} />
        <Bar dataKey="totalBilled" name="Billed" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
        <Bar dataKey="payments" name="Collected" fill="#059669" radius={[3, 3, 0, 0]} />
        <Bar dataKey="expenses" name="Expenses" fill="#ef4444" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ActivityByModuleChart({ data, onBarClick }: { data: { module: DayBookModule; label: string; count: number }[]; onBarClick: (m: DayBookModule) => void }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.25} />
        <XAxis type="number" tickLine={false} axisLine={false} fontSize={11} allowDecimals={false} />
        <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} fontSize={11} width={80} />
        <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-popover)", fontSize: 12 }} />
        <Bar
          dataKey="count"
          fill="#0ea5e9"
          radius={[0, 4, 4, 0]}
          cursor="pointer"
          onClick={(d: unknown) => {
            const m = (d as { module?: DayBookModule }).module;
            if (m) onBarClick(m);
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
