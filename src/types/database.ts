export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          created_at: string
          floor_apartment: string | null
          id: string
          is_default: boolean
          label: string | null
          notes: string | null
          phone: string
          postal_code: string
          province: string
          recipient_name: string
          street: string
          street_number: string
          updated_at: string
          user_id: string
        }
        Insert: {
          city: string
          created_at?: string
          floor_apartment?: string | null
          id?: string
          is_default?: boolean
          label?: string | null
          notes?: string | null
          phone: string
          postal_code: string
          province: string
          recipient_name: string
          street: string
          street_number: string
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          created_at?: string
          floor_apartment?: string | null
          id?: string
          is_default?: boolean
          label?: string | null
          notes?: string | null
          phone?: string
          postal_code?: string
          province?: string
          recipient_name?: string
          street?: string
          street_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          entity_id: string | null
          entity_type: string
          id: number
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type: string
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type?: string
          id?: never
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          created_at: string
          id: string
          quantity: number
          updated_at: string
          variant_id: string
        }
        Insert: {
          cart_id: string
          created_at?: string
          id?: string
          quantity: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          cart_id?: string
          created_at?: string
          id?: string
          quantity?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          position: number
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          attempts: number
          created_at: string
          id: number
          kind: string
          last_error: string | null
          order_id: string
          sent_at: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: never
          kind: string
          last_error?: string | null
          order_id: string
          sent_at?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: never
          kind?: string
          last_error?: string | null
          order_id?: string
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          movement_type: string
          on_hand_after: number
          on_hand_before: number
          quantity_delta: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          variant_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: never
          movement_type: string
          on_hand_after: number
          on_hand_before: number
          quantity_delta: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          variant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: never
          movement_type?: string
          on_hand_after?: number
          on_hand_before?: number
          quantity_delta?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          line_total_ars_cents: number
          order_id: string
          product_id: string | null
          product_name_snapshot: string
          quantity: number
          sku_snapshot: string
          unit_price_ars_cents: number
          variant_id: string | null
          variant_label_snapshot: string | null
        }
        Insert: {
          id?: string
          line_total_ars_cents: number
          order_id: string
          product_id?: string | null
          product_name_snapshot: string
          quantity: number
          sku_snapshot: string
          unit_price_ars_cents: number
          variant_id?: string | null
          variant_label_snapshot?: string | null
        }
        Update: {
          id?: string
          line_total_ars_cents?: number
          order_id?: string
          product_id?: string | null
          product_name_snapshot?: string
          quantity?: number
          sku_snapshot?: string
          unit_price_ars_cents?: number
          variant_id?: string | null
          variant_label_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          actor_id: string | null
          actor_type: string
          created_at: string
          field: string
          from_value: string | null
          id: number
          note: string | null
          order_id: string
          to_value: string
        }
        Insert: {
          actor_id?: string | null
          actor_type: string
          created_at?: string
          field: string
          from_value?: string | null
          id?: never
          note?: string | null
          order_id: string
          to_value: string
        }
        Update: {
          actor_id?: string | null
          actor_type?: string
          created_at?: string
          field?: string
          from_value?: string | null
          id?: never
          note?: string | null
          order_id?: string
          to_value?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          access_token_hash: string
          admin_notes: string | null
          cancelled_at: string | null
          confirmed_at: string | null
          created_at: string
          customer_email: string
          customer_first_name: string
          customer_last_name: string
          customer_notes: string | null
          customer_phone: string
          delivery_method: string
          id: string
          order_number: string
          order_status: string
          payment_method: string
          payment_status: string
          requires_review: boolean
          reservation_expires_at: string
          review_reason: string | null
          shipping_address_snapshot: Json | null
          shipping_ars_cents: number
          subtotal_ars_cents: number
          total_ars_cents: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          access_token_hash: string
          admin_notes?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_email: string
          customer_first_name: string
          customer_last_name: string
          customer_notes?: string | null
          customer_phone: string
          delivery_method: string
          id?: string
          order_number?: string
          order_status?: string
          payment_method: string
          payment_status?: string
          requires_review?: boolean
          reservation_expires_at: string
          review_reason?: string | null
          shipping_address_snapshot?: Json | null
          shipping_ars_cents?: number
          subtotal_ars_cents: number
          total_ars_cents: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          access_token_hash?: string
          admin_notes?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_email?: string
          customer_first_name?: string
          customer_last_name?: string
          customer_notes?: string | null
          customer_phone?: string
          delivery_method?: string
          id?: string
          order_number?: string
          order_status?: string
          payment_method?: string
          payment_status?: string
          requires_review?: boolean
          reservation_expires_at?: string
          review_reason?: string | null
          shipping_address_snapshot?: Json | null
          shipping_ars_cents?: number
          subtotal_ars_cents?: number
          total_ars_cents?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          attempts: number
          dedupe_key: string
          id: number
          last_error: string | null
          payload: Json
          processed_at: string | null
          provider: string
          received_at: string
          resource_id: string
          topic: string
        }
        Insert: {
          attempts?: number
          dedupe_key: string
          id?: never
          last_error?: string | null
          payload: Json
          processed_at?: string | null
          provider: string
          received_at?: string
          resource_id: string
          topic: string
        }
        Update: {
          attempts?: number
          dedupe_key?: string
          id?: never
          last_error?: string | null
          payload?: Json
          processed_at?: string | null
          provider?: string
          received_at?: string
          resource_id?: string
          topic?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_ars_cents: number
          approved_at: string | null
          confirmed_by: string | null
          created_at: string
          external_id: string | null
          id: string
          order_id: string
          provider: string
          provider_payload: Json | null
          provider_status: string | null
          provider_status_detail: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount_ars_cents: number
          approved_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          external_id?: string | null
          id?: string
          order_id: string
          provider: string
          provider_payload?: Json | null
          provider_status?: string | null
          provider_status_detail?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          amount_ars_cents?: number
          approved_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          external_id?: string | null
          id?: string
          order_id?: string
          provider?: string
          provider_payload?: Json | null
          provider_status?: string | null
          provider_status_detail?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt_text: string | null
          created_at: string
          id: string
          position: number
          product_id: string
          storage_path: string
          variant_id: string | null
        }
        Insert: {
          alt_text?: string | null
          created_at?: string
          id?: string
          position?: number
          product_id: string
          storage_path: string
          variant_id?: string | null
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          id?: string
          position?: number
          product_id?: string
          storage_path?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          low_stock_threshold: number
          option1_value: string | null
          option2_value: string | null
          option3_value: string | null
          position: number
          price_ars_cents: number
          product_id: string
          sale_price_ars_cents: number | null
          sku: string
          stock_on_hand: number
          stock_reserved: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          low_stock_threshold?: number
          option1_value?: string | null
          option2_value?: string | null
          option3_value?: string | null
          position?: number
          price_ars_cents: number
          product_id: string
          sale_price_ars_cents?: number | null
          sku: string
          stock_on_hand?: number
          stock_reserved?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          low_stock_threshold?: number
          option1_value?: string | null
          option2_value?: string | null
          option3_value?: string | null
          position?: number
          price_ars_cents?: number
          product_id?: string
          sale_price_ars_cents?: number | null
          sku?: string
          stock_on_hand?: number
          stock_reserved?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand: string | null
          category_id: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_featured: boolean
          name: string
          option1_name: string | null
          option2_name: string | null
          option3_name: string | null
          slug: string
          updated_at: string
        }
        Insert: {
          brand?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          name: string
          option1_name?: string | null
          option2_name?: string | null
          option3_name?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          brand?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          name?: string
          option1_name?: string | null
          option2_name?: string | null
          option3_name?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          first_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          first_name?: string | null
          id: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      stock_reservations: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          order_id: string
          quantity: number
          status: string
          updated_at: string
          variant_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          order_id: string
          quantity: number
          status?: string
          updated_at?: string
          variant_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string
          quantity?: number
          status?: string
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_counters: {
        Row: {
          bucket: string
          hits: number
          key: string
          window_start: string
        }
        Insert: {
          bucket: string
          hits?: number
          key: string
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          address_line: string
          bank_transfer_alias: string | null
          bank_transfer_bank: string | null
          bank_transfer_cbu: string | null
          bank_transfer_enabled: boolean
          bank_transfer_holder: string | null
          bank_transfer_reservation_minutes: number
          cash_on_pickup_enabled: boolean
          cash_reservation_minutes: number
          city: string
          contact_email: string | null
          facebook_url: string | null
          id: boolean
          instagram_url: string | null
          mercadopago_enabled: boolean
          mercadopago_reservation_minutes: number
          pickup_enabled: boolean
          pickup_hours: string | null
          postal_code: string
          shipping_enabled: boolean
          shipping_info: string
          store_name: string
          updated_at: string
          whatsapp_number: string | null
        }
        Insert: {
          address_line?: string
          bank_transfer_alias?: string | null
          bank_transfer_bank?: string | null
          bank_transfer_cbu?: string | null
          bank_transfer_enabled?: boolean
          bank_transfer_holder?: string | null
          bank_transfer_reservation_minutes?: number
          cash_on_pickup_enabled?: boolean
          cash_reservation_minutes?: number
          city?: string
          contact_email?: string | null
          facebook_url?: string | null
          id?: boolean
          instagram_url?: string | null
          mercadopago_enabled?: boolean
          mercadopago_reservation_minutes?: number
          pickup_enabled?: boolean
          pickup_hours?: string | null
          postal_code?: string
          shipping_enabled?: boolean
          shipping_info?: string
          store_name?: string
          updated_at?: string
          whatsapp_number?: string | null
        }
        Update: {
          address_line?: string
          bank_transfer_alias?: string | null
          bank_transfer_bank?: string | null
          bank_transfer_cbu?: string | null
          bank_transfer_enabled?: boolean
          bank_transfer_holder?: string | null
          bank_transfer_reservation_minutes?: number
          cash_on_pickup_enabled?: boolean
          cash_reservation_minutes?: number
          city?: string
          contact_email?: string | null
          facebook_url?: string | null
          id?: boolean
          instagram_url?: string | null
          mercadopago_enabled?: boolean
          mercadopago_reservation_minutes?: number
          pickup_enabled?: boolean
          pickup_hours?: string | null
          postal_code?: string
          shipping_enabled?: boolean
          shipping_info?: string
          store_name?: string
          updated_at?: string
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_claim_guest_orders: { Args: never; Returns: number }
      account_set_default_address: { Args: { p_address_id: string }; Returns: undefined }
      admin_confirm_manual_payment: {
        Args: { p_note?: string; p_order_id: string }
        Returns: undefined
      }
      admin_dashboard_summary: { Args: never; Returns: Json }
      admin_delete_product: { Args: { p_product_id: string }; Returns: string[] }
      admin_import_catalog: { Args: { p_products: Json }; Returns: Json }
      admin_list_customers: {
        Args: { p_limit?: number; p_offset?: number; p_query?: string }
        Returns: {
          email: string
          first_name: string
          last_name: string
          phone: string
          has_account: boolean
          orders_count: number
          paid_orders: number
          spent_cents: number
          last_order_at: string
          last_order_id: string
          total_count: number
        }[]
      }
      admin_mark_payment_refunded: {
        Args: { p_note: string; p_order_id: string }
        Returns: undefined
      }
      admin_record_stock_movement: {
        Args: {
          p_movement_type: string
          p_quantity: number
          p_reason?: string
          p_variant_id: string
        }
        Returns: number
      }
      admin_sales_report: { Args: { p_from: string; p_to: string }; Returns: Json }
      admin_save_product: {
        Args: { p_product: Json; p_variants: Json }
        Returns: string
      }
      admin_resolve_review: {
        Args: { p_note: string; p_order_id: string }
        Returns: undefined
      }
      admin_set_stock_count: {
        Args: { p_counted: number; p_reason?: string; p_variant_id: string }
        Returns: number
      }
      admin_update_order_status: {
        Args: { p_note?: string; p_order_id: string; p_status: string }
        Returns: undefined
      }
      catalog_search: {
        Args: {
          p_category_slug?: string
          p_featured_only?: boolean
          p_limit?: number
          p_max_price_cents?: number
          p_min_price_cents?: number
          p_offset?: number
          p_only_available?: boolean
          p_query?: string
          p_sort?: string
        }
        Returns: {
          available_units: number
          brand: string
          category_name: string
          category_slug: string
          cover_image_path: string
          created_at: string
          has_price_range: boolean
          has_sale: boolean
          id: string
          is_featured: boolean
          list_price_cents: number
          name: string
          price_from_cents: number
          slug: string
          total_count: number
          variant_count: number
        }[]
      }
      checkout_create_order: {
        Args: {
          p_access_token_hash: string
          p_customer: Json
          p_customer_notes?: string
          p_delivery_method: string
          p_items: Json
          p_payment_method: string
          p_shipping_address?: Json
          p_user_id: string
        }
        Returns: {
          order_id: string
          order_number: string
          reservation_expires_at: string
          total_ars_cents: number
        }[]
      }
      expire_stale_reservations: { Args: never; Returns: number }
      is_admin: { Args: never; Returns: boolean }
      rate_limit_hit: {
        Args: {
          p_bucket: string
          p_key: string
          p_max: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      payments_apply_mercadopago: {
        Args: {
          p_amount_cents: number
          p_external_id: string
          p_order_id: string
          p_payload: Json
          p_status: string
          p_status_detail: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
