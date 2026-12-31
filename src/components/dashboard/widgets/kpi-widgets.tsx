"use client";

import { Scissors, Banknote, Boxes, Truck, Factory } from "lucide-react";
import { ShoppingBagDuotoneIcon, WalletDuotoneIcon, WarningDuotoneIcon } from "@/components/icons/duotone-icons";
import { useDashboardStats } from "@/hooks/use-dashboard-stats";
import { useSalesInvoices } from "@/hooks/use-sales-invoices";
import { useRawMaterials } from "@/hooks/use-raw-materials";
import { useProducts } from "@/hooks/use-products";
import { usePurchaseBills } from "@/hooks/use-purchase-bills";
import { useWorkOrders } from "@/hooks/use-work-orders";
import { isLowStock, stockValue } from "@/lib/inventory";
import { sumInvoicesNetBilled, sumInvoicesOutstanding } from "@/lib/balances";
import { inr } from "@/lib/format";
import { StatCard } from "@/components/ui/stat-card";
import { Skeleton } from "@/components/ui/skeleton";

/** Small KPI tiles for the newer modules — each self-fetches so it can be shown/hidden independently. */

export function StitchingDuesWidget() {
  const { stats, isLoading } = useDashboardStats();
  if (isLoading || !stats) return <Skeleton className="h-24 w-full" />;
  const billed = stats.totalRev;
  const collectedPct = billed > 0 ? ((billed - stats.totalPending) / billed) * 100 : 0;
  return (
    <StatCard
      label="Stitching Dues"
      value={inr(stats.totalPending)}
      icon={Scissors}
      tone={stats.totalPending > 0 ? "warning" : "default"}
      href="/reports/aging"
      progress={billed > 0 ? { percent: collectedPct, caption: `Collected of ${inr(billed)} billed` } : undefined}
    />
  );
}

export function SalesDuesWidget() {
  const { data: invoices, isLoading } = useSalesInvoices();
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  // Issued invoices only, billed net of credit notes — the same basis as Combined P&L revenue,
  // AR Aging Details and Customer Balances, so this card reconciles with those reports.
  const billed = sumInvoicesNetBilled(invoices || []);
  const salesDues = sumInvoicesOutstanding(invoices || []);
  const collectedPct = billed > 0 ? ((billed - salesDues) / billed) * 100 : 0;
  return (
    <StatCard
      label="Product Sales Dues"
      value={inr(salesDues)}
      icon={ShoppingBagDuotoneIcon}
      tone={salesDues > 0 ? "warning" : "default"}
      href="/sales/invoices"
      progress={billed > 0 ? { percent: collectedPct, caption: `Collected of ${inr(billed)} billed` } : undefined}
    />
  );
}

export function TotalReceivableWidget() {
  const { stats, isLoading: l1 } = useDashboardStats();
  const { data: invoices, isLoading: l2 } = useSalesInvoices();
  if (l1 || l2 || !stats) return <Skeleton className="h-24 w-full" />;
  const salesBilled = sumInvoicesNetBilled(invoices || []);
  const salesDues = sumInvoicesOutstanding(invoices || []);
  const billed = stats.totalRev + salesBilled;
  const total = stats.totalPending + salesDues;
  const collectedPct = billed > 0 ? ((billed - total) / billed) * 100 : 0;
  return (
    <StatCard
      label="Total Receivable"
      value={inr(total)}
      icon={Banknote}
      tone={total > 0 ? "warning" : "default"}
      href="/reports/customer-balances"
      progress={billed > 0 ? { percent: collectedPct, caption: `Collected of ${inr(billed)} billed` } : undefined}
    />
  );
}

export function InventoryValueWidget() {
  const { data: rawMaterials, isLoading: l1 } = useRawMaterials();
  const { data: products, isLoading: l2 } = useProducts();
  if (l1 || l2) return <Skeleton className="h-24 w-full" />;
  const value = (rawMaterials || []).reduce((s, m) => s + stockValue(m.stockQty, m.costPerUnit), 0) + (products || []).reduce((s, p) => s + stockValue(p.stockQty, p.costPrice), 0);
  return <StatCard label="Inventory Value" value={inr(value)} icon={Boxes} href="/reports/inventory" />;
}

export function LowStockItemsWidget() {
  const { data: rawMaterials, isLoading: l1 } = useRawMaterials();
  const { data: products, isLoading: l2 } = useProducts();
  if (l1 || l2) return <Skeleton className="h-24 w-full" />;
  const count = (rawMaterials || []).filter((m) => isLowStock(m.stockQty, m.lowStockAlert)).length + (products || []).filter((p) => isLowStock(p.stockQty, p.lowStockAlert)).length;
  return <StatCard label="Low Stock Items" value={count} icon={WarningDuotoneIcon} tone={count > 0 ? "warning" : "default"} href="/inventory" />;
}

export function PurchasesPayableWidget() {
  const { data: bills, isLoading } = usePurchaseBills();
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  // Net of vendor credits: `balance` already is, so billed must be too or credits read as "paid".
  const billed = (bills || []).reduce((s, b) => s + Math.max(0, b.total - b.creditsTotal), 0);
  const payable = (bills || []).reduce((s, b) => s + b.balance, 0);
  const paidPct = billed > 0 ? ((billed - payable) / billed) * 100 : 0;
  return (
    <StatCard
      label="Purchases Payable"
      value={inr(payable)}
      icon={Truck}
      tone={payable > 0 ? "warning" : "default"}
      href="/reports/purchases"
      progress={billed > 0 ? { percent: paidPct, caption: `Paid of ${inr(billed)} billed` } : undefined}
    />
  );
}

export function ManufacturingActiveWidget() {
  const { data: workOrders, isLoading } = useWorkOrders();
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  const active = (workOrders || []).filter((w) => w.status !== "completed").length;
  return <StatCard label="Active Work Orders" value={active} icon={Factory} href="/manufacturing" />;
}

export function ManufacturingCostWidget() {
  const { data: workOrders, isLoading } = useWorkOrders();
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  const cost = (workOrders || []).filter((w) => w.status === "completed").reduce((s, w) => s + (w.totalCost || 0), 0);
  return <StatCard label="Production Cost" value={inr(cost)} icon={WalletDuotoneIcon} href="/reports/manufacturing" />;
}
