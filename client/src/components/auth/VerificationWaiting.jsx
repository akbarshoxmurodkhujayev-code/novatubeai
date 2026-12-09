import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Mail } from "lucide-react";
import api from "../../api/api";
import { authRequestMessage } from "./authFormValidation";
import { pollRegistration, redirectAfterVerification, remainingSeconds, saveRegistrationWait, syncRegistrationWait } from "./verificationWait";

export function VerificationSuccess() {
  const navigate = useNavigate();
  useEffect(() => redirectAfterVerification(navigate), [navigate]);

  return (
    <>
      <div className="welcome-icon"><CheckCircle2 size={54} aria-hidden="true" /></div>
      <h2 role="status">Email muvaffaqiyatli tasdiqlandi!</h2>
      <Link className="auth-submit auth-submit-link" to="/login">Kirish sahifasiga o‘tish</Link>
    </>
  );
}

export default function VerificationWaiting({ initial, onCancel }) {
  const [wait, setWait] = useState(initial);
  const [now, setNow] = useState(Date.now);
  const [networkError, setNetworkError] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const poll = useRef(null);
  const { statusId, state } = wait;
  const deadline = useRef(initial.expiresAt);
  const remaining = remainingSeconds(wait.expiresAt, now);
  const cooldown = remainingSeconds(wait.resendAt, now);
  const ticking = (state === "pending" && remaining > 0) ||
    ((state === "pending" || state === "expired") && cooldown > 0);

  function applyStatus(response) {
    setWait((previous) => syncRegistrationWait(previous, response));
  }

  useEffect(() => {
    saveRegistrationWait(state === "verified" || state === "invalid" ? null : wait);
  }, [wait, state]);

  useEffect(() => {
    if (!ticking) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  useEffect(() => {
    if (sending || state !== "pending") return undefined;
    const tracker = pollRegistration({
      request: async (signal) => (await api.post("/auth/registration-status", { statusId }, { signal, timeout: 12_000 })).data,
      update: (response) => {
        setNetworkError("");
        setNow(Date.now());
        applyStatus(response);
      },
      onFailure: (error) => {
        if ([400, 404].includes(error.response?.status)) {
          setWait((previous) => ({ ...previous, state: "invalid" }));
        } else {
          setNetworkError("Holatni tekshirib bo‘lmadi. Aloqa tiklanganda qayta uriniladi.");
        }
      },
      deadline: deadline.current,
      visible: () => document.visibilityState !== "hidden"
    });
    poll.current = tracker;
    const refresh = () => {
      setNow(Date.now());
      void tracker.check();
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("online", refresh);
    return () => {
      tracker.stop();
      poll.current = null;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [sending, state, statusId]);

  async function resend() {
    poll.current?.stop();
    setSending(true);
    setNetworkError("");
    setNotice("");
    try {
      const { data } = await api.post("/auth/registration-resend", { statusId });
      const refreshed = syncRegistrationWait(wait, data);
      deadline.current = refreshed.expiresAt;
      setWait(refreshed);
      setNow(Date.now());
      if (refreshed.state === "pending") setNotice("Yangi tasdiqlash havolasi yuborildi.");
    } catch (error) {
      const retryAfter = Number(error.response?.data?.retryAfterSeconds);
      if (retryAfter > 0) setWait((previous) => ({ ...previous, resendAt: Date.now() + retryAfter * 1000 }));
      if ([400, 404].includes(error.response?.status)) setWait((previous) => ({ ...previous, state: "invalid" }));
      setNetworkError(authRequestMessage(error, "Havolani yuborib bo‘lmadi. Qayta urinib ko‘ring."));
    } finally {
      setSending(false);
    }
  }

  if (state === "verified") return <div className="auth-message"><VerificationSuccess /></div>;
  const expired = state === "expired" || remaining === 0;
  const time = [Math.floor(remaining / 60), remaining % 60].map((part) => String(part).padStart(2, "0")).join(":");

  return (
    <div className="auth-message">
      <div className="welcome-icon"><Mail size={44} aria-hidden="true" /></div>
      <h2>Emailingizni tasdiqlang</h2>
      <p>{wait.maskedEmail}</p>
      {state === "invalid" ? <p role="status">Ro‘yxatdan o‘tish holati yaroqsiz. Yangi havola so‘rang.</p> : (
        <>
          <p role="status">{expired ? "Tasdiqlash havolasining muddati tugadi." : "Email tasdiqlanishi kutilmoqda..."}</p>
          {!expired && <strong role="timer" aria-label="Tasdiqlash uchun qolgan vaqt">{time}</strong>}
          {notice && <p role="status">{notice}</p>}
          {networkError && <p role="alert" className="auth-error">{networkError}</p>}
          {networkError && state === "pending" && <button type="button" className="auth-text-button" onClick={() => poll.current?.check()}>Holatni qayta tekshirish</button>}
          <button className="auth-submit" type="button" disabled={sending || cooldown > 0} onClick={resend}>
            {sending ? "Yuborilmoqda..." : cooldown > 0 ? `Qayta yuborish (${cooldown} soniya)` : "Tasdiqlash havolasini qayta yuborish"}
          </button>
        </>
      )}
      <button type="button" className="auth-text-button" onClick={onCancel}>Emailni o‘zgartirish</button>
      {state === "invalid" && <Link to="/forgot-password?mode=verification">Tasdiqlash havolasini so‘rash</Link>}
      <Link to="/forgot-password">Parolni unutdingizmi?</Link>
    </div>
  );
}
