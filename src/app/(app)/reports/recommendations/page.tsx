"use client";

import { DateText } from "@/components/ui/date-text";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Sparkles, Send, CheckCircle2 } from "lucide-react";
import { TrendUpDuotoneIcon } from "@/components/icons/duotone-icons";
import { useCustomerRecommendations } from "@/hooks/use-customer-recommendations";
import { useSalesInvoices } from "@/hooks/use-sales-invoices";
import { ReportShell, ReportCard } from "@/components/reports/report-shell";
import { ReportActionsMenu } from "@/components/reports/report-actions-menu";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { fmtDate } from "@/lib/format";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { useReportDateRange, isWithinDateRange } from "@/lib/report-date-range";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { useTableSort } from "@/hooks/use-table-sort";
import { SortableTableHead } from "@/components/ui/sortable-table-head";

type RecommendationRow = { rec: { customerName: string; customerMobile: string; productName: string; score: number; channel: string; createdAt: string; id: string; productId: string }; converted: boolean; convertedDate?: string };

const RECOMMENDATION_SORT_COMPARATORS: Record<string, (a: RecommendationRow, b: RecommendationRow) => number> = {
  customer: (a, b) => a.rec.customerName.localeCompare(b.rec.customerName),
  mobile: (a, b) => a.rec.customerMobile.localeCompare(b.rec.customerMobile),
  product: (a, b) => a.rec.productName.localeCompare(b.rec.productName),
  match: (a, b) => a.rec.score - b.rec.score,
  channel: (a, b) => a.rec.channel.localeCompare(b.rec.channel),
  sent: (a, b) => a.rec.createdAt.localeCompare(b.rec.createdAt),
  outcome: (a, b) => Number(a.converted) - Number(b.converted),
};
const RECOMMENDATION_SORT_DESC_KEYS = new Set(["match", "sent"]);

/**
 * Phase 8: "is this feature actually generating sales?" — cross-references every logged
 * recommendation (Phase 6) against sales_invoices to see whether the customer went on to buy
 * that exact product afterward. A recommendation counts as converted if the customer has an
 * invoice for the same product_id dated after the recommendation was sent — a simple,
 * auditable attribution rule, not a statistical model.
 */
export default function RecommendationsReportPage() {
  const { data: recommendations, isLoading: recsLoading } = useCustomerRecommendations();
  const { data: invoices, isLoading: invoicesLoading } = useSalesInvoices();

  const isLoading = recsLoading || invoicesLoading;
  const [channel, setChannel] = useState<"all" | "whatsapp_api" | "wa_me">("all");
  const { preset, setPreset, customFrom, setCustomFrom, customTo, setCustomTo, range } = useReportDateRange();

  const rows = useMemo(() => {
    if (!recommendations || !invoices) return [];
    return recommendations
      .filter((rec) => isWithinDateRange(rec.createdAt, range))
      .filter((rec) => channel === "all" || (channel === "wa_me" ? rec.channel !== "whatsapp_api" : rec.channel === "whatsapp_api"))
      .map((rec) => {
        const convertedInvoice = invoices.find(
          (inv) =>
            inv.docStatus !== "draft" &&
            inv.customerMobile === rec.customerMobile &&
            new Date(inv.invoiceDate).getTime() >= new Date(rec.createdAt).getTime() &&
            inv.items.some((it) => it.productId === rec.productId)
        );
        return { rec, converted: !!convertedInvoice, convertedDate: convertedInvoice?.invoiceDate };
      });
  }, [recommendations, invoices, range, channel]);

  const totalSent = rows.length;
  const viaApi = rows.filter((r) => r.rec.channel === "whatsapp_api").length;
  const viaWaMe = totalSent - viaApi;
  const converted = rows.filter((r) => r.converted).length;
  const conversionRate = totalSent > 0 ? Math.round((converted / totalSent) * 100) : 0;

  const { sortKey, sortAsc, toggleSort, applySort } = useTableSort<RecommendationRow>(
    "recommendation-performance",
    RECOMMENDATION_SORT_COMPARATORS,
    RECOMMENDATION_SORT_DESC_KEYS
  );
  const sortedRows = applySort(rows);

  if (isLoading) return <div className="p-4 sm:p-6"><Skeleton className="h-64 w-full" /></div>;

  return (
    <ReportShell
      title="Recommendation Performance"
      description="Product recommendations sent to customers, and whether they led to a sale"
      actions={
        rows.length > 0 && (
          <ReportActionsMenu
            rows={rows.map(({ rec, converted, convertedDate }) => ({
              Customer: rec.customerName,
              Mobile: rec.customerMobile,
              Product: rec.productName,
              "Match %": rec.score,
              Channel: rec.channel === "whatsapp_api" ? "API" : "wa.me",
              Sent: fmtDate(rec.createdAt),
              Outcome: converted ? `Bought ${convertedDate ? fmtDate(convertedDate) : ""}` : "—",
            }))}
            filename="recommendation-performance"
            title="Recommendation Performance"
            summaryLines={[`Sent: ${totalSent}`, `Converted: ${converted} (${conversionRate}%)`]}
          />
        )
      }
    >
      {(recommendations || []).length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No recommendations sent yet"
          description="Send a WhatsApp recommendation from a product's edit page or a customer's profile to start tracking this."
        />
      ) : (
        <>
          <ReportFilterBar
            preset={preset}
            onPresetChange={setPreset}
            customFrom={customFrom}
            onCustomFromChange={setCustomFrom}
            customTo={customTo}
            onCustomToChange={setCustomTo}
            resultLabel={`${totalSent} recommendation${totalSent === 1 ? "" : "s"}`}
            category={
              <Select value={channel} onValueChange={(v) => v && setChannel(v as typeof channel)}>
                <SelectTrigger className="h-9 w-40">
                  <SelectValue>{channel === "all" ? "All Channels" : channel === "whatsapp_api" ? "API" : "wa.me"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Channels</SelectItem>
                  <SelectItem value="whatsapp_api">API</SelectItem>
                  <SelectItem value="wa_me">wa.me</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Recommendations sent" value={totalSent} icon={Send} />
            <StatCard label="Via WhatsApp API" value={viaApi} hint={`${viaWaMe} via wa.me`} icon={Sparkles} />
            <StatCard label="Converted to a sale" value={converted} icon={CheckCircle2} tone="success" />
            <StatCard label="Conversion rate" value={`${conversionRate}%`} icon={TrendUpDuotoneIcon} tone={conversionRate > 0 ? "success" : "default"} />
          </div>

          <MobileRecordList>
            <MobileRecordCard className="bg-muted/40">
              <MobileRecordHeader boldTitle title="Total" value={`${totalSent} sent`} showChevron={false} />
              <MobileRecordRow label="Converted" value={`${converted} (${conversionRate}%)`} />
            </MobileRecordCard>
            {sortedRows.slice(0, 100).map(({ rec, converted, convertedDate }) => (
              <MobileRecordCard key={rec.id}>
                <MobileRecordHeader
                  boldTitle title={
                    <Link href={`/crm/${rec.customerMobile}`} className="hover:underline">
                      {rec.customerName}
                    </Link>
                  }
                  value={`${rec.score}%`}
                  showChevron={false}
                />
                <MobileRecordRow label="Mobile" value={rec.customerMobile} />
                <MobileRecordRow
                  label="Product"
                  value={
                    <Link href={`/inventory/products/${rec.productId}/edit`} className="hover:underline">
                      {rec.productName}
                    </Link>
                  }
                />
                <MobileRecordRow label="Channel" value={<Badge variant={rec.channel === "whatsapp_api" ? "secondary" : "outline"}>{rec.channel === "whatsapp_api" ? "API" : "wa.me"}</Badge>} />
                <MobileRecordRow label="Sent" value={fmtDate(rec.createdAt)} />
                <MobileRecordRow
                  label="Outcome"
                  value={
                    converted ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="size-3.5" /> Bought {convertedDate ? fmtDate(convertedDate) : ""}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )
                  }
                />
              </MobileRecordCard>
            ))}
          </MobileRecordList>

          <ReportCard className="hidden sm:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead sortKey="customer" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Customer</SortableTableHead>
                    <SortableTableHead sortKey="mobile" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Mobile</SortableTableHead>
                    <SortableTableHead sortKey="product" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Product</SortableTableHead>
                    <SortableTableHead sortKey="match" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort} align="right">Match</SortableTableHead>
                    <SortableTableHead sortKey="channel" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Channel</SortableTableHead>
                    <SortableTableHead sortKey="sent" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Sent</SortableTableHead>
                    <SortableTableHead sortKey="outcome" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Outcome</SortableTableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="border-b-2 bg-muted/40 font-semibold">
                    <TableCell colSpan={5}>Total</TableCell>
                    <TableCell>{totalSent} sent</TableCell>
                    <TableCell>{converted} converted ({conversionRate}%)</TableCell>
                  </TableRow>
                  {sortedRows.slice(0, 100).map(({ rec, converted, convertedDate }) => (
                    <TableRow key={rec.id}>
                      <TableCell>
                        <Link href={`/crm/${rec.customerMobile}`} className="font-medium hover:underline">{rec.customerName}</Link>
                      </TableCell>
                      <TableCell>{rec.customerMobile}</TableCell>
                      <TableCell>
                        <Link href={`/inventory/products/${rec.productId}/edit`} className="hover:underline">{rec.productName}</Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{rec.score}%</TableCell>
                      <TableCell>
                        <Badge variant={rec.channel === "whatsapp_api" ? "secondary" : "outline"}>
                          {rec.channel === "whatsapp_api" ? "API" : "wa.me"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground"><DateText>{fmtDate(rec.createdAt)}</DateText></TableCell>
                      <TableCell>
                        {converted ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="size-3.5" /> Bought {convertedDate ? fmtDate(convertedDate) : ""}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </ReportCard>
        </>
      )}
    </ReportShell>
  );
}
