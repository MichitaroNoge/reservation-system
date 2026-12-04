"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { z } from "zod";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FormField } from "@/components/ui/form-field";
import { AdminFormDialog, useAdminDraft } from "@/components/ui/admin-interactions";
import type { Administrator, AdministratorChange, AdministratorPage } from "@/lib/administrator-management";
import { requestJson } from "../api-client";
import { firebaseAuth } from "../firebase-client";

export type AdministratorClient = {
  load: (pageToken?: string) => Promise<AdministratorPage>;
  lookup: (email: string) => Promise<{ user: Administrator }>;
  reauthenticate: (password: string, actorUid: string) => Promise<string>;
  change: (input: AdministratorChange, token: string) => Promise<{ user: Administrator }>;
};
const endpoint = "/api/admin/administrators";
export function AdministratorManagement({ getAdminToken, client }: { getAdminToken: () => Promise<string>; client?: AdministratorClient }) {
  const dependencies = useRef({ getAdminToken, client }); dependencies.current = { getAdminToken, client };
  const [data, setData] = useState<AdministratorPage | null>(null), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState("");
  const [pageTokens, setPageTokens] = useState<(string | undefined)[]>([undefined]);
  const [email, setEmail] = useState(""), [emailError, setEmailError] = useState(""), [found, setFound] = useState<Administrator | null>(null), [searching, setSearching] = useState(false);
  const [operation, setOperation] = useState<{ user: Administrator; action: "grant" | "revoke" } | null>(null), [password, setPassword] = useState(""), [passwordError, setPasswordError] = useState(""), [confirmed, setConfirmed] = useState(false), [saving, setSaving] = useState(false), [saveError, setSaveError] = useState(""), [message, setMessage] = useState("");
  const mounted = useRef(true), savingRef = useRef(false), loadVersion = useRef(0);
  const formId = useId();
  useAdminDraft(false, searching || saving);
  const pageToken = pageTokens.at(-1);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true); setLoadError("");
    try {
      const { client, getAdminToken } = dependencies.current;
      const result = client ? await client.load(pageToken) : await requestJson<AdministratorPage>(`${endpoint}${pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ""}`, { authToken: await getAdminToken(), cache: "no-store" });
      if (mounted.current && version === loadVersion.current) setData(result);
    } catch (error) { if (mounted.current && version === loadVersion.current) setLoadError(error instanceof Error ? error.message : "管理者を読み込めませんでした。"); }
    finally { if (mounted.current && version === loadVersion.current) setLoading(false); }
  }, [pageToken]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; }; }, [load]);
  async function lookup() {
    if (searching || saving || loading || loadError || !data?.supported) return;
    const parsed = z.email().max(254).safeParse(email.trim());
    if (!parsed.success) { setEmailError("正しいメールアドレスを入力してください。"); return; }
    setSearching(true); setEmailError(""); setFound(null); setMessage("");
    try {
      const { client, getAdminToken } = dependencies.current;
      const result = client ? await client.lookup(parsed.data) : await requestJson<{ user: Administrator }>(`${endpoint}/lookup`, { method: "POST", authToken: await getAdminToken(), body: JSON.stringify({ email: parsed.data }) });
      if (mounted.current) setFound(result.user);
    } catch (error) { if (mounted.current) setEmailError(error instanceof Error ? error.message : "アカウントを確認できませんでした。"); }
    finally { if (mounted.current) setSearching(false); }
  }
  function open(user: Administrator, action: "grant" | "revoke") {
    setPassword(""); setPasswordError(""); setConfirmed(false); setSaveError(""); setOperation({ user, action });
  }
  async function save() {
    if (!operation || !data || savingRef.current || !confirmed) return;
    if (!password) { setPasswordError("現在のパスワードを入力してください。"); return; }
    savingRef.current = true; setSaving(true); setSaveError(""); setPasswordError("");
    try {
      const { client } = dependencies.current;
      let token: string;
      try {
        if (client) token = await client.reauthenticate(password, data.actorUid);
        else {
          const user = firebaseAuth.currentUser;
          if (!user?.email || user.uid !== data.actorUid) throw new Error("session-changed");
          const result = await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
          token = await result.user.getIdToken(true);
        }
      } catch { setPasswordError("本人確認に失敗しました。現在の管理者のパスワード・ログイン状態を確認してください。"); return; }
      const input: AdministratorChange = { uid: operation.user.uid, email: operation.user.email!, action: operation.action, confirmed: true };
      const result = client ? await client.change(input, token) : await requestJson<{ user: Administrator }>(endpoint, { method: "PUT", authToken: token, body: JSON.stringify(input) });
      if (!mounted.current) return;
      setFound(current => current?.uid === result.user.uid ? result.user : current);
      setMessage(operation.action === "grant" ? "管理者権限を追加しました。対象者はメールアドレスとパスワードで管理画面にログインし直してください。" : "管理者権限を解除し、既存のセッションを失効しました。");
      setOperation(null); setPassword(""); void load();
    } catch (error) { if (mounted.current) setSaveError(error instanceof Error ? error.message : "変更できませんでした。もう一度お試しください。"); }
    finally { savingRef.current = false; if (mounted.current) setSaving(false); }
  }
  const available = !loading && !loadError && !!data?.supported && !searching && !saving;
  function actions(user: Administrator, lookupResult = false) {
    if (user.self) return <span className="text-sm text-muted-foreground">自分自身は解除できません</span>;
    if (user.allowListed) return <span className="text-sm text-muted-foreground">環境変数で指定（画面から解除不可）</span>;
    return <div className="flex flex-wrap gap-2">
      {!user.admin && <Button type="button" disabled={!available || user.disabled || !user.emailVerified || !user.passwordEnabled} onClick={() => open(user, "grant")}>管理者に追加</Button>}
      {(user.admin || lookupResult) && <Button type="button" variant={user.admin ? "destructive" : "outline"} disabled={!available || !user.email} onClick={() => open(user, "revoke")}>{user.admin ? "管理者を解除" : "解除を再実行"}</Button>}
    </div>;
  }
  return <section aria-label="管理者の追加・解除" className="space-y-5 text-sm">
    <p>登録済みのアカウントに管理者権限を追加・解除します。変更は同じFirebaseプロジェクトを使う開発環境・公開環境の両方に反映されます。</p>
    {message && <p role="status" className="rounded-lg border border-success/30 bg-success/5 p-4 text-success">{message}</p>}
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck className="size-5" />管理者一覧</h2><Button type="button" variant="outline" disabled={loading || searching || saving} onClick={() => void load()}><RefreshCw className="size-4" />再読み込み</Button></div>
      {loading && <p role="status" className="mt-4">管理者を読み込み中…</p>}
      {loadError && <p role="alert" className="mt-4 text-destructive">{loadError}</p>}
      {!loading && !loadError && data?.supported === false && <p className="mt-4">この機能はPostgreSQL / Drizzle構成で利用できます。</p>}
      {!loading && !loadError && data?.supported && <>
        <p className="mt-4 text-muted-foreground">このページの管理者：{data.users.length}人</p>
        <ul className="mt-2 divide-y divide-border">{data.users.map(user => <li key={user.uid} className="flex min-w-0 flex-wrap items-center justify-between gap-4 py-4"><div className="min-w-0 flex-1 basis-60"><p className="break-all font-medium">{user.email ?? "メールアドレス未設定"}</p><p className="mt-1 break-all text-xs text-muted-foreground">UID: {user.uid}</p><div className="mt-2 flex flex-wrap gap-2">{user.self && <Badge>ログイン中</Badge>}{user.allowListed && <Badge variant="secondary">環境変数で指定</Badge>}{user.disabled && <Badge variant="destructive">無効</Badge>}</div></div>{actions(user)}</li>)}</ul>
        {!data.users.length && <p className="py-4">このページに管理者はいません。{data.nextPageToken && "次のページも確認してください。"}</p>}
        {data.users.some(user => user.allowListed) && <p className="mt-3 text-muted-foreground">環境変数で指定された管理者を解除する場合は、他の有効な管理者を確保してから、全環境のFIREBASE_AUTH_ADMIN_EMAILSから対象者を外して再起動・再デプロイしてください。その後、管理者権限が残っていればこの画面で解除します。</p>}
        {(pageTokens.length > 1 || data.nextPageToken) && <div className="mt-3 flex flex-wrap items-center gap-3"><Button type="button" variant="outline" disabled={!available || pageTokens.length === 1} onClick={() => setPageTokens(current => current.slice(0, -1))}>前のページ</Button><span>{pageTokens.length}ページ目</span><Button type="button" variant="outline" disabled={!available || !data.nextPageToken} onClick={() => setPageTokens(current => [...current, data.nextPageToken])}>次のページ</Button></div>}
      </>}
    </div>
    {data?.supported && <div className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="text-base font-semibold">追加するアカウントを確認</h2>
      <p className="text-muted-foreground">対象者は先に会員登録・メール確認・パスワード設定を済ませてください。管理画面へのログインにはメールアドレスとパスワードを使います。</p>
      <form className="flex flex-wrap items-start gap-3" onSubmit={event => { event.preventDefault(); void lookup(); }} noValidate>
        <div className="min-w-0 flex-1 basis-64"><FormField label="対象者のメールアドレス" required error={emailError}><Input type="email" autoComplete="off" value={email} disabled={searching || saving} onChange={event => { setEmail(event.target.value); setFound(null); setEmailError(""); }} /></FormField></div>
        <Button type="submit" className="self-end" disabled={!available}>{searching ? "確認中…" : "アカウントを確認"}</Button>
      </form>
      {found && <div className="space-y-3 border-t border-border pt-4"><p className="break-all font-medium">{found.email}</p><p className="break-all text-xs text-muted-foreground">UID: {found.uid}</p><p>{found.admin ? "管理者権限あり" : "管理者権限なし"} ／ {found.emailVerified ? "メール確認済み" : "メール未確認"} ／ {found.passwordEnabled ? "パスワード設定済み" : "パスワード未設定"}{found.disabled && " ／ アカウント無効"}</p>{actions(found, true)}{!found.admin && !found.self && !found.allowListed && <p className="text-xs text-muted-foreground">「解除を再実行」は、前回の解除でセッション失効に失敗した場合に使用します。</p>}</div>}
    </div>}
    {operation && <AdminFormDialog title={operation.action === "grant" ? "管理者に追加しますか？" : "管理者権限を解除しますか？"} description="対象者と変更内容を確認し、操作する管理者本人のパスワードを入力してください。" busy={saving} onClose={() => { setOperation(null); setPassword(""); }} actions={<Button type="submit" form={formId} variant={operation.action === "revoke" ? "destructive" : "default"} disabled={saving || !confirmed}>{saving ? "変更中…" : operation.action === "grant" ? "管理者に追加する" : "管理者権限を解除する"}</Button>}>
      <form id={formId} className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }} noValidate>
        <div className="space-y-1"><p className="break-all font-semibold">{operation.user.email}</p><p className="break-all text-xs text-muted-foreground">UID: {operation.user.uid}</p></div>
        <p>{operation.action === "grant" ? "予約・顧客・設定・ほかの管理者の権限を含む、管理画面のすべての操作が可能になります。" : "管理画面が利用できなくなり、お客様としてのログインを含む既存のセッションが失効します。アカウントと予約データは保持します。"}</p>
        <FormField label="あなたの現在のパスワード" required error={passwordError}><Input type="password" autoComplete="current-password" value={password} disabled={saving} onChange={event => { setPassword(event.target.value); setPasswordError(""); }} /></FormField>
        <label className="flex items-start gap-3"><input type="checkbox" aria-required="true" className="mt-1 size-4 shrink-0 accent-primary" checked={confirmed} disabled={saving} onChange={event => setConfirmed(event.target.checked)} /><span>対象者と変更内容を確認しました</span></label>
        {saveError && <p role="alert" className="text-destructive">{saveError}</p>}
      </form>
    </AdminFormDialog>}
  </section>;
}
