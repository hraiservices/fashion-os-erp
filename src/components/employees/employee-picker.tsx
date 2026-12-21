"use client";

import { useState, useMemo } from "react";
import { Search, Briefcase } from "lucide-react";
import { useEmployees } from "@/hooks/use-employees";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Employee } from "@/lib/types";

/**
 * Tap-to-open search picker for linking an employee to a record (e.g. an expense) — mirrors
 * CustomerPicker's pattern (src/components/sales/customer-picker.tsx) instead of an inline
 * type-to-search field, which on a staff list that's short and well-known by name (not a
 * thousand-customer list) just adds typing for no benefit over scrolling/tapping a name.
 */
export function EmployeePicker({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (employee: Employee) => void;
}) {
  const { data: employees } = useEmployees();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const list = employees || [];
    if (!query.trim()) return list;
    const q = query.toLowerCase();
    return list.filter((e) => e.name.toLowerCase().includes(q) || e.role.toLowerCase().includes(q));
  }, [employees, query]);

  function handleSelect(e: Employee) {
    onOpenChange(false);
    setQuery("");
    onSelect(e);
  }

  function handleClose(v: boolean) {
    if (!v) setQuery("");
    onOpenChange(v);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-4 pt-4 pb-0">
          <DialogTitle className="flex items-center gap-2">
            <Briefcase className="size-4 text-muted-foreground" /> Select employee
          </DialogTitle>
        </DialogHeader>

        <div className="border-b px-4 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input autoFocus placeholder="Search name or role…" className="pl-8 h-9 text-sm" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <div className="max-h-[55dvh] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <Briefcase className="size-8 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No employees found</p>
            </div>
          ) : (
            <ul className="divide-y">
              {filtered.map((e) => (
                <li key={e.id}>
                  <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50" onClick={() => handleSelect(e)}>
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {e.name.trim().split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{e.role}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function EmployeePickerTrigger({ employeeName, onClick }: { employeeName: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" onClick={onClick} className="h-10 w-full flex-1 justify-start font-normal">
      <Briefcase className="size-4" /> {employeeName || "Select employee…"}
    </Button>
  );
}
