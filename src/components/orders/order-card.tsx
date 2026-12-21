"use client";

import { MaterialBadge, showMaterialBadge } from "@/components/orders/material-badge";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Wallet, RotateCcw, Trash2, Link as LinkIcon, MoreVertical } from "lucide-react";
import { getNextStage, buildWhatsAppUrl, STAGE_META } from "@/lib/business-rules";
import { STAGE_STYLE } from "@/lib/design/stages";
import { resolveWaType } from "@/lib/wa-type";
import { useAppSetting } from "@/hooks/use-app-setting";
import { DEFAULT_STITCHING_WHATSAPP_TEMPLATES } from "@/lib/stitching-whatsapp";
import { inr, fmtDateShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { orderChecklistProgress } from "@/lib/garment-checklist";
import { DueBadge, MoveToStageLabel } from "@/components/orders/stage-badge";
import { Button } from "@/components/ui/button";
import { BalanceDue } from "@/components/ui/money-text";
import { WhatsAppButton, WhatsAppIconButton } from "@/components/ui/whatsapp-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useDeleteOrder } from "@/hooks/use-order-mutations";
import { useCurrentUser } from "@/hooks/use-current-user";
import type { Order } from "@/lib/types";
import type { Shop } from "@/lib/settings";

/**
 * Quick delete straight from a list/board card — gated on deleteOrder, same as the order detail
 * page's delete button and the orders list's bulk-select delete, just without needing to open the
 * order or select it first. Self-contained (own confirm dialog + mutation) so it drops into any
 * card/row type with no wiring through the parent list/board.
 */
export function DeleteOrderButton({ order, compact, showLabel, asMenuItem }: { order: Order; compact?: boolean; showLabel?: boolean; asMenuItem?: boolean }) {
  const { data: user } = useCurrentUser();
  const deleteOrder = useDeleteOrder();
  const [open, setOpen] = useState(false);
  if (!user?.perms.deleteOrder) return null;

  async function doDelete() {
    try {
      const { creditIssuedNote } = await deleteOrder.mutateAsync({ id: order.id, name: order.name, userEmail: user?.email });
      toast.success("Order deleted");
      if (creditIssuedNote) toast.info(creditIssuedNote, { duration: 8000 });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete order");
    } finally {
      setOpen(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {asMenuItem ? (
        /* No AlertDialogTrigger here — a dropdown menu item closes its menu (and unmounts) the
         * instant it's clicked, which would tear down a nested trigger before the dialog opens.
         * Opening the dialog from this item's own onClick, controlled via `open` above, works
         * regardless of the menu's own closing animation. */
        <DropdownMenuItem
          variant="destructive"
          onClick={(e) => {
            e.preventDefault();
            setOpen(true);
          }}
        >
          <Trash2 className="size-4 shrink-0" /> Delete order
        </DropdownMenuItem>
      ) : (
        <AlertDialogTrigger
          render={
            <Button
              variant="outline"
              size={showLabel ? "sm" : "icon-sm"}
              className={cn(
                showLabel ? "h-11 min-w-0 flex-1 gap-1.5 px-2 text-sm" : "size-9 shrink-0",
                "text-destructive hover:bg-destructive/10",
                !compact && !showLabel && "sm:size-8"
              )}
              aria-label={`Delete order ${order.id}`}
              title="Delete order"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <Trash2 className="size-4 shrink-0" />
              {showLabel && <span className="truncate">Delete</span>}
            </Button>
          }
        />
      )}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this order?</AlertDialogTitle>
          <AlertDialogDescription>{order.id} for {order.name} will be permanently removed. This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteOrder.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={doDelete} disabled={deleteOrder.isPending}>
            {deleteOrder.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function AlterationBadge() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-violet-500/30 bg-violet-50 px-1.5 py-0 text-[10px] font-medium text-violet-700 dark:bg-violet-950/40 dark:text-violet-400">
      Alteration
    </span>
  );
}

export function ReworkBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-red-500/30 bg-red-50 px-1.5 py-0 text-[10px] font-medium text-red-700 dark:bg-red-950/40 dark:text-red-400">
      <RotateCcw className="size-2.5" /> Rework
    </span>
  );
}

/** "2/4" garment-checklist progress chip, hidden once every step is done (nothing to draw
 *  attention to) and hidden entirely for orders with no checklist activity yet. */
export function ChecklistProgressChip({ order }: { order: Order }) {
  const { done, total } = orderChecklistProgress(order.garments || []);
  if (total === 0 || done === 0 || done === total) return null;
  return <span className="shrink-0 rounded-full bg-muted px-1.5 py-0 text-[10px] font-medium tabular-nums text-muted-foreground">{done}/{total}</span>;
}

/** Thin colored strip along a kanban card's top edge — the at-a-glance version of the "2/4"
 *  chip. The card itself never leaves its column (that's still driven by the order's own single
 *  status), but this makes it obvious some of an order's garments have moved ahead of the rest
 *  without needing to open the card. Same hide conditions as the chip: nothing yet, or already
 *  fully done, draws no attention. */
export function ChecklistProgressBar({ order }: { order: Order }) {
  const { done, total } = orderChecklistProgress(order.garments || []);
  if (total === 0 || done === 0 || done === total) return null;
  const pct = Math.round((done / total) * 100);
  return (
    <div className="h-1 w-full shrink-0 bg-muted" aria-hidden>
      <div className="h-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Kanban board card. OrderCard(), Stitching_Manager_Pro_v16.html ~line 6033.
 * The stage is implied by the column, so the card omits the stage badge and spends
 * that space on the details a tailor actually scans for: who, what, when, how much.
 */
/** "3 linked · Total ₹3,000" — a garment-split order's link to its siblings from the same
 *  customer visit (see the New Order form's split checkbox). Each sibling moves independently
 *  and carries its own money (not linked/shared — see order-split.ts), so `groupTotal` here is
 *  just the sum of every sibling's own total for a quick "what's this whole visit worth" read;
 *  it is not a shared balance. */
export function GroupBadge({ size, groupTotal }: { size?: number; groupTotal?: number }) {
  if (!size || size < 2) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-500/30 bg-sky-50 px-1.5 py-0 text-[10px] font-medium text-sky-700 dark:bg-sky-950/40 dark:text-sky-400">
      <LinkIcon className="size-2.5" /> {size} linked
      {groupTotal != null && (
        <span className="text-emerald-600 dark:text-emerald-400">· Total {inr(groupTotal)}</span>
      )}
    </span>
  );
}

export function OrderCard({
  order,
  canChangeStage,
  onAdvance,
  advancing,
  shop,
  draggable,
  onDragStart,
  onDragEnd,
  dragging,
  onRecordPayment,
  trackUrl,
  groupSize,
  groupTotal,
}: {
  order: Order;
  canChangeStage?: boolean;
  onAdvance?: (id: string) => void;
  advancing?: boolean;
  shop?: Shop;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
  dragging?: boolean;
  onRecordPayment?: (order: Order) => void;
  /** Customer's public order-status link, for the {track_link} WhatsApp variable. */
  trackUrl?: string;
  /** Count of orders sharing this order's group_id (itself included) — omit/undefined when the
   *  caller isn't tracking groups, 1 or less hides the badge (not actually grouped). */
  groupSize?: number;
  /** Sum of every sibling's own `total` (this order included) — see GroupBadge. */
  groupTotal?: number;
}) {
  const next = getNextStage(order.status);
  const { data: waTemplates } = useAppSetting("stitchingWhatsAppTemplates", DEFAULT_STITCHING_WHATSAPP_TEMPLATES);
  const { data: user } = useCurrentUser();
  const canRecordPayment = Boolean(onRecordPayment && order.balance > 0);
  const canDelete = Boolean(user?.perms.deleteOrder);
  const hasOverflowActions = canRecordPayment || canDelete;

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "group overflow-hidden rounded-lg border bg-card shadow-sm transition-shadow hover:shadow-md",
        draggable && "cursor-grab active:cursor-grabbing",
        dragging && "opacity-40"
      )}
    >
      <ChecklistProgressBar order={order} />
      <Link href={`/orders/${order.id}`} className="block p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 flex-1 truncate text-base font-semibold leading-tight">{order.name}</p>
          <span className="shrink-0 text-base font-semibold tabular-nums">{inr(order.total)}</span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <span className="min-w-0 shrink truncate">{order.id}</span>
          {order.orderType === "alteration" && <AlterationBadge />}
          {order.reworkFlag && <ReworkBadge />}
          <GroupBadge size={groupSize} groupTotal={groupTotal} />
        </p>

        <p className="mt-2 truncate text-sm font-bold text-muted-foreground">{(order.garments || []).map((g) => g.type).join(", ") || "—"}</p>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-bold text-muted-foreground">{fmtDateShort(order.deliveryDate)}</span>
          <DueBadge order={order} />
          {showMaterialBadge(order) && <MaterialBadge materials={order.materials} />}
          <ChecklistProgressChip order={order} />
          <BalanceDue amount={order.balance} suffix=" due" className="ml-auto text-sm font-semibold" />
        </div>
      </Link>

      <div className="border-t bg-muted/30 p-1.5">
        <div className="flex items-center gap-1.5">
          {canChangeStage && next && (
            <Button
              size="sm"
              className={cn("h-11 min-w-0 flex-1 px-2 text-sm sm:h-8 sm:text-[11px]", STAGE_STYLE[next].solid)}
              disabled={advancing}
              onClick={(e) => {
                e.preventDefault();
                onAdvance?.(order.id);
              }}
            >
              {/* min-w-0 + truncate: on sm+ this button shares a row with icon buttons (record
                  payment, WhatsApp, delete) — the fixed ~288px kanban column has no room for
                  those as labeled buttons the way the full-width mobile card does, so they stay
                  icon-only there (see the hidden sm:contents row below) and this one can take the
                  rest of the row's width. */}
              <span className="truncate">{advancing ? "…" : <MoveToStageLabel label={STAGE_META[next].label} />}</span>
            </Button>
          )}
          {/* "hidden" below sm removes these from flow entirely (not just visually) since the
              mobile-only labeled row below duplicates each action. On sm+ they fade in on the
              card's :hover/:focus-within rather than sitting permanently rendered — a dense
              7-column board otherwise shows ~3 icon buttons per card at all times whether or not
              you're looking at that card. [@media(hover:none)] (touch/tablet, no real hover)
              keeps them always visible there, since nothing would ever reveal them otherwise. */}
          <span className="hidden items-center gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 sm:flex [@media(hover:none)]:opacity-100">
            {onRecordPayment && order.balance > 0 && (
              <Button
                variant="success"
                size="icon-sm"
                className="size-8 shrink-0"
                aria-label={`Record payment for ${order.name}`}
                title="Record payment"
                onClick={(e) => {
                  e.preventDefault();
                  onRecordPayment(order);
                }}
              >
                <Wallet className="size-3.5" />
              </Button>
            )}
            <WhatsAppIconButton
              href={buildWhatsAppUrl({ ...order, trackUrl }, resolveWaType(order), shop, waTemplates)}
              label={`WhatsApp ${order.name}`}
              className="size-8"
            />
            <DeleteOrderButton order={order} compact />
          </span>
        </div>

        {/* Mobile-only: one primary action (WhatsApp — the action present on every card,
            regardless of role or balance) plus a kebab menu for everything else. Payment and
            Delete used to sit here as their own flex-1 labeled buttons, which left a cramped
            three-way row on narrow phones; they're conditionally present (role/balance-gated) so
            the overflow menu just omits what doesn't apply, same as before. */}
        <div className="mt-1.5 flex gap-1.5 sm:hidden">
          <WhatsAppButton
            href={buildWhatsAppUrl({ ...order, trackUrl }, resolveWaType(order), shop, waTemplates)}
            label="WhatsApp"
            size="sm"
            className="h-11 min-w-0 flex-1 px-2 text-sm"
          />
          {hasOverflowActions && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="h-11 w-11 shrink-0"
                    aria-label={`More actions for ${order.name}`}
                    onClick={(e) => e.preventDefault()}
                  >
                    <MoreVertical className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                {onRecordPayment && order.balance > 0 && (
                  <DropdownMenuItem
                    className="text-emerald-700 focus:bg-emerald-50 focus:text-emerald-800 dark:text-emerald-400 dark:focus:bg-emerald-950/40 dark:focus:text-emerald-300 [&_svg]:text-emerald-600 dark:[&_svg]:text-emerald-400"
                    onClick={(e) => {
                      e.preventDefault();
                      onRecordPayment(order);
                    }}
                  >
                    <Wallet className="size-4 shrink-0" /> Record payment
                  </DropdownMenuItem>
                )}
                <DeleteOrderButton order={order} asMenuItem />
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </div>
  );
}
