import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import api from "../../api/api";
import { getMe, loginUser, clearError } from "../../redux/slices/authSlice";
import GoogleSignInButton from "../../components/auth/GoogleSignInButton";
import AuthToast from "../../components/auth/AuthToast";
import { currentPasswordError, emailValidationError } from "../../components/auth/authFormValidation";

function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error } = useSelector((state) => state.auth);
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [toast, setToast] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID));

  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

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

  const handleGoogleError = useCallback((message) => setToast(message), []);
  const handleGoogleCredential = useCallback(async (credential) => {
    setGoogleLoading(true);
    try {
      await api.post("/auth/google", { credential });
      const result = await dispatch(getMe({ refresh: true, announce: true }));
      if (!getMe.fulfilled.match(result) || !result.payload) {
        setToast("Sessiya saqlanmadi. Sahifani yangilab, qayta kiring.");
        return;
      }
      navigate("/");
    } catch (requestError) {
      setToast(requestError.response?.data?.message || "Google orqali kirib bo'lmadi");
    } finally {
      setGoogleLoading(false);
    }
  }, [dispatch, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    dispatch(clearError());
    const fieldError = emailValidationError(form.email) || currentPasswordError(form.password);
    setToast(fieldError);
    if (fieldError) return;
    const result = await dispatch(loginUser({ ...form, email: form.email.trim() }));
    if (loginUser.fulfilled.match(result)) {
      navigate("/");
    }
  };

  return (
    <main className="auth-page auth-login-page">
      <AuthToast message={toast || error} onDismiss={() => { setToast(""); dispatch(clearError()); }} />
      <section className="auth-card">
        <h1>NewTube <span>AI</span></h1>
        <h2>Xush kelibsiz!</h2>
        <p>Sevimli videolaringiz va AI yordamchingiz sizni kutmoqda.</p>
        {googleEnabled && <GoogleSignInButton onCredential={handleGoogleCredential} onError={handleGoogleError} />}
        {googleEnabled && <div className="auth-divider"><span>YOKI EMAIL ORQALI</span></div>}
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="email">Email manzil</label>
            <div className="auth-decorated-input">
              <Mail size={18} aria-hidden="true" />
              <input id="email" type="email" name="email" autoComplete="email" maxLength={320} placeholder="email@example.com" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} required />
            </div>
          </div>
          <div className="auth-field">
            <label htmlFor="password">Parol</label>
            <div className="auth-input-wrap">
              <LockKeyhole className="auth-field-icon" size={18} aria-hidden="true" />
              <input id="password" type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" maxLength={72} placeholder="Parolingiz" value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} required />
              <button className="auth-eye" type="button" aria-label={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>
          <Link className="auth-forgot" to={`/forgot-password?email=${encodeURIComponent(form.email.trim())}`}>Parolni unutdingizmi?</Link>
          <Link className="auth-forgot" to={`/forgot-password?mode=verification&email=${encodeURIComponent(form.email.trim())}`}>Tasdiqlash havolasini qayta yuborish</Link>
          <button className="auth-submit" type="submit" disabled={loading || googleLoading}>
            {loading ? "Kirilmoqda..." : "Kirish"}
          </button>
        </form>
        <p className="auth-switch">Hisobingiz yo'qmi? <Link to={form.email ? `/register?email=${encodeURIComponent(form.email)}` : "/register"}>Ro'yxatdan o'tish</Link></p>
      </section>
    </main>
  );
}

export default Login;
