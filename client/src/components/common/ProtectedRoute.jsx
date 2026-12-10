import { Navigate, Outlet } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { getMe } from "../../redux/slices/authSlice";
import Loader from "./Loader";

function ProtectedRoute({ role }) {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const sessionStatus = useSelector((state) => state.auth.sessionStatus);

  if (sessionStatus === "idle" || sessionStatus === "pending") return <Loader text="Sessiya tekshirilmoqda..." />;
  if (sessionStatus === "failed") {
    return (
      <div className="app-loading" role="alert">
        <p>Server bilan bog‘lanib bo‘lmadi.</p>
        <button className="btn ghost" onClick={() => dispatch(getMe())}>Qayta urinish</button>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;

  return <Outlet key={user.id} />;
}

export default ProtectedRoute;
