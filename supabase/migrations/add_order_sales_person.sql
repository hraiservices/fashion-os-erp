-- Sales person on stitching orders.
--
-- Invoices have carried sales_person_id since the Targets module (add_targets_module.sql), but a
-- stitching order was only ever credited to a person indirectly — through the lead it was created
-- from. A walk-in order, a repeat customer's order or one entered by staff with no lead behind it
-- was credited to nobody, so every per-person sales target, the scoreboard and incentives
-- under-counted whoever actually made the sale.
--
-- This gives an order its own sales person, the same way an invoice has one. It is nullable and
-- ON DELETE SET NULL (removing an employee must never delete or block an order). Safe to run more
-- than once.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS sales_person_id UUID REFERENCES employees(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_sales_person ON orders (sales_person_id) WHERE sales_person_id IS NOT NULL;

-- Carry over the credit orders already had: an order made from a lead was credited to that lead's
-- owner, so that owner becomes its sales person. Nothing else is guessed — orders with no lead stay
-- unassigned until someone picks a person — and nothing already set is overwritten.
UPDATE orders o
SET sales_person_id = l.assigned_employee_id
FROM leads l
WHERE o.lead_id = l.id
  AND o.sales_person_id IS NULL
  AND l.assigned_employee_id IS NOT NULL;
