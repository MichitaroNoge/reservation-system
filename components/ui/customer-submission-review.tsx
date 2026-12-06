"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";

export function ReviewFields({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="divide-y divide-border text-sm">
    {rows.map(([label, value]) => <div key={label} className="grid min-w-0 gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{value === undefined || value === null || value === "" ? "未入力" : value}</dd>
    </div>)}
  </dl>;
}

/** Keep the reviewed input on failure; successful callers replace the form with completion. */
export function CustomerSubmissionReview({ open, onOpenChange, title, submitLabel, busy, disabled = false, onSubmit, children, error }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; submitLabel: string;
  busy: boolean; disabled?: boolean; onSubmit: () => void | Promise<void>; children: ReactNode; error?: string;
}) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const processing = busy || pending;
  const trigger = useRef<HTMLElement | null>(null);
  const errorMessage = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => { if (open && error) errorMessage.current?.scrollIntoView({ block: "nearest" }); }, [open, error]);
  const submit = async () => {
    if (disabled || busy || submitting.current) return;
    submitting.current = true; setPending(true);
    try { await onSubmit(); }
    finally { submitting.current = false; setPending(false); }
  };
  return <Dialog open={open} onOpenChange={value => { if (!processing && !submitting.current) onOpenChange(value); }}>
    <DialogContent className="flex max-w-customer-form flex-col overflow-hidden p-0" onOpenAutoFocus={() => { trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }} onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }} onEscapeKeyDown={event => { if (processing || submitting.current) event.preventDefault(); }}>
      <header className="shrink-0 border-b border-border p-4 sm:p-6">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="mt-2">内容をご確認のうえ、送信してください。修正する場合は「戻る」を押してください。</DialogDescription>
      </header>
      <div role="region" aria-label="確認する内容" tabIndex={0} className="min-h-0 overflow-y-auto px-4 py-2 sm:px-6">{children}{error && <p ref={errorMessage} role="alert" className="my-3 text-sm text-destructive">{error}</p>}</div>
      <footer className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] gap-3 border-t border-border p-4 sm:flex sm:justify-end sm:p-6 [&>button]:min-h-11">
        <Button type="button" variant="outline" className="sm:mr-auto" title="入力内容へ戻る" disabled={processing} onClick={() => onOpenChange(false)}>戻る</Button>
        <Button type="button" disabled={disabled || processing} onClick={() => void submit()}>{processing ? "送信中…" : submitLabel}</Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
