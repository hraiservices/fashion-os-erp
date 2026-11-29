"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { LiteChartGate } from "@/components/ui/lite-chart-gate";
import { useLightweightMode } from "@/hooks/use-lightweight-mode";
import { ArrowRight, Radio } from "lucide-react";
import { ClockDuotoneIcon } from "@/components/icons/duotone-icons";
import { useStageTiming } from "@/hooks/use-stage-timing";
import { istDateString } from "@/lib/ist-date";
import { fmtMinutes } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { NumberStat, useLiveRefresh } from "@/components/dashboard/widgets/chart-widget-kit";

const StageTimingChart = dynamic(() => import("./stage-timing-chart").then((m) => m.StageTimingChart), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-md bg-muted/40" />,
});

/** Today's stage-change speed, at a glance — how long each stage is taking and who's fastest/
 *  slowest, click through to /reports/stage-timing for the full date-range breakdown and the
 *  per-change audit trail. */
export function StageTimingWidget() {
  const qc = useQueryClient();
  const [lite] = useLightweightMode();
  const today = istDateString();
  const { data, isLoading } = useStageTiming({ from: today, to: today });

  useLiveRefresh(qc, [["stage-timing", today, today]]);

  if (isLoading) return <Skeleton className="h-96 w-full" />;

  const byStage = data?.byStage || [];
  const byEmployee = data?.byEmployee || [];
  const fastest = byEmployee[0];
  const slowest = byEmployee[byEmployee.length - 1];

  return (
    <section className="flex h-full flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Stage Change Speed</h2>
          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Radio className="size-2.5 animate-pulse" /> Live
          </span>
        </div>
        <Link href="/reports/stage-timing" className="flex shrink-0 items-center gap-1 text-xs text-primary hover:underline">
          Full report <ArrowRight className="size-3" />
        </Link>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <NumberStat label="Stage changes today" value={data?.summary?.count || 0} />
        <div className="min-w-[6rem]">
          <p className="text-xs text-muted-foreground">Avg time per change</p>
          <p className="text-lg font-bold tabular-nums">{data?.summary?.avgMinutes != null ? fmtMinutes(data.summary.avgMinutes) : "—"}</p>
        </div>
      </div>

      {byStage.length === 0 ? (
        <EmptyState icon={ClockDuotoneIcon} title="No stage changes today" className="border-0 flex-1" />
      ) : (
        <>
          <div className="min-h-40 flex-1">
            <LiteChartGate>{!lite && <StageTimingChart data={byStage} />}</LiteChartGate>
          </div>
          {(fastest || slowest) && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
              {fastest && (
                <p>
                  ⚡ Fastest today: <span className="font-medium text-foreground">{fastest.name}</span> ({fmtMinutes(fastest.avgMinutes)} avg)
                </p>
              )}
              {slowest && slowest !== fastest && (
                <p>
                  🐢 Slowest today: <span className="font-medium text-foreground">{slowest.name}</span> ({fmtMinutes(slowest.avgMinutes)} avg)
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
