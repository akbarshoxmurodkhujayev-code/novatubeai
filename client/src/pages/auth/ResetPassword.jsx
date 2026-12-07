import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import api from "../../api/api";
import AuthToast from "../../components/auth/AuthToast";

function ResetPassword() {
  const [searchParams] = useSearchParams();
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [toast, setToast] = useState("");
  const token = searchParams.get("token") || "";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setToast("");
    try {
      const { data } = await api.post("/auth/reset-password", { token, password, passwordConfirm });
      setComplete(true);
      setToast(data.message);
    } catch (error) {
      setToast(error.response?.data?.message || "Parolni yangilab bo'lmadi");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <AuthToast message={toast} type={complete ? "success" : "error"} onDismiss={() => setToast("")} />
      <section className="auth-card">
        <h1>NewTube <span>AI</span></h1>
        <h2>Yangi parol o'rnating</h2>
        {!token ? (
          <p className="auth-error">Tiklash havolasi noto'g'ri yoki topilmadi.</p>
        ) : complete ? (
          <p>Parolingiz yangilandi. Endi yangi parol bilan hisobingizga kirishingiz mumkin.</p>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-field">
              <label htmlFor="password">Yangi parol</label>
              <div className="auth-input-wrap">
                <input id="password" type={showPasswords ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
                <button className="auth-eye" type="button" aria-label={showPasswords ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShowPasswords((shown) => !shown)}>{showPasswords ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
              <small className="auth-hint">Kamida 8 belgi; kichik/katta harf, raqam yoki maxsus belgidan kamida 3 turini ishlating.</small>
            </div>
            <div className="auth-field">
              <label htmlFor="passwordConfirm">Parolni takrorlang</label>
              <input id="passwordConfirm" type={showPasswords ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} required />
            </div>
            <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Saqlanmoqda..." : "Parolni yangilash"}</button>
          </form>
        )}
        {complete && <p className="auth-switch"><Link to="/login">Kirish sahifasiga o'tish</Link></p>}
      </section>
    </main>
  );
}

export default ResetPassword;
