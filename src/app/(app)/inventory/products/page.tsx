"use client";

import { DateText } from "@/components/ui/date-text";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, ShoppingBag, Pencil, Trash2, AlertTriangle, Printer, Upload, Archive, ArchiveRestore, Copy } from "lucide-react";
import { ShoppingBagDuotoneIcon } from "@/components/icons/duotone-icons";
import { printBarcodeLabel } from "@/lib/barcode";
import { useProducts } from "@/hooks/use-products";
import { useDeleteProduct, useBulkDeleteProducts, useQuickUpdateProduct, useArchiveProduct, useSaveProduct } from "@/hooks/use-inventory-mutations";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useRowSelection } from "@/hooks/use-row-selection";
import { isLowStock } from "@/lib/inventory";
import { inr, fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { NewButton } from "@/components/ui/new-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { Checkbox } from "@/components/ui/checkbox";
import { ColumnCustomizerMenu } from "@/components/ui/column-customizer";
import { ProductThumbnail } from "@/components/inventory/product-thumbnail";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useTableSort } from "@/hooks/use-table-sort";
import { SortableTableHead } from "@/components/ui/sortable-table-head";

const PRODUCT_LIST_COLUMNS = [
  { key: "name", label: "Name", required: true },
  { key: "sku", label: "SKU" },
  { key: "stock", label: "Stock", required: true },
  { key: "price", label: "Price", required: true },
  { key: "margin", label: "Margin" },
  { key: "bom", label: "BOM" },
  { key: "dateAdded", label: "Date added" },
];

// Below 1920px (a 14" laptop) the table feels cramped — Margin, BOM, and Date added are the
// least essential to see at a glance, so they default to hidden there and reappear automatically
// on a wider monitor (still one click away via Columns).
const PRODUCT_LIST_AUTO_HIDE = { belowWidth: 1920, keys: ["margin", "bom", "dateAdded"] };

const PRODUCT_SORT_COMPARATORS: Record<string, (a: Product, b: Product) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  sku: (a, b) => a.sku.localeCompare(b.sku),
  stock: (a, b) => a.stockQty - b.stockQty,
  price: (a, b) => a.sellingPrice - b.sellingPrice,
  margin: (a, b) => a.sellingPrice - a.costPrice - (b.sellingPrice - b.costPrice),
  bom: (a, b) => a.bom.length - b.bom.length,
  dateAdded: (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
};
const PRODUCT_SORT_DESC_KEYS = new Set(["stock", "price", "margin", "bom", "dateAdded"]);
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
import type { Product } from "@/lib/types";

/** Click-to-edit selling price — saves on blur/Enter, Escape cancels, without opening the full edit dialog. */
function EditablePrice({ product, canEdit, userEmail }: { product: Product; canEdit: boolean; userEmail?: string }) {
  const quickUpdate = useQuickUpdateProduct();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(product.sellingPrice);

  function startEdit() {
    if (!canEdit) return;
    setValue(product.sellingPrice);
    setEditing(true);
  }

  async function commit() {
    setEditing(false);
    const num = value;
    if (Number.isNaN(num) || num < 0 || num === product.sellingPrice) return;
    try {
      await quickUpdate.mutateAsync({ id: product.id, sellingPrice: num, userEmail, name: product.name });
      toast.success("Price updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update price");
    }
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={startEdit}
        disabled={!canEdit}
        className={cn("rounded px-1.5 py-0.5 tabular-nums", canEdit && "hover:bg-muted")}
        title={canEdit ? "Click to edit" : undefined}
      >
        {inr(product.sellingPrice)}
      </button>
    );
  }

  return (
    <NumberInput
      min={0}
      step="0.01"
      autoFocus
      className="h-7 w-24 text-right tabular-nums"
      value={value}
      onChange={setValue}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
    />
  );
}

function ProductsPageContent() {
  const router = useRouter();
  const { data: products, isLoading, isError: productsError, refetch: refetchProducts } = useProducts();
  const { data: user } = useCurrentUser();
  const deleteProduct = useDeleteProduct();
  const bulkDeleteProducts = useBulkDeleteProducts();
  const archiveProduct = useArchiveProduct();
  const saveProduct = useSaveProduct();

  const [search, setSearch] = useState("");
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const columnTable = useColumnVisibility("inventory-products", PRODUCT_LIST_COLUMNS, PRODUCT_LIST_AUTO_HIDE);
  const isVisible = columnTable.isVisible;

  const canManage = !!user?.perms.manageInventory;

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (products || []).filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
  }, [products, search]);

  const { sortKey, sortAsc, toggleSort, applySort } = useTableSort<Product>("inventory-products", PRODUCT_SORT_COMPARATORS, PRODUCT_SORT_DESC_KEYS);
  const filtered = applySort(searched);

  const selection = useRowSelection(filtered.map((p) => p.id));

  async function bulkDelete() {
    setBulkBusy(true);
    setBulkDeleteOpen(false);
    try {
      await bulkDeleteProducts.mutateAsync({ ids: Array.from(selection.selected), userEmail: user?.email });
      toast.success(`${selection.count} product(s) deleted`);
      selection.clear();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete products");
    } finally {
      setBulkBusy(false);
    }
  }

  function openEdit(p: Product) {
    router.push(`/inventory/products/${p.id}/edit`);
  }

  async function handleDelete(p: Product) {
    try {
      await deleteProduct.mutateAsync({ id: p.id, name: p.name, userEmail: user?.email });
      toast.success(`${p.name} deleted`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  // Clones straight away (own id, fresh barcode, zeroed stock — cloning doesn't fabricate stock
  // that was never counted) with a de-duplicated SKU/name, then drops the user on the edit page
  // so they can fix those up before the product is used anywhere.
  async function handleClone(p: Product) {
    try {
      const cloned = await saveProduct.mutateAsync({
        name: `${p.name} (Copy)`,
        sku: `${p.sku}-COPY-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        category: p.category,
        sellingPrice: p.sellingPrice,
        costPrice: p.costPrice,
        taxRate: p.taxRate,
        lowStockAlert: p.lowStockAlert,
        notes: p.notes,
        bom: p.bom.map((b) => ({ rawMaterialId: b.rawMaterialId, qtyRequired: b.qtyRequired })),
        size: p.size,
        color: p.color,
        fabric: p.fabric,
        pattern: p.pattern,
        occasion: p.occasion,
        brand: p.brand,
        imageDataUrl: p.imageDataUrl,
        userEmail: user?.email,
      });
      toast.success(`${p.name} cloned`);
      router.push(`/inventory/products/${cloned.id}/edit`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to clone product");
    }
  }

  async function handleToggleArchive(p: Product) {
    try {
      await archiveProduct.mutateAsync({ id: p.id, active: !p.active, name: p.name, userEmail: user?.email });
      toast.success(p.active ? `${p.name} archived` : `${p.name} unarchived`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Products"
        description={`${filtered.length} of ${products?.length ?? 0} products`}
        actions={
          canManage && (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
              <Button variant="outline" className="w-full sm:w-auto" nativeButton={false} render={<Link href="/inventory/products/import" />}>
                <Upload className="size-4" /> Import
              </Button>
              <NewButton href="/inventory/products/new" ariaLabel="Add product" className="w-full sm:w-auto" />
            </div>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" enterKeyHint="search" placeholder="Search name, SKU or category…" className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
        </div>
        <ColumnCustomizerMenu table={columnTable} />
      </div>

      {canManage && selection.count > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
          <span className="text-sm font-medium">{selection.count} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="destructive" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={() => setBulkDeleteOpen(true)} disabled={bulkBusy}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
            <Button variant="ghost" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={selection.clear} disabled={bulkBusy}>
              Clear
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : productsError ? (
        // Not the same as "nothing here yet" — a failed fetch used to render the empty state,
        // which reads as a fact about the shop rather than a network problem.
        <EmptyState
          icon={ShoppingBagDuotoneIcon}
          title="Couldn't load products"
          description="Something went wrong fetching your products — this is not the same as having none."
          action={
            <Button variant="outline" onClick={() => refetchProducts()}>
              Try again
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ShoppingBagDuotoneIcon}
          title="No products yet"
          description="Add the finished goods you sell — sizes, styles, SKUs — and link their bill of materials."
          action={
            canManage && (
              <NewButton href="/inventory/products/new" ariaLabel="Add product" />
            )
          }
        />
      ) : (
        <div className="hidden overflow-hidden rounded-xl border sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-8">
                    <Checkbox
                      checked={selection.allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selection.someSelected;
                      }}
                      onChange={selection.toggleAll}
                      aria-label="Select all products"
                    />
                  </TableHead>
                )}
                <TableHead className="w-12" />
                <SortableTableHead sortKey="name" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Name</SortableTableHead>
                <SortableTableHead sortKey="sku" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>SKU</SortableTableHead>
                <SortableTableHead sortKey="stock" align="right" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Stock</SortableTableHead>
                <SortableTableHead sortKey="price" align="right" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Price</SortableTableHead>
                {isVisible("margin") && <SortableTableHead sortKey="margin" align="right" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Margin</SortableTableHead>}
                {isVisible("bom") && <SortableTableHead sortKey="bom" align="right" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>BOM</SortableTableHead>}
                {isVisible("dateAdded") && <SortableTableHead sortKey="dateAdded" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Date added</SortableTableHead>}
                {canManage && <TableHead className="w-20" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => {
                const low = isLowStock(p.stockQty, p.lowStockAlert);
                return (
                  <TableRow
                    key={p.id}
                    className={canManage ? "cursor-pointer hover:bg-muted/40" : undefined}
                    onClick={canManage ? () => openEdit(p) : undefined}
                  >
                    {canManage && (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selection.selected.has(p.id)} onChange={() => selection.toggle(p.id)} aria-label={`Select ${p.name}`} />
                      </TableCell>
                    )}
                    <TableCell>
                      <ProductThumbnail
                        imageDataUrl={p.imageDataUrl}
                        className="size-9 rounded-md border object-cover bg-white"
                        fallback={
                          <div className="flex size-9 items-center justify-center rounded-md border border-dashed text-muted-foreground">
                            <ShoppingBag className="size-3.5" />
                          </div>
                        }
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <span className={cn(!p.active && "text-muted-foreground")}>{p.name}</span>
                      {!p.active && (
                        <Badge variant="secondary" className="ml-2">
                          Archived
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{p.sku}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {low && <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />}
                        <span className={low ? "font-medium text-amber-700 dark:text-amber-400" : ""}>{p.stockQty} pcs</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <EditablePrice product={p} canEdit={canManage} userEmail={user?.email} />
                    </TableCell>
                    {isVisible("margin") && (
                      <TableCell className="text-right">
                        {p.costPrice > 0 ? (
                          <span className={p.sellingPrice - p.costPrice >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                            {inr(p.sellingPrice - p.costPrice)}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                    {isVisible("bom") && (
                      <TableCell className="text-right">
                        {p.bom.length > 0 ? <Badge variant="secondary">{p.bom.length} items</Badge> : <span className="text-xs text-muted-foreground">Not set</span>}
                      </TableCell>
                    )}
                    {isVisible("dateAdded") && (
                      <TableCell className="text-muted-foreground"><DateText>{fmtDate(p.createdAt)}</DateText></TableCell>
                    )}
                    {canManage && (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {p.barcode && (
                            <Button variant="ghost" size="icon-sm" className="size-11 sm:size-7" onClick={() => printBarcodeLabel(p)} aria-label={`Print barcode label for ${p.name}`} title="Print barcode label">
                              <Printer className="size-3.5" />
                            </Button>
                          )}
                          <Button variant="outline" size="sm" className="h-11 w-11 p-0 sm:h-8 sm:w-auto sm:px-2.5" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}>
                            <Pencil className="size-3.5" /> <span className="hidden sm:inline">Edit</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-11 sm:size-7"
                            onClick={() => handleClone(p)}
                            disabled={saveProduct.isPending}
                            aria-label={`Clone ${p.name}`}
                            title="Clone this product"
                          >
                            <Copy className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-11 sm:size-7"
                            onClick={() => handleToggleArchive(p)}
                            disabled={archiveProduct.isPending}
                            aria-label={p.active ? `Archive ${p.name}` : `Unarchive ${p.name}`}
                            title={p.active ? "Archive — hides it from new sales, keeps its history" : "Unarchive"}
                          >
                            {p.active ? <Archive className="size-3.5" /> : <ArchiveRestore className="size-3.5" />}
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger
                              render={
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-11 w-11 p-0 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-8 sm:w-auto sm:px-2.5"
                                  aria-label={`Delete ${p.name}`}
                                >
                                  <Trash2 className="size-3.5" /> <span className="hidden sm:inline">Delete</span>
                                </Button>
                              }
                            />
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete {p.name}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This removes the product and its bill of materials. Stock ledger history is kept for audit purposes.
                                  {p.stockQty > 0 && ` Current stock is ${p.stockQty} pcs.`} If this product has ever had a purchase, sale, or
                                  adjustment recorded against it, deleting it will be refused — use Archive instead to hide it from new sales
                                  while keeping its history intact.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(p)}>Delete</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {!isLoading && filtered.length > 0 && (
        <MobileRecordList>
          {filtered.map((p) => {
            const low = isLowStock(p.stockQty, p.lowStockAlert);
            return (
              <MobileRecordCard key={p.id} onClick={canManage ? () => openEdit(p) : undefined}>
                <MobileRecordHeader
                  title={!p.active ? <span className="text-muted-foreground">{p.name}</span> : p.name}
                  subtitle={p.sku}
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      {!p.active && <Badge variant="secondary">Archived</Badge>}
                      {inr(p.sellingPrice)}
                    </span>
                  }
                  showChevron={canManage}
                />
                <MobileRecordRow
                  label="Stock"
                  value={
                    <span className={cn("inline-flex items-center gap-1", low && "font-medium text-amber-700 dark:text-amber-400")}>
                      {low && <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />}
                      {p.stockQty} pcs
                    </span>
                  }
                />
                <MobileRecordRow
                  label="Margin"
                  value={
                    p.costPrice > 0 ? (
                      <span className={p.sellingPrice - p.costPrice >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                        {inr(p.sellingPrice - p.costPrice)}
                      </span>
                    ) : (
                      "—"
                    )
                  }
                />
                <MobileRecordRow label="BOM" value={p.bom.length > 0 ? <Badge variant="secondary">{p.bom.length} items</Badge> : "Not set"} />
                <MobileRecordRow label="Date added" value={fmtDate(p.createdAt)} />
              </MobileRecordCard>
            );
          })}
        </MobileRecordList>
      )}

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selection.count} product(s)?</AlertDialogTitle>
            <AlertDialogDescription>This removes each product and its bill of materials. Stock ledger history is kept for audit purposes.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDelete} disabled={bulkBusy}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function ProductsPage() {
  return <ProductsPageContent />;
}
