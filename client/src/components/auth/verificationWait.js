const storageKey = "novatube.registration-wait";

export function readRegistrationWait() {
  try {
    const waiting = JSON.parse(sessionStorage.getItem(storageKey));
    return /^[a-f\d]{64}$/.test(waiting?.statusId) ? waiting : null;
  } catch {
    return null;
  }
}

export function saveRegistrationWait(waiting) {
  try {
    if (waiting) sessionStorage.setItem(storageKey, JSON.stringify(waiting));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Registration still works when storage is disabled.
  }
}

export const maskRegistrationEmail = (email) => email.replace(/^([^@]?)[^@]*@(.)([^@]*)$/, "$1***@$2***");

export function syncRegistrationWait(current, response, now = Date.now()) {
  const offset = response.serverNow - now;
  return {
    ...current,
    expiresAt: response.expiresAt ? Date.parse(response.expiresAt) - offset : 0,
    resendAt: response.resendAt ? Date.parse(response.resendAt) - offset : 0,
    state: response.state
  };
}

export function redirectAfterVerification(navigate, { schedule = setTimeout, cancel = clearTimeout } = {}) {
  const timer = schedule(() => navigate("/login", { replace: true }), 2000);
  return () => cancel(timer);
}

export function remainingSeconds(deadline, now) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function pollRegistration({ request, update, onFailure, deadline, visible, schedule = setTimeout, cancel = clearTimeout, now = Date.now }) {
  let timer;
  let active;
  let stopped = false;
  let failures = 0;
  let endsAt = deadline;
  const stop = () => {
    stopped = true;
    cancel(timer);
    active?.abort();
  };
  const check = async () => {
    if (stopped || active || !visible()) return;
    cancel(timer);
    active = new AbortController();
    let delay = 3000;
    try {
      const result = await request(active.signal);
      if (stopped) return;
      if (!["verified", "pending", "expired"].includes(result?.state) || !Number.isFinite(result.serverNow) ||
          (result.state === "pending" && !Number.isFinite(Date.parse(result.expiresAt)))) {
        throw new Error("Invalid registration status response");
      }
      failures = 0;
      update(result);
      if (result.state !== "pending") {
        stop();
        return;
      }
      endsAt = now() + Math.max(0, Date.parse(result.expiresAt) - result.serverNow);
    } catch (error) {
      if (stopped) return;
      failures++;
      onFailure(error);
      if ([400, 404].includes(error.response?.status)) {
        stop();
        return;
      }
      delay = Math.min(30_000, 3000 * (2 ** failures));
      const retryAfter = Number(error.response?.data?.retryAfterSeconds);
      if (error.response?.status === 429 && retryAfter > 0) delay = Math.min(60_000, Math.max(delay, retryAfter * 1000));
      if (now() >= endsAt) return;
    } finally {
      active = null;
    }
    if (!stopped) timer = schedule(check, Math.min(delay, Math.max(250, endsAt - now())));
  };
  return { check, stop };
}
