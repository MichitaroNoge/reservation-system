"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { CustomerPageFrame, CustomerPageActions } from "@/components/ui/customer-page-layout";
import { CustomerPageHeader } from "@/components/ui/customer-page-header";
import { invitationPasswordSchema, invitationTokenSchema, type InvitationPreview } from "@/lib/administrator-invitations";
import { firebaseAuth } from "../reservations/firebase-client";
import { requestJson } from "../reservations/api-client";

type Session = { uid: string; email: string | null; verified: boolean };
export type InvitationRegistrationClient = {
  preview: (token: string) => Promise<InvitationPreview>;
  observe: (notify: (session: Session | null) => void) => () => void;
  register: (email: string, password: string) => Promise<Session>;
  login: (email: string, password: string) => Promise<Session>;
  verify: (email: string) => Promise<void>;
  reset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  accept: (token: string, uid: string) => Promise<void>;
  finish: (uid: string) => Promise<void>;
};
const endpoint = "/api/auth/administrator-invitation";
const defaultClient: Omit<InvitationRegistrationClient, "finish"> = {
  preview: token => requestJson(endpoint, { method: "POST", body: JSON.stringify({ token }), cache: "no-store" }),
  observe: notify => onAuthStateChanged(firebaseAuth, user => notify(user ? { uid: user.uid, email: user.email, verified: user.emailVerified } : null)),
  register: async (email, password) => { const { user } = await createUserWithEmailAndPassword(firebaseAuth, email, password); return { uid: user.uid, email: user.email, verified: user.emailVerified }; },
  login: async (email, password) => { const { user } = await signInWithEmailAndPassword(firebaseAuth, email, password); return { uid: user.uid, email: user.email, verified: user.emailVerified }; },
  verify: async email => { const user = firebaseAuth.currentUser; if (!user || user.email?.toLowerCase() !== email.toLowerCase()) throw new Error("招待先のアカウントでログインしてください。"); await sendEmailVerification(user); },
  reset: email => sendPasswordResetEmail(firebaseAuth, email),
  logout: () => signOut(firebaseAuth),
  accept: async (token, uid) => {
    const user = firebaseAuth.currentUser; if (!user || user.uid !== uid) throw new Error("ログイン状態が変わりました。もう一度ログインしてください。");
    await requestJson(endpoint, { method: "PUT", authToken: await user.getIdToken(true), body: JSON.stringify({ token }) });
  },
};
const loginSchema = z.object({ password: z.string().min(1, "パスワードを入力してください。"), confirmPassword: z.string() });
export function AdministratorInvitationPage({ client, initialToken }: { client?: InvitationRegistrationClient; initialToken?: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<InvitationPreview | null>(null), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login"), [session, setSession] = useState<Session | null>(null), [authLoading, setAuthLoading] = useState(true);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState(""), [complete, setComplete] = useState(false);
  const token = useRef(initialToken ?? ""), transport = useRef(client), mounted = useRef(true), pending = useRef(false), loadVersion = useRef(0); transport.current = client;
  const completedUid = useRef("");
  const formId = useId();
  const form = useForm<{ password: string; confirmPassword: string }>({ resolver: zodResolver(mode === "register" ? invitationPasswordSchema : loginSchema), defaultValues: { password: "", confirmPassword: "" }, mode: "onTouched" });
  const load = useCallback(async () => {
    const version = ++loadVersion.current; setLoading(true); setLoadError("");
    try {
      if (!token.current) {
        token.current = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
        // Keep the secret in memory only; never include it in navigation, storage or server access logs.
        if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      }
      invitationTokenSchema.parse(token.current);
      const result = await (transport.current ?? defaultClient).preview(token.current);
      if (mounted.current && version === loadVersion.current) setPreview(result);
    } catch { if (mounted.current && version === loadVersion.current) setLoadError("招待リンクを確認できません。期限切れ・取り消し・再送済みの場合は、最新の招待メールから開き直してください。通信エラーの場合は再読み込みをお試しください。"); }
    finally { if (mounted.current && version === loadVersion.current) setLoading(false); }
  }, []);
  useEffect(() => {
    mounted.current = true; void load();
    const unsubscribe = (transport.current ?? defaultClient).observe(value => { if (mounted.current) { setSession(value); setAuthLoading(false); } });
    return () => { mounted.current = false; unsubscribe(); };
  }, [load]);
  async function run(action: () => Promise<void>) {
    if (pending.current) return; pending.current = true; setBusy(true); setError(""); setMessage("");
    try { await action(); }
    catch (caught) {
      if (mounted.current) {
        const code = caught && typeof caught === "object" && "code" in caught ? caught.code : undefined;
        setError(code === "auth/email-already-in-use" ? "このアドレスは登録済みです。「登録済みの方」を選び、ログインしてください。" : code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found" ? "ログインできませんでした。パスワードを確認するか、設定・再設定メールをご利用ください。" : typeof code === "string" && code.startsWith("auth/") ? "認証処理に失敗しました。入力内容・通信状態を確認して再度お試しください。" : caught instanceof Error ? caught.message : "処理に失敗しました。再度お試しください。");
      }
    } finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  const submit = form.handleSubmit(values => run(async () => {
    if (!preview) return;
    const api = transport.current ?? defaultClient;
    await api.preview(token.current);
    if (mode === "register") {
      await api.register(preview.email, values.password);
      if (!mounted.current) return;
      setMode("login"); form.reset();
      setMessage("アカウントを作成しました。確認メールのリンクを開いた後、この画面で登録したパスワードを入力して登録を完了してください。");
      try { await api.verify(preview.email); }
      catch { throw new Error("アカウントは作成しましたが、確認メールを送信できませんでした。この画面の「確認メールを再送」からもう一度お試しください。"); }
      return;
    }
    const current = await api.login(preview.email, values.password);
    if (!current.verified) { setMessage("メール確認が必要です。確認メールのリンクを開いた後、もう一度登録を完了してください。必要に応じて確認メールを再送できます。"); return; }
    await api.accept(token.current, current.uid);
    if (!mounted.current) return;
    form.reset(); completedUid.current = current.uid; setComplete(true); setMessage("管理者登録が完了しました。管理画面へ進みます。");
    await finish(current.uid);
  }));
  async function finish(uid: string) {
    if (transport.current) await transport.current.finish(uid);
    else {
      const user = firebaseAuth.currentUser; if (user?.uid !== uid) throw new Error("ログイン状態が変わりました。管理画面からログインし直してください。");
      await user.getIdToken(true); router.replace("/");
    }
  }
  const matching = session?.email?.toLowerCase() === preview?.email.toLowerCase();
  return <main className="min-h-dvh bg-background"><CustomerPageHeader><span className="text-muted-foreground">管理者の招待</span></CustomerPageHeader><CustomerPageFrame><div className="space-y-5 p-5 sm:p-6">
    <h1 className="text-xl font-semibold">管理者の招待を受け入れる</h1>
    {(loading || authLoading) && <p role="status">招待とログイン状態を確認中…</p>}
    {loadError && <div className="space-y-3"><p role="alert" className="text-destructive">{loadError}</p><Button type="button" variant="outline" disabled={busy || loading} onClick={() => void load()}>再読み込み</Button></div>}
    {!loading && !authLoading && !loadError && preview && <>
      <FormField label="招待先のメールアドレス" showRequirement={false}><Input type="email" value={preview.email} readOnly /></FormField>
      <p className="text-xs text-muted-foreground">有効期限：{new Date(preview.expiresAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）</p>
      <p>登録を完了すると、予約・顧客・各種設定・管理者管理を含むすべての管理機能を利用できます。</p>
      {session && !matching && <div className="space-y-2"><p className="break-all text-warning">現在は別のアカウント（{session.email}）でログイン中です。招待先でログインするとアカウントが切り替わります。</p><Button type="button" variant="outline" disabled={busy} onClick={() => void run(() => (transport.current ?? defaultClient).logout())}>現在のアカウントからログアウト</Button></div>}
      {!complete && <>
        <div className="flex flex-wrap gap-2" role="group" aria-label="登録方法"><Button type="button" variant={mode === "login" ? "default" : "outline"} aria-pressed={mode === "login"} disabled={busy} onClick={() => { setMode("login"); form.reset(); setError(""); }}>登録済みの方</Button><Button type="button" variant={mode === "register" ? "default" : "outline"} aria-pressed={mode === "register"} disabled={busy} onClick={() => { setMode("register"); form.reset(); setError(""); }}>初めて登録する方</Button></div>
        <form id={formId} className="space-y-4" noValidate onSubmit={submit}>
          <FormField label={mode === "register" ? "設定するパスワード" : "パスワード"} required error={form.formState.errors.password?.message}><Input type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} disabled={busy} {...form.register("password")} /></FormField>
          {mode === "register" && <FormField label="パスワード（確認）" required error={form.formState.errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" disabled={busy} {...form.register("confirmPassword")} /></FormField>}
          {mode === "register" && <p className="text-muted-foreground">8文字以上で設定してください。アカウント作成後に確認メールを送信します。</p>}
        </form>
        {matching && !session?.verified && <Button type="button" variant="outline" disabled={busy} onClick={() => void run(async () => { await (transport.current ?? defaultClient).verify(preview.email); setMessage("確認メールを再送しました。リンクを開いた後、パスワードを入力して登録を完了してください。"); })}>確認メールを再送</Button>}
        {mode === "login" && <div className="space-y-2 border-t border-border pt-4"><p className="text-muted-foreground">Googleログインのみの方やパスワードを忘れた方は、メールでパスワードを設定・再設定してから、この画面でログインしてください。</p><Button type="button" variant="outline" disabled={busy} onClick={() => void run(async () => { await (transport.current ?? defaultClient).reset(preview.email); setMessage("パスワードの設定・再設定メールを送信しました。メールの手続き後、この招待画面へ戻って登録を完了してください。"); })}>パスワードの設定・再設定メールを送信</Button></div>}
      </>}
    </>}
    {message && <p role="status" className="text-success">{message}</p>}{error && <p role="alert" className="text-destructive">{error}</p>}
    </div><CustomerPageActions backHref="/" backLabel="管理画面へ戻る" busy={busy} dirty={form.formState.isDirty}>{!complete && preview && !loadError && <Button type="submit" form={formId} disabled={busy || loading || authLoading}>{busy ? "処理中…" : mode === "register" ? "アカウントを作成して確認メールを送信" : "確認して管理者登録を完了"}</Button>}{complete && <Button type="button" disabled={busy} onClick={() => void run(() => finish(completedUid.current))}>管理画面を開く</Button>}</CustomerPageActions></CustomerPageFrame></main>;
}
