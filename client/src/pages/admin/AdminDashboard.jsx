import { useEffect, useState } from "react";
import api from "../../api/api";

export default function AdminDashboard() {
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/admin/stats").then((r) => setS(r.data.stats)).catch((e) => setErr(e.response?.data?.message || "Yuklab bo'lmadi"));
  }, []);

  if (err) return <p className="auth-error">{err}</p>;
  if (!s) return <p className="muted">Yuklanmoqda...</p>;

  const cards = [["Foydalanuvchilar", s.users], ["Bloklangan", s.blocked], ["Izohlar", s.comments], ["Like'lar", s.likes], ["Obunalar", s.subscriptions]];

  return (
    <>
      <div className="stat-grid">
        {cards.map(([label, value]) => <div className="stat" key={label}><span>{label}</span><b>{value}</b></div>)}
      </div>
      <section className="panel wide-panel">
        <h3>So'nggi foydalanuvchilar</h3>
        <ul className="plain">
          {s.latest.map((u) => <li key={u._id}><b>{u.name}</b><span>{u.email}</span></li>)}
        </ul>
      </section>
    </>
  );
}
