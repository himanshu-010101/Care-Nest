import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_KEY || "";

// ----------------------------------------------------
// DATABASE ENUMS & INTERFACES (matches ElderCare schema)
// ----------------------------------------------------

export type UserRole = "family" | "caretaker" | "admin";
export type VerificationStatus = "pending" | "approved" | "rejected";
export type BookingStatus =
  "requested" | "accepted" | "rejected" | "ongoing" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "paid" | "refunded";
export type TaskStatus = "pending" | "done" | "skipped";
export type MemberRole = "owner" | "family" | "friend" | "elder" | "caretaker";
export type LiveStatus =
  "requested" | "approved" | "live" | "ended" | "declined";

export type Profile = {
  id: string;
  role: UserRole;
  full_name: string;
  phone?: string | null;
  alt_phone?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  preferred_language?: string | null;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  emergency_name?: string | null;
  emergency_phone?: string | null;
  push_token?: string | null;
  is_active?: boolean;
  onboarding_done?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type Service = {
  id: number;
  name: string;
  icon?: string | null;
  description?: string | null;
  category_id?: string | null;
  base_hourly_rate?: number | null;
  estimated_minutes?: number | null;
  tags?: string[];
  add_ons?: string[];
  rating_avg?: number;
  rating_count?: number;
};

export type CaretakerProfile = {
  id: string;
  bio?: string | null;
  experience_years?: number;
  hourly_rate: number;
  skills?: string[];
  languages?: string[];
  gender?: string | null;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  service_radius_km?: number;
  last_latitude?: number | null;
  last_longitude?: number | null;
  last_seen_at?: string | null;
  is_online?: boolean;
  police_verified?: boolean;
  background_check_url?: string | null;
  id_proof_url?: string | null;
  id_proof_number?: string | null;
  certificate_url?: string | null;
  verification?: VerificationStatus;
  rating_avg?: number;
  rating_count?: number;
  created_at?: string;
};

export type CaretakerService = {
  caretaker_id: string;
  service_id: number;
  hourly_rate?: number | null;
};

export type CaretakerAvailability = {
  id: string;
  caretaker_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
};

export type Address = {
  id: string;
  user_id: string;
  label?: string;
  address_line: string;
  landmark?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  is_default?: boolean;
  created_at?: string;
};

export type Elder = {
  id: string;
  family_id: string;
  full_name: string;
  age?: number | null;
  date_of_birth?: string | null;
  gender?: string | null;
  blood_group?: string | null;
  medical_conditions?: string | null;
  allergies?: string | null;
  mobility?: string | null;
  languages?: string[];
  doctor_name?: string | null;
  doctor_phone?: string | null;
  emergency_name?: string | null;
  emergency_contact?: string | null;
  notes?: string | null;
  photo_url?: string | null;
  created_at?: string;
};

export type CareFamily = {
  id: string;
  name: string;
  elder_id?: string | null;
  created_by: string;
  invite_code?: string;
  address_line?: string | null;
  landmark?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  floor_no?: string | null;
  has_lift?: boolean | null;
  has_cctv?: boolean;
  has_pets?: boolean;
  access_instructions?: string | null;
  special_instructions?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type CareFamilyMember = {
  carefamily_id: string;
  user_id: string;
  role: MemberRole;
  can_view_live?: boolean;
  joined_at?: string;
};

export type Booking = {
  id: string;
  family_id: string;
  caretaker_id: string;
  elder_id?: string | null;
  carefamily_id?: string | null;
  service_id?: number | null;
  address_id?: string | null;
  service_address?: string | null;
  service_latitude?: number | null;
  service_longitude?: number | null;
  service_timezone?: string;
  start_time: string;
  end_time: string;
  hours?: number;
  hourly_rate: number;
  total_amount?: number | null;
  status?: BookingStatus;
  payment?: PaymentStatus;
  special_instructions?: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  allowed_radius_m?: number;
  actual_start_at?: string | null;
  actual_end_at?: string | null;
  actual_duration_seconds?: number | null;
  booked_amount?: number | null;
  approved_end_at?: string;
  delay_multiplier?: number;
  first_hour_fee?: number | null;
  additional_duration_fee?: number | null;
  delay_fee?: number | null;
  delay_minutes?: number | null;
  cancel_reason?: string | null;
  created_at?: string;
};

type GenericTableRecord = Record<string, unknown>;

type UntypedTable = {
  Row: GenericTableRecord;
  Insert: GenericTableRecord;
  Update: GenericTableRecord;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; full_name: string };
        Update: Partial<Profile>;
        Relationships: [];
      };
      addresses: {
        Row: Address;
        Insert: Partial<Address> & { user_id: string; address_line: string };
        Update: Partial<Address>;
        Relationships: [];
      };
      caretaker_profiles: {
        Row: CaretakerProfile;
        Insert: Partial<CaretakerProfile> & { id: string; hourly_rate: number };
        Update: Partial<CaretakerProfile>;
        Relationships: [];
      };
      caretaker_services: {
        Row: CaretakerService;
        Insert: CaretakerService;
        Update: Partial<CaretakerService>;
        Relationships: [];
      };
      caretaker_availability: {
        Row: CaretakerAvailability;
        Insert: Partial<CaretakerAvailability> & {
          caretaker_id: string;
          day_of_week: number;
          start_time: string;
          end_time: string;
        };
        Update: Partial<CaretakerAvailability>;
        Relationships: [];
      };
      services: {
        Row: Service;
        Insert: Partial<Service> & { name: string };
        Update: Partial<Service>;
        Relationships: [];
      };
      elders: {
        Row: Elder;
        Insert: Partial<Elder> & { family_id: string; full_name: string };
        Update: Partial<Elder>;
        Relationships: [];
      };
      carefamily: {
        Row: CareFamily;
        Insert: Partial<CareFamily> & { name: string; created_by: string };
        Update: Partial<CareFamily>;
        Relationships: [];
      };
      carefamily_members: {
        Row: CareFamilyMember;
        Insert: CareFamilyMember;
        Update: Partial<CareFamilyMember>;
        Relationships: [];
      };
      bookings: {
        Row: Booking;
        Insert: Partial<Booking> & {
          family_id: string;
          caretaker_id: string;
          start_time: string;
          end_time: string;
          hourly_rate: number;
        };
        Update: Partial<Booking>;
        Relationships: [];
      };
      booking_services: {
        Row: { booking_id: string; service_id: number };
        Insert: { booking_id: string; service_id: number };
        Update: Partial<{ booking_id: string; service_id: number }>;
        Relationships: [];
      };
      live_sessions: UntypedTable;
      medicines: UntypedTable;
      messages: UntypedTable;
      notifications: UntypedTable;
      prescriptions: UntypedTable;
      reviews: UntypedTable;
      tasks: UntypedTable;
    };
    Views: Record<string, never>;
    Functions: {
      search_caretakers: {
        Args: { p_latitude: number; p_longitude: number; p_search?: string | null };
        Returns: Record<string, unknown>[];
      };
      search_service_providers: {
        Args: { p_latitude: number; p_longitude: number };
        Returns: Record<string, unknown>[];
      };
      get_caretaker_profile: {
        Args: { p_caretaker_id: string };
        Returns: Record<string, unknown>[];
      };
      get_caretaker_reviews: {
        Args: { p_caretaker_id: string };
        Returns: Record<string, unknown>[];
      };
      submit_booking_review: {
        Args: { p_booking_id: string; p_rating: number; p_comment?: string | null };
        Returns: string;
      };
      get_care_requests_for_caretaker: {
        Args: { p_caretaker_id: string };
        Returns: Record<string, unknown>[];
      };
      get_user_bookings: {
        Args: { p_family_id: string };
        Returns: Record<string, unknown>[];
      };
      check_in_for_booking: {
        Args: { p_booking_id: string; p_latitude: number; p_longitude: number; p_accuracy: number };
        Returns: string;
      };
      get_booking_arrival: {
        Args: { p_booking_id: string };
        Returns: { checked_in_at: string | null; phone: string | null }[];
      };
      start_booking_service: {
        Args: { p_booking_id: string; p_latitude: number; p_longitude: number; p_accuracy: number };
        Returns: string;
      };
      stop_booking_service: {
        Args: { p_booking_id: string };
        Returns: { actual_end_at: string; actual_duration_seconds: number; approved_end_at: string; first_hour_fee: number; additional_duration_fee: number; delay_minutes: number; delay_fee: number; final_amount: number };
      };
      request_booking_extension: {
        Args: { p_booking_id: string; p_minutes: number };
        Returns: string;
      };
      respond_booking_extension: {
        Args: { p_request_id: string; p_accept: boolean };
        Returns: void;
      };
      get_booking_extension_requests: {
        Args: { p_booking_id: string };
        Returns: { id: string; duration_minutes: number; status: "pending" | "accepted" | "declined" | "expired"; requested_at: string; expires_at: string; responded_at: string | null }[];
      };
      request_care_family_live: {
        Args: { p_group_id: string; p_host_id: string };
        Returns: string;
      };
      respond_care_family_live: {
        Args: { p_request_id: string; p_accept: boolean };
        Returns: void;
      };
      end_care_family_live: {
        Args: { p_request_id: string };
        Returns: void;
      };
      get_care_family_live_requests: {
        Args: { p_group_id: string };
        Returns: { id: string; group_id: string; requested_by: string; requester_name: string; host_id: string; host_name: string; status: "pending" | "declined" | "expired" | "live" | "ended"; requested_at: string; expires_at: string; started_at: string | null; ended_at: string | null; duration_seconds: number | null }[];
      };
      send_care_family_live_signal: {
        Args: { p_request_id: string; p_recipient_id: string; p_kind: "join" | "offer" | "answer" | "candidate"; p_payload: Record<string, unknown> };
        Returns: number;
      };
      get_care_family_live_signals: {
        Args: { p_request_id: string; p_after_id: number };
        Returns: { id: number; sender_id: string; recipient_id: string; kind: "join" | "offer" | "answer" | "candidate"; payload: Record<string, unknown> }[];
      };
      get_my_care_circles: {
        Args: Record<string, never>;
        Returns: Record<string, unknown>[];
      };
      get_my_care_family_group_chats: {
        Args: Record<string, never>;
        Returns: Record<string, unknown>[];
      };
      get_care_family_group_messages: {
        Args: { p_group_id: string };
        Returns: { id: string; sender_id: string | null; sender_name: string; body: string; created_at: string; kind: "message" | "system"; visible_to: string[] | null; private_to_names: string[] | null; event_data: Record<string, unknown> | null; file_url: string | null; file_name: string | null; file_type: string | null; file_size: number | null }[];
      };
      send_care_family_group_attachment_message: {
        Args: { p_group_id: string; p_body: string; p_file_url: string; p_file_name: string; p_mentioned_user_ids: string[] };
        Returns: string;
      };
      send_care_family_group_message: {
        Args: { p_group_id: string; p_body: string; p_mentioned_user_ids: string[] };
        Returns: string;
      };
      add_friend_to_care_family_group: {
        Args: { p_group_id: string; p_friend_id: string };
        Returns: void;
      };
      get_care_circle_messages: {
        Args: { p_carefamily_id: string };
        Returns: { id: string; sender_id: string; sender_name: string; body: string; created_at: string }[];
      };
      send_care_circle_message: {
        Args: { p_carefamily_id: string; p_body: string };
        Returns: string;
      };
      get_friend_messages: {
        Args: { p_friend_id: string };
        Returns: { id: string; sender_id: string; sender_name: string; body: string; created_at: string; file_url: string | null; file_name: string | null; file_type: string | null; file_size: number | null }[];
      };
      send_friend_attachment_message: {
        Args: { p_friend_id: string; p_body: string; p_file_url: string; p_file_name: string };
        Returns: string;
      };
      send_friend_message: {
        Args: { p_friend_id: string; p_body: string };
        Returns: string;
      };
      join_private_care_circle: {
        Args: { p_code: string; p_role: "family" | "friend" };
        Returns: string;
      };
      send_friend_request: {
        Args: { p_identifier: string; p_carefamily_id?: string | null };
        Returns: string;
      };
      invite_friend_to_care_circle: {
        Args: { p_friend_id: string; p_carefamily_id: string };
        Returns: string;
      };
      respond_friend_request: {
        Args: { p_request_id: string; p_accept: boolean };
        Returns: void;
      };
      cancel_friend_request: {
        Args: { p_request_id: string };
        Returns: void;
      };
      get_friend_dashboard: {
        Args: Record<string, never>;
        Returns: {
          incoming: Record<string, unknown>[];
          outgoing: Record<string, unknown>[];
          friends: { id: string; chat_type: "friend_chat"; name: string; avatar_url: string | null; last_message: string | null; last_message_at: string | null }[];
        };
      };
      get_my_friend_invite_code: {
        Args: Record<string, never>;
        Returns: string;
      };
      send_friend_request_by_code: {
        Args: { p_code: string };
        Returns: string;
      };
      find_profile_by_email: {
        Args: { p_email?: string; search_email?: string };
        Returns: {
          id: string;
          full_name: string;
          email: string | null;
          phone: string | null;
          gender: string | null;
        }[];
      };
    };
  };
};

export function createClerkSupabaseClient(
  getToken: () => Promise<string | null>,
) {
  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    async accessToken() {
      try {
        return await getToken();
      } catch {
        return null;
      }
    },
  });
}
