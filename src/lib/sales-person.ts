/**
 * Who a sale is credited to (Targets, scoreboard, incentives). Pure — no database.
 *
 * Orders and invoices both carry a `sales_person_id`. When the form names someone (or explicitly
 * says "nobody"), that wins; when it says nothing, the sale falls to the owner of the lead it came
 * from, else to whoever is logged in and recording it — so a sale is only ever left unassigned on
 * purpose, never because nobody filled in a field.
 */
export function defaultSalesPerson(input: {
  /** What the client sent: an employee id, null for "nobody", or undefined when it didn't say. */
  sent: string | null | undefined;
  /** The owner of the lead this sale was created from, if any. */
  leadOwnerId?: string | null;
  /** The logged-in user's linked employee, if they have one. */
  userEmployeeId?: string | null;
}): string | null {
  if (input.sent !== undefined) return input.sent;
  return input.leadOwnerId || input.userEmployeeId || null;
}

/**
 * Who an order counts for in Targets. The order's own sales person wins; an order saved before that field
 * existed (or one nobody named) falls back to the owner of the lead it came from, as it always did.
 */
export function orderCreditedTo(order: { salesPersonId?: string | null; leadOwnerId?: string | null }): string | null {
  return order.salesPersonId || order.leadOwnerId || null;
}
