"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { LiteChartGate } from "@/components/ui/lite-chart-gate";
import { useLightweightMode } from "@/hooks/use-lightweight-mode";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Radio } from "lucide-react";
import { UsersDuotoneIcon } from "@/components/icons/duotone-icons";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useOrdersLight } from "@/hooks/use-orders-light";
import { useTailorName } from "@/hooks/use-employees";
import { getTailorPerformance } from "@/lib/analytics";
import { rangeStartKey, type ChartRange } from "@/lib/period-buckets";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { LegendDot, NumberStat, useLiveRefresh } from "@/components/dashboard/widgets/chart-widget-kit";

const TailorPerformanceChart = dynamic(() => import("./tailor-performance-chart").then((m) => m.TailorPerformanceChart), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-md bg-muted/40" />,
});

const RANGE_OPTIONS: { value: ChartRange; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "6m", label: "6 Months" },
];

// Keeps the chart readable — the leaderboard link goes to the full report for anyone with
// more tailors than fit comfortably on one card.
const MAX_TAILORS_SHOWN = 8;

export function TailorPerformanceWidget() {
  const { data: user } = useCurrentUser();
  const qc = useQueryClient();
  const tailorName = useTailorName();
  const [range, setRange] = useState<ChartRange>("month");
  const [lite] = useLightweightMode();

  const { data: orders, isLoading } = useOrdersLight();

  useLiveRefresh(qc, [["orders-light"]]);

  const stats = useMemo(() => {
    if (!orders) return [];
    const cutoff = rangeStartKey(range);
    const inRange = orders.filter((o) => o.inDate && o.inDate >= cutoff);
    return getTailorPerformance(inRange).slice(0, MAX_TAILORS_SHOWN);
  }, [orders, range]);

  // Defense in depth — see profit-overview-widget.tsx's identical comment. The dashboard page
  // keeps this out of a non-admin/manager layout entirely (isWidgetVisibleForRole).
  if (user && user.role !== "admin" && user.role !== "manager") return null;

  if (isLoading) return <Skeleton className="h-96 w-full" />;

  const chartData = stats.map((s) => ({ ...s, name: tailorName(s.tailor) }));
  const totalRevenue = stats.reduce((s, t) => s + t.revenue, 0);
  const totalOrders = stats.reduce((s, t) => s + t.ordersCount, 0);
  const totalRework = stats.reduce((s, t) => s + t.reworkCount, 0);

  return (
    <section className="flex h-full flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Tailor Performance</h2>
          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Radio className="size-2.5 animate-pulse" /> Live
          </span>
        </div>
        <Link href="/reports/tailor-workload" className="flex shrink-0 items-center gap-1 text-xs text-primary hover:underline">
          Full report <ArrowRight className="size-3" />
        </Link>
      </div>

      <div className="w-full max-w-52">
        <SegmentedToggle value={range} onChange={setRange} options={RANGE_OPTIONS} ariaLabel="Time range" />
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <NumberStat label="Revenue" value={totalRevenue} color="var(--color-foreground)" />
        <NumberStat label="Orders" value={totalOrders} />
        <NumberStat label="Rework" value={totalRework} color={totalRework > 0 ? "#ef4444" : undefined} />
      </div>

      {chartData.length === 0 ? (
        <EmptyState icon={UsersDuotoneIcon} title="No tailor activity in this range" className="border-0 flex-1" />
      ) : (
        <>
          <div className="mb-1 flex flex-wrap items-center gap-4">
            <LegendDot color="#0ea5e9" label="Revenue" />
            <LegendDot color="#ef4444" label="Rework count" />
          </div>
          <div className="min-h-52 flex-1">
            <LiteChartGate>{!lite && <TailorPerformanceChart data={chartData} />}</LiteChartGate>
          </div>
        </>
      )}
    </section>
  );
}
