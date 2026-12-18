-- The Nov 2026 forensic audit flagged this as "a policy question, not a clear bug": no code path
-- writes a negative/refund entry anywhere a cash drawer's expected total is computed, so a cash
-- refund given at the register for a return isn't reflected in that register's reconciliation —
-- confirmed with the shop owner that cash refunds do happen (not store-credit-only, which is what
-- the POS return flow's own copy — "the credit note is the customer's refund value to apply
-- against it" — assumed). This closes that gap: a credit note can now be tagged as a cash
-- refund against a specific register session, and that session's expected_cash accounts for it.
ALTER TABLE sales_credit_notes
  ADD COLUMN IF NOT EXISTS refund_method TEXT NOT NULL DEFAULT 'store_credit' CHECK (refund_method IN ('store_credit', 'cash')),
  ADD COLUMN IF NOT EXISTS pos_session_id UUID REFERENCES pos_sessions(id);

CREATE INDEX IF NOT EXISTS idx_sales_credit_notes_pos_session ON sales_credit_notes (pos_session_id) WHERE pos_session_id IS NOT NULL;

-- Postgres identifies a function by name + parameter list, not name alone — CREATE OR REPLACE
-- with two extra parameters below creates a second overload rather than replacing the existing
-- 10-arg one, leaving both callable and the RPC call ambiguous depending on exactly which named
-- arguments a given caller happens to pass. Drop every prior signature of this function first so
-- there is only ever one. Covers both the original 10-arg version and
-- fix_credit_note_amount_validation.sql's own 10-arg version (identical signature to the
-- original — that migration only changed the function body) — whichever of those two, or
-- neither, already ran on a given project, this still leaves exactly the one 12-arg version below.
DROP FUNCTION IF EXISTS record_sales_credit_note(UUID, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, TEXT, TEXT, TEXT);

-- Same validation/insert logic as before, plus: a cash refund must be tied to a still-open
-- register session (the only state in which "cash leaves this specific drawer" makes sense —
-- an already-closed session's expected_cash is frozen and would silently stop matching its own
-- stored figure if credited against after the fact).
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
  p_created_by      TEXT,
  p_refund_method   TEXT DEFAULT 'store_credit',
  p_pos_session_id  UUID DEFAULT NULL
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
  v_session_status TEXT;
BEGIN
  IF p_refund_method NOT IN ('store_credit', 'cash') THEN
    RAISE EXCEPTION 'Invalid refund method: %', p_refund_method;
  END IF;

  IF p_refund_method = 'cash' THEN
    IF p_pos_session_id IS NULL THEN
      RAISE EXCEPTION 'A cash refund needs an open register session to take it from';
    END IF;
    SELECT status INTO v_session_status FROM pos_sessions WHERE id = p_pos_session_id;
    IF v_session_status IS DISTINCT FROM 'open' THEN
      RAISE EXCEPTION 'That register session is not open — cash refunds can only be recorded against the currently open session';
    END IF;
  END IF;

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
    -- ₹ minus whatever earlier credit notes on this invoice already credited against it).
    v_max_amount_for_product := v_invoiced_amount - v_already_credited_amount;

    IF v_amount > v_max_amount_for_product + 0.01 THEN
      RAISE EXCEPTION 'Credit amount of %s for product %s exceeds its actual invoiced value — only %s of credit remains for this product', v_amount, v_product_id, GREATEST(0, v_max_amount_for_product);
    END IF;
  END LOOP;

  INSERT INTO sales_credit_notes (credit_number, invoice_id, customer_mobile, date, items, total, reason, notes, created_by, refund_method, pos_session_id)
  VALUES (p_credit_number, p_invoice_id, p_customer_mobile, p_date::DATE, p_items, p_total, p_reason, p_notes, p_created_by, p_refund_method, p_pos_session_id)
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
