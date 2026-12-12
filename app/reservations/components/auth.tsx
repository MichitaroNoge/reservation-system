import { useRef, useState, type FormEvent } from "react";
import { LoaderCircle, LogIn } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { adminLoginErrorMessage } from "@/lib/admin-login-error";

function AuthBrand() {
  return <div className="mb-6 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-primary text-lg font-semibold text-primary-foreground">R</span><div><strong className="block text-base">Reserve</strong><small className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Operations</small></div></div>;
}

export function AdminAuthShell({ title, text }: { title: string; text: string }) {
  return <main className="grid min-h-screen place-items-center bg-background p-5"><Card className="w-full max-w-md"><CardHeader><AuthBrand/><CardTitle className="text-xl">{title}</CardTitle><CardDescription>{text}</CardDescription></CardHeader></Card></main>;
}

export function AdminLogin({ onLogin, onCustomer, error }: { onLogin: (email: string, password: string) => Promise<void>; onCustomer: () => void; error: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSubmitting(true);
    setMessage("");
    try {
      await onLogin(email, password);
    } catch (error) {
      setMessage(adminLoginErrorMessage(error));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };

  return <main className="grid min-h-screen place-items-center bg-background p-5"><Card className="w-full max-w-md"><CardHeader><AuthBrand/><CardTitle className="text-xl">管理画面ログイン</CardTitle></CardHeader><CardContent><form onSubmit={submit} aria-busy={submitting} className="grid gap-5"><FormField label="メールアドレス" required><Input type="email" value={email} autoComplete="email" onChange={event => setEmail(event.target.value)} required disabled={submitting} /></FormField><FormField label="パスワード" required><Input type="password" value={password} autoComplete="current-password" onChange={event => setPassword(event.target.value)} required disabled={submitting} /></FormField>{(message || error) && <Alert>{message || error}</Alert>}<Button type="submit" disabled={submitting}>{submitting ? <><LoaderCircle className="animate-spin"/>確認中...</> : <><LogIn/>ログイン</>}</Button><Button type="button" variant="ghost" onClick={onCustomer} disabled={submitting}>予約フォーム</Button></form></CardContent></Card></main>;
}
