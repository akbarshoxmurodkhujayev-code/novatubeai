import { useSearchParams } from "react-router-dom";
import useYT from "../../hooks/useYT";
import VideoGrid from "../../components/video/VideoGrid";

export default function Search() {
  const [params] = useSearchParams();
  const q = (params.get("q") || "").trim();
  const feed = useYT("/yt/search", { q }, !!q);

  if (!q) return <div className="nova-empty"><p>Yuqoridagi qidiruv maydoniga so'z kiriting.</p></div>;

  return (
    <>
      <h2 className="title">“{q}” bo'yicha natijalar</h2>
      <VideoGrid items={feed.items} loading={feed.loading} error={feed.error} next={feed.next} onMore={feed.loadMore} onRetry={feed.reload} empty="Hech narsa topilmadi. Boshqacha yozib ko'ring." />
    </>
  );
}
