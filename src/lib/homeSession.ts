export type HomeBooking = {
  id: string;
  caretaker_id?: string;
  family_id?: string;
  status: string;
  service_name: string | null;
  provider_name: string | null;
  start_time: string;
  end_time: string;
  actual_start_at?: string | null;
  actual_end_at?: string | null;
  created_at: string;
  review_rating?: number | null;
  circle_name?: string | null;
  elder_name?: string | null;
};

export type HomeSession =
  | { kind: "live" | "upcoming" | "request"; booking: HomeBooking }
  | { kind: "empty" };

const liveStatuses = new Set(["ongoing", "in_progress"]);
const scheduledStatuses = new Set(["accepted", "confirmed"]);
const requestStatuses = new Set(["pending", "requested", "accepted", "confirmed", "cancelled", "rejected"]);

function timestamp(value: string | null | undefined) {
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : 0;
}

export function selectHomeSession(bookings: HomeBooking[], nowMs: number): HomeSession {
  const live = bookings
    .filter((booking) => liveStatuses.has(booking.status.toLowerCase()))
    .sort(
      (a, b) =>
        timestamp(b.actual_start_at || b.start_time) -
        timestamp(a.actual_start_at || a.start_time),
    )[0];
  if (live) return { kind: "live", booking: live };

  const upcoming = bookings
    .filter(
      (booking) =>
        scheduledStatuses.has(booking.status.toLowerCase()) &&
        timestamp(booking.start_time) >= nowMs,
    )
    .sort((a, b) => timestamp(a.start_time) - timestamp(b.start_time))[0];
  if (upcoming) return { kind: "upcoming", booking: upcoming };

  const request = bookings
    .filter((booking) => requestStatuses.has(booking.status.trim().toLowerCase()))
    .sort((a, b) => timestamp(b.created_at) - timestamp(a.created_at))[0];
  return request ? { kind: "request", booking: request } : { kind: "empty" };
}

export function selectPendingReview(bookings: HomeBooking[], userId: string | undefined) {
  if (!userId) return null;
  return bookings
    .filter((booking) =>
      booking.family_id === userId &&
      booking.status.toLowerCase() === "completed" &&
      booking.review_rating == null,
    )
    .sort((a, b) =>
      timestamp(b.actual_end_at || b.end_time) - timestamp(a.actual_end_at || a.end_time),
    )[0] ?? null;
}
