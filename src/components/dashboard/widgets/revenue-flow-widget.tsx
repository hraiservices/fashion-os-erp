"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useDashboardStats } from "@/hooks/use-dashboard-stats";
import { inrCompact } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { LiteChartGate } from "@/components/ui/lite-chart-gate";
import { useLightweightMode } from "@/hooks/use-lightweight-mode";

const RevenueFlowChart = dynamic(() => import("./revenue-flow-chart").then((m) => m.RevenueFlowChart), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-md bg-muted/40" />,
});

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

export function RevenueFlowWidget() {
  const { stats, isLoading } = useDashboardStats();
  const [lite] = useLightweightMode();
  if (isLoading || !stats) return <Skeleton className="h-80 w-full" />;

  return (
    <Link href="/reports/monthly" className="block rounded-xl border bg-card p-5 transition-colors hover:bg-muted/20">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Stitching Revenue Flow</h2>
        <span className="text-xs text-muted-foreground">Stitching orders only · last 6 months</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <LegendDot color="#0ea5e9" label={`Billed  ${inrCompact(stats.monthly.reduce((s, m) => s + m.billed, 0))}`} />
        <LegendDot color="#10b981" label={`Collected  ${inrCompact(stats.monthly.reduce((s, m) => s + m.collected, 0))}`} />
        <LegendDot color="#f97316" label={`Pending  ${inrCompact(stats.monthly.reduce((s, m) => s + m.pending, 0))}`} />
      </div>
      <div className="h-52">
        <LiteChartGate>{!lite && <RevenueFlowChart data={stats.monthly} />}</LiteChartGate>
      </div>
    </Link>
  );
}
