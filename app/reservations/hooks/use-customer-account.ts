"use client";

import { useCallback, useEffect, useSyncExternalStore, type SetStateAction } from "react";
import type { User } from "firebase/auth";
import { createCustomerAccountState, customerAccountIdentity } from "@/lib/customer-account-state";
import { requestJson } from "../api-client";
import type { AccountContactEmail, Customer } from "../types";

type AccountData = { account: Customer | null; contactEmails: AccountContactEmail[] };
export const customerAccountState = createCustomerAccountState<AccountData>();
const emptyContacts: AccountContactEmail[] = [];

export function loadCustomerAccount(user: User | null, force = false) {
  const identity = customerAccountIdentity(user);
  if (!identity || !user) return Promise.resolve(null);
  return customerAccountState.load(identity, async () => {
    const result = await requestJson<{ account: Customer | null; contactEmails?: AccountContactEmail[] }>(
      "/api/accounts/me?contacts=1", { authToken: await user.getIdToken() },
    );
    return { account: result.account, contactEmails: result.contactEmails ?? [] };
  }, force);
}

export function useCustomerAccount(user: User | null, authLoading: boolean) {
  const snapshot = useSyncExternalStore(customerAccountState.subscribe, customerAccountState.getSnapshot, customerAccountState.getServerSnapshot);
  const identity = customerAccountIdentity(user);
  const current = identity && snapshot.identity === identity ? snapshot : null;
  useEffect(() => {
    if (!authLoading) void loadCustomerAccount(user).catch(() => { /* Shared error is displayed by the portal. */ });
  }, [user, identity, authLoading]);
  const setCustomerAccount = useCallback((account: Customer | null) => {
    if (identity) customerAccountState.update(identity, previous => ({ account, contactEmails: previous?.contactEmails ?? [] }));
  }, [identity]);
  const setContactEmails = useCallback((emails: SetStateAction<AccountContactEmail[]>) => {
    if (identity) customerAccountState.update(identity, previous => ({
      account: previous?.account ?? null,
      contactEmails: typeof emails === "function" ? emails(previous?.contactEmails ?? []) : emails,
    }));
  }, [identity]);
  const refreshCustomerAccount = useCallback(() => loadCustomerAccount(user, true), [user]);
  return {
    customerAccount: current?.data?.account ?? null,
    contactEmails: current?.data?.contactEmails ?? emptyContacts,
    customerAccountLoading: Boolean(identity && (!current || current.loading || (!current.data && !current.error))),
    accountLoadError: current?.error ?? "",
    customerAccountReady: Boolean(current?.data),
    setCustomerAccount, setContactEmails, refreshCustomerAccount,
  };
}
