export type CustomerAccountSnapshot<Data> = {
  identity: string | null;
  data: Data | null;
  loading: boolean;
  error: string;
};

export function customerAccountIdentity(user: { uid: string; email: string | null; emailVerified: boolean } | null) {
  return user?.emailVerified ? JSON.stringify([user.uid, user.email]) : null;
}

/** Browser memory only. Identity changes and successful writes supersede older reads. */
export function createCustomerAccountState<Data>() {
  const initial: CustomerAccountSnapshot<Data> = { identity: null, data: null, loading: false, error: "" };
  let snapshot = initial;
  let generation = 0;
  let pending: Promise<Data | null> | null = null;
  const listeners = new Set<() => void>();
  const publish = (next: CustomerAccountSnapshot<Data>) => {
    snapshot = next;
    listeners.forEach(listener => listener());
  };
  const setIdentity = (identity: string | null) => {
    if (snapshot.identity === identity) return;
    generation++;
    pending = null;
    publish({ ...initial, identity });
  };
  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setIdentity,
    load(identity: string, fetcher: () => Promise<Data>, force = false): Promise<Data | null> {
      // Only the auth lifecycle may select an identity. A callback from an old
      // screen must never restore the previous customer's cache after logout.
      if (identity !== snapshot.identity) return Promise.resolve(null);
      if (pending) return pending;
      if (!force && snapshot.data !== null && !snapshot.error) return Promise.resolve(snapshot.data);
      const ticket = ++generation;
      const request = Promise.resolve().then(fetcher).then(data => {
        if (generation !== ticket) return null;
        pending = null;
        publish({ identity, data, loading: false, error: "" });
        return data;
      }, error => {
        if (generation !== ticket) return null;
        pending = null;
        publish({ ...snapshot, loading: false, error: error instanceof Error ? error.message : "お客様情報を取得できませんでした。" });
        throw error;
      });
      pending = request;
      publish({ ...snapshot, loading: snapshot.data === null, error: "" });
      return request;
    },
    update(identity: string, updater: (previous: Data | null) => Data) {
      if (identity !== snapshot.identity) return;
      generation++;
      pending = null;
      publish({ identity, data: updater(snapshot.data), loading: false, error: "" });
    },
  };
}
