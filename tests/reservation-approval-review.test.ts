import assert from "node:assert/strict";
import { test } from "node:test";
import { reservationAvailability, type AvailabilityReservation } from "../lib/reservation-availability";
import { reservationApprovalReview } from "../lib/reservation-approval-review";

const row = (id: string, people: number, status: AvailabilityReservation["status"], changes: Partial<AvailabilityReservation> = {}): AvailabilityReservation => ({ id, customer: id, date: "2026-12-31", startTime: "18:00", endTime: "19:30", menuItems: [], people, status, ...changes });
const target = row("target", 50, "temporary_requested");
const review = (rows: AvailabilityReservation[], capacity: number | null = 100, current = target) => reservationApprovalReview(reservationAvailability(current, rows, capacity, []));

test("approved totals include confirmed and tentative bookings, exclude pending requests, and warn for both conditions", () => {
  const result = review([target, row("booked", 20, "confirmed"), row("tentative", 80, "temporary_confirmed"), row("pending-temp", 90, "temporary_requested"), row("pending-confirmed", 50, "confirmed_requested")]);
  assert.equal(result.approvedPeople, 100);
  assert.equal(result.excess, 50);
  assert.deepEqual(result.approved.map(r => [r.id, r.reservationKind]), [["booked", "confirmed"], ["tentative", "temporary"]]);
  assert.deepEqual(result.pending.map(r => [r.id, r.reservationKind]), [["pending-confirmed", "confirmed"], ["pending-temp", "temporary"]]);
  assert.equal(result.pendingConfirmedCount, 1);
  assert.deepEqual(result.warnings, ["受入上限を50名超過します。", "他に未承認の本予約が1件あります。"]);
});

test("capacity and priority warnings are independent, including a fully occupied but valid result", () => {
  assert.deepEqual(review([row("booked", 50, "confirmed")]).warnings, []);
  assert.equal(review([row("booked", 50, "confirmed")]).excess, 0);
  assert.deepEqual(review([row("pending", 999, "confirmed_requested")]).warnings, ["他に未承認の本予約が1件あります。"]);
  assert.deepEqual(review([row("booked", 100, "confirmed")]).warnings, ["受入上限を50名超過します。"]);
  assert.deepEqual(review([]).warnings, []);
});

test("overlapping approval candidates exclude the target, closed reservations and adjacent intervals", () => {
  const current = row("self", 50, "confirmed_requested");
  const result = review([current, row("closed", 50, "cancelled"), row("rejected", 50, "confirmed_rejected"), row("adjacent", 50, "confirmed_requested", { startTime: "19:30", endTime: "20:00" }), row("earlier", 50, "confirmed_requested", { startTime: "17:00", endTime: "18:00" })], 100, current);
  assert.deepEqual(result.pending, []);
  assert.equal(result.pendingConfirmedCount, 0);
  assert.deepEqual(result.warnings, []);
});

test("conversion requests show existing tentative occupancy and pending confirmed intent without double counting", () => {
  const conversion = row("conversion", 40, "confirmed_requested", { requestType: "confirmed_from_temporary" });
  const result = review([conversion]);
  assert.equal(result.approvedPeople, 40);
  assert.equal(result.approved[0].reservationKind, "temporary");
  assert.equal(result.approved[0].note, "本予約への変更申請中");
  assert.equal(result.pending[0].reservationKind, "confirmed");
  assert.equal(result.pending[0].note, "仮予約からの変更申請");
  assert.equal(result.pendingConfirmedCount, 1);
  assert.equal(result.excess, 0);
  const self = review([conversion], 100, conversion);
  assert.equal(self.approvedPeople, 0);
  assert.equal(self.pendingConfirmedCount, 0);
});

test("cancellation requests retain previous kind but are not counted as new pending confirmed requests", () => {
  const result = review([row("cancel-booked", 10, "cancellation_requested", { cancellationPreviousStatus: "confirmed" }), row("cancel-temp", 20, "cancellation_requested", { cancellationPreviousStatus: "temporary_confirmed" }), row("cancel-pending-temp", 30, "cancellation_requested", { cancellationPreviousStatus: "temporary_requested" }), row("cancel-pending-confirmed", 40, "cancellation_requested", { cancellationPreviousStatus: "confirmed_requested" })]);
  assert.equal(result.approvedPeople, 30);
  assert.deepEqual(result.approved.map(r => r.reservationKind), ["confirmed", "temporary"]);
  assert.deepEqual(result.pending.map(r => r.reservationKind), ["confirmed", "temporary"]);
  assert(result.approved.every(r => r.note === "キャンセル申請中"));
  assert.equal(result.pendingConfirmedCount, 0);
});

test("the breakdown is from the same simultaneous peak and does not add category maxima", () => {
  const current = row("current", 50, "temporary_requested", { startTime: "12:00", endTime: "14:00" });
  const availability = reservationAvailability(current, [row("booked", 80, "confirmed", { startTime: "12:00", endTime: "13:00" }), row("tentative", 70, "temporary_confirmed", { startTime: "13:00", endTime: "14:00" })], 150, []);
  const result = reservationApprovalReview(availability);
  assert.equal(result.approvedPeople, 80);
  assert.equal(availability.bookedAtPeak, 80);
  assert.equal(availability.temporaryAtPeak, 0);
  assert.equal(availability.combined, 130);
  assert.equal(result.excess, 0);
});

test("overnight confirmed requests are included, while the next non-overlapping request is not", () => {
  const current = row("night", 20, "temporary_requested", { date: "2027-01-01", startTime: "00:30", endTime: "01:30" });
  const result = review([row("previous", 30, "confirmed_requested", { startTime: "23:00", endTime: "01:00" }), row("next", 30, "confirmed_requested", { date: "2027-01-01", startTime: "01:30", endTime: "02:00" })], 100, current);
  assert.deepEqual(result.pending.map(r => r.id), ["previous"]);
  assert.equal(result.pendingConfirmedCount, 1);
});

test("unset, explicit zero and uncertain capacity states remain distinguishable", () => {
  assert.equal(review([], null).excess, null);
  assert.deepEqual(review([], null).warnings, ["受入上限が未設定です。"]);
  assert.equal(review([], 0).excess, 50);
  assert(review([row("unknown", 30, "confirmed", { endTime: undefined })]).warnings.some(text => text.includes("利用時間が未設定")));
});
