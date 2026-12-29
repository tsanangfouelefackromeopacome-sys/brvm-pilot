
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
            "actor_reviews": {
                  Row: {
                    "actor_id": string,"comment": string | null,"created_at": string,"moderated_at": string | null,"moderated_by": string | null,"rating": number,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"comment"?: string | null,"created_at"?: string,"moderated_at"?: string | null,"moderated_by"?: string | null,"rating": number,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "actor_id"?: string,"comment"?: string | null,"created_at"?: string,"moderated_at"?: string | null,"moderated_by"?: string | null,"rating"?: number,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "actor_reviews_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "market_actors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "actor_reviews_moderated_by_fkey"
      columns: ["moderated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "actor_reviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_logs": {
                  Row: {
                    "action": string,"admin_id": string | null,"created_at": string,"details": NonNullable<Json>,"entity_id": string | null,"entity_type": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_logs_admin_id_fkey"
      columns: ["admin_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_conversations": {
                  Row: {
                    "created_at": string,"id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_conversations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_messages": {
                  Row: {
                    "content": string,"conversation_id": string,"created_at": string,"id": string,"input_tokens": number | null,"model": string | null,"output_tokens": number | null,"provider": string | null,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"conversation_id": string,"created_at"?: string,"id"?: string,"input_tokens"?: number | null,"model"?: string | null,"output_tokens"?: number | null,"provider"?: string | null,"role": string,"user_id"?: string
                  }
                  Update: {
                    "content"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: string,"input_tokens"?: number | null,"model"?: string | null,"output_tokens"?: number | null,"provider"?: string | null,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_events": {
                  Row: {
                    "created_at": string,"entity_id": string | null,"entity_type": string | null,"event_type": string,"id": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"event_type": string,"id"?: never,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"event_type"?: string,"id"?: never,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"backup_runs": {
                  Row: {
                    "archive": string,"id": number,"ran_at": string,"size_bytes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archive": string,"id"?: never,"ran_at"?: string,"size_bytes": number
                  }
                  Update: {
                    "archive"?: string,"id"?: never,"ran_at"?: string,"size_bytes"?: number
                  }
                  Relationships: [
                    
                  ]
                },"bond_news": {
                  Row: {
                    "bond_id": string,"news_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bond_id": string,"news_id": string
                  }
                  Update: {
                    "bond_id"?: string,"news_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bond_news_bond_id_fkey"
      columns: ["bond_id"]
isOneToOne: false
      referencedRelation: "bonds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bond_news_news_id_fkey"
      columns: ["news_id"]
isOneToOne: false
      referencedRelation: "news_articles"
      referencedColumns: ["id"]
    }
                  ]
                },"bond_quotes": {
                  Row: {
                    "accrued_coupon": number | null,"bond_id": string,"nominal_value": number | null,"previous_price": number | null,"price": number | null,"reference_price": number | null,"session_date": string,"traded_value": number,"volume": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accrued_coupon"?: number | null,"bond_id": string,"nominal_value"?: number | null,"previous_price"?: number | null,"price"?: number | null,"reference_price"?: number | null,"session_date": string,"traded_value"?: number,"volume"?: number
                  }
                  Update: {
                    "accrued_coupon"?: number | null,"bond_id"?: string,"nominal_value"?: number | null,"previous_price"?: number | null,"price"?: number | null,"reference_price"?: number | null,"session_date"?: string,"traded_value"?: number,"volume"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "bond_quotes_bond_id_fkey"
      columns: ["bond_id"]
isOneToOne: false
      referencedRelation: "bonds"
      referencedColumns: ["id"]
    }
                  ]
                },"bonds": {
                  Row: {
                    "accrued_coupon": number | null,"accrued_on": string | null,"amortization": string | null,"announced_listing_date": string | null,"coupon_rate": number | null,"created_at": string,"end_year": number | null,"ex_coupon": boolean,"family": string | null,"first_seen_on": string | null,"id": string,"issue_date": string | null,"issuer_type": string | null,"last_coupon_amount": number | null,"last_coupon_date": string | null,"last_price": number | null,"last_seen_on": string | null,"last_traded_on": string | null,"maturity_date": string | null,"name": string,"next_coupon_amount": number | null,"next_coupon_date": string | null,"nominal_value": number | null,"periodicity": string | null,"previous_price": number | null,"reference_on": string | null,"reference_price": number | null,"reference_source": string | null,"start_year": number | null,"status": string,"suspended": boolean,"symbol": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accrued_coupon"?: number | null,"accrued_on"?: string | null,"amortization"?: string | null,"announced_listing_date"?: string | null,"coupon_rate"?: number | null,"created_at"?: string,"end_year"?: number | null,"ex_coupon"?: boolean,"family"?: string | null,"first_seen_on"?: string | null,"id"?: string,"issue_date"?: string | null,"issuer_type"?: string | null,"last_coupon_amount"?: number | null,"last_coupon_date"?: string | null,"last_price"?: number | null,"last_seen_on"?: string | null,"last_traded_on"?: string | null,"maturity_date"?: string | null,"name": string,"next_coupon_amount"?: number | null,"next_coupon_date"?: string | null,"nominal_value"?: number | null,"periodicity"?: string | null,"previous_price"?: number | null,"reference_on"?: string | null,"reference_price"?: number | null,"reference_source"?: string | null,"start_year"?: number | null,"status"?: string,"suspended"?: boolean,"symbol": string,"updated_at"?: string
                  }
                  Update: {
                    "accrued_coupon"?: number | null,"accrued_on"?: string | null,"amortization"?: string | null,"announced_listing_date"?: string | null,"coupon_rate"?: number | null,"created_at"?: string,"end_year"?: number | null,"ex_coupon"?: boolean,"family"?: string | null,"first_seen_on"?: string | null,"id"?: string,"issue_date"?: string | null,"issuer_type"?: string | null,"last_coupon_amount"?: number | null,"last_coupon_date"?: string | null,"last_price"?: number | null,"last_seen_on"?: string | null,"last_traded_on"?: string | null,"maturity_date"?: string | null,"name"?: string,"next_coupon_amount"?: number | null,"next_coupon_date"?: string | null,"nominal_value"?: number | null,"periodicity"?: string | null,"previous_price"?: number | null,"reference_on"?: string | null,"reference_price"?: number | null,"reference_source"?: string | null,"start_year"?: number | null,"status"?: string,"suspended"?: boolean,"symbol"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"broker_tariffs": {
                  Row: {
                    "buy_commission_pct": number,"commission_is_max": boolean,"commission_range": string | null,"decision_ref": string | null,"effective_date": string | null,"grid_lines": NonNullable<Json>,"market_actor_id": string,"market_fees_included": boolean,"min_commission": number | null,"note": string | null,"prices_excl_tax": boolean,"sell_commission_pct": number,"source_kind": string,"source_label": string,"source_url": string | null,"tax_pct": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "buy_commission_pct": number,"commission_is_max"?: boolean,"commission_range"?: string | null,"decision_ref"?: string | null,"effective_date"?: string | null,"grid_lines"?: NonNullable<Json>,"market_actor_id": string,"market_fees_included"?: boolean,"min_commission"?: number | null,"note"?: string | null,"prices_excl_tax"?: boolean,"sell_commission_pct": number,"source_kind"?: string,"source_label": string,"source_url"?: string | null,"tax_pct"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "buy_commission_pct"?: number,"commission_is_max"?: boolean,"commission_range"?: string | null,"decision_ref"?: string | null,"effective_date"?: string | null,"grid_lines"?: NonNullable<Json>,"market_actor_id"?: string,"market_fees_included"?: boolean,"min_commission"?: number | null,"note"?: string | null,"prices_excl_tax"?: boolean,"sell_commission_pct"?: number,"source_kind"?: string,"source_label"?: string,"source_url"?: string | null,"tax_pct"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "broker_tariffs_market_actor_id_fkey"
      columns: ["market_actor_id"]
isOneToOne: true
      referencedRelation: "market_actors"
      referencedColumns: ["id"]
    }
                  ]
                },"brvm_videos": {
                  Row: {
                    "channel_id": string | null,"channel_title": string,"checked_at": string,"created_at": string,"description": string,"duration_seconds": number | null,"embeddable": boolean,"id": string,"is_founder": boolean,"published_at": string,"search": unknown,"source": string,"status": string,"theme": string,"theme_locked": boolean,"title": string,"updated_at": string,"youtube_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel_id"?: string | null,"channel_title"?: string,"checked_at"?: string,"created_at"?: string,"description"?: string,"duration_seconds"?: number | null,"embeddable"?: boolean,"id"?: string,"is_founder"?: boolean,"published_at": string,"search"?: never,"source": string,"status"?: string,"theme"?: string,"theme_locked"?: boolean,"title": string,"updated_at"?: string,"youtube_id": string
                  }
                  Update: {
                    "channel_id"?: string | null,"channel_title"?: string,"checked_at"?: string,"created_at"?: string,"description"?: string,"duration_seconds"?: number | null,"embeddable"?: boolean,"id"?: string,"is_founder"?: boolean,"published_at"?: string,"search"?: never,"source"?: string,"status"?: string,"theme"?: string,"theme_locked"?: boolean,"title"?: string,"updated_at"?: string,"youtube_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cash_movements": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"kind": string,"movement_date": string,"notes": string | null,"portfolio_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"kind": string,"movement_date": string,"notes"?: string | null,"portfolio_id": string,"user_id"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"movement_date"?: string,"notes"?: string | null,"portfolio_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_movements_portfolio_id_fkey"
      columns: ["portfolio_id"]
isOneToOne: false
      referencedRelation: "portfolios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_movements_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "brvm_url": string | null,"country": string,"created_at": string,"description": string,"email": string | null,"head_office": string | null,"id": string,"name": string,"phone": string | null,"profile_synced_at": string | null,"reference_verified": boolean,"sector": string,"slug": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brvm_url"?: string | null,"country": string,"created_at"?: string,"description"?: string,"email"?: string | null,"head_office"?: string | null,"id"?: string,"name": string,"phone"?: string | null,"profile_synced_at"?: string | null,"reference_verified"?: boolean,"sector": string,"slug": string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "brvm_url"?: string | null,"country"?: string,"created_at"?: string,"description"?: string,"email"?: string | null,"head_office"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null,"profile_synced_at"?: string | null,"reference_verified"?: boolean,"sector"?: string,"slug"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"company_financial_proposals": {
                  Row: {
                    "company_id": string,"created_at": string,"equity": number | null,"equity_total": number | null,"error": string | null,"fiscal_year": number | null,"id": string,"investment_subsidies": number | null,"model": string | null,"net_income": number | null,"pages": string | null,"publication_id": string,"regulated_provisions": number | null,"revenue": number | null,"revenue_label": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"scope": string | null,"shares_outstanding": number | null,"status": string,"unit_label": string | null,"warnings": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"equity"?: number | null,"equity_total"?: number | null,"error"?: string | null,"fiscal_year"?: number | null,"id"?: string,"investment_subsidies"?: number | null,"model"?: string | null,"net_income"?: number | null,"pages"?: string | null,"publication_id": string,"regulated_provisions"?: number | null,"revenue"?: number | null,"revenue_label"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"scope"?: string | null,"shares_outstanding"?: number | null,"status"?: string,"unit_label"?: string | null,"warnings"?: (string)[]
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"equity"?: number | null,"equity_total"?: number | null,"error"?: string | null,"fiscal_year"?: number | null,"id"?: string,"investment_subsidies"?: number | null,"model"?: string | null,"net_income"?: number | null,"pages"?: string | null,"publication_id"?: string,"regulated_provisions"?: number | null,"revenue"?: number | null,"revenue_label"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"scope"?: string | null,"shares_outstanding"?: number | null,"status"?: string,"unit_label"?: string | null,"warnings"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_financial_proposals_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_financial_proposals_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["company_id"]
    },{
      foreignKeyName: "company_financial_proposals_publication_id_fkey"
      columns: ["publication_id"]
isOneToOne: true
      referencedRelation: "company_publications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_financial_proposals_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"company_financials": {
                  Row: {
                    "company_id": string,"created_at": string,"equity": number | null,"fiscal_year": number,"id": string,"is_demo": boolean,"net_income": number | null,"revenue": number | null,"shares_outstanding": number | null,"source_label": string,"source_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"equity"?: number | null,"fiscal_year": number,"id"?: string,"is_demo"?: boolean,"net_income"?: number | null,"revenue"?: number | null,"shares_outstanding"?: number | null,"source_label"?: string,"source_url"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"equity"?: number | null,"fiscal_year"?: number,"id"?: string,"is_demo"?: boolean,"net_income"?: number | null,"revenue"?: number | null,"shares_outstanding"?: number | null,"source_label"?: string,"source_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_financials_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_financials_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["company_id"]
    }
                  ]
                },"company_publications": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"is_demo": boolean,"publication_type": string,"published_on": string,"title": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"is_demo"?: boolean,"publication_type": string,"published_on": string,"title": string,"url"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"is_demo"?: boolean,"publication_type"?: string,"published_on"?: string,"title"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_publications_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_publications_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["company_id"]
    }
                  ]
                },"contact_messages": {
                  Row: {
                    "ai_suggested_at": string | null,"ai_suggestion": string | null,"created_at": string,"email": string,"handled_at": string | null,"handled_by": string | null,"id": string,"message": string,"name": string,"status": string,"subject": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_suggested_at"?: string | null,"ai_suggestion"?: string | null,"created_at"?: string,"email": string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message": string,"name": string,"status"?: string,"subject": string,"user_id"?: string | null
                  }
                  Update: {
                    "ai_suggested_at"?: string | null,"ai_suggestion"?: string | null,"created_at"?: string,"email"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"message"?: string,"name"?: string,"status"?: string,"subject"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_messages_handled_by_fkey"
      columns: ["handled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contact_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contact_replies": {
                  Row: {
                    "admin_id": string | null,"body": string,"created_at": string,"from_email": string,"id": string,"message_id": string,"provider_id": string | null,"signature": NonNullable<Json>,"subject": string,"to_email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id"?: string | null,"body": string,"created_at"?: string,"from_email": string,"id"?: string,"message_id": string,"provider_id"?: string | null,"signature"?: NonNullable<Json>,"subject": string,"to_email": string
                  }
                  Update: {
                    "admin_id"?: string | null,"body"?: string,"created_at"?: string,"from_email"?: string,"id"?: string,"message_id"?: string,"provider_id"?: string | null,"signature"?: NonNullable<Json>,"subject"?: string,"to_email"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_replies_admin_id_fkey"
      columns: ["admin_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contact_replies_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "contact_messages"
      referencedColumns: ["id"]
    }
                  ]
                },"course_modules": {
                  Row: {
                    "course_id": string,"id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"id"?: string,"position"?: number,"title": string
                  }
                  Update: {
                    "course_id"?: string,"id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_modules_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "category": string,"cover_url": string | null,"created_at": string,"id": string,"is_premium": boolean,"is_published": boolean,"level": string,"position": number,"price_fcfa": number | null,"slug": string,"summary": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"cover_url"?: string | null,"created_at"?: string,"id"?: string,"is_premium"?: boolean,"is_published"?: boolean,"level"?: string,"position"?: number,"price_fcfa"?: number | null,"slug": string,"summary"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"cover_url"?: string | null,"created_at"?: string,"id"?: string,"is_premium"?: boolean,"is_published"?: boolean,"level"?: string,"position"?: number,"price_fcfa"?: number | null,"slug"?: string,"summary"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"data_sources": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_demo": boolean,"is_enabled": boolean,"kind": string,"last_error": string | null,"last_sync_at": string | null,"license_note": string,"name": string,"news_category": string | null,"provider": string,"status": string,"sync_state": NonNullable<Json>,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_demo"?: boolean,"is_enabled"?: boolean,"kind": string,"last_error"?: string | null,"last_sync_at"?: string | null,"license_note"?: string,"name": string,"news_category"?: string | null,"provider": string,"status"?: string,"sync_state"?: NonNullable<Json>,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_demo"?: boolean,"is_enabled"?: boolean,"kind"?: string,"last_error"?: string | null,"last_sync_at"?: string | null,"license_note"?: string,"name"?: string,"news_category"?: string | null,"provider"?: string,"status"?: string,"sync_state"?: NonNullable<Json>,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"dividend_payments": {
                  Row: {
                    "created_at": string,"dividend_id": string | null,"gross_amount": number,"id": string,"net_amount": number,"notes": string | null,"payment_date": string,"portfolio_id": string | null,"security_id": string,"shares_held": number,"user_id": string,"withholding_tax": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dividend_id"?: string | null,"gross_amount": number,"id"?: string,"net_amount": number,"notes"?: string | null,"payment_date": string,"portfolio_id"?: string | null,"security_id": string,"shares_held": number,"user_id"?: string,"withholding_tax"?: number
                  }
                  Update: {
                    "created_at"?: string,"dividend_id"?: string | null,"gross_amount"?: number,"id"?: string,"net_amount"?: number,"notes"?: string | null,"payment_date"?: string,"portfolio_id"?: string | null,"security_id"?: string,"shares_held"?: number,"user_id"?: string,"withholding_tax"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dividend_payments_dividend_id_fkey"
      columns: ["dividend_id"]
isOneToOne: false
      referencedRelation: "dividends"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dividend_payments_portfolio_id_fkey"
      columns: ["portfolio_id"]
isOneToOne: false
      referencedRelation: "portfolios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dividend_payments_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "dividend_payments_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dividend_payments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"dividends": {
                  Row: {
                    "amount_note": string | null,"amount_per_share": number | null,"created_at": string,"created_by": string | null,"ex_date": string | null,"fiscal_year": number,"id": string,"issuer_label": string | null,"net_amount_per_share": number | null,"notice_checked_at": string | null,"notice_date": string | null,"payment_date": string | null,"record_date": string | null,"security_id": string,"source_label": string,"source_type": string,"source_url": string | null,"status": string,"updated_at": string,"withholding_rate": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_note"?: string | null,"amount_per_share"?: number | null,"created_at"?: string,"created_by"?: string | null,"ex_date"?: string | null,"fiscal_year": number,"id"?: string,"issuer_label"?: string | null,"net_amount_per_share"?: number | null,"notice_checked_at"?: string | null,"notice_date"?: string | null,"payment_date"?: string | null,"record_date"?: string | null,"security_id": string,"source_label"?: string,"source_type": string,"source_url"?: string | null,"status"?: string,"updated_at"?: string,"withholding_rate"?: number | null
                  }
                  Update: {
                    "amount_note"?: string | null,"amount_per_share"?: number | null,"created_at"?: string,"created_by"?: string | null,"ex_date"?: string | null,"fiscal_year"?: number,"id"?: string,"issuer_label"?: string | null,"net_amount_per_share"?: number | null,"notice_checked_at"?: string | null,"notice_date"?: string | null,"payment_date"?: string | null,"record_date"?: string | null,"security_id"?: string,"source_label"?: string,"source_type"?: string,"source_url"?: string | null,"status"?: string,"updated_at"?: string,"withholding_rate"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "dividends_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dividends_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "dividends_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    }
                  ]
                },"document_imports": {
                  Row: {
                    "created_at": string,"file_type": string,"id": string,"input_tokens": number | null,"kind": string,"lines": number | null,"output_tokens": number | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_type": string,"id"?: string,"input_tokens"?: number | null,"kind": string,"lines"?: number | null,"output_tokens"?: number | null,"status": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"file_type"?: string,"id"?: string,"input_tokens"?: number | null,"kind"?: string,"lines"?: number | null,"output_tokens"?: number | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ebook_orders": {
                  Row: {
                    "amount_fcfa": number,"created_at": string,"customer_email": string,"download_count": number,"id": string,"paid_at": string | null,"payment_id": string | null,"product_id": string,"status": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_fcfa": number,"created_at"?: string,"customer_email": string,"download_count"?: number,"id"?: string,"paid_at"?: string | null,"payment_id"?: string | null,"product_id": string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "amount_fcfa"?: number,"created_at"?: string,"customer_email"?: string,"download_count"?: number,"id"?: string,"paid_at"?: string | null,"payment_id"?: string | null,"product_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ebook_orders_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ebook_orders_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "ebook_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ebook_orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ebook_products": {
                  Row: {
                    "audience": (string)[],"benefits": (string)[],"compare_at_price_fcfa": number | null,"contents": (string)[],"cover_url": string | null,"created_at": string,"delivery_mode": string,"description": string,"faq": NonNullable<Json>,"file_info": string,"id": string,"is_active": boolean,"price_fcfa": number,"product_type": string,"purchase_url": string | null,"slug": string,"storage_path": string | null,"subtitle": string,"testimonials": NonNullable<Json>,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: (string)[],"benefits"?: (string)[],"compare_at_price_fcfa"?: number | null,"contents"?: (string)[],"cover_url"?: string | null,"created_at"?: string,"delivery_mode"?: string,"description"?: string,"faq"?: NonNullable<Json>,"file_info"?: string,"id"?: string,"is_active"?: boolean,"price_fcfa": number,"product_type"?: string,"purchase_url"?: string | null,"slug": string,"storage_path"?: string | null,"subtitle"?: string,"testimonials"?: NonNullable<Json>,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "audience"?: (string)[],"benefits"?: (string)[],"compare_at_price_fcfa"?: number | null,"contents"?: (string)[],"cover_url"?: string | null,"created_at"?: string,"delivery_mode"?: string,"description"?: string,"faq"?: NonNullable<Json>,"file_info"?: string,"id"?: string,"is_active"?: boolean,"price_fcfa"?: number,"product_type"?: string,"purchase_url"?: string | null,"slug"?: string,"storage_path"?: string | null,"subtitle"?: string,"testimonials"?: NonNullable<Json>,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"favorites": {
                  Row: {
                    "created_at": string,"entity_id": string,"entity_type": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"entity_id": string,"entity_type": string,"id"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"entity_id"?: string,"entity_type"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fund_navs": {
                  Row: {
                    "fund_id": string,"nav": number,"nav_date": string,"session_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fund_id": string,"nav": number,"nav_date": string,"session_date": string
                  }
                  Update: {
                    "fund_id"?: string,"nav"?: number,"nav_date"?: string,"session_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fund_navs_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"fund_news": {
                  Row: {
                    "fund_id": string,"news_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fund_id": string,"news_id": string
                  }
                  Update: {
                    "fund_id"?: string,"news_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fund_news_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fund_news_news_id_fkey"
      columns: ["news_id"]
isOneToOne: false
      referencedRelation: "news_articles"
      referencedColumns: ["id"]
    }
                  ]
                },"funds": {
                  Row: {
                    "category_code": string | null,"depositary_name": string | null,"first_seen_on": string | null,"id": string,"last_seen_on": string,"manager_name": string | null,"name": string,"name_key": string,"nav": number | null,"nav_date": string | null,"origin_date": string | null,"origin_label": string | null,"origin_value": number | null,"periodicity": string | null,"previous_nav": number | null,"previous_nav_date": string | null,"slug": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_code"?: string | null,"depositary_name"?: string | null,"first_seen_on"?: string | null,"id"?: string,"last_seen_on": string,"manager_name"?: string | null,"name": string,"name_key": string,"nav"?: number | null,"nav_date"?: string | null,"origin_date"?: string | null,"origin_label"?: string | null,"origin_value"?: number | null,"periodicity"?: string | null,"previous_nav"?: number | null,"previous_nav_date"?: string | null,"slug": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "category_code"?: string | null,"depositary_name"?: string | null,"first_seen_on"?: string | null,"id"?: string,"last_seen_on"?: string,"manager_name"?: string | null,"name"?: string,"name_key"?: string,"nav"?: number | null,"nav_date"?: string | null,"origin_date"?: string | null,"origin_label"?: string | null,"origin_value"?: number | null,"periodicity"?: string | null,"previous_nav"?: number | null,"previous_nav_date"?: string | null,"slug"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"glossary_terms": {
                  Row: {
                    "brvm_application": string,"created_at": string,"detailed_explanation": string,"example": string,"id": string,"is_published": boolean,"related_terms": (string)[],"show_ebook_promo": boolean,"simple_definition": string,"slug": string,"term": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brvm_application"?: string,"created_at"?: string,"detailed_explanation"?: string,"example"?: string,"id"?: string,"is_published"?: boolean,"related_terms"?: (string)[],"show_ebook_promo"?: boolean,"simple_definition": string,"slug": string,"term": string,"updated_at"?: string
                  }
                  Update: {
                    "brvm_application"?: string,"created_at"?: string,"detailed_explanation"?: string,"example"?: string,"id"?: string,"is_published"?: boolean,"related_terms"?: (string)[],"show_ebook_promo"?: boolean,"simple_definition"?: string,"slug"?: string,"term"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inspiration_categories": {
                  Row: {
                    "code": string,"description": string,"id": string,"name": string,"position": number,"weekday": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string,"id"?: string,"name": string,"position"?: number,"weekday"?: number | null
                  }
                  Update: {
                    "code"?: string,"description"?: string,"id"?: string,"name"?: string,"position"?: number,"weekday"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"inspiration_posts": {
                  Row: {
                    "ai_generated": boolean,"author_name": string | null,"author_verified": boolean,"body": string,"category_id": string,"created_at": string,"created_by": string | null,"id": string,"image_url": string | null,"publish_date": string,"source_label": string,"source_url": string | null,"status": string,"title": string,"updated_at": string,"validated_at": string | null,"validated_by": string | null,"video_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_generated"?: boolean,"author_name"?: string | null,"author_verified"?: boolean,"body": string,"category_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_url"?: string | null,"publish_date"?: string,"source_label"?: string,"source_url"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"validated_at"?: string | null,"validated_by"?: string | null,"video_id"?: string | null
                  }
                  Update: {
                    "ai_generated"?: boolean,"author_name"?: string | null,"author_verified"?: boolean,"body"?: string,"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_url"?: string | null,"publish_date"?: string,"source_label"?: string,"source_url"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"validated_at"?: string | null,"validated_by"?: string | null,"video_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspiration_posts_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "inspiration_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspiration_posts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspiration_posts_validated_by_fkey"
      columns: ["validated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspiration_posts_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "social_videos"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_progress": {
                  Row: {
                    "completed_at": string,"lesson_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"lesson_id": string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string,"lesson_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "learning_progress_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "content": string,"course_id": string,"created_at": string,"duration_minutes": number,"id": string,"is_published": boolean,"module_id": string | null,"pdf_url": string | null,"position": number,"search": unknown,"slug": string,"title": string,"updated_at": string,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string,"course_id": string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"is_published"?: boolean,"module_id"?: string | null,"pdf_url"?: string | null,"position"?: number,"search"?: never,"slug": string,"title": string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Update: {
                    "content"?: string,"course_id"?: string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"is_published"?: boolean,"module_id"?: string | null,"pdf_url"?: string | null,"position"?: number,"search"?: never,"slug"?: string,"title"?: string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lessons_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "course_modules"
      referencedColumns: ["id"]
    }
                  ]
                },"market_actors": {
                  Row: {
                    "account_minimum": string | null,"amf_id": number,"approval_date": string | null,"approval_ref": string | null,"corrected_at": string | null,"corrected_by": string | null,"country": string | null,"email": string | null,"email_override": string | null,"head_office": string | null,"head_office_override": string | null,"id": string,"is_active": boolean,"legal_form": string | null,"name": string,"phone": string | null,"phone_override": string | null,"synced_at": string,"type_label": string,"website": string | null,"website_check_note": string | null,"website_check_status": string | null,"website_checked_at": string | null,"website_failing_since": string | null,"website_hidden": boolean,"website_verified": string | null,"website_verified_on": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_minimum"?: string | null,"amf_id": number,"approval_date"?: string | null,"approval_ref"?: string | null,"corrected_at"?: string | null,"corrected_by"?: string | null,"country"?: string | null,"email"?: string | null,"email_override"?: string | null,"head_office"?: string | null,"head_office_override"?: string | null,"id"?: string,"is_active"?: boolean,"legal_form"?: string | null,"name": string,"phone"?: string | null,"phone_override"?: string | null,"synced_at"?: string,"type_label": string,"website"?: string | null,"website_check_note"?: string | null,"website_check_status"?: string | null,"website_checked_at"?: string | null,"website_failing_since"?: string | null,"website_hidden"?: boolean,"website_verified"?: string | null,"website_verified_on"?: string | null
                  }
                  Update: {
                    "account_minimum"?: string | null,"amf_id"?: number,"approval_date"?: string | null,"approval_ref"?: string | null,"corrected_at"?: string | null,"corrected_by"?: string | null,"country"?: string | null,"email"?: string | null,"email_override"?: string | null,"head_office"?: string | null,"head_office_override"?: string | null,"id"?: string,"is_active"?: boolean,"legal_form"?: string | null,"name"?: string,"phone"?: string | null,"phone_override"?: string | null,"synced_at"?: string,"type_label"?: string,"website"?: string | null,"website_check_note"?: string | null,"website_check_status"?: string | null,"website_checked_at"?: string | null,"website_failing_since"?: string | null,"website_hidden"?: boolean,"website_verified"?: string | null,"website_verified_on"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_actors_corrected_by_fkey"
      columns: ["corrected_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"market_import_runs": {
                  Row: {
                    "id": number,"message": string,"outcome": string,"ran_at": string,"session_date": string | null,"trigger": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"message"?: string,"outcome": string,"ran_at"?: string,"session_date"?: string | null,"trigger": string
                  }
                  Update: {
                    "id"?: never,"message"?: string,"outcome"?: string,"ran_at"?: string,"session_date"?: string | null,"trigger"?: string
                  }
                  Relationships: [
                    
                  ]
                },"market_index_values": {
                  Row: {
                    "change_pct": number | null,"id": number,"index_id": string,"is_demo": boolean,"source_id": string | null,"value": number,"value_date": string,"ytd_change_pct": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "change_pct"?: number | null,"id"?: never,"index_id": string,"is_demo"?: boolean,"source_id"?: string | null,"value": number,"value_date": string,"ytd_change_pct"?: number | null
                  }
                  Update: {
                    "change_pct"?: number | null,"id"?: never,"index_id"?: string,"is_demo"?: boolean,"source_id"?: string | null,"value"?: number,"value_date"?: string,"ytd_change_pct"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_index_values_index_id_fkey"
      columns: ["index_id"]
isOneToOne: false
      referencedRelation: "market_indices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "market_index_values_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"market_indices": {
                  Row: {
                    "code": string,"description": string,"id": string,"name": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string,"id"?: string,"name": string,"position"?: number
                  }
                  Update: {
                    "code"?: string,"description"?: string,"id"?: string,"name"?: string,"position"?: number
                  }
                  Relationships: [
                    
                  ]
                },"market_prices": {
                  Row: {
                    "change_pct": number | null,"close": number,"created_at": string,"high": number | null,"id": number,"is_demo": boolean,"last_dividend_date": string | null,"last_dividend_net": number | null,"low": number | null,"net_yield": number | null,"open": number | null,"per": number | null,"previous_close": number | null,"price_date": string,"reference_price": number | null,"security_id": string,"source_id": string | null,"suspended": boolean,"traded_value": number,"volume": number,"ytd_change_pct": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "change_pct"?: number | null,"close": number,"created_at"?: string,"high"?: number | null,"id"?: never,"is_demo"?: boolean,"last_dividend_date"?: string | null,"last_dividend_net"?: number | null,"low"?: number | null,"net_yield"?: number | null,"open"?: number | null,"per"?: number | null,"previous_close"?: number | null,"price_date": string,"reference_price"?: number | null,"security_id": string,"source_id"?: string | null,"suspended"?: boolean,"traded_value"?: number,"volume"?: number,"ytd_change_pct"?: number | null
                  }
                  Update: {
                    "change_pct"?: number | null,"close"?: number,"created_at"?: string,"high"?: number | null,"id"?: never,"is_demo"?: boolean,"last_dividend_date"?: string | null,"last_dividend_net"?: number | null,"low"?: number | null,"net_yield"?: number | null,"open"?: number | null,"per"?: number | null,"previous_close"?: number | null,"price_date"?: string,"reference_price"?: number | null,"security_id"?: string,"source_id"?: string | null,"suspended"?: boolean,"traded_value"?: number,"volume"?: number,"ytd_change_pct"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_prices_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "market_prices_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "market_prices_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"market_reports": {
                  Row: {
                    "ai_generated": boolean,"created_at": string,"data": NonNullable<Json>,"edited_by": string | null,"id": string,"kind": string,"notified_at": string | null,"period_end": string,"period_start": string,"provisional": boolean,"slug": string,"status": string,"summary": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_generated"?: boolean,"created_at"?: string,"data": NonNullable<Json>,"edited_by"?: string | null,"id"?: string,"kind": string,"notified_at"?: string | null,"period_end": string,"period_start": string,"provisional"?: boolean,"slug": string,"status"?: string,"summary": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "ai_generated"?: boolean,"created_at"?: string,"data"?: NonNullable<Json>,"edited_by"?: string | null,"id"?: string,"kind"?: string,"notified_at"?: string | null,"period_end"?: string,"period_start"?: string,"provisional"?: boolean,"slug"?: string,"status"?: string,"summary"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_reports_edited_by_fkey"
      columns: ["edited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"market_sessions": {
                  Row: {
                    "boc_number": number | null,"bond_capitalisation": number | null,"bond_lines": number | null,"bond_status": string | null,"bond_traded_value": number | null,"bond_volume": number | null,"capitalisation": number | null,"capitalisation_change_pct": number | null,"down_count": number | null,"flat_count": number | null,"fund_lines": number | null,"fund_status": string | null,"imported_at": string,"listed_count": number | null,"market_net_yield": number | null,"market_per": number | null,"session_date": string,"sgi_count": number | null,"source_id": string | null,"source_url": string | null,"traded_count": number | null,"traded_value": number | null,"up_count": number | null,"volume": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "boc_number"?: number | null,"bond_capitalisation"?: number | null,"bond_lines"?: number | null,"bond_status"?: string | null,"bond_traded_value"?: number | null,"bond_volume"?: number | null,"capitalisation"?: number | null,"capitalisation_change_pct"?: number | null,"down_count"?: number | null,"flat_count"?: number | null,"fund_lines"?: number | null,"fund_status"?: string | null,"imported_at"?: string,"listed_count"?: number | null,"market_net_yield"?: number | null,"market_per"?: number | null,"session_date": string,"sgi_count"?: number | null,"source_id"?: string | null,"source_url"?: string | null,"traded_count"?: number | null,"traded_value"?: number | null,"up_count"?: number | null,"volume"?: number | null
                  }
                  Update: {
                    "boc_number"?: number | null,"bond_capitalisation"?: number | null,"bond_lines"?: number | null,"bond_status"?: string | null,"bond_traded_value"?: number | null,"bond_volume"?: number | null,"capitalisation"?: number | null,"capitalisation_change_pct"?: number | null,"down_count"?: number | null,"flat_count"?: number | null,"fund_lines"?: number | null,"fund_status"?: string | null,"imported_at"?: string,"listed_count"?: number | null,"market_net_yield"?: number | null,"market_per"?: number | null,"session_date"?: string,"sgi_count"?: number | null,"source_id"?: string | null,"source_url"?: string | null,"traded_count"?: number | null,"traded_value"?: number | null,"up_count"?: number | null,"volume"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "market_sessions_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"news_articles": {
                  Row: {
                    "category": string,"company_id": string | null,"created_at": string,"created_by": string | null,"data_source_id": string | null,"doc_type": string | null,"document_url": string | null,"id": string,"is_demo": boolean,"issuer": string | null,"original_url": string | null,"published_at": string,"search": unknown,"source_name": string,"status": string,"summary": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"company_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"data_source_id"?: string | null,"doc_type"?: string | null,"document_url"?: string | null,"id"?: string,"is_demo"?: boolean,"issuer"?: string | null,"original_url"?: string | null,"published_at": string,"search"?: never,"source_name": string,"status"?: string,"summary": string,"title": string
                  }
                  Update: {
                    "category"?: string,"company_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"data_source_id"?: string | null,"doc_type"?: string | null,"document_url"?: string | null,"id"?: string,"is_demo"?: boolean,"issuer"?: string | null,"original_url"?: string | null,"published_at"?: string,"search"?: never,"source_name"?: string,"status"?: string,"summary"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "news_articles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "news_articles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["company_id"]
    },{
      foreignKeyName: "news_articles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "news_articles_data_source_id_fkey"
      columns: ["data_source_id"]
isOneToOne: false
      referencedRelation: "data_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"kind": string,"link": string | null,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"kind": string,"link"?: string | null,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_fcfa": number,"code_key": string | null,"confirmed_at": string | null,"confirmed_by": string | null,"confirmed_via": string | null,"created_at": string,"currency": string,"id": string,"metadata": NonNullable<Json>,"provider": string,"provider_reference": string | null,"purpose": string,"status": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_fcfa": number,"code_key"?: never,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_via"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"provider": string,"provider_reference"?: string | null,"purpose": string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "amount_fcfa"?: number,"code_key"?: never,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_via"?: string | null,"created_at"?: string,"currency"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"provider"?: string,"provider_reference"?: string | null,"purpose"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"portfolios": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"is_default": boolean,"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"is_default"?: boolean,"name": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"is_default"?: boolean,"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolios_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"price_alerts": {
                  Row: {
                    "created_at": string,"created_session": string | null,"id": string,"kind": string,"reference_price": number | null,"security_id": string,"threshold": number,"triggered_at": string | null,"triggered_change_pct": number | null,"triggered_price": number | null,"triggered_session": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_session"?: string | null,"id"?: string,"kind": string,"reference_price"?: number | null,"security_id": string,"threshold": number,"triggered_at"?: string | null,"triggered_change_pct"?: number | null,"triggered_price"?: number | null,"triggered_session"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_session"?: string | null,"id"?: string,"kind"?: string,"reference_price"?: number | null,"security_id"?: string,"threshold"?: number,"triggered_at"?: string | null,"triggered_change_pct"?: number | null,"triggered_price"?: number | null,"triggered_session"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_alerts_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "price_alerts_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_alerts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "ai_portfolio_access": boolean,"avatar_url": string | null,"country": string,"created_at": string,"email": string,"full_name": string,"id": string,"investor_level": string,"notification_preferences": NonNullable<Json>,"onboarding_completed": boolean,"role": string,"suspended": boolean,"theme": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_portfolio_access"?: boolean,"avatar_url"?: string | null,"country"?: string,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"investor_level"?: string,"notification_preferences"?: NonNullable<Json>,"onboarding_completed"?: boolean,"role"?: string,"suspended"?: boolean,"theme"?: string,"updated_at"?: string
                  }
                  Update: {
                    "ai_portfolio_access"?: boolean,"avatar_url"?: string | null,"country"?: string,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"investor_level"?: string,"notification_preferences"?: NonNullable<Json>,"onboarding_completed"?: boolean,"role"?: string,"suspended"?: boolean,"theme"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_role_fkey"
      columns: ["role"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["code"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"quiz_attempts": {
                  Row: {
                    "answers": NonNullable<Json>,"created_at": string,"id": string,"passed": boolean,"quiz_id": string,"score": number,"total": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"passed": boolean,"quiz_id": string,"score": number,"total": number,"user_id"?: string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"passed"?: boolean,"quiz_id"?: string,"score"?: number,"total"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quiz_attempts_quiz_id_fkey"
      columns: ["quiz_id"]
isOneToOne: false
      referencedRelation: "quizzes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quiz_attempts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"quiz_questions": {
                  Row: {
                    "correct_index": number,"explanation": string,"id": string,"options": (string)[],"position": number,"question": string,"quiz_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct_index": number,"explanation"?: string,"id"?: string,"options": (string)[],"position"?: number,"question": string,"quiz_id": string
                  }
                  Update: {
                    "correct_index"?: number,"explanation"?: string,"id"?: string,"options"?: (string)[],"position"?: number,"question"?: string,"quiz_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quiz_questions_quiz_id_fkey"
      columns: ["quiz_id"]
isOneToOne: false
      referencedRelation: "quizzes"
      referencedColumns: ["id"]
    }
                  ]
                },"quizzes": {
                  Row: {
                    "course_id": string | null,"created_at": string,"description": string,"id": string,"is_published": boolean,"lesson_id": string | null,"pass_score": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_published"?: boolean,"lesson_id"?: string | null,"pass_score"?: number,"title": string
                  }
                  Update: {
                    "course_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_published"?: boolean,"lesson_id"?: string | null,"pass_score"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quizzes_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quizzes_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"quotes": {
                  Row: {
                    "author_name": string | null,"author_verified": boolean,"category": string,"created_at": string,"created_by": string | null,"highlights": (string)[],"id": string,"is_published": boolean,"origin": string,"scheduled_for": string | null,"source_label": string,"source_url": string | null,"text": string,"updated_at": string,"video_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_name"?: string | null,"author_verified"?: boolean,"category"?: string,"created_at"?: string,"created_by"?: string | null,"highlights"?: (string)[],"id"?: string,"is_published"?: boolean,"origin"?: string,"scheduled_for"?: string | null,"source_label"?: string,"source_url"?: string | null,"text": string,"updated_at"?: string,"video_id"?: string | null
                  }
                  Update: {
                    "author_name"?: string | null,"author_verified"?: boolean,"category"?: string,"created_at"?: string,"created_by"?: string | null,"highlights"?: (string)[],"id"?: string,"is_published"?: boolean,"origin"?: string,"scheduled_for"?: string | null,"source_label"?: string,"source_url"?: string | null,"text"?: string,"updated_at"?: string,"video_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotes_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "social_videos"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "code": string,"description": string,"libelle": string,"rang": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description"?: string,"libelle": string,"rang": number
                  }
                  Update: {
                    "code"?: string,"description"?: string,"libelle"?: string,"rang"?: number
                  }
                  Relationships: [
                    
                  ]
                },"securities": {
                  Row: {
                    "company_id": string,"created_at": string,"currency": string,"id": string,"is_active": boolean,"isin": string | null,"security_type": string,"symbol": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"isin"?: string | null,"security_type"?: string,"symbol": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"currency"?: string,"id"?: string,"is_active"?: boolean,"isin"?: string | null,"security_type"?: string,"symbol"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "securities_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "securities_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["company_id"]
    }
                  ]
                },"social_videos": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"platform": string,"published_on": string,"title": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"platform": string,"published_on"?: string,"title": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"platform"?: string,"published_on"?: string,"title"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_videos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_sentiments": {
                  Row: {
                    "opinion": string,"security_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "opinion": string,"security_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "opinion"?: string,"security_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_sentiments_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "stock_sentiments_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_sentiments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_splits": {
                  Row: {
                    "created_at": string,"id": string,"issuer_label": string | null,"new_shares": number,"old_shares": number,"parity": string,"security_id": string,"source_url": string | null,"split_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"issuer_label"?: string | null,"new_shares": number,"old_shares": number,"parity"?: string,"security_id": string,"source_url"?: string | null,"split_date": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"issuer_label"?: string | null,"new_shares"?: number,"old_shares"?: number,"parity"?: string,"security_id"?: string,"source_url"?: string | null,"split_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_splits_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "stock_splits_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    }
                  ]
                },"store_pulse_deliveries": {
                  Row: {
                    "delivery_id": string | null,"detail": string | null,"event": string,"id": string,"product_id": string | null,"received_at": string,"result": string,"sale_id": string | null,"verification": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "delivery_id"?: string | null,"detail"?: string | null,"event": string,"id"?: string,"product_id"?: string | null,"received_at"?: string,"result": string,"sale_id"?: string | null,"verification"?: string | null
                  }
                  Update: {
                    "delivery_id"?: string | null,"detail"?: string | null,"event"?: string,"id"?: string,"product_id"?: string | null,"received_at"?: string,"result"?: string,"sale_id"?: string | null,"verification"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"store_purchases": {
                  Row: {
                    "amount": number | null,"claimed_at": string | null,"code_key": string | null,"created_at": string,"currency": string | null,"customer_email": string | null,"id": string,"plan_code": string,"provider": string,"sale_id": string,"sold_at": string | null,"source": string,"store_product_id": string,"subscription_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"claimed_at"?: string | null,"code_key"?: never,"created_at"?: string,"currency"?: string | null,"customer_email"?: string | null,"id"?: string,"plan_code": string,"provider"?: string,"sale_id": string,"sold_at"?: string | null,"source": string,"store_product_id": string,"subscription_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"claimed_at"?: string | null,"code_key"?: never,"created_at"?: string,"currency"?: string | null,"customer_email"?: string | null,"id"?: string,"plan_code"?: string,"provider"?: string,"sale_id"?: string,"sold_at"?: string | null,"source"?: string,"store_product_id"?: string,"subscription_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_purchases_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "store_purchases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_plans": {
                  Row: {
                    "billing_period": string,"code": string,"description": string,"features": (string)[],"id": string,"is_active": boolean,"is_price_indicative": boolean,"name": string,"position": number,"price_fcfa": number,"purchase_url": string | null,"store_product_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_period"?: string,"code": string,"description"?: string,"features"?: (string)[],"id"?: string,"is_active"?: boolean,"is_price_indicative"?: boolean,"name": string,"position"?: number,"price_fcfa": number,"purchase_url"?: string | null,"store_product_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "billing_period"?: string,"code"?: string,"description"?: string,"features"?: (string)[],"id"?: string,"is_active"?: boolean,"is_price_indicative"?: boolean,"name"?: string,"position"?: number,"price_fcfa"?: number,"purchase_url"?: string | null,"store_product_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "created_at": string,"ends_at": string | null,"granted_by": string | null,"id": string,"payment_id": string | null,"plan_id": string,"reminder_stage": number | null,"source": string,"starts_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at"?: string | null,"granted_by"?: string | null,"id"?: string,"payment_id"?: string | null,"plan_id": string,"reminder_stage"?: number | null,"source": string,"starts_at"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string | null,"granted_by"?: string | null,"id"?: string,"payment_id"?: string | null,"plan_id"?: string,"reminder_stage"?: number | null,"source"?: string,"starts_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "subscription_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tariff_decisions": {
                  Row: {
                    "attempts": number,"decided_on": string | null,"found_at": string,"market_actor_id": string | null,"note": string | null,"proposal": Json | null,"published_on": string | null,"status": string,"title": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"decided_on"?: string | null,"found_at"?: string,"market_actor_id"?: string | null,"note"?: string | null,"proposal"?: Json | null,"published_on"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "attempts"?: number,"decided_on"?: string | null,"found_at"?: string,"market_actor_id"?: string | null,"note"?: string | null,"proposal"?: Json | null,"published_on"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tariff_decisions_market_actor_id_fkey"
      columns: ["market_actor_id"]
isOneToOne: false
      referencedRelation: "market_actors"
      referencedColumns: ["id"]
    }
                  ]
                },"training_orders": {
                  Row: {
                    "created_at": string,"fees": number,"id": string,"portfolio_id": string,"quantity": number,"security_id": string,"session_date": string,"side": string,"unit_price": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fees": number,"id"?: string,"portfolio_id": string,"quantity": number,"security_id": string,"session_date": string,"side": string,"unit_price": number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"fees"?: number,"id"?: string,"portfolio_id"?: string,"quantity"?: number,"security_id"?: string,"session_date"?: string,"side"?: string,"unit_price"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_orders_portfolio_id_fkey"
      columns: ["portfolio_id"]
isOneToOne: false
      referencedRelation: "training_portfolios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_orders_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "training_orders_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_portfolios": {
                  Row: {
                    "broker_actor_id": string,"created_at": string,"id": string,"name": string,"starting_cash": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "broker_actor_id": string,"created_at"?: string,"id"?: string,"name": string,"starting_cash": number,"user_id"?: string
                  }
                  Update: {
                    "broker_actor_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"starting_cash"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_portfolios_broker_actor_id_fkey"
      columns: ["broker_actor_id"]
isOneToOne: false
      referencedRelation: "market_actors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_portfolios_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "broker": string | null,"created_at": string,"fees": number,"id": string,"notes": string | null,"portfolio_id": string,"quantity": number,"security_id": string,"side": string,"trade_date": string,"unit_price": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "broker"?: string | null,"created_at"?: string,"fees"?: number,"id"?: string,"notes"?: string | null,"portfolio_id": string,"quantity": number,"security_id": string,"side": string,"trade_date": string,"unit_price": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "broker"?: string | null,"created_at"?: string,"fees"?: number,"id"?: string,"notes"?: string | null,"portfolio_id"?: string,"quantity"?: number,"security_id"?: string,"side"?: string,"trade_date"?: string,"unit_price"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_portfolio_id_fkey"
      columns: ["portfolio_id"]
isOneToOne: false
      referencedRelation: "portfolios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "transactions_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_broker_fees": {
                  Row: {
                    "broker_name": string,"buy_rate_pct": number,"created_at": string,"id": string,"is_default": boolean,"market_actor_id": string | null,"market_fees_included": boolean,"min_commission": number | null,"mode": string,"sell_rate_pct": number,"source": string,"tax_pct": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "broker_name": string,"buy_rate_pct": number,"created_at"?: string,"id"?: string,"is_default"?: boolean,"market_actor_id"?: string | null,"market_fees_included"?: boolean,"min_commission"?: number | null,"mode": string,"sell_rate_pct": number,"source": string,"tax_pct"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "broker_name"?: string,"buy_rate_pct"?: number,"created_at"?: string,"id"?: string,"is_default"?: boolean,"market_actor_id"?: string | null,"market_fees_included"?: boolean,"min_commission"?: number | null,"mode"?: string,"sell_rate_pct"?: number,"source"?: string,"tax_pct"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_broker_fees_market_actor_id_fkey"
      columns: ["market_actor_id"]
isOneToOne: false
      referencedRelation: "market_actors"
      referencedColumns: ["id"]
    }
                  ]
                },"video_channels": {
                  Row: {
                    "backfilled_at": string | null,"channel_id": string,"created_at": string,"id": string,"is_enabled": boolean,"is_founder": boolean,"last_checked_at": string | null,"last_error": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "backfilled_at"?: string | null,"channel_id": string,"created_at"?: string,"id"?: string,"is_enabled"?: boolean,"is_founder"?: boolean,"last_checked_at"?: string | null,"last_error"?: string | null,"title"?: string
                  }
                  Update: {
                    "backfilled_at"?: string | null,"channel_id"?: string,"created_at"?: string,"id"?: string,"is_enabled"?: boolean,"is_founder"?: boolean,"last_checked_at"?: string | null,"last_error"?: string | null,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"video_playlist_items": {
                  Row: {
                    "playlist_id": string,"position": number,"video_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "playlist_id": string,"position": number,"video_id": string
                  }
                  Update: {
                    "playlist_id"?: string,"position"?: number,"video_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_playlist_items_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "video_playlists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_playlist_items_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "brvm_videos"
      referencedColumns: ["id"]
    }
                  ]
                },"video_playlists": {
                  Row: {
                    "channel_title": string,"created_at": string,"description": string | null,"id": string,"is_enabled": boolean,"last_checked_at": string | null,"last_error": string | null,"playlist_id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel_title"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_enabled"?: boolean,"last_checked_at"?: string | null,"last_error"?: string | null,"playlist_id": string,"position"?: number,"title": string
                  }
                  Update: {
                    "channel_title"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_enabled"?: boolean,"last_checked_at"?: string | null,"last_error"?: string | null,"playlist_id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"watched_sectors": {
                  Row: {
                    "created_at": string,"sector": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"sector": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"sector"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "watched_sectors_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"watchlist_items": {
                  Row: {
                    "added_at": string,"security_id": string,"watchlist_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"security_id": string,"watchlist_id": string
                  }
                  Update: {
                    "added_at"?: string,"security_id"?: string,"watchlist_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "watchlist_items_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "watchlist_items_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "watchlist_items_watchlist_id_fkey"
      columns: ["watchlist_id"]
isOneToOne: false
      referencedRelation: "watchlists"
      referencedColumns: ["id"]
    }
                  ]
                },"watchlists": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "watchlists_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "fund_performance_refs": {
                  Row: {
                    "fund_id": string,"last_break_date": string | null,"year_ref_date": string | null,"year_ref_nav": number | null,"ytd_ref_date": string | null,"ytd_ref_nav": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },
            "latest_quotes": {
                  Row: {
                    "change_pct": number | null,"close": number | null,"company_id": string,"company_name": string,"company_slug": string,"country": string,"is_demo": boolean | null,"last_dividend_date": string | null,"last_dividend_net": number | null,"net_yield": number | null,"per": number | null,"previous_close": number | null,"price_date": string | null,"reference_verified": boolean,"sector": string,"security_id": string,"suspended": boolean | null,"symbol": string,"traded_value": number | null,"volume": number | null,"ytd_change_pct": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"portfolio_holdings": {
                  Row: {
                    "bought_quantity": number | null,"first_trade_date": string | null,"last_trade_date": string | null,"net_quantity": number | null,"portfolio_id": string,"security_id": string,"sold_quantity": number | null,"transaction_count": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "transactions_portfolio_id_fkey"
      columns: ["portfolio_id"]
isOneToOne: false
      referencedRelation: "portfolios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "latest_quotes"
      referencedColumns: ["security_id"]
    },{
      foreignKeyName: "transactions_security_id_fkey"
      columns: ["security_id"]
isOneToOne: false
      referencedRelation: "securities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "actor_public_reviews":
{ Args: { "p_actor": string,"p_limit"?: number }; Returns: {
              "comment": string,"rating": number,"updated_at": string
            }[]
                           },
"actor_rating_summary":
{ Args: Record<PropertyKey, never>; Returns: {
              "actor_id": string,"average": number,"reviews": number,"stars": (number)[]
            }[]
                           },
"admin_broadcast_notification":
{ Args: { "p_body": string,"p_kind": string,"p_link": string,"p_preference"?: string,"p_title": string }; Returns: number
                           },
"admin_grant_subscription":
{ Args: { "p_months": number,"p_note"?: string,"p_plan_code": string,"p_user_id": string }; Returns: string
                           },
"admin_list_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_role"?: string,"p_search"?: string }; Returns: {
              "country": string,"created_at": string,"email": string,"full_name": string,"id": string,"last_sign_in_at": string,"plan_name": string,"premium_until": string,"role": string,"suspended": boolean,"total_count": number
            }[]
                           },
"admin_notify_dividend_holders":
{ Args: { "p_dividend_id": string }; Returns: number
                           },
"admin_review_subscription":
{ Args: { "p_approve": boolean,"p_months"?: number,"p_note"?: string,"p_subscription_id": string }; Returns: undefined
                           },
"admin_set_user_role":
{ Args: { "new_role": string,"target_user": string }; Returns: undefined
                           },
"admin_set_user_suspended":
{ Args: { "is_suspended": boolean,"target_user": string }; Returns: undefined
                           },
"admin_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"cancel_subscription_request":
{ Args: { "p_subscription_id": string }; Returns: undefined
                           },
"claim_store_sale":
{ Args: { "p_amount"?: number,"p_currency"?: string,"p_email": string,"p_product_id": string,"p_sale_id": string,"p_sold_at"?: string,"p_user_id": string }; Returns: string
                           },
"expire_subscriptions":
{ Args: Record<PropertyKey, never>; Returns: {
              "plan_name": string,"user_id": string
            }[]
                           },
"get_course_outline":
{ Args: { "p_course_id": string }; Returns: {
              "duration_minutes": number,"id": string,"lesson_position": number,"locked": boolean,"module_id": string,"slug": string,"title": string
            }[]
                           },
"get_quiz_questions":
{ Args: { "p_quiz_id": string }; Returns: {
              "id": string,"options": (string)[],"qposition": number,"question": string
            }[]
                           },
"grant_store_purchase":
{ Args: { "p_purchase_id": string,"p_user_id": string }; Returns: string
                           },
"has_essentiel_access":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"has_premium_access":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"import_boc_bonds":
{ Args: { "p_bonds": Json,"p_complete"?: boolean,"p_listings"?: Json,"p_session": string }; Returns: Json
                           },
"import_boc_funds":
{ Args: { "p_funds": Json,"p_session": string }; Returns: Json
                           },
"import_boc_session":
{ Args: { "p_indices": Json,"p_purge_demo"?: boolean,"p_quotes": Json,"p_session": Json }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"link_purchase_to_validated_payment":
{ Args: { "p_purchase_id": string }; Returns: string
                           },
"market_source_status":
{ Args: { "p_code": string }; Returns: {
              "code": string,"is_demo": boolean,"last_sync_at": string,"name": string,"provider": string,"status": string
            }[]
                           },
"place_training_order":
{ Args: { "p_portfolio": string,"p_quantity": number,"p_security": string,"p_side": string }; Returns: {
              "created_at": string,
"fees": number,
"id": string,
"portfolio_id": string,
"quantity": number,
"security_id": string,
"session_date": string,
"side": string,
"unit_price": number,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "training_orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"plan_rank":
{ Args: { "p_code": string }; Returns: number
                           },
"prepare_access_period":
{ Args: { "p_months": number,"p_plan_code": string,"p_user_id": string }; Returns: Record<string, unknown>
                           },
"purchase_code_key":
{ Args: { "p_code": string }; Returns: string
                           },
"record_store_sale":
{ Args: { "p_amount"?: number,"p_currency"?: string,"p_email": string,"p_product_id": string,"p_sale_id": string,"p_sold_at"?: string,"p_source"?: string }; Returns: string
                           },
"register_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"request_subscription":
{ Args: { "p_method": string,"p_plan_code": string,"p_reference": string }; Returns: string
                           },
"search_unaccent":
{ Args: { "p": string }; Returns: string
                           },
"stock_sentiment":
{ Args: { "p_security": string }; Returns: {
              "achat": number,"conserver": number,"vente": number
            }[]
                           },
"submit_quiz_attempt":
{ Args: { "p_answers": Json,"p_quiz_id": string }; Returns: Json
                           },
"subscription_reminders":
{ Args: Record<PropertyKey, never>; Returns: {
              "ends_at": string,"plan_name": string,"stage": number,"user_id": string
            }[]
                           },
"sync_bonds_page":
{ Args: { "p_date": string,"p_rows": Json }; Returns: Json
                           },
"valid_quote_highlights":
{ Args: { "p": (string)[] }; Returns: boolean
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
            
          }
        }
} as const
