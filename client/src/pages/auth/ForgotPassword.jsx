import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../api/api";
import AuthToast from "../../components/auth/AuthToast";
import { authRequestMessage, emailValidationError } from "../../components/auth/authFormValidation";

function ForgotPassword() {
  const [params] = useSearchParams();
  const verification = params.get("mode") === "verification";
  const [email, setEmail] = useState(() => params.get("email") || "");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [toast, setToast] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    const fieldError = emailValidationError(email);
    setSubmitted(false);
    setToast(fieldError);
    if (fieldError) return;
    setLoading(true);
    try {
      const { data } = await api.post(verification ? "/auth/resend-verification" : "/auth/forgot-password", { email: email.trim() });
      setSubmitted(true);
      setToast(data.message);
    } catch (error) {
      setToast(authRequestMessage(error, "Havola so‘rovi bajarilmadi. Qayta urinib ko‘ring."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <AuthToast message={toast} type={submitted ? "success" : "error"} onDismiss={() => setToast("")} />
      <section className="auth-card">
        <h1>NewTube <span>AI</span></h1>
        <h2>{verification ? "Tasdiqlash havolasini qayta yuborish" : "Parolni tiklash"}</h2>
        <p>{verification
          ? "Hisobingiz emailini kiriting. Tasdiqlash kutilayotgan bo‘lsa, yangi havola yuboriladi."
          : "Hisobingiz emailini kiriting. Yangi parolni emaildagi havola orqali o‘rnatasiz."}</p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email@example.com" required />
          </div>
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Yuborilmoqda..." : verification ? "Tasdiqlash havolasini yuborish" : "Tiklash havolasini yuborish"}</button>
        </form>
        {submitted && <p className="auth-hint">Email kelmasa, spam papkasini ham tekshiring.</p>}
        <p className="auth-switch"><Link to="/login">Kirish sahifasiga qaytish</Link></p>
      </section>
    </main>
  );
}

export default ForgotPassword;
