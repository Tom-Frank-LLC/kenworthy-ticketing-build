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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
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
  public: {
    Tables: {
      account_mappings: {
        Row: {
          account_id: string
          created_at: string
          id: string
          is_default: boolean
          notes: string | null
          source_key: string
          source_type: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          is_default?: boolean
          notes?: string | null
          source_key: string
          source_type: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          is_default?: boolean
          notes?: string | null
          source_key?: string
          source_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_mappings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      app_config: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      audit_suppression: {
        Row: {
          expires_at: string
          reason: string | null
          run_id: string
          table_name: string
        }
        Insert: {
          expires_at: string
          reason?: string | null
          run_id: string
          table_name: string
        }
        Update: {
          expires_at?: string
          reason?: string | null
          run_id?: string
          table_name?: string
        }
        Relationships: []
      }
      backstage_page_content: {
        Row: {
          body_text: string | null
          hero_path: string | null
          id: boolean
          updated_at: string
        }
        Insert: {
          body_text?: string | null
          hero_path?: string | null
          id?: boolean
          updated_at?: string
        }
        Update: {
          body_text?: string | null
          hero_path?: string | null
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      backstage_photos: {
        Row: {
          caption: string | null
          created_at: string
          display_order: number
          file_path: string
          id: string
          is_published: boolean
          uploaded_by: string | null
        }
        Insert: {
          caption?: string | null
          created_at?: string
          display_order?: number
          file_path: string
          id?: string
          is_published?: boolean
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          display_order?: number
          file_path?: string
          id?: string
          is_published?: boolean
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "backstage_photos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blank_contracts: {
        Row: {
          created_at: string
          created_by: string | null
          event_date: string | null
          fields: Json
          id: string
          linked_request_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          event_date?: string | null
          fields?: Json
          id?: string
          linked_request_id?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_date?: string | null
          fields?: Json
          id?: string
          linked_request_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blank_contracts_linked_request_id_fkey"
            columns: ["linked_request_id"]
            isOneToOne: false
            referencedRelation: "rental_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      centennial_tickets: {
        Row: {
          back_url: string
          created_at: string
          front_url: string
          id: string
          printed_date: string
          printed_year: number | null
          title: string
          updated_at: string
        }
        Insert: {
          back_url: string
          created_at?: string
          front_url: string
          id?: string
          printed_date: string
          printed_year?: never
          title: string
          updated_at?: string
        }
        Update: {
          back_url?: string
          created_at?: string
          front_url?: string
          id?: string
          printed_date?: string
          printed_year?: never
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      chart_of_accounts: {
        Row: {
          account_type: Database["public"]["Enums"]["coa_account_type"]
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          parent_id: string | null
          qbo_account_id: string | null
          qbo_account_name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          account_type: Database["public"]["Enums"]["coa_account_type"]
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          parent_id?: string | null
          qbo_account_id?: string | null
          qbo_account_name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          account_type?: Database["public"]["Enums"]["coa_account_type"]
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          parent_id?: string | null
          qbo_account_id?: string | null
          qbo_account_name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chart_of_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      concession_combo_items: {
        Row: {
          child_item_id: string
          combo_id: string
          created_at: string
          display_order: number
          id: string
          quantity: number
        }
        Insert: {
          child_item_id: string
          combo_id: string
          created_at?: string
          display_order?: number
          id?: string
          quantity?: number
        }
        Update: {
          child_item_id?: string
          combo_id?: string
          created_at?: string
          display_order?: number
          id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "concession_combo_items_child_item_id_fkey"
            columns: ["child_item_id"]
            isOneToOne: false
            referencedRelation: "concession_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concession_combo_items_combo_id_fkey"
            columns: ["combo_id"]
            isOneToOne: false
            referencedRelation: "concession_items"
            referencedColumns: ["id"]
          },
        ]
      }
      concession_items: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          is_combo: boolean
          name: string
          price: number
          square_catalog_id: string | null
          square_synced_at: string | null
          square_variation_id: string | null
          square_version: number | null
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_combo?: boolean
          name: string
          price?: number
          square_catalog_id?: string | null
          square_synced_at?: string | null
          square_variation_id?: string | null
          square_version?: number | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_combo?: boolean
          name?: string
          price?: number
          square_catalog_id?: string | null
          square_synced_at?: string | null
          square_variation_id?: string | null
          square_version?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      concession_menus: {
        Row: {
          created_at: string
          file_path: string
          id: string
          is_active: boolean
          label: string
          notes: string | null
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_path: string
          id?: string
          is_active?: boolean
          label: string
          notes?: string | null
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_path?: string
          id?: string
          is_active?: boolean
          label?: string
          notes?: string | null
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      concession_sale_items: {
        Row: {
          concession_item_id: string
          id: string
          line_total: number
          quantity: number
          sale_id: string
          unit_price: number
        }
        Insert: {
          concession_item_id: string
          id?: string
          line_total: number
          quantity?: number
          sale_id: string
          unit_price: number
        }
        Update: {
          concession_item_id?: string
          id?: string
          line_total?: number
          quantity?: number
          sale_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "concession_sale_items_concession_item_id_fkey"
            columns: ["concession_item_id"]
            isOneToOne: false
            referencedRelation: "concession_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "concession_sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "concession_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      concession_sales: {
        Row: {
          created_at: string
          id: string
          payment_method: string
          showing_id: string | null
          staff_user_id: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          total: number
        }
        Insert: {
          created_at?: string
          id?: string
          payment_method?: string
          showing_id?: string | null
          staff_user_id: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
        }
        Update: {
          created_at?: string
          id?: string
          payment_method?: string
          showing_id?: string | null
          staff_user_id?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "concession_sales_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_versions: {
        Row: {
          blank_contract_id: string | null
          contract_data: Json | null
          event: string
          id: string
          rental_request_id: string | null
          request_snapshot: Json | null
          saved_at: string
          saved_by: string | null
          signed_pdf_path: string | null
          signed_pdf_sha256: string | null
        }
        Insert: {
          blank_contract_id?: string | null
          contract_data?: Json | null
          event: string
          id?: string
          rental_request_id?: string | null
          request_snapshot?: Json | null
          saved_at?: string
          saved_by?: string | null
          signed_pdf_path?: string | null
          signed_pdf_sha256?: string | null
        }
        Update: {
          blank_contract_id?: string | null
          contract_data?: Json | null
          event?: string
          id?: string
          rental_request_id?: string | null
          request_snapshot?: Json | null
          saved_at?: string
          saved_by?: string | null
          signed_pdf_path?: string | null
          signed_pdf_sha256?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_versions_blank_contract_id_fkey"
            columns: ["blank_contract_id"]
            isOneToOne: false
            referencedRelation: "blank_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_versions_rental_request_id_fkey"
            columns: ["rental_request_id"]
            isOneToOne: false
            referencedRelation: "rental_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      donate_page_content: {
        Row: {
          closing_html: string | null
          eyebrow: string
          heading: string
          intro_html: string | null
          id: boolean
          mail_heading: string
          mail_html: string | null
          ways_heading: string
          ways_html: string | null
          updated_at: string
        }
        Insert: {
          closing_html?: string | null
          eyebrow?: string
          heading?: string
          intro_html?: string | null
          id?: boolean
          mail_heading?: string
          mail_html?: string | null
          ways_heading?: string
          ways_html?: string | null
          updated_at?: string
        }
        Update: {
          closing_html?: string | null
          eyebrow?: string
          heading?: string
          intro_html?: string | null
          id?: boolean
          mail_heading?: string
          mail_html?: string | null
          ways_heading?: string
          ways_html?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      donations: {
        Row: {
          amount_cents: number
          confirmation_error: string | null
          confirmation_sent_at: string | null
          created_at: string
          dedicate_to: string | null
          dedication_type: string | null
          donor_city: string | null
          donor_email: string | null
          donor_name: string
          donor_postal_code: string | null
          donor_phone: string | null
          donor_state: string | null
          donor_street: string | null
          id: string
          lgl_constituent_id: string | null
          lgl_gift_id: string | null
          lgl_sync_error: string | null
          lgl_synced_at: string | null
          message: string | null
          notify_email: string | null
          notify_error: string | null
          notify_name: string | null
          notify_sent_at: string | null
          order_token: string | null
          payment_channel: string | null
          showing_id: string | null
          source: string
          square_payment_id: string | null
          square_receipt_url: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          amount_cents: number
          confirmation_error?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          dedicate_to?: string | null
          dedication_type?: string | null
          donor_city?: string | null
          donor_email?: string | null
          donor_name: string
          donor_postal_code?: string | null
          donor_phone?: string | null
          donor_state?: string | null
          donor_street?: string | null
          id?: string
          lgl_constituent_id?: string | null
          lgl_gift_id?: string | null
          lgl_sync_error?: string | null
          lgl_synced_at?: string | null
          message?: string | null
          notify_email?: string | null
          notify_error?: string | null
          notify_name?: string | null
          notify_sent_at?: string | null
          order_token?: string | null
          payment_channel?: string | null
          showing_id?: string | null
          source?: string
          square_payment_id?: string | null
          square_receipt_url?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          amount_cents?: number
          confirmation_error?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          dedicate_to?: string | null
          dedication_type?: string | null
          donor_city?: string | null
          donor_email?: string | null
          donor_name?: string
          donor_postal_code?: string | null
          donor_phone?: string | null
          donor_state?: string | null
          donor_street?: string | null
          id?: string
          lgl_constituent_id?: string | null
          lgl_gift_id?: string | null
          lgl_sync_error?: string | null
          lgl_synced_at?: string | null
          message?: string | null
          notify_email?: string | null
          notify_error?: string | null
          notify_name?: string | null
          notify_sent_at?: string | null
          order_token?: string | null
          payment_channel?: string | null
          showing_id?: string | null
          source?: string
          square_payment_id?: string | null
          square_receipt_url?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "donations_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      dvd_rentals: {
        Row: {
          checked_out_at: string | null
          created_at: string
          due_at: string | null
          dvd_id: string
          id: string
          late_fee: number
          payment_method: string | null
          processing_fee: number
          rental_price: number
          reserved_at: string
          returned_at: string | null
          staff_notes: string | null
          status: Database["public"]["Enums"]["dvd_rental_status"]
          tax_amount: number
          tax_rate: number
          total_paid: number
          updated_at: string
          user_id: string
        }
        Insert: {
          checked_out_at?: string | null
          created_at?: string
          due_at?: string | null
          dvd_id: string
          id?: string
          late_fee?: number
          payment_method?: string | null
          processing_fee?: number
          rental_price?: number
          reserved_at?: string
          returned_at?: string | null
          staff_notes?: string | null
          status?: Database["public"]["Enums"]["dvd_rental_status"]
          tax_amount?: number
          tax_rate?: number
          total_paid?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          checked_out_at?: string | null
          created_at?: string
          due_at?: string | null
          dvd_id?: string
          id?: string
          late_fee?: number
          payment_method?: string | null
          processing_fee?: number
          rental_price?: number
          reserved_at?: string
          returned_at?: string | null
          staff_notes?: string | null
          status?: Database["public"]["Enums"]["dvd_rental_status"]
          tax_amount?: number
          tax_rate?: number
          total_paid?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dvd_rentals_dvd_id_fkey"
            columns: ["dvd_id"]
            isOneToOne: false
            referencedRelation: "dvds"
            referencedColumns: ["id"]
          },
        ]
      }
      dvd_settings: {
        Row: {
          created_at: string
          default_rental_price: number
          id: string
          late_fee_per_day: number
          loan_days: number
          max_active_per_user: number
          reservation_hold_hours: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_rental_price?: number
          id?: string
          late_fee_per_day?: number
          loan_days?: number
          max_active_per_user?: number
          reservation_hold_hours?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_rental_price?: number
          id?: string
          late_fee_per_day?: number
          loan_days?: number
          max_active_per_user?: number
          reservation_hold_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      dvds: {
        Row: {
          copies_available: number
          copies_total: number
          cover_url: string | null
          created_at: string
          director: string | null
          genre: string | null
          id: string
          is_active: boolean
          notes: string | null
          rental_price: number
          synopsis: string | null
          title: string
          updated_at: string
          year: number | null
        }
        Insert: {
          copies_available?: number
          copies_total?: number
          cover_url?: string | null
          created_at?: string
          director?: string | null
          genre?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          rental_price?: number
          synopsis?: string | null
          title: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          copies_available?: number
          copies_total?: number
          cover_url?: string | null
          created_at?: string
          director?: string | null
          genre?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          rental_price?: number
          synopsis?: string | null
          title?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: []
      }
      events: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number | null
          genre: string | null
          id: string
          is_active: boolean
          is_featured: boolean
          pass_processing_fee: boolean
          poster_url: string | null
          rating: string | null
          rsvp_url: string | null
          show_runtime: boolean
          square_item_id: string | null
          subcategory: Database["public"]["Enums"]["live_event_type"] | null
          ticket_type: Database["public"]["Enums"]["event_ticket_type"]
          title: string
          trailer_url: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          genre?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          pass_processing_fee?: boolean
          poster_url?: string | null
          rating?: string | null
          rsvp_url?: string | null
          show_runtime?: boolean
          square_item_id?: string | null
          subcategory?: Database["public"]["Enums"]["live_event_type"] | null
          ticket_type?: Database["public"]["Enums"]["event_ticket_type"]
          title: string
          trailer_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          genre?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          pass_processing_fee?: boolean
          poster_url?: string | null
          rating?: string | null
          rsvp_url?: string | null
          show_runtime?: boolean
          square_item_id?: string | null
          subcategory?: Database["public"]["Enums"]["live_event_type"] | null
          ticket_type?: Database["public"]["Enums"]["event_ticket_type"]
          title?: string
          trailer_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      featured_slides: {
        Row: {
          blurb: string | null
          created_at: string
          created_by: string | null
          cta_label: string
          display_order: number
          ends_at: string | null
          id: string
          image_alt: string | null
          image_path: string | null
          is_active: boolean
          link_url: string
          starts_at: string | null
          title: string
          updated_at: string
        }
        Insert: {
          blurb?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string
          display_order?: number
          ends_at?: string | null
          id?: string
          image_alt?: string | null
          image_path?: string | null
          is_active?: boolean
          link_url: string
          starts_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          blurb?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string
          display_order?: number
          ends_at?: string | null
          id?: string
          image_alt?: string | null
          image_path?: string | null
          is_active?: boolean
          link_url?: string
          starts_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "featured_slides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      festival_programs: {
        Row: {
          created_at: string
          display_order: number
          festival_slug: string
          file_path: string
          file_type: string
          generated_from: string | null
          id: string
          is_published: boolean
          thumbnail_path: string | null
          title: string | null
          uploaded_by: string | null
          year: number
        }
        Insert: {
          created_at?: string
          display_order?: number
          festival_slug?: string
          file_path: string
          file_type: string
          generated_from?: string | null
          id?: string
          is_published?: boolean
          thumbnail_path?: string | null
          title?: string | null
          uploaded_by?: string | null
          year: number
        }
        Update: {
          created_at?: string
          display_order?: number
          festival_slug?: string
          file_path?: string
          file_type?: string
          generated_from?: string | null
          id?: string
          is_published?: boolean
          thumbnail_path?: string | null
          title?: string | null
          uploaded_by?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "festival_programs_generated_from_fkey"
            columns: ["generated_from"]
            isOneToOne: false
            referencedRelation: "festival_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "festival_programs_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      festivals: {
        Row: {
          about: string | null
          between_seasons: boolean
          created_at: string
          name: string
          off_season_note: string | null
          slug: string
          updated_at: string
        }
        Insert: {
          about?: string | null
          between_seasons?: boolean
          created_at?: string
          name: string
          off_season_note?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          about?: string | null
          between_seasons?: boolean
          created_at?: string
          name?: string
          off_season_note?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      festival_years: {
        Row: {
          blurb: string | null
          created_at: string
          festival_slug: string
          hero_image_path: string | null
          id: string
          trailer_url: string | null
          updated_at: string
          year: number
        }
        Insert: {
          blurb?: string | null
          created_at?: string
          festival_slug?: string
          hero_image_path?: string | null
          id?: string
          trailer_url?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          blurb?: string | null
          created_at?: string
          festival_slug?: string
          hero_image_path?: string | null
          id?: string
          trailer_url?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      film_pass_orders: {
        Row: {
          amount_paid: number | null
          buyer_email: string | null
          buyer_name: string | null
          buyer_phone: string | null
          checkout_idempotency_key: string | null
          confirmation_error: string | null
          confirmation_sent_at: string | null
          created_at: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          fulfillment: string
          id: string
          mailing_address: Json | null
          notes: string | null
          pass_id: string | null
          pass_type_id: string
          payment_method: string
          posted_at: string | null
          posted_by: string | null
          posted_notice_error: string | null
          posted_notice_sent_at: string | null
          quantity: number
          square_payment_id: string | null
          square_receipt_url: string | null
          status: string
          tax_amount: number
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_paid?: number | null
          buyer_email?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          checkout_idempotency_key?: string | null
          confirmation_error?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          fulfilled_at?: string | null
          fulfilled_by?: string | null
          fulfillment: string
          id?: string
          mailing_address?: Json | null
          notes?: string | null
          pass_id?: string | null
          pass_type_id: string
          payment_method?: string
          posted_at?: string | null
          posted_by?: string | null
          posted_notice_error?: string | null
          posted_notice_sent_at?: string | null
          quantity?: number
          square_payment_id?: string | null
          square_receipt_url?: string | null
          status?: string
          tax_amount?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paid?: number | null
          buyer_email?: string | null
          buyer_name?: string | null
          buyer_phone?: string | null
          checkout_idempotency_key?: string | null
          confirmation_error?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          fulfilled_at?: string | null
          fulfilled_by?: string | null
          fulfillment?: string
          id?: string
          mailing_address?: Json | null
          notes?: string | null
          pass_id?: string | null
          pass_type_id?: string
          payment_method?: string
          posted_at?: string | null
          posted_by?: string | null
          posted_notice_error?: string | null
          posted_notice_sent_at?: string | null
          quantity?: number
          square_payment_id?: string | null
          square_receipt_url?: string | null
          status?: string
          tax_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "film_pass_orders_fulfilled_by_fkey"
            columns: ["fulfilled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_orders_pass_id_fkey"
            columns: ["pass_id"]
            isOneToOne: false
            referencedRelation: "user_film_passes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_orders_pass_type_id_fkey"
            columns: ["pass_type_id"]
            isOneToOne: false
            referencedRelation: "film_pass_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_orders_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      film_pass_redemptions: {
        Row: {
          amount_deducted: number
          id: string
          pass_id: string
          redeemed_at: string
          redeemed_by: string | null
          showing_id: string | null
          ticket_id: string
        }
        Insert: {
          amount_deducted: number
          id?: string
          pass_id: string
          redeemed_at?: string
          redeemed_by?: string | null
          showing_id?: string | null
          ticket_id: string
        }
        Update: {
          amount_deducted?: number
          id?: string
          pass_id?: string
          redeemed_at?: string
          redeemed_by?: string | null
          showing_id?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "film_pass_redemptions_pass_id_fkey"
            columns: ["pass_id"]
            isOneToOne: false
            referencedRelation: "user_film_passes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_redemptions_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_redemptions_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "film_pass_redemptions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      film_pass_types: {
        Row: {
          created_at: string
          expiration_days: number | null
          festival_slug: string | null
          fine_print: string | null
          id: string
          image_path: string | null
          initial_balance: number
          is_active: boolean
          is_default_for_movies: boolean
          name: string
          per_showing_use_limit: number | null
          pickup_only: boolean
          price: number
          redemption_price: number
          square_item_id: string | null
          square_variation_id: string | null
          ticket_face_value: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          expiration_days?: number | null
          festival_slug?: string | null
          fine_print?: string | null
          id?: string
          image_path?: string | null
          initial_balance?: number
          is_active?: boolean
          is_default_for_movies?: boolean
          name: string
          per_showing_use_limit?: number | null
          pickup_only?: boolean
          price?: number
          redemption_price?: number
          square_item_id?: string | null
          square_variation_id?: string | null
          ticket_face_value?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          expiration_days?: number | null
          festival_slug?: string | null
          fine_print?: string | null
          id?: string
          image_path?: string | null
          initial_balance?: number
          is_active?: boolean
          is_default_for_movies?: boolean
          name?: string
          per_showing_use_limit?: number | null
          pickup_only?: boolean
          price?: number
          redemption_price?: number
          square_item_id?: string | null
          square_variation_id?: string | null
          ticket_face_value?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      financial_entries: {
        Row: {
          account_id: string | null
          account_source_key: string | null
          account_source_type: string | null
          adult: number | null
          attendance: number | null
          box_office: number | null
          box_tax: number | null
          check_status: string | null
          child: number | null
          con_avg: number | null
          concession_tax: number | null
          concessions: number | null
          created_at: string
          distributor: string | null
          entry_date: string | null
          event_name: string | null
          fee_terms: string | null
          format: string | null
          free: number | null
          id: string
          is_month_total: boolean
          kfs: number | null
          licensing: number | null
          matched_movie_id: string | null
          matched_showing_id: string | null
          merch: number | null
          needs_account_review: boolean
          net: number | null
          net_plus_pass: number | null
          notes: string | null
          online_mkt: number | null
          other_fees: number | null
          pass_amount: number | null
          passes: number | null
          print_mkt: number | null
          raw_row: Json | null
          rental: number | null
          sales_tax: number | null
          series: string | null
          shipping: number | null
          source_month: string | null
          source_year: number
          sponsorship: number | null
          square_fee: number | null
          staff: number | null
          supply: number | null
          total_expense: number | null
          total_income: number | null
          updated_at: string
          utilities: number | null
          weekday: string | null
        }
        Insert: {
          account_id?: string | null
          account_source_key?: string | null
          account_source_type?: string | null
          adult?: number | null
          attendance?: number | null
          box_office?: number | null
          box_tax?: number | null
          check_status?: string | null
          child?: number | null
          con_avg?: number | null
          concession_tax?: number | null
          concessions?: number | null
          created_at?: string
          distributor?: string | null
          entry_date?: string | null
          event_name?: string | null
          fee_terms?: string | null
          format?: string | null
          free?: number | null
          id?: string
          is_month_total?: boolean
          kfs?: number | null
          licensing?: number | null
          matched_movie_id?: string | null
          matched_showing_id?: string | null
          merch?: number | null
          needs_account_review?: boolean
          net?: number | null
          net_plus_pass?: number | null
          notes?: string | null
          online_mkt?: number | null
          other_fees?: number | null
          pass_amount?: number | null
          passes?: number | null
          print_mkt?: number | null
          raw_row?: Json | null
          rental?: number | null
          sales_tax?: number | null
          series?: string | null
          shipping?: number | null
          source_month?: string | null
          source_year: number
          sponsorship?: number | null
          square_fee?: number | null
          staff?: number | null
          supply?: number | null
          total_expense?: number | null
          total_income?: number | null
          updated_at?: string
          utilities?: number | null
          weekday?: string | null
        }
        Update: {
          account_id?: string | null
          account_source_key?: string | null
          account_source_type?: string | null
          adult?: number | null
          attendance?: number | null
          box_office?: number | null
          box_tax?: number | null
          check_status?: string | null
          child?: number | null
          con_avg?: number | null
          concession_tax?: number | null
          concessions?: number | null
          created_at?: string
          distributor?: string | null
          entry_date?: string | null
          event_name?: string | null
          fee_terms?: string | null
          format?: string | null
          free?: number | null
          id?: string
          is_month_total?: boolean
          kfs?: number | null
          licensing?: number | null
          matched_movie_id?: string | null
          matched_showing_id?: string | null
          merch?: number | null
          needs_account_review?: boolean
          net?: number | null
          net_plus_pass?: number | null
          notes?: string | null
          online_mkt?: number | null
          other_fees?: number | null
          pass_amount?: number | null
          passes?: number | null
          print_mkt?: number | null
          raw_row?: Json | null
          rental?: number | null
          sales_tax?: number | null
          series?: string | null
          shipping?: number | null
          source_month?: string | null
          source_year?: number
          sponsorship?: number | null
          square_fee?: number | null
          staff?: number | null
          supply?: number | null
          total_expense?: number | null
          total_income?: number | null
          updated_at?: string
          utilities?: number | null
          weekday?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_matched_movie_id_fkey"
            columns: ["matched_movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_matched_showing_id_fkey"
            columns: ["matched_showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_screenings: {
        Row: {
          created_at: string
          film_title_display: string
          film_title_normalized: string
          film_year: number | null
          id: string
          is_double_feature: boolean
          match_confidence: string | null
          matched_movie_id: string | null
          raw_cell: string
          screening_date: string
          updated_at: string
          venue_name: string
          year: number
        }
        Insert: {
          created_at?: string
          film_title_display: string
          film_title_normalized: string
          film_year?: number | null
          id?: string
          is_double_feature?: boolean
          match_confidence?: string | null
          matched_movie_id?: string | null
          raw_cell: string
          screening_date: string
          updated_at?: string
          venue_name: string
          year: number
        }
        Update: {
          created_at?: string
          film_title_display?: string
          film_title_normalized?: string
          film_year?: number | null
          id?: string
          is_double_feature?: boolean
          match_confidence?: string | null
          matched_movie_id?: string | null
          raw_cell?: string
          screening_date?: string
          updated_at?: string
          venue_name?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "historical_screenings_matched_movie_id_fkey"
            columns: ["matched_movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      host_event_assignments: {
        Row: {
          created_at: string
          event_id: string | null
          id: string
          live_performance_id: string | null
          movie_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id?: string | null
          id?: string
          live_performance_id?: string | null
          movie_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string | null
          id?: string
          live_performance_id?: string | null
          movie_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "host_event_assignments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "host_event_assignments_live_performance_id_fkey"
            columns: ["live_performance_id"]
            isOneToOne: false
            referencedRelation: "live_performances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "host_event_assignments_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      kenworthy_history: {
        Row: {
          category: string
          created_at: string
          description: string | null
          display_order: number
          end_date: string | null
          event_date: string | null
          id: string
          image_url: string | null
          source_url: string | null
          title: string
          updated_at: string
          year: number
        }
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          display_order?: number
          end_date?: string | null
          event_date?: string | null
          id?: string
          image_url?: string | null
          source_url?: string | null
          title: string
          updated_at?: string
          year: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          display_order?: number
          end_date?: string | null
          event_date?: string | null
          id?: string
          image_url?: string | null
          source_url?: string | null
          title?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      live_performances: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number | null
          genre: string | null
          id: string
          is_active: boolean
          is_featured: boolean
          pass_processing_fee: boolean
          poster_url: string | null
          rating: string | null
          rsvp_url: string | null
          show_runtime: boolean
          square_item_id: string | null
          subcategory: Database["public"]["Enums"]["live_performance_subcategory"]
          ticket_type: Database["public"]["Enums"]["event_ticket_type"]
          title: string
          trailer_url: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          genre?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          pass_processing_fee?: boolean
          poster_url?: string | null
          rating?: string | null
          rsvp_url?: string | null
          show_runtime?: boolean
          square_item_id?: string | null
          subcategory?: Database["public"]["Enums"]["live_performance_subcategory"]
          ticket_type?: Database["public"]["Enums"]["event_ticket_type"]
          title: string
          trailer_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          genre?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          pass_processing_fee?: boolean
          poster_url?: string | null
          rating?: string | null
          rsvp_url?: string | null
          show_runtime?: boolean
          square_item_id?: string | null
          subcategory?: Database["public"]["Enums"]["live_performance_subcategory"]
          ticket_type?: Database["public"]["Enums"]["event_ticket_type"]
          title?: string
          trailer_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      movies: {
        Row: {
          circuit: string | null
          cast_members: string | null
          created_at: string
          description: string | null
          director: string | null
          distributor: string | null
          duration_minutes: number
          genre: string | null
          id: string
          is_active: boolean
          is_archival: boolean
          is_featured: boolean
          pass_processing_fee: boolean
          poster_url: string | null
          rating: string | null
          release_label: string | null
          release_year: number | null
          rsvp_url: string | null
          show_runtime: boolean
          square_item_id: string | null
          ticket_type: Database["public"]["Enums"]["event_ticket_type"]
          terms_percent: number | null
          title: string
          trailer_url: string | null
          updated_at: string
        }
        Insert: {
          circuit?: string | null
          cast_members?: string | null
          created_at?: string
          description?: string | null
          director?: string | null
          distributor?: string | null
          duration_minutes?: number
          genre?: string | null
          id?: string
          is_active?: boolean
          is_archival?: boolean
          is_featured?: boolean
          pass_processing_fee?: boolean
          poster_url?: string | null
          rating?: string | null
          release_label?: string | null
          release_year?: number | null
          rsvp_url?: string | null
          show_runtime?: boolean
          square_item_id?: string | null
          ticket_type?: Database["public"]["Enums"]["event_ticket_type"]
          terms_percent?: number | null
          title: string
          trailer_url?: string | null
          updated_at?: string
        }
        Update: {
          circuit?: string | null
          cast_members?: string | null
          created_at?: string
          description?: string | null
          director?: string | null
          distributor?: string | null
          duration_minutes?: number
          genre?: string | null
          id?: string
          is_active?: boolean
          is_archival?: boolean
          is_featured?: boolean
          pass_processing_fee?: boolean
          poster_url?: string | null
          rating?: string | null
          release_label?: string | null
          release_year?: number | null
          rsvp_url?: string | null
          show_runtime?: boolean
          square_item_id?: string | null
          ticket_type?: Database["public"]["Enums"]["event_ticket_type"]
          terms_percent?: number | null
          title?: string
          trailer_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      newsletters: {
        Row: {
          created_at: string
          id: string
          is_live: boolean
          last_live_at: string | null
          pages: Json
          pdf_path: string | null
          popup: boolean
          popup_until: string | null
          popup_heading: string | null
          popup_eyebrow: string
          popup_description: string
          read_label: string
          title: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_live?: boolean
          last_live_at?: string | null
          pages: Json
          pdf_path?: string | null
          popup?: boolean
          popup_until?: string | null
          popup_heading?: string | null
          popup_eyebrow?: string
          popup_description?: string
          read_label?: string
          title: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_live?: boolean
          last_live_at?: string | null
          pages?: Json
          pdf_path?: string | null
          popup?: boolean
          popup_until?: string | null
          popup_heading?: string | null
          popup_eyebrow?: string
          popup_description?: string
          read_label?: string
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "newsletters_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pass_type_showings: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          pass_type_id: string
          showing_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          pass_type_id: string
          showing_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          pass_type_id?: string
          showing_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pass_type_showings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pass_type_showings_pass_type_id_fkey"
            columns: ["pass_type_id"]
            isOneToOne: false
            referencedRelation: "film_pass_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pass_type_showings_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_exports: {
        Row: {
          created_at: string
          error_message: string | null
          exported_by: string | null
          id: string
          period_end: string
          period_start: string
          qbo_batch_id: string | null
          status: string
          totals: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          exported_by?: string | null
          id?: string
          period_end: string
          period_start: string
          qbo_batch_id?: string | null
          status?: string
          totals?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          exported_by?: string | null
          id?: string
          period_end?: string
          period_start?: string
          qbo_batch_id?: string | null
          status?: string
          totals?: Json
          updated_at?: string
        }
        Relationships: []
      }
      press_articles: {
        Row: {
          created_at: string
          excerpt: string | null
          feature_order: number
          id: string
          image_url: string | null
          is_active: boolean
          is_featured: boolean
          outlet: string
          published_date: string | null
          title: string
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          excerpt?: string | null
          feature_order?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          outlet: string
          published_date?: string | null
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          excerpt?: string | null
          feature_order?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          outlet?: string
          published_date?: string | null
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      press_page_content: {
        Row: {
          id: boolean
          intro_text: string | null
          photo_url: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          intro_text?: string | null
          photo_url?: string | null
          updated_at?: string
        }
        Update: {
          id?: boolean
          intro_text?: string | null
          photo_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      production_price_tiers: {
        Row: {
          color: string
          created_at: string
          display_order: number
          id: string
          price: number
          production_id: string
          production_type: string
          tier_name: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          display_order?: number
          id?: string
          price: number
          production_id: string
          production_type: string
          tier_name: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          display_order?: number
          id?: string
          price?: number
          production_id?: string
          production_type?: string
          tier_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      production_seat_tiers: {
        Row: {
          created_at: string
          id: string
          production_id: string
          production_type: string
          tier_template_id: string
          venue_seat_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          production_id: string
          production_type: string
          tier_template_id: string
          venue_seat_id: string
        }
        Update: {
          created_at?: string
          id?: string
          production_id?: string
          production_type?: string
          tier_template_id?: string
          venue_seat_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_seat_tiers_tier_template_id_fkey"
            columns: ["tier_template_id"]
            isOneToOne: false
            referencedRelation: "production_price_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_seat_tiers_venue_seat_id_fkey"
            columns: ["venue_seat_id"]
            isOneToOne: false
            referencedRelation: "venue_seats"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          mailchimp_fav_genre: string | null
          mailchimp_interest_ids: Json | null
          mailchimp_last_purchase_at: string | null
          mailchimp_ltv_donations: number
          mailchimp_ltv_tickets: number
          mailchimp_synced_at: string | null
          marketing_opt_in: boolean
          phone: string | null
          signer_title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          mailchimp_fav_genre?: string | null
          mailchimp_interest_ids?: Json | null
          mailchimp_last_purchase_at?: string | null
          mailchimp_ltv_donations?: number
          mailchimp_ltv_tickets?: number
          mailchimp_synced_at?: string | null
          marketing_opt_in?: boolean
          phone?: string | null
          signer_title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          mailchimp_fav_genre?: string | null
          mailchimp_interest_ids?: Json | null
          mailchimp_last_purchase_at?: string | null
          mailchimp_ltv_donations?: number
          mailchimp_ltv_tickets?: number
          mailchimp_synced_at?: string | null
          marketing_opt_in?: boolean
          phone?: string | null
          signer_title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      qbo_connection: {
        Row: {
          access_token_secret_id: string | null
          connected_at: string | null
          connected_by: string | null
          created_at: string
          environment: string
          id: string
          is_active: boolean
          realm_id: string | null
          refresh_token_secret_id: string | null
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          access_token_secret_id?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          environment?: string
          id?: string
          is_active?: boolean
          realm_id?: string | null
          refresh_token_secret_id?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_secret_id?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          environment?: string
          id?: string
          is_active?: boolean
          realm_id?: string | null
          refresh_token_secret_id?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      qbo_sync_jobs: {
        Row: {
          account_id: string | null
          attempts: number
          created_at: string
          entry_id: string
          entry_table: string
          error_message: string | null
          id: string
          qbo_txn_id: string | null
          status: string
          synced_at: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          attempts?: number
          created_at?: string
          entry_id: string
          entry_table: string
          error_message?: string | null
          id?: string
          qbo_txn_id?: string | null
          status?: string
          synced_at?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          attempts?: number
          created_at?: string
          entry_id?: string
          entry_table?: string
          error_message?: string | null
          id?: string
          qbo_txn_id?: string | null
          status?: string
          synced_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_sync_jobs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          count: number
          expires_at: string
          identifier: string
        }
        Insert: {
          bucket: string
          count?: number
          expires_at: string
          identifier: string
        }
        Update: {
          bucket?: string
          count?: number
          expires_at?: string
          identifier?: string
        }
        Relationships: []
      }
      rental_invoice_lines: {
        Row: {
          account_id: string | null
          created_at: string
          description: string
          id: string
          is_taxable: boolean
          line_kind: string
          quantity: number
          rental_request_id: string
          sort_order: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          created_at?: string
          description: string
          id?: string
          is_taxable?: boolean
          line_kind?: string
          quantity?: number
          rental_request_id: string
          sort_order?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          description?: string
          id?: string
          is_taxable?: boolean
          line_kind?: string
          quantity?: number
          rental_request_id?: string
          sort_order?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_invoice_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_invoice_lines_rental_request_id_fkey"
            columns: ["rental_request_id"]
            isOneToOne: false
            referencedRelation: "rental_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_requests: {
        Row: {
          accessibility_requirements: string | null
          activity_order: string | null
          admin_notes: string | null
          age_range: string | null
          applicant_name: string
          arrival_time: string | null
          assigned_to: string | null
          contract_data: Json
          contract_status: string
          created_at: string
          departure_time: string | null
          email: string
          end_date: string | null
          equipment: Json | null
          event_description: string | null
          event_end_time: string | null
          event_start_time: string | null
          event_title: string
          expected_guests: number | null
          id: string
          invite_token: string | null
          is_public: boolean | null
          is_ticketed: boolean | null
          kenworthy_provides_media: boolean | null
          linked_event_id: string | null
          linked_live_performance_id: string | null
          linked_movie_id: string | null
          marquee_text: string | null
          media_notes: string | null
          needs_digital_ticketing: boolean | null
          organization_name: string | null
          phone: string | null
          proposed_date: string | null
          renter_provides_media: boolean | null
          secondary_contact_email: string | null
          secondary_contact_name: string | null
          secondary_contact_phone: string | null
          showtimes: Json
          signature_serial: string | null
          signed_at: string | null
          signed_by: string | null
          signed_by_name: string | null
          signed_by_title: string | null
          signed_offline: boolean
          signed_pdf_path: string | null
          signed_pdf_sha256: string | null
          special_needs: string | null
          square_invoice_created_at: string | null
          square_invoice_id: string | null
          square_invoice_status: string | null
          square_invoice_url: string | null
          status: Database["public"]["Enums"]["rental_request_status"]
          submitted_at: string
          ticket_price: number | null
          updated_at: string
          venue_area: string | null
          wants_beer_wine: boolean | null
          wants_concessions: boolean | null
        }
        Insert: {
          accessibility_requirements?: string | null
          activity_order?: string | null
          admin_notes?: string | null
          age_range?: string | null
          applicant_name: string
          arrival_time?: string | null
          assigned_to?: string | null
          contract_data?: Json
          contract_status?: string
          created_at?: string
          departure_time?: string | null
          email: string
          end_date?: string | null
          equipment?: Json | null
          event_description?: string | null
          event_end_time?: string | null
          event_start_time?: string | null
          event_title: string
          expected_guests?: number | null
          id?: string
          invite_token?: string | null
          is_public?: boolean | null
          is_ticketed?: boolean | null
          kenworthy_provides_media?: boolean | null
          linked_event_id?: string | null
          linked_live_performance_id?: string | null
          linked_movie_id?: string | null
          marquee_text?: string | null
          media_notes?: string | null
          needs_digital_ticketing?: boolean | null
          organization_name?: string | null
          phone?: string | null
          proposed_date?: string | null
          renter_provides_media?: boolean | null
          secondary_contact_email?: string | null
          secondary_contact_name?: string | null
          secondary_contact_phone?: string | null
          showtimes?: Json
          signature_serial?: string | null
          signed_at?: string | null
          signed_by?: string | null
          signed_by_name?: string | null
          signed_by_title?: string | null
          signed_offline?: boolean
          signed_pdf_path?: string | null
          signed_pdf_sha256?: string | null
          special_needs?: string | null
          square_invoice_created_at?: string | null
          square_invoice_id?: string | null
          square_invoice_status?: string | null
          square_invoice_url?: string | null
          status?: Database["public"]["Enums"]["rental_request_status"]
          submitted_at?: string
          ticket_price?: number | null
          updated_at?: string
          venue_area?: string | null
          wants_beer_wine?: boolean | null
          wants_concessions?: boolean | null
        }
        Update: {
          accessibility_requirements?: string | null
          activity_order?: string | null
          admin_notes?: string | null
          age_range?: string | null
          applicant_name?: string
          arrival_time?: string | null
          assigned_to?: string | null
          contract_data?: Json
          contract_status?: string
          created_at?: string
          departure_time?: string | null
          email?: string
          end_date?: string | null
          equipment?: Json | null
          event_description?: string | null
          event_end_time?: string | null
          event_start_time?: string | null
          event_title?: string
          expected_guests?: number | null
          id?: string
          invite_token?: string | null
          is_public?: boolean | null
          is_ticketed?: boolean | null
          kenworthy_provides_media?: boolean | null
          linked_event_id?: string | null
          linked_live_performance_id?: string | null
          linked_movie_id?: string | null
          marquee_text?: string | null
          media_notes?: string | null
          needs_digital_ticketing?: boolean | null
          organization_name?: string | null
          phone?: string | null
          proposed_date?: string | null
          renter_provides_media?: boolean | null
          secondary_contact_email?: string | null
          secondary_contact_name?: string | null
          secondary_contact_phone?: string | null
          showtimes?: Json
          signature_serial?: string | null
          signed_at?: string | null
          signed_by?: string | null
          signed_by_name?: string | null
          signed_by_title?: string | null
          signed_offline?: boolean
          signed_pdf_path?: string | null
          signed_pdf_sha256?: string | null
          special_needs?: string | null
          square_invoice_created_at?: string | null
          square_invoice_id?: string | null
          square_invoice_status?: string | null
          square_invoice_url?: string | null
          status?: Database["public"]["Enums"]["rental_request_status"]
          submitted_at?: string
          ticket_price?: number | null
          updated_at?: string
          venue_area?: string | null
          wants_beer_wine?: boolean | null
          wants_concessions?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_requests_linked_event_id_fkey"
            columns: ["linked_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      seats: {
        Row: {
          id: string
          seat_number: number
          seat_row: string
          seat_type: string
          section: string
        }
        Insert: {
          id?: string
          seat_number: number
          seat_row: string
          seat_type?: string
          section?: string
        }
        Update: {
          id?: string
          seat_number?: number
          seat_row?: string
          seat_type?: string
          section?: string
        }
        Relationships: []
      }
      shift_requests: {
        Row: {
          created_at: string
          id: string
          note: string | null
          request_type: string
          requester_id: string
          resolved_at: string | null
          resolved_by: string | null
          shift_end: string | null
          shift_id: string | null
          shift_start: string | null
          status: string
          target_user_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          request_type: string
          requester_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          shift_end?: string | null
          shift_id?: string | null
          shift_start?: string | null
          status?: string
          target_user_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          request_type?: string
          requester_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          shift_end?: string | null
          shift_id?: string | null
          shift_start?: string | null
          status?: string
          target_user_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      site_copy: {
        Row: {
          key: string
          page: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        Insert: {
          key: string
          page: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          key?: string
          page?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      show_programs: {
        Row: {
          created_at: string
          id: string
          is_live: boolean
          last_live_at: string | null
          pages: Json
          pdf_path: string | null
          title: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_live?: boolean
          last_live_at?: string | null
          pages: Json
          pdf_path?: string | null
          title: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_live?: boolean
          last_live_at?: string | null
          pages?: Json
          pdf_path?: string | null
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "show_programs_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      showing_price_tiers: {
        Row: {
          color: string
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          max_tickets: number | null
          price: number
          showing_id: string
          tier_name: string
        }
        Insert: {
          color?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          max_tickets?: number | null
          price?: number
          showing_id: string
          tier_name?: string
        }
        Update: {
          color?: string
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          max_tickets?: number | null
          price?: number
          showing_id?: string
          tier_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "showing_price_tiers_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      showing_seat_tiers: {
        Row: {
          created_at: string
          id: string
          showing_id: string
          tier_id: string
          venue_seat_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          showing_id: string
          tier_id: string
          venue_seat_id: string
        }
        Update: {
          created_at?: string
          id?: string
          showing_id?: string
          tier_id?: string
          venue_seat_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showing_seat_tiers_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showing_seat_tiers_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "showing_price_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showing_seat_tiers_venue_seat_id_fkey"
            columns: ["venue_seat_id"]
            isOneToOne: false
            referencedRelation: "venue_seats"
            referencedColumns: ["id"]
          },
        ]
      }
      showing_square_variations: {
        Row: {
          created_at: string
          id: string
          price_cents: number
          showing_id: string
          square_item_id: string
          square_variation_id: string
          tier_name: string
          updated_at: string
          variation_name: string
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          price_cents: number
          showing_id: string
          square_item_id: string
          square_variation_id: string
          tier_name?: string
          updated_at?: string
          variation_name: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          price_cents?: number
          showing_id?: string
          square_item_id?: string
          square_variation_id?: string
          tier_name?: string
          updated_at?: string
          variation_name?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "showing_square_variations_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      showings: {
        Row: {
          cancelled_at: string | null
          created_at: string
          event_id: string | null
          historical_screening_id: string | null
          id: string
          is_archival: boolean | null
          is_active: boolean
          is_featured: boolean
          live_performance_id: string | null
          manually_sold_out: boolean
          max_tickets_per_buyer: number | null
          movie_id: string | null
          no_ticket_required: boolean
          requires_seat_selection: boolean
          sold_out_message: string | null
          start_time: string
          ticket_price: number
          total_seats: number
          updated_at: string
          venue_id: string | null
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          event_id?: string | null
          historical_screening_id?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          live_performance_id?: string | null
          manually_sold_out?: boolean
          max_tickets_per_buyer?: number | null
          movie_id?: string | null
          no_ticket_required?: boolean
          requires_seat_selection?: boolean
          sold_out_message?: string | null
          start_time: string
          ticket_price?: number
          total_seats?: number
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          event_id?: string | null
          historical_screening_id?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          live_performance_id?: string | null
          manually_sold_out?: boolean
          max_tickets_per_buyer?: number | null
          movie_id?: string | null
          no_ticket_required?: boolean
          requires_seat_selection?: boolean
          sold_out_message?: string | null
          start_time?: string
          ticket_price?: number
          total_seats?: number
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "showings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showings_live_performance_id_fkey"
            columns: ["live_performance_id"]
            isOneToOne: false
            referencedRelation: "live_performances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showings_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showings_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      signing_keys: {
        Row: {
          active: boolean
          algorithm: string
          created_at: string
          id: string
          private_key_b64: string
          public_key_b64: string
        }
        Insert: {
          active?: boolean
          algorithm?: string
          created_at?: string
          id?: string
          private_key_b64: string
          public_key_b64: string
        }
        Update: {
          active?: boolean
          algorithm?: string
          created_at?: string
          id?: string
          private_key_b64?: string
          public_key_b64?: string
        }
        Relationships: []
      }
      sponsorship_opportunities: {
        Row: {
          availability_text: string | null
          benefits: Json
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          contact_title: string | null
          created_at: string
          created_by: string | null
          cta_label: string | null
          display_order: number
          hero_image_url: string | null
          hook_text: string | null
          id: string
          intro_text: string | null
          is_active: boolean
          price_text: string | null
          section_body: string | null
          section_heading: string | null
          slug: string
          stats_text: string | null
          tagline: string | null
          title: string
          updated_at: string
        }
        Insert: {
          availability_text?: string | null
          benefits?: Json
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          contact_title?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          display_order?: number
          hero_image_url?: string | null
          hook_text?: string | null
          id?: string
          intro_text?: string | null
          is_active?: boolean
          price_text?: string | null
          section_body?: string | null
          section_heading?: string | null
          slug: string
          stats_text?: string | null
          tagline?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          availability_text?: string | null
          benefits?: Json
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          contact_title?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          display_order?: number
          hero_image_url?: string | null
          hook_text?: string | null
          id?: string
          intro_text?: string | null
          is_active?: boolean
          price_text?: string | null
          section_body?: string | null
          section_heading?: string | null
          slug?: string
          stats_text?: string | null
          tagline?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      square_admission_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          line_uid: string
          note: string | null
          order_id: string
          showing_id: string | null
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          line_uid: string
          note?: string | null
          order_id: string
          showing_id?: string | null
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          line_uid?: string
          note?: string | null
          order_id?: string
          showing_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "square_admission_assignments_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      square_catalog_baseline: {
        Row: {
          captured_at: string
          category_id: string | null
          event_start_at: string | null
          has_event_block: boolean
          is_archived: boolean
          item_updated_at: string | null
          item_version: number | null
          last_ok_at: string | null
          name: string | null
          product_type: string | null
          square_item_id: string
          variation_count: number
          variations: Json
        }
        Insert: {
          captured_at?: string
          category_id?: string | null
          event_start_at?: string | null
          has_event_block?: boolean
          is_archived?: boolean
          item_updated_at?: string | null
          item_version?: number | null
          last_ok_at?: string | null
          name?: string | null
          product_type?: string | null
          square_item_id: string
          variation_count?: number
          variations?: Json
        }
        Update: {
          captured_at?: string
          category_id?: string | null
          event_start_at?: string | null
          has_event_block?: boolean
          is_archived?: boolean
          item_updated_at?: string | null
          item_version?: number | null
          last_ok_at?: string | null
          name?: string | null
          product_type?: string | null
          square_item_id?: string
          variation_count?: number
          variations?: Json
        }
        Relationships: []
      }
      square_catalog_guard_runs: {
        Row: {
          findings: Json
          id: string
          items_baselined: number
          items_seen: number
          lost_category: number
          lost_event_block: number
          lost_variations: number
          note: string | null
          ran_at: string
          vanished: number
        }
        Insert: {
          findings?: Json
          id?: string
          items_baselined?: number
          items_seen?: number
          lost_category?: number
          lost_event_block?: number
          lost_variations?: number
          note?: string | null
          ran_at?: string
          vanished?: number
        }
        Update: {
          findings?: Json
          id?: string
          items_baselined?: number
          items_seen?: number
          lost_category?: number
          lost_event_block?: number
          lost_variations?: number
          note?: string | null
          ran_at?: string
          vanished?: number
        }
        Relationships: []
      }
      square_catalog_snapshot_20260814: {
        Row: {
          category: string
          likely_overwritten: boolean | null
          name: string
          price: number | null
          square_catalog_id: string
          square_synced_at: string | null
          square_variation_id: string | null
          square_version: number | null
          updated_at: string | null
          was_active: boolean | null
        }
        Insert: {
          category: string
          likely_overwritten?: boolean | null
          name: string
          price?: number | null
          square_catalog_id: string
          square_synced_at?: string | null
          square_variation_id?: string | null
          square_version?: number | null
          updated_at?: string | null
          was_active?: boolean | null
        }
        Update: {
          category?: string
          likely_overwritten?: boolean | null
          name?: string
          price?: number | null
          square_catalog_id?: string
          square_synced_at?: string | null
          square_variation_id?: string | null
          square_version?: number | null
          updated_at?: string | null
          was_active?: boolean | null
        }
        Relationships: []
      }
      square_item_images_20260815: {
        Row: {
          applied_at: string | null
          captured_at: string
          image_ids_after: Json | null
          image_ids_before: Json
          name: string | null
          square_catalog_id: string
        }
        Insert: {
          applied_at?: string | null
          captured_at?: string
          image_ids_after?: Json | null
          image_ids_before?: Json
          name?: string | null
          square_catalog_id: string
        }
        Update: {
          applied_at?: string | null
          captured_at?: string
          image_ids_after?: Json | null
          image_ids_before?: Json
          name?: string | null
          square_catalog_id?: string
        }
        Relationships: []
      }
      square_link_dismissals: {
        Row: {
          created_at: string
          dismissed_by: string | null
          entity_id: string
          entity_type: string
          id: string
          reason: string | null
        }
        Insert: {
          created_at?: string
          dismissed_by?: string | null
          entity_id: string
          entity_type: string
          id?: string
          reason?: string | null
        }
        Update: {
          created_at?: string
          dismissed_by?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "square_link_dismissals_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      square_poster_matches_20260815: {
        Row: {
          approved: boolean | null
          candidates: Json | null
          created_at: string
          extracted_title: string | null
          extracted_year: number | null
          image_id: string
          image_url: string | null
          match_kind: string | null
          matched_item_id: string | null
          matched_item_name: string | null
          model_confidence: string | null
          reviewed: boolean
        }
        Insert: {
          approved?: boolean | null
          candidates?: Json | null
          created_at?: string
          extracted_title?: string | null
          extracted_year?: number | null
          image_id: string
          image_url?: string | null
          match_kind?: string | null
          matched_item_id?: string | null
          matched_item_name?: string | null
          model_confidence?: string | null
          reviewed?: boolean
        }
        Update: {
          approved?: boolean | null
          candidates?: Json | null
          created_at?: string
          extracted_title?: string | null
          extracted_year?: number | null
          image_id?: string
          image_url?: string | null
          match_kind?: string | null
          matched_item_id?: string | null
          matched_item_name?: string | null
          model_confidence?: string | null
          reviewed?: boolean
        }
        Relationships: []
      }
      staff_bios: {
        Row: {
          bio: string | null
          created_at: string
          display_on_about: boolean
          headshot_url: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          title: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          bio?: string | null
          created_at?: string
          display_on_about?: boolean
          headshot_url?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          bio?: string | null
          created_at?: string
          display_on_about?: boolean
          headshot_url?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_bios_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_square_links: {
        Row: {
          created_at: string
          id: string
          square_team_member_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          square_team_member_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          square_team_member_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ticket_discount_limits: {
        Row: {
          counts: string
          created_at: string
          discount_id: string
          id: string
          max_uses: number
          per: string
        }
        Insert: {
          counts: string
          created_at?: string
          discount_id: string
          id?: string
          max_uses: number
          per: string
        }
        Update: {
          counts?: string
          created_at?: string
          discount_id?: string
          id?: string
          max_uses?: number
          per?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_discount_limits_discount_id_fkey"
            columns: ["discount_id"]
            isOneToOne: false
            referencedRelation: "ticket_discounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_discounts: {
        Row: {
          applies_to: string
          channels: string[] | null
          code: string | null
          created_at: string
          eligible_tiers: string[] | null
          ends_at: string | null
          event_id: string | null
          id: string
          is_active: boolean
          label: string
          live_performance_id: string | null
          min_quantity: number
          movie_id: string | null
          showing_id: string | null
          starts_at: string | null
          type: string
          updated_at: string
          value: number
        }
        Insert: {
          applies_to?: string
          channels?: string[] | null
          code?: string | null
          created_at?: string
          eligible_tiers?: string[] | null
          ends_at?: string | null
          event_id?: string | null
          id?: string
          is_active?: boolean
          label: string
          live_performance_id?: string | null
          min_quantity?: number
          movie_id?: string | null
          showing_id?: string | null
          starts_at?: string | null
          type: string
          updated_at?: string
          value: number
        }
        Update: {
          applies_to?: string
          channels?: string[] | null
          code?: string | null
          created_at?: string
          eligible_tiers?: string[] | null
          ends_at?: string | null
          event_id?: string | null
          id?: string
          is_active?: boolean
          label?: string
          live_performance_id?: string | null
          min_quantity?: number
          movie_id?: string | null
          showing_id?: string | null
          starts_at?: string | null
          type?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_discounts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_discounts_live_performance_id_fkey"
            columns: ["live_performance_id"]
            isOneToOne: false
            referencedRelation: "live_performances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_discounts_movie_id_fkey"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_discounts_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          checkout_idempotency_key: string | null
          comp_recipient_email: string | null
          comp_recipient_name: string | null
          confirmation_channel: string | null
          confirmation_dismissed_at: string | null
          confirmation_dismissed_by: string | null
          confirmation_error: string | null
          confirmation_sent_at: string | null
          discount_amount: number
          discount_code: string | null
          discount_id: string | null
          discount_label: string | null
          id: string
          issued_by_user_id: string | null
          list_price: number | null
          order_token: string
          payment_error: string | null
          payment_method: string
          price: number
          processing_fee: number
          purchased_at: string
          qr_code: string | null
          refunded_at: string | null
          scanned_at: string | null
          seat_id: string | null
          showing_id: string
          sms_consent: boolean | null
          square_payment_id: string | null
          square_receipt_url: string | null
          square_refund_id: string | null
          status: string
          tax_amount: number
          tax_rate: number
          tier_id: string | null
          total_price: number
          user_id: string | null
        }
        Insert: {
          checkout_idempotency_key?: string | null
          comp_recipient_email?: string | null
          comp_recipient_name?: string | null
          confirmation_channel?: string | null
          confirmation_dismissed_at?: string | null
          confirmation_dismissed_by?: string | null
          confirmation_error?: string | null
          confirmation_sent_at?: string | null
          discount_amount?: number
          discount_code?: string | null
          discount_id?: string | null
          discount_label?: string | null
          id?: string
          issued_by_user_id?: string | null
          list_price?: number | null
          order_token?: string
          payment_error?: string | null
          payment_method?: string
          price: number
          processing_fee?: number
          purchased_at?: string
          qr_code?: string | null
          refunded_at?: string | null
          scanned_at?: string | null
          seat_id?: string | null
          showing_id: string
          sms_consent?: boolean | null
          square_payment_id?: string | null
          square_receipt_url?: string | null
          square_refund_id?: string | null
          status?: string
          tax_amount: number
          tax_rate?: number
          tier_id?: string | null
          total_price: number
          user_id?: string | null
        }
        Update: {
          checkout_idempotency_key?: string | null
          comp_recipient_email?: string | null
          comp_recipient_name?: string | null
          confirmation_channel?: string | null
          confirmation_dismissed_at?: string | null
          confirmation_dismissed_by?: string | null
          confirmation_error?: string | null
          confirmation_sent_at?: string | null
          discount_amount?: number
          discount_code?: string | null
          discount_id?: string | null
          discount_label?: string | null
          id?: string
          issued_by_user_id?: string | null
          list_price?: number | null
          order_token?: string
          payment_error?: string | null
          payment_method?: string
          price?: number
          processing_fee?: number
          purchased_at?: string
          qr_code?: string | null
          refunded_at?: string | null
          scanned_at?: string | null
          seat_id?: string | null
          showing_id?: string
          sms_consent?: boolean | null
          square_payment_id?: string | null
          square_receipt_url?: string | null
          square_refund_id?: string | null
          status?: string
          tax_amount?: number
          tax_rate?: number
          tier_id?: string | null
          total_price?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_discount_id_fkey"
            columns: ["discount_id"]
            isOneToOne: false
            referencedRelation: "ticket_discounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_seat_id_fkey"
            columns: ["seat_id"]
            isOneToOne: false
            referencedRelation: "seats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_showing_id_fkey"
            columns: ["showing_id"]
            isOneToOne: false
            referencedRelation: "showings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "showing_price_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_film_passes: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          batch_id: string | null
          checkout_idempotency_key: string | null
          created_at: string
          expires_at: string | null
          id: string
          pass_number: number
          pass_type_id: string
          payment_method: string
          price_paid: number | null
          purchased_at: string
          qr_code: string | null
          remaining_balance: number | null
          sold_by_user_id: string | null
          square_payment_id: string | null
          square_receipt_url: string | null
          status: string
          tax_paid: number
          user_id: string | null
        }
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          batch_id?: string | null
          checkout_idempotency_key?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          pass_number?: number
          pass_type_id: string
          payment_method?: string
          price_paid?: number | null
          purchased_at?: string
          qr_code?: string | null
          remaining_balance?: number | null
          sold_by_user_id?: string | null
          square_payment_id?: string | null
          square_receipt_url?: string | null
          status?: string
          tax_paid?: number
          user_id?: string | null
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          batch_id?: string | null
          checkout_idempotency_key?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          pass_number?: number
          pass_type_id?: string
          payment_method?: string
          price_paid?: number | null
          purchased_at?: string
          qr_code?: string | null
          remaining_balance?: number | null
          sold_by_user_id?: string | null
          square_payment_id?: string | null
          square_receipt_url?: string | null
          status?: string
          tax_paid?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_film_passes_activated_by_fkey"
            columns: ["activated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_film_passes_pass_type_id_fkey"
            columns: ["pass_type_id"]
            isOneToOne: false
            referencedRelation: "film_pass_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_film_passes_sold_by_user_id_fkey"
            columns: ["sold_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_film_passes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      venue_seats: {
        Row: {
          id: string
          seat_number: number
          seat_row: string
          seat_type: string
          section: string
          venue_id: string
        }
        Insert: {
          id?: string
          seat_number: number
          seat_row: string
          seat_type?: string
          section?: string
          venue_id: string
        }
        Update: {
          id?: string
          seat_number?: number
          seat_row?: string
          seat_type?: string
          section?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_seats_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          created_at: string
          description: string | null
          has_assigned_seating: boolean
          id: string
          is_active: boolean
          name: string
          total_seats: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          has_assigned_seating?: boolean
          id?: string
          is_active?: boolean
          name: string
          total_seats?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          has_assigned_seating?: boolean
          id?: string
          is_active?: boolean
          name?: string
          total_seats?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      import_archive_listings: {
        Args: { p_dry_run?: boolean }
        Returns: Json
      }
      archive_film_details: {
        Args: never
        Returns: {
          cast_members: string | null
          director: string | null
          genre: string | null
          movie_id: string
          rating: string | null
        }[]
      }
      activate_film_pass: {
        Args: {
          p_activated_by?: string
          p_order_id?: string
          p_pass_type_id?: string
          p_payment_method?: string
          p_price_paid?: number
          p_qr_code: string
          p_square_payment_id?: string
          p_user_id?: string
        }
        Returns: Json
      }
      admit_with_film_pass: {
        Args: {
          p_pass_code: string
          p_scanned_by?: string
          p_showing_id: string
        }
        Returns: Json
      }
      apply_production_template_to_showing: {
        Args: { p_showing_id: string }
        Returns: undefined
      }
      audit_bulk_begin: {
        Args: {
          p_action: string
          p_actor_id?: string
          p_details?: Json
          p_minutes?: number
          p_tables: string[]
        }
        Returns: string
      }
      audit_bulk_end: {
        Args: {
          p_action: string
          p_actor_id?: string
          p_details?: Json
          p_run_id: string
        }
        Returns: undefined
      }
      audit_is_secret_key: { Args: { p_key: string }; Returns: boolean }
      audit_redact: { Args: { p_value: Json }; Returns: Json }
      audit_uuid_or_null: { Args: { p_text: string }; Returns: string }
      canonical_tier_name: { Args: { raw: string }; Returns: string }
      check_in_ticket: {
        Args: { p_qr_code: string; p_showing_id?: string }
        Returns: Json
      }
      check_in_ticket_by_id: { Args: { p_ticket_id: string }; Returns: Json }
      undo_ticket_check_in: { Args: { p_ticket_id: string }; Returns: Json }
      check_rate_limit: {
        Args: {
          p_bucket: string
          p_identifier: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: Json
      }
      configure_square_catalog_guard: {
        Args: { p_service_key: string; p_url: string }
        Returns: string
      }
      create_ticket_order: {
        Args: {
          p_checkout_idempotency_key?: string
          p_code?: string
          p_comp_recipient_email?: string
          p_comp_recipient_name?: string
          p_order_token?: string
          p_payment_method: string
          p_showing_id: string
          p_sms_consent?: boolean
          p_square_payment_id?: string
          p_status?: string
          p_tickets: Json
          p_user_id: string
        }
        Returns: {
          checkout_idempotency_key: string | null
          comp_recipient_email: string | null
          comp_recipient_name: string | null
          confirmation_channel: string | null
          confirmation_dismissed_at: string | null
          confirmation_dismissed_by: string | null
          confirmation_error: string | null
          confirmation_sent_at: string | null
          discount_amount: number
          discount_code: string | null
          discount_id: string | null
          discount_label: string | null
          id: string
          issued_by_user_id: string | null
          list_price: number | null
          order_token: string
          payment_error: string | null
          payment_method: string
          price: number
          processing_fee: number
          purchased_at: string
          qr_code: string | null
          refunded_at: string | null
          scanned_at: string | null
          seat_id: string | null
          showing_id: string
          sms_consent: boolean | null
          square_payment_id: string | null
          square_receipt_url: string | null
          square_refund_id: string | null
          status: string
          tax_amount: number
          tax_rate: number
          tier_id: string | null
          total_price: number
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "tickets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      door_grace_window: { Args: never; Returns: string }
      get_contract_signature: {
        Args: { p_request_id: string }
        Returns: {
          algorithm: string
          applicant_name: string
          event_title: string
          public_key_b64: string
          signature_b64: string
          signed_at: string
          signed_by_name: string
          signed_by_title: string
          signed_pdf_sha256: string
        }[]
      }
      get_public_availability: {
        Args: { p_from: string; p_to: string }
        Returns: {
          day: string
          end_time: string
          is_public: boolean
          start_time: string
          title: string
        }[]
      }
      get_rental_request_by_token: {
        Args: { p_token: string }
        Returns: {
          accessibility_requirements: string | null
          activity_order: string | null
          admin_notes: string | null
          age_range: string | null
          applicant_name: string
          arrival_time: string | null
          contract_data: Json
          contract_status: string
          created_at: string
          departure_time: string | null
          email: string
          end_date: string | null
          equipment: Json | null
          event_description: string | null
          event_end_time: string | null
          event_start_time: string | null
          event_title: string
          expected_guests: number | null
          id: string
          invite_token: string | null
          is_public: boolean | null
          is_ticketed: boolean | null
          kenworthy_provides_media: boolean | null
          linked_event_id: string | null
          marquee_text: string | null
          media_notes: string | null
          needs_digital_ticketing: boolean | null
          organization_name: string | null
          phone: string | null
          proposed_date: string | null
          renter_provides_media: boolean | null
          secondary_contact_email: string | null
          secondary_contact_name: string | null
          secondary_contact_phone: string | null
          signature_serial: string | null
          signed_at: string | null
          signed_by: string | null
          signed_by_name: string | null
          signed_by_title: string | null
          signed_pdf_sha256: string | null
          special_needs: string | null
          square_invoice_created_at: string | null
          square_invoice_id: string | null
          square_invoice_status: string | null
          square_invoice_url: string | null
          status: Database["public"]["Enums"]["rental_request_status"]
          submitted_at: string
          updated_at: string
          venue_area: string | null
          wants_beer_wine: boolean | null
          wants_concessions: boolean | null
        }[]
        SetofOptions: {
          from: "*"
          to: "rental_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      host_attendees: {
        Args: { p_showing_id: string }
        Returns: {
          attendee_name: string
          checked_in: boolean
          is_comp: boolean
          purchased_at: string
          ticket_id: string
          ticket_type: string
        }[]
      }
      host_production_contracts: {
        Args: never
        Returns: {
          event_id: string | null
          live_performance_id: string | null
          movie_id: string | null
          request_id: string
          signed: boolean
          signed_at: string | null
          signed_by_name: string | null
          signed_pdf_path: string | null
        }[]
      }
      host_ticket_counts: {
        Args: { p_showing_ids: string[] }
        Returns: {
          checked_in: number
          comps: number
          showing_id: string
          sold: number
        }[]
      }
      host_ticket_types: {
        Args: { p_showing_ids: string[] }
        Returns: {
          discount_label: string | null
          showing_id: string
          sold: number
          ticket_type: string
        }[]
      }
      set_live_newsletter: { Args: { p_id: string | null }; Returns: undefined }
      set_live_program: { Args: { p_id: string | null }; Returns: undefined }
      set_production_contract: {
        Args: { p_kind: string; p_production_id: string; p_request_id: string | null }
        Returns: undefined
      }
      is_host_of: {
        Args: {
          _event_id: string
          _live_performance_id: string
          _movie_id: string
          _user_id: string
        }
        Returns: boolean
      }
      is_host_of_showing: {
        Args: { _showing_id: string; _user_id: string }
        Returns: boolean
      }
      is_protected_user: { Args: { _user_id: string }; Returns: boolean }
      link_blank_contract: {
        Args: {
          p_blank_id: string
          p_contract_data: Json
          p_new: Json
          p_patch: Json
          p_request_id: string | null
        }
        Returns: {
          invite_token: string
          request_id: string
        }[]
      }
      log_failed_staff_login: { Args: { p_email: string }; Returns: undefined }
      my_mfa_required: { Args: never; Returns: boolean }
      order_tax_cents: { Args: { base_cents: number }; Returns: number }
      price_ticket_order: {
        Args: {
          p_buyer?: string
          p_channel?: string
          p_code?: string
          p_showing_id: string
          p_tickets: Json
        }
        Returns: Database["public"]["CompositeTypes"]["priced_ticket"][]
        SetofOptions: {
          from: "*"
          to: "priced_ticket"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      processing_fee_cents: {
        Args: { channel: string; net_cents: number }
        Returns: number
      }
      qbo_disconnect: { Args: { p_environment?: string }; Returns: boolean }
      qbo_get_active_tokens: {
        Args: { p_environment?: string }
        Returns: {
          access_token: string
          connection_id: string
          realm_id: string
          refresh_token: string
          token_expires_at: string
        }[]
      }
      qbo_save_tokens: {
        Args: {
          p_access_token: string
          p_environment?: string
          p_expires_at: string
          p_realm_id: string
          p_refresh_token: string
        }
        Returns: string
      }
      qbo_save_tokens_service: {
        Args: {
          p_access_token: string
          p_environment?: string
          p_expires_at: string
          p_realm_id: string
          p_refresh_token: string
          p_user_id: string
        }
        Returns: string
      }
      quote_ticket_order: {
        Args: { p_channel?: string; p_showing_id: string; p_tickets: Json }
        Returns: Database["public"]["CompositeTypes"]["priced_ticket"][]
        SetofOptions: {
          from: "*"
          to: "priced_ticket"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      quote_ticket_order_coded: {
        Args: {
          p_buyer?: string
          p_channel?: string
          p_code?: string
          p_showing_id: string
          p_tickets: Json
        }
        Returns: Database["public"]["CompositeTypes"]["priced_ticket"][]
        SetofOptions: {
          from: "*"
          to: "priced_ticket"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ticket_discount_usage: {
        Args: { p_discount_ids: string[] }
        Returns: {
          discount_id: string
          orders: number
          tickets: number
        }[]
      }
      redeem_film_pass: {
        Args: { p_amount: number; p_pass_id: string; p_ticket_id: string }
        Returns: boolean
      }
      resolve_account_id: {
        Args: { p_source_key: string; p_source_type: string }
        Returns: string
      }
      round_half_even_div: { Args: { d: number; n: number }; Returns: number }
      run_square_catalog_guard_check: { Args: never; Returns: string }
      search_film_passes: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_sort?: string
          p_status?: string
        }
        Returns: Json
      }
      set_showing_price_tiers: {
        Args: { p_showing_id: string; p_tiers: Json }
        Returns: {
          color: string
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          max_tickets: number | null
          price: number
          showing_id: string
          tier_name: string
        }[]
      }
      showing_attendees: {
        Args: { p_showing_ids: string[] }
        Returns: {
          display_name: string
          email: string
          phone: string
          ticket_id: string
        }[]
      }
      showing_availability: {
        Args: { p_showing_id: string }
        Returns: {
          available: number
          held: number
          requires_seat_selection: boolean
          taken_seat_ids: string[]
          tiers: Json
          total_seats: number
        }[]
      }
      showing_ends_at: {
        Args: { s: Database["public"]["Tables"]["showings"]["Row"] }
        Returns: string
      }
      ticket_discount_cents: {
        Args: {
          p_eligible_tiers?: string[]
          p_list_cents: number[]
          p_min_quantity: number
          p_tiers?: string[]
          p_type: string
          p_value: number
        }
        Returns: number
      }
      showing_ticket_counts: {
        Args: never
        Returns: {
          showing_id: string | null
          sold: number
          scanned: number
        }[]
      }
      showing_ticket_type_counts: {
        Args: never
        Returns: {
          showing_id: string
          tier_name: string | null
          display_order: number | null
          max_tickets: number | null
          sold: number
        }[]
      }
      square_door_admission_review: {
        Args: { p_from: string; p_to: string }
        Returns: {
          order_id: string
          line_uid: string
          rung_at: string
          item_name: string
          variation_name: string | null
          admitted: number
          showing_id: string | null
          showing_start: string | null
          showing_title: string | null
          how: string | null
          candidates: number
          note: string | null
        }[]
      }
      square_door_admissions: {
        Args: { p_showing_ids: string[] }
        Returns: {
          showing_id: string
          item_name: string
          admitted: number
        }[]
      }
      square_pass_sales: {
        Args: { p_from?: string | null; p_to?: string | null }
        Returns: {
          item_id: string
          item_name: string
          first_sale: string | null
          last_sale: string | null
          sold: number
          refunded: number
          register: number
          square_online: number
          website: number
          payment_link: number
          invoice: number
          net_sales_cents: number
        }[]
      }
      square_report_bucket: { Args: { p_category: string }; Returns: string }
      square_report_category: {
        Args: { p_category: string; p_item: string }
        Returns: string
      }
      square_sales_by_category: {
        Args: { p_from: string; p_to: string }
        Returns: {
          bucket: string
          category: string
          quantity: number
          gross_cents: number
          discount_cents: number
          returned_cents: number
          net_cents: number
        }[]
      }
      square_sales_by_day: {
        Args: { p_from: string; p_to: string }
        Returns: {
          sale_date: string
          tickets_cents: number
          concessions_cents: number
          passes_cents: number
          rentals_cents: number
          other_cents: number
          net_cents: number
        }[]
      }
      square_sales_by_item: {
        Args: { p_from: string; p_to: string; p_category: string }
        Returns: {
          item_name: string
          quantity: number
          gross_cents: number
          discount_cents: number
          returned_cents: number
          net_cents: number
        }[]
      }
      ticket_hold_window: { Args: never; Returns: string }
    }
    Enums: {
      app_role: "admin" | "regular_user" | "staff" | "host" | "superadmin"
      coa_account_type:
        | "income"
        | "contra_income"
        | "expense"
        | "contra_expense"
        | "other_income"
        | "other_expense"
      dvd_rental_status:
        | "reserved"
        | "checked_out"
        | "returned"
        | "overdue"
        | "cancelled"
      event_ticket_type: "ticketed" | "rsvp" | "info_only"
      live_event_type:
        | "concert"
        | "stand_up_comedy"
        | "theatre"
        | "dance"
        | "film_screening"
        | "community_event"
      live_performance_subcategory:
        | "concert"
        | "stand_up_comedy"
        | "theatre"
        | "dance"
      rental_request_status:
        | "pending"
        | "reviewing"
        | "approved"
        | "declined"
        | "archived"
    }
    CompositeTypes: {
      priced_ticket: {
        seq: number | null
        seat_id: string | null
        tier_id: string | null
        tier_name: string | null
        list_price: number | null
        discount_amount: number | null
        price: number | null
        tax_amount: number | null
        total_price: number | null
        discount_id: string | null
        discount_label: string | null
        order_list_subtotal: number | null
        order_discount: number | null
        order_subtotal: number | null
        order_tax: number | null
        order_total: number | null
        order_processing_fee: number | null
        order_grand_total: number | null
        production_title: string | null
        production_category: string | null
        promo_code: string | null
        promo_status: string | null
        promo_min_quantity: number | null
      }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "regular_user", "staff", "host", "superadmin"],
      coa_account_type: [
        "income",
        "contra_income",
        "expense",
        "contra_expense",
        "other_income",
        "other_expense",
      ],
      dvd_rental_status: [
        "reserved",
        "checked_out",
        "returned",
        "overdue",
        "cancelled",
      ],
      event_ticket_type: ["ticketed", "rsvp", "info_only"],
      live_event_type: [
        "concert",
        "stand_up_comedy",
        "theatre",
        "dance",
        "film_screening",
        "community_event",
      ],
      live_performance_subcategory: [
        "concert",
        "stand_up_comedy",
        "theatre",
        "dance",
      ],
      rental_request_status: [
        "pending",
        "reviewing",
        "approved",
        "declined",
        "archived",
      ],
    },
  },
} as const
