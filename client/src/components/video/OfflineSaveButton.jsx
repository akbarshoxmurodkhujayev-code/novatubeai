import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useSelector } from "react-redux";
import { isVideoSaved, toggleSavedVideo } from "../../utils/savedVideos";

export default function OfflineSaveButton({ video, onSaved, compact = false, rail = false }) {
  const userId = useSelector((state) => state.auth.user?.id);
  const [saved, setSaved] = useState(() => isVideoSaved(video?.id, userId));
  const [error, setError] = useState("");

  useEffect(() => {
    const refreshSaved = () => setSaved(isVideoSaved(video?.id, userId));
    refreshSaved();
    window.addEventListener("newtube:saved-videos-updated", refreshSaved);
    window.addEventListener("storage", refreshSaved);
    return () => {
      window.removeEventListener("newtube:saved-videos-updated", refreshSaved);
      window.removeEventListener("storage", refreshSaved);
    };
  }, [video?.id, userId]);

  const toggleSaved = () => {
    setError("");
    const updatedState = toggleSavedVideo(video, userId);
    if (updatedState === null) {
      setError("Videoni saqlab bo'lmadi.");
      return;
    }
    setSaved(updatedState);
    onSaved?.(updatedState);
  };

  return (
    <span className="offline-save-control">
      <button
        type="button"
        className={`${rail ? "rail-btn" : "pill"} offline-save-button ${compact ? "small" : ""}`}
        onClick={toggleSaved}
        title={saved ? "Saqlanganlardan olib tashlash" : "Saqlanganlarga qo'shish"}
        aria-label={saved ? "Saqlanganlardan olib tashlash" : "Saqlanganlarga qo'shish"}
        aria-pressed={saved}
      >
        {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
      </button>
      {error && <span className="action-error" role="alert">{error}</span>}
    </span>
  );
}
