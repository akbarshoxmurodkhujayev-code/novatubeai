import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Trash2 } from "lucide-react";
import api from "../../api/api";
import { timeAgo } from "../../utils/format";

export default function Comments({ videoId, onChange }) {
  const me = useSelector((s) => s.auth.user);
  const [list, setList] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    api.get(`/social/videos/${videoId}/comments`)
      .then((r) => alive && setList(r.data.comments))
      .catch(() => alive && setErr("Izohlarni yuklab bo'lmadi"))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [videoId]);

  const submit = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setErr("");
    try {
      const r = await api.post(`/social/videos/${videoId}/comments`, { text: t });
      setList((l) => [r.data.comment, ...l]);
      setText("");
      onChange?.(1);
    } catch (e2) {
      setErr(e2.response?.data?.message || "Yuborib bo'lmadi");
    }
  };

  const remove = async (c) => {
    try {
      await api.delete(`/social/comments/${c.id}`);
      setList((l) => l.filter((x) => x.id !== c.id));
      onChange?.(-1);
    } catch (e2) {
      setErr(e2.response?.data?.message || "O'chirib bo'lmadi");
    }
  };

  return (
    <section className="comments">
      <form onSubmit={submit} className="comment-form">
        {me?.avatar
          ? <img className="avatar comment-avatar" src={me.avatar} alt="" />
          : <span className="avatar">{me?.name?.[0]?.toUpperCase()}</span>}
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Izoh qoldiring..." aria-label="Izoh" />
        <button className="btn" disabled={!text.trim()}>Yuborish</button>
      </form>
      {err && <p className="auth-error">{err}</p>}
      {loading && <p className="muted">Yuklanmoqda...</p>}
      {!loading && list.length === 0 && <p className="muted">Hali izoh yo'q. Birinchi bo'ling!</p>}
      <ul className="comment-list">
        {list.map((c) => (
          <li key={c.id}>
            {c.user.avatar
              ? <img className="avatar comment-avatar" src={c.user.avatar} alt="" />
              : <span className="avatar">{c.user.name[0]?.toUpperCase()}</span>}
            <div>
              <b>{c.user.name}</b> <small>{timeAgo(c.createdAt)}</small>
              <p>{c.text}</p>
            </div>
            {(c.mine || me?.role === "admin") && (
              <button className="icon-btn" onClick={() => remove(c)} aria-label="Izohni o'chirish"><Trash2 size={16} /></button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
