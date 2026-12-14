export type CareCircleMember = {
  user_id: string;
  name: string;
  role: "owner" | "family" | "friend" | "elder";
};

export type CareCircleBooking = {
  id: string;
  provider_name: string | null;
  service_name: string | null;
  start_time: string;
  status: string;
};

export type CareCircleMessage = {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  created_at: string;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: number | null;
};

export type CareCircle = {
  id: string;
  name: string;
  elder_id: string | null;
  elder_name: string | null;
  created_by: string;
  my_role: "owner" | "family" | "friend" | "elder";
  invite_code: string | null;
  service_address: string;
  latitude: number | null;
  longitude: number | null;
  members: CareCircleMember[];
  bookings: CareCircleBooking[];
};

export type FriendRequest = {
  id: string;
  name: string;
  circle_name: string | null;
  recipient_id?: string;
  carefamily_id?: string | null;
  created_at: string;
};

export type FriendDashboard = {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  friends: FriendChatPreview[];
};

export type FriendChatPreview = {
  id: string;
  chat_type: "friend_chat";
  name: string;
  avatar_url?: string | null;
  last_message?: string | null;
  last_message_at?: string | null;
};

export type CareFamilyGroupMember = {
  user_id: string;
  name: string;
  role: "service_user" | "service_member" | "invited_friend";
  mention_handle: string;
};

export type CareFamilyGroupChat = {
  id: string;
  booking_id: string;
  carefamily_id: string | null;
  chat_type: "care_family_group";
  service_user_id: string;
  service_member_id: string;
  service_user_name: string;
  service_member_name: string;
  service_name: string | null;
  my_role: CareFamilyGroupMember["role"];
  members: CareFamilyGroupMember[];
  last_message: string | null;
  last_message_at: string | null;
  service_status: "scheduled" | "in_progress" | "completed" | "cancelled";
  scheduled_start_at: string;
  scheduled_end_at: string;
  scheduled_duration_hours: number | null;
  agreed_hourly_rate: number;
  booked_amount: number;
  final_amount: number | null;
  service_address: string | null;
  service_latitude: number | null;
  service_longitude: number | null;
  allowed_radius_m: number;
  actual_start_at: string | null;
  actual_end_at: string | null;
  actual_duration_seconds: number | null;
  approved_end_at: string;
  delay_multiplier: number;
  first_hour_fee: number | null;
  additional_duration_fee: number | null;
  delay_fee: number | null;
  delay_minutes: number | null;
};

export type CareFamilyExtensionRequest = {
  id: string;
  duration_minutes: number;
  status: "pending" | "accepted" | "declined" | "expired";
  requested_at: string;
  expires_at: string;
  responded_at: string | null;
};

export type CareFamilyLiveRequest = {
  id: string;
  group_id: string;
  requested_by: string;
  requester_name: string;
  host_id: string;
  host_name: string;
  status: "pending" | "declined" | "expired" | "live" | "ended";
  requested_at: string;
  expires_at: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
};

export type CareFamilyGroupMessage = {
  id: string;
  sender_id: string | null;
  sender_name: string;
  body: string;
  created_at: string;
  kind: "message" | "system";
  visible_to: string[] | null;
  private_to_names: string[] | null;
  event_data: Record<string, unknown> | null;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: number | null;
};
