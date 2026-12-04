import type { UserRecord } from "firebase-admin/auth";

type AdminIdentity = Pick<UserRecord, "email" | "emailVerified" | "disabled" | "customClaims">;
export function isAllowListedAdminEmail(email?: string) {
  return Boolean(email && (process.env.FIREBASE_AUTH_ADMIN_EMAILS ?? "").split(",").some(value => value.trim().toLowerCase() === email.toLowerCase()));
}
/** Check current server-side identity; cached ID-token claims are not a revocation boundary. */
export function hasCurrentAdminAccess(user: AdminIdentity) {
  return !user.disabled && (user.customClaims?.admin === true || user.customClaims?.role === "admin" || user.emailVerified && isAllowListedAdminEmail(user.email));
}
