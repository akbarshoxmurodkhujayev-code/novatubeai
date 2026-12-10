import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import { accountChangeKey } from "./api/accountScope";
import { getMe } from "./redux/slices/authSlice";
import ProtectedRoute from "./components/common/ProtectedRoute";
import Loader from "./components/common/Loader";

const Layout = lazy(() => import("./components/layout/Layout"));
const Login = lazy(() => import("./pages/auth/Login"));
const Register = lazy(() => import("./pages/auth/Register"));
const VerifyEmail = lazy(() => import("./pages/auth/VerifyEmail"));
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
const LegalPage = lazy(() => import("./pages/auth/LegalPage"));
const Home = lazy(() => import("./pages/home/Home"));
const Shorts = lazy(() => import("./pages/shorts/Shorts"));
const Watch = lazy(() => import("./pages/watch/Watch"));
const Search = lazy(() => import("./pages/search/Search"));
const AI = lazy(() => import("./pages/ai/AI"));
const Subscriptions = lazy(() => import("./pages/subscriptions/Subscriptions"));
const Library = lazy(() => import("./pages/library/Library"));
const Channel = lazy(() => import("./pages/channel/Channel"));
const Profile = lazy(() => import("./pages/profile/Profile"));
const Admin = lazy(() => import("./pages/admin/Admin"));

import "./App.css";

function App() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);

  useEffect(() => {
    let request = dispatch(getMe({ refresh: true }));
    function refresh(event) {
      if (event.key !== accountChangeKey) return;
      request.abort();
      request = dispatch(getMe({ refresh: true }));
    }
    window.addEventListener("storage", refresh);
    return () => {
      request.abort();
      window.removeEventListener("storage", refresh);
    };
  }, [dispatch]);


  return (
    <Suspense fallback={<Loader text="Sahifa yuklanmoqda..." />}>
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={user ? <Navigate to="/" replace /> : <ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/terms" element={<LegalPage />} />
      <Route path="/privacy" element={<LegalPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/shorts" element={<Shorts />} />
          <Route path="/watch/:id" element={<Watch />} />
          <Route path="/search" element={<Search />} />
          <Route path="/ai" element={<AI />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/library" element={<Library />} />
          <Route path="/channel/:id" element={<Channel />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="admin" />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<Admin />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}

export default App;
