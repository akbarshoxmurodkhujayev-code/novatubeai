import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import api from "../../api/api";
import AuthToast from "../../components/auth/AuthToast";
import { authRequestMessage, newPasswordError, passwordMismatch, passwordRequirements } from "../../components/auth/authFormValidation";

function ResetPassword() {
  const [searchParams] = useSearchParams();
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [toast, setToast] = useState("");
  const token = searchParams.get("token") || "";
  const confirmationMismatch = passwordConfirm.length > 0 && password !== passwordConfirm;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const fieldError = newPasswordError(password);
    if (fieldError || password !== passwordConfirm) {
      setToast(fieldError || passwordMismatch);
      return;
    }
    setLoading(true);
    setToast("");
    try {
      const { data } = await api.post("/auth/reset-password", { token, password, passwordConfirm });
      setComplete(true);
      setToast(data.message);
    } catch (error) {
      setToast(authRequestMessage(error, "Parolni yangilash so‘rovi bajarilmadi. Qayta urinib ko‘ring."));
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
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="password">Yangi parol</label>
              <div className="auth-input-wrap">
                <input id="password" aria-describedby="reset-password-hint" type={showPasswords ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
                <button className="auth-eye" type="button" aria-label={showPasswords ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShowPasswords((shown) => !shown)}>{showPasswords ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
              <small id="reset-password-hint" className="auth-hint">{passwordRequirements}</small>
            </div>
            <div className="auth-field">
              <label htmlFor="passwordConfirm">Parolni takrorlang</label>
              <input id="passwordConfirm" aria-invalid={confirmationMismatch} aria-describedby="reset-confirmation-hint" type={showPasswords ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={72} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} required />
              <small id="reset-confirmation-hint" className={confirmationMismatch ? "auth-hint auth-error" : "auth-hint"} aria-live="polite">
                {confirmationMismatch ? passwordMismatch : passwordConfirm ? "Parollar mos." : ""}
              </small>
            </div>
            <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Saqlanmoqda..." : "Parolni yangilash"}</button>
          </form>
        )}
        {!complete && <p className="auth-switch"><Link to="/forgot-password">Yangi tiklash havolasini so‘rash</Link></p>}
        {complete && <p className="auth-switch"><Link to="/login">Kirish sahifasiga o'tish</Link></p>}
      </section>
    </main>
  );
}

export default ResetPassword;
