import { useEffect, useState } from "react";
import api from "../../api/api";
import { timeAgo } from "../../utils/format";

export default function YouTubeComments({ videoId }) {
  const [result, setResult] = useState({ videoId: "", comments: [], error: "" });

  useEffect(() => {
    let active = true;
    api.get(`/yt/video/${videoId}/comments`)
      .then(({ data }) => {
        if (active) setResult({ videoId, comments: data.comments || [], error: "" });
      })
      .catch((e) => {
        if (active) setResult({
          videoId,
          comments: [],
          error: e.response?.data?.message || "YouTube izohlarini yuklab bo'lmadi."
        });
      });

    return () => { active = false; };
  }, [videoId]);

  const current = result.videoId === videoId;
  const comments = current ? result.comments : [];
  const error = current ? result.error : "";
  const loading = !current;

  return (
    <section className="youtube-comments" aria-label="YouTube izohlari">
      <h4>YouTube izohlari</h4>
      {loading && <p className="muted">YouTube izohlari yuklanmoqda...</p>}
      {error && <p className="action-error" role="status">{error}</p>}
      {!loading && !error && comments.length === 0 && <p className="muted">Hozircha YouTube izohlari yo'q.</p>}
      <ul className="comment-list">
        {comments.map((comment) => (
          <li key={comment.id}>
            {comment.avatar
              ? <img className="avatar comment-avatar" src={comment.avatar} alt="" loading="lazy" />
              : <span className="avatar">{comment.author[0]?.toUpperCase()}</span>}
            <div>
              <b>{comment.author}</b>
              {comment.publishedAt && <small>{timeAgo(comment.publishedAt)}</small>}
              <p>{comment.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
