import assert from "node:assert/strict";
import { test } from "node:test";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { initializeApp as initializeClientApp, deleteApp as deleteClientApp } from "firebase/app";
import { getAuth as getClientAuth, connectAuthEmulator, createUserWithEmailAndPassword, sendEmailVerification, applyActionCode, reload, sendPasswordResetEmail, confirmPasswordReset, signInWithEmailAndPassword, verifyBeforeUpdateEmail } from "firebase/auth";

test("registration verification, password reset and email-change verification work while external business notifications are off", async () => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  assert.equal(process.env.NOTIFICATION_EMAILS_ENABLED, "false");
  assert.equal(process.env.GOOGLE_CALENDAR_SYNC_ENABLED, "false");
  const projectId = "demo-reservation-google", nonce = String(Date.now());
  const app = initializeApp({ projectId }, `mail-admin-${nonce}`);
  const clientApp = initializeClientApp({ projectId, apiKey: "demo-key" }, `mail-client-${nonce}`);
  const auth = getClientAuth(clientApp), admin = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const email = `mail-${nonce}@example.test`, nextEmail = `changed-${nonce}@example.test`;
  let uid: string | undefined;
  async function code(requestType: string) {
    const response = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/oobCodes`);
    assert.equal(response.status, 200);
    const body = await response.json() as { oobCodes: { email: string; requestType: string; oobCode: string }[] };
    const found = body.oobCodes.find(item => item.requestType === requestType && [email, nextEmail].includes(item.email));
    assert.ok(found, `Expected local emulator mail for ${requestType}`);
    return found.oobCode;
  }
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email, "test-password-123");
    uid = user.uid;
    await sendEmailVerification(user);
    await applyActionCode(auth, await code("VERIFY_EMAIL"));
    await reload(user);
    assert.equal(user.emailVerified, true);
    await sendPasswordResetEmail(auth, email);
    await confirmPasswordReset(auth, await code("PASSWORD_RESET"), "changed-password-123");
    const signedIn = await signInWithEmailAndPassword(auth, email, "changed-password-123");
    assert.equal(signedIn.user.uid, uid);
    await verifyBeforeUpdateEmail(signedIn.user, nextEmail);
    await applyActionCode(auth, await code("VERIFY_AND_CHANGE_EMAIL"));
    assert.equal((await admin.getUser(uid)).email, nextEmail);
  } finally {
    if (uid) await admin.deleteUser(uid);
    await deleteClientApp(clientApp); await deleteApp(app);
  }
});
