import assert from "node:assert/strict";
import { test } from "node:test";
import { selectHomeSession, selectPendingReview } from "../src/lib/homeSession.ts";

const now = Date.parse("2026-12-15T10:00:00Z");
const booking = (id, status, start, created = "2026-12-14T10:00:00Z") => ({
  id,
  status,
  service_name: "Caretaking",
  provider_name: "Asha",
  start_time: start,
  end_time: "2026-12-16T12:00:00Z",
  created_at: created,
});

test("live session takes priority over a scheduled booking and a request", () => {
  const result = selectHomeSession([
    booking("scheduled", "accepted", "2026-12-16T10:00:00Z"),
    booking("request", "requested", "2026-12-17T10:00:00Z"),
    booking("live", "ongoing", "2026-12-15T09:00:00Z"),
  ], now);
  assert.equal(result.kind, "live");
  assert.equal(result.booking?.id, "live");
});

test("earliest future accepted session is next; requests are not scheduled", () => {
  const result = selectHomeSession([
    booking("later", "confirmed", "2026-12-17T10:00:00Z"),
    booking("pending", "requested", "2026-12-15T11:00:00Z"),
    booking("next", "accepted", "2026-12-16T10:00:00Z"),
  ], now);
  assert.equal(result.kind, "upcoming");
  assert.equal(result.booking?.id, "next");
});

test("latest statused request appears when no session is scheduled", () => {
  const result = selectHomeSession([
    booking("older", "cancelled", "2026-12-13T10:00:00Z", "2026-12-13T09:00:00Z"),
    booking("latest", "pending", "2026-12-18T10:00:00Z", "2026-12-15T09:00:00Z"),
    booking("done", "completed", "2026-12-12T10:00:00Z", "2026-12-15T10:00:00Z"),
  ], now);
  assert.equal(result.kind, "request");
  assert.equal(result.booking?.id, "latest");
});

test("completed bookings do not replace the empty state", () => {
  assert.deepEqual(selectHomeSession([booking("done", "completed", "2026-12-12T10:00:00Z")], now), { kind: "empty" });
  assert.deepEqual(selectHomeSession([], now), { kind: "empty" });
});

test("in-progress is live and a cancelled request is shown only without a session", () => {
  assert.equal(selectHomeSession([booking("active", "in_progress", "2026-12-15T09:00:00Z")], now).kind, "live");
  const fallback = selectHomeSession([booking("cancelled", "cancelled", "2026-12-14T10:00:00Z")], now);
  assert.equal(fallback.kind, "request");
  assert.equal(fallback.booking.id, "cancelled");
});

test("priority is live, upcoming, request, then empty", () => {
  const mixed = [
    booking("request", "requested", "2026-12-17T10:00:00Z"),
    booking("scheduled", "accepted", "2026-12-16T10:00:00Z"),
    booking("live", "ongoing", "2026-12-15T09:00:00Z"),
  ];
  assert.equal(selectHomeSession(mixed, now).booking.id, "live");
  assert.equal(selectHomeSession(mixed.slice(0, 2), now).booking.id, "scheduled");
  assert.equal(selectHomeSession(mixed.slice(0, 1), now).booking.id, "request");
  assert.equal(selectHomeSession([], now).kind, "empty");
});

test("only an owner's completed unreviewed booking prompts for a review", () => {
  const completed = { ...booking("done", "completed", "2026-12-12T10:00:00Z"), family_id: "owner", review_rating: null };
  assert.equal(selectPendingReview([completed], "owner")?.id, "done");
  assert.equal(selectPendingReview([completed], "other"), null);
  assert.equal(selectPendingReview([{ ...completed, review_rating: 5 }], "owner"), null);
});

test("latest completed unreviewed session is selected", () => {
  const older = { ...booking("older", "completed", "2026-12-10T10:00:00Z"), family_id: "owner", review_rating: null, actual_end_at: "2026-12-10T11:00:00Z" };
  const newer = { ...booking("newer", "completed", "2026-12-12T10:00:00Z"), family_id: "owner", review_rating: null, actual_end_at: "2026-12-12T11:00:00Z" };
  assert.equal(selectPendingReview([older, newer], "owner")?.id, "newer");
});
