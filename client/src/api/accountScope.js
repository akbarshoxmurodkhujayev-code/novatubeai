let accountId = null;
let requests = new AbortController();
let sessionReads = new AbortController();

export function setRequestAccount(nextAccount) {
  if (accountId === nextAccount) return;
  requests.abort();
  requests = new AbortController();
  accountId = nextAccount;
}

export function accountRequestScope(signal) {
  return {
    accountId,
    signal: signal ? AbortSignal.any([signal, requests.signal]) : requests.signal
  };
}

export function resetSessionReads() {
  sessionReads.abort();
  sessionReads = new AbortController();
}

export function sessionReadSignal(signal) {
  return AbortSignal.any([signal, sessionReads.signal]);
}

export const accountChangeKey = "novatube:account-changed";
