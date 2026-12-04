import assert from "node:assert/strict";
import { test } from "node:test";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { hasCurrentAdminAccess } from "../../lib/admin-access";
import { changeAdministrator } from "../../lib/services/administrator-service";
import { isAdminToken } from "../../lib/auth";

test("Auth emulator grants claims to existing password users and revokes access without losing other claims", async () => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  const app = initializeApp({ projectId: "demo-reservation-google" }, "administrator-contract"), auth = getAuth(app);
  const nonce = Date.now();
  const login = async (email: string) => {
    const response = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "contract-password-123", returnSecureToken: true }) });
    assert.equal(response.status, 200); return auth.verifyIdToken((await response.json()).idToken, true);
  };
  try {
    const actor = await auth.createUser({ email: `actor-${nonce}@example.test`, password: "contract-password-123", emailVerified: true });
    const target = await auth.createUser({ email: `target-${nonce}@example.test`, password: "contract-password-123", emailVerified: true });
    await auth.setCustomUserClaims(actor.uid, { admin: true });
    await auth.setCustomUserClaims(target.uid, { customerGoogleVersion: "preserve" });
    const proof = await login(actor.email!);
    const input = { uid: target.uid, email: target.email!, action: "grant" as const, confirmed: true as const };
    assert.equal((await changeAdministrator(auth, proof, input)).admin, true);
    const oldAdminToken = await login(target.email!); assert.equal(isAdminToken(oldAdminToken), true);
    await changeAdministrator(auth, proof, { ...input, action: "revoke" });
    const current = await auth.getUser(target.uid);
    assert.equal(hasCurrentAdminAccess(current), false);
    assert.deepEqual(current.customClaims, { customerGoogleVersion: "preserve" });
    assert.ok(current.tokensValidAfterTime);
    // The current-identity guard denies the cached token even within Firebase's one-second revocation boundary.
    assert.equal(isAdminToken(oldAdminToken) && hasCurrentAdminAccess(current), false);
  } finally { await deleteApp(app); }
});
