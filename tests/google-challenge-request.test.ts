import assert from "node:assert/strict";
import { test } from "node:test";
import { createGoogleChallengeLoader } from "../lib/google-challenge-request";
import { assertGoogleClaims, newGoogleChallenge, readGoogleChallenge, signGoogleChallenge } from "../lib/google-auth";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}

test("replayed mount preparation shares one response and preserves the nonce in the cookie", async () => {
  const secret = "test-cookie-secret".repeat(3), response = deferred<void>();
  let requests = 0, cookie = "";
  const load = createGoogleChallengeLoader(async () => {
    requests++;
    const challenge = newGoogleChallenge("login");
    await response.promise;
    cookie = signGoogleChallenge(challenge, secret);
    return challenge;
  });
  const abandoned = load({ mode: "login" }), active = load({ mode: "login" });
  assert.equal(abandoned, active, "Strict Mode cleanup must not start a second cookie writer");
  response.resolve();
  const challenge = await active;
  assert.equal(requests, 1);
  const now = Date.now() / 1000, clientId = "test.apps.googleusercontent.com";
  assert.equal(assertGoogleClaims({ iss: "https://accounts.google.com", aud: clientId, sub: "test-google", iat: now, exp: now + 60, email: "test@example.test", email_verified: true, nonce: challenge.nonce } as Parameters<typeof assertGoogleClaims>[0], clientId, readGoogleChallenge(cookie, secret).nonce).sub, "test-google");
  const next = await load({ mode: "login" });
  assert.equal(requests, 2);
  assert.notEqual(next.nonce, challenge.nonce, "completed challenges must never be cached for another login");
});

test("a cancelled screen's slow response cannot overwrite a newer mode's cookie", async () => {
  const slow = deferred<void>(), started: string[] = [];
  let cookie = "";
  const load = createGoogleChallengeLoader(async input => {
    started.push(input.mode);
    if (input.mode === "login") await slow.promise;
    cookie = input.mode;
    return input.mode;
  });
  const abandoned = load({ mode: "login" });
  const active = load({ mode: "reauth", authToken: "fake-account-token" });
  await Promise.resolve();
  assert.deepEqual(started, ["login"]);
  slow.resolve();
  await abandoned;
  assert.equal(await active, "reauth");
  assert.deepEqual(started, ["login", "reauth"]);
  assert.equal(cookie, "reauth");
});

test("different accounts and refreshed proof do not share an in-flight challenge", async () => {
  const calls: string[] = [];
  const load = createGoogleChallengeLoader(async input => {
    calls.push(input.authToken!);
    return input.authToken;
  });
  const a = load({ mode: "link", authToken: "fake-account-a" });
  const b = load({ mode: "link", authToken: "fake-account-b" });
  const refreshed = load({ mode: "link", authToken: "fake-account-a-refreshed" });
  assert.notEqual(a, b);
  assert.notEqual(a, refreshed);
  assert.deepEqual(await Promise.all([a, b, refreshed]), ["fake-account-a", "fake-account-b", "fake-account-a-refreshed"]);
  assert.equal(calls.length, 3);
});

test("returning to login after another mode must wait for a new final cookie", async () => {
  const slow = deferred<void>();
  let requests = 0, cookie = "";
  const load = createGoogleChallengeLoader(async input => {
    if (++requests === 1) await slow.promise;
    cookie = `${input.mode}-${requests}`;
    return cookie;
  });
  const first = load({ mode: "login" });
  const middle = load({ mode: "reauth", authToken: "fake-account-token" });
  const last = load({ mode: "login" });
  assert.notEqual(first, last, "an intervening cookie writer prevents sharing the older request");
  slow.resolve();
  await Promise.all([first, middle]);
  assert.equal(await last, "login-3");
  assert.equal(cookie, "login-3");
});

test("preparation failure leaves explicit retry and the next mode usable", async () => {
  let calls = 0;
  const load = createGoogleChallengeLoader(async input => {
    if (++calls === 1) throw new Error("Preparation failed");
    return input.mode;
  });
  const failed = load({ mode: "login" });
  const nextMode = load({ mode: "reauth", authToken: "fake-account-token" });
  await assert.rejects(failed, /Preparation failed/);
  assert.equal(await nextMode, "reauth");
  assert.equal(await load({ mode: "login" }), "login");
  assert.equal(calls, 3);
});
