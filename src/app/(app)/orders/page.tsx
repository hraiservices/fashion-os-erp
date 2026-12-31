"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Search, LayoutList, KanbanSquare, CalendarDays, ArrowRight, Trash2, Upload, MessageCircle, Printer, RefreshCw } from "lucide-react";
import { BulkWhatsAppDialog } from "@/components/orders/bulk-whatsapp-dialog";
import { CalendarView } from "@/components/orders/calendar-view";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { cn } from "@/lib/utils";
import { useOrders } from "@/hooks/use-orders";
import { useCustomers } from "@/hooks/use-customers";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useActiveTailors, useTailorName } from "@/hooks/use-employees";
import { useAdvanceStage, useSetStage, useDeleteOrder } from "@/hooks/use-order-mutations";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useOrderExpensesByOrderId } from "@/hooks/use-order-expenses";
import { computeOrderProfit, type OrderProfitBreakdown } from "@/lib/order-profit";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useSavedViews } from "@/hooks/use-saved-views";
import { useRowSelection } from "@/hooks/use-row-selection";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { useQueryClient } from "@tanstack/react-query";
import { KanbanBoard } from "@/components/orders/kanban-board";
import { OrdersList } from "@/components/orders/orders-list";
import { OrderFilters, EMPTY_FILTERS, matchesCancelledFilter, type FilterState } from "@/components/orders/order-filters";
import { OrderStatusCards } from "@/components/orders/order-status-cards";
import { PaymentModal } from "@/components/orders/payment-modal";
import type { Order } from "@/lib/types";
import { PageHeader } from "@/components/ui/page-header";
import { NewButton } from "@/components/ui/new-button";
import { TONES } from "@/lib/ui-tones";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NewPaymentButton } from "@/components/payments/new-payment-button";
import { Input } from "@/components/ui/input";
import { Skeleton, SkeletonListItem } from "@/components/ui/skeleton";
import { ColumnCustomizerMenu } from "@/components/ui/column-customizer";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { ExportMenu } from "@/components/ui/export-menu";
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
import { Suspense } from "react";
import { daysLeft, getNextStage, STAGE_META, STAGES, DEFAULT_RATES, type Stage, type RateCard } from "@/lib/business-rules";
import { useAppSetting } from "@/hooks/use-app-setting";
import { inr } from "@/lib/format";

/** Shared lookup for the three Orders views — one source for the mobile view-switcher dropdown
 *  and the desktop SegmentedToggle below it, instead of the label/icon/tone per view living only
 *  inline in each one's own JSX. */
const VIEW_META = {
  list: { label: "List", icon: LayoutList, tone: TONES.blue },
  board: { label: "Board", icon: KanbanSquare, tone: TONES.purple },
  calendar: { label: "Calendar", icon: CalendarDays, tone: TONES.green },
} as const;

/** Matches the Orders search box against name/mobile/order ID, plus — since garment item codes
 *  are a shop-assigned lookup label, not stored data — each garment's type's code from the
 *  current rate card. */
function matchesOrderSearch(o: Order, q: string, rates: RateCard): boolean {
  if (!q) return true;
  if (o.name.toLowerCase().includes(q) || o.mobile.includes(q) || o.id.toLowerCase().includes(q)) return true;
  return o.garments.some((g) => (rates[g.type]?.code || "").toLowerCase().includes(q));
}

interface PendingStageChange {
  type: "advance" | "set";
  orderId: string;
  fromStage: Stage;
  toStage: Stage;
  orderName: string;
  balance: number;
}

interface OrdersViewFilters {
  search: string;
  filters: FilterState;
}

const ORDER_COLUMNS = [
  { key: "order", label: "Order#", required: true },
  { key: "customer", label: "Customer", required: true },
  { key: "garment", label: "Garment" },
  { key: "stage", label: "Stage" },
  { key: "tailor", label: "Tailor" },
  { key: "delivery", label: "Delivery" },
  { key: "total", label: "Total" },
  { key: "balance", label: "Balance" },
  { key: "profit", label: "Profit" },
  { key: "tailorPayable", label: "Tailor Payable" },
  { key: "stitchingCost", label: "Stitching Cost" },
];

// Hidden from the column picker for non-admins, not just their data — same profit-sensitive
// restriction that already applied to the Profit column alone.
const PROFIT_SENSITIVE_COLUMNS = new Set(["profit", "tailorPayable", "stitchingCost"]);

// Below 1920px (a 14" laptop, typically 1536px effective) the full column set doesn't fit
// without cramming — these are the least essential to have visible at a glance (still one click
// away via the Columns menu), so they default to hidden there and reappear automatically on a
// wider monitor. Doesn't touch a user's own explicit show/hide choice either way.
const ORDERS_AUTO_HIDE = { belowWidth: 1920, keys: ["garment", "tailor", "profit", "tailorPayable", "stitchingCost"] };

// Text columns sort A-Z on first click (like the Customers page); every other column (money,
// dates) sorts largest/latest-first on first click.
const TEXT_SORT_COLUMNS = new Set(["order", "customer", "garment", "stage", "tailor"]);

/** Shaped like a collapsed OrderCard (header line + two detail lines + action row) so the board
 *  view's loading state doesn't flash a generic list skeleton while kanban cards are what's
 *  about to render. */
function SkeletonOrderCard() {
  return (
    <div className="space-y-2 overflow-hidden rounded-lg border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-5 w-14" />
      </div>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-3 w-40" />
      <div className="mt-2 flex gap-1.5">
        <Skeleton className="h-11 flex-1 sm:h-8" />
        <Skeleton className="h-11 w-11 sm:h-8 sm:w-8" />
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="space-y-3 p-4 sm:p-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>}>
      <OrdersContent />
    </Suspense>
  );
}

function OrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [filters, setFilters] = useState<FilterState>(() => {
    const stage = searchParams.get("stage");
    const type = searchParams.get("type");
    const orderType = type === "alteration" || type === "new" ? type : "all";
    return { ...EMPTY_FILTERS, ...(stage ? { stage } : {}), orderType };
  });
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const { data: user } = useCurrentUser();
  // Tailors and sales staff live on the board day-to-day (stage-by-stage progress); everyone
  // else (admin/manager) defaults to the list. Only applies when the URL doesn't already say —
  // an explicit ?view= (from a link, back/forward, or the toggle itself) always wins.
  const defaultView = user?.role === "tailor" || user?.role === "sales" ? "board" : "list";

  // Derived from the URL (falling back to the role default above) so it stays in sync with the
  // sidebar nav and back/forward — but a click needs to flip the toggle immediately rather than
  // wait on the URL round-trip, so an explicit click is also mirrored into this local override;
  // it's dropped once the URL catches up.
  const viewParam = searchParams.get("view");
  const viewFromUrl = viewParam === "board" ? "board" : viewParam === "list" ? "list" : viewParam === "calendar" ? "calendar" : defaultView;
  const [viewOverride, setViewOverride] = useState<"board" | "list" | "calendar" | null>(null);
  const view = viewOverride ?? viewFromUrl;
  if (viewOverride && viewOverride === viewFromUrl) setViewOverride(null);
  const ActiveViewIcon = VIEW_META[view].icon;

  function setView(v: "board" | "list" | "calendar") {
    setViewOverride(v);
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", v);
    router.replace(`/orders?${params.toString()}`);
    // Board view has its own stage tabs (kanban-board.tsx), separate from this page's stage
    // filter — and that filter actually removes other stages' orders from what Board receives
    // (see `filtered` below), not just highlights a chip. Leaving a stage selected from a
    // previous List/Calendar visit would silently hand the board only one stage's cards with no
    // visible reason why the rest vanished, since the row driving that filter is hidden in Board
    // view now. Clearing it on the way in keeps Board always showing every stage, as its own
    // tabs expect.
    if (v === "board" && filters.stage !== "all") setFilters({ ...filters, stage: "all" });
  }

  const { data: orders, isLoading: ordersLoading, isError: ordersError, refetch: refetchOrders } = useOrders();
  const isLoading = useDelayedLoading(ordersLoading);
  const queryClient = useQueryClient();
  const { containerRef: ptrContainerRef, pull: ptrPull, refreshing: ptrRefreshing, threshold: ptrThreshold, onTouchStart: ptrOnTouchStart, onTouchMove: ptrOnTouchMove, onTouchEnd: ptrOnTouchEnd } = usePullToRefresh(
    () => queryClient.invalidateQueries({ queryKey: ["orders"] })
  );
  const { data: shop } = useShopSettings();
  // A brand-new order redirects here (not to its detail page) — see order-form.tsx — so this is
  // where the "received" WhatsApp message actually gets sent from. Built once for the whole list
  // rather than one customer lookup per card/row.
  const { data: customers } = useCustomers();
  const trackUrlByMobile = useMemo(() => {
    const map = new Map<string, string>();
    if (typeof window === "undefined") return map;
    const origin = window.location.origin;
    for (const c of customers || []) {
      if (c.shareToken) map.set(c.mobile, `${origin}/track/${c.shareToken}`);
    }
    return map;
  }, [customers]);
  const advanceStage = useAdvanceStage();
  const setStage = useSetStage();
  const deleteOrder = useDeleteOrder();
  const { data: expensesByOrderId } = useOrderExpensesByOrderId();

  // Same computeOrderProfit() the New Order form, Order Details, and Order Profitability
  // report all use — one Profit column that can never disagree with those. Profit figures are
  // restricted to the admin role specifically, not just viewReports (which managers also hold).
  const profitByOrderId = useMemo(() => {
    if (!user?.perms.viewFinancialReports || !orders) return undefined;
    const map = new Map<string, OrderProfitBreakdown>();
    for (const o of orders) {
      map.set(o.id, computeOrderProfit(o, expensesByOrderId.get(o.id) || []));
    }
    return map;
  }, [orders, user?.perms.viewFinancialReports, expensesByOrderId]);

  const orderColumns = useMemo(
    () => (user?.perms.viewFinancialReports ? ORDER_COLUMNS : ORDER_COLUMNS.filter((c) => !PROFIT_SENSITIVE_COLUMNS.has(c.key))),
    [user?.perms.viewFinancialReports]
  );
  const columnTable = useColumnVisibility("orders", orderColumns, ORDERS_AUTO_HIDE);
  const tailorName = useTailorName();
  const savedViews = useSavedViews<OrdersViewFilters>("orders");
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkWhatsAppOpen, setBulkWhatsAppOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const { data: tailors } = useActiveTailors();
  const { data: rates } = useAppSetting<RateCard>("rates", DEFAULT_RATES);

  // Column-header click-to-sort on the List view (see orders-list.tsx's SortableTh) — resets to
  // the default newest/oldest-by-date sort (filters.sort) on every page load, never persisted.
  const [colSort, setColSort] = useState<{ key: string; asc: boolean } | null>(null);
  function toggleColumnSort(key: string) {
    setColSort((prev) => (prev?.key === key ? { key, asc: !prev.asc } : { key, asc: TEXT_SORT_COLUMNS.has(key) }));
  }

  const filtered = useMemo(() => {
    if (!orders) return [];
    const q = search.trim().toLowerCase();
    let list = orders.filter((o) => matchesOrderSearch(o, q, rates || DEFAULT_RATES));

    if (filters.tailor !== "all") list = list.filter((o) => o.tailor === filters.tailor);
    if (filters.stage !== "all") list = list.filter((o) => o.status === filters.stage);
    if (filters.orderType !== "all") list = list.filter((o) => o.orderType === filters.orderType);
    list = list.filter((o) => matchesCancelledFilter(o, filters.cancelled));

    if (filters.priority !== "all") {
      list = list.filter((o) => {
        if (o.status === "delivered" || o.status === "payment") return false;
        const d = daysLeft(o.deliveryDate);
        if (filters.priority === "overdue") return d < 0;
        if (filters.priority === "soon") return d === 0 || d === 1;
        return d > 1;
      });
    }

    if (filters.datePreset === "month") {
      const ym = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
      list = list.filter((o) => o.inDate?.startsWith(ym));
    } else if (filters.datePreset === "custom" && filters.customFrom && filters.customTo) {
      list = list.filter((o) => o.inDate >= filters.customFrom && o.inDate <= filters.customTo);
    }

    if (colSort) {
      const { key, asc } = colSort;
      const sorted = [...list].sort((a, b) => {
        let diff = 0;
        switch (key) {
          case "order":
            diff = a.id.localeCompare(b.id);
            break;
          case "customer":
            diff = a.name.localeCompare(b.name);
            break;
          case "garment":
            diff = (a.garments[0]?.type || "").localeCompare(b.garments[0]?.type || "");
            break;
          case "stage":
            diff = (STAGE_META[a.status]?.label || a.status).localeCompare(STAGE_META[b.status]?.label || b.status);
            break;
          case "tailor":
            diff = tailorName(a.tailor).localeCompare(tailorName(b.tailor));
            break;
          case "delivery":
            diff = new Date(a.deliveryDate || 0).getTime() - new Date(b.deliveryDate || 0).getTime();
            break;
          case "total":
            diff = a.total - b.total;
            break;
          case "balance":
            diff = a.balance - b.balance;
            break;
          case "profit":
            diff = (profitByOrderId?.get(a.id)?.profit ?? 0) - (profitByOrderId?.get(b.id)?.profit ?? 0);
            break;
          case "tailorPayable":
            diff = (profitByOrderId?.get(a.id)?.tailorCost ?? 0) - (profitByOrderId?.get(b.id)?.tailorCost ?? 0);
            break;
          case "stitchingCost": {
            const costOf = (id: string) => {
              const p = profitByOrderId?.get(id);
              return p ? p.fabricCost + p.otherCost + p.stitchingExpenses : 0;
            };
            diff = costOf(a.id) - costOf(b.id);
            break;
          }
        }
        return asc ? diff : -diff;
      });
      return sorted;
    }

    return [...list].sort((a, b) => {
      const diff = new Date(a.inDate || 0).getTime() - new Date(b.inDate || 0).getTime();
      return filters.sort === "newest" ? -diff : diff;
    });
  }, [orders, search, filters, colSort, tailorName, profitByOrderId, rates]);

  // Same filters as `filtered` above, minus the date-range preset — the Calendar view owns its
  // own time window (whichever month it's currently showing) instead of the shared date-range
  // filter that List/Board use, so applying that filter here would just fight the month nav.
  const calendarOrders = useMemo(() => {
    if (!orders) return [];
    const q = search.trim().toLowerCase();
    let list = orders.filter((o) => matchesOrderSearch(o, q, rates || DEFAULT_RATES));

    if (filters.tailor !== "all") list = list.filter((o) => o.tailor === filters.tailor);
    if (filters.stage !== "all") list = list.filter((o) => o.status === filters.stage);
    if (filters.orderType !== "all") list = list.filter((o) => o.orderType === filters.orderType);
    list = list.filter((o) => matchesCancelledFilter(o, filters.cancelled));

    if (filters.priority !== "all") {
      list = list.filter((o) => {
        if (o.status === "delivered" || o.status === "payment") return false;
        const d = daysLeft(o.deliveryDate);
        if (filters.priority === "overdue") return d < 0;
        if (filters.priority === "soon") return d === 0 || d === 1;
        return d > 1;
      });
    }

    return list;
  }, [orders, search, filters, rates]);

  const [pendingChange, setPendingChange] = useState<PendingStageChange | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const advancingId = advanceStage.isPending ? (advanceStage.variables as string) : null;

  const selection = useRowSelection(filtered.map((o) => o.id));
  const selectedOrders = filtered.filter((o) => selection.selected.has(o.id));

  function applyView(v: OrdersViewFilters) {
    setSearch(v.search);
    setFilters({ ...EMPTY_FILTERS, ...v.filters });
  }

  async function bulkDeleteOrders() {
    setBulkBusy(true);
    setBulkDeleteOpen(false);
    let failed = 0;
    // The actual reason a delete was refused (has money against it, is linked, etc.) used to
    // be thrown away here — the toast only ever showed a bare count, leaving the user to guess
    // why. Keep the first real failure message so a single-item delete (the common case) tells
    // you exactly what to fix instead of a dead-end "1 failed".
    let firstError: string | null = null;
    for (const o of selectedOrders) {
      try {
        await deleteOrder.mutateAsync({ id: o.id, name: o.name, userEmail: user?.email });
      } catch (e) {
        failed++;
        if (!firstError) firstError = e instanceof Error ? e.message : null;
      }
    }
    setBulkBusy(false);
    selection.clear();
    if (failed) {
      const suffix = firstError ? `: ${firstError}` : "";
      toast.error(`${selectedOrders.length - failed} deleted, ${failed} failed${failed === 1 ? suffix : ` (first error${suffix})`}`);
    } else {
      toast.success(`${selectedOrders.length} order(s) deleted`);
    }
  }

  const bulkExportRows = selectedOrders.map((o) => ({
    Order: o.id,
    Date: o.inDate,
    Customer: o.name,
    Mobile: o.mobile,
    Stage: o.status,
    Delivery: o.deliveryDate,
    Total: o.total,
    Balance: o.balance,
  }));

  /** Called when user clicks the advance button on a card. */
  function handleAdvance(id: string) {
    const order = orders?.find((o) => o.id === id);
    if (!order) return;
    const next = getNextStage(order.status);
    if (!next) return;

    if (next === "payment" && order.balance > 0) {
      toast.error(`Clear balance of ${inr(order.balance)} before marking as paid`);
      return;
    }

    setPendingChange({
      type: "advance",
      orderId: id,
      fromStage: order.status as Stage,
      toStage: next,
      orderName: order.name,
      balance: order.balance,
    });
  }

  /** Called when user drags a card to a column (set-stage). */
  function handleSetStage(id: string, stage: Stage) {
    const order = orders?.find((o) => o.id === id);
    if (!order) return;
    if (order.status === stage) return;

    const next = getNextStage(order.status);
    if (next !== stage) {
      toast.error("Change stage step by step — you can only move to the next stage");
      return;
    }

    if (stage === "payment" && order.balance > 0) {
      toast.error(`Clear balance of ${inr(order.balance)} before marking as paid`);
      return;
    }

    setPendingChange({
      type: "set",
      orderId: id,
      fromStage: order.status as Stage,
      toStage: stage,
      orderName: order.name,
      balance: order.balance,
    });
  }

  async function confirmStageChange() {
    if (!pendingChange) return;
    const { type, orderId, toStage } = pendingChange;
    setPendingChange(null);
    try {
      if (type === "advance") {
        const res = await advanceStage.mutateAsync(orderId);
        const next = res.order.status;
        toast.success(next === "ready" ? "Marked ready for pickup" : next === "payment" ? "Marked as paid" : "Stage updated");
      } else {
        await setStage.mutateAsync({ orderId, stage: toStage });
        toast.success(`Moved to ${STAGE_META[toStage].label}`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to change stage");
    }
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Stitching Orders"
        description={`${filtered.length} of ${orders?.length ?? 0} orders`}
        actions={
          <>
            {user?.perms.addOrder && (
              <Button variant="outline" nativeButton={false} render={<Link href="/orders/import" />} className="hidden sm:inline-flex">
                <Upload className="size-4" /> Import
              </Button>
            )}
            {user?.perms.addOrder && (
              <NewButton href="/orders/new" ariaLabel="New order" />
            )}
            {user?.perms.managePayments && <NewPaymentButton className="hidden sm:inline-flex" />}
            <Button variant="outline" nativeButton={false} render={<Link href="/orders/print" />} className="hidden sm:inline-flex">
              <Printer className="size-4" /> Print list
            </Button>
          </>
        }
      />

      {orders && <OrderStatusCards orders={orders} />}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative hidden min-w-40 flex-1 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              enterKeyHint="search"
              placeholder="Search name, mobile or order ID…"
              className="h-10 pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search orders"
            />
          </div>
          {view === "list" && <ColumnCustomizerMenu table={columnTable} />}
        </div>

        {/* Mobile-only: a compact search bar (the sm:block search above stays hidden below sm)
            plus a wrapping row of stage chips (Zomato/Blinkit-style quick filters) so the most
            common filter — stage — never needs opening the full Filters sheet below, and every
            stage stays visible with no horizontal scrolling. Tapping an already-active chip
            clears it back to "all". */}
        <div className="space-y-2 sm:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              enterKeyHint="search"
              placeholder="Search name, mobile or order ID…"
              className="h-10 pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search orders"
            />
          </div>
          {/* Board view already has its own stage tabs (kanban-board.tsx's mobile stage grid,
              right below this), showing the exact same stages with the exact same counts — this
              chip row would just be a second, taller copy of the same filter stacked right above
              it. Only List/Calendar need it, since neither has its own stage selector. */}
          {view !== "board" && (
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={filters.stage === "all" ? "default" : "outline"}
                className="h-10 shrink-0 rounded-full px-3 text-xs"
                onClick={() => setFilters({ ...filters, stage: "all" })}
              >
                All
              </Button>
              {STAGES.map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="sm"
                  variant={filters.stage === s ? "default" : "outline"}
                  className="h-10 shrink-0 rounded-full px-3 text-xs"
                  onClick={() => setFilters({ ...filters, stage: filters.stage === s ? "all" : s })}
                >
                  {STAGE_META[s].label}
                </Button>
              ))}
            </div>
          )}
        </div>

        <OrderFilters
          value={filters}
          onChange={setFilters}
          tailors={tailors}
          resultCount={filtered.length}
          mobileOpen={filterSheetOpen}
          onMobileOpenChange={setFilterSheetOpen}
          mobileLeading={
            // One button instead of three separate square ones — View switching is a less
            // frequent action than Filters/Sort right beside it, so it doesn't need to stay
            // permanently spread out across three full tap targets on a screen already busy with
            // the search bar and stage chips above. Still shows the current view's own colour/
            // icon (matching the desktop SegmentedToggle below) so it reads at a glance without opening it.
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`View: ${VIEW_META[view].label}. Tap to change`}
                    className={cn("h-10 shrink-0 gap-1 px-2.5", VIEW_META[view].tone.idle)}
                  >
                    <ActiveViewIcon className="size-4" />
                    <ChevronDown className="size-3.5" />
                  </Button>
                }
              />
              <DropdownMenuContent align="start">
                {(["list", "board", "calendar"] as const).map((v) => {
                  const Icon = VIEW_META[v].icon;
                  return (
                    <DropdownMenuItem key={v} onClick={() => setView(v)} className={view === v ? "font-medium" : undefined}>
                      <Icon className="size-4" /> {VIEW_META[v].label}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          }
          desktopLeading={
            <SegmentedToggle
              ariaLabel="View mode"
              value={view}
              onChange={setView}
              options={[
                { value: "list", label: "List", icon: LayoutList, tone: "blue" },
                { value: "board", label: "Board", icon: KanbanSquare, tone: "purple" },
                { value: "calendar", label: "Calendar", icon: CalendarDays, tone: "green" },
              ]}
            />
          }
          views={savedViews.views}
          onApplyView={applyView}
          onSaveView={savedViews.save}
          onRemoveView={savedViews.remove}
          currentViewFilters={{ search, filters }}
        />
      </div>

      {view === "list" && !isLoading && (user?.perms.deleteOrder || user?.perms.managePayments) && selection.count > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
          <span className="text-sm font-medium">{selection.count} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <ExportMenu rows={bulkExportRows} filename="orders_export" disabled={bulkBusy} />
            {user?.perms.managePayments && (
              <Button variant="outline" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={() => setBulkWhatsAppOpen(true)} disabled={bulkBusy}>
                <MessageCircle className="size-3.5" /> Send reminders
              </Button>
            )}
            {user?.perms.deleteOrder && (
              <Button variant="destructive" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={() => setBulkDeleteOpen(true)} disabled={bulkBusy}>
                <Trash2 className="size-3.5" /> Delete
              </Button>
            )}
            <Button variant="ghost" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={selection.clear} disabled={bulkBusy}>
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Pull-to-refresh (mobile only — touch events don't fire on desktop pointer devices, so
          no extra gating needed): the indicator's height tracks the drag distance, and the
          content below is pushed down by the same amount so the pull feels connected to what's
          being refreshed instead of floating above it. */}
      <div
        ref={ptrContainerRef}
        onTouchStart={ptrOnTouchStart}
        onTouchMove={ptrOnTouchMove}
        onTouchEnd={ptrOnTouchEnd}
      >
        <div
          className="flex items-center justify-center overflow-hidden text-muted-foreground sm:hidden"
          style={{ height: ptrRefreshing ? 40 : ptrPull }}
          aria-hidden={!ptrRefreshing && ptrPull === 0}
        >
          <RefreshCw className={cn("size-5", (ptrRefreshing || ptrPull >= ptrThreshold) && "animate-spin")} />
        </div>

        {isLoading ? (
          view === "board" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonOrderCard key={i} />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonListItem key={i} />
              ))}
            </div>
          )
        ) : ordersError ? (
          // Deliberately not the same as "no orders yet": on a shop-floor phone with patchy
          // wifi, a failed fetch used to render the empty state, telling the owner their book
          // was empty when it was only unreachable. Same treatment the Invoices page already
          // gives this.
          <EmptyState
            icon={RefreshCw}
            title="Couldn't load orders"
            description="Something went wrong fetching your orders — this is not the same as having none."
            action={
              <Button variant="outline" onClick={() => refetchOrders()}>
                Try again
              </Button>
            }
          />
        ) : view === "board" ? (
          <KanbanBoard
            orders={filtered}
            canChangeStage={user?.perms.changeStage}
            onAdvance={handleAdvance}
            advancingId={advancingId}
            shop={shop}
            onSetStage={handleSetStage}
            onRecordPayment={user?.perms.managePayments ? setPaymentOrder : undefined}
            trackUrlByMobile={trackUrlByMobile}
          />
        ) : view === "calendar" ? (
          <CalendarView
            orders={calendarOrders}
            canChangeStage={user?.perms.changeStage}
            onAdvance={handleAdvance}
            advancingId={advancingId}
            shop={shop}
            onRecordPayment={user?.perms.managePayments ? setPaymentOrder : undefined}
            tailorName={tailorName}
            trackUrlByMobile={trackUrlByMobile}
          />
        ) : (
          <OrdersList
            orders={filtered}
            canChangeStage={user?.perms.changeStage}
            onAdvance={handleAdvance}
            advancingId={advancingId}
            shop={shop}
            onRecordPayment={user?.perms.managePayments ? setPaymentOrder : undefined}
            columnTable={columnTable}
            selection={user?.perms.deleteOrder || user?.perms.managePayments ? selection : undefined}
            profitByOrderId={profitByOrderId}
            tailorName={tailorName}
            trackUrlByMobile={trackUrlByMobile}
            sortKey={colSort?.key ?? null}
            sortAsc={colSort?.asc ?? false}
            onSort={toggleColumnSort}
          />
        )}
      </div>

      {/* Stage change confirmation dialog */}
      <AlertDialog open={!!pendingChange} onOpenChange={(open) => { if (!open) setPendingChange(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move to {pendingChange ? STAGE_META[pendingChange.toStage].label : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              Move <strong className="text-foreground">{pendingChange?.orderName}</strong> from{" "}
              <strong className="text-foreground">{pendingChange ? STAGE_META[pendingChange.fromStage].label : ""}</strong>
              {" "}<ArrowRight className="inline size-3.5" />{" "}
              <strong className="text-foreground">{pendingChange ? STAGE_META[pendingChange.toStage].label : ""}</strong>?
              {pendingChange?.toStage === "payment" && (
                <span className="mt-2 block font-medium text-emerald-700 dark:text-emerald-400">This will mark the order as fully paid.</span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmStageChange}>Yes, move it</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {paymentOrder && <PaymentModal order={paymentOrder} open={!!paymentOrder} onOpenChange={(v) => !v && setPaymentOrder(null)} />}

      <BulkWhatsAppDialog orders={selectedOrders} shop={shop} open={bulkWhatsAppOpen} onOpenChange={setBulkWhatsAppOpen} trackUrlByMobile={trackUrlByMobile} />

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selection.count} order(s)?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDeleteOrders}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
