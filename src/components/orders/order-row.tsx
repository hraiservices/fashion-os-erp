"use client";

import { orderTailorIds, orderTailorLabel } from "@/lib/order-tailor";
import Link from "next/link";
import { ChevronRight, Wallet } from "lucide-react";
import { getNextStage, buildWhatsAppUrl, STAGE_META } from "@/lib/business-rules";
import { STAGE_STYLE } from "@/lib/design/stages";
import { resolveWaType } from "@/lib/wa-type";
import { useAppSetting } from "@/hooks/use-app-setting";
import { DEFAULT_STITCHING_WHATSAPP_TEMPLATES } from "@/lib/stitching-whatsapp";
import { inr, fmtDateShort } from "@/lib/format";
import { MaterialBadge, showMaterialBadge } from "@/components/orders/material-badge";
import { cn } from "@/lib/utils";
import { deliveryTarget, formatCountdownDHM, useCountdownNow } from "@/lib/delivery-countdown";
import { StageBadge, DueBadge, CancelledBadge, MoveToStageLabel } from "@/components/orders/stage-badge";
import { AlterationBadge, ReworkBadge, DeleteOrderButton, GroupBadge } from "@/components/orders/order-card";
import { Button } from "@/components/ui/button";
import { BalanceDue } from "@/components/ui/money-text";
import { WhatsAppButton, WhatsAppIconButton } from "@/components/ui/whatsapp-button";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Checkbox } from "@/components/ui/checkbox";
import { hapticTap } from "@/lib/haptics";
import type { useRowSelection } from "@/hooks/use-row-selection";
import type { Order } from "@/lib/types";
import type { Shop } from "@/lib/settings";
import type { OrderProfitBreakdown } from "@/lib/order-profit";
import { CustomerLink } from "@/components/crm/customer-link";

interface RowProps {
  order: Order;
  canChangeStage?: boolean;
  onAdvance?: (id: string) => void;
  advancing?: boolean;
  shop?: Shop;
  onRecordPayment?: (order: Order) => void;
  /** Resolves order.tailor (an employee id) to a display name — see orders/page.tsx. */
  tailorName?: (id: string) => string;
  /** Customer's public order-status link, for the {track_link} WhatsApp variable. */
  trackUrl?: string;
  /** Count of orders sharing this order's group_id (itself included) — see order-card.tsx's
   *  GroupBadge. Omit/undefined when the caller isn't tracking groups. */
  groupSize?: number;
  /** Sum of every sibling's own `total` (this order included) — see GroupBadge. */
  groupTotal?: number;
}

interface TableRowProps extends RowProps {
  isVisible?: (key: string) => boolean;
  selection?: ReturnType<typeof useRowSelection>;
  /** Only present when the viewer has viewReports — see orders/page.tsx. */
  profit?: OrderProfitBreakdown;
}

/** Live days:hours:minutes-remaining readout for orders still awaiting delivery — mirrors the
 * dashboard's "Delivery Countdown" widget, minus the seconds tick, since a list row doesn't need
 * per-second precision. Orders already delivered/paid have nothing left to count down to. */
function DeliveryCountdown({ order }: { order: Order }) {
  const now = useCountdownNow();
  if (order.cancelledAt || !order.deliveryDate || order.status === "delivered" || order.status === "payment") return null;
  const { text, overdue } = formatCountdownDHM(deliveryTarget(order.deliveryDate, order.deliveryTime) - now);
  return (
    <p className="font-mono text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">
      {overdue && "−"}
      {text}
    </p>
  );
}

function AdvanceButton({ order, onAdvance, advancing, compact }: RowProps & { compact?: boolean }) {
  const next = getNextStage(order.status);
  if (!next) return null;
  const style = STAGE_STYLE[next];
  return (
    <Button
      size="sm"
      className={cn("h-11 px-2.5 text-sm sm:h-8 sm:text-xs", style.solid, compact && "min-w-0 flex-1", !compact && "sm:w-36 sm:justify-center")}
      disabled={advancing}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        hapticTap();
        onAdvance?.(order.id);
      }}
    >
      {/* min-w-0/truncate here (rather than the old blanket whitespace-nowrap) matters only for
          the compact card row, where this button shares a fixed-width row with two icon buttons
          — a long stage name (e.g. "Move to Delivered") could otherwise force the row wider than
          the card instead of just ellipsizing. The non-compact table-row usage has room to spare. */}
      <span className={compact ? "truncate" : "whitespace-nowrap"}>{advancing ? "…" : <MoveToStageLabel label={STAGE_META[next].label} />}</span>
    </Button>
  );
}

function OrderWhatsAppButton({ order, shop, compact, trackUrl, showLabel }: { order: Order; shop?: Shop; compact?: boolean; trackUrl?: string; showLabel?: boolean }) {
  const { data: waTemplates } = useAppSetting("stitchingWhatsAppTemplates", DEFAULT_STITCHING_WHATSAPP_TEMPLATES);
  const href = buildWhatsAppUrl({ ...order, trackUrl }, resolveWaType(order), shop, waTemplates);
  if (showLabel) {
    return <WhatsAppButton href={href} label="WhatsApp" size="sm" className="h-11 min-w-0 px-2 text-sm" />;
  }
  return <WhatsAppIconButton href={href} label={`WhatsApp ${order.name}`} className={cn("size-9", !compact && "sm:size-8")} />;
}

/** Balance-due orders get a one-tap payment-reminder WhatsApp link next to the plain WhatsApp
 *  button, so staff don't have to open the order just to nudge a customer for the balance.
 *  Icon-only everywhere (desktop table and mobile card) — the visible "Reminder" label was the
 *  single widest thing in an already-crowded actions row (Advance/Record/WhatsApp/Reminder/Delete
 *  all in one row), and on a real phone it's what forces the primary "Move to X" button down to
 *  a few clipped letters. */
function PaymentReminderButton({ order, shop, compact, trackUrl, showLabel }: { order: Order; shop?: Shop; compact?: boolean; trackUrl?: string; showLabel?: boolean }) {
  const { data: waTemplates } = useAppSetting("stitchingWhatsAppTemplates", DEFAULT_STITCHING_WHATSAPP_TEMPLATES);
  if (order.balance <= 0) return null;
  const href = buildWhatsAppUrl({ ...order, trackUrl }, "paymentDue", shop, waTemplates);
  return (
    <Button
      variant="outline"
      size={showLabel ? "sm" : "icon-sm"}
      className={cn(showLabel ? "h-11 min-w-0 gap-1.5 px-2 text-sm" : cn("size-9 shrink-0", !compact && "sm:size-8"))}
      aria-label={`Payment reminder to ${order.name}`}
      title="Payment reminder"
      nativeButton={false}
      render={<a href={href} target="_blank" rel="noopener noreferrer" />}
    >
      <WhatsAppIcon className="size-4 shrink-0 text-orange-400" />
      {showLabel && <span className="truncate">Remind</span>}
    </Button>
  );
}

function RecordPaymentButton({ order, onRecordPayment, compact, showLabel }: { order: Order; onRecordPayment?: (order: Order) => void; compact?: boolean; showLabel?: boolean }) {
  if (!onRecordPayment || order.balance <= 0) return null;
  return (
    <Button
      variant="success"
      size={showLabel ? "sm" : "icon-sm"}
      className={cn(showLabel ? "h-11 min-w-0 gap-1.5 px-2 text-sm" : cn("size-9 shrink-0", !compact && "sm:size-8"))}
      aria-label={`Record payment for ${order.name}`}
      title="Record payment"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onRecordPayment(order);
      }}
    >
      <Wallet className="size-4 shrink-0" />
      {showLabel && <span className="truncate">Payment</span>}
    </Button>
  );
}

/**
 * Mobile order card. Tables force horizontal scrolling on phones, so below `md`
 * every order becomes a tap-friendly card with its actions inline.
 */
export function OrderCardRow(props: RowProps) {
  const { order, canChangeStage, shop, onRecordPayment, tailorName, trackUrl, groupSize, groupTotal } = props;
  const style = STAGE_STYLE[order.status];

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Link href={`/orders/${order.id}`} className="block p-3.5 transition-colors active:bg-muted/50">
        <div className="flex items-start gap-3">
          <span className={cn("mt-1 h-9 w-1 shrink-0 rounded-full", style.accent)} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold leading-tight">{order.name}</p>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {order.id} · {order.mobile}
            </p>
          </div>
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <StageBadge stage={order.status} />
          {order.cancelledAt && <CancelledBadge />}
          {order.orderType === "alteration" && <AlterationBadge />}
          {order.reworkFlag && <ReworkBadge />}
          <GroupBadge size={groupSize} groupTotal={groupTotal} />
          <DueBadge order={order} />
          {showMaterialBadge(order) && <MaterialBadge materials={order.materials} />}
          <span className="ml-auto shrink-0 text-base font-semibold tabular-nums">{inr(order.total)}</span>
        </div>

        <DeliveryCountdown order={order} />

        {orderTailorIds(order).length > 0 && (
          <p className="mt-1.5 truncate text-sm text-muted-foreground">
            Tailor: <span className="font-medium text-foreground">{orderTailorLabel(order, (id) => tailorName?.(id) || id)}</span>
          </p>
        )}

        <div className="mt-2 flex items-center justify-between text-sm text-muted-foreground">
          <span className="truncate font-bold">{(order.garments || []).map((g) => g.type).join(", ") || "—"}</span>
          <span className="shrink-0 pl-2">
            <BalanceDue amount={order.balance} suffix=" due" className="font-semibold" />
          </span>
        </div>
      </Link>

      <div className="border-t bg-muted/30 p-2">
        {canChangeStage && (
          <div className="flex items-center gap-2">
            <AdvanceButton {...props} compact />
          </div>
        )}
        {/* Mobile-only: Payment/WhatsApp/Reminder/Delete get their own labeled row instead of
            squeezing in as bare icons next to the advance button — see order-card.tsx for the
            same treatment on the kanban board card. Up to 4 of these can be hidden per order/role
            (Payment+Reminder need a balance due, Delete needs deleteOrder permission), so a plain
            2-column grid can leave an orphaned last button alone in its own row, undersized and
            looking misaligned — [&>*:last-child:nth-child(odd)]: makes that lone trailing button
            span the full row instead. Stays a 2-column grid (not a single flex row) rather than
            letting all 4 share one row, which would be cramped on a narrow phone when every
            button is present. */}
        <div className={cn("grid grid-cols-2 gap-1.5 [&>*:last-child:nth-child(odd)]:col-span-2", canChangeStage && "mt-1.5")}>
          <RecordPaymentButton order={order} onRecordPayment={onRecordPayment} showLabel />
          <OrderWhatsAppButton order={order} shop={shop} trackUrl={trackUrl} showLabel />
          <PaymentReminderButton order={order} shop={shop} trackUrl={trackUrl} showLabel />
          <DeleteOrderButton order={order} showLabel />
        </div>
      </div>
    </div>
  );
}

/** Desktop table row. */
export function OrderTableRow(props: TableRowProps) {
  const { order, canChangeStage, shop, onRecordPayment, selection, profit, tailorName, trackUrl, groupSize, groupTotal } = props;
  const style = STAGE_STYLE[order.status];
  const isVisible = props.isVisible || (() => true);

  return (
    <tr className="border-b transition-colors last:border-0 hover:bg-muted/40">
      <td className="p-0">
        <div className={cn("h-full w-1", style.accent)} aria-hidden />
      </td>
      {selection && (
        <td className="px-2.5 py-2.5">
          <Checkbox
            checked={selection.selected.has(order.id)}
            onChange={() => selection.toggle(order.id)}
            aria-label={`Select order ${order.id}`}
          />
        </td>
      )}
      {isVisible("order") && (
        <td className="whitespace-nowrap px-2.5 py-2.5">
          <Link href={`/orders/${order.id}`} className="font-medium hover:underline">
            {order.id}
          </Link>
          <p className="text-xs text-muted-foreground">{fmtDateShort(order.inDate)}</p>
        </td>
      )}
      {isVisible("customer") && (
        <td className="px-2.5 py-2.5">
          <div className="flex items-center gap-1">
            <p className="truncate font-medium">{order.name}</p>
            <CustomerLink mobile={order.mobile} label={order.name} />
          </div>
          <p className="truncate text-xs text-muted-foreground">{order.mobile}</p>
        </td>
      )}
      {isVisible("garment") && (
        <td className="max-w-[9rem] px-2.5 py-2.5">
          <p className="truncate text-sm">{(order.garments || []).map((g) => g.type).join(", ") || "—"}</p>
        </td>
      )}
      {isVisible("stage") && (
        <td className="px-2.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <StageBadge stage={order.status} />
            {order.cancelledAt && <CancelledBadge />}
            {order.orderType === "alteration" && <AlterationBadge />}
            {order.reworkFlag && <ReworkBadge />}
            <GroupBadge size={groupSize} groupTotal={groupTotal} />
            {showMaterialBadge(order) && <MaterialBadge materials={order.materials} />}
          </div>
        </td>
      )}
      {isVisible("tailor") && (
        <td className="px-2.5 py-2.5">
          <span className="text-sm">{orderTailorLabel(order, (id) => tailorName?.(id) || id) || "—"}</span>
        </td>
      )}
      {isVisible("delivery") && (
        <td className="whitespace-nowrap px-2.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold">{fmtDateShort(order.deliveryDate)}</span>
            <DueBadge order={order} />
          </div>
          <DeliveryCountdown order={order} />
        </td>
      )}
      {isVisible("total") && <td className="px-2.5 py-2.5 text-right tabular-nums">{inr(order.total)}</td>}
      {isVisible("balance") && (
        <td className="px-2.5 py-2.5 text-right tabular-nums">
          <BalanceDue amount={order.balance} paidLabel="Paid" />
        </td>
      )}
      {isVisible("profit") && profit && (
        <td className="px-2.5 py-2.5 text-right tabular-nums">
          <span className={cn("font-medium", profit.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{inr(profit.profit)}</span>
          {profit.tailorCostIsEstimate && <span className="ml-1 text-[10px] font-normal text-muted-foreground">Est.</span>}
        </td>
      )}
      {isVisible("tailorPayable") && profit && (
        <td className="px-2.5 py-2.5 text-right tabular-nums">
          {inr(profit.tailorCost)}
          {profit.tailorCostIsEstimate && <span className="ml-1 text-[10px] font-normal text-muted-foreground">Est.</span>}
        </td>
      )}
      {isVisible("stitchingCost") && profit && (
        <td className="px-2.5 py-2.5 text-right tabular-nums">{inr(profit.fabricCost + profit.otherCost + profit.stitchingExpenses)}</td>
      )}
      <td className="px-2.5 py-2.5">
        <div className="flex flex-nowrap items-center justify-end gap-1.5">
          {canChangeStage && <AdvanceButton {...props} />}
          {/* The wallet and reminder buttons only exist while money is owed. Where they are absent an empty slot of the
              same size stays, so the stage button, WhatsApp and delete line up identically on every row. */}
          {onRecordPayment && order.balance > 0 ? <RecordPaymentButton order={order} onRecordPayment={onRecordPayment} /> : <span className="size-8 shrink-0" aria-hidden />}
          <OrderWhatsAppButton order={order} shop={shop} trackUrl={trackUrl} />
          {order.balance > 0 ? <PaymentReminderButton order={order} shop={shop} trackUrl={trackUrl} /> : <span className="size-8 shrink-0" aria-hidden />}
          <DeleteOrderButton order={order} />
        </div>
      </td>
    </tr>
  );
}
