import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { VerificationSuccess } from "../../components/auth/VerificationWaiting";
import api from "../../api/api";
import { authRequestMessage, currentPasswordError } from "../../components/auth/authFormValidation";

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState("idle");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const token = searchParams.get("token") || "";

  const verify = async (event) => {
    event.preventDefault();
    if (!token || status === "loading") return;
    const fieldError = currentPasswordError(password);
    if (fieldError) {
      setMessage(fieldError);
      return;
    }
    setStatus("loading");
    setMessage("");
    try {
      await api.post("/auth/verify-email", { token, password });
      setPassword("");
      setStatus("success");
    } catch (error) {
      setMessage(authRequestMessage(error, "Tasdiqlash so‘rovi bajarilmadi. Qayta urinib ko‘ring."));
      setStatus("error");
    }
  };

  return (
    <main className="auth-page">
      <motion.section className="auth-card auth-message" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35 }}>
        <h1>NewTube <span>AI</span></h1>
        {status === "success" ? (
          <VerificationSuccess />
        ) : (
          <>
            <h2>Emailni tasdiqlang</h2>
            {token ? (
              <form className="auth-form" onSubmit={verify} noValidate>
                <div className="auth-field">
                  <label htmlFor="verification-password">Ro‘yxatdan o‘tishda tanlangan parol</label>
                  <input id="verification-password" type="password" autoComplete="current-password" maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
                </div>
                {message && <p className="auth-error" role="alert">{message}</p>}
                <button type="submit" className="auth-submit" disabled={status === "loading"}>{status === "loading" ? "Tekshirilmoqda…" : "Emailni tasdiqlash"}</button>
              </form>
            ) : <p className="auth-error" role="alert">Tasdiqlash havolasi topilmadi.</p>}
            <p className="auth-switch"><Link to="/forgot-password?mode=verification">Yangi tasdiqlash havolasi</Link></p>
            <p className="auth-switch"><Link to="/forgot-password">Parolni unutdingizmi?</Link></p>
          </>
        )}
      </motion.section>
    </main>
  );
}

export default VerifyEmail;
