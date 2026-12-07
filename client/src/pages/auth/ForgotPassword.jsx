import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/api";
import AuthToast from "../../components/auth/AuthToast";

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [toast, setToast] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setToast("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setSubmitted(true);
      setToast(data.message);
    } catch (error) {
      setToast(error.response?.data?.message || "So'rovni bajarib bo'lmadi");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <AuthToast message={toast} type={submitted ? "success" : "error"} onDismiss={() => setToast("")} />
      <section className="auth-card">
        <h1>NewTube <span>AI</span></h1>
        <h2>Parolni tiklash</h2>
        <p>Hisobingiz emailini kiriting. Agar u ro'yxatdan o'tgan bo'lsa, tiklash havolasini yuboramiz.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email@example.com" required />
          </div>
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Yuborilmoqda..." : "Tiklash havolasini yuborish"}</button>
        </form>
        {submitted && <p className="auth-hint">Email kelmasa, spam papkasini ham tekshiring.</p>}
        <p className="auth-switch"><Link to="/login">Kirish sahifasiga qaytish</Link></p>
      </section>
    </main>
  );
}

export default ForgotPassword;
