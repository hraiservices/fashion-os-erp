"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceForm } from "@/components/sales/invoice-form";

function NewInvoiceContent() {
  const searchParams = useSearchParams();
  const quoteId = searchParams.get("quoteId") || undefined;
  const cloneId = searchParams.get("cloneId") || undefined;
  const mobile = searchParams.get("mobile") || undefined;
  const leadId = searchParams.get("leadId") || undefined;
  const orderId = searchParams.get("orderId") || undefined;
  return <InvoiceForm prefillQuoteId={quoteId} prefillCloneId={cloneId} prefillMobile={mobile} prefillLeadId={leadId} prefillOrderId={orderId} />;
}

export default function NewInvoicePage() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 sm:p-6">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <NewInvoiceContent />
      </Suspense>
    </div>
  );
}
