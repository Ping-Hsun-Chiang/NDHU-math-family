
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "account_binding_requests": {
                  Row: {
                    "created_at": string,"id": string,"member_id": string,"message": string,"requester_id": string,"reviewed_at": string | null,"reviewer_id": string | null,"reviewer_note": string | null,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"member_id": string,"message": string,"requester_id": string,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"reviewer_note"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"member_id"?: string,"message"?: string,"requester_id"?: string,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"reviewer_note"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_binding_requests_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "account_binding_requests_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_logs": {
                  Row: {
                    "action": string,"admin_id": string | null,"created_at": string,"id": string,"new_data": Json | null,"old_data": Json | null,"target_id": string | null,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"target_id"?: string | null,"target_type": string
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"target_id"?: string | null,"target_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"families": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"member_account_bindings": {
                  Row: {
                    "created_at": string,"id": string,"member_id": string,"user_id": string,"verified_at": string,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"member_id": string,"user_id": string,"verified_at"?: string,"verified_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"member_id"?: string,"user_id"?: string,"verified_at"?: string,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_account_bindings_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_account_bindings_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_change_requests": {
                  Row: {
                    "created_at": string,"current_data": NonNullable<Json>,"id": string,"member_id": string,"proposed_data": NonNullable<Json>,"reason": string,"request_type": string,"requester_id": string,"reviewed_at": string | null,"reviewer_id": string | null,"reviewer_note": string | null,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_data": NonNullable<Json>,"id"?: string,"member_id": string,"proposed_data": NonNullable<Json>,"reason": string,"request_type": string,"requester_id": string,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"reviewer_note"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"current_data"?: NonNullable<Json>,"id"?: string,"member_id"?: string,"proposed_data"?: NonNullable<Json>,"reason"?: string,"request_type"?: string,"requester_id"?: string,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"reviewer_note"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_change_requests_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_change_requests_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_private_info": {
                  Row: {
                    "admin_note": string | null,"contact_email": string | null,"member_id": string,"student_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"contact_email"?: string | null,"member_id": string,"student_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "admin_note"?: string | null,"contact_email"?: string | null,"member_id"?: string,"student_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_private_info_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_private_info_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "auth_user_id": string | null,"created_at": string,"deleted_at": string | null,"family_id": string,"id": string,"introduction": string | null,"is_active": boolean,"name": string,"photo_url": string | null,"show_introduction": boolean,"show_photo": boolean,"student_year": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"family_id": string,"id"?: string,"introduction"?: string | null,"is_active"?: boolean,"name": string,"photo_url"?: string | null,"show_introduction"?: boolean,"show_photo"?: boolean,"student_year": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "auth_user_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"family_id"?: string,"id"?: string,"introduction"?: string | null,"is_active"?: boolean,"name"?: string,"photo_url"?: string | null,"show_introduction"?: boolean,"show_photo"?: boolean,"student_year"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "public_families"
      referencedColumns: ["id"]
    }
                  ]
                },"relationship_change_requests": {
                  Row: {
                    "created_at": string,"current_data": Json | null,"id": string,"junior_id": string,"reason": string,"relationship_id": string | null,"request_type": string,"requester_id": string,"reviewed_at": string | null,"reviewer_id": string | null,"reviewer_note": string | null,"senior_id": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"current_data"?: Json | null,"id"?: string,"junior_id": string,"reason": string,"relationship_id"?: string | null,"request_type": string,"requester_id": string,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"reviewer_note"?: string | null,"senior_id": string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"current_data"?: Json | null,"id"?: string,"junior_id"?: string,"reason"?: string,"relationship_id"?: string | null,"request_type"?: string,"requester_id"?: string,"reviewed_at"?: string | null,"reviewer_id"?: string | null,"reviewer_note"?: string | null,"senior_id"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "relationship_change_requests_junior_id_fkey"
      columns: ["junior_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationship_change_requests_junior_id_fkey"
      columns: ["junior_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationship_change_requests_senior_id_fkey"
      columns: ["senior_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationship_change_requests_senior_id_fkey"
      columns: ["senior_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"relationships": {
                  Row: {
                    "created_at": string,"id": string,"junior_id": string,"senior_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"junior_id": string,"senior_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"junior_id"?: string,"senior_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "relationships_junior_id_fkey"
      columns: ["junior_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_junior_id_fkey"
      columns: ["junior_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_senior_id_fkey"
      columns: ["senior_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_senior_id_fkey"
      columns: ["senior_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "public_families": {
                  Row: {
                    "description": string | null,"id": string,"member_count": number | null,"name": string,"year_count": number | null,"year_max": number | null,"year_min": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"public_members": {
                  Row: {
                    "created_at": string,"family_id": string,"family_name": string,"id": string,"introduction": string | null,"name": string,"photo_url": string | null,"student_year": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "public_families"
      referencedColumns: ["id"]
    }
                  ]
                },"public_relationships": {
                  Row: {
                    "family_id": string,"id": string,"junior_id": string,"senior_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "public_families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_junior_id_fkey"
      columns: ["junior_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_junior_id_fkey"
      columns: ["junior_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_senior_id_fkey"
      columns: ["senior_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "relationships_senior_id_fkey"
      columns: ["senior_id"]
isOneToOne: false
      referencedRelation: "public_members"
      referencedColumns: ["id"]
    }
                  ]
                },"public_stats": {
                  Row: {
                    "family_count": number | null,"member_count": number | null,"relationship_count": number | null,"year_count": number | null,"year_max": number | null,"year_min": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_bind_account":
{ Args: { "p_member_id": string,"p_user_id": string }; Returns: undefined
                           },
"admin_export_backup":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_import_batch":
{ Args: { "p_payload": Json }; Returns: Json
                           },
"admin_list_accounts":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"email": string,"email_confirmed_at": string,"last_sign_in_at": string,"member_id": string,"member_name": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
            }[]
                           },
"admin_review_binding_request":
{ Args: { "p_decision": string,"p_note"?: string,"p_request_id": string }; Returns: undefined
                           },
"admin_review_member_change_request":
{ Args: { "p_decision": string,"p_note"?: string,"p_request_id": string }; Returns: undefined
                           },
"admin_review_relationship_change_request":
{ Args: { "p_decision": string,"p_note"?: string,"p_request_id": string }; Returns: undefined
                           },
"admin_unbind_account":
{ Args: { "p_member_id": string }; Returns: undefined
                           },
"current_member_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_my_account":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_verified_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"revise_binding_request":
{ Args: { "p_member_id": string,"p_message": string,"p_request_id": string }; Returns: undefined
                           },
"revise_member_change_request":
{ Args: { "p_proposed": Json,"p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"revise_relationship_change_request":
{ Args: { "p_junior_id": string,"p_reason": string,"p_request_id": string,"p_senior_id": string }; Returns: undefined
                           },
"submit_binding_request":
{ Args: { "p_member_id": string,"p_message": string }; Returns: string
                           },
"submit_member_change_request":
{ Args: { "p_proposed": Json,"p_reason": string }; Returns: string
                           },
"submit_relationship_change_request":
{ Args: { "p_junior_id": string,"p_reason": string,"p_relationship_id": string,"p_request_type": string,"p_senior_id": string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "super_admin"|"verified_member","request_status": "pending"|"approved"|"rejected"|"needs_revision"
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
  "public": {
          Enums: {
            "app_role": ["super_admin", "verified_member"],"request_status": ["pending", "approved", "rejected", "needs_revision"]
          }
        }
} as const
