import assert from "node:assert/strict";
import { test } from "node:test";
import { createCustomerAccountState, customerAccountIdentity } from "../lib/customer-account-state";
import { createCustomerAuthState } from "../lib/customer-auth-state";

type Data = { account: { name: string } | null; contacts: string[] };
const profile = (name: string): Data => ({ account: { name }, contacts: [] });
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test("portal and inquiry route mounts coalesce reads and reuse the confirmed profile", async () => {
  const store = createCustomerAccountState<Data>();
  store.setIdentity("a");
  const server = store.getServerSnapshot();
  const response = deferred<Data>();
  let calls = 0;
  const fetcher = () => { calls++; return response.promise; };
  const unsubscribe = store.subscribe(() => {});
  const first = store.load("a", fetcher);
  unsubscribe();
  const nextUnsubscribe = store.subscribe(() => {});
  assert.equal(store.load("a", fetcher), first);
  response.resolve(profile("A"));
  await first;
  const confirmed = store.getSnapshot();
  await store.load("a", fetcher);
  assert.equal(calls, 1);
  assert.equal(store.getSnapshot(), confirmed);
  assert.equal(confirmed.loading, false);
  assert.equal(store.getServerSnapshot(), server);
  assert.equal(server.data, null, "SSR must not expose customer data");
  nextUnsubscribe();
});

test("a confirmed missing account is cached while registration remains necessary", async () => {
  const store = createCustomerAccountState<Data>();
  store.setIdentity("a");
  await store.load("a", async () => ({ account: null, contacts: [] }));
  let calls = 0;
  const data = await store.load("a", async () => { calls++; return profile("unexpected"); });
  assert.equal(calls, 0);
  assert.equal(data?.account, null);
});

test("logout and account changes invalidate in-flight reads, even between screen mounts", async () => {
  const store = createCustomerAccountState<Data>();
  const auth = createCustomerAuthState<{ uid: string; email: string; emailVerified: boolean }>(() => {}, user => store.setIdentity(customerAccountIdentity(user)));
  const a = { uid: "a", email: "a@example.test", emailVerified: true };
  auth.setUser(a);
  const keyA = customerAccountIdentity(a)!;
  const old = deferred<Data>();
  const pending = store.load(keyA, () => old.promise);
  auth.setUser(null);
  assert.equal(store.getSnapshot().data, null);
  let staleCalls = 0;
  await store.load(keyA, async () => { staleCalls++; return profile("A"); }, true);
  assert.equal(staleCalls, 0, "a stale callback cannot restore a logged-out identity");
  const b = { ...a, uid: "b", email: "b@example.test" };
  auth.setUser(b);
  await store.load(customerAccountIdentity(b)!, async () => profile("B"));
  old.resolve(profile("A"));
  assert.equal(await pending, null);
  assert.equal(store.getSnapshot().data?.account?.name, "B");
});

test("saved account/contact changes supersede a delayed read and appear on the next screen", async () => {
  const store = createCustomerAccountState<Data>();
  store.setIdentity("a");
  await store.load("a", async () => profile("Before"));
  const old = deferred<Data>();
  const pending = store.load("a", () => old.promise, true);
  assert.equal(store.getSnapshot().loading, false, "background refresh must not hide confirmed data");
  store.update("a", previous => ({ ...previous!, account: { name: "Saved" } }));
  store.update("a", previous => ({ ...previous!, contacts: ["extra@example.test"] }));
  old.resolve(profile("Before"));
  assert.equal(await pending, null);
  const data = await store.load("a", async () => profile("unexpected"));
  assert.deepEqual(data, { account: { name: "Saved" }, contacts: ["extra@example.test"] });
  store.setIdentity("b");
  store.update("a", () => profile("Wrong customer"));
  assert.equal(store.getSnapshot().data, null);
});

test("real initial errors are published and an explicit retry can recover", async () => {
  const store = createCustomerAccountState<Data>();
  store.setIdentity("a");
  await assert.rejects(store.load("a", async () => { throw new Error("Unavailable"); }), /Unavailable/);
  assert.equal(store.getSnapshot().loading, false);
  assert.equal(store.getSnapshot().error, "Unavailable");
  const retry = deferred<Data>();
  const pending = store.load("a", () => retry.promise, true);
  assert.equal(store.getSnapshot().loading, true);
  retry.resolve(profile("Recovered"));
  await pending;
  assert.equal(store.getSnapshot().error, "");
  assert.equal(store.getSnapshot().data?.account?.name, "Recovered");
});

test("late failures cannot overwrite a successful profile for another account", async () => {
  const store = createCustomerAccountState<Data>();
  store.setIdentity("a");
  const old = deferred<Data>();
  const pending = store.load("a", () => old.promise);
  store.setIdentity("b");
  await store.load("b", async () => profile("B"));
  old.reject(new Error("Old failure"));
  assert.equal(await pending, null);
  assert.equal(store.getSnapshot().error, "");
  assert.equal(store.getSnapshot().data?.account?.name, "B");
});

test("email/verification changes invalidate the profile before auth consumers are notified", async () => {
  const store = createCustomerAccountState<Data>();
  const auth = createCustomerAuthState<{ uid: string; email: string; emailVerified: boolean }>(() => {}, user => store.setIdentity(customerAccountIdentity(user)));
  const user = { uid: "a", email: "before@example.test", emailVerified: true };
  auth.setUser(user);
  await store.load(customerAccountIdentity(user)!, async () => profile("A"));
  let notified = 0;
  auth.subscribe(() => { notified++; assert.equal(store.getSnapshot().data, null); });
  user.email = "after@example.test";
  auth.setUser(user);
  assert.equal(store.getSnapshot().identity, customerAccountIdentity(user));
  user.emailVerified = false;
  auth.setUser(user);
  assert.equal(store.getSnapshot().identity, null);
  assert.equal(customerAccountIdentity(null), null);
  assert.equal(notified, 2);
});
