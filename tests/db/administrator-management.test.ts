import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { createCalendarFixture } from "./calendar-fixture";
import { getFirebaseAdminApp } from "../../lib/auth";
import { GET, PUT } from "../../app/api/admin/administrators/route";
import { POST } from "../../app/api/admin/administrators/lookup/route";
import { getDatabase } from "../../lib/db/client";
import { accountDeletion } from "../../lib/db/schema";
import { withAdministratorLock } from "../../lib/db/administrator-lock";
import { changeAdministrator, type AdministratorAuth } from "../../lib/services/administrator-service";
import type { DecodedIdToken } from "firebase-admin/auth";

test("administrator routes protect listing/lookup/mutations, validate confirmation, preserve claims, and block account deletion", async () => {
  const fixture = await createCalendarFixture(), auth = getAuth(getFirebaseAdminApp()), db = await getDatabase();
  const users = new Map<string, UserRecord>(["actor", "target", "member"].map(uid => [uid, { uid, email: `${uid}@example.test`, emailVerified: true, disabled: false, providerData: [{ providerId: "password" }], customClaims: uid === "actor" ? { admin: true } : { customerGoogleVersion: "retained" } } as unknown as UserRecord]));
  const patches = [
    mock.method(auth, "verifyIdToken", async (value: string) => { if (value === "invalid") throw new Error("invalid"); return { uid: value, admin: value !== "member", auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "password" } }; }),
    mock.method(auth, "getUser", async (uid: string) => users.get(uid)!),
    mock.method(auth, "getUserByEmail", async (email: string) => { const user = [...users.values()].find(user => user.email === email); if (!user) throw Object.assign(new Error("PRIVATE"), { code: "auth/user-not-found" }); return user; }),
    mock.method(auth, "listUsers", async (_size: number, token?: string) => ({ users: [...users.values()], pageToken: token ? undefined : "next-page" })),
    mock.method(auth, "setCustomUserClaims", async (uid: string, claims: object) => { users.set(uid, { ...users.get(uid)!, customClaims: claims } as UserRecord); }),
    mock.method(auth, "revokeRefreshTokens", async () => {}),
  ];
  const request = (method: string, body?: object, token = "actor", origin = "http://localhost", query = "") => new Request(`http://localhost/api/admin/administrators${query}`, { method, headers: { origin, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const input = { uid: "target", email: "target@example.test", action: "grant", confirmed: true };
  try {
    for (const [token, status] of [["", 401], ["invalid", 401], ["member", 403]] as const) {
      assert.equal((await GET(request("GET", undefined, token))).status, status);
      assert.equal((await POST(request("POST", { email: input.email }, token))).status, status);
      assert.equal((await PUT(request("PUT", input, token))).status, status);
    }
    const list = await GET(request("GET")); assert.equal(list.status, 200); assert.match(list.headers.get("cache-control")!, /no-store/);
    const page = await list.json(); assert.equal(page.users.length, 1); assert.equal(page.users[0].self, true); assert.equal(page.nextPageToken, "next-page"); assert.doesNotMatch(JSON.stringify(page), /customClaims|retained|passwordHash/);
    assert.equal((await GET(request("GET", undefined, "actor", "http://localhost", "?pageToken=next-page"))).status, 200);
    assert.equal((await GET(request("GET", undefined, "actor", "http://localhost", "?unsupported=yes"))).status, 400);
    assert.equal((await POST(request("POST", { email: input.email }))).status, 200);
    assert.equal((await POST(request("POST", { email: "missing@example.test" }))).status, 404);
    assert.equal((await POST(request("POST", { email: "invalid" }))).status, 400);
    assert.equal((await POST(request("POST", { email: input.email }, "actor", "https://foreign.test"))).status, 403);
    for (const invalid of [{ ...input, confirmed: false }, { ...input, action: "owner" }, { ...input, admin: true }, { ...input, uid: "" }]) assert.equal((await PUT(request("PUT", invalid))).status, 400);
    assert.equal((await PUT(request("PUT", input, "actor", "https://foreign.test"))).status, 403);
    await db.insert(accountDeletion).values({ firebaseUid: "target" });
    assert.equal((await PUT(request("PUT", input))).status, 409);
    await db.delete(accountDeletion);
    const granted = await PUT(request("PUT", input)); assert.equal(granted.status, 200); assert.equal((await granted.json()).user.admin, true);
    const revoked = await PUT(request("PUT", { ...input, action: "revoke" })); assert.equal(revoked.status, 200); assert.equal((await revoked.json()).user.admin, false);
    assert.deepEqual(users.get("target")?.customClaims, { customerGoogleVersion: "retained" });
    // A waiting former admin cannot remove the surviving actor, even using a previously valid token.
    assert.equal((await PUT(request("PUT", { ...input, uid: "actor", email: "actor@example.test", action: "revoke" }, "target"))).status, 403);
    assert.equal(users.get("actor")?.customClaims?.admin, true);
    patches[3].mock.restore();
    patches[3] = mock.method(auth, "listUsers", async () => { throw new Error("PRIVATE_PROVIDER_SECRET"); });
    const failure = await GET(request("GET")); assert.equal(failure.status, 500); assert.doesNotMatch(await failure.text(), /PRIVATE|SECRET/);
  } finally { for (const patch of patches.reverse()) patch.mock.restore(); await fixture.close(); }
});

test("competing administrators cannot remove one another: the waiting operation rechecks its actor after the global lock", async () => {
  const fixture = await createCalendarFixture();
  const users = new Map<string, UserRecord>(["first", "second"].map(uid => [uid, { uid, email: `${uid}@example.test`, disabled: false, emailVerified: true, providerData: [{ providerId: "password" }], customClaims: { admin: true } } as unknown as UserRecord]));
  const auth: AdministratorAuth = {
    getUser: async (uid: string) => users.get(uid)!,
    getUserByEmail: async (email: string) => [...users.values()].find(user => user.email === email)!,
    listUsers: async () => ({ users: [...users.values()] }),
    setCustomUserClaims: async (uid: string, claims: object) => { users.set(uid, { ...users.get(uid)!, customClaims: claims } as UserRecord); },
    revokeRefreshTokens: async () => {},
  };
  const proof = (uid: string) => ({ uid, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "password" } }) as DecodedIdToken;
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; }), gate = new Promise<void>(resolve => { release = resolve; });
  try {
    const first = withAdministratorLock("second", false, async () => {
      entered(); await gate;
      return changeAdministrator(auth, proof("first"), { uid: "second", email: "second@example.test", action: "revoke", confirmed: true });
    });
    await started;
    const second = withAdministratorLock("first", false, () => changeAdministrator(auth, proof("second"), { uid: "first", email: "first@example.test", action: "revoke", confirmed: true }));
    release();
    const results = await Promise.allSettled([first, second]);
    assert.equal(results[0].status, "fulfilled"); assert.equal(results[1].status, "rejected");
    assert.equal(users.get("first")?.customClaims?.admin, true); assert.equal(users.get("second")?.customClaims?.admin, undefined);
  } finally { release(); await fixture.close(); }
});
