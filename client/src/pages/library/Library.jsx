import { useEffect, useState } from "react";
import { Bookmark, Clock3, Download, Trash2 } from "lucide-react";
import { useSelector } from "react-redux";
import VideoCard from "../../components/video/VideoCard";
import {
  clearDownloadList,
  downloadListChangeEvent,
  getDownloadList,
  removeDownloadListItem
} from "../../utils/downloadList";
import {
  clearSavedVideos,
  getSavedVideos,
  removeSavedVideo,
  savedVideosChangeEvent
} from "../../utils/savedVideos";
import {
  clearWatchHistory,
  getWatchHistory,
  removeWatchHistoryItem,
  watchHistoryChangeEvent
} from "../../utils/watchHistory";

export default function Library() {
  const userId = useSelector((state) => state.auth.user?.id);
  const [tab, setTab] = useState("history");
  const [history, setHistory] = useState(() => getWatchHistory(userId));
  const [savedVideos, setSavedVideos] = useState(() => getSavedVideos(userId));
  const [downloadList, setDownloadList] = useState(() => getDownloadList(userId));

  useEffect(() => {
    const refreshHistory = () => setHistory(getWatchHistory(userId));
    const refreshSaved = () => setSavedVideos(getSavedVideos(userId));
    const refreshDownloadList = () => setDownloadList(getDownloadList(userId));
    window.addEventListener(watchHistoryChangeEvent, refreshHistory);
    window.addEventListener(savedVideosChangeEvent, refreshSaved);
    window.addEventListener(downloadListChangeEvent, refreshDownloadList);
    window.addEventListener("storage", refreshHistory);
    window.addEventListener("storage", refreshSaved);
    window.addEventListener("storage", refreshDownloadList);
    const expiryTimer = window.setInterval(refreshHistory, 60_000);
    return () => {
      window.clearInterval(expiryTimer);
      window.removeEventListener(watchHistoryChangeEvent, refreshHistory);
      window.removeEventListener(savedVideosChangeEvent, refreshSaved);
      window.removeEventListener(downloadListChangeEvent, refreshDownloadList);
      window.removeEventListener("storage", refreshHistory);
      window.removeEventListener("storage", refreshSaved);
      window.removeEventListener("storage", refreshDownloadList);
    };
  }, [userId]);

  return (
    <section className="library-page">
      <header className="library-header">
        <div>
          <h1>Kutubxona</h1>
          <p className="muted">Ko‘rilgan videolar tarixi va keyinroq ko‘rish uchun saqlangan videolar.</p>
        </div>
        <div className="library-tabs" role="tablist" aria-label="Video kutubxonasi">
          <button type="button" className={tab === "history" ? "on" : ""} onClick={() => setTab("history")} role="tab" aria-selected={tab === "history"}>
            <Clock3 size={17} /> Oxirgi 24 soat ({history.length})
          </button>
          <button type="button" className={tab === "saved" ? "on" : ""} onClick={() => setTab("saved")} role="tab" aria-selected={tab === "saved"}>
            <Bookmark size={17} /> Saqlanganlar ({savedVideos.length})
          </button>
          <button type="button" className={tab === "downloads" ? "on" : ""} onClick={() => setTab("downloads")} role="tab" aria-selected={tab === "downloads"}>
            <Download size={17} /> Yuklab olishlar ({downloadList.length})
          </button>
        </div>
      </header>

      {tab === "history" && (
        <>
          {history.length > 0 && <button className="btn ghost library-clear" onClick={() => { clearWatchHistory(userId); setHistory([]); }}>Tarixni tozalash</button>}
          {history.length === 0
            ? <p className="nova-empty">Oxirgi 24 soatda ko‘rilgan videolar yo‘q.</p>
            : <div className="grid library-grid">
              {history.map((video) => (
                <div className="library-history-item" key={video.id}>
                  <VideoCard v={video} />
                  <div className="library-history-footer">
                    <span className="muted">Ko‘rilgan: {new Intl.DateTimeFormat("uz-UZ", { hour: "2-digit", minute: "2-digit" }).format(video.viewedAt)}</span>
                    <button className="icon-btn" type="button" aria-label="Tarixdan olib tashlash" title="Tarixdan olib tashlash" onClick={() => {
                      removeWatchHistoryItem(video.id, userId);
                      setHistory((items) => items.filter((item) => item.id !== video.id));
                    }}><Trash2 size={17} /></button>
                  </div>
                </div>
              ))}
            </div>}
        </>
      )}

      {tab === "saved" && (
        <>
          {savedVideos.length > 0 && <button className="btn ghost library-clear" type="button" onClick={() => { clearSavedVideos(userId); setSavedVideos([]); }}>Saqlanganlarni tozalash</button>}
          {savedVideos.length === 0
            ? <p className="nova-empty">Hozircha saqlangan video yo‘q.</p>
            : <div className="grid library-grid">
              {savedVideos.map((video) => (
                <div className="library-history-item" key={video.id}>
                  <VideoCard v={video} />
                  <div className="library-history-footer">
                    <span className="muted">{video.savedAt ? `Saqlangan: ${new Intl.DateTimeFormat("uz-UZ", { dateStyle: "short" }).format(video.savedAt)}` : "Saqlangan"}</span>
                    <button className="icon-btn" type="button" aria-label="Saqlanganlardan olib tashlash" title="Saqlanganlardan olib tashlash" onClick={() => {
                      removeSavedVideo(video.id, userId);
                      setSavedVideos((items) => items.filter((item) => item.id !== video.id));
                    }}><Trash2 size={17} /></button>
                  </div>
                </div>
              ))}
            </div>}
        </>
      )}

      {tab === "downloads" && (
        <>
          <p className="library-note">Bu ro‘yxat hozircha videolarni belgilaydi; video fayli yuklanmaydi va offline ko‘rish hali yoqilmagan.</p>
          {downloadList.length > 0 && <button className="btn ghost library-clear" type="button" onClick={() => { clearDownloadList(userId); setDownloadList([]); }}>Ro‘yxatni tozalash</button>}
          {downloadList.length === 0
            ? <p className="nova-empty">Yuklab olishlar ro‘yxati hozircha bo‘sh.</p>
            : <div className="grid library-grid">
              {downloadList.map((video) => (
                <div className="library-history-item" key={video.id}>
                  <VideoCard v={video} />
                  <div className="library-history-footer">
                    <span className="muted">{video.addedAt ? `Ro‘yxatga qo‘shilgan: ${new Intl.DateTimeFormat("uz-UZ", { dateStyle: "short" }).format(video.addedAt)}` : "Ro‘yxatda"}</span>
                    <button className="icon-btn" type="button" aria-label="Yuklab olishlar ro‘yxatidan olib tashlash" title="Ro‘yxatdan olib tashlash" onClick={() => {
                      removeDownloadListItem(video.id, userId);
                      setDownloadList((items) => items.filter((item) => item.id !== video.id));
                    }}><Trash2 size={17} /></button>
                  </div>
                </div>
              ))}
            </div>}
        </>
      )}
    </section>
  );
}
