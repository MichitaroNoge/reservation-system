import type { ReservationAvailability } from "./reservation-availability";

type Overlap = ReservationAvailability["overlaps"][number];
type ReviewRow = Overlap & { reservationKind: "confirmed" | "temporary" | "unknown"; note?: string };

/** Use the existing simultaneous peak, rather than summing non-simultaneous bookings. */
export function reservationApprovalReview(availability: ReservationAvailability) {
  const approved: ReviewRow[] = [], pending: ReviewRow[] = [];
  for (const row of availability.overlaps) {
    const conversion = row.status === "confirmed_requested" && row.requestType === "confirmed_from_temporary";
    const cancellationNote = row.status === "cancellation_requested" ? "キャンセル申請中" : undefined;
    if (row.kind !== "pending") approved.push({ ...row, reservationKind: row.kind === "booked" ? "confirmed" : "temporary", note: conversion ? "本予約への変更申請中" : cancellationNote });
    if (row.kind === "pending" || conversion) {
      const sourceStatus = row.status === "cancellation_requested" ? row.cancellationPreviousStatus : row.status;
      pending.push({ ...row, reservationKind: sourceStatus === "confirmed_requested" ? "confirmed" : sourceStatus === "temporary_requested" ? "temporary" : "unknown", note: conversion ? "仮予約からの変更申請" : cancellationNote });
    }
  }
  pending.sort((a, b) => Number(b.reservationKind === "confirmed") - Number(a.reservationKind === "confirmed"));
  const pendingConfirmedCount = availability.overlaps.filter(row => row.status === "confirmed_requested").length;
  const excess = availability.capacity === null ? null : Math.max(0, availability.combined - availability.capacity);
  const warnings: string[] = [];
  if (excess) warnings.push(`受入上限を${excess.toLocaleString("ja-JP")}名超過します。`);
  if (pendingConfirmedCount) warnings.push(`他に未承認の本予約が${pendingConfirmedCount}件あります。`);
  if (availability.capacity === null) warnings.push("受入上限が未設定です。");
  if (availability.uncertain) warnings.push("利用時間が未設定の予約があります。受入人数を確認してください。");
  return { approved, pending, pendingConfirmedCount, approvedPeople: availability.combinedPeak, excess, warnings };
}

export type ApprovalReviewRow = ReturnType<typeof reservationApprovalReview>["approved"][number];
