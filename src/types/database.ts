
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": number,"metadata": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: never,"metadata"?: NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"metadata"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_notification_reads": {
                  Row: {
                    "seen_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "seen_id"?: number,"user_id": string
                  }
                  Update: {
                    "seen_id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_notification_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_notifications": {
                  Row: {
                    "created_at": string,"id": number,"kind": string,"link": string,"permission": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"kind": string,"link": string,"permission": string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"kind"?: string,"link"?: string,"permission"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_notifications_permission_fkey"
      columns: ["permission"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    }
                  ]
                },"booking_guests": {
                  Row: {
                    "booking_id": string,"full_name": string,"id": string,"is_lead": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id": string,"full_name": string,"id"?: string,"is_lead"?: boolean
                  }
                  Update: {
                    "booking_id"?: string,"full_name"?: string,"id"?: string,"is_lead"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_guests_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_nights": {
                  Row: {
                    "booking_id": string,"price_minor": number,"room_type_id": string,"rooms": number,"stay_date": string,"tax_minor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id": string,"price_minor": number,"room_type_id": string,"rooms": number,"stay_date": string,"tax_minor": number
                  }
                  Update: {
                    "booking_id"?: string,"price_minor"?: number,"room_type_id"?: string,"rooms"?: number,"stay_date"?: string,"tax_minor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_nights_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_nights_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_rooms": {
                  Row: {
                    "assigned_at": string,"assigned_by": string | null,"booking_id": string,"room_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"booking_id": string,"room_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"booking_id"?: string,"room_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_rooms_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_rooms_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_rooms_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_sources": {
                  Row: {
                    "code": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"id"?: string,"name": string
                  }
                  Update: {
                    "code"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bookings": {
                  Row: {
                    "adults": number,"cancel_reason": string | null,"cancellation_policy": string,"cancelled_at": string | null,"check_in": string,"check_out": string,"checked_in_at": string | null,"checked_out_at": string | null,"children": number,"confirmed_at": string | null,"created_at": string,"created_by": string | null,"currency": string,"customer_id": string | null,"external_reservation_id": string | null,"guest_email": string | null,"guest_name": string | null,"guest_phone": string | null,"id": string,"meal_plan": Database["public"]['Enums']["meal_plan"],"ota_connection_id": string | null,"ota_last_event_at": string | null,"ota_payment_model": string | null,"overbooked": boolean,"rate_plan_id": string,"rate_plan_name": string,"reference": string,"resort_id": string,"room_type_id": string,"room_type_name": string,"rooms_count": number,"source_id": string,"special_requests": string,"staff_note": string,"status": Database["public"]['Enums']["booking_status"],"subtotal_minor": number,"tax_minor": number,"total_minor": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adults": number,"cancel_reason"?: string | null,"cancellation_policy"?: string,"cancelled_at"?: string | null,"check_in": string,"check_out": string,"checked_in_at"?: string | null,"checked_out_at"?: string | null,"children"?: number,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"external_reservation_id"?: string | null,"guest_email"?: string | null,"guest_name"?: string | null,"guest_phone"?: string | null,"id"?: string,"meal_plan": Database["public"]['Enums']["meal_plan"],"ota_connection_id"?: string | null,"ota_last_event_at"?: string | null,"ota_payment_model"?: string | null,"overbooked"?: boolean,"rate_plan_id": string,"rate_plan_name": string,"reference": string,"resort_id"?: string,"room_type_id": string,"room_type_name": string,"rooms_count": number,"source_id": string,"special_requests"?: string,"staff_note"?: string,"status": Database["public"]['Enums']["booking_status"],"subtotal_minor": number,"tax_minor": number,"total_minor": number,"updated_at"?: string
                  }
                  Update: {
                    "adults"?: number,"cancel_reason"?: string | null,"cancellation_policy"?: string,"cancelled_at"?: string | null,"check_in"?: string,"check_out"?: string,"checked_in_at"?: string | null,"checked_out_at"?: string | null,"children"?: number,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"customer_id"?: string | null,"external_reservation_id"?: string | null,"guest_email"?: string | null,"guest_name"?: string | null,"guest_phone"?: string | null,"id"?: string,"meal_plan"?: Database["public"]['Enums']["meal_plan"],"ota_connection_id"?: string | null,"ota_last_event_at"?: string | null,"ota_payment_model"?: string | null,"overbooked"?: boolean,"rate_plan_id"?: string,"rate_plan_name"?: string,"reference"?: string,"resort_id"?: string,"room_type_id"?: string,"room_type_name"?: string,"rooms_count"?: number,"source_id"?: string,"special_requests"?: string,"staff_note"?: string,"status"?: Database["public"]['Enums']["booking_status"],"subtotal_minor"?: number,"tax_minor"?: number,"total_minor"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_ota_connection_id_fkey"
      columns: ["ota_connection_id"]
isOneToOne: false
      referencedRelation: "ota_connections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_rate_plan_id_fkey"
      columns: ["rate_plan_id"]
isOneToOne: false
      referencedRelation: "rate_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_resort_id_fkey"
      columns: ["resort_id"]
isOneToOne: false
      referencedRelation: "resorts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "booking_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"cms_pages": {
                  Row: {
                    "canonical_url": string | null,"created_at": string,"created_by": string | null,"id": string,"nav_order": number,"no_index": boolean,"og_image_id": string | null,"published_at": string | null,"published_content": Json | null,"seo_description": string | null,"seo_title": string | null,"show_in_nav": boolean,"slug": string,"status": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "canonical_url"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"nav_order"?: number,"no_index"?: boolean,"og_image_id"?: string | null,"published_at"?: string | null,"published_content"?: Json | null,"seo_description"?: string | null,"seo_title"?: string | null,"show_in_nav"?: boolean,"slug": string,"status"?: string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "canonical_url"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"nav_order"?: number,"no_index"?: boolean,"og_image_id"?: string | null,"published_at"?: string | null,"published_content"?: Json | null,"seo_description"?: string | null,"seo_title"?: string | null,"show_in_nav"?: boolean,"slug"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cms_pages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cms_pages_og_image_id_fkey"
      columns: ["og_image_id"]
isOneToOne: false
      referencedRelation: "media_library"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cms_pages_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cms_sections": {
                  Row: {
                    "content_json": NonNullable<Json>,"created_at": string,"id": string,"page_id": string,"section_type": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_json"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"page_id": string,"section_type": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "content_json"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"page_id"?: string,"section_type"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cms_sections_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "cms_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_inventory": {
                  Row: {
                    "id": string,"manual_adjustment": number,"out_of_order": number,"room_type_id": string,"stay_date": string,"total_rooms": number | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"manual_adjustment"?: number,"out_of_order"?: number,"room_type_id": string,"stay_date": string,"total_rooms"?: number | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: string,"manual_adjustment"?: number,"out_of_order"?: number,"room_type_id"?: string,"stay_date"?: string,"total_rooms"?: number | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_inventory_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_inventory_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_rates": {
                  Row: {
                    "closed_to_arrival": boolean,"id": string,"min_stay": number,"price_minor": number,"rate_plan_id": string,"stay_date": string,"stop_sell": boolean,"tax_rule": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_to_arrival"?: boolean,"id"?: string,"min_stay"?: number,"price_minor": number,"rate_plan_id": string,"stay_date": string,"stop_sell"?: boolean,"tax_rule"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "closed_to_arrival"?: boolean,"id"?: string,"min_stay"?: number,"price_minor"?: number,"rate_plan_id"?: string,"stay_date"?: string,"stop_sell"?: boolean,"tax_rule"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_rates_rate_plan_id_fkey"
      columns: ["rate_plan_id"]
isOneToOne: false
      referencedRelation: "rate_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_rates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"enquiries": {
                  Row: {
                    "check_in": string | null,"check_out": string | null,"created_at": string,"email": string | null,"guests": number | null,"handled_at": string | null,"handled_by": string | null,"id": string,"message": string,"name": string,"phone": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "check_in"?: string | null,"check_out"?: string | null,"created_at"?: string,"email"?: string | null,"guests"?: number | null,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message": string,"name": string,"phone": string,"status"?: string
                  }
                  Update: {
                    "check_in"?: string | null,"check_out"?: string | null,"created_at"?: string,"email"?: string | null,"guests"?: number | null,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message"?: string,"name"?: string,"phone"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enquiries_handled_by_fkey"
      columns: ["handled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"facilities": {
                  Row: {
                    "created_at": string,"description": string,"icon": string,"id": string,"image_id": string | null,"is_published": boolean,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"icon"?: string,"id"?: string,"image_id"?: string | null,"is_published"?: boolean,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"icon"?: string,"id"?: string,"image_id"?: string | null,"is_published"?: boolean,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "facilities_image_id_fkey"
      columns: ["image_id"]
isOneToOne: false
      referencedRelation: "media_library"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_holds": {
                  Row: {
                    "booking_id": string,"expires_at": string,"release_reason": string | null,"released_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id": string,"expires_at": string,"release_reason"?: string | null,"released_at"?: string | null
                  }
                  Update: {
                    "booking_id"?: string,"expires_at"?: string,"release_reason"?: string | null,"released_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_holds_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: true
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"media_library": {
                  Row: {
                    "alt_text": string,"created_at": string,"file_name": string,"height": number | null,"id": string,"mime_type": string,"size_bytes": number,"storage_bucket": string,"storage_path": string,"updated_at": string,"uploaded_by": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string,"created_at"?: string,"file_name": string,"height"?: number | null,"id"?: string,"mime_type": string,"size_bytes": number,"storage_bucket"?: string,"storage_path": string,"updated_at"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "alt_text"?: string,"created_at"?: string,"file_name"?: string,"height"?: number | null,"id"?: string,"mime_type"?: string,"size_bytes"?: number,"storage_bucket"?: string,"storage_path"?: string,"updated_at"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_library_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ota_connections": {
                  Row: {
                    "created_at": string,"id": string,"last_sync_at": string | null,"name": string,"property_external_id": string,"provider": string,"secret_reference": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_sync_at"?: string | null,"name": string,"property_external_id": string,"provider": string,"secret_reference": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_sync_at"?: string | null,"name"?: string,"property_external_id"?: string,"provider"?: string,"secret_reference"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ota_events": {
                  Row: {
                    "attempts": number,"booking_id": string | null,"connection_id": string,"event_type": string,"external_event_id": string,"id": string,"outcome": string | null,"payload": NonNullable<Json>,"processed_at": string | null,"processing_status": string,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"booking_id"?: string | null,"connection_id": string,"event_type": string,"external_event_id": string,"id"?: string,"outcome"?: string | null,"payload": NonNullable<Json>,"processed_at"?: string | null,"processing_status"?: string,"received_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"booking_id"?: string | null,"connection_id"?: string,"event_type"?: string,"external_event_id"?: string,"id"?: string,"outcome"?: string | null,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"processing_status"?: string,"received_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ota_events_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ota_events_connection_id_fkey"
      columns: ["connection_id"]
isOneToOne: false
      referencedRelation: "ota_connections"
      referencedColumns: ["id"]
    }
                  ]
                },"ota_mappings": {
                  Row: {
                    "connection_id": string,"created_at": string,"external_rate_id": string,"external_room_id": string,"id": string,"rate_plan_id": string,"room_type_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "connection_id": string,"created_at"?: string,"external_rate_id": string,"external_room_id": string,"id"?: string,"rate_plan_id": string,"room_type_id": string,"updated_at"?: string
                  }
                  Update: {
                    "connection_id"?: string,"created_at"?: string,"external_rate_id"?: string,"external_room_id"?: string,"id"?: string,"rate_plan_id"?: string,"room_type_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ota_mappings_connection_id_fkey"
      columns: ["connection_id"]
isOneToOne: false
      referencedRelation: "ota_connections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ota_mappings_rate_plan_id_fkey"
      columns: ["rate_plan_id"]
isOneToOne: false
      referencedRelation: "rate_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ota_mappings_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    }
                  ]
                },"ota_sync_logs": {
                  Row: {
                    "action": string,"connection_id": string,"created_at": string,"date_from": string,"date_to": string,"id": string,"next_attempt_at": string,"rate_plan_id": string | null,"request_summary": Json | null,"response_summary": string | null,"retry_count": number,"room_type_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"connection_id": string,"created_at"?: string,"date_from": string,"date_to": string,"id"?: string,"next_attempt_at"?: string,"rate_plan_id"?: string | null,"request_summary"?: Json | null,"response_summary"?: string | null,"retry_count"?: number,"room_type_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "action"?: string,"connection_id"?: string,"created_at"?: string,"date_from"?: string,"date_to"?: string,"id"?: string,"next_attempt_at"?: string,"rate_plan_id"?: string | null,"request_summary"?: Json | null,"response_summary"?: string | null,"retry_count"?: number,"room_type_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ota_sync_logs_connection_id_fkey"
      columns: ["connection_id"]
isOneToOne: false
      referencedRelation: "ota_connections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ota_sync_logs_rate_plan_id_fkey"
      columns: ["rate_plan_id"]
isOneToOne: false
      referencedRelation: "rate_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ota_sync_logs_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_events": {
                  Row: {
                    "event_id": string,"event_type": string,"outcome": string,"payment_id": string | null,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"event_type": string,"outcome": string,"payment_id"?: string | null,"received_at"?: string
                  }
                  Update: {
                    "event_id"?: string,"event_type"?: string,"outcome"?: string,"payment_id"?: string | null,"received_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_events_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_minor": number,"booking_id": string,"created_at": string,"currency": string,"failure_reason": string | null,"id": string,"method": string | null,"provider": string,"provider_order_id": string,"provider_payment_id": string | null,"review_reason": string | null,"reviewed_at": string | null,"status": Database["public"]['Enums']["payment_status"],"updated_at": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"booking_id": string,"created_at"?: string,"currency"?: string,"failure_reason"?: string | null,"id"?: string,"method"?: string | null,"provider": string,"provider_order_id": string,"provider_payment_id"?: string | null,"review_reason"?: string | null,"reviewed_at"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"verified_at"?: string | null
                  }
                  Update: {
                    "amount_minor"?: number,"booking_id"?: string,"created_at"?: string,"currency"?: string,"failure_reason"?: string | null,"id"?: string,"method"?: string | null,"provider"?: string,"provider_order_id"?: string,"provider_payment_id"?: string | null,"review_reason"?: string | null,"reviewed_at"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "code": string,"description": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string
                  }
                  Update: {
                    "code"?: string,"description"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"is_active": boolean,"phone": string | null,"role": Database["public"]['Enums']["app_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id": string,"is_active"?: boolean,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"is_active"?: boolean,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Relationships: [
                    
                  ]
                },"rate_plans": {
                  Row: {
                    "active": boolean,"cancellation_policy": string,"created_at": string,"id": string,"meal_plan": Database["public"]['Enums']["meal_plan"],"name": string,"room_type_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cancellation_policy"?: string,"created_at"?: string,"id"?: string,"meal_plan"?: Database["public"]['Enums']["meal_plan"],"name": string,"room_type_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"cancellation_policy"?: string,"created_at"?: string,"id"?: string,"meal_plan"?: Database["public"]['Enums']["meal_plan"],"name"?: string,"room_type_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rate_plans_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "amount_minor": number,"created_at": string,"created_by": string | null,"failure_reason": string | null,"id": string,"payment_id": string,"processed_at": string | null,"provider_refund_id": string | null,"reason": string,"status": Database["public"]['Enums']["refund_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"created_by"?: string | null,"failure_reason"?: string | null,"id"?: string,"payment_id": string,"processed_at"?: string | null,"provider_refund_id"?: string | null,"reason": string,"status"?: Database["public"]['Enums']["refund_status"]
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"created_by"?: string | null,"failure_reason"?: string | null,"id"?: string,"payment_id"?: string,"processed_at"?: string | null,"provider_refund_id"?: string | null,"reason"?: string,"status"?: Database["public"]['Enums']["refund_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"resorts": {
                  Row: {
                    "address": string | null,"created_at": string,"currency": string,"email": string | null,"id": string,"name": string,"phone": string | null,"slug": string,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"currency"?: string,"email"?: string | null,"id"?: string,"name": string,"phone"?: string | null,"slug": string,"timezone"?: string
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"currency"?: string,"email"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null,"slug"?: string,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_permissions": {
                  Row: {
                    "permission": string,"role": Database["public"]['Enums']["app_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "permission": string,"role": Database["public"]['Enums']["app_role"]
                  }
                  Update: {
                    "permission"?: string,"role"?: Database["public"]['Enums']["app_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_fkey"
      columns: ["permission"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    }
                  ]
                },"room_type_images": {
                  Row: {
                    "media_id": string,"room_type_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "media_id": string,"room_type_id": string,"sort_order"?: number
                  }
                  Update: {
                    "media_id"?: string,"room_type_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "room_type_images_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "media_library"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "room_type_images_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    }
                  ]
                },"room_types": {
                  Row: {
                    "active": boolean,"amenities": (string)[],"created_at": string,"description": string,"id": string,"max_adults": number,"max_children": number,"max_occupancy": number,"name": string,"resort_id": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"amenities"?: (string)[],"created_at"?: string,"description"?: string,"id"?: string,"max_adults": number,"max_children"?: number,"max_occupancy": number,"name": string,"resort_id"?: string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"amenities"?: (string)[],"created_at"?: string,"description"?: string,"id"?: string,"max_adults"?: number,"max_children"?: number,"max_occupancy"?: number,"name"?: string,"resort_id"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "room_types_resort_id_fkey"
      columns: ["resort_id"]
isOneToOne: false
      referencedRelation: "resorts"
      referencedColumns: ["id"]
    }
                  ]
                },"rooms": {
                  Row: {
                    "created_at": string,"floor": string,"id": string,"notes": string,"resort_id": string,"room_number": string,"room_type_id": string,"status": Database["public"]['Enums']["room_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"floor"?: string,"id"?: string,"notes"?: string,"resort_id"?: string,"room_number": string,"room_type_id": string,"status"?: Database["public"]['Enums']["room_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"floor"?: string,"id"?: string,"notes"?: string,"resort_id"?: string,"room_number"?: string,"room_type_id"?: string,"status"?: Database["public"]['Enums']["room_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rooms_resort_id_fkey"
      columns: ["resort_id"]
isOneToOne: false
      referencedRelation: "resorts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rooms_room_type_id_fkey"
      columns: ["room_type_id"]
isOneToOne: false
      referencedRelation: "room_types"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "is_public": boolean,"setting_key": string,"setting_value": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "is_public"?: boolean,"setting_key": string,"setting_value"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "is_public"?: boolean,"setting_key"?: string,"setting_value"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "assign_booking_rooms":
{ Args: { "p_booking_id": string,"p_room_ids": (string)[] }; Returns: undefined
                           },
"cancel_booking":
{ Args: { "p_booking_id": string,"p_reason": string }; Returns: undefined
                           },
"change_hold_rate_plan":
{ Args: { "p_booking_id": string,"p_rate_plan_id": string }; Returns: undefined
                           },
"check_in_booking":
{ Args: { "p_booking_id": string }; Returns: undefined
                           },
"check_out_booking":
{ Args: { "p_booking_id": string }; Returns: undefined
                           },
"complete_booking":
{ Args: { "p_booking_id": string,"p_guest_email": string,"p_guest_name": string,"p_guest_phone": string,"p_special_requests": string }; Returns: undefined
                           },
"confirm_booking":
{ Args: { "p_booking_id": string,"p_note": string }; Returns: undefined
                           },
"create_booking_hold":
{ Args: { "p_adults": number,"p_check_in": string,"p_check_out": string,"p_children": number,"p_rate_plan_id": string,"p_rooms": number }; Returns: {
              "booking_id": string,"expires_at": string,"reference": string,"total_minor": number
            }[]
                           },
"current_app_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"get_my_permissions":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"has_permission":
{ Args: { "p": string }; Returns: boolean
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"inventory_calendar":
{ Args: { "p_from": string,"p_room_type_id": string,"p_to": string }; Returns: {
              "available": number,"booked": number,"is_default_total": boolean,"manual_adjustment": number,"out_of_order": number,"stay_date": string,"total_rooms": number
            }[]
                           },
"is_admin_panel_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"list_guests":
{ Args: { "p_id"?: string,"p_page"?: number,"p_search"?: string }; Returns: {
              "created_at": string,"email": string,"full_name": string,"id": string,"phone": string,"total_count": number
            }[]
                           },
"mark_payment_reviewed":
{ Args: { "p_payment_id": string }; Returns: undefined
                           },
"media_usage":
{ Args: { "p_media_id": string }; Returns: {
              "kind": string,"label": string
            }[]
                           },
"open_payment_order":
{ Args: { "p_booking_id": string }; Returns: {
              "amount_minor": number,"provider_order_id": string
            }[]
                           },
"ota_apply_reservation":
{ Args: { "p_event_id": string }; Returns: {
              "booking_id": string,"outcome": string,"status": string
            }[]
                           },
"ota_claim_sync_batch":
{ Args: { "p_limit": number }; Returns: {
              "action": string,
"connection_id": string,
"created_at": string,
"date_from": string,
"date_to": string,
"id": string,
"next_attempt_at": string,
"rate_plan_id": string | null,
"request_summary": Json | null,
"response_summary": string | null,
"retry_count": number,
"room_type_id": string,
"status": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "ota_sync_logs"
        isOneToOne: false
        isSetofReturn: true
      } },
"ota_finish_sync":
{ Args: { "p_id": string,"p_ok": boolean,"p_response": string,"p_retryable": boolean }; Returns: undefined
                           },
"ota_request_full_sync":
{ Args: { "p_connection_id": string }; Returns: number
                           },
"ota_retry":
{ Args: { "p_id": string,"p_kind": string }; Returns: string
                           },
"ota_sync_payload":
{ Args: { "p_id": string }; Returns: Json
                           },
"quote_hold_rate_plans":
{ Args: { "p_booking_id": string }; Returns: {
              "meal_plan": Database["public"]['Enums']["meal_plan"],"rate_plan_id": string,"rate_plan_name": string,"subtotal_minor": number,"tax_minor": number,"total_minor": number
            }[]
                           },
"record_payment_captured":
{ Args: { "p_amount_minor": number,"p_currency": string,"p_method": string,"p_order_id": string,"p_payment_id": string }; Returns: string
                           },
"record_payment_failed":
{ Args: { "p_order_id": string,"p_payment_id": string,"p_reason": string }; Returns: undefined
                           },
"record_payment_order":
{ Args: { "p_amount_minor": number,"p_booking_id": string,"p_order_id": string,"p_provider": string }; Returns: undefined
                           },
"record_refund_result":
{ Args: { "p_failure": string,"p_provider_refund_id": string,"p_refund_id": string,"p_status": Database["public"]['Enums']["refund_status"] }; Returns: boolean
                           },
"request_refund":
{ Args: { "p_amount_minor": number,"p_payment_id": string,"p_reason": string }; Returns: string
                           },
"search_availability":
{ Args: { "p_adults": number,"p_check_in": string,"p_check_out": string,"p_children": number,"p_rooms": number }; Returns: {
              "meal_plan": Database["public"]['Enums']["meal_plan"],"nights": number,"rate_plan_id": string,"rate_plan_name": string,"room_type_id": string,"room_type_name": string,"room_type_slug": string,"rooms_left": number,"subtotal_minor": number,"tax_minor": number,"total_minor": number
            }[]
                           },
"staff_create_booking":
{ Args: { "p_adults": number,"p_check_in": string,"p_check_out": string,"p_children": number,"p_customer_id"?: string,"p_guest_email": string,"p_guest_name": string,"p_guest_phone": string,"p_rate_plan_id": string,"p_rooms": number,"p_source_code": string,"p_special_requests": string }; Returns: {
              "booking_id": string,"reference": string
            }[]
                           }
          }
          Enums: {
            "app_role": "customer"|"front_desk"|"editor"|"manager"|"admin","booking_status": "hold"|"pending_payment"|"confirmed"|"cancelled"|"failed"|"expired"|"checked_in"|"checked_out","meal_plan": "room_only"|"breakfast"|"half_board"|"full_board","payment_status": "created"|"paid"|"failed","refund_status": "pending"|"processed"|"failed","room_status": "clean"|"dirty"|"out_of_order"|"retired"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["customer", "front_desk", "editor", "manager", "admin"],"booking_status": ["hold", "pending_payment", "confirmed", "cancelled", "failed", "expired", "checked_in", "checked_out"],"meal_plan": ["room_only", "breakfast", "half_board", "full_board"],"payment_status": ["created", "paid", "failed"],"refund_status": ["pending", "processed", "failed"],"room_status": ["clean", "dirty", "out_of_order", "retired"]
          }
        }
} as const
