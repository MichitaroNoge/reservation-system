"use client";
import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AdminActions, useAdminDraft, useAdminInteractions } from "@/components/ui/admin-interactions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { FieldRequirement } from "@/components/ui/field-requirement";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { systemSettingsSchema } from "@/lib/system-settings";
import type { SystemSettings } from "@/lib/domain";

export function OtherSettingsManagement({ getAdminToken }: { getAdminToken: () => Promise<string> }) {
  const { confirm, leave } = useAdminInteractions();
  const token = useRef(getAdminToken); token.current = getAdminToken;
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting, isDirty } } = useForm<SystemSettings>({ resolver: zodResolver(systemSettingsSchema), defaultValues: { acceptanceCapacity: null, reservationLeadDays: 3, blockedPeriods: [] } });
  const { fields, append, remove } = useFieldArray({ control, name: "blockedPeriods" });
  useAdminDraft(isDirty, isSubmitting);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setLoaded(false); setError(""); setSuccess(false);
    void (async () => {
      try {
        const response = await fetch("/api/system-settings", { headers: { Authorization: `Bearer ${await token.current()}` }, cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "設定を読み込めませんでした。");
        if (!cancelled) { reset({ ...body.settings, reservationLeadDays: body.settings.reservationLeadDays ?? 3, blockedPeriods: body.settings.blockedPeriods ?? [] }); setLoaded(true); }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "設定を読み込めませんでした。"); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [attempt, reset]);
  const save = handleSubmit(async settings => {
    setError(""); setSuccess(false);
    try {
      const response = await fetch("/api/system-settings", { method: "PUT", headers: { Authorization: `Bearer ${await token.current()}`, "Content-Type": "application/json" }, body: JSON.stringify(settings) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "設定を保存できませんでした。");
      reset({ ...body.settings, reservationLeadDays: body.settings.reservationLeadDays ?? 3, blockedPeriods: body.settings.blockedPeriods ?? [] }); setSuccess(true);
    } catch (e) { setError(e instanceof Error ? e.message : "設定を保存できませんでした。"); }
  });
  return <section aria-label="受け入れ設定" className="rounded-lg border border-border bg-card p-5 text-card-foreground">
    {loading ? <p role="status" className="mt-4 text-sm text-muted-foreground">設定を読み込み中…</p> : loaded && <form onSubmit={save} className="grid min-w-0 max-w-6xl gap-5">
      <div className="grid max-w-3xl gap-2"><Label required={false} htmlFor="acceptance-capacity" className="text-sm font-medium">全体の受入上限（人数）</Label>
        <p id="capacity-help" className="text-sm text-muted-foreground">共有スペースを含め、同じ時間帯に受け入れられる合計人数です。空欄は未設定です。</p>
        <Input aria-required={false} id="acceptance-capacity" type="number" min={0} max={99999} step={1} inputMode="numeric" disabled={isSubmitting} aria-invalid={!!errors.acceptanceCapacity} aria-describedby="capacity-help capacity-error" {...register("acceptanceCapacity", { setValueAs: value => value === "" || value === null ? null : Number(value), onChange: () => setSuccess(false) })} />
        {errors.acceptanceCapacity && <p id="capacity-error" role="alert" className="text-sm text-destructive">{errors.acceptanceCapacity.message}</p>}
      </div>
      <div className="grid max-w-3xl gap-2 border-t border-border pt-5"><Label required htmlFor="reservation-lead-days" className="text-sm font-medium">予約・変更申請の締切（日数）</Label><ul id="lead-days-help" className="list-disc space-y-1 pl-5 text-sm text-muted-foreground"><li>利用日の何日前まで予約・変更申請を受け付けるか指定します。</li><li>予約変更は、変更前・変更後の利用日の両方に適用します。</li><li>キャンセル料の対象外で人数だけを変更する場合は、前日まで申請できます。</li></ul><Input aria-required={true} id="reservation-lead-days" type="number" min={0} max={365} step={1} inputMode="numeric" disabled={isSubmitting} aria-invalid={!!errors.reservationLeadDays} aria-describedby="lead-days-help lead-days-error" {...register("reservationLeadDays", {valueAsNumber:true,onChange:()=>setSuccess(false)})} />{errors.reservationLeadDays && <p id="lead-days-error" role="alert" className="text-sm text-destructive">{errors.reservationLeadDays.message}</p>}</div>
      <section className="min-w-0 border-t border-border pt-5">
        <div className="flex items-center gap-3"><h3 className="text-sm font-semibold">受入不可の日時</h3><span className="text-xs tabular-nums text-muted-foreground">{fields.length}件</span></div>
        <p className="mt-2 text-sm text-muted-foreground">予約時間と重なる場合は承認できません。</p><p className="mt-1 text-sm text-muted-foreground">終日は当日0:00〜翌日0:00（日本時間）で指定してください。</p>
        {!fields.length && <p className="mt-3 text-sm text-muted-foreground">受入不可の日時は設定されていません。</p>}
        {!!fields.length && <div className="mt-3 min-w-0">
          <p className="mb-2 text-xs text-muted-foreground xl:hidden">表は左右にスクロールできます。</p>
          <Table density="compact" className="min-w-[820px] table-fixed" aria-label="受入不可の日時">
            <TableHeader><TableRow>
              <TableHead scope="col" className="w-12">No.</TableHead>
              <TableHead scope="col" className="w-60 text-foreground"><span id="blocked-start-label">開始日時</span><FieldRequirement required /></TableHead>
              <TableHead scope="col" className="w-60 text-foreground"><span id="blocked-end-label">終了日時</span><FieldRequirement required /></TableHead>
              <TableHead scope="col" className="text-foreground"><span id="blocked-reason-label">理由</span><FieldRequirement required={false} /></TableHead>
              <TableHead scope="col" className="sticky right-0 w-[68px] bg-card text-center">削除</TableHead>
            </TableRow></TableHeader>
            <TableBody>{fields.map((field, index) => <TableRow key={field.id}>
              <TableHead scope="row" id={`block-${field.id}-number`} className="align-top pt-5 tabular-nums"><span className="sr-only">期間</span>{index + 1}</TableHead>
              {(["start", "end"] as const).map(key => <TableCell key={key} className="py-2 align-top">
                <Input aria-required={true} aria-labelledby={`blocked-${key}-label block-${field.id}-number`} id={`block-${field.id}-${key}`} className="min-w-0 max-w-full" type="datetime-local" disabled={isSubmitting} aria-invalid={!!errors.blockedPeriods?.[index]?.[key]} aria-describedby={errors.blockedPeriods?.[index]?.[key] ? `block-${field.id}-${key}-error` : undefined} {...register(`blockedPeriods.${index}.${key}`, { onChange: () => setSuccess(false) })} />
                {errors.blockedPeriods?.[index]?.[key] && <p id={`block-${field.id}-${key}-error`} role="alert" className="mt-1 text-xs text-destructive">{errors.blockedPeriods[index]?.[key]?.message}</p>}
              </TableCell>)}
              <TableCell className="py-2 align-top">
                <Input aria-required={false} aria-labelledby={`blocked-reason-label block-${field.id}-number`} id={`block-${field.id}-reason`} maxLength={200} disabled={isSubmitting} aria-invalid={!!errors.blockedPeriods?.[index]?.reason} aria-describedby={errors.blockedPeriods?.[index]?.reason ? `block-${field.id}-reason-error` : undefined} {...register(`blockedPeriods.${index}.reason`, { onChange: () => setSuccess(false) })} />
                {errors.blockedPeriods?.[index]?.reason && <p id={`block-${field.id}-reason-error`} role="alert" className="mt-1 text-xs text-destructive">{errors.blockedPeriods[index]?.reason?.message}</p>}
              </TableCell>
              <TableCell className="sticky right-0 bg-card py-2 align-top">
                <Button type="button" variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`${index + 1}件目の期間を削除`} title="この期間を削除" disabled={isSubmitting} onClick={() => void confirm({ title: "受入不可の期間を削除しますか？", description: "編集内容からこの期間を削除します。「変更を保存する」で設定に反映されます。", details: <p className="text-sm">{field.start}〜{field.end}</p>, confirmLabel: "期間を削除する", destructive: true, onConfirm: () => { remove(index); setSuccess(false); } })}><Trash2 className="size-4" /></Button>
              </TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </div>}
        {errors.blockedPeriods?.root?.message && <p role="alert" className="text-sm text-destructive">{errors.blockedPeriods.root.message}</p>}
        <Button type="button" variant="outline" className="mt-3 min-h-11" disabled={isSubmitting || fields.length >= 200} onClick={() => { append({ start: "", end: "", reason: "" }); setSuccess(false); }}><Plus className="size-4" />日時を追加</Button>
      </section>
      <div role="status" className="text-sm text-muted-foreground">{isDirty ? "保存していない変更があります。" : "保存済みの設定を表示しています。"}</div><AdminActions><Button type="submit" disabled={isSubmitting || !isDirty}>{isSubmitting ? "保存中…" : "保存する"}</Button></AdminActions>
    </form>}
    {error && <div role="alert" className="mt-4 text-sm text-destructive"><p>{error}</p><Button type="button" variant="outline" className="mt-2 min-h-11" disabled={isSubmitting} onClick={() => leave(() => setAttempt(value => value + 1))}>再読み込み</Button></div>}
    {success && <p role="status" className="mt-4 text-sm text-success">設定を保存しました。</p>}
  </section>;
}
