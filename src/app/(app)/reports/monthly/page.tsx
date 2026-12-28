"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useReportsData } from "@/hooks/use-reports-data";
import { useOrderExpensesByOrderId } from "@/hooks/use-order-expenses";
import { useLightweightMode } from "@/hooks/use-lightweight-mode";
import { getStitchingPnl } from "@/lib/analytics";
import { inr } from "@/lib/format";
import { ReportShell, ReportCard, ReportTable, ReportTotalsRow, Th, Td } from "@/components/reports/report-shell";
import { ReportActionsMenu } from "@/components/reports/report-actions-menu";
import { LiteChartGate } from "@/components/ui/lite-chart-gate";
import { Skeleton } from "@/components/ui/skeleton";
import { BalanceDue } from "@/components/ui/money-text";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { StatCard } from "@/components/ui/stat-card";
import { ClipboardList, TrendingDown } from "lucide-react";
import { ReceiptDuotoneIcon, TrendUpDuotoneIcon, WalletDuotoneIcon } from "@/components/icons/duotone-icons";

const MonthlyChart = dynamic(() => import("./monthly-chart").then((m) => m.MonthlyChart), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-md bg-muted/40" />,
});
import { useReportDateRange, isWithinDateRange } from "@/lib/report-date-range";
import { useTableSort } from "@/hooks/use-table-sort";

type MonthlyRow = ReturnType<typeof getStitchingPnl>[number];

const SORT_COMPARATORS: Record<string, (a: MonthlyRow, b: MonthlyRow) => number> = {
  month: (a, b) => a.label.localeCompare(b.label),
  count: (a, b) => a.count - b.count,
  billed: (a, b) => a.billed - b.billed,
  collected: (a, b) => a.collected - b.collected,
  pending: (a, b) => a.pending - b.pending,
  tailorCost: (a, b) => a.tailorCost - b.tailorCost,
  materialCost: (a, b) => a.fabricCost + a.otherCost + a.stitchingExpenses - (b.fabricCost + b.otherCost + b.stitchingExpenses),
  netProfit: (a, b) => a.netProfit - b.netProfit,
};
const SORT_DESC_KEYS = new Set(["count", "billed", "collected", "pending", "tailorCost", "materialCost", "netProfit"]);

/** The month buckets shown are always the trailing 6 months (see getStitchingPnl) — the date
 *  range narrows which orders count toward each bucket, not the window of months shown.
 *
 *  Cost side (see getStitchingPnl in @/lib/analytics for the full rule, and the forensic-audit
 *  note there): every order's cost is `computeOrderProfit()` — the same canonical calculation
 *  used by the New/Edit Order forms, Order Details, and the Order Profitability report — summed
 *  into the month it was billed in. Tailor Cost comes from each order's own garments[]
 *  payableAmount; Material Cost here combines fabric, other order-level costs, and stitching
 *  expense line items. Profit is Billed (accrual) minus that cost, not Collected minus cost. */
export default function MonthlyPnlPage() {
  const { orders, isLoading } = useReportsData();
  const { data: expensesByOrderId, isLoading: orderExpensesLoading } = useOrderExpensesByOrderId();
  const { preset, setPreset, customFrom, setCustomFrom, customTo, setCustomTo, range } = useReportDateRange();
  const [lite] = useLightweightMode();

  const monthly = useMemo(
    () => getStitchingPnl(orders.filter((o) => isWithinDateRange(o.inDate, range)), expensesByOrderId),
    [orders, expensesByOrderId, range]
  );
  const { sortKey, sortAsc, toggleSort, applySort } = useTableSort<MonthlyRow>("reports-monthly", SORT_COMPARATORS, SORT_DESC_KEYS);
  const sortedMonthly = applySort(monthly);

  if (isLoading || orderExpensesLoading) return <div className="p-4 sm:p-6"><Skeleton className="h-80 w-full" /></div>;

  const totals = monthly.reduce(
    (acc, m) => ({
      count: acc.count + m.count,
      billed: acc.billed + m.billed,
      collected: acc.collected + m.collected,
      pending: acc.pending + m.pending,
      tailorCost: acc.tailorCost + m.tailorCost,
      materialCost: acc.materialCost + m.fabricCost + m.otherCost + m.stitchingExpenses,
      totalCost: acc.totalCost + m.totalCost,
      netProfit: acc.netProfit + m.netProfit,
    }),
    { count: 0, billed: 0, collected: 0, pending: 0, tailorCost: 0, materialCost: 0, totalCost: 0, netProfit: 0 }
  );

  return (
    <ReportShell
      title="Stitching Monthly P&L"
      description="Stitching orders only — billed revenue minus each order's own tailor and material cost (the same calculation as the New/Edit Order forms and Order Profitability) over the last 6 months. For both revenue streams combined, see Combined P&L."
      actions={
        <ReportActionsMenu
          rows={sortedMonthly.map((m) => ({
            Month: m.label,
            Orders: m.count,
            Billed: m.billed,
            Collected: m.collected,
            Pending: m.pending,
            "Tailor Cost": m.tailorCost,
            "Material Cost": m.fabricCost + m.otherCost + m.stitchingExpenses,
            "Net Profit": m.netProfit,
          }))}
          filename="stitching-monthly-pl"
          title="Stitching Monthly P&L"
          summaryLines={[
            `Total billed: ${inr(totals.billed)}`,
            `Total collected: ${inr(totals.collected)}`,
            `Total tailor cost: ${inr(totals.tailorCost)}`,
            `Total material cost: ${inr(totals.materialCost)}`,
            `Net profit: ${inr(totals.netProfit)}`,
          ]}
        />
      }
    >
      <ReportFilterBar
        preset={preset}
        onPresetChange={setPreset}
        customFrom={customFrom}
        onCustomFromChange={setCustomFrom}
        customTo={customTo}
        onCustomToChange={setCustomTo}
      />

      {/* Same headline cards as Combined P&L, on this report's own basis (billed revenue minus each
          order's tailor + material cost), over the selected range. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Total Revenue" value={inr(totals.billed)} icon={TrendUpDuotoneIcon} tone="success" />
        <StatCard label="Total Cost" value={inr(totals.totalCost)} icon={TrendingDown} tone="danger" />
        <StatCard label="Net Profit" value={inr(totals.netProfit)} icon={WalletDuotoneIcon} tone={totals.netProfit >= 0 ? "success" : "danger"} />
        <StatCard label="Margin" value={totals.billed > 0 ? `${Math.round((totals.netProfit / totals.billed) * 100)}%` : "—"} icon={ReceiptDuotoneIcon} />
        <StatCard label="Orders" value={totals.count} icon={ClipboardList} />
      </div>

      <ReportCard className="p-4">
        <div className="h-64 sm:h-72">
          <LiteChartGate>{!lite && <MonthlyChart data={monthly} />}</LiteChartGate>
        </div>
      </ReportCard>

      <MobileRecordList>
        <MobileRecordCard className="bg-muted/40">
          <MobileRecordHeader boldTitle title="Total" value={inr(totals.netProfit)} showChevron={false} valueClassName="text-emerald-600 dark:text-emerald-400" />
          <MobileRecordRow label="Orders" value={totals.count} />
          <MobileRecordRow label="Billed" value={inr(totals.billed)} />
          <MobileRecordRow label="Collected" value={inr(totals.collected)} valueClassName="text-emerald-600 dark:text-emerald-400" />
          <MobileRecordRow label="Pending" value={inr(totals.pending)} />
          <MobileRecordRow label="Tailor Cost" value={inr(totals.tailorCost)} valueClassName="text-red-600 dark:text-red-400" />
          <MobileRecordRow label="Material Cost" value={inr(totals.materialCost)} valueClassName="text-red-600 dark:text-red-400" />
          <MobileRecordRow label="Net Profit" value={inr(totals.netProfit)} valueClassName={totals.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"} />
        </MobileRecordCard>
        {sortedMonthly.map((m) => (
          <MobileRecordCard key={m.month}>
            <MobileRecordHeader boldTitle title={m.label} value={inr(m.netProfit)} showChevron={false} valueClassName="text-emerald-600 dark:text-emerald-400" />
            <MobileRecordRow label="Orders" value={m.count} />
            <MobileRecordRow label="Billed" value={inr(m.billed)} />
            <MobileRecordRow label="Collected" value={inr(m.collected)} valueClassName="text-emerald-600 dark:text-emerald-400" />
            <MobileRecordRow label="Pending" value={m.pending > 0 ? <BalanceDue amount={m.pending} /> : "—"} />
            <MobileRecordRow label="Tailor Cost" value={inr(m.tailorCost)} valueClassName="text-red-600 dark:text-red-400" />
            <MobileRecordRow label="Material Cost" value={inr(m.fabricCost + m.otherCost + m.stitchingExpenses)} valueClassName="text-red-600 dark:text-red-400" />
            <MobileRecordRow label="Net Profit" value={inr(m.netProfit)} valueClassName={m.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"} />
          </MobileRecordCard>
        ))}
      </MobileRecordList>
      <div className="hidden sm:block">
      <ReportTable>
        <thead className="border-b bg-muted/40">
          <tr>
            <Th sortKey="month" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Month</Th>
            <Th align="right" sortKey="count" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Orders</Th>
            <Th align="right" sortKey="billed" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Billed</Th>
            <Th align="right" sortKey="collected" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Collected</Th>
            <Th align="right" sortKey="pending" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Pending</Th>
            <Th align="right" sortKey="tailorCost" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Tailor Cost</Th>
            <Th align="right" sortKey="materialCost" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Material Cost</Th>
            <Th align="right" sortKey="netProfit" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Net Profit</Th>
          </tr>
        </thead>
        <tbody className="divide-y">
          <ReportTotalsRow>
            <Td>Total</Td>
            <Td align="right">{totals.count}</Td>
            <Td align="right">{inr(totals.billed)}</Td>
            <Td align="right">{inr(totals.collected)}</Td>
            <Td align="right">{inr(totals.pending)}</Td>
            <Td align="right" className="text-red-600 dark:text-red-400">{inr(totals.tailorCost)}</Td>
            <Td align="right" className="text-red-600 dark:text-red-400">{inr(totals.materialCost)}</Td>
            <Td align="right" className={totals.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>{inr(totals.netProfit)}</Td>
          </ReportTotalsRow>
          {sortedMonthly.map((m) => (
            <tr key={m.month} className="hover:bg-muted/30">
              <Td className="font-medium">{m.label}</Td>
              <Td align="right">{m.count}</Td>
              <Td align="right">{inr(m.billed)}</Td>
              <Td align="right" className="text-emerald-600 dark:text-emerald-400">
                {inr(m.collected)}
              </Td>
              <Td align="right">{m.pending > 0 ? <BalanceDue amount={m.pending} /> : "—"}</Td>
              <Td align="right" className="text-red-600 dark:text-red-400">{inr(m.tailorCost)}</Td>
              <Td align="right" className="text-red-600 dark:text-red-400">{inr(m.fabricCost + m.otherCost + m.stitchingExpenses)}</Td>
              <Td align="right" className={m.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>{inr(m.netProfit)}</Td>
            </tr>
          ))}
        </tbody>
      </ReportTable>
      </div>
    </ReportShell>
  );
}
