import { z } from "zod";

export type AdministratorInvitation = {
  id: string; email: string; revision: number; issuedAt: string; expiresAt: string;
  status: "pending" | "accepting" | "accepted" | "cancelled" | "expired" | "cleanup";
  mailStatus: "pending" | "sent" | "failed" | "redirected";
};
export type AdministratorInvitationsPage = { items: AdministratorInvitation[]; page: number; total: number; pageSize: number };
export type InvitationPreview = { email: string; expiresAt: string };
export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "招待リンクが無効です。招待メールから開き直してください。");
export const invitationEmailSchema = z.string().trim().max(254).pipe(z.email("正しいメールアドレスを入力してください。"));
export const invitationPasswordSchema = z.object({ password: z.string().min(8, "パスワードは8文字以上で入力してください。").max(128, "128文字以内で入力してください。"), confirmPassword: z.string() }).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "パスワードが一致しません。" });
export const invitationLifetimeMs = 24 * 60 * 60 * 1000;
