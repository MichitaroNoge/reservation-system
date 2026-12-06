"use client";
import { useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CustomerPageActions } from "@/components/ui/customer-page-layout";
import { CustomerSubmissionReview } from "@/components/ui/customer-submission-review";
import type { CancellationFeeNotice } from "@/lib/cancellation-policy";

export function CustomerRequestSubmit({ notice = null, cancellation = false, disabled, isSubmitting, onSubmit, onBack, dirty = false, children, title, submitLabel, error }: {
  notice?: CancellationFeeNotice | null;
  cancellation?: boolean;
  disabled: boolean;
  isSubmitting: boolean;
  onSubmit: (acknowledged: boolean) => void | Promise<void>;
  onBack?: () => void;
  dirty?: boolean;
  children: ReactNode;
  title?: string;
  submitLabel?: string;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const label = submitLabel ?? (cancellation ? "キャンセルを申請" : "変更を申請");
  const warning = notice && <Alert role="alert" className="border-warning/50 bg-warning/10 text-foreground"><p className="flex items-start gap-2 text-sm leading-relaxed"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>{notice.message}</span></p></Alert>;
  return <div className="mt-5 grid gap-4">
    {warning}
    <CustomerPageActions onBack={onBack} backTitle="予約一覧へ戻る" busy={isSubmitting} dirty={dirty}>
      <Button type="button" disabled={disabled || isSubmitting} onClick={() => setOpen(true)}>申請内容を確認</Button>
    </CustomerPageActions>
    <CustomerSubmissionReview open={open} onOpenChange={setOpen} title={title ?? (cancellation ? "キャンセル申請内容の確認" : "予約内容変更申請の確認")} submitLabel={notice ? "確認して申請" : label} busy={isSubmitting} disabled={disabled} onSubmit={() => onSubmit(Boolean(notice))} error={error}>
      {children}
      {warning}
      <p className="my-4 text-sm text-muted-foreground">申請内容は管理者が確認します。</p>
    </CustomerSubmissionReview>
  </div>;
}
