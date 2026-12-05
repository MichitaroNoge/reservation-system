import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { initializeApp as initializeClientApp, deleteApp as deleteClientApp } from "firebase/app";
import { getAuth as getClientAuth, connectAuthEmulator, createUserWithEmailAndPassword, applyActionCode, sendEmailVerification, sendPasswordResetEmail, confirmPasswordReset, signInWithEmailAndPassword } from "firebase/auth";
import { AdministratorInvitations } from "../../lib/db/administrator-invitations";
import * as schema from "../../lib/db/schema";
import type { ReservationDatabase } from "../../lib/repositories/drizzle-reservation-repository";

test("invitation accepts a verified new user and a Google-only user's first password without creating or replacing customer profiles", async () => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  const projectId = "demo-reservation-google", nonce = Date.now(), embedded = new PGlite();
  const database = drizzle(embedded, { schema }); await migrate(database, { migrationsFolder: resolve("drizzle") });
  const app = initializeApp({ projectId }, `invite-admin-${nonce}`), auth = getAuth(app);
  const clientApp = initializeClientApp({ projectId, apiKey: "demo-key" }, `invite-client-${nonce}`), client = getClientAuth(clientApp);
  connectAuthEmulator(client, "http://127.0.0.1:9099", { disableWarnings: true });
  const store = new AdministratorInvitations(database as unknown as ReservationDatabase, auth);
  const created: string[] = [];
  const code = async (email: string, requestType: string) => {
    const response = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/oobCodes`); assert.equal(response.status, 200);
    const body = await response.json() as { oobCodes: { email: string; requestType: string; oobCode: string }[] };
    const found = body.oobCodes.find(item => item.email === email && item.requestType === requestType); assert.ok(found); return found.oobCode;
  };
  try {
    const owner = await auth.createUser({ email: `invite-owner-${nonce}@example.test`, password: "contract-password-123", emailVerified: true }); created.push(owner.uid);
    await auth.setCustomUserClaims(owner.uid, { admin: true });
    const ownerProof = await auth.verifyIdToken(await (await signInWithEmailAndPassword(client, owner.email!, "contract-password-123")).user.getIdToken(true), true);
    const email = `new-invited-${nonce}@example.test`, issued = await store.issue(ownerProof, { email });
    const user = (await createUserWithEmailAndPassword(client, email, "contract-password-123")).user; created.push(user.uid);
    await assert.rejects(store.accept(issued.token, await auth.verifyIdToken(await user.getIdToken(true))), /メール確認/);
    await sendEmailVerification(user); await applyActionCode(client, await code(email, "VERIFY_EMAIL"));
    const verified = (await signInWithEmailAndPassword(client, email, "contract-password-123")).user;
    const proof = await auth.verifyIdToken(await verified.getIdToken(true), true);
    await store.accept(issued.token, proof);
    assert.equal((await auth.getUser(user.uid)).customClaims?.admin, true);
    const refreshed = await auth.verifyIdToken(await verified.getIdToken(true), true); assert.equal(refreshed.admin, true); assert.equal(refreshed.firebase.sign_in_provider, "password");
    const google = await auth.createUser({ email: `google-invited-${nonce}@example.test`, emailVerified: true }); created.push(google.uid);
    await auth.updateUser(google.uid, { providerToLink: { providerId: "google.com", uid: `invited-google-${nonce}`, email: google.email! } });
    const googleInvite = await store.issue(ownerProof, { email: google.email! });
    await sendPasswordResetEmail(client, google.email!); await confirmPasswordReset(client, await code(google.email!, "PASSWORD_RESET"), "first-password-123");
    const passwordUser = (await signInWithEmailAndPassword(client, google.email!, "first-password-123")).user;
    assert.equal(passwordUser.uid, google.uid);
    await store.accept(googleInvite.token, await auth.verifyIdToken(await passwordUser.getIdToken(true), true));
    assert.equal((await auth.getUser(google.uid)).customClaims?.admin, true);
    assert.equal((await database.select().from(schema.account)).length, 0);
  } finally { for (const uid of created) await auth.deleteUser(uid); await deleteClientApp(clientApp); await deleteApp(app); await embedded.close(); }
});
