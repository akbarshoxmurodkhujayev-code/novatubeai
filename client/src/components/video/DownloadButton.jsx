import { useEffect, useState } from "react";
import { Check, Download } from "lucide-react";
import { useSelector } from "react-redux";
import { isInDownloadList, toggleDownloadListItem } from "../../utils/downloadList";

export default function DownloadButton({ video, compact = false, rail = false }) {
  const userId = useSelector((state) => state.auth.user?.id);
  const [added, setAdded] = useState(() => isInDownloadList(video?.id, userId));
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = () => setAdded(isInDownloadList(video?.id, userId));
    refresh();
    window.addEventListener("newtube:download-list-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("newtube:download-list-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [video?.id, userId]);

  const toggle = () => {
    setError("");
    const nextAdded = toggleDownloadListItem(video, userId);
    if (nextAdded === null) {
      setError("Videoni ro'yxatga saqlab bo'lmadi.");
      return;
    }
    setAdded(nextAdded);
  };

  const label = added
    ? "Yuklab olishlar ro'yxatidan olib tashlash"
    : "Yuklab olishlar ro'yxatiga qo'shish";

  return (
    <span className="offline-save-control">
      <button
        type="button"
        className={`${rail ? "rail-btn" : "pill"} download-list-button ${compact ? "small" : ""}`}
        onClick={toggle}
        title={`${label}. Hozircha video fayli yuklanmaydi.`}
        aria-label={label}
        aria-pressed={added}
      >
        {added ? <Check size={18} /> : <Download size={18} />}
      </button>
      {error && <span className="action-error" role="alert">{error}</span>}
    </span>
  );
}
