import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { useDispatch } from "react-redux";
import api from "../../api/api";
import { getMe } from "../../redux/slices/authSlice";

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [hasSession, setHasSession] = useState(false);
  const started = useRef(false);
  const token = searchParams.get("token") || "";

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) return;
    api.post("/auth/verify-email", { token })
      .then(async ({ data }) => {
        const result = await dispatch(getMe({ refresh: true }));
        setHasSession(getMe.fulfilled.match(result) && result.payload?.id === data.user?.id);
        setMessage(data.message);
        setStatus("success");
      })
      .catch((error) => {
        setMessage(error.response?.data?.message || "Emailni tasdiqlab bo'lmadi.");
        setStatus("error");
      });
  }, [dispatch, token]);
  const displayStatus = token ? status : "error";
  const displayMessage = token ? message : "Tasdiqlash havolasi topilmadi.";

  return (
    <main className="auth-page">
      <motion.section className="auth-card auth-message" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35 }}>
        <h1>NewTube <span>AI</span></h1>
        {displayStatus === "loading" && <><h2>Email tekshirilmoqda</h2><p className="auth-hint">Biroz kuting...</p></>}
        {displayStatus === "success" && (
          <>
            <motion.div className="welcome-icon" initial={{ scale: 0.4, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 12 }}><CheckCircle2 size={54} /></motion.div>
            <h2>Xush kelibsiz!</h2>
            <p>{displayMessage}. Hisobingiz tasdiqlandi.</p>
            <Link className="auth-submit auth-submit-link" to={hasSession ? "/" : "/login"}>
              {hasSession ? "NewTube’ga o‘tish" : "Kirish sahifasiga o‘tish"}
            </Link>
          </>
        )}
        {displayStatus === "error" && (
          <>
            <h2>Tasdiqlash amalga oshmadi</h2>
            <p className="auth-error" role="alert">{displayMessage}</p>
            <Link className="auth-submit auth-submit-link" to="/login">Kirish sahifasiga o'tish</Link>
          </>
        )}
      </motion.section>
    </main>
  );
}

export default VerifyEmail;
