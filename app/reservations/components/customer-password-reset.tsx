"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { customerPasswordResetSchema } from "@/lib/customer-password-reset";

export function CustomerPasswordReset({ email, disabled = false, readOnly = false, returnLabel = "ログインに戻る", onSend }: {
  email: string; disabled?: boolean; readOnly?: boolean; returnLabel?: string; onSend: (email: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [sentTo, setSentTo] = useState(""), [error, setError] = useState("");
  const submitting = useRef(false), result = useRef<HTMLDivElement>(null);
  const form = useForm<{ email: string }>({ resolver: zodResolver(customerPasswordResetSchema), defaultValues: { email: "" }, mode: "onTouched" });
  useEffect(() => { if (sentTo) result.current?.focus(); else if (open) form.setFocus("email"); }, [open, sentTo, form]);
  const changeOpen = (value: boolean) => {
    if (submitting.current) return;
    if (value) { form.reset({ email: email.trim() }); setSentTo(""); setError(""); }
    setOpen(value);
  };
  const send = form.handleSubmit(async values => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError("");
    try { await onSend(values.email); setSentTo(values.email); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "再設定メールを送信できませんでした。時間をおいて再度お試しください。"); }
    finally { submitting.current = false; setBusy(false); }
  });
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button type="button" variant="link" className="justify-start px-0 text-xs" disabled={disabled}>パスワードをお忘れですか？</Button></DialogTrigger>
    <DialogContent aria-describedby={undefined} className="max-w-md p-5 sm:p-6" onEscapeKeyDown={event => { if (submitting.current) event.preventDefault(); }} onInteractOutside={event => { if (submitting.current) event.preventDefault(); }}>
      <DialogTitle>{sentTo ? "再設定メールを送信しました" : "パスワード再設定"}</DialogTitle>
      {sentTo ? <>
        <div ref={result} role="status" tabIndex={-1} className="mt-5 space-y-3 text-sm outline-none focus-visible:ring-0 focus-visible:ring-offset-0">
          <p className="break-all font-medium">{sentTo}</p>
          <p>メール内のリンクからパスワードを再設定してください。</p>
          <p className="text-muted-foreground">届かない場合は、迷惑メールフォルダとメールアドレスをご確認ください。</p>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">{!readOnly && <Button type="button" variant="outline" onClick={() => { setSentTo(""); setError(""); }}>入力し直す</Button>}<Button type="button" onClick={() => changeOpen(false)}>{returnLabel}</Button></div>
      </> : <form className="mt-5 grid gap-4" noValidate onSubmit={event => { event.stopPropagation(); void send(event); }} aria-busy={busy}>
        <FormField label="登録したメールアドレス" required={!readOnly} showRequirement={!readOnly} error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" readOnly={readOnly} disabled={busy} {...form.register("email")} />
        </FormField>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:flex sm:justify-end"><Button type="button" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>戻る</Button><Button type="submit" disabled={busy}>{busy ? "送信中…" : "再設定メールを送信"}</Button></div>
      </form>}
    </DialogContent>
  </Dialog>;
}
