import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import api from "../../api/api";
import { getMe } from "../../redux/slices/authSlice";
import { useDispatch } from "react-redux";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton";
import AuthToast from "../../components/auth/AuthToast";
import { authRequestMessage, emailValidationError, newPasswordError, passwordMismatch, passwordRequirements } from "../../components/auth/authFormValidation";

function Register() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({
    name: "",
    email: searchParams.get("email") || "",
    password: "",
    confirmPassword: ""
  });
  const confirmationMismatch = form.confirmPassword.length > 0 && form.password !== form.confirmPassword;
  const [step, setStep] = useState("register");
  const [recoveryRequired, setRecoveryRequired] = useState(false);
  const recoveryEmail = encodeURIComponent(form.email.trim());
  const [loading, setLoading] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [toast, setToast] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID));

  const handleGoogleError = useCallback((message) => setToast(message), []);
  const handleGoogleCredential = useCallback(async (credential) => {
    setLoading(true);
    try {
      await api.post("/auth/google", { credential });
      const result = await dispatch(getMe({ refresh: true }));
      if (!getMe.fulfilled.match(result) || !result.payload) {
        setToast("Sessiya ochilmadi. Brauzer cookie sozlamalarini tekshiring.");
        return;
      }
      navigate("/");
    } catch (error) {
      setToast(error.response?.data?.message || "Google orqali kirib bo'lmadi");
    } finally {
      setLoading(false);
    }
  }, [dispatch, navigate]);

  useEffect(() => {
    if (retryAfter <= 0) return undefined;
    const timer = window.setInterval(() => setRetryAfter((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [retryAfter]);

  useEffect(() => {
    let active = true;
    if (googleEnabled) return undefined;
    api.get("/auth/config")
      .then(({ data }) => {
        if (active) setGoogleEnabled(Boolean(data.googleClientId));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [googleEnabled]);

  const handleChange = (event) => {
    if (event.target.name === "email") setRecoveryRequired(false);
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const fieldError = name.length < 2 || name.length > 50
      ? "Ism 2–50 belgi orasida bo‘lsin."
      : emailValidationError(form.email) || newPasswordError(form.password);
    if (fieldError || form.password !== form.confirmPassword) {
      setToast(fieldError || passwordMismatch);
      return;
    }
    if (!acceptedTerms) {
      setToast("Davom etish uchun shartlarga rozilik bering.");
      return;
    }
    setLoading(true);
    setToast("");
    try {
      await api.post("/auth/register", {
        name,
        email: form.email.trim(),
        password: form.password,
        passwordConfirm: form.confirmPassword
      });
      setStep("sent");
      setRetryAfter(60);
    } catch (error) {
      setRecoveryRequired(error.response?.data?.code === "registration_recovery_required");
      setToast(authRequestMessage(error, "Hisob yaratish so‘rovi bajarilmadi. Birozdan keyin qayta urinib ko‘ring."));
      if (error.response?.status === 429 && error.response?.data?.retryAfterSeconds) {
        setRetryAfter(error.response.data.retryAfterSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setLoading(true);
    try {
      await api.post("/auth/resend-verification", { email: form.email.trim() });
      setToast("Yangi tasdiqlash havolasi emailingizga yuborildi.");
      setRetryAfter(60);
    } catch (error) {
      setToast(authRequestMessage(error, "Tasdiqlash havolasini yuborib bo‘lmadi. Qayta urinib ko‘ring."));
      if (error.response?.status === 429 && error.response?.data?.retryAfterSeconds) {
        setRetryAfter(error.response.data.retryAfterSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page auth-login-page auth-register-page">
      <AuthToast message={toast} type={toast.includes("yuborildi") ? "success" : "error"} onDismiss={() => setToast("")} />
      <section className="auth-card">
        {step === "register" ? (
          <>
            <h1>NewTube <span>AI</span></h1>
            <h2>Hisob yaratish</h2>
            <p>Email orqali tez ro'yxatdan o'ting.</p>
            {googleEnabled && <GoogleSignInButton onCredential={handleGoogleCredential} onError={handleGoogleError} />}
            {googleEnabled && <div className="auth-divider"><span>YOKI EMAIL ORQALI</span></div>}
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <div className="auth-field">
                <label htmlFor="name">Ism yoki taxallus</label>
                <div className="auth-decorated-input">
                  <UserRound size={18} aria-hidden="true" />
                  <input id="name" name="name" autoComplete="nickname" placeholder="Masalan, Ali" value={form.name} onChange={handleChange} minLength={2} maxLength={50} required />
                </div>
              </div>
              <div className="auth-field">
                <label htmlFor="email">Email manzil</label>
                <div className="auth-decorated-input">
                  <Mail size={18} aria-hidden="true" />
                  <input id="email" type="email" name="email" autoComplete="email" maxLength={320} placeholder="email@example.com" value={form.email} onChange={handleChange} required />
                </div>
              </div>
              <div className="auth-field">
                <label htmlFor="password">Parol</label>
                <div className="auth-input-wrap">
                  <LockKeyhole className="auth-field-icon" size={18} aria-hidden="true" />
                  <input id="password" aria-describedby="register-password-hint" type={showPassword ? "text" : "password"} name="password" autoComplete="new-password" placeholder="Kamida 8 belgi" value={form.password} onChange={handleChange} minLength={8} maxLength={72} required />
                  <button className="auth-eye" type="button" aria-label={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
                <small id="register-password-hint" className="auth-hint">{passwordRequirements}</small>
              </div>
              <div className="auth-field">
                <label htmlFor="confirmPassword">Parolni takrorlang</label>
                <div className="auth-input-wrap">
                  <LockKeyhole className="auth-field-icon" size={18} aria-hidden="true" />
                  <input id="confirmPassword" aria-invalid={confirmationMismatch} aria-describedby="register-confirmation-hint" type={showConfirmPassword ? "text" : "password"} name="confirmPassword" autoComplete="new-password" placeholder="Parolni qayta kiriting" value={form.confirmPassword} onChange={handleChange} minLength={8} maxLength={72} required />
                  <button className="auth-eye" type="button" aria-label={showConfirmPassword ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShowConfirmPassword((shown) => !shown)}>{showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
                <small id="register-confirmation-hint" className={confirmationMismatch ? "auth-hint auth-error" : "auth-hint"} aria-live="polite">
                  {confirmationMismatch ? passwordMismatch : form.confirmPassword ? "Parollar mos." : ""}
                </small>
              </div>
              <label className="auth-consent">
                <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} />
                <span><Link to="/terms" target="_blank" rel="noreferrer">Foydalanish shartlari</Link> va <Link to="/privacy" target="_blank" rel="noreferrer">Maxfiylik siyosati</Link>ga roziman</span>
              </label>
              <button className="auth-submit" type="submit" disabled={loading || retryAfter > 0}>
                {loading ? "Hisob yaratilmoqda..." : retryAfter > 0 ? `Qayta urinish (${retryAfter}s)` : "Ro'yxatdan o'tish"}
              </button>
            </form>
            {recoveryRequired && (
              <>
                <p className="auth-switch"><Link to={`/forgot-password?mode=verification&email=${recoveryEmail}`}>Tasdiqlash havolasini qayta yuborish</Link></p>
                <p className="auth-switch"><Link to={`/forgot-password?email=${recoveryEmail}`}>Email orqali yangi parol o‘rnatish</Link></p>
              </>
            )}
            <p className="auth-switch">Hisobingiz bormi? <Link to="/login">Kirish</Link></p>
          </>
        ) : (
          <div className="auth-message">
            <h2>Emailni tasdiqlang</h2>
            <p><b>{form.email}</b> manziliga bir martalik tasdiqlash havolasi yuborildi. Emaildagi tugmani 30 daqiqa ichida bosing.</p>
            <button type="button" className="auth-submit" disabled={loading || retryAfter > 0} onClick={resend}>
              {retryAfter > 0 ? `Qayta yuborish (${retryAfter}s)` : "Havolani qayta yuborish"}
            </button>
            <button type="button" className="auth-text-button" onClick={() => setStep("register")}>Email yoki ma'lumotlarni o'zgartirish</button>
            <p className="auth-switch"><Link to={`/forgot-password?email=${recoveryEmail}`}>Parolni unutdingizmi?</Link></p>
            <p className="auth-switch">Emailni tasdiqlagach, <Link to="/login">hisobingizga kiring</Link>.</p>
          </div>
        )}
      </section>
    </main>
  );
}

export default Register;
