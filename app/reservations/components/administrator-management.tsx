"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { RefreshCw, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Badge } from "@/components/ui/badge";
import { AdminFormDialog, useAdminDraft } from "@/components/ui/admin-interactions";
import { invitationEmailSchema, type AdministratorInvitation } from "@/lib/administrator-invitations";
import type { Administrator, AdministratorChange, AdministratorPage } from "@/lib/administrator-management";
import { firebaseAuth } from "../firebase-client";
import { requestJson } from "../api-client";

export type AdministratorClient = {
  load: (pageToken?: string, invitationPage?: number) => Promise<AdministratorPage>;
  reauthenticate: (password: string, actorUid: string) => Promise<string>;
  change: (input: AdministratorChange, token: string) => Promise<{ user: Administrator }>;
  invite: (email: string, token: string) => Promise<{ invitation: AdministratorInvitation }>;
  updateInvitation: (invitation: AdministratorInvitation, action: "resend" | "cancel", token: string) => Promise<{ invitation: AdministratorInvitation }>;
};
type Operation = { action: "invite"; email: string } | { action: "revoke"; user: Administrator } | { action: "resend" | "cancel"; invitation: AdministratorInvitation };
const endpoint = "/api/admin/administrators", invitationEndpoint = "/api/admin/administrator-invitations";
const statusLabels = { pending: "招待中", accepting: "登録処理中", accepted: "登録完了", cancelled: "取り消し済み", expired: "有効期限切れ", cleanup: "失効処理の再試行が必要" };
const labels = { invite: "招待する", resend: "再送する", cancel: "招待取消", revoke: "権限を解除" };
const titles = { invite: "管理者への招待を送信しますか？", resend: "招待メールを再送しますか？", cancel: "招待を取り消しますか？", revoke: "管理者権限を解除しますか？" };
export function AdministratorManagement({ getAdminToken, client }: { getAdminToken: () => Promise<string>; client?: AdministratorClient }) {
  const deps = useRef({ getAdminToken, client }); deps.current = { getAdminToken, client };
  const [data, setData] = useState<AdministratorPage | null>(null), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState("");
  const [pageTokens, setPageTokens] = useState<(string | undefined)[]>([undefined]), [invitationPage, setInvitationPage] = useState(1);
  const [email, setEmail] = useState(""), [emailError, setEmailError] = useState("");
  const [operation, setOperation] = useState<Operation | null>(null), [password, setPassword] = useState(""), [passwordError, setPasswordError] = useState(""), [confirmed, setConfirmed] = useState(false), [saving, setSaving] = useState(false), [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState(""), [warning, setWarning] = useState(false);
  const mounted = useRef(true), savingRef = useRef(false), version = useRef(0), formId = useId();
  useAdminDraft(false, saving);
  const pageToken = pageTokens.at(-1);
  const load = useCallback(async () => {
    const current = ++version.current; setLoading(true); setLoadError("");
    try {
      const { client, getAdminToken } = deps.current;
      const query = new URLSearchParams({ invitationPage: String(invitationPage), ...(pageToken ? { pageToken } : {}) });
      const result = client ? await client.load(pageToken, invitationPage) : await requestJson<AdministratorPage>(`${endpoint}?${query}`, { authToken: await getAdminToken(), cache: "no-store" });
      if (mounted.current && current === version.current) setData(result);
    } catch (error) { if (mounted.current && current === version.current) setLoadError(error instanceof Error ? error.message : "管理者情報を読み込めませんでした。"); }
    finally { if (mounted.current && current === version.current) setLoading(false); }
  }, [pageToken, invitationPage]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; }; }, [load]);
  const available = !loading && !loadError && !!data?.supported && !saving;
  function open(next: Operation) { setOperation(next); setPassword(""); setPasswordError(""); setSaveError(""); setConfirmed(false); }
  async function save() {
    if (!operation || !data || savingRef.current || !confirmed) return;
    if (!password) { setPasswordError("現在のパスワードを入力してください。"); return; }
    savingRef.current = true; setSaving(true); setSaveError(""); setPasswordError("");
    try {
      const { client } = deps.current;
      let token;
      try {
        if (client) token = await client.reauthenticate(password, data.actorUid);
        else {
          const user = firebaseAuth.currentUser;
          if (!user?.email || user.uid !== data.actorUid) throw new Error("session changed");
          token = await (await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))).user.getIdToken(true);
        }
      } catch { setPasswordError("本人確認に失敗しました。現在の管理者のパスワード・ログイン状態を確認してください。"); return; }
      let notification = "", mail: AdministratorInvitation["mailStatus"] | undefined;
      if (operation.action === "revoke") {
        const input: AdministratorChange = { uid: operation.user.uid, email: operation.user.email!, action: "revoke", confirmed: true };
        if (client) await client.change(input, token); else await requestJson(endpoint, { method: "PUT", authToken: token, body: JSON.stringify(input) });
        notification = "管理者権限を解除し、既存のセッションを失効しました。";
      } else {
        let result: { invitation: AdministratorInvitation };
        if (operation.action === "invite") result = client ? await client.invite(operation.email, token) : await requestJson(invitationEndpoint, { method: "POST", authToken: token, body: JSON.stringify({ email: operation.email, confirmed: true }) });
        else result = client ? await client.updateInvitation(operation.invitation, operation.action, token) : await requestJson(invitationEndpoint, { method: "PATCH", authToken: token, body: JSON.stringify({ id: operation.invitation.id, revision: operation.invitation.revision, action: operation.action, confirmed: true }) });
        if (operation.action === "cancel") notification = "招待を取り消しました。招待リンクは利用できません。";
        else { mail = result.invitation.mailStatus; notification = mail === "failed" ? "招待記録を保存しましたが、メールを送信できませんでした。送信設定を確認し、60秒以上あけて一覧から再送してください。" : mail === "redirected" ? "招待メールは設定済みのテスト送信先へ送信されました。対象者への送信にはテスト送信先の設定を見直してください。" : "招待メールを送信しました。本人が登録を完了すると管理者として利用できます。"; }
      }
      if (!mounted.current) return;
      setMessage(notification); setWarning(mail === "failed" || mail === "redirected"); setPassword(""); setOperation(null); if (operation.action === "invite") setEmail(""); void load();
    } catch (error) { if (mounted.current) setSaveError(error instanceof Error ? error.message : "処理を完了できませんでした。もう一度お試しください。"); }
    finally { savingRef.current = false; if (mounted.current) setSaving(false); }
  }
  const target = operation?.action === "invite" ? operation.email : operation?.action === "revoke" ? operation.user.email : operation?.invitation.email;
  return <section aria-label="管理者管理" className="space-y-5 text-sm">
    <p>同じ認証設定の開発・公開環境では、管理者権限も共通です。</p>
    {message && <p role={warning ? "alert" : "status"} className={`rounded-lg border p-4 ${warning ? "border-warning/40 text-warning" : "border-success/30 text-success"}`}>{message}</p>}
    <div className="flex flex-wrap justify-end"><Button type="button" variant="outline" disabled={loading || saving} onClick={() => void load()}><RefreshCw className="size-4" />再読み込み</Button></div>
    {loading && <p role="status">管理者情報を読み込み中…</p>}
    {loadError && <p role="alert" className="text-destructive">{loadError}</p>}
    {!loading && !loadError && data?.supported === false && <p>この環境では管理者管理を利用できません。</p>}
    {data?.supported && <>
      <div className="space-y-4 rounded-lg border border-border bg-card p-5"><h2 className="flex items-center gap-2 text-base font-semibold"><UserPlus className="size-5" />管理者を招待</h2><p className="text-muted-foreground">本人が登録を完了すると管理者権限が付きます。招待は24時間有効です。</p>
        <form className="flex flex-wrap items-start gap-3" noValidate onSubmit={event => { event.preventDefault(); if (!available) return; const parsed = invitationEmailSchema.safeParse(email); if (!parsed.success) { setEmailError(parsed.error.issues[0].message); return; } open({ action: "invite", email: parsed.data }); }}>
          <div className="min-w-0 flex-1 basis-64"><FormField label="招待先のメールアドレス" required error={emailError}><Input type="email" autoComplete="off" disabled={saving} value={email} onChange={event => { setEmail(event.target.value); setEmailError(""); }} /></FormField></div><Button type="submit" className="self-end" disabled={!available}>管理者を招待</Button>
        </form>
      </div>
      {!loading && !loadError && <>
        <div className="rounded-lg border border-border bg-card p-5"><h2 className="text-base font-semibold">招待状況</h2><p className="mt-2 text-muted-foreground">メールの再送は前回から60秒以上あけてください。再送すると以前のリンクは無効になります。</p>
          <ul className="mt-3 divide-y divide-border">{data.invitations?.items.map(invitation => <li key={invitation.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0 flex-1 basis-64"><p className="break-all font-medium">{invitation.email}</p><p className="mt-1">{statusLabels[invitation.status]}</p><p className="mt-1 text-xs text-muted-foreground">有効期限：{new Date(invitation.expiresAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）</p>{["pending", "accepting", "expired"].includes(invitation.status) && <p className={`mt-1 text-xs ${invitation.mailStatus === "failed" ? "text-destructive" : "text-muted-foreground"}`}>{({ sent: "招待メール送信済み", failed: "招待メール送信失敗・結果不明", pending: "招待メール送信結果未確認", redirected: "テスト送信先へ送信済み" })[invitation.mailStatus]}</p>}</div><div className="flex flex-wrap gap-2">{["pending", "expired", "cancelled"].includes(invitation.status) && <Button type="button" variant="outline" disabled={!available} aria-label={`${invitation.email}に再送`} onClick={() => open({ action: "resend", invitation })}>再送・再招待</Button>}{["pending", "accepting", "expired", "cleanup"].includes(invitation.status) && <Button type="button" variant="outline" disabled={!available} aria-label={`${invitation.email}の${invitation.status === "cleanup" ? "失効を再試行" : "招待取消"}`} onClick={() => open({ action: "cancel", invitation })}>{invitation.status === "cleanup" ? "失効を再試行" : "招待取消"}</Button>}</div></li>)}</ul>
          {!data.invitations?.items.length && <p className="py-4">このページに招待記録はありません。</p>}
          {!!data.invitations && data.invitations.total > data.invitations.pageSize && <div className="mt-3 flex flex-wrap items-center gap-3"><Button type="button" variant="outline" disabled={!available || invitationPage <= 1} onClick={() => setInvitationPage(page => page - 1)} aria-label="前へ（招待一覧）">前へ</Button><span>{invitationPage}ページ目</span><Button type="button" variant="outline" disabled={!available || invitationPage * data.invitations.pageSize >= data.invitations.total} onClick={() => setInvitationPage(page => page + 1)} aria-label="次へ（招待一覧）">次へ</Button></div>}
        </div>
        <div className="rounded-lg border border-border bg-card p-5"><h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck className="size-5" />管理者の権限一覧</h2><p className="mt-3 text-muted-foreground">このページの管理者：{data.users.length}人</p><ul className="mt-2 divide-y divide-border">{data.users.map(user => <li key={user.uid} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0 flex-1 basis-64"><p className="break-all font-medium">{user.email ?? "メールアドレス未設定"}</p><p className="mt-1 break-all text-xs text-muted-foreground">UID: {user.uid}</p><div className="mt-2 flex flex-wrap gap-2">{user.self && <Badge>ログイン中</Badge>}{user.disabled && <Badge variant="destructive">無効</Badge>}{user.accessActive === false && !user.disabled && <Badge variant="secondary">利用停止中・招待状況を確認</Badge>}</div></div>{user.self ? <span className="text-muted-foreground">自分自身は解除できません</span> : user.allowListed ? <span className="text-muted-foreground">環境変数で指定（画面から解除不可）</span> : <Button type="button" variant="destructive" disabled={!available || !user.email} onClick={() => open({ action: "revoke", user })}>権限を解除</Button>}</li>)}</ul>{!data.users.length && <p className="py-4">このページに管理者はいません。</p>}
          {data.users.some(user => user.allowListed) && <div className="mt-3 space-y-2 text-muted-foreground"><p>設定で指定された管理者は、この画面から解除できません。</p><details><summary className="w-fit cursor-pointer rounded-sm py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">解除の手順</summary><p className="mt-2 leading-6">他の有効な管理者を確保し、全環境のFIREBASE_AUTH_ADMIN_EMAILSから対象を外して再起動・再デプロイした後、権限が残っていれば解除してください。</p></details></div>}
          {(pageTokens.length > 1 || data.nextPageToken) && <div className="mt-3 flex flex-wrap items-center gap-3"><Button type="button" variant="outline" disabled={!available || pageTokens.length === 1} onClick={() => setPageTokens(tokens => tokens.slice(0, -1))} aria-label="前へ（管理者一覧）">前へ</Button><span>{pageTokens.length}ページ目</span><Button type="button" variant="outline" disabled={!available || !data.nextPageToken} onClick={() => setPageTokens(tokens => [...tokens, data.nextPageToken])} aria-label="次へ（管理者一覧）">次へ</Button></div>}
        </div>
      </>}
    </>}
    {operation && <AdminFormDialog title={titles[operation.action]} description="対象と操作内容を確認し、あなたの現在のパスワードを入力してください。" busy={saving} onClose={() => { setOperation(null); setPassword(""); }} actions={<Button type="submit" form={formId} variant={operation.action === "cancel" || operation.action === "revoke" ? "destructive" : "default"} disabled={saving || !confirmed}>{saving ? "処理中…" : labels[operation.action]}</Button>}>
      <form id={formId} className="space-y-4" noValidate onSubmit={event => { event.preventDefault(); void save(); }}><p className="break-all font-semibold">{target}</p><p>{operation.action === "revoke" ? "管理者権限を解除し、顧客ログインを含む既存のセッションを失効します。アカウントと予約データは保持します。" : operation.action === "cancel" ? "招待リンクを無効にします。登録処理が途中の場合は、この招待によって付いた権限も取り消します。" : "招待された方が登録を完了すると、予約・顧客・設定・管理者管理を含むすべての管理機能が利用できます。"}</p>
        <FormField label="あなたの現在のパスワード" required error={passwordError}><Input type="password" autoComplete="current-password" disabled={saving} value={password} onChange={event => { setPassword(event.target.value); setPasswordError(""); }} /></FormField>
        <label className="flex items-start gap-3"><input type="checkbox" aria-required="true" className="mt-1 size-4 shrink-0 accent-primary" checked={confirmed} disabled={saving} onChange={event => setConfirmed(event.target.checked)} /><span>対象者と操作内容を確認しました</span></label>{saveError && <p role="alert" className="text-destructive">{saveError}</p>}
      </form>
    </AdminFormDialog>}
  </section>;
}
