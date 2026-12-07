import { useState } from "react";
import useAdminList from "../../hooks/useAdminList";
import { useSelector } from "react-redux";
import api from "../../api/api";

const msg = (e, d) => e.response?.data?.message || d;

export default function AdminUsers() {
  const me = useSelector((s) => s.auth.user);
  const [q, setQ] = useState("");
  const { items: users, setItems: setUsers, error: err, setError: setErr, loading, cursor, load } =
    useAdminList("/admin/users", "users", q.trim());

  const patch = async (u, data) => {
    setErr("");
    try {
      const r = await api.patch(`/admin/users/${u._id}`, data);
      setUsers((list) => list.map((x) => (x._id === u._id ? r.data.user : x)));
    } catch (e) { setErr(msg(e, "Saqlab bo'lmadi")); }
  };

  const remove = async (u) => {
    if (!window.confirm(`${u.email} o'chirilsinmi?`)) return;
    setErr("");
    try {
      await api.delete(`/admin/users/${u._id}`);
      setUsers((list) => list.filter((x) => x._id !== u._id));
    } catch (e) { setErr(msg(e, "O'chirib bo'lmadi")); }
  };

  return (
    <>
      <form className="search wide" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <input maxLength={100} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ism yoki email bo‘yicha qidiring" placeholder="Ism yoki email bo'yicha qidiring" />
        <button>Qidirish</button>
      </form>
      {err && <p className="auth-error">{err}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Ism</th><th>Email</th><th>Rol</th><th>Holat</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => {
              const self = u._id === me?.id;
              return (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.isActive ? "faol" : "bloklangan"}</td>
                  <td className="actions">
                    {self ? <span className="muted">siz</span> : (
                      <>
                        <button onClick={() => patch(u, { isActive: !u.isActive })}>{u.isActive ? "Bloklash" : "Ochish"}</button>
                        <button onClick={() => patch(u, { role: u.role === "admin" ? "user" : "admin" })}>{u.role === "admin" ? "Admin'dan olish" : "Admin qilish"}</button>
                        <button className="danger" onClick={() => remove(u)}>O'chirish</button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && <p className="muted pad" role="status">Yuklanmoqda…</p>}
        {users.length === 0 && !loading && !err && <p className="muted pad">Foydalanuvchi topilmadi.</p>}
      </div>
      {cursor && <button className="btn ghost" type="button" onClick={() => load(cursor)} disabled={loading}>Yana yuklash</button>}
    </>
  );
}
