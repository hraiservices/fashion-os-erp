"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useDashboardStats } from "@/hooks/use-dashboard-stats";
import { Skeleton } from "@/components/ui/skeleton";
import { LiteChartGate } from "@/components/ui/lite-chart-gate";
import { useLightweightMode } from "@/hooks/use-lightweight-mode";

// Dynamically imported (not a static `import ... from "recharts"` here) so Light Weight mode
// genuinely skips downloading the chart bundle, not just rendering it — see monthly-overview-chart.tsx.
const MonthlyOverviewChart = dynamic(() => import("./monthly-overview-chart").then((m) => m.MonthlyOverviewChart), {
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

export function MonthlyOverviewWidget() {
  const { stats, isLoading } = useDashboardStats();
  const [lite] = useLightweightMode();
  if (isLoading || !stats) return <Skeleton className="h-72 w-full" />;

  return (
    <Link href="/reports/monthly" className="block rounded-xl border bg-card p-5 transition-colors hover:bg-muted/20">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Stitching Monthly Overview</h2>
        <span className="text-xs text-muted-foreground">View report</span>
      </div>
      <div className="mb-3 flex items-center gap-4">
        <LegendDot color="#0ea5e9" label="Billed" />
        <LegendDot color="#10b981" label="Collected" />
      </div>
      <div className="h-48">
        <LiteChartGate>{!lite && <MonthlyOverviewChart data={stats.monthly} />}</LiteChartGate>
      </div>
    </Link>
  );
}
