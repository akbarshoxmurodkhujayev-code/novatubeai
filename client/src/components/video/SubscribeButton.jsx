import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toggleSub } from "../../redux/slices/subsSlice";

export default function SubscribeButton({ channelId, channelTitle, channelAvatar, small }) {
  const dispatch = useDispatch();
  const subscribed = useSelector((s) => s.subs.items.some((x) => x.channelId === channelId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const click = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await dispatch(toggleSub({ channelId, channelTitle, channelAvatar }));
      if (toggleSub.rejected.match(result)) setError(result.payload || "Obuna bo'lib bo'lmadi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className={`subscribe-control ${small ? "subscribe-control-short" : ""}`}>
      <button type="button" className={`sub-btn ${subscribed ? "on" : ""} ${small ? "small" : ""}`} onClick={click} disabled={busy || !channelId}>
        {busy ? (
          "Kutilmoqda..."
        ) : (
          <>
            <span className="sub-btn-desktop">
              {subscribed ? "Obuna ✓" : "Obuna bo'lish"}
            </span>
            {small && <span className="sub-btn-mobile">{subscribed ? "Obuna ✓" : "Obuna"}</span>}
          </>
        )}
      </button>
      {error && <span className="action-error" role="alert">{error}</span>}
    </span>
  );
}
