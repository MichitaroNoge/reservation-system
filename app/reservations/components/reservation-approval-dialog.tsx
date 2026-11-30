"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, LoaderCircle, X } from "lucide-react";
import { AdminActions, useAdminInteractions } from "@/components/ui/admin-interactions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { approvalDecision, type AvailabilityResponse } from "@/lib/reservation-availability";
import { reservationApprovalReview } from "@/lib/reservation-approval-review";
import { ApprovalCapacitySummary, ApprovalOverlaps, ApprovalReservationDetailsDialog } from "./reservation-approval-content";
import type { Reservation, Status } from "../types";
import { requestJson } from "../api-client";

type Props = { reservation: Reservation; getAdminToken: () => Promise<string>; onClose: () => void; onDecision: (id: string, status: Status) => Promise<boolean> };
export function ReservationApprovalDialog({ reservation, getAdminToken, onClose, onDecision }: Props) {
  const { confirm } = useAdminInteractions();
  const auth = useRef(getAdminToken); auth.current = getAdminToken;
  const [data, setData] = useState<AvailabilityResponse | null>(null);
  const [error, setError] = useState(""), [loading, setLoading] = useState(true), [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false), [detailId, setDetailId] = useState<string | null>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const openDetail = (id: string) => { detailTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setDetailId(id); };
  useEffect(() => {
    let cancelled = false; setLoading(true); setError(""); setData(null);
    void (async () => {
      const authToken = await auth.current();
      if (cancelled) return;
      const result = await requestJson<AvailabilityResponse>("/api/reservations/" + encodeURIComponent(reservation.id) + "/availability", { authToken, cache: "no-store" });
      if (!cancelled) setData(result);
    })().catch(caught => { if (!cancelled) setError(caught instanceof Error ? caught.message : "受入状況を取得できませんでした。"); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reservation.id, reload]);
  const current = data?.reservation ?? { ...reservation, menuItems: reservation.menuItems ?? [], totalAmount: reservation.totalAmount ?? 0 };
  const availability = data?.availability;
  const review = availability ? reservationApprovalReview(availability) : null;
  const requestedPeople = availability?.current ?? current.people;
  const decision = approvalDecision(current.status, current.requestType);
  const blocked = Boolean(availability?.blockedPeriods.length);
  const disabled = busy || loading || !data || !decision || Boolean(error);
  const apply = async (action: "approve" | "reject") => {
    if (!decision || disabled) return false;
    setBusy(true); setError("");
    try {
      const latest = await requestJson<AvailabilityResponse>("/api/reservations/" + encodeURIComponent(current.id) + "/availability", { authToken: await auth.current(), cache: "no-store" });
      if (JSON.stringify(latest) !== JSON.stringify(data)) {
        setData(latest); setError("予約内容または受入状況が更新されました。再読み込みして内容を確認してください。");
        throw new Error("予約内容または受入状況が更新されました。戻って受入状況を再読み込みしてください。");
      }
      if (action === "approve" && latest.availability.blockedPeriods.length) throw new Error("受入不可の日時と重なるため承認できません。");
      if (await onDecision(current.id, decision[action])) { onClose(); return true; }
      throw new Error("保存できませんでした。受入状況を再読み込みしてからお試しください。");
    } finally { setBusy(false); }
  };
  const ask = (action: "approve" | "reject") => {
    if (disabled || action === "approve" && blocked) return;
    const warning = action === "approve" && Boolean(review?.warnings.length);
    void confirm({
      title: action === "approve" ? warning ? "承認前の最終確認" : "予約を承認しますか？" : "予約申請を却下しますか？",
      description: action === "reject" ? current.requestType === "confirmed_from_temporary" ? "本予約への変更申請を却下し、仮予約に戻します。" : "この予約申請を却下します。" : warning ? "以下を確認のうえ、この予約を承認しますか？" : "この予約申請を承認します。",
      details: <div className="space-y-4 text-sm"><p className="break-words">{current.id} ／ {current.customer}<br />{current.date} {current.startTime ?? "未設定"}〜{current.endTime ?? "未設定"} ／ {requestedPeople.toLocaleString("ja-JP")}名</p>
        {warning && <div className="space-y-2 rounded-md bg-warning/10 p-3 font-medium text-warning">{review!.warnings.map(message => <p key={message}>{message}</p>)}</div>}
      </div>,
      confirmLabel: action === "approve" ? warning ? "確認して承認する" : "承認する" : "却下する",
      destructive: action === "reject", onConfirm: () => apply(action),
      returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    });
  };
  return <><Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4"><DialogTitle>予約承認</DialogTitle><Button type="button" variant="ghost" size="icon" disabled={busy} aria-label="予約承認を閉じる" onClick={onClose}><X aria-hidden className="size-5" /></Button><DialogDescription className="sr-only">予約人数と重なる予約を確認し、承認または却下します。</DialogDescription></header>
    <div className="grid min-h-0 min-w-0 grid-cols-1 gap-5 overflow-y-auto p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-semibold">{current.customer}</h3><span className="rounded-sm bg-accent px-2 py-0.5 text-xs text-accent-foreground">{current.status.startsWith("temporary") ? "仮予約" : "本予約"}</span></div><p className="mt-1 text-xs text-muted-foreground">{current.id}　{current.date}　{current.startTime ?? "時間未設定"}〜{current.endTime ?? "未設定"}</p></div><Button type="button" variant="outline" disabled={busy || !data} onClick={() => openDetail(current.id)}><FileText aria-hidden className="size-4" />予約内容</Button></div>
      {loading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle aria-hidden className="size-4 animate-spin" />受入状況を確認しています…</p>}
      {error && <Alert role="alert"><p>{error}</p><Button type="button" className="mt-3" variant="outline" disabled={busy || loading} onClick={() => setReload(n => n + 1)}>再読み込み</Button></Alert>}
      {availability && <>
        {blocked && <Alert role="alert"><p className="font-semibold">受入不可の日時と重なっています</p><ul className="mt-2 space-y-2 text-sm">{availability.blockedPeriods.map((period,index) => <li key={index} className="break-words">{period.start.replace("T", " ")}〜{period.end.replace("T", " ")}{period.reason && <span className="block">{period.reason}</span>}</li>)}</ul><p className="mt-2 text-sm">この日時の予約は承認できません。</p></Alert>}
        <ApprovalCapacitySummary availability={availability} />
        <ApprovalOverlaps availability={availability} currentDate={current.date} onDetail={openDetail} />
      </>}
      {data && !decision && <p role="status" className="rounded-md border border-border bg-muted p-3 text-sm">この予約は処理済みです。閉じて一覧を確認してください。</p>}
    </div>
    <AdminActions><Button type="button" className="mr-auto" variant="outline" disabled={busy} onClick={onClose}>閉じる</Button><Button type="button" variant="outline" className="text-destructive" disabled={disabled} onClick={() => ask("reject")}>却下内容を確認</Button><Button type="button" disabled={disabled || blocked} onClick={() => ask("approve")}>承認内容を確認</Button></AdminActions>
  </DialogContent></Dialog>
    {detailId && <ApprovalReservationDetailsDialog key={detailId} reservationId={detailId} reservation={detailId === current.id ? current : undefined} getAdminToken={getAdminToken} returnFocus={detailTrigger.current} onClose={() => setDetailId(null)} />}
  </>;
}
