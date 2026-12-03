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
export type MemberRole = "owner" | "family" | "elder" | "caretaker";
export type LiveStatus =
  "requested" | "approved" | "live" | "ended" | "declined";

export interface Profile {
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
}

export interface Service {
  id: number;
  name: string;
  icon?: string | null;
  description?: string | null;
}

export interface CaretakerProfile {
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
  certificate_url?: string | null;
  verification?: VerificationStatus;
  rating_avg?: number;
  rating_count?: number;
  created_at?: string;
}

export interface CaretakerService {
  caretaker_id: string;
  service_id: number;
}

export interface CaretakerAvailability {
  id: string;
  caretaker_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

export interface Address {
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
}

export interface Elder {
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
}

export interface CareFamily {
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
}

export interface CareFamilyMember {
  carefamily_id: string;
  user_id: string;
  role: MemberRole;
  can_view_live?: boolean;
  joined_at?: string;
}

export interface Booking {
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
  cancel_reason?: string | null;
  created_at?: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; full_name: string };
        Update: Partial<Profile>;
      };
      caretaker_profiles: {
        Row: CaretakerProfile;
        Insert: Partial<CaretakerProfile> & { id: string; hourly_rate: number };
        Update: Partial<CaretakerProfile>;
      };
      services: {
        Row: Service;
        Insert: Partial<Service> & { name: string };
        Update: Partial<Service>;
      };
      caretaker_services: {
        Row: CaretakerService;
        Insert: CaretakerService;
        Update: Partial<CaretakerService>;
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
      };
      addresses: {
        Row: Address;
        Insert: Partial<Address> & { user_id: string; address_line: string };
        Update: Partial<Address>;
      };
      elders: {
        Row: Elder;
        Insert: Partial<Elder> & { family_id: string; full_name: string };
        Update: Partial<Elder>;
      };
      careFamily: {
        Row: CareFamily;
        Insert: Partial<CareFamily> & { name: string; created_by: string };
        Update: Partial<CareFamily>;
      };
      carefamily_members: {
        Row: CareFamilyMember;
        Insert: CareFamilyMember;
        Update: Partial<CareFamilyMember>;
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
      };
    };
  };
}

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
