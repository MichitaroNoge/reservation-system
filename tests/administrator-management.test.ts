import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { DecodedIdToken, UserRecord } from "firebase-admin/auth";
import { getAuth } from "firebase-admin/auth";
import { getFirebaseAdminApp, requireAdmin } from "../lib/auth";
import { administratorView, changeAdministrator, findAdministrator, type AdministratorAuth } from "../lib/services/administrator-service";

const actor = (overrides: object = {}) => ({ uid: "actor", sub: "actor", aud: "test", iss: "test", iat: 1, exp: 2, auth_time: Math.floor(Date.now() / 1000), admin: true, firebase: { identities: {}, sign_in_provider: "password" }, ...overrides }) as DecodedIdToken;
function fixture() {
  const users = new Map<string, UserRecord>(["actor", "target"].map(uid => [uid, { uid, email: `${uid}@example.test`, disabled: false, emailVerified: true, providerData: [{ providerId: "password" }], customClaims: uid === "actor" ? { admin: true } : { customerGoogleVersion: "keep", role: "viewer" } } as unknown as UserRecord]));
  let revocations = 0, failRevocation = false;
  const auth: AdministratorAuth = {
    getUser: async uid => { const user = users.get(uid); if (!user) throw Object.assign(new Error("PRIVATE"), { code: "auth/user-not-found" }); return user; },
    getUserByEmail: async email => { const user = [...users.values()].find(user => user.email === email); if (!user) throw Object.assign(new Error("PRIVATE"), { code: "auth/user-not-found" }); return user; },
    listUsers: async () => ({ users: [...users.values()] }),
    setCustomUserClaims: async (uid, claims) => { users.set(uid, { ...users.get(uid)!, customClaims: claims ?? {} } as UserRecord); },
    revokeRefreshTokens: async () => { revocations++; if (failRevocation) throw new Error("PRIVATE_PROVIDER_DETAIL"); },
  };
  const change = (action: "grant" | "revoke", overrides: object = {}, who = actor()) => changeAdministrator(auth, who, { uid: "target", email: "target@example.test", action, confirmed: true, ...overrides });
  return { users, auth, change, get revocations() { return revocations; }, failRevoke(value: boolean) { failRevocation = value; } };
}
test("grant/revoke uses current identities, preserves unrelated claims, and never deletes accounts", async () => {
  const f = fixture();
  assert.equal((await findAdministrator(f.auth, "target@example.test", "actor")).admin, false);
  assert.equal((await f.change("grant")).admin, true);
  assert.deepEqual(f.users.get("target")?.customClaims, { customerGoogleVersion: "keep", role: "viewer", admin: true });
  f.users.get("target")!.customClaims!.role = "admin";
  assert.equal((await f.change("revoke")).admin, false);
  assert.deepEqual(f.users.get("target")?.customClaims, { customerGoogleVersion: "keep" });
  assert.equal(f.revocations, 1); assert.equal(f.users.size, 2);
  await assert.rejects(findAdministrator(f.auth, "missing@example.test", "actor"), /登録済み/);
});
test("mutations reject self, stale/custom proofs, changed emails, missing password, unverified/disabled target and removed actor", async () => {
  const f = fixture();
  await assert.rejects(f.change("revoke", { uid: "actor", email: "actor@example.test" }), /自分自身/);
  await assert.rejects(f.change("grant", {}, actor({ auth_time: 1 })), /本人確認/);
  await assert.rejects(f.change("grant", {}, actor({ firebase: { sign_in_provider: "custom" } })), /パスワード/);
  await assert.rejects(f.change("grant", { email: "changed@example.test" }), /変更/);
  for (const invalid of [{ disabled: true }, { emailVerified: false }, { providerData: [] }]) {
    const old = f.users.get("target")!; f.users.set("target", { ...old, ...invalid } as UserRecord);
    await assert.rejects(f.change("grant"), /有効な/); f.users.set("target", old);
  }
  f.users.set("actor", { ...f.users.get("actor")!, customClaims: {} } as UserRecord);
  await assert.rejects(f.change("grant"), error => !!error && typeof error === "object" && "statusCode" in error && error.statusCode === 403);
  assert.equal(f.users.get("target")?.customClaims?.admin, undefined);
});
test("allow-listed admins cannot be revoked, even without explicit claims", async () => {
  const old = process.env.FIREBASE_AUTH_ADMIN_EMAILS; process.env.FIREBASE_AUTH_ADMIN_EMAILS = " TARGET@EXAMPLE.TEST ";
  try {
    const f = fixture(); assert.equal(administratorView(f.users.get("target")!, "actor").allowListed, true);
    await assert.rejects(f.change("revoke"), /FIREBASE_AUTH_ADMIN_EMAILS/); assert.equal(f.revocations, 0);
  } finally { if (old === undefined) delete process.env.FIREBASE_AUTH_ADMIN_EMAILS; else process.env.FIREBASE_AUTH_ADMIN_EMAILS = old; }
});
test("partial session failure is explicit and retryable; removed claims immediately reject existing admin tokens", async () => {
  const f = fixture(); await f.change("grant"); f.failRevoke(true);
  await assert.rejects(f.change("revoke"), /もう一度解除/);
  assert.equal(f.users.get("target")?.customClaims?.admin, undefined);
  const auth = getAuth(getFirebaseAdminApp());
  const verifier = mock.method(auth, "verifyIdToken", async () => actor({ uid: "target" }));
  const current = mock.method(auth, "getUser", f.auth.getUser);
  try {
    await assert.rejects(requireAdmin(new Request("http://localhost/api/auth/session", { headers: { authorization: "Bearer old-admin-token" } })), /Admin permission/);
  } finally { current.mock.restore(); verifier.mock.restore(); }
  f.failRevoke(false); await f.change("revoke"); assert.equal(f.revocations, 2);
});
