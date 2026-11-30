type ChallengeRequest = { mode: "login" | "link" | "reauth"; authToken?: string };

/** A challenge response writes one shared HttpOnly cookie, so responses must stay ordered. */
export function createGoogleChallengeLoader<Result>(request: (input: ChallengeRequest) => Promise<Result>) {
  let tail = Promise.resolve();
  let latest: { key: string; result: Promise<Result> } | undefined;
  return (input: ChallengeRequest): Promise<Result> => {
    const key = JSON.stringify([input.mode, input.authToken ?? null]);
    if (latest?.key === key) return latest.result;
    const result = tail.then(() => request(input));
    // A failed attempt must not block the next mode or an explicit retry.
    tail = result.then(() => {}, () => {});
    latest = { key, result };
    const clear = () => { if (latest?.result === result) latest = undefined; };
    void result.then(clear, clear);
    return result;
  };
}
