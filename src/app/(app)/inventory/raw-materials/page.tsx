"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, Package, Pencil, Trash2, AlertTriangle } from "lucide-react";
import { useRawMaterials } from "@/hooks/use-raw-materials";
import { useDeleteRawMaterial } from "@/hooks/use-inventory-mutations";
import { useRawMaterialConsumption } from "@/hooks/use-inventory-ledger";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useRowSelection } from "@/hooks/use-row-selection";
import { isLowStock, estimateReorder, REORDER_LOOKBACK_DAYS } from "@/lib/inventory";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { NewButton } from "@/components/ui/new-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { RawMaterial } from "@/lib/types";
import { useTableSort } from "@/hooks/use-table-sort";
import { SortableTableHead } from "@/components/ui/sortable-table-head";

const RAW_MATERIAL_SORT_COMPARATORS: Record<string, (a: RawMaterial, b: RawMaterial) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  category: (a, b) => a.category.localeCompare(b.category),
  stock: (a, b) => a.stockQty - b.stockQty,
  cost: (a, b) => a.costPerUnit - b.costPerUnit,
};
const RAW_MATERIAL_SORT_DESC_KEYS = new Set(["stock", "cost"]);

function RawMaterialsPageContent() {
  const router = useRouter();
  const { data: materials, isLoading } = useRawMaterials();
  const { data: user } = useCurrentUser();
  const deleteMaterial = useDeleteRawMaterial();
  // "Runs out in ~N days" reorder estimate, from recent consumption pace — a deterministic
  // projection (not an AI call) that recomputes as ledger activity comes in, same spirit as the
  // order form's delivery-date and rework-risk estimates.
  const { data: consumption } = useRawMaterialConsumption(REORDER_LOOKBACK_DAYS);
  const daysUntilEmpty = (m: RawMaterial) => (consumption ? estimateReorder(m.stockQty, consumption.get(m.id) || 0).daysUntilEmpty : null);

  const [search, setSearch] = useState("");
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const canManage = !!user?.perms.manageInventory;

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (materials || []).filter((m) => !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q));
  }, [materials, search]);

  const { sortKey, sortAsc, toggleSort, applySort } = useTableSort<RawMaterial>("inventory-raw-materials", RAW_MATERIAL_SORT_COMPARATORS, RAW_MATERIAL_SORT_DESC_KEYS);
  const filtered = applySort(searched);

  const selection = useRowSelection(filtered.map((m) => m.id));
  const selectedMaterials = filtered.filter((m) => selection.selected.has(m.id));

  function openEdit(m: RawMaterial) {
    router.push(`/inventory/raw-materials/${m.id}/edit`);
  }

  async function handleDelete(m: RawMaterial) {
    try {
      await deleteMaterial.mutateAsync({ id: m.id, name: m.name, userEmail: user?.email });
      toast.success(`${m.name} deleted`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  async function bulkDelete() {
    setBulkBusy(true);
    setBulkDeleteOpen(false);
    let failed = 0;
    for (const m of selectedMaterials) {
      try {
        await deleteMaterial.mutateAsync({ id: m.id, name: m.name, userEmail: user?.email });
      } catch {
        failed++;
      }
    }
    setBulkBusy(false);
    selection.clear();
    if (failed) toast.error(`${selectedMaterials.length - failed} deleted, ${failed} failed`);
    else toast.success(`${selectedMaterials.length} material(s) deleted`);
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Raw Materials"
        description={`${filtered.length} of ${materials?.length ?? 0} materials`}
        actions={
          canManage && (
            <NewButton href="/inventory/raw-materials/new" ariaLabel="Add material" />
          )
        }
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" enterKeyHint="search" placeholder="Search name or category…" className="h-10 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search raw materials" />
      </div>

      {canManage && !isLoading && selection.count > 0 && (
        <div className="hidden flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 sm:flex">
          <span className="text-sm font-medium">{selection.count} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="destructive" size="sm" className="h-7 px-2.5 text-[0.8rem]" onClick={() => setBulkDeleteOpen(true)} disabled={bulkBusy}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
            <Button variant="ghost" size="sm" className="h-7 px-2.5 text-[0.8rem]" onClick={selection.clear} disabled={bulkBusy}>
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
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No raw materials yet"
          description="Add fabric, thread, buttons and other materials you purchase and consume in manufacturing."
          action={
            canManage && (
              <NewButton href="/inventory/raw-materials/new" ariaLabel="Add material" />
            )
          }
        />
      ) : (
        <div className="hidden overflow-hidden rounded-xl border sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-10">
                    <Checkbox checked={selection.allSelected} onChange={selection.toggleAll} aria-label="Select all materials" />
                  </TableHead>
                )}
                <SortableTableHead sortKey="name" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Name</SortableTableHead>
                <SortableTableHead sortKey="category" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Category</SortableTableHead>
                <SortableTableHead sortKey="stock" align="right" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Stock</SortableTableHead>
                <SortableTableHead sortKey="cost" align="right" currentSort={{ key: sortKey, asc: sortAsc }} onSort={toggleSort}>Cost/unit</SortableTableHead>
                {canManage && <TableHead className="w-20" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((m) => {
                const low = isLowStock(m.stockQty, m.lowStockAlert);
                const runsOut = daysUntilEmpty(m);
                return (
                  <TableRow key={m.id}>
                    {canManage && (
                      <TableCell>
                        <Checkbox checked={selection.selected.has(m.id)} onChange={() => selection.toggle(m.id)} aria-label={`Select ${m.name}`} />
                      </TableCell>
                    )}
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell className="text-muted-foreground">{m.category || "—"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {low && <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />}
                        <span className={low ? "font-medium text-amber-700 dark:text-amber-400" : ""}>
                          {m.stockQty} {m.unitName}
                        </span>
                      </div>
                      {runsOut !== null && runsOut <= 45 && (
                        <div className="text-[11px] text-muted-foreground">Runs out in ~{runsOut} day{runsOut === 1 ? "" : "s"}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">{inr(m.costPerUnit)}</TableCell>
                    {canManage && (
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="outline" size="sm" className="h-11 w-11 p-0 sm:h-8 sm:w-auto sm:px-2.5" onClick={() => openEdit(m)} aria-label={`Edit ${m.name}`}>
                            <Pencil className="size-3.5" /> <span className="hidden sm:inline">Edit</span>
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger
                              render={
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-11 w-11 p-0 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-8 sm:w-auto sm:px-2.5"
                                  aria-label={`Delete ${m.name}`}
                                >
                                  <Trash2 className="size-3.5" /> <span className="hidden sm:inline">Delete</span>
                                </Button>
                              }
                            />
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete {m.name}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This removes the material record. Stock ledger history for it is kept for audit purposes.
                                  {m.stockQty > 0 && ` Current stock is ${m.stockQty} ${m.unitName}.`}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(m)}>Delete</AlertDialogAction>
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
          {filtered.map((m) => {
            const low = isLowStock(m.stockQty, m.lowStockAlert);
            const runsOut = daysUntilEmpty(m);
            return (
              <MobileRecordCard key={m.id} onClick={canManage ? () => openEdit(m) : undefined}>
                <MobileRecordHeader title={m.name} subtitle={m.category || undefined} value={inr(m.costPerUnit)} showChevron={canManage} />
                <MobileRecordRow
                  label="Stock"
                  value={
                    <span className={cn("inline-flex items-center gap-1", low && "font-medium text-amber-700 dark:text-amber-400")}>
                      {low && <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />}
                      {m.stockQty} {m.unitName}
                    </span>
                  }
                />
                {runsOut !== null && runsOut <= 45 && <MobileRecordRow label="Reorder" value={`Runs out in ~${runsOut} day${runsOut === 1 ? "" : "s"}`} />}
              </MobileRecordCard>
            );
          })}
        </MobileRecordList>
      )}

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selection.count} material(s)?</AlertDialogTitle>
            <AlertDialogDescription>This removes the material records. Stock ledger history for them is kept for audit purposes.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function RawMaterialsPage() {
  return <RawMaterialsPageContent />;
}
