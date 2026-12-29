"use client";

import { useState } from "react";
import { inr } from "@/lib/format";
import { stageLabel } from "@/lib/lead-stages";
import { useTargetsReport, useTargetsMeta } from "@/hooks/use-targets";
import { useReportDateRange } from "@/lib/report-date-range";
import { TargetsReportView, LeadTypeReportFilter, type ReportColumn } from "@/components/targets/report-page";
import { StatCard } from "@/components/ui/stat-card";
import { ChartBarDuotoneIcon, UsersDuotoneIcon, WalletDuotoneIcon } from "@/components/icons/duotone-icons";

type Row = { stage: string; count: number; value: number; likelyValue: number };

export default function LeadPipelinePage() {
  const dr = useReportDateRange("this-month");
  const meta = useTargetsMeta().data;
  const [typeFilter, setTypeFilter] = useState("");
  const q = useTargetsReport("pipeline", undefined, true, typeFilter); // a snapshot of the open leads right now — the date range doesn't apply
  const d = q.data;
  const rows: Row[] = d?.rows ?? [];
  const columns: ReportColumn<Row>[] = [
    { label: "Stage", cell: (r) => stageLabel(r.stage, meta?.stageLabels), exportValue: (r) => stageLabel(r.stage, meta?.stageLabels) },
    { label: "Expected ₹", align: "right", cell: (r) => inr(r.value), exportValue: (r) => r.value },
    { label: "Leads", align: "right", cell: (r) => r.count, exportValue: (r) => r.count },
    { label: "Likely to close ₹", align: "right", cell: (r) => inr(r.likelyValue), exportValue: (r) => r.likelyValue },
  ];
  return (
    <TargetsReportView
      title="Lead Pipeline"
      description="How many open leads sit in each stage right now and what they are worth."
      showDates={false}
      filename="lead-pipeline"
      dateRange={dr}
      loading={q.isLoading}
      error={q.error?.message}
      rows={rows}
      columns={columns}
      rowKey={(r) => r.stage}
      summaryLines={d ? [`Open leads: ${d.openCount}`, `Open value: ${inr(d.openValue)}`, `Likely to close: ${inr(d.likelyValue)}`] : []}
      emptyTitle="No leads yet"
      above={
        <>
          <LeadTypeReportFilter types={meta?.leadTypes} value={typeFilter} onChange={setTypeFilter} />
          {d && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
              <StatCard icon={UsersDuotoneIcon} label="Open leads" value={String(d.openCount)} />
              <StatCard icon={WalletDuotoneIcon} label="Open value" value={inr(d.openValue)} />
              <StatCard icon={ChartBarDuotoneIcon} label="Likely to close" value={inr(d.likelyValue)} />
            </div>
          )}
        </>
      }
    />
  );
}
