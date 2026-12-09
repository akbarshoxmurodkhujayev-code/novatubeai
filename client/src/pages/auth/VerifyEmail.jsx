import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { useDispatch } from "react-redux";
import api from "../../api/api";
import { getMe } from "../../redux/slices/authSlice";
import { authRequestMessage, currentPasswordError } from "../../components/auth/authFormValidation";

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const [status, setStatus] = useState("idle");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [hasSession, setHasSession] = useState(false);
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
      const { data } = await api.post("/auth/verify-email", { token, password });
      const result = await dispatch(getMe({ refresh: true }));
      setHasSession(Boolean(data.user?.id && getMe.fulfilled.match(result) && result.payload?.id === data.user.id));
      setPassword("");
      setMessage(data.message);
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
          <>
            <motion.div className="welcome-icon" initial={{ scale: 0.4, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 12 }}><CheckCircle2 size={54} /></motion.div>
            <h2>Xush kelibsiz!</h2>
            <p>{message}. Hisobingiz tasdiqlandi.</p>
            <Link className="auth-submit auth-submit-link" to={hasSession ? "/" : "/login"}>
              {hasSession ? "NewTube’ga o‘tish" : "Kirish sahifasiga o‘tish"}
            </Link>
          </>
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
