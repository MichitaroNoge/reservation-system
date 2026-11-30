"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { AdminActions } from "@/components/ui/admin-interactions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ReservationInquiryHistoryButton } from "@/components/inquiries/reservation-inquiry-history";
import { reservationApplicationDetails, type ReservationAvailability } from "@/lib/reservation-availability";
import { reservationApprovalReview, type ApprovalReviewRow } from "@/lib/reservation-approval-review";
import type { Reservation } from "@/lib/domain";
import { requestJson } from "../api-client";
import { ReservationHistoryButton } from "./reservation-history";

const people = (value: number) => value.toLocaleString("ja-JP") + "名";

export function ApprovalCapacitySummary({ availability }: { availability: ReservationAvailability }) {
  const { approvedPeople, excess } = reservationApprovalReview(availability);
  return <section aria-label="人数の集計">
    <p className="mb-1.5 text-right text-xs text-muted-foreground">受入上限：{availability.capacity === null ? "未設定" : people(availability.capacity)}</p>
    <table className="w-full table-fixed border-collapse text-center tabular-nums">
      <thead className="bg-muted text-xs text-muted-foreground"><tr>
        <th scope="col" className="border-b border-border px-1 py-2 text-center font-normal">承認済み</th>
        <th scope="col" className="border-b border-border px-1 py-2 text-center font-normal">今回の申請</th>
        <th scope="col" className="border-b border-border bg-accent px-1 py-2 text-center font-medium text-accent-foreground">承認後の合計</th>
      </tr></thead>
      <tbody><tr>
        <td className="border-b border-border px-1 py-3 align-top"><span className="text-lg font-semibold">{people(approvedPeople)}</span>
          <span className="mt-1 flex flex-wrap justify-center gap-x-3 text-xs text-muted-foreground"><span className="whitespace-nowrap">本予約 {people(availability.bookedAtPeak)}</span><span className="whitespace-nowrap">仮予約 {people(availability.temporaryAtPeak)}</span></span>
        </td>
        <td className="border-b border-border px-1 py-3 align-top"><span className="text-lg font-semibold">{people(availability.current)}</span></td>
        <td className={"border-b border-border bg-accent px-1 py-3 align-top text-lg font-semibold " + (excess ? "text-destructive" : "text-foreground")}>{people(availability.combined)}</td>
      </tr></tbody>
    </table>
    {Boolean(excess) && <Alert className="mt-3 flex items-center gap-3 border-l-4 border-destructive/50 bg-destructive/10 text-base font-semibold text-destructive sm:text-lg"><TriangleAlert aria-hidden className="size-5 shrink-0" /><span>受入上限を{people(excess!)}超過</span></Alert>}
    {excess === 0 && <p className="mt-2 text-sm text-success">承認後の空き：{people(availability.capacity! - availability.combined)}</p>}
    {availability.capacity === null && <Alert className="mt-3 border-warning/30 bg-warning/10 text-warning">受入上限が未設定です。</Alert>}
    {availability.uncertain && <Alert className="mt-3 border-warning/30 bg-warning/10 text-warning">利用時間が未設定の予約があります。受入人数を確認してください。</Alert>}
  </section>;
}

function OverlapTable({ title, rows, currentDate, onDetail }: { title: string; rows: ApprovalReviewRow[]; currentDate: string; onDetail: (id: string) => void }) {
  return <section>
    <h4 className="mb-2 text-sm font-medium">{title}</h4>
    {rows.length ? <div className="overflow-x-auto"><table aria-label={title + "の重なる予約"} className="w-full min-w-[410px] table-fixed text-left text-xs">
      <thead className="bg-muted text-muted-foreground"><tr><th scope="col" className="w-1/4 px-2 py-2 font-normal">利用時間</th><th scope="col" className="w-[38%] px-2 py-2 font-normal">予約者・予約番号</th><th scope="col" className="w-[22%] px-2 py-2 font-normal">区分</th><th scope="col" className="w-[15%] px-2 py-2 text-right font-normal">人数</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id} className={"border-b border-border " + (row.reservationKind === "confirmed" ? "bg-primary/5" : "")}>
        <td className="whitespace-nowrap px-2 py-3 align-top">{row.date !== currentDate && <span className="block">{row.date}</span>}{row.startTime ?? "未設定"}〜{row.endTime ?? "未設定"}</td>
        <td className="break-words px-2 py-3 align-top">{row.reservationKind === "temporary" ? <button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => onDetail(row.id)}>{row.customer}</button> : row.customer}<span className="mt-1 block text-muted-foreground">{row.id}</span></td>
        <td className="px-2 py-3 align-top">{row.reservationKind === "confirmed" ? <span className="inline-block whitespace-nowrap rounded-sm bg-primary px-2 py-0.5 font-semibold text-primary-foreground">本予約</span> : row.reservationKind === "temporary" ? "仮予約" : "未記録"}{row.note && <span className="mt-1 block text-muted-foreground">{row.note}</span>}</td>
        <td className="whitespace-nowrap px-2 py-3 text-right align-top tabular-nums">{people(row.people)}{row.tcCount > 0 && <span className="mt-1 block text-muted-foreground">うちT/C {people(row.tcCount)}</span>}</td>
      </tr>)}</tbody>
    </table></div> : <p className="py-2 text-xs text-muted-foreground">該当する予約はありません。</p>}
  </section>;
}

export function ApprovalOverlaps({ availability, currentDate, onDetail }: { availability: ReservationAvailability; currentDate: string; onDetail: (id: string) => void }) {
  const { approved, pending, pendingConfirmedCount } = reservationApprovalReview(availability);
  return <section className="space-y-4 border-t border-border pt-4">
    {pendingConfirmedCount > 0 && <p role="status" className="flex items-center gap-2 rounded-md bg-warning/10 px-3 py-3 text-sm font-medium text-warning"><CircleAlert aria-hidden className="size-4 shrink-0" />他に未承認の本予約が{pendingConfirmedCount}件あります</p>}
    <h3 className="text-sm font-semibold">時間が重なる予約</h3>
    <OverlapTable title="未承認" rows={pending} currentDate={currentDate} onDetail={onDetail} />
    <OverlapTable title="承認済み" rows={approved} currentDate={currentDate} onDetail={onDetail} />
  </section>;
}

export function ApprovalReservationDetailsDialog({ reservationId, reservation, getAdminToken, onClose, returnFocus }: { reservationId: string; reservation?: Reservation; getAdminToken: () => Promise<string>; onClose: () => void; returnFocus?: HTMLElement | null }) {
  const [data, setData] = useState<Reservation | null>(reservation ?? null);
  const [loading, setLoading] = useState(!reservation), [error, setError] = useState(""), [reload, setReload] = useState(0);
  const auth = useRef(getAdminToken); auth.current = getAdminToken;
  useEffect(() => {
    if (reservation) return;
    const controller = new AbortController(); setLoading(true); setError("");
    void (async () => {
      const result = await requestJson<{ reservation: Reservation }>("/api/reservations/" + encodeURIComponent(reservationId), { authToken: await auth.current(), cache: "no-store", signal: controller.signal });
      if (!controller.signal.aborted) setData(result.reservation);
    })().catch(caught => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "予約内容を取得できませんでした。"); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reservation, reservationId, reload]);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden" onCloseAutoFocus={event => { if (returnFocus?.isConnected) { event.preventDefault(); returnFocus.focus(); } }}>
    <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4"><DialogTitle>予約内容の詳細</DialogTitle><Button type="button" variant="ghost" size="icon" aria-label="予約内容の詳細を閉じる" onClick={onClose}><X aria-hidden className="size-5" /></Button><DialogDescription className="sr-only">保存された予約内容を確認します。</DialogDescription></header>
    <div className="min-h-0 space-y-4 overflow-y-auto p-5">
      {loading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle aria-hidden className="size-4 animate-spin" />予約内容を読み込み中…</p>}
      {error && <Alert><p>{error}</p><Button type="button" variant="outline" className="mt-3" onClick={() => setReload(value => value + 1)}>再読み込み</Button></Alert>}
      {data && !error && !loading && <><dl className="divide-y divide-border">{reservationApplicationDetails(data).map(row => <div key={row.label} className="grid gap-1 py-2 text-sm sm:grid-cols-[160px_1fr] sm:gap-3"><dt className="text-muted-foreground">{row.label}</dt><dd className="min-w-0 whitespace-pre-wrap break-words">{row.value}</dd></div>)}</dl><div className="flex flex-wrap gap-2 border-t border-border pt-4"><ReservationInquiryHistoryButton reservationNumber={reservationId} audience="admin" getToken={getAdminToken} /><ReservationHistoryButton reservationId={reservationId} getAdminToken={getAdminToken} /></div></>}
    </div>
    <AdminActions><Button type="button" variant="outline" onClick={onClose}>戻る</Button></AdminActions>
  </DialogContent></Dialog>;
}
