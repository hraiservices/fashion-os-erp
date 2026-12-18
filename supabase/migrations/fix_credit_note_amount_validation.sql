-- Closes a gap the Nov 2026 forensic audit flagged but couldn't confirm without reading the RPC
-- body (01_MODULE_BY_MODULE_AUDIT.md, "Sales — Credit Notes"): record_sales_credit_note()
-- validates (1) the credit note's total doesn't exceed the invoice's remaining creditable
-- balance, and (2) the *quantity* returned for each product doesn't exceed what was actually
-- invoiced — but never checks that a line's `amount` is consistent with what that product
-- actually sold for. A client could submit qty: 1 of a product that sold for ₹500 with
-- amount: 49,999 and, as long as the invoice had that much creditable balance left and the
-- product's invoiced quantity allowed returning 1 unit, both existing checks pass — minting a
-- credit worth far more than the returned item.
--
-- Fix: for each returned product, cap the credit line's amount to what's actually left to
-- credit for that product — its total invoiced ₹ (summed across every invoice line for that
-- productId, same aggregation the quantity check already does) minus whatever ₹ earlier credit
-- notes on this invoice already credited against it. Same shape as the existing quantity cap,
-- just in ₹ instead of units.
CREATE OR REPLACE FUNCTION record_sales_credit_note(
  p_invoice_id      UUID,
  p_invoice_number  TEXT,
  p_credit_number   TEXT,
  p_customer_mobile TEXT,
  p_date            TEXT,
  p_items           JSONB,
  p_total           NUMERIC,
  p_reason          TEXT,
  p_notes           TEXT,
  p_created_by      TEXT
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_invoice_total NUMERIC;
  v_invoice_items JSONB;
  v_credited_so_far NUMERIC;
  v_max_allowed NUMERIC;
  v_credit_id UUID;
  v_item JSONB;
  v_product_id TEXT;
  v_qty NUMERIC;
  v_amount NUMERIC;
  v_invoiced_qty NUMERIC;
  v_already_credited_qty NUMERIC;
  v_invoiced_amount NUMERIC;
  v_already_credited_amount NUMERIC;
  v_max_amount_for_product NUMERIC;
BEGIN
  -- Locks the invoice row for the rest of this transaction — a concurrent call for the SAME
  -- invoice blocks here until this one commits or rolls back, which is what actually closes
  -- the race (the aggregate/per-line checks below are only safe because of this lock).
  SELECT total, items INTO v_invoice_total, v_invoice_items
  FROM sales_invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found: %', p_invoice_id;
  END IF;

  SELECT COALESCE(SUM(total), 0) INTO v_credited_so_far FROM sales_credit_notes WHERE invoice_id = p_invoice_id;
  v_max_allowed := v_invoice_total - v_credited_so_far;

  IF p_total > v_max_allowed + 0.01 THEN
    RAISE EXCEPTION 'Credit note of %s exceeds the creditable balance of %s (invoice %s minus %s already credited)', p_total, v_max_allowed, v_invoice_total, v_credited_so_far;
  END IF;

  -- Per-product quantity AND ₹ cap: a returned line can't exceed (qty/₹ actually invoiced for
  -- that product) minus (qty/₹ already credited for it across all prior credit notes on this
  -- invoice).
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := v_item->>'productId';
    IF v_product_id IS NULL THEN CONTINUE; END IF;
    v_qty := COALESCE((v_item->>'qty')::numeric, 0);
    v_amount := COALESCE((v_item->>'amount')::numeric, 0);

    SELECT COALESCE(SUM((i->>'qty')::numeric), 0), COALESCE(SUM((i->>'amount')::numeric), 0)
    INTO v_invoiced_qty, v_invoiced_amount
    FROM jsonb_array_elements(COALESCE(v_invoice_items, '[]'::jsonb)) i
    WHERE i->>'productId' = v_product_id;

    SELECT COALESCE(SUM((ci->>'qty')::numeric), 0), COALESCE(SUM((ci->>'amount')::numeric), 0)
    INTO v_already_credited_qty, v_already_credited_amount
    FROM sales_credit_notes cn, jsonb_array_elements(cn.items) ci
    WHERE cn.invoice_id = p_invoice_id AND ci->>'productId' = v_product_id;

    IF v_qty > (v_invoiced_qty - v_already_credited_qty) + 0.001 THEN
      RAISE EXCEPTION 'Cannot return %s of product %s — only %s remain un-returned', v_qty, v_product_id, GREATEST(0, v_invoiced_qty - v_already_credited_qty);
    END IF;

    -- Same shape as the quantity cap above, just in ₹ instead of units: this line's claimed
    -- amount can't exceed what's actually left to credit for this product (its total invoiced
    -- ₹ minus whatever earlier credit notes on this invoice already credited against it) — the
    -- one check this function was missing, which is what let an inflated amount through
    -- regardless of how small a quantity it was attached to.
    v_max_amount_for_product := v_invoiced_amount - v_already_credited_amount;

    IF v_amount > v_max_amount_for_product + 0.01 THEN
      RAISE EXCEPTION 'Credit amount of %s for product %s exceeds its actual invoiced value — only %s of credit remains for this product', v_amount, v_product_id, GREATEST(0, v_max_amount_for_product);
    END IF;
  END LOOP;

  INSERT INTO sales_credit_notes (credit_number, invoice_id, customer_mobile, date, items, total, reason, notes, created_by)
  VALUES (p_credit_number, p_invoice_id, p_customer_mobile, p_date::DATE, p_items, p_total, p_reason, p_notes, p_created_by)
  RETURNING id INTO v_credit_id;

  -- Restock the returned quantities in the same transaction as the credit note itself — no
  -- more separate compensating-delete-on-failure needed, this either all commits or all rolls
  -- back together.
  INSERT INTO inventory_ledger (item_type, item_id, movement, ref_type, ref_id, note, created_by)
  SELECT 'product', (i->>'productId')::uuid, COALESCE((i->>'qty')::numeric, 0), 'sale_return', v_credit_id,
         'Return against invoice ' || p_invoice_number, p_created_by
  FROM jsonb_array_elements(p_items) i
  WHERE i->>'productId' IS NOT NULL AND COALESCE((i->>'qty')::numeric, 0) > 0;

  RETURN v_credit_id;
END;
$$;
