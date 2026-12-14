import assert from "node:assert/strict";
import { test } from "node:test";
import { canMemberStartService, canStartService, calculateServiceBill, delaySurchargePercent, visibleGroupMessages } from "../src/lib/serviceLifecycle.ts";

const scheduledStart = "2027-01-01T10:00:00.000Z";

test("only accepted service opens at the exact 30-minute boundary", () => {
  assert.equal(canStartService("accepted", scheduledStart, Date.parse("2027-01-01T09:29:59.999Z")), false);
  assert.equal(canStartService("accepted", scheduledStart, Date.parse("2027-01-01T09:30:00.000Z")), true);
  assert.equal(canStartService("scheduled", scheduledStart, Date.parse("2027-01-01T09:30:00.000Z")), true);
  assert.equal(canStartService("requested", scheduledStart, Date.parse("2027-01-01T10:00:00.000Z")), false);
  assert.equal(canStartService("ongoing", scheduledStart, Date.parse("2027-01-01T10:00:00.000Z")), false);
  assert.equal(canStartService("completed", scheduledStart, Date.parse("2027-01-01T10:00:00.000Z")), false);
  assert.equal(canMemberStartService("service_user", "scheduled", scheduledStart, Date.parse("2027-01-01T09:30:00.000Z")), false);
  assert.equal(canMemberStartService("service_member", "scheduled", scheduledStart, Date.parse("2027-01-01T11:00:00.000Z")), true);
});

test("billing keeps the first hour fixed and prorates time and delay separately", () => {
  assert.equal(delaySurchargePercent(1.15), 15);
  assert.equal(delaySurchargePercent(1.20), 20);
  assert.equal(delaySurchargePercent(0.5), 50);
  assert.deepEqual(calculateServiceBill(600, 30 * 60, 0), {
    firstHourFee: 600, additionalDurationFee: 0, delayFee: 0, total: 600,
  });
  assert.deepEqual(calculateServiceBill(600, 60 * 60, 0), {
    firstHourFee: 600, additionalDurationFee: 0, delayFee: 0, total: 600,
  });
  assert.deepEqual(calculateServiceBill(600, 90 * 60, 15 * 60, 1.15), {
    firstHourFee: 600, additionalDurationFee: 300, delayFee: 22.5, total: 922.5,
  });
  assert.deepEqual(calculateServiceBill(600, 90 * 60, 0, 1.15), {
    firstHourFee: 600, additionalDurationFee: 300, delayFee: 0, total: 900,
  });
  assert.deepEqual(calculateServiceBill(600, 45 * 60, 15 * 60, 1.15), {
    firstHourFee: 600, additionalDurationFee: 0, delayFee: 22.5, total: 622.5,
  });
});

test("private group messages are shown only to sender and mentioned recipients", () => {
  const publicMessage = { id: "public", visible_to: null };
  const privateMessage = { id: "private", visible_to: ["sender", "friend"], file_url: "storage://chat-attachments/sender/private-file" };
  const invalidMessage = { id: "untyped" };
  const messages = [publicMessage, privateMessage, invalidMessage];
  assert.deepEqual(visibleGroupMessages(messages, "sender"), [publicMessage, privateMessage]);
  assert.deepEqual(visibleGroupMessages(messages, "friend"), [publicMessage, privateMessage]);
  assert.deepEqual(visibleGroupMessages(messages, "caretaker"), [publicMessage]);
  assert.deepEqual(visibleGroupMessages(messages, undefined), [publicMessage]);
});
