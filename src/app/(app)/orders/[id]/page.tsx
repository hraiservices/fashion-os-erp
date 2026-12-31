"use client";

import { DateText } from "@/components/ui/date-text";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ChevronDown, ArrowLeft, Pencil, Trash2, Wallet, ArrowRight, Phone, User, Clock, RotateCcw, Tag as TagIcon, TrendingUp, TrendingDown, Receipt, FileDown, Ban, Ruler, MoreVertical, CalendarClock, Printer } from "lucide-react";
import { useOrder } from "@/hooks/use-order";
import { MaterialsPanel } from "@/components/orders/materials-panel";
import { useOrdersLight } from "@/hooks/use-orders-light";
import { useOrderGroup } from "@/hooks/use-order-group";
import { useCustomerByMobile } from "@/hooks/use-customer";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useAdvanceStage, useCancelOrder, useDeleteOrder, useUpdateOrder, useSetOrderRework, useDeleteOrderPayment, useBackfillOrderPayment, useRenameOrder } from "@/hooks/use-order-mutations";
import { useOrderPayments } from "@/hooks/use-order-payments";
import { orderTailorLabel } from "@/lib/order-tailor";
import { useActiveTailors, useEmployeeIdScrubber, useTailorName } from "@/hooks/use-employees";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useAppSetting } from "@/hooks/use-app-setting";
import { useOrderExpensesFor } from "@/hooks/use-order-expenses";
import { computeOrderProfit } from "@/lib/order-profit";
import { getNextStage, STAGE_META, LINING_LABELS, buildWhatsAppMessage, buildWhatsAppUrl, isValidManualOrderNumber, DEFAULT_RATES, type Lining, type RateCard } from "@/lib/business-rules";
import { DEFAULT_STITCHING_WHATSAPP_TEMPLATES } from "@/lib/stitching-whatsapp";
import { STAGE_STYLE } from "@/lib/design/stages";
import { resolveWaType } from "@/lib/wa-type";
import { inr, fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { hapticSuccess } from "@/lib/haptics";
import { hasMeasurements, hydrateMeasurements } from "@/lib/measurements";
import { useMeasureFields } from "@/hooks/use-measure-fields";
import { MeasurementView } from "@/components/measurements/measurement-grid";
import { OrderAttachments } from "@/components/orders/order-attachments";
import { useResolvedMediaUrls } from "@/hooks/use-order-media";
import { StageBadge, DueBadge, MoveToStageLabel } from "@/components/orders/stage-badge";
import { PaymentModal } from "@/components/orders/payment-modal";
import { GarmentChecklistRow } from "@/components/orders/garment-checklist";
import { ReworkDialog } from "@/components/orders/rework-dialog";
import { MeasurementsQuickDialog } from "@/components/orders/measurements-quick-dialog";
import { printTailorSheetLabel, printTailorSheetA4 } from "@/lib/tailor-sheet";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BalanceDue } from "@/components/ui/money-text";
import { WhatsAppButton } from "@/components/ui/whatsapp-button";
import { TrialScheduleButton } from "@/components/orders/trial-schedule";
import { ReadyPhotoShare } from "@/components/orders/ready-photo-share";
import { ThankYouButton } from "@/components/orders/thank-you-button";
import { UpiPayButton } from "@/components/payments/upi-pay-dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { DetailSidebarList } from "@/components/ui/detail-sidebar-list";
import type { Garment } from "@/lib/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { BackLink } from "@/components/ui/back-link";
import { CustomerLink } from "@/components/crm/customer-link";

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: order, isLoading } = useOrder(id);
  // order.images may hold Storage object paths since the order-media migration
  // (src/lib/supabase/media-storage.ts) alongside legacy base64 data: URLs — resolve to
  // displayable URLs before handing to OrderAttachments.
  const displayImages = useResolvedMediaUrls(order?.images || []);
  const { data: customer } = useCustomerByMobile(order?.mobile || "");
  // Other orders from the same "one order per garment" split submission (see the New Order
  // form's split checkbox) — the authoritative list, unlike the approximate badges on the
  // kanban/orders-list cards which only count what's already loaded on that screen.
  const { data: orderGroup } = useOrderGroup(order?.groupId ?? null);
  const groupSiblings = (orderGroup || []).filter((o) => o.id !== id);
  // Same list + ordering (newest-first by created_at) the notification bell and dashboard
  // widgets already query — reused here just to let the detail page step to the adjacent
  // order without forcing a round trip back through the list's own filters/search/sort.
  const { data: allOrders } = useOrdersLight();
  const orderIndex = allOrders?.findIndex((o) => o.id === id) ?? -1;
  const prevOrderId = orderIndex > 0 ? allOrders?.[orderIndex - 1]?.id : undefined;
  const nextOrderId = orderIndex >= 0 && allOrders && orderIndex < allOrders.length - 1 ? allOrders[orderIndex + 1]?.id : undefined;
  const { data: user } = useCurrentUser();
  const { data: shop } = useShopSettings();
  const { data: rates } = useAppSetting<RateCard>("rates", DEFAULT_RATES);
  const { data: waTemplates } = useAppSetting("stitchingWhatsAppTemplates", DEFAULT_STITCHING_WHATSAPP_TEMPLATES);
  const advanceStage = useAdvanceStage();
  const deleteOrder = useDeleteOrder();
  const cancelOrder = useCancelOrder();
  const [cancelReason, setCancelReason] = useState("");
  const renameOrder = useRenameOrder();
  const [renameOpen, setRenameOpen] = useState(false);
  const [newOrderNumber, setNewOrderNumber] = useState("");
  const renameError = newOrderNumber && !isValidManualOrderNumber(newOrderNumber.trim()) ? "Only letters, numbers, dots, dashes and underscores (no spaces or slashes)" : null;
  const updateOrder = useUpdateOrder();
  const setRework = useSetOrderRework();
  const tailorName = useTailorName();
  const scrubIds = useEmployeeIdScrubber();
  const { data: tailors } = useActiveTailors();
  const canEditTailor = !!user?.perms.editOrder;
  const { data: measureFields } = useMeasureFields();
  const { data: orderExpenses } = useOrderExpensesFor(id);
  const { data: orderPayments, isError: paymentsError } = useOrderPayments(id);
  const deletePayment = useDeleteOrderPayment();
  const backfillPayment = useBackfillOrderPayment();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [reworkDialogOpen, setReworkDialogOpen] = useState(false);
  const [measureDialogOpen, setMeasureDialogOpen] = useState(false);
  // Cancel/Delete used to each own an AlertDialogTrigger button sitting directly in the action
  // row — moved into the "More" menu below, so these are now controlled from a DropdownMenuItem
  // instead (same pattern as confirmAdvanceOpen further down).
  const [cancelOrderOpen, setCancelOrderOpen] = useState(false);
  const [deleteOrderOpen, setDeleteOrderOpen] = useState(false);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  // The orders list page confirms every stage change before firing it (see handleAdvance there)
  // — this page's own "Move to" button skipped that dialog entirely and changed the stage
  // immediately on click, which is exactly the "confirmation pop-up doesn't show, stage just
  // changes" bug reported from here specifically.
  const [confirmAdvanceOpen, setConfirmAdvanceOpen] = useState(false);
  // Mobile-only accordion state for the lower sections (#2) — Garments starts open since it's
  // what staff look at most; everything else starts collapsed to cut down scrolling on a phone.
  // Ignored on sm+, which always shows every section (see each section's "sm:block" override).
  const [openSections, setOpenSections] = useState<Set<string>>(() => new Set(["garments"]));
  function toggleSection(key: string) {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  // Mobile sticky mini header (#3) — shown once the main order header card scrolls out of view,
  // via IntersectionObserver rather than a scroll-position calculation (simpler, no scroll
  // listener to throttle).
  const headerRef = useRef<HTMLDivElement>(null);
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setShowStickyHeader(!entry.isIntersecting), { rootMargin: "-1px 0px 0px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLoading, order]);

  async function doDeletePayment() {
    if (!deletePaymentId) return;
    try {
      await deletePayment.mutateAsync({ orderId: id, paymentId: deletePaymentId });
      toast.success("Payment deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete payment");
    } finally {
      setDeletePaymentId(null);
    }
  }

  async function doBackfillPayment() {
    try {
      await backfillPayment.mutateAsync(id);
      toast.success("Payment record created — you can now delete it from here if needed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create payment record");
    }
  }

  async function doRename() {
    const trimmed = newOrderNumber.trim();
    if (!trimmed || !isValidManualOrderNumber(trimmed)) return;
    try {
      const res = await renameOrder.mutateAsync({ id, newId: trimmed });
      setRenameOpen(false);
      toast.success(`Order renamed to ${res.order.id}`);
      // The old id's page (this one) is gone the moment the rename lands — move on before the
      // user hits reload and gets a 404 for an id that no longer exists.
      router.replace(`/orders/${res.order.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to rename order");
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-9 w-20" />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
          <div className="space-y-4 lg:col-span-8">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }
  const sidebarItems = (allOrders || []).map((o) => ({
    id: o.id,
    title: o.id,
    subtitle: `${o.name} · ${o.status}`,
    amountLabel: o.balance > 0 ? `${inr(o.balance)} due` : "Paid",
    amountTone: o.balance > 0 ? ("due" as const) : ("plain" as const),
    href: `/orders/${o.id}`,
  }));

  if (!order) {
    return (
      <div className="flex items-start gap-4 p-4 sm:p-6">
        <DetailSidebarList items={sidebarItems} activeId={id} searchPlaceholder="Search orders…" emptyLabel="No orders yet" />
        <div className="min-w-0 flex-1 p-2">
          <EmptyState icon={ArrowLeft} title="Order not found" action={<Button nativeButton={false} render={<Link href="/orders" />}>Back to orders</Button>} />
        </div>
      </div>
    );
  }

  const next = getNextStage(order.status);
  const orderName = order.name;
  const trackUrl = typeof window !== "undefined" && customer?.shareToken ? `${window.location.origin}/track/${customer.shareToken}` : undefined;
  const waUrl = buildWhatsAppUrl({ ...order, trackUrl }, resolveWaType(order), shop, waTemplates);
  const paymentReminderUrl = buildWhatsAppUrl({ ...order, trackUrl }, "paymentDue", shop, waTemplates);
  const paidPct = order.total > 0 ? Math.round((order.advance / order.total) * 100) : 0;

  const orderBalance = order.balance;
  const profit = computeOrderProfit(order, orderExpenses || []);
  function requestAdvance() {
    if (next === "payment" && orderBalance > 0) {
      toast.error(`Clear balance of ${inr(orderBalance)} before marking as paid`);
      return;
    }
    setConfirmAdvanceOpen(true);
  }

  async function advance() {
    setConfirmAdvanceOpen(false);
    try {
      const res = await advanceStage.mutateAsync(id);
      const s = res.order.status;
      hapticSuccess();
      toast.success(s === "ready" ? "Marked ready for pickup" : s === "payment" ? "Marked as paid" : "Stage updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to advance stage");
    }
  }

  async function doDelete() {
    try {
      const { creditIssuedNote } = await deleteOrder.mutateAsync({ id, name: orderName, userEmail: user?.email });
      toast.success("Order deleted");
      if (creditIssuedNote) toast.info(creditIssuedNote, { duration: 8000 });
      router.push("/orders");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete order");
    }
  }

  async function handleGarmentsChange(next: Garment[]) {
    try {
      await updateOrder.mutateAsync({ id, patch: { garments: next }, userEmail: user?.email });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update checklist");
    }
  }

  /** Moves the order to another tailor. Garments that were on the old order-level tailor (or on nobody) follow; a garment given to someone else on purpose stays put. */
  async function changeOrderTailor(next: string) {
    if (!order || next === (order.tailor || "")) return;
    const garments = order.garments.map((g) => (!g.tailor || g.tailor === order.tailor ? { ...g, tailor: next } : g));
    try {
      await updateOrder.mutateAsync({ id, patch: { tailor: next, garments }, userEmail: user?.email });
      toast.success("Tailor changed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to change the tailor");
    }
  }

  async function changeGarmentTailor(index: number, next: string) {
    if (!order) return;
    try {
      const garments = order.garments.map((g, i) => (i === index ? { ...g, tailor: next } : g));
      // When every garment ends up with the same tailor, the order's own tailor follows so lists and reports agree.
      const same = garments.every((g) => g.tailor === next);
      await updateOrder.mutateAsync({ id, patch: { garments, ...(same && next ? { tailor: next } : {}) }, userEmail: user?.email });
      toast.success("Tailor changed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to change the tailor");
    }
  }

  async function clearRework() {
    try {
      await setRework.mutateAsync({ orderId: id, flag: false });
      toast.success("Rework flag cleared");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to clear rework flag");
    }
  }

  // Single most important action for the mobile sticky bar below — whichever one a tailor/
  // counter staffer would reach for first on this order right now. Priority: move the order
  // forward > collect an owed balance. The full button row further down still has every action
  // (including this one) in normal flow — this bar is a shortcut so it doesn't require
  // scrolling past Garments/Payments/History to find it.
  const primaryAction = user?.perms.changeStage && next
    ? { label: <><ArrowRight className="size-4 shrink-0" /> <span className="truncate"><MoveToStageLabel label={STAGE_META[next].label} /></span></>, onClick: requestAdvance, className: STAGE_STYLE[next].solid }
    : user?.perms.managePayments && order.balance > 0
      ? { label: <><Wallet className="size-4 shrink-0" /> <span className="truncate">Collect payment</span></>, onClick: () => setPaymentOpen(true), className: "" }
      : null;

  return (
    <div className="flex items-start gap-4 p-4 sm:p-6">
      <DetailSidebarList items={sidebarItems} activeId={id} searchPlaceholder="Search orders…" emptyLabel="No orders yet" />
      <div className={cn("min-w-0 flex-1 space-y-4", primaryAction && "pb-32 sm:pb-6")}>
      {primaryAction && (
        // Stacked above the global mobile tab bar (`MobileTabBar`, fixed bottom-0, z-40,
        // min-h-12 + its own safe-area padding) rather than at bottom-0 itself — otherwise the
        // tab bar would sit on top of and hide this bar entirely. Mirrors the same
        // `calc(3rem + safe-area-inset-bottom)` convention the Dashboard's own bottom-tabs bar
        // (PR #474) already uses for the same reason.
        <div
          className="fixed inset-x-0 z-30 border-t bg-card/95 p-3 pr-20 backdrop-blur-sm sm:hidden print:hidden"
          style={{ bottom: "calc(3rem + env(safe-area-inset-bottom))" }}
        >
          <Button className={cn("h-12 w-full text-base", primaryAction.className)} disabled={advanceStage.isPending} onClick={primaryAction.onClick}>
            {primaryAction.label}
          </Button>
        </div>
      )}
      {/* Mobile sticky mini header (#3) — appears once the main header card below scrolls out of
       *  view, so the customer's name and a tap-to-call link stay reachable without scrolling
       *  back up. sm:hidden since desktop never scrolls this far before the lg:col-span-4 header
       *  column runs out of its own content. Pinned to top-14 (below the app topbar); the
       *  primary-action bar above is pinned to the bottom instead, so the two never collide. */}
      {showStickyHeader && (
        <div className="fixed inset-x-0 top-14 z-20 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-2 backdrop-blur-sm sm:hidden">
          <p className="min-w-0 truncate text-sm font-semibold">{order.name}</p>
          <a href={`tel:${order.mobile}`} aria-label={`Call ${order.name}`} className="flex h-9 shrink-0 items-center gap-1 rounded-md border px-3 text-sm font-medium">
            <Phone className="size-3.5" /> Call
          </a>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <BackLink href="/orders">Orders</BackLink>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="outline"
            size="icon-sm"
            className="size-9 sm:size-8"
            aria-label="Previous order"
            title="Previous order"
            disabled={!prevOrderId}
            onClick={() => prevOrderId && router.push(`/orders/${prevOrderId}`)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            className="size-9 sm:size-8"
            aria-label="Next order"
            title="Next order"
            disabled={!nextOrderId}
            onClick={() => nextOrderId && router.push(`/orders/${nextOrderId}`)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
      {/* Header */}
      <div ref={headerRef} className="overflow-hidden rounded-xl border bg-card">
        <div className={cn("h-1", STAGE_STYLE[order.status].accent)} />
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-1.5">
                <h1 className="truncate text-xl font-semibold tracking-tight">{order.name}</h1>
                <CustomerLink mobile={order.mobile} label={order.name} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span>{order.id}</span>
                {user?.perms.deleteOrder && (
                  <Dialog
                    open={renameOpen}
                    onOpenChange={(open) => {
                      setRenameOpen(open);
                      if (open) setNewOrderNumber(order.id);
                    }}
                  >
                    <DialogTrigger
                      render={
                        <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" aria-label="Change order number" title="Change order number">
                          <Pencil className="size-3.5" />
                        </button>
                      }
                    />
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Change order number</DialogTitle>
                        <DialogDescription>
                          This is the order&apos;s actual id — every payment, expense, log entry, and shared link that points at {order.id} will be repointed to the new number.
                        </DialogDescription>
                      </DialogHeader>
                      <Input
                        value={newOrderNumber}
                        onChange={(e) => setNewOrderNumber(e.target.value)}
                        placeholder="e.g. SOR-2026-0193"
                        autoFocus
                      />
                      {renameError && <p className="text-[11px] text-destructive">{renameError}</p>}
                      <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setRenameOpen(false)} disabled={renameOrder.isPending}>
                          Cancel
                        </Button>
                        <Button
                          onClick={doRename}
                          disabled={renameOrder.isPending || !newOrderNumber.trim() || newOrderNumber.trim() === order.id || !!renameError}
                        >
                          {renameOrder.isPending ? "Renaming…" : "Rename"}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}
                <a href={`tel:${order.mobile}`} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Phone className="size-3.5" /> {order.mobile}
                </a>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <StageBadge stage={order.status} />
              <DueBadge order={order} />
              {order.reworkFlag && (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950/40 dark:text-red-400">
                  <RotateCcw className="size-3" /> Rework
                </span>
              )}
              {order.cancelledAt && (
                <span className="inline-flex items-center gap-1 rounded-full border border-zinc-400/40 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  <Ban className="size-3" /> Cancelled
                </span>
              )}
            </div>
          </div>

          {/* A voided order still renders in full — the point of cancelling rather than deleting is
              that the record survives — so it has to say plainly that it no longer counts. */}
          {order.cancelledAt && (
            <div className="mt-3 rounded-lg border bg-muted/60 p-3 text-sm">
              <p className="font-medium">This order was cancelled</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {order.cancelReason || "No reason recorded"} · <DateText>{fmtDate(order.cancelledAt)}</DateText>
                {order.cancelledBy ? ` · by ${order.cancelledBy}` : ""}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                It is excluded from revenue, receivables and the work board. The record is kept for your audit trail.
              </p>
            </div>
          )}

          {order.reworkFlag && (
            <div className="mt-3 rounded-lg border border-red-500/30 bg-red-50 p-3 text-sm dark:bg-red-950/40">
              <p className="font-medium text-red-700 dark:text-red-400">Flagged for rework</p>
              <p className="mt-0.5 text-xs text-red-700/80 dark:text-red-400/80">{order.reworkReason}</p>
              {order.reworkCount > 1 && (
                <p className="mt-0.5 text-xs text-red-700/80 dark:text-red-400/80">Sent back {order.reworkCount} times total</p>
              )}
              {user?.perms.changeStage && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={setRework.isPending} onClick={clearRework}>
                    Clear rework flag
                  </Button>
                  <Button variant="outline" size="sm" disabled={setRework.isPending} onClick={() => setReworkDialogOpen(true)}>
                    Flag again
                  </Button>
                </div>
              )}
            </div>
          )}
          {!order.reworkFlag && order.reworkCount > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">Previously sent back for rework {order.reworkCount} {order.reworkCount === 1 ? "time" : "times"}.</p>
          )}

          {/* Payment progress — the number the shop cares about most */}
          <div className="mt-4 rounded-lg bg-muted/50 p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wide text-muted-foreground">Balance due</span>
              <BalanceDue amount={order.balance} paidLabel="Paid in full" className="text-xl" />
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-background">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, paidPct)}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
              <span>Paid {inr(order.advance)}</span>
              <span>Total {inr(order.total)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Full action row — every action (including whichever one the mobile sticky bar above
          shortcuts to) in normal document flow, not just a fixed bar. Every button is `flex-1`
          with a `basis` floor, not a fixed-column grid — a grid's column count is set by
          container width alone, so whenever the trailing row had fewer buttons than that column
          count (e.g. 2 buttons in a 3-column grid), the leftover column just sat empty instead
          of the row filling out. flex-1 lets each wrapped row's items share exactly that row's
          width, however many end up on it. */}
      <div className="space-y-2 print:hidden">
        {/* Full-width stacked below `sm:` instead of flex-wrap's basis-36 — "Move to DELIVERED"
         *  (and similarly long stage names) was truncating when squeezed two-to-a-row on a phone;
         *  `sm:` restores the original side-by-side row once there's enough width for it. */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {user?.perms.changeStage && next && (
            <Button className={cn("h-12 min-w-0 w-full text-base sm:h-10 sm:w-auto sm:flex-1 sm:basis-36 sm:text-sm", STAGE_STYLE[next].solid)} disabled={advanceStage.isPending} onClick={requestAdvance}>
              <ArrowRight className="size-4 shrink-0" /> <span className="truncate"><MoveToStageLabel label={STAGE_META[next].label} /></span>
            </Button>
          )}
          {user?.perms.managePayments && order.balance > 0 && (
            <Button variant="outline" className="h-12 min-w-0 w-full text-base sm:h-10 sm:w-auto sm:flex-1 sm:basis-36 sm:text-sm" onClick={() => setPaymentOpen(true)}>
              <Wallet className="size-4 shrink-0" /> <span className="truncate">Collect payment</span>
            </Button>
          )}
          {user?.perms.managePayments && order.balance > 0 && <UpiPayButton amount={order.balance} note={`Order ${order.id}`} name={order.name} mobile={order.mobile} className="h-12 min-w-0 w-full text-base sm:h-10 sm:w-auto sm:flex-1 sm:basis-28 sm:text-sm" />}
        </div>

        <div className="flex flex-wrap gap-2">
          {order.balance > 0 ? (
            <WhatsAppButton
              href={paymentReminderUrl}
              label="Remind"
              labelClassName="min-w-0 truncate"
              className="h-12 min-w-0 flex-1 basis-28 justify-center text-base sm:h-10 sm:text-sm"
              tone="reminder"
            />
          ) : (
            <WhatsAppButton href={waUrl} label="WhatsApp" labelClassName="min-w-0 truncate" className="h-12 min-w-0 flex-1 basis-28 justify-center text-base sm:h-10 sm:text-sm" />
          )}
          {order.status === "ready" && (
            <ReadyPhotoShare mobile={order.mobile} balance={order.balance} message={buildWhatsAppMessage({ ...order, trackUrl }, "ready", shop, waTemplates)} className="h-12 min-w-0 flex-1 basis-28 text-base sm:h-10 sm:text-sm" />
          )}
          {["delivered", "payment"].includes(order.status) && <ThankYouButton orderId={order.id} name={order.name} mobile={order.mobile} className="h-12 min-w-0 flex-1 basis-28 text-base sm:h-10 sm:text-sm" />}

          {/* Everything else, one menu — this page used to lay out 10+ separate buttons here
              (Book trial, Edit, Measurements, Create Invoice, Rework, Label, A4, Print, Download
              PDF, Cancel order, Delete), which ate the entire fold on every screen size this page
              renders at: below `lg` the whole page is a single column, and at `lg`+ this column
              is still only 4 of 12 (~1/3 of a desktop window) — so the wall of buttons was never
              actually a "mobile" problem, just a "narrow column" one that exists everywhere. Only
              the handful of actions used on nearly every order (stage/payment/remind) stay as
              their own buttons; everything situational or rare lives in here instead. */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" className="h-12 min-w-0 flex-1 basis-28 text-base sm:h-10 sm:text-sm" aria-label="More actions">
                  <MoreVertical className="size-4" />
                  <span className="min-w-0 truncate">More</span>
                </Button>
              }
            />
            <DropdownMenuContent align="start">
              {user?.perms.accessTargets && ["received", "cutting", "stitching", "finishing"].includes(order.status) && (
                <TrialScheduleButton
                  order={{ id: order.id, name: order.name, mobile: order.mobile }}
                  shopName={shop?.name || ""}
                  renderTrigger={(onClick) => (
                    <DropdownMenuItem onClick={onClick}>
                      <CalendarClock className="size-4" /> Book trial
                    </DropdownMenuItem>
                  )}
                />
              )}
              {user?.perms.editOrder && (
                <DropdownMenuItem nativeButton={false} render={<Link href={`/orders/${id}/edit`} />}>
                  <Pencil className="size-4" /> Edit order
                </DropdownMenuItem>
              )}
              {user?.perms.editOrder && (
                <DropdownMenuItem onClick={() => setMeasureDialogOpen(true)}>
                  <Ruler className="size-4" /> {hasMeasurements(order.measurements) ? "Measurements" : "Add measurements"}
                </DropdownMenuItem>
              )}
              {user?.perms.manageSales && order.balance > 0 && (
                <DropdownMenuItem nativeButton={false} render={<Link href={`/sales/invoices/new?orderId=${id}`} />}>
                  <Receipt className="size-4" /> Create Invoice
                </DropdownMenuItem>
              )}
              {user?.perms.changeStage && !order.reworkFlag && (
                <DropdownMenuItem onClick={() => setReworkDialogOpen(true)}>
                  <RotateCcw className="size-4" /> Flag for rework
                </DropdownMenuItem>
              )}

              <DropdownMenuSeparator />

              {/* The four separate document actions (Label/A4/Print/Download) all answer the
                  same question — "get something printable out of this order" — so they share
                  one submenu instead of four flat items. */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Printer className="size-4" /> Print / Export
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onClick={() => printTailorSheetLabel(order, shop, measureFields || [], 58, rates)}>
                    <TagIcon className="size-4" /> Label (58mm roll)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => printTailorSheetLabel(order, shop, measureFields || [], 80, rates)}>
                    <TagIcon className="size-4" /> Label (80mm roll)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => printTailorSheetA4(order, shop, measureFields || [], rates)}>
                    <TagIcon className="size-4" /> Tailor sheet (A4)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => window.print()}>
                    <Printer className="size-4" /> Print this page
                  </DropdownMenuItem>
                  <DropdownMenuItem nativeButton={false} render={<a href={`/api/orders/${id}/pdf`} target="_blank" rel="noopener noreferrer" />}>
                    <FileDown className="size-4" /> Download PDF
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {user?.perms.deleteOrder && !order.cancelledAt && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setCancelOrderOpen(true)}>
                    <Ban className="size-4" /> Cancel order
                  </DropdownMenuItem>
                </>
              )}
              {user?.perms.deleteOrder && (
                <DropdownMenuItem variant="destructive" onClick={() => setDeleteOrderOpen(true)}>
                  <Trash2 className="size-4" /> Delete order
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <AlertDialog open={cancelOrderOpen} onOpenChange={setCancelOrderOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
            <AlertDialogDescription>
              {order.id} stops counting as revenue and leaves the work board, but the record and its history are kept. Use this instead of
              Delete so the order stays auditable.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-1">
            <Input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Why is it being cancelled?"
              aria-label="Cancellation reason"
              className="h-10"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelOrder.isPending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelOrder.isPending || !cancelReason.trim()}
              onClick={async () => {
                try {
                  await cancelOrder.mutateAsync({ id, reason: cancelReason.trim() });
                  toast.success("Order cancelled");
                  setCancelReason("");
                  setCancelOrderOpen(false);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Failed to cancel order");
                }
              }}
            >
              {cancelOrder.isPending ? "Cancelling…" : "Cancel order"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOrderOpen} onOpenChange={setDeleteOrderOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this order?</AlertDialogTitle>
            <AlertDialogDescription>
              {order.id} for {order.name} will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOrder.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} disabled={deleteOrder.isPending}>
              {deleteOrder.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>

      <div className="space-y-4 lg:col-span-8">
      <AlertDialog open={confirmAdvanceOpen} onOpenChange={setConfirmAdvanceOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move to {next ? STAGE_META[next].label : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              Move <strong className="text-foreground">{orderName}</strong> ({order.id}) from{" "}
              <strong className="text-foreground">{STAGE_META[order.status].label}</strong> to{" "}
              <strong className="text-foreground">{next ? STAGE_META[next].label : ""}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={advanceStage.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={advance} disabled={advanceStage.isPending}>
              {advanceStage.isPending ? "Moving…" : "Move"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Garments — accordion-open by default on mobile (#2), unlike the sections below. */}
      <section className="rounded-xl border bg-card">
        <CollapsibleSectionHeader title="Garments" collapsed={!openSections.has("garments")} onToggle={() => toggleSection("garments")} />
        <div className={cn(!openSections.has("garments") && "hidden", "sm:block")}>
        <ul className="divide-y">
          {order.garments.map((g, i) => (
            <li key={i} className="space-y-2 px-4 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {g.type}
                    {rates?.[g.type]?.code && <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">({rates[g.type].code})</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {LINING_LABELS[g.lining as Lining] ?? g.lining} · qty {g.no || 1}
                    {g.tailor && !canEditTailor && ` · ${tailorName(g.tailor)}`}
                    {g.payableAmount != null && ` · payable ${inr(g.payableAmount)}`}
                  </p>
                  {canEditTailor && <TailorPicker value={g.tailor || ""} tailors={tailors || []} nameOf={tailorName} disabled={updateOrder.isPending} onChange={(v) => changeGarmentTailor(i, v)} className="mt-1.5 h-9 max-w-52 text-xs" />}
                </div>
                <span className="shrink-0 tabular-nums">{inr((g.amount || 0) * (g.no || 1))}</span>
              </div>
              <GarmentChecklistRow
                garment={g}
                index={i}
                garments={order.garments}
                onChange={handleGarmentsChange}
                disabled={!user?.perms.changeStage || updateOrder.isPending}
              />
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t px-4 py-3 text-sm sm:grid-cols-3">
          <Detail icon={Clock} label="Order date" value={order.inTime ? `${fmtDate(order.inDate)} ${order.inTime}` : fmtDate(order.inDate)} />
          <Detail icon={Clock} label="Delivery" value={order.deliveryTime ? `${fmtDate(order.deliveryDate)} ${order.deliveryTime}` : fmtDate(order.deliveryDate)} />
          {canEditTailor ? (
            <div>
              <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                <User className="size-3" /> Tailor
              </dt>
              <dd className="mt-0.5">
                <TailorPicker value={order.tailor || ""} tailors={tailors || []} nameOf={tailorName} disabled={updateOrder.isPending} onChange={changeOrderTailor} className="h-10 text-sm" />
              </dd>
            </div>
          ) : (
            <Detail icon={User} label="Tailor" value={orderTailorLabel(order, tailorName) || "—"} />
          )}
          {order.bookingSource && <Detail icon={User} label="Booking source" value={order.bookingSource} />}
          {order.salesPersonId && <Detail icon={User} label="Sales person" value={tailorName(order.salesPersonId)} />}
        </dl>
        <MaterialsPanel key={`${order.id}-${JSON.stringify(order.materials)}-${order.materialsNote}`} order={order} canEdit={!!user?.perms.editOrder} />
        {order.special && (
          <div className="border-t px-4 py-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Special instructions</p>
            <p className="mt-1 text-sm">{order.special}</p>
          </div>
        )}
        </div>
      </section>

      {/* Linked orders — this order came from a "one order per garment" split submission (see
          the New Order form's split checkbox). Each sibling moves through stages on its own;
          this is just so staff can find the rest of the same customer visit in one place. Money
          is deliberately NOT shared across them (see order-form.tsx's submitSplitOrders). */}
      {groupSiblings.length > 0 && (
        <section className="rounded-xl border bg-card">
          <CollapsibleSectionHeader
            title="Linked orders"
            subtitle={<p className="text-xs text-muted-foreground">Same customer visit, split into one order per garment — each moves independently.</p>}
            collapsed={!openSections.has("linked")}
            onToggle={() => toggleSection("linked")}
          />
          <ul className={cn(!openSections.has("linked") && "hidden", "divide-y sm:block")}>
            {groupSiblings.map((sib) => (
              <li key={sib.id}>
                <Link href={`/orders/${sib.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/40">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{sib.id}</p>
                    <p className="truncate text-xs text-muted-foreground">{(sib.garments[0]?.type || "—")}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StageBadge stage={sib.status} size="sm" />
                    <span className="text-xs font-medium tabular-nums">{inr(sib.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Payments — itemized ledger; deleting a row reverses the order's advance/balance
          (and any redeemed loyalty points) via delete_order_payment(). */}
      {/* Visible to anyone who can delete orders, not just managePayments holders — the
          delete-order guard's own error message points here, so a deleteOrder-only account
          must be able to at least SEE what's blocking it, even if the per-row delete button
          below stays limited to managePayments (matching the API route's own gate). Previously
          gated on managePayments alone, which meant a deleteOrder-only account hit a dead end:
          told to come here, but this section didn't exist for them at all. */}
      {(user?.perms.managePayments || user?.perms.deleteOrder) && (
        <section className="rounded-xl border bg-card">
          <CollapsibleSectionHeader title="Payments" icon={<Wallet className="size-4 text-muted-foreground" />} collapsed={!openSections.has("payments")} onToggle={() => toggleSection("payments")} />
          <div className={cn(!openSections.has("payments") && "hidden", "sm:block")}>
          {paymentsError ? (
            // Never collapse a failed query into "no payments" — that made a real problem
            // (missing table / denied read) look like an empty, healthy order.
            <p className="px-4 py-6 text-center text-sm text-red-600 dark:text-red-400">
              Couldn&apos;t load payments for this order. The amount shown as paid above may not match what&apos;s recorded — please refresh, and report this if it persists.
            </p>
          ) : !orderPayments || orderPayments.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              <p>No payments recorded yet.</p>
              {order.advance > 0 && (
                <div className="mt-2 space-y-2">
                  <p className="text-amber-600 dark:text-amber-400">
                    This order shows {inr(order.advance)} already paid, but has no payment record behind it — it was likely collected before payment tracking was added. Create the
                    missing record below (this won&apos;t change the balance, which is already correct) so it becomes visible in payment reports and deletable if you need to remove
                    this order.
                  </p>
                  {user?.perms.managePayments ? (
                    <Button variant="outline" size="sm" onClick={doBackfillPayment} disabled={backfillPayment.isPending}>
                      {backfillPayment.isPending ? "Creating…" : `Create payment record for ${inr(order.advance)}`}
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">Ask someone with payment permissions to create the missing record.</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y">
              {orderPayments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {inr(p.amount)}
                      {p.ptDiscount > 0 && <span className="text-muted-foreground"> + {inr(p.ptDiscount)} pts</span>}
                      {p.discount > 0 && <span className="text-muted-foreground"> + {inr(p.discount)} discount</span>}
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">via {p.method}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      <DateText>{fmtDate(p.createdAt)}</DateText>
                      {p.note ? ` — ${p.note}` : ""}
                    </p>
                  </div>
                  {user?.perms.managePayments && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete payment"
                      className="size-11 shrink-0 text-muted-foreground hover:text-red-600 sm:size-7"
                      onClick={() => setDeletePaymentId(p.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          </div>
        </section>
      )}

      {/* Profitability — admin-only, not just viewReports (which managers also hold). Profit
          figures are restricted to the admin role specifically, everywhere in the app. */}
      {user?.perms.viewFinancialReports && (
        <section className="rounded-xl border bg-card">
          <CollapsibleSectionHeader title="Profitability" icon={<Receipt className="size-4 text-muted-foreground" />} collapsed={!openSections.has("profit")} onToggle={() => toggleSection("profit")} />
          <div className={cn(!openSections.has("profit") && "hidden", "space-y-1.5 px-4 py-3 text-sm sm:block")}>
            <div className="flex justify-between text-muted-foreground">
              <span>Order value</span>
              <span className="tabular-nums">{inr(profit.revenue)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Tailor cost{profit.tailorCostIsEstimate ? " (estimated)" : ""}</span>
              <span className="tabular-nums">−{inr(profit.tailorCost)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Stitching expenses</span>
              <span className="tabular-nums">−{inr(profit.stitchingExpenses)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Fabric + other cost</span>
              <span className="tabular-nums">−{inr(profit.fabricCost + profit.otherCost)}</span>
            </div>
            <div className="flex items-center justify-between border-t pt-2 text-base font-semibold">
              <span className="flex items-center gap-1.5">
                {profit.profit >= 0 ? <TrendingUp className="size-4 text-emerald-600 dark:text-emerald-400" /> : <TrendingDown className="size-4 text-red-600 dark:text-red-400" />}
                {profit.tailorCostIsEstimate ? "Estimated profit margin" : "Profit margin"}
              </span>
              <span className={cn("tabular-nums", profit.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                {inr(profit.profit)}
                {profit.marginPct != null && <span className="ml-1 text-xs font-normal text-muted-foreground">({profit.marginPct}%)</span>}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Measurements */}
      {hasMeasurements(order.measurements) && (
        <section className="rounded-xl border bg-card">
          <CollapsibleSectionHeader
            title="Measurements"
            subtitle={order.measurementProfileName ? <p className="mt-0.5 text-xs text-muted-foreground">From profile: {order.measurementProfileName}</p> : undefined}
            collapsed={!openSections.has("measurements")}
            onToggle={() => toggleSection("measurements")}
          />
          <div className={cn(!openSections.has("measurements") && "hidden", "p-4 sm:block")}>
            <MeasurementView fields={measureFields || []} values={hydrateMeasurements(measureFields || [], order.measurements)} />
          </div>
        </section>
      )}

      {/* Attachments */}
      <OrderAttachments images={displayImages} audios={order.audios} videos={order.videos} />

      {/* History */}
      <section className="rounded-xl border bg-card">
        <CollapsibleSectionHeader title="History" collapsed={!openSections.has("history")} onToggle={() => toggleSection("history")} />
        <div className={cn(!openSections.has("history") && "hidden", "sm:block")}>
        {order.history.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">No history yet.</p>
        ) : (
          <ol className="divide-y">
            {order.history.map((h, i) => (
              <li key={i} className="px-4 py-2.5 text-sm text-muted-foreground">
                {scrubIds(h)}
              </li>
            ))}
          </ol>
        )}
        </div>
      </section>

      </div>
      </div>

      <PaymentModal order={order} open={paymentOpen} onOpenChange={setPaymentOpen} />
      <ReworkDialog orderId={id} open={reworkDialogOpen} onOpenChange={setReworkDialogOpen} alreadyFlagged={order.reworkFlag} />
      <MeasurementsQuickDialog
        orderId={id}
        measureFields={measureFields || []}
        initialValues={hydrateMeasurements(measureFields || [], order.measurements)}
        open={measureDialogOpen}
        onOpenChange={setMeasureDialogOpen}
        userEmail={user?.email}
      />

      <AlertDialog open={!!deletePaymentId} onOpenChange={(v) => !v && setDeletePaymentId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. The order&apos;s advance/balance will be recalculated, and any loyalty points redeemed as part of it will be refunded to the customer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doDeletePayment}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </div>
  );
}

// Select can't use "" as an item's own value (indistinguishable from "no selection") — this
// sentinel stands in for the explicit "Unassigned" choice and is mapped back to "" at the boundary.
const PICKER_UNASSIGNED = "__unassigned__";

/** Picks a tailor right on the order page, including clearing it back to Unassigned. The current
 *  one is always listed, even if they have since been deactivated. */
function TailorPicker({ value, tailors, nameOf, disabled, onChange, className }: { value: string; tailors: { id: string; name: string }[]; nameOf: (id: string) => string; disabled?: boolean; onChange: (id: string) => void; className?: string }) {
  const options = value && !tailors.some((t) => t.id === value) ? [{ id: value, name: nameOf(value) }, ...tailors] : tailors;
  return (
    <Select value={value || PICKER_UNASSIGNED} onValueChange={(v) => v !== null && onChange(v === PICKER_UNASSIGNED ? "" : v)} disabled={disabled}>
      <SelectTrigger className={`w-full ${className ?? ""}`} aria-label="Tailor">
        <SelectValue>{(v: string) => (v ? nameOf(v) : "Unassigned")}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={PICKER_UNASSIGNED}>Unassigned</SelectItem>
        {options.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            {t.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Mobile-only accordion trigger for a section below (#2) — the header row itself doubles as the
 *  toggle button. `sm:pointer-events-none` turns the click off on desktop/tablet (where the
 *  chevron is also hidden) rather than unmounting any handler, since the section's content stays
 *  forced open there regardless of `collapsed` (see each section's own "sm:block" override). */
function CollapsibleSectionHeader({ title, subtitle, icon, collapsed, onToggle }: { title: string; subtitle?: React.ReactNode; icon?: React.ReactNode; collapsed: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="flex w-full items-center justify-between gap-2 border-b px-4 py-3 text-left sm:pointer-events-none">
      <div className="min-w-0">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          {icon} {title}
        </h2>
        {subtitle}
      </div>
      <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform sm:hidden", !collapsed && "rotate-180")} />
    </button>
  );
}

function Detail({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        <Icon className="size-3" /> {label}
      </dt>
      <dd className="mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}
