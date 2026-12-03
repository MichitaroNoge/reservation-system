"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAdminDraft, useAdminInteractions } from "@/components/ui/admin-interactions";
import type { OutboundSettings } from "@/lib/outbound-settings";
import { requestJson } from "../api-client";

export type OutboundSettingsResponse = { supported: boolean; settings?: OutboundSettings };
export type OutboundSettingsClient = { load: () => Promise<OutboundSettingsResponse>; save: (settings: OutboundSettings) => Promise<OutboundSettingsResponse> };
const options = [
  { key: "notificationEmailsEnabled", label: "予約・問い合わせの通知メール", description: "受付、承認、変更・キャンセル、来店前確認、問い合わせ回答のメールです。手動送信・再送にも適用します。", restart: "既存の送信待ちメールも送信される可能性があります。送信先と送信待ちの内容を確認してください。" },
  { key: "googleCalendarSyncEnabled", label: "Googleカレンダーへの反映", description: "管理者用カレンダーへの予約の登録・更新・削除に適用します。お客様のGoogleログインには影響しません。", restart: "停止中の変更を含む未同期の予約も反映される可能性があります。連携先と対象の予約を確認してください。" },
] as const;

export function OutboundSettingsManagement({ getAdminToken, client }: { getAdminToken: () => Promise<string>; client?: OutboundSettingsClient }) {
  const { confirm } = useAdminInteractions();
  const token = useRef(getAdminToken); token.current = getAdminToken;
  const transport = useRef(client); transport.current = client;
  const [data, setData] = useState<OutboundSettingsResponse | null>(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const mounted = useRef(true), saving = useRef(false);
  useAdminDraft(false, busy);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const next = transport.current ? await transport.current.load() : await requestJson<OutboundSettingsResponse>("/api/admin/outbound-settings", { authToken: await token.current(), cache: "no-store" });
      if (mounted.current) setData(next);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : "設定を読み込めませんでした。"); }
    finally { if (mounted.current) setLoading(false); }
  }, []);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; }; }, [load]);
  function change(option: typeof options[number], trigger: HTMLElement) {
    if (!data?.settings || saving.current) return;
    const next = { ...data.settings, [option.key]: !data.settings[option.key] }, enabled = next[option.key];
    void confirm({ title: `${option.label}を${enabled ? "再開" : "停止"}しますか？`, description: enabled ? option.restart : "保存後に開始する送信・同期処理から停止します。既に外部へ送信した内容や処理中のリクエストは取り消せません。", acknowledgement: enabled ? "送信先・連携先と対象データを確認しました。" : undefined, confirmLabel: enabled ? "確認して再開する" : "停止する", returnFocus: trigger,
      onConfirm: async () => {
        if (saving.current) return false;
        saving.current = true; setBusy(true); setError(""); setMessage("");
        try {
          const result = transport.current ? await transport.current.save(next) : await requestJson<OutboundSettingsResponse>("/api/admin/outbound-settings", { method: "PUT", authToken: await token.current(), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...next, confirmed: true }) });
          if (mounted.current) { setData(result); setMessage(`${option.label}を${enabled ? "再開" : "停止"}しました。`); }
        } finally { saving.current = false; if (mounted.current) setBusy(false); }
      },
    });
  }
  return <section aria-label="通知・外部連携" className="min-w-0 rounded-lg border border-border bg-card p-5 text-sm text-card-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 text-muted-foreground">メール通知とカレンダー反映を個別に切り替えます。保存後の処理から反映されます。</p><Button type="button" variant="outline" disabled={busy || loading} onClick={() => { setMessage(""); void load(); }}><RefreshCw className="size-4" />再読み込み</Button></div>
    <p className="mt-4 text-muted-foreground">会員登録のメール確認・パスワード再設定などの認証用メールは、通知を停止しても利用できます。</p>
    {error && <p role="alert" className="mt-4 text-destructive">{error}</p>}
    {message && <p role="status" className="mt-4 text-success">{message}</p>}
    {loading ? <p role="status" className="mt-5">設定を読み込み中…</p> : data?.supported === false ? <p className="mt-5 text-muted-foreground">この設定はPostgreSQL / Drizzle構成で利用できます。</p> : data?.settings && <div className="mt-5 divide-y divide-border">{options.map(option => <div key={option.key} className="flex min-w-0 flex-col gap-4 py-5 first:pt-0 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-3"><h3 className="font-semibold">{option.label}</h3><Badge variant={data.settings![option.key] ? "default" : "secondary"}>{data.settings![option.key] ? "有効" : "停止中"}</Badge></div><p className="mt-2 leading-6 text-muted-foreground">{option.description}</p></div><Button type="button" variant={data.settings![option.key] ? "outline" : "default"} className="min-h-11 shrink-0" disabled={busy} aria-label={`${option.label}を${data.settings![option.key] ? "停止" : "再開"}する`} onClick={event => change(option, event.currentTarget)}>{data.settings![option.key] ? "停止する" : "再開する"}</Button></div>)}</div>}
    <p className="mt-4 border-t border-border pt-4 leading-6 text-muted-foreground">自動送信・自動同期にはワーカーまたは定期ジョブの稼働が必要です。Googleカレンダーの接続先は「Googleカレンダー連携」で設定します。</p>
  </section>;
}
