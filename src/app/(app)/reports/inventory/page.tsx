"use client";

import { useCallback, useMemo, useState } from "react";
import { Package, Boxes } from "lucide-react";
import { ShoppingBagDuotoneIcon, WarningDuotoneIcon } from "@/components/icons/duotone-icons";
import { useRawMaterials } from "@/hooks/use-raw-materials";
import { useProducts } from "@/hooks/use-products";
import { isLowStock, stockValue } from "@/lib/inventory";
import { inr } from "@/lib/format";
import { ReportShell, ReportTable, ReportTotalsRow, Th, Td } from "@/components/reports/report-shell";
import { ReportActionsMenu } from "@/components/reports/report-actions-menu";
import { StatCard } from "@/components/ui/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { useReportDateRange } from "@/lib/report-date-range";
import { cn } from "@/lib/utils";
import { useTableSort } from "@/hooks/use-table-sort";
import type { RawMaterial, Product } from "@/lib/types";

const RAW_MATERIAL_SORT_COMPARATORS: Record<string, (a: RawMaterial, b: RawMaterial) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  category: (a, b) => (a.category || "").localeCompare(b.category || ""),
  stock: (a, b) => a.stockQty - b.stockQty,
  cost: (a, b) => a.costPerUnit - b.costPerUnit,
  value: (a, b) => stockValue(a.stockQty, a.costPerUnit) - stockValue(b.stockQty, b.costPerUnit),
};
const RAW_MATERIAL_SORT_DESC_KEYS = new Set(["stock", "cost", "value"]);

const PRODUCT_SORT_COMPARATORS: Record<string, (a: Product, b: Product) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  sku: (a, b) => a.sku.localeCompare(b.sku),
  stock: (a, b) => a.stockQty - b.stockQty,
  costPrice: (a, b) => a.costPrice - b.costPrice,
  costValue: (a, b) => stockValue(a.stockQty, a.costPrice) - stockValue(b.stockQty, b.costPrice),
  sellingPrice: (a, b) => a.sellingPrice - b.sellingPrice,
  retailValue: (a, b) => stockValue(a.stockQty, a.sellingPrice) - stockValue(b.stockQty, b.sellingPrice),
};
const PRODUCT_SORT_DESC_KEYS = new Set(["stock", "costPrice", "costValue", "sellingPrice", "retailValue"]);

type StockStatusFilter = "all" | "low" | "ok";

const STOCK_STATUS_OPTIONS: { value: StockStatusFilter; label: string }[] = [
  { value: "all", label: "All Stock" },
  { value: "low", label: "Low Stock" },
  { value: "ok", label: "OK" },
];

/** Shared All/Low Stock/OK segmented control for the stock-status filter below. */
function StockStatusFilterControl({ value, onChange }: { value: StockStatusFilter; onChange: (v: StockStatusFilter) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1" role="group" aria-label="Filter by stock status">
      {STOCK_STATUS_OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            "rounded-lg border px-3 py-1 text-xs font-medium transition-colors",
            value === o.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Pure point-in-time stock/valuation snapshot — raw materials and products carry no date field
 *  at all (current stockQty/cost only), so there is no underlying transaction for a date range to
 *  filter. The bar is shown anyway for consistency with every other report; it has no effect here. */
export default function InventoryReportPage() {
  const { data: allRawMaterials, isLoading: loadingMaterials } = useRawMaterials();
  const { data: allProducts, isLoading: loadingProducts } = useProducts();
  const isLoading = loadingMaterials || loadingProducts;
  const { preset, setPreset, customFrom, setCustomFrom, customTo, setCustomTo } = useReportDateRange();
  const [stockStatus, setStockStatus] = useState<StockStatusFilter>("all");

  const matchesStatus = useCallback(
    (low: boolean) => stockStatus === "all" || (stockStatus === "low" && low) || (stockStatus === "ok" && !low),
    [stockStatus]
  );
  const rawMaterials = useMemo(
    () => (allRawMaterials || []).filter((m) => matchesStatus(isLowStock(m.stockQty, m.lowStockAlert))),
    [allRawMaterials, matchesStatus]
  );
  const products = useMemo(
    () => (allProducts || []).filter((p) => matchesStatus(isLowStock(p.stockQty, p.lowStockAlert))),
    [allProducts, matchesStatus]
  );

  const rawValue = useMemo(() => (rawMaterials || []).reduce((s, m) => s + stockValue(m.stockQty, m.costPerUnit), 0), [rawMaterials]);
  // "Inventory Value" is cost-basis (what you paid) — the accounting-correct figure for a
  // balance sheet, insurance claim, or loan application. Retail value (what you'd get if you
  // sold every unit today) is a different, larger number, shown separately so the two aren't
  // conflated the way a single "value at selling price" figure previously did.
  const finishedCostValue = useMemo(() => (products || []).reduce((s, p) => s + stockValue(p.stockQty, p.costPrice), 0), [products]);
  const finishedRetailValue = useMemo(() => (products || []).reduce((s, p) => s + stockValue(p.stockQty, p.sellingPrice), 0), [products]);
  const lowStockCount = useMemo(
    () => (rawMaterials || []).filter((m) => isLowStock(m.stockQty, m.lowStockAlert)).length + (products || []).filter((p) => isLowStock(p.stockQty, p.lowStockAlert)).length,
    [rawMaterials, products]
  );

  const rawMaterialSort = useTableSort<RawMaterial>("inventory-raw-materials", RAW_MATERIAL_SORT_COMPARATORS, RAW_MATERIAL_SORT_DESC_KEYS);
  const sortedRawMaterials = rawMaterialSort.applySort(rawMaterials || []);
  const productSort = useTableSort<Product>("inventory-products", PRODUCT_SORT_COMPARATORS, PRODUCT_SORT_DESC_KEYS);
  const sortedProducts = productSort.applySort(products || []);

  if (isLoading) return <div className="p-4 sm:p-6"><Skeleton className="h-96 w-full" /></div>;

  return (
    <ReportShell
      title="Inventory Valuation"
      description="Stock on hand valued at cost (accounting basis) and at retail, across raw materials and finished goods"
      actions={
        <ReportActionsMenu
          rows={[
            ...sortedRawMaterials.map((m) => ({ Type: "Raw Material", Name: m.name, Category: m.category || "—", Stock: `${m.stockQty} ${m.unitName}`, "Cost/unit": m.costPerUnit, Value: stockValue(m.stockQty, m.costPerUnit) })),
            ...sortedProducts.map((p) => ({ Type: "Product", Name: p.name, Category: p.sku, Stock: `${p.stockQty} pcs`, "Cost/unit": p.costPrice, Value: stockValue(p.stockQty, p.costPrice) })),
          ]}
          filename="inventory-valuation"
          title="Inventory Valuation"
          summaryLines={[`Inventory value (cost): ${inr(rawValue + finishedCostValue)}`, `Retail value: ${inr(finishedRetailValue)}`, `Low stock items: ${lowStockCount}`]}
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
        category={<StockStatusFilterControl value={stockStatus} onChange={setStockStatus} />}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="Raw Materials" value={rawMaterials?.length ?? 0} icon={Package} />
        <StatCard label="Products" value={products?.length ?? 0} icon={ShoppingBagDuotoneIcon} />
        <StatCard label="Inventory Value (cost)" value={inr(rawValue + finishedCostValue)} icon={Boxes} />
        <StatCard label="Retail Value (finished goods)" value={inr(finishedRetailValue)} icon={Boxes} />
        <StatCard label="Low Stock Items" value={lowStockCount} icon={WarningDuotoneIcon} tone={lowStockCount > 0 ? "warning" : "default"} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold">Raw materials</h2>
        {!rawMaterials || rawMaterials.length === 0 ? (
          <EmptyState icon={Package} title="No raw materials yet" />
        ) : (
          <>
          <MobileRecordList>
            <MobileRecordCard className="bg-muted/40">
              <MobileRecordHeader boldTitle title="Total raw material value" value={inr(rawValue)} showChevron={false} />
            </MobileRecordCard>
            {sortedRawMaterials.map((m) => (
              <MobileRecordCard key={m.id}>
                <MobileRecordHeader
                  boldTitle title={m.name}
                  subtitle={m.category || "—"}
                  value={inr(stockValue(m.stockQty, m.costPerUnit))}
                  showChevron={false}
                />
                <MobileRecordRow
                  label="Stock"
                  value={`${m.stockQty} ${m.unitName}`}
                  valueClassName={isLowStock(m.stockQty, m.lowStockAlert) ? "font-medium text-amber-700 dark:text-amber-400" : undefined}
                />
                <MobileRecordRow label="Cost/unit" value={inr(m.costPerUnit)} />
              </MobileRecordCard>
            ))}
          </MobileRecordList>
          <div className="hidden sm:block">
          <ReportTable>
            <thead className="border-b bg-muted/40">
              <tr>
                <Th sortKey="name" currentSort={{ key: rawMaterialSort.sortKey, asc: rawMaterialSort.sortAsc }} onSort={rawMaterialSort.toggleSort}>Name</Th>
                <Th sortKey="category" currentSort={{ key: rawMaterialSort.sortKey, asc: rawMaterialSort.sortAsc }} onSort={rawMaterialSort.toggleSort}>Category</Th>
                <Th align="right" sortKey="stock" currentSort={{ key: rawMaterialSort.sortKey, asc: rawMaterialSort.sortAsc }} onSort={rawMaterialSort.toggleSort}>Stock</Th>
                <Th align="right" sortKey="cost" currentSort={{ key: rawMaterialSort.sortKey, asc: rawMaterialSort.sortAsc }} onSort={rawMaterialSort.toggleSort}>Cost/unit</Th>
                <Th align="right" sortKey="value" currentSort={{ key: rawMaterialSort.sortKey, asc: rawMaterialSort.sortAsc }} onSort={rawMaterialSort.toggleSort}>Value</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <ReportTotalsRow>
                <Td colSpan={4}>Total raw material value</Td>
                <Td align="right">{inr(rawValue)}</Td>
              </ReportTotalsRow>
              {sortedRawMaterials.map((m) => (
                <tr key={m.id} className="hover:bg-muted/30">
                  <Td className="font-medium">{m.name}</Td>
                  <Td>{m.category || "—"}</Td>
                  <Td align="right" className={isLowStock(m.stockQty, m.lowStockAlert) ? "font-medium text-amber-700 dark:text-amber-400" : ""}>
                    {m.stockQty} {m.unitName}
                  </Td>
                  <Td align="right">{inr(m.costPerUnit)}</Td>
                  <Td align="right">{inr(stockValue(m.stockQty, m.costPerUnit))}</Td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
          </div>
          </>
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold">Finished goods</h2>
        {!products || products.length === 0 ? (
          <EmptyState icon={ShoppingBagDuotoneIcon} title="No products yet" />
        ) : (
          <>
          <MobileRecordList>
            <MobileRecordCard className="bg-muted/40">
              <MobileRecordHeader boldTitle title="Total finished-goods value" value={inr(finishedCostValue)} showChevron={false} />
              <MobileRecordRow label="Retail value" value={inr(finishedRetailValue)} />
            </MobileRecordCard>
            {sortedProducts.map((p) => (
              <MobileRecordCard key={p.id}>
                <MobileRecordHeader
                  boldTitle title={p.name}
                  subtitle={p.sku}
                  value={inr(stockValue(p.stockQty, p.costPrice))}
                  showChevron={false}
                />
                <MobileRecordRow
                  label="Stock"
                  value={`${p.stockQty} pcs`}
                  valueClassName={isLowStock(p.stockQty, p.lowStockAlert) ? "font-medium text-amber-700 dark:text-amber-400" : undefined}
                />
                <MobileRecordRow label="Cost price" value={inr(p.costPrice)} />
                <MobileRecordRow label="Selling price" value={inr(p.sellingPrice)} />
                <MobileRecordRow label="Retail value" value={inr(stockValue(p.stockQty, p.sellingPrice))} />
              </MobileRecordCard>
            ))}
          </MobileRecordList>
          <div className="hidden sm:block">
          <ReportTable>
            <thead className="border-b bg-muted/40">
              <tr>
                <Th sortKey="name" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>Name</Th>
                <Th sortKey="sku" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>SKU</Th>
                <Th align="right" sortKey="stock" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>Stock</Th>
                <Th align="right" sortKey="costPrice" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>Cost price</Th>
                <Th align="right" sortKey="costValue" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>Cost value</Th>
                <Th align="right" sortKey="sellingPrice" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>Selling price</Th>
                <Th align="right" sortKey="retailValue" currentSort={{ key: productSort.sortKey, asc: productSort.sortAsc }} onSort={productSort.toggleSort}>Retail value</Th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <ReportTotalsRow>
                <Td colSpan={4}>Total finished-goods value</Td>
                <Td align="right">{inr(finishedCostValue)}</Td>
                <Td />
                <Td align="right">{inr(finishedRetailValue)}</Td>
              </ReportTotalsRow>
              {sortedProducts.map((p) => (
                <tr key={p.id} className="hover:bg-muted/30">
                  <Td className="font-medium">{p.name}</Td>
                  <Td>{p.sku}</Td>
                  <Td align="right" className={isLowStock(p.stockQty, p.lowStockAlert) ? "font-medium text-amber-700 dark:text-amber-400" : ""}>
                    {p.stockQty} pcs
                  </Td>
                  <Td align="right">{inr(p.costPrice)}</Td>
                  <Td align="right">{inr(stockValue(p.stockQty, p.costPrice))}</Td>
                  <Td align="right">{inr(p.sellingPrice)}</Td>
                  <Td align="right">{inr(stockValue(p.stockQty, p.sellingPrice))}</Td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
          </div>
          </>
        )}
      </div>
    </ReportShell>
  );
}
