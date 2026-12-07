import useAdminList from "../../hooks/useAdminList";
import api from "../../api/api";
import { timeAgo } from "../../utils/format";

export default function AdminComments() {
  const { items: list, setItems: setList, error: err, setError: setErr, loading, cursor, load } =
    useAdminList("/admin/comments", "comments");

  const remove = async (c) => {
    if (!window.confirm("Izoh o'chirilsinmi?")) return;
    try {
      await api.delete(`/admin/comments/${c.id}`);
      setList((l) => l.filter((x) => x.id !== c.id));
    } catch (e) { setErr(e.response?.data?.message || "O'chirib bo'lmadi"); }
  };

  return (
    <>
      {err && <p className="auth-error">{err}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Foydalanuvchi</th><th>Izoh</th><th>Video</th><th>Vaqt</th><th></th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td>{c.user?.email || "o'chirilgan"}</td>
                <td>{c.text}</td>
                <td><a href={`/watch/${c.videoId}`} target="_blank" rel="noreferrer">ochish</a></td>
                <td>{timeAgo(c.createdAt)}</td>
                <td className="actions"><button className="danger" onClick={() => remove(c)}>O'chirish</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="muted pad" role="status">Yuklanmoqda…</p>}
        {list.length === 0 && !err && !loading && <p className="muted pad">Hali izoh yo'q.</p>}
      </div>
      {cursor && <button className="btn ghost" type="button" onClick={() => load(cursor)} disabled={loading}>Yana yuklash</button>}
    </>
  );
}
