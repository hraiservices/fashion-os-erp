// Hand-authored from schema_v16_complete.sql (8 tables). Keep in sync with that file.
// If the Supabase CLI is later authenticated against this project, prefer regenerating via:
//   supabase gen types typescript --project-id opdtlnxtolnmuxawayhn > src/lib/supabase/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      signup_requests: {
        Row: {
          id: string;
          name: string;
          shop_name: string;
          email: string;
          phone: string | null;
          note: string | null;
          status: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["signup_requests"]["Row"]> & {
          name: string;
          shop_name: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["signup_requests"]["Row"]>;
        Relationships: [];
      };
      sales_targets: {
        Row: {
          id: string;
          title: string;
          metric: string;
          target_value: number;
          start_date: string;
          end_date: string;
          scope: string;
          assignee_ids: string[];
          product_ids: string[];
          garment_types: string[];
          status_override: string | null;
          notes: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["sales_targets"]["Row"]> & {
          title: string;
          metric: string;
          target_value: number;
          start_date: string;
          end_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["sales_targets"]["Row"]>;
        Relationships: [];
      };
      leads: {
        Row: {
          id: string;
          name: string;
          mobile: string;
          customer_id: string | null;
          source: string;
          product_interest: string;
          expected_value: number;
          stage: string;
          likely_to_close: boolean;
          assigned_employee_id: string | null;
          lost_reason: string;
          won_value: number;
          notes: string;
          won_at: string | null;
          lost_at: string | null;
          order_id: string | null;
          invoice_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          // add_lead_details.sql — optional here because a shop may not have run that migration yet.
          needed_by?: string | null;
          budget_min?: number;
          budget_max?: number;
          measurements?: string;
          outfit_type?: string;
          pieces?: number;
          referred_by?: string;
          /** add_lead_first_response.sql — optional until that migration is run. */
          first_response_at?: string | null;
          /** add_lead_type.sql — optional until that migration is run. */
          lead_type?: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["leads"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["leads"]["Row"]>;
        Relationships: [];
      };
      lead_activities: {
        Row: {
          id: string;
          lead_id: string;
          kind: string;
          body: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["lead_activities"]["Row"]> & {
          lead_id: string;
          kind: string;
        };
        Update: Partial<Database["public"]["Tables"]["lead_activities"]["Row"]>;
        Relationships: [];
      };
      lead_attachments: {
        Row: {
          id: string;
          lead_id: string;
          kind: string;
          name: string;
          path: string;
          content_type: string;
          size_bytes: number;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["lead_attachments"]["Row"]> & {
          lead_id: string;
          path: string;
        };
        Update: Partial<Database["public"]["Tables"]["lead_attachments"]["Row"]>;
        Relationships: [];
      };
      work_projects: {
        Row: {
          id: string;
          name: string;
          description: string;
          owner_id: string | null;
          start_date: string | null;
          end_date: string | null;
          status: string;
          target_id: string | null;
          project_no: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["work_projects"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["work_projects"]["Row"]>;
        Relationships: [];
      };
      work_tasks: {
        Row: {
          id: string;
          title: string;
          description: string;
          project_id: string | null;
          parent_task_id: string | null;
          group_name: string;
          assignee_id: string | null;
          priority: string;
          status: string;
          start_date: string | null;
          due_date: string | null;
          completed_at: string | null;
          checklist: Json;
          link_type: string | null;
          link_id: string | null;
          task_no: number;
          task_list_id: string | null;
          phase_id: string | null;
          tags: string[];
          duration_hours: number | null;
          completion_pct: number;
          reminder: string;
          /** add_task_repeat.sql — optional until that migration is run. */
          repeat_rule?: string;
          repeat_mode?: string;
          /** The due date a reminder was last sent for (see the task-reminders cron); null = not sent. */
          reminder_sent_for: string | null;
          depends_on: string[];
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["work_tasks"]["Row"]> & {
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["work_tasks"]["Row"]>;
        Relationships: [];
      };
      planner_entries: {
        Row: {
          id: string;
          owner_id: string;
          entry_date: string;
          kind: string;
          text: string;
          done: boolean;
          reminder_at: string | null;
          reminder_sent_for: string | null;
          link_type: string | null;
          link_id: string | null;
          link_label: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["planner_entries"]["Row"]> & { owner_id: string; entry_date: string; text: string };
        Update: Partial<Database["public"]["Tables"]["planner_entries"]["Row"]>;
        Relationships: [];
      };
      work_task_lists: {
        Row: { id: string; project_id: string; name: string; sort_order: number; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["work_task_lists"]["Row"]> & { project_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["work_task_lists"]["Row"]>;
        Relationships: [];
      };
      work_phases: {
        Row: { id: string; project_id: string; name: string; start_date: string | null; end_date: string | null; status: string; sort_order: number; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["work_phases"]["Row"]> & { project_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["work_phases"]["Row"]>;
        Relationships: [];
      };
      work_project_members: {
        Row: { project_id: string; employee_id: string; added_at: string };
        Insert: Partial<Database["public"]["Tables"]["work_project_members"]["Row"]> & { project_id: string; employee_id: string };
        Update: Partial<Database["public"]["Tables"]["work_project_members"]["Row"]>;
        Relationships: [];
      };
      work_task_events: {
        Row: { id: string; project_id: string | null; task_id: string | null; kind: string; body: string; created_by: string | null; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["work_task_events"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["work_task_events"]["Row"]>;
        Relationships: [];
      };
      work_documents: {
        Row: {
          id: string;
          project_id: string | null;
          task_id: string | null;
          name: string;
          url: string | null;
          /** add_task_document_uploads.sql — set for an uploaded file instead of a pasted link. */
          path?: string | null;
          content_type?: string | null;
          size_bytes?: number | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["work_documents"]["Row"]> & { name: string };
        Update: Partial<Database["public"]["Tables"]["work_documents"]["Row"]>;
        Relationships: [];
      };
      work_time_logs: {
        Row: { id: string; task_id: string | null; project_id: string | null; employee_id: string | null; log_date: string; hours: number; note: string; created_by: string | null; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["work_time_logs"]["Row"]> & { log_date: string; hours: number };
        Update: Partial<Database["public"]["Tables"]["work_time_logs"]["Row"]>;
        Relationships: [];
      };
      day_book_cash_adjustments: {
        Row: {
          id: string;
          adj_date: string;
          kind: string;
          amount: number;
          reason: string;
          note: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["day_book_cash_adjustments"]["Row"]> & {
          adj_date: string;
          kind: string;
          amount: number;
        };
        Update: Partial<Database["public"]["Tables"]["day_book_cash_adjustments"]["Row"]>;
        Relationships: [];
      };
      day_book_closings: {
        Row: {
          close_date: string;
          opening_cash: number;
          expected_cash: number;
          counted_cash: number;
          variance: number;
          note: string;
          closed_by: string | null;
          closed_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["day_book_closings"]["Row"]> & {
          close_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["day_book_closings"]["Row"]>;
        Relationships: [];
      };
      tailor_worksheet_snapshots: {
        Row: {
          id: string;
          snapshot_date: string;
          tailor_id: string;
          pending_keys: Json;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["tailor_worksheet_snapshots"]["Row"]> & {
          snapshot_date: string;
          tailor_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["tailor_worksheet_snapshots"]["Row"]>;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          name: string;
          mobile: string;
          in_date: string;
          delivery_date: string;
          in_time: string | null;
          delivery_time: string | null;
          garments: Json;
          total: number;
          advance: number;
          balance: number;
          tailor: string;
          status: string;
          special: string;
          history: Json;
          measurements: Json;
          images: string[];
          audios: Json;
          videos: Json;
          payments: Json;
          pay_breakdown: Json | null;
          order_type: string;
          booking_source: string;
          fabric_cost: number;
          other_cost: number;
          rework_flag: boolean;
          rework_reason: string;
          rework_flagged_by: string | null;
          rework_flagged_at: string | null;
          rework_count: number;
          ready_at: string | null;
          payables_confirmed_at: string | null;
          payables_confirmed_by: string | null;
          piece_rate_paid_at: string | null;
          paid_by_payroll_run_id: string | null;
          group_id: string | null;
          lead_id: string | null;
          sales_person_id: string | null;
          measurement_profile_id: string | null;
          measurement_profile_name: string | null;
          materials: Json;
          materials_note: string;
          cancelled_at: string | null;
          cancelled_by: string | null;
          cancel_reason: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["orders"]["Row"]> & {
          id: string;
          name: string;
          mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["orders"]["Row"]>;
        Relationships: [];
      };
      order_expenses: {
        Row: {
          id: string;
          order_id: string;
          category: string;
          qty: number | null;
          unit: string | null;
          rate: number | null;
          amount: number;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_expenses"]["Row"]> & {
          order_id: string;
          category: string;
        };
        Update: Partial<Database["public"]["Tables"]["order_expenses"]["Row"]>;
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          name: string;
          mobile: string;
          email: string | null;
          dob: string | null;
          anniversary: string | null;
          address: string | null;
          measurements: Json;
          notes: string;
          loyalty_points: number;
          total_points_earned: number;
          loyalty_history: Json;
          payment_terms: string;
          price_list_id: string | null;
          tags: string[];
          gstin: string;
          whatsapp_opt_out: boolean;
          share_token: string;
          measurement_profiles: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["customers"]["Row"]> & {
          id: string;
          name: string;
          mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["customers"]["Row"]>;
        Relationships: [];
      };
      price_lists: {
        Row: {
          id: string;
          name: string;
          notes: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["price_lists"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["price_lists"]["Row"]>;
        Relationships: [];
      };
      price_list_items: {
        Row: {
          id: string;
          price_list_id: string;
          product_id: string;
          price: number;
        };
        Insert: Partial<Database["public"]["Tables"]["price_list_items"]["Row"]> & {
          price_list_id: string;
          product_id: string;
          price: number;
        };
        Update: Partial<Database["public"]["Tables"]["price_list_items"]["Row"]>;
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          date: string;
          category: string;
          description: string;
          amount: number;
          pay_method: string;
          customer_mobile: string | null;
          customer_name: string | null;
          employee_id: string | null;
          reference_number: string | null;
          vendor_name: string | null;
          receipt_path: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["expenses"]["Row"]> & {
          date: string;
          category: string;
          amount: number;
        };
        Update: Partial<Database["public"]["Tables"]["expenses"]["Row"]>;
        Relationships: [];
      };
      app_settings: {
        Row: {
          key: string;
          value: Json;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_settings"]["Row"]> & {
          key: string;
        };
        Update: Partial<Database["public"]["Tables"]["app_settings"]["Row"]>;
        Relationships: [];
      };
      tailor_rate_versions: {
        Row: {
          id: string;
          rates: Json;
          effective_from: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["tailor_rate_versions"]["Row"]> & {
          rates: Json;
          effective_from: string;
        };
        Update: Partial<Database["public"]["Tables"]["tailor_rate_versions"]["Row"]>;
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          email: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]> & {
          email: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      native_push_tokens: {
        Row: {
          id: string;
          email: string;
          token: string;
          platform: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["native_push_tokens"]["Row"]> & {
          email: string;
          token: string;
          platform: string;
        };
        Update: Partial<Database["public"]["Tables"]["native_push_tokens"]["Row"]>;
        Relationships: [];
      };
      billing_events: {
        Row: {
          id: string;
          event_type: string;
          razorpay_payload: Json;
          processed_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["billing_events"]["Row"]> & {
          event_type: string;
          razorpay_payload: Json;
        };
        Update: Partial<Database["public"]["Tables"]["billing_events"]["Row"]>;
        Relationships: [];
      };
      activity_log: {
        Row: {
          id: number;
          user_email: string | null;
          user_name: string | null;
          action: string;
          order_id: string | null;
          details: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["activity_log"]["Row"]> & {
          action: string;
        };
        Update: Partial<Database["public"]["Tables"]["activity_log"]["Row"]>;
        Relationships: [];
      };
      user_roles: {
        Row: {
          email: string;
          role: string;
          phone: string | null;
          custom_permissions: Json;
          linked_employee_id: string | null;
          pin_hash: string | null;
          failed_pin_attempts: number;
          pin_locked_until: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["user_roles"]["Row"]> & {
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_roles"]["Row"]>;
        Relationships: [];
      };
      user_scratch_notes: {
        Row: {
          id: string;
          user_email: string;
          color: string;
          content: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["user_scratch_notes"]["Row"]> & {
          user_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_scratch_notes"]["Row"]>;
        Relationships: [];
      };
      user_mini_sheets: {
        Row: {
          id: string;
          user_email: string;
          name: string;
          cells: Record<string, unknown>;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["user_mini_sheets"]["Row"]> & {
          user_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_mini_sheets"]["Row"]>;
        Relationships: [];
      };
      user_todos: {
        Row: {
          id: string;
          user_email: string;
          text: string;
          done: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["user_todos"]["Row"]> & {
          user_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_todos"]["Row"]>;
        Relationships: [];
      };
      admin_notifications: {
        Row: {
          id: number;
          type: string;
          order_id: string | null;
          employee_id: string | null;
          customer_name: string | null;
          from_stage: string | null;
          to_stage: string | null;
          user_email: string | null;
          user_name: string | null;
          message: string | null;
          read: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["admin_notifications"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["admin_notifications"]["Row"]>;
        Relationships: [];
      };
      product_cost_sheets: {
        Row: {
          id: string;
          cost_sheet_no: string;
          date: string;
          customer_name: string;
          customer_mobile: string;
          product_name: string;
          category: string;
          notes: string;
          status: string;
          total_material_cost: number;
          total_tailor_cost: number;
          total_overhead_cost: number;
          total_expense: number;
          profit_mode: string;
          profit_amount: number;
          profit_percent: number;
          final_price: number;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["product_cost_sheets"]["Row"]> & {
          id: string;
          cost_sheet_no: string;
          product_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["product_cost_sheets"]["Row"]>;
        Relationships: [];
      };
      cost_sheet_items: {
        Row: {
          id: string;
          cost_sheet_id: string;
          expense_name: string;
          quantity: number;
          unit: string;
          rate: number;
          amount: number;
          item_type: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["cost_sheet_items"]["Row"]> & {
          id: string;
          cost_sheet_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["cost_sheet_items"]["Row"]>;
        Relationships: [];
      };
      units_of_measure: {
        Row: {
          id: string;
          name: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["units_of_measure"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["units_of_measure"]["Row"]>;
        Relationships: [];
      };
      raw_materials: {
        Row: {
          id: string;
          name: string;
          unit_id: string;
          cost_per_unit: number;
          category: string;
          low_stock_alert: number;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["raw_materials"]["Row"]> & {
          name: string;
          unit_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["raw_materials"]["Row"]>;
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          name: string;
          sku: string;
          category: string;
          selling_price: number;
          cost_price: number;
          tax_rate: number;
          low_stock_alert: number;
          notes: string;
          barcode: string | null;
          size: string | null;
          color: string | null;
          fabric: string | null;
          pattern: string | null;
          occasion: string | null;
          brand: string | null;
          image_data_url: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["products"]["Row"]> & {
          name: string;
          sku: string;
        };
        Update: Partial<Database["public"]["Tables"]["products"]["Row"]>;
        Relationships: [];
      };
      document_number_sequences: {
        Row: {
          doc_type: string;
          period_key: string;
          last_number: number;
        };
        Insert: Partial<Database["public"]["Tables"]["document_number_sequences"]["Row"]> & {
          doc_type: string;
          period_key: string;
        };
        Update: Partial<Database["public"]["Tables"]["document_number_sequences"]["Row"]>;
        Relationships: [];
      };
      customer_recommendations: {
        Row: {
          id: string;
          customer_mobile: string;
          customer_name: string;
          product_id: string;
          product_name: string;
          score: number;
          channel: string;
          message: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["customer_recommendations"]["Row"]> & {
          customer_mobile: string;
          product_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["customer_recommendations"]["Row"]>;
        Relationships: [];
      };
      bill_of_materials: {
        Row: {
          id: string;
          product_id: string;
          raw_material_id: string;
          qty_required: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["bill_of_materials"]["Row"]> & {
          product_id: string;
          raw_material_id: string;
          qty_required: number;
        };
        Update: Partial<Database["public"]["Tables"]["bill_of_materials"]["Row"]>;
        Relationships: [];
      };
      whatsapp_inbound_dedup: {
        Row: {
          wa_message_id: string;
          received_at: string;
        };
        Insert: { wa_message_id: string; received_at?: string };
        Update: Partial<Database["public"]["Tables"]["whatsapp_inbound_dedup"]["Row"]>;
        Relationships: [];
      };
      whatsapp_message_log: {
        Row: {
          id: string;
          message_type: string;
          to_mobile: string;
          wa_message_id: string | null;
          status: string;
          error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["whatsapp_message_log"]["Row"]> & {
          message_type: string;
          to_mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_message_log"]["Row"]>;
        Relationships: [];
      };
      inventory_ledger: {
        Row: {
          id: string;
          item_type: string;
          item_id: string;
          movement: number;
          ref_type: string;
          ref_id: string | null;
          note: string;
          created_by: string | null;
          warehouse_id: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["inventory_ledger"]["Row"]> & {
          item_type: string;
          item_id: string;
          movement: number;
          ref_type: string;
        };
        Update: Partial<Database["public"]["Tables"]["inventory_ledger"]["Row"]>;
        Relationships: [];
      };
      warehouses: {
        Row: {
          id: string;
          name: string;
          address: string;
          is_default: boolean;
          active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["warehouses"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["warehouses"]["Row"]>;
        Relationships: [];
      };
      vendors: {
        Row: {
          id: string;
          name: string;
          mobile: string;
          email: string;
          gstin: string;
          state: string;
          address: string;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["vendors"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["vendors"]["Row"]>;
        Relationships: [];
      };
      purchase_orders: {
        Row: {
          id: string;
          po_number: string;
          vendor_id: string;
          date: string;
          status: string;
          items: Json;
          total: number;
          shipping_charges: number;
          other_charges: number;
          notes: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["purchase_orders"]["Row"]> & {
          po_number: string;
          vendor_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["purchase_orders"]["Row"]>;
        Relationships: [];
      };
      purchase_bills: {
        Row: {
          id: string;
          bill_number: string;
          vendor_id: string;
          po_id: string | null;
          bill_date: string;
          due_date: string | null;
          items: Json;
          taxable_amount: number;
          gst_type: string;
          tax_rate: number;
          cgst: number;
          sgst: number;
          igst: number;
          total: number;
          shipping_charges: number;
          other_charges: number;
          notes: string;
          reference_number: string;
          freight_taxable: boolean;
          scan_path: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["purchase_bills"]["Row"]> & {
          bill_number: string;
          vendor_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["purchase_bills"]["Row"]>;
        Relationships: [];
      };
      vendor_payments: {
        Row: {
          id: string;
          bill_id: string;
          vendor_id: string;
          amount: number;
          method: string;
          date: string;
          note: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["vendor_payments"]["Row"]> & {
          bill_id: string;
          vendor_id: string;
          amount: number;
        };
        Update: Partial<Database["public"]["Tables"]["vendor_payments"]["Row"]>;
        Relationships: [];
      };
      vendor_credits: {
        Row: {
          id: string;
          credit_number: string;
          vendor_id: string;
          bill_id: string | null;
          date: string;
          items: Json;
          total: number;
          reason: string;
          notes: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["vendor_credits"]["Row"]> & {
          credit_number: string;
          vendor_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["vendor_credits"]["Row"]>;
        Relationships: [];
      };
      user_dashboard_layout: {
        Row: {
          email: string;
          widgets: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["user_dashboard_layout"]["Row"]> & {
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_dashboard_layout"]["Row"]>;
        Relationships: [];
      };
      sales_quotations: {
        Row: {
          id: string;
          quote_number: string;
          customer_mobile: string;
          customer_name: string;
          date: string;
          valid_until: string | null;
          status: string;
          items: Json;
          taxable_amount: number;
          gst_type: string;
          tax_rate: number;
          cgst: number;
          sgst: number;
          igst: number;
          total: number;
          notes: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["sales_quotations"]["Row"]> & {
          quote_number: string;
          customer_mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["sales_quotations"]["Row"]>;
        Relationships: [];
      };
      sales_invoices: {
        Row: {
          id: string;
          invoice_number: string;
          customer_mobile: string;
          customer_name: string;
          quote_id: string | null;
          invoice_date: string;
          due_date: string | null;
          items: Json;
          subject: string;
          shipping_charges: number;
          discount_type: string;
          discount_value: number;
          taxable_amount: number;
          gst_type: string;
          tax_rate: number;
          cgst: number;
          sgst: number;
          igst: number;
          round_off: number;
          total: number;
          doc_status: string;
          terms: string;
          notes: string;
          share_token: string;
          viewed_at: string | null;
          sales_person_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          idempotency_key: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["sales_invoices"]["Row"]> & {
          invoice_number: string;
          customer_mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["sales_invoices"]["Row"]>;
        Relationships: [];
      };
      sales_payments: {
        Row: {
          id: string;
          invoice_id: string;
          customer_mobile: string;
          amount: number;
          method: string;
          date: string;
          note: string;
          created_by: string | null;
          pos_session_id: string | null;
          created_at: string;
          account_id: string | null;
          reference: string;
        };
        Insert: Partial<Database["public"]["Tables"]["sales_payments"]["Row"]> & {
          invoice_id: string;
          customer_mobile: string;
          amount: number;
        };
        Update: Partial<Database["public"]["Tables"]["sales_payments"]["Row"]>;
        Relationships: [];
      };
      order_payments: {
        Row: {
          id: string;
          order_id: string;
          amount: number;
          pt_discount: number;
          pts_redeemed: number;
          method: string;
          note: string;
          created_by: string | null;
          created_at: string;
          account_id: string | null;
          reference: string;
          discount: number;
        };
        Insert: Partial<Database["public"]["Tables"]["order_payments"]["Row"]> & {
          order_id: string;
          amount: number;
        };
        Update: Partial<Database["public"]["Tables"]["order_payments"]["Row"]>;
        Relationships: [];
      };
      payment_accounts: {
        Row: {
          id: string;
          name: string;
          type: "cash" | "bank";
          is_default: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["payment_accounts"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["payment_accounts"]["Row"]>;
        Relationships: [];
      };
      customer_credit_balances: {
        Row: {
          customer_mobile: string;
          balance: number;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["customer_credit_balances"]["Row"]> & {
          customer_mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["customer_credit_balances"]["Row"]>;
        Relationships: [];
      };
      customer_credit_ledger: {
        Row: {
          id: string;
          customer_mobile: string;
          amount: number;
          entry_type: "issued" | "redeemed";
          note: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["customer_credit_ledger"]["Row"]> & {
          customer_mobile: string;
          amount: number;
          entry_type: "issued" | "redeemed";
        };
        Update: Partial<Database["public"]["Tables"]["customer_credit_ledger"]["Row"]>;
        Relationships: [];
      };
      notification_reads: {
        Row: {
          notification_id: number;
          user_email: string;
          read_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["notification_reads"]["Row"]> & {
          notification_id: number;
          user_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["notification_reads"]["Row"]>;
        Relationships: [];
      };
      notification_mutes: {
        Row: {
          user_email: string;
          category: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["notification_mutes"]["Row"]> & {
          user_email: string;
          category: string;
        };
        Update: Partial<Database["public"]["Tables"]["notification_mutes"]["Row"]>;
        Relationships: [];
      };
      vendor_credit_balances: {
        Row: {
          vendor_id: string;
          balance: number;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["vendor_credit_balances"]["Row"]> & {
          vendor_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["vendor_credit_balances"]["Row"]>;
        Relationships: [];
      };
      vendor_credit_ledger: {
        Row: {
          id: string;
          vendor_id: string;
          amount: number;
          entry_type: "issued" | "redeemed";
          note: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["vendor_credit_ledger"]["Row"]> & {
          vendor_id: string;
          amount: number;
          entry_type: "issued" | "redeemed";
        };
        Update: Partial<Database["public"]["Tables"]["vendor_credit_ledger"]["Row"]>;
        Relationships: [];
      };
      pos_sessions: {
        Row: {
          id: string;
          opened_by: string | null;
          opened_at: string;
          opening_cash: number;
          closed_at: string | null;
          closing_cash: number | null;
          expected_cash: number | null;
          status: string;
          notes: string;
        };
        Insert: Partial<Database["public"]["Tables"]["pos_sessions"]["Row"]> & {
          id?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pos_sessions"]["Row"]>;
        Relationships: [];
      };
      sales_credit_notes: {
        Row: {
          id: string;
          credit_number: string;
          invoice_id: string;
          customer_mobile: string;
          date: string;
          items: Json;
          total: number;
          reason: string;
          notes: string;
          created_by: string | null;
          created_at: string;
          // add_credit_note_cash_refund.sql — not yet regenerated from a live schema (migrations
          // here are applied by hand), hand-added to match the added columns.
          refund_method: string;
          pos_session_id: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["sales_credit_notes"]["Row"]> & {
          credit_number: string;
          invoice_id: string;
          customer_mobile: string;
        };
        Update: Partial<Database["public"]["Tables"]["sales_credit_notes"]["Row"]>;
        Relationships: [];
      };
      recurring_invoice_profiles: {
        Row: {
          id: string;
          name: string;
          customer_mobile: string;
          customer_name: string;
          items: Json;
          subject: string;
          shipping_charges: number;
          discount_type: string;
          discount_value: number;
          gst_type: string;
          tax_rate: number;
          terms: string;
          notes: string;
          frequency: string;
          next_run_date: string;
          end_type: string;
          end_date: string | null;
          end_after_count: number | null;
          occurrences_generated: number;
          active: boolean;
          last_generated_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["recurring_invoice_profiles"]["Row"]> & {
          name: string;
          customer_mobile: string;
          next_run_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["recurring_invoice_profiles"]["Row"]>;
        Relationships: [];
      };
      work_orders: {
        Row: {
          id: string;
          wo_number: string;
          product_id: string;
          product_name: string;
          qty_to_produce: number;
          tailor: string;
          start_date: string;
          due_date: string | null;
          status: string;
          materials: Json;
          labor_cost_per_piece: number;
          material_cost: number | null;
          wastage_cost: number | null;
          labor_cost: number | null;
          total_cost: number | null;
          cost_per_unit: number | null;
          notes: string;
          completed_at: string | null;
          labor_payable_confirmed_at: string | null;
          labor_payable_confirmed_by: string | null;
          piece_rate_paid_at: string | null;
          paid_by_payroll_run_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["work_orders"]["Row"]> & {
          wo_number: string;
          product_id: string;
          qty_to_produce: number;
        };
        Update: Partial<Database["public"]["Tables"]["work_orders"]["Row"]>;
        Relationships: [];
      };
      employees: {
        Row: {
          id: string;
          name: string;
          mobile: string;
          role: string;
          employment_type: string;
          commission_type: string;
          commission_rate: number;
          active: boolean;
          joined_date: string | null;
          notes: string;
          salary_type: string;
          salary_rate: number;
          piece_rate_eligible: boolean;
          pin_hash: string | null;
          location_id: string | null;
          failed_pin_attempts: number;
          pin_locked_until: string | null;
          manager_id: string | null;
          photo_url: string | null;
          aadhaar_number: string | null;
          aadhaar_image_path: string | null;
          pan_number: string | null;
          pan_image_path: string | null;
          offer_letter_path: string | null;
          relieving_letter_path: string | null;
          resignation_letter_path: string | null;
          experience_letter_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["employees"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["employees"]["Row"]>;
        Relationships: [];
      };
      employee_documents: {
        Row: {
          id: string;
          employee_id: string;
          category: string;
          label: string;
          storage_path: string;
          uploaded_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["employee_documents"]["Row"]> & {
          employee_id: string;
          category: string;
          storage_path: string;
        };
        Update: Partial<Database["public"]["Tables"]["employee_documents"]["Row"]>;
        Relationships: [];
      };
      login_events: {
        Row: {
          id: string;
          occurred_at: string;
          login_type: string;
          method: string;
          email: string | null;
          employee_id: string | null;
          display_name: string;
          role: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["login_events"]["Row"]> & {
          login_type: string;
          method: string;
          display_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["login_events"]["Row"]>;
        Relationships: [];
      };
      user_presence: {
        Row: {
          subject_key: string;
          login_type: string;
          method: string;
          email: string | null;
          employee_id: string | null;
          display_name: string;
          role: string | null;
          last_seen: string;
        };
        Insert: Partial<Database["public"]["Tables"]["user_presence"]["Row"]> & {
          subject_key: string;
          login_type: string;
          method: string;
          display_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_presence"]["Row"]>;
        Relationships: [];
      };
      whatsapp_gallery_links: {
        Row: {
          id: string;
          token: string;
          title: string | null;
          image_paths: string[];
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["whatsapp_gallery_links"]["Row"]> & {
          token: string;
          image_paths: string[];
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_gallery_links"]["Row"]>;
        Relationships: [];
      };
      shop_locations: {
        Row: {
          id: string;
          name: string;
          address: string;
          latitude: number;
          longitude: number;
          geofence_radius_m: number;
          active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["shop_locations"]["Row"]> & {
          name: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<Database["public"]["Tables"]["shop_locations"]["Row"]>;
        Relationships: [];
      };
      employee_advances: {
        Row: {
          id: string;
          employee_id: string;
          date: string;
          amount: number;
          note: string;
          pay_method: string;
          payslip_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["employee_advances"]["Row"]> & {
          employee_id: string;
          amount: number;
        };
        Update: Partial<Database["public"]["Tables"]["employee_advances"]["Row"]>;
        Relationships: [];
      };
      payroll_runs: {
        Row: {
          id: string;
          period_start: string;
          period_end: string;
          status: string;
          created_by: string | null;
          created_at: string;
          finalized_at: string | null;
          notes: string;
        };
        Insert: Partial<Database["public"]["Tables"]["payroll_runs"]["Row"]> & {
          period_start: string;
          period_end: string;
        };
        Update: Partial<Database["public"]["Tables"]["payroll_runs"]["Row"]>;
        Relationships: [];
      };
      payslips: {
        Row: {
          id: string;
          payroll_run_id: string;
          employee_id: string;
          present_days: number;
          absent_days: number;
          half_days: number;
          leave_days: number;
          gross_pay: number;
          piece_rate_pay: number;
          deductions: number;
          net_pay: number;
          hours_worked: number;
          overtime_hours: number;
          overtime_pay: number;
          status: string;
          paid_at: string | null;
          notes: string;
          adjustment_amount: number;
        };
        Insert: Partial<Database["public"]["Tables"]["payslips"]["Row"]> & {
          payroll_run_id: string;
          employee_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["payslips"]["Row"]>;
        Relationships: [];
      };
      leave_types: {
        Row: {
          id: string;
          name: string;
          annual_days: number;
          paid: boolean;
          carry_forward: boolean;
          max_carry_forward_days: number | null;
          active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_types"]["Row"]> & {
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["leave_types"]["Row"]>;
        Relationships: [];
      };
      holidays: {
        Row: {
          id: string;
          name: string;
          date: string;
          active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["holidays"]["Row"]> & {
          name: string;
          date: string;
        };
        Update: Partial<Database["public"]["Tables"]["holidays"]["Row"]>;
        Relationships: [];
      };
      leave_balances: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          year: number;
          allocated_days: number;
          carried_forward_days: number;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_balances"]["Row"]> & {
          employee_id: string;
          leave_type_id: string;
          year: number;
        };
        Update: Partial<Database["public"]["Tables"]["leave_balances"]["Row"]>;
        Relationships: [];
      };
      leave_balance_adjustments: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          year: number;
          days: number;
          reason: string;
          created_by: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_balance_adjustments"]["Row"]> & {
          employee_id: string;
          leave_type_id: string;
          year: number;
          days: number;
          reason: string;
          created_by: string;
        };
        Update: Partial<Database["public"]["Tables"]["leave_balance_adjustments"]["Row"]>;
        Relationships: [];
      };
      leave_requests: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          from_date: string;
          to_date: string;
          half_day: boolean;
          days: number;
          reason: string;
          status: string;
          requested_by: string;
          requested_at: string;
          decided_by: string | null;
          decided_at: string | null;
          rejection_reason: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["leave_requests"]["Row"]> & {
          employee_id: string;
          leave_type_id: string;
          from_date: string;
          to_date: string;
          days: number;
        };
        Update: Partial<Database["public"]["Tables"]["leave_requests"]["Row"]>;
        Relationships: [];
      };
      referral_coupons: {
        Row: {
          id: string;
          code: string;
          referrer_mobile: string;
          referrer_name: string;
          discount_amount: number;
          issued_at: string;
          expires_at: string;
          redeemed_at: string | null;
          redeemed_order_id: string | null;
          created_by: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["referral_coupons"]["Row"]> & {
          code: string;
          referrer_mobile: string;
          expires_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["referral_coupons"]["Row"]>;
        Relationships: [];
      };
      employee_attendance: {
        Row: {
          id: string;
          employee_id: string;
          date: string;
          status: string;
          check_in: string | null;
          check_out: string | null;
          notes: string;
          created_by: string | null;
          created_at: string;
          source: string;
          check_in_at: string | null;
          check_out_at: string | null;
          check_in_lat: number | null;
          check_in_lng: number | null;
          check_in_accuracy_m: number | null;
          check_out_lat: number | null;
          check_out_lng: number | null;
          check_out_accuracy_m: number | null;
          check_in_photo: string | null;
          check_out_photo: string | null;
          check_in_within_geofence: boolean | null;
          check_out_within_geofence: boolean | null;
          check_in_distance_m: number | null;
          check_out_distance_m: number | null;
          hours_worked: number | null;
          overtime_hours: number;
          work_notes: string;
        };
        Insert: Partial<Database["public"]["Tables"]["employee_attendance"]["Row"]> & {
          employee_id: string;
          date: string;
        };
        Update: Partial<Database["public"]["Tables"]["employee_attendance"]["Row"]>;
        Relationships: [];
      };
      chatbot_messages: {
        Row: {
          id: string;
          user_email: string;
          question: string;
          generated_sql: string | null;
          answer: string;
          error: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["chatbot_messages"]["Row"]> & {
          user_email: string;
          question: string;
          answer: string;
        };
        Update: Partial<Database["public"]["Tables"]["chatbot_messages"]["Row"]>;
        Relationships: [];
      };
    };
    Views: {
      inventory_stock: {
        Row: {
          item_type: string;
          item_id: string;
          stock_qty: number;
        };
        Relationships: [];
      };
      v_chatbot_orders: {
        Row: {
          id: string;
          customer_name: string;
          customer_mobile: string;
          in_date: string | null;
          delivery_date: string | null;
          total: number;
          advance: number;
          balance: number;
          status: string;
          tailor: string;
          is_overdue: boolean;
          days_overdue: number;
          created_at: string;
        };
        Relationships: [];
      };
      v_chatbot_invoices: {
        Row: {
          id: string;
          invoice_number: string;
          customer_name: string;
          customer_mobile: string;
          invoice_date: string;
          due_date: string | null;
          total: number;
          paid_total: number;
          credits_total: number;
          balance: number;
          payment_status: string;
          is_overdue: boolean;
          created_at: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      submit_signup_request: {
        Args: { p_name: string; p_shop_name: string; p_email: string; p_phone?: string | null; p_note?: string | null };
        Returns: undefined;
      };
      next_document_number: {
        Args: { p_doc_type: string; p_period_key: string; p_start?: number };
        Returns: number;
      };
      award_loyalty_points: {
        Args: {
          p_mobile: string;
          p_name: string;
          p_pts: number;
          p_type: string;
          p_order_id: string | null;
          p_note: string;
        };
        Returns: undefined;
      };
      get_public_invoice: {
        Args: { p_token: string };
        Returns: Json;
      };
      get_customer_order_status: {
        Args: { p_token: string };
        Returns: Json;
      };
      get_customer_statement: {
        Args: { p_token: string };
        Returns: Json;
      };
      user_roles_is_empty: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      save_sales_invoice: {
        Args: {
          p_id: string | null;
          p_invoice_number: string;
          p_customer_mobile: string;
          p_customer_name: string;
          p_quote_id: string | null;
          p_invoice_date: string;
          p_due_date: string | null;
          p_items: Json;
          p_subject: string;
          p_shipping_charges: number;
          p_discount_type: string;
          p_discount_value: number;
          p_taxable_amount: number;
          p_gst_type: string;
          p_tax_rate: number;
          p_cgst: number;
          p_sgst: number;
          p_igst: number;
          p_round_off: number;
          p_total: number;
          p_doc_status: string;
          p_terms: string;
          p_notes: string;
          p_created_by: string | null;
          p_ledger_rows: Json | null;
          p_mark_quote_accepted: boolean;
          p_payments: Json | null;
        };
        Returns: Database["public"]["Tables"]["sales_invoices"]["Row"];
      };
      record_order_payment: {
        Args: {
          p_order_id: string;
          p_cash_paid: number;
          p_pt_discount: number;
          p_history_line: string;
          p_expected_advance?: number | null;
          p_method?: string;
          p_note?: string;
          p_created_by?: string | null;
          p_pts_redeemed?: number;
          p_paid_at?: string | null;
          p_account_id?: string | null;
          p_reference?: string;
          p_discount?: number;
        };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
      delete_order_payment: {
        Args: { p_payment_id: string; p_history_line: string };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
      backfill_order_payment: {
        Args: { p_order_id: string; p_method?: string; p_note?: string; p_created_by?: string | null };
        Returns: string;
      };
      record_vendor_payment: {
        Args: {
          p_bill_id: string;
          p_vendor_id: string;
          p_amount: number;
          p_method: string;
          p_date: string;
          p_note: string;
          p_created_by: string | null;
        };
        Returns: string;
      };
      replace_inventory_ledger: {
        Args: {
          p_ref_type: string;
          p_ref_id: string;
          p_rows: Json;
        };
        Returns: undefined;
      };
      set_module_entitlements: {
        Args: { p_value: Json };
        Returns: undefined;
      };
      set_tailor_rates: {
        Args: { p_value: Json };
        Returns: undefined;
      };
      set_tailor_rates_versioned: {
        Args: { p_rates: Json; p_effective_from: string; p_created_by: string | null };
        Returns: undefined;
      };
      current_tailor_rates: {
        Args: Record<string, never>;
        Returns: Json;
      };
      // supabase/migrations/add_current_user_context_rpc.sql — not yet regenerated from a live
      // schema (migrations here are applied by hand, see that file's own comment), hand-added to
      // match the function's RETURNS TABLE shape exactly.
      get_current_user_context: {
        Args: Record<string, never>;
        Returns: {
          role: string | null;
          custom_permissions: Json | null;
          linked_employee_id: string | null;
          employee_name: string | null;
          employee_photo_url: string | null;
          role_default_overrides: Json | null;
        }[];
      };
      rename_garment_type: {
        Args: { p_old: string; p_new: string };
        Returns: number;
      };
      confirm_order_payables: {
        Args: { p_order_id: string; p_user_email: string };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
      confirm_wo_payable: {
        Args: { p_wo_id: string; p_user_email: string };
        Returns: Database["public"]["Tables"]["work_orders"]["Row"][];
      };
      set_order_stage: {
        Args: {
          p_order_id: string;
          p_new_status: string;
          p_history_line: string;
          p_expected_status?: string;
        };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
      set_order_rework: {
        Args: {
          p_order_id: string;
          p_flag: boolean;
          p_reason: string;
          p_user: string;
          p_history_line: string;
        };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
      edit_order: {
        Args: {
          p_order_id: string;
          p_name?: string | null;
          p_mobile?: string | null;
          p_in_date?: string | null;
          p_delivery_date?: string | null;
          p_garments?: unknown;
          p_total?: number | null;
          p_advance?: number | null;
          p_tailor?: string | null;
          p_special?: string | null;
          p_measurements?: unknown;
          p_images?: unknown;
          p_audios?: unknown;
          p_videos?: unknown;
          p_order_type?: string | null;
          p_history_line?: string | null;
          p_expected_advance?: number | null;
          p_in_time?: string | null;
          p_delivery_time?: string | null;
          p_booking_source?: string | null;
          p_fabric_cost?: number | null;
          p_other_cost?: number | null;
        };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
      reserve_loyalty_discount: {
        Args: { p_mobile: string; p_pts_to_redeem: number; p_order_id?: string | null; p_note?: string | null };
        Returns: boolean;
      };
      refund_loyalty_discount: {
        Args: { p_mobile: string; p_pts: number; p_order_id?: string | null; p_note?: string | null };
        Returns: boolean;
      };
      change_customer_mobile: {
        Args: { p_old_mobile: string; p_new_mobile: string };
        Returns: boolean;
      };
      delete_customer_cascade: {
        Args: { p_mobile: string };
        Returns: number;
      };
      approve_leave_request: {
        Args: { p_leave_request_id: string; p_decided_by: string };
        Returns: Database["public"]["Tables"]["leave_requests"]["Row"][];
      };
      redeem_referral_coupon: {
        Args: { p_code: string; p_order_id: string };
        Returns: Database["public"]["Tables"]["referral_coupons"]["Row"][];
      };
      release_referral_coupon: {
        Args: { p_code: string };
        Returns: undefined;
      };
      record_sales_payment: {
        Args: {
          p_invoice_id: string;
          p_customer_mobile: string;
          p_amount: number;
          p_method: string;
          p_date: string;
          p_note: string;
          p_pos_session_id: string | null;
          p_created_by: string | null;
          p_account_id?: string | null;
          p_reference?: string;
        };
        Returns: string;
      };
      issue_customer_credit: {
        Args: {
          p_mobile: string;
          p_amount: number;
          p_note?: string;
          p_created_by?: string | null;
        };
        Returns: number;
      };
      redeem_customer_credit: {
        Args: {
          p_mobile: string;
          p_amount: number;
          p_note?: string;
          p_created_by?: string | null;
        };
        Returns: number;
      };
      issue_vendor_credit: {
        Args: {
          p_vendor_id: string;
          p_amount: number;
          p_note?: string;
          p_created_by?: string | null;
        };
        Returns: number;
      };
      redeem_vendor_credit: {
        Args: {
          p_vendor_id: string;
          p_amount: number;
          p_note?: string;
          p_created_by?: string | null;
        };
        Returns: number;
      };
      record_sales_credit_note: {
        Args: {
          p_invoice_id: string;
          p_invoice_number: string;
          p_credit_number: string;
          p_customer_mobile: string;
          p_date: string;
          p_items: Json;
          p_total: number;
          p_reason: string;
          p_notes: string | null;
          p_created_by: string | null;
          // add_credit_note_cash_refund.sql — not yet regenerated from a live schema, hand-added.
          p_refund_method?: string;
          p_pos_session_id?: string | null;
        };
        Returns: string;
      };
      complete_work_order: {
        Args: {
          p_work_order_id: string;
          p_materials: Json;
          p_material_cost: number;
          p_wastage_cost: number;
          p_labor_cost: number;
          p_total_cost: number;
          p_cost_per_unit: number;
          p_consume: Json;
          p_product_id: string;
          p_qty_to_produce: number;
          p_wo_number: string;
          p_created_by: string | null;
        };
        Returns: undefined;
      };
      rename_order_id: {
        Args: { p_old_id: string; p_new_id: string };
        Returns: Database["public"]["Tables"]["orders"]["Row"][];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
