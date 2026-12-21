"use client";

import { DateText } from "@/components/ui/date-text";
import { use, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Wallet, Undo2, Trash2, Pencil, ScanLine } from "lucide-react";
import { useBillScanUrl } from "@/hooks/use-bill-scan";
import { ReceiptDuotoneIcon } from "@/components/icons/duotone-icons";
import { usePurchaseBill, usePurchaseBills } from "@/hooks/use-purchase-bills";
import { useVendor, useVendors } from "@/hooks/use-vendors";
import { DetailSidebarList } from "@/components/ui/detail-sidebar-list";
import { RecordPrevNext } from "@/components/ui/record-prev-next";
import { useVendorPaymentsForBill } from "@/hooks/use-vendor-payments";
import { useVendorCreditsForBill } from "@/hooks/use-vendor-credits";
import { useDeleteBill } from "@/hooks/use-purchase-mutations";
import { useCurrentUser } from "@/hooks/use-current-user";
import { inr, fmtDate } from "@/lib/format";
import { BILL_STATUS_LABELS, purchaseItemName } from "@/lib/purchases";
import { GST_TYPE_LABELS } from "@/lib/gst";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PaidAmount, BalanceDue } from "@/components/ui/money-text";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader } from "@/components/ui/mobile-record-list";
import { RecordVendorPaymentDialog } from "@/components/purchases/record-vendor-payment-dialog";
import { RaiseVendorCreditDialog } from "@/components/purchases/raise-vendor-credit-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useRouter } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";

export default function BillDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: bill, isLoading } = usePurchaseBill(id);
  const { data: vendor } = useVendor(bill?.vendorId || "");
  const { data: allBills } = usePurchaseBills();
  const { data: allVendors } = useVendors();
  const { data: payments } = useVendorPaymentsForBill(id);
  const { data: credits } = useVendorCreditsForBill(id);
  const { data: user } = useCurrentUser();
  const deleteBill = useDeleteBill();
  const billScanUrl = useBillScanUrl();

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);

  async function handleViewScan() {
    try {
      const url = await billScanUrl.mutateAsync(id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't open the original scan");
    }
  }

  const canManage = !!user?.perms.managePurchases;

  async function handleDelete() {
    if (!bill) return;
    try {
      await deleteBill.mutateAsync({ id: bill.id, billNumber: bill.billNumber, userEmail: user?.email });
      toast.success("Bill deleted — stock reverted");
      router.push("/purchases/bills");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete bill");
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 w-full lg:col-span-2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const vendorNameById = new Map((allVendors || []).map((v) => [v.id, v.name]));
  const sidebarItems = (allBills || []).map((b) => ({
    id: b.id,
    title: vendorNameById.get(b.vendorId) || b.billNumber,
    subtitle: b.billNumber,
    amountLabel: b.balance > 0 ? `${inr(b.balance)} due` : "Paid",
    amountTone: b.balance > 0 ? ("due" as const) : ("plain" as const),
    href: `/purchases/bills/${b.id}`,
  }));

  if (!bill) {
    return (
      <div className="flex items-start gap-4 p-4 sm:p-6">
        <DetailSidebarList items={sidebarItems} activeId={id} searchPlaceholder="Search bills…" emptyLabel="No bills yet" showSubtitle />
        <div className="min-w-0 flex-1 p-2">
          <EmptyState icon={ReceiptDuotoneIcon} title="Bill not found" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-4 p-4 sm:p-6">
      <DetailSidebarList items={sidebarItems} activeId={id} searchPlaceholder="Search bills…" emptyLabel="No bills yet" showSubtitle />
      <div className="min-w-0 flex-1 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <BackLink href="/purchases/bills">Bills</BackLink>
        <RecordPrevNext items={sidebarItems} activeId={id} />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{bill.billNumber}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {vendor?.name || "…"} · <DateText>{fmtDate(bill.billDate)}</DateText>
            {bill.dueDate && <> · Due <DateText>{fmtDate(bill.dueDate)}</DateText></>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {bill.scanPath && (
            <Button variant="outline" size="sm" onClick={handleViewScan} disabled={billScanUrl.isPending}>
              <ScanLine className="size-3.5" /> {billScanUrl.isPending ? "Opening…" : "View original scan"}
            </Button>
          )}
          <Badge variant={bill.paymentStatus === "paid" ? "secondary" : "outline"}>{BILL_STATUS_LABELS[bill.paymentStatus]}</Badge>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="space-y-4 lg:col-span-2">
          <div className="hidden overflow-x-auto rounded-xl border sm:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40">
                <tr>
                  <th className="p-2 text-left font-bold">Item</th>
                  <th className="p-2 text-right font-bold">Qty</th>
                  <th className="p-2 text-right font-bold">Cost/unit</th>
                  <th className="p-2 text-right font-bold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {bill.items.map((item, i) => (
                  <tr key={i}>
                    <td className="p-2">{purchaseItemName(item)}</td>
                    <td className="p-2 text-right tabular-nums">
                      {item.qty} {item.unitName}
                    </td>
                    <td className="p-2 text-right tabular-nums">{inr(item.unitCost)}</td>
                    <td className="p-2 text-right tabular-nums">{inr(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <MobileRecordList>
            {bill.items.map((item, i) => (
              <MobileRecordCard key={i}>
                <MobileRecordHeader title={purchaseItemName(item)} value={inr(item.amount)} showChevron={false} />
                <p className="text-xs text-muted-foreground">
                  {item.qty} {item.unitName} × {inr(item.unitCost)}
                </p>
              </MobileRecordCard>
            ))}
          </MobileRecordList>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <tfoot>
                <tr className="border-t bg-muted/30">
                  <td className="p-2 text-muted-foreground" colSpan={3}>
                    Taxable amount
                  </td>
                  <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(bill.taxableAmount)}</td>
                </tr>
                {bill.gstType !== "none" && (
                  <>
                    {bill.gstType === "intra" ? (
                      <>
                        <tr className="bg-muted/30">
                          <td className="p-2 text-muted-foreground" colSpan={3}>
                            CGST
                          </td>
                          <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(bill.cgst)}</td>
                        </tr>
                        <tr className="bg-muted/30">
                          <td className="p-2 text-muted-foreground" colSpan={3}>
                            SGST
                          </td>
                          <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(bill.sgst)}</td>
                        </tr>
                      </>
                    ) : (
                      <tr className="bg-muted/30">
                        <td className="p-2 text-muted-foreground" colSpan={3}>
                          IGST
                        </td>
                        <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(bill.igst)}</td>
                      </tr>
                    )}
                  </>
                )}
                {bill.shippingCharges > 0 && (
                  <tr className="bg-muted/30">
                    <td className="p-2 text-muted-foreground" colSpan={3}>
                      Shipping charges
                    </td>
                    <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(bill.shippingCharges)}</td>
                  </tr>
                )}
                {bill.otherCharges > 0 && (
                  <tr className="bg-muted/30">
                    <td className="p-2 text-muted-foreground" colSpan={3}>
                      Other charges
                    </td>
                    <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(bill.otherCharges)}</td>
                  </tr>
                )}
                <tr className="border-t font-medium">
                  <td className="p-2" colSpan={3}>
                    Total ({GST_TYPE_LABELS[bill.gstType]})
                  </td>
                  <td className="p-2 text-right tabular-nums">{inr(bill.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {(payments?.length || 0) > 0 && (
            <section className="rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">Payments ({payments?.length})</h2>
              </div>
              <ul className="divide-y">
                {payments?.map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <p>{p.method}</p>
                      <p className="text-xs text-muted-foreground">
                        <DateText>{fmtDate(p.date)}</DateText>
                        {p.note && ` · ${p.note}`}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">{inr(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(credits?.length || 0) > 0 && (
            <section className="rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">Vendor credits ({credits?.length})</h2>
              </div>
              <ul className="divide-y">
                {credits?.map((c) => (
                  <li key={c.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <p>{c.creditNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        <DateText>{fmtDate(c.date)}</DateText> · {c.reason}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-red-600 dark:text-red-400">-{inr(c.total)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {bill.notes && (
            <div className="rounded-xl border bg-muted/30 p-4 text-sm">
              <p className="mb-1 font-medium">Notes</p>
              {bill.notes}
            </div>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-4">
          <div className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg bg-border">
              <div className="min-w-0 bg-card p-3 text-center">
                <p className="truncate text-lg font-semibold tabular-nums">{inr(bill.total)}</p>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total</p>
              </div>
              <div className="min-w-0 bg-card p-3 text-center">
                <PaidAmount amount={bill.paidTotal} className="block truncate text-lg" />
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Paid</p>
              </div>
              <div className="min-w-0 bg-card p-3 text-center">
                <BalanceDue amount={bill.balance} paidLabel={inr(bill.balance)} className="block truncate text-lg" />
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Balance</p>
              </div>
            </div>

            {canManage && (
              <>
                {bill.balance > 0 && (
                  <Button variant="success" className="mt-4 w-full h-12 text-base sm:h-7 sm:text-[0.8rem]" onClick={() => setPaymentOpen(true)}>
                    <Wallet className="size-4" /> Record payment
                  </Button>
                )}

                <div className="mt-4 space-y-1.5">
                  <p className="px-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Manage</p>
                  <Button variant="outline" className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]" nativeButton={false} render={<Link href={`/purchases/bills/${bill.id}/edit`} />}>
                    <Pencil className="size-4" /> Edit
                  </Button>
                  <Button variant="outline" className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]" onClick={() => setCreditOpen(true)}>
                    <Undo2 className="size-4" /> Raise vendor credit
                  </Button>
                </div>

                <div className="mt-4 border-t pt-4">
                  <AlertDialog>
                    <AlertDialogTrigger render={<Button variant="destructive" className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]"><Trash2 className="size-4" /> Delete bill</Button>} />
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete {bill.billNumber}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This reverses the stock this bill added to raw materials, and cannot be undone.
                          {(payments?.length || 0) > 0 && " This bill has recorded payments — delete those first."}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {canManage && (
        <>
          <RecordVendorPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} billId={bill.id} vendorId={bill.vendorId} billNumber={bill.billNumber} balance={bill.balance} />
          <RaiseVendorCreditDialog open={creditOpen} onOpenChange={setCreditOpen} vendorId={bill.vendorId} billId={bill.id} billNumber={bill.billNumber} />
        </>
      )}
      </div>
    </div>
  );
}
