import type { Auth, DecodedIdToken, UserRecord } from "firebase-admin/auth";
import { assertRecentPasswordAuthentication } from "../auth";
import { hasCurrentAdminAccess, isAllowListedAdminEmail } from "../admin-access";
import type { Administrator, AdministratorChange } from "../administrator-management";
import type { ReservationDatabase } from "../repositories/drizzle-reservation-repository";

export type AdministratorAuth = Pick<Auth, "getUser" | "getUserByEmail" | "listUsers" | "setCustomUserClaims" | "revokeRefreshTokens">;
export const adminManagementError = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode });
export function administratorView(user: UserRecord, actorUid: string): Administrator {
  return { uid: user.uid, email: user.email ?? null, displayName: user.displayName ?? null, admin: user.customClaims?.admin === true || user.customClaims?.role === "admin" || user.emailVerified && isAllowListedAdminEmail(user.email), disabled: user.disabled, emailVerified: user.emailVerified, passwordEnabled: user.providerData.some(provider => provider.providerId === "password"), allowListed: isAllowListedAdminEmail(user.email), self: user.uid === actorUid };
}
export async function findAdministrator(auth: AdministratorAuth, email: string, actorUid: string) {
  try { return administratorView(await auth.getUserByEmail(email), actorUid); }
  catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found") throw adminManagementError("登録済みのアカウントが見つかりません。先に会員登録してください。", 404);
    throw error;
  }
}
/** Caller must serialize all grants/revocations globally AND lock the target's account. */
export async function changeAdministrator(auth: AdministratorAuth, actor: DecodedIdToken, input: AdministratorChange, database?: ReservationDatabase) {
  assertRecentPasswordAuthentication(actor);
  // Recheck after waiting for the lock: two admins must not remove one another concurrently.
  const currentActor = await auth.getUser(actor.uid);
  if (!hasCurrentAdminAccess(currentActor) || currentActor.customClaims?.adminInvitation !== undefined && !await (await import("../db/administrator-invitation-access")).isAdministratorInvitationCurrent(currentActor, database)) throw adminManagementError("管理者権限が解除されています。管理者でログインし直してください。", 403);
  if (input.uid === actor.uid) throw adminManagementError("自分自身の管理者権限は変更できません。別の管理者に依頼してください。");
  const user = await auth.getUser(input.uid);
  if (!user.email || user.email.toLowerCase() !== input.email.toLowerCase()) throw adminManagementError("対象のメールアドレスが変更されています。再検索してください。");
  const claims = { ...user.customClaims };
  if (input.action === "grant") {
    if (user.disabled || !user.emailVerified || !user.providerData.some(provider => provider.providerId === "password")) throw adminManagementError("追加には、有効なアカウント・メール確認・パスワード設定が必要です。");
    await auth.setCustomUserClaims(user.uid, { ...claims, admin: true });
  } else {
    if (isAllowListedAdminEmail(user.email)) throw adminManagementError("このアカウントは環境変数で管理者に指定されています。先に全環境のFIREBASE_AUTH_ADMIN_EMAILSから削除して再起動・再デプロイしてください。");
    delete claims.admin;
    if (claims.role === "admin") delete claims.role;
    delete claims.adminInvitation;
    await auth.setCustomUserClaims(user.uid, claims);
    // Idempotent even after claims were removed: retry completes a previous partial failure.
    try { await auth.revokeRefreshTokens(user.uid); }
    catch {
      console.error(JSON.stringify({ event: "administrator_session_revocation_failed", actor: actor.uid, target: user.uid }));
      throw adminManagementError("管理者権限は解除しましたが、セッションの失効に失敗しました。対象を変えずに、もう一度解除を実行してください。", 503);
    }
  }
  console.info(JSON.stringify({ event: "administrator_access_changed", actor: actor.uid, target: user.uid, action: input.action }));
  return administratorView(await auth.getUser(user.uid), actor.uid);
}
