import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../api/api";

const root = "/native-shorts/admin";
const message = (error) => error.response?.data?.message ||
  (!error.isAxiosError && error.message) || "Amalni bajarib bo‘lmadi. Tarmoqni tekshiring.";

function transfer(ticket, file, signal, progress) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const xhr = new XMLHttpRequest();
    const cancel = () => xhr.abort();
    signal.addEventListener("abort", cancel, { once: true });
    xhr.onloadend = () => signal.removeEventListener("abort", cancel);
    xhr.open("POST", ticket.uploadUrl);
    xhr.timeout = 180_000;
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Video xotirasi yuklashni qabul qilmadi."));
    xhr.onerror = xhr.ontimeout = () => reject(new Error("Video yuklanmadi. Tarmoqni tekshiring."));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    const form = new FormData();
    for (const [key, value] of Object.entries(ticket.fields)) form.append(key, value);
    form.append("file", file);
    xhr.send(form);
  });
}

const labels = { pending: "Tekshirilmoqda", ready: "Tayyor", rejected: "Rad etilgan", deleting: "O‘chirilmoqda" };

export default function AdminNativeShorts() {
  const [listing, setListing] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [draftPreview, setDraftPreview] = useState("");
  const [valid, setValid] = useState(false);
  const [rights, setRights] = useState("owned");
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef(null);
  const load = useCallback(async (signal) => {
    const { data } = await api.get(root + "/videos", { signal });
    if (!signal.aborted) setListing(data);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get(root + "/videos", { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setListing(data); })
      .catch((error) => { if (!controller.signal.aborted) setNotice(message(error)); });
    return () => { controller.abort(); request.current?.abort(); };
  }, []);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function run(action) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setNotice("");
    try {
      await action(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setNotice(message(error));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        try { await load(controller.signal); }
        catch (error) { if (!controller.signal.aborted) setNotice(message(error)); }
        setBusy(false);
        setProgress(null);
      }
    }
  }

  function pick(event) {
    setValid(false);
    setNotice("");
    const video = event.target.files[0];
    if (!video || video.size > 25 * 1024 * 1024 || video.type !== "video/mp4") {
      setFile(null);
      setPreview("");
      setNotice("25 MB gacha bo‘lgan MP4 fayl tanlang.");
      return;
    }
    setPreview(URL.createObjectURL(video));
    setFile(video);
  }

  function upload(event) {
    event.preventDefault();
    if (!valid || !file) return;
    const fields = new FormData(event.currentTarget);
    const publish = event.nativeEvent.submitter?.value === "publish";
    void run(async (signal) => {
      setProgress(0);
      const hashtags = String(fields.get("hashtags")).split(/[\s,]+/).filter(Boolean).map((tag) => tag.replace(/^#/, ""));
      const { data: ticket } = await api.post(root + "/uploads", {
        title: fields.get("title"), description: fields.get("description"), hashtags, rights,
        rightsReference: fields.get("rightsReference") || "", rightsConfirmed: fields.has("rightsConfirmed"), bytes: file.size
      }, { signal });
      await transfer(ticket, file, signal, setProgress);
      await api.post(root + "/videos/" + ticket.id + "/complete", {}, { signal });
      if (publish) await api.patch(root + "/videos/" + ticket.id, { publish: true }, { signal });
      setNotice(publish ? "Video nashr qilindi." : "Video qoralama sifatida saqlandi.");
    });
  }

  return <section className="panel native-admin">
    <h3>Mahalliy Shorts</h3>
    {notice && <p role="status">{notice}</p>}
    {listing && !listing.configured && <p>Video xotirasi hali sozlanmagan.</p>}
    {listing?.configured && <>
      <form onSubmit={upload}>
        <fieldset disabled={busy}>
          <label>Portret MP4 fayl <input type="file" accept="video/mp4,.mp4" required onChange={pick} /></label>
          {file && preview && <video key={preview} src={preview} controls playsInline preload="metadata"
            onError={() => { setValid(false); setNotice("Faylni ochib bo‘lmadi."); }}
            onLoadedMetadata={({ currentTarget: media }) => {
              const ok = media.videoHeight > media.videoWidth && media.duration > 0 && media.duration <= 180;
              setValid(ok);
              if (!ok) setNotice("Video portret formatida va 180 soniyadan qisqa bo‘lishi kerak.");
            }} />}
          <label>Sarlavha <input name="title" maxLength={120} required /></label>
          <label>Tavsif <textarea name="description" maxLength={600} /></label>
          <label>Heshteglar <input name="hashtags" placeholder="#tabiat #sayohat" maxLength={200} /></label>
          <label>Foydalanish huquqi <select value={rights} onChange={(event) => setRights(event.target.value)}>
            <option value="owned">O‘zimizga tegishli</option><option value="licensed">Litsenziyalangan</option>
          </select></label>
          {rights === "licensed" && <label>Litsenziya yoki ruxsat qaydi <input name="rightsReference" maxLength={300} required /></label>}
          <label><input type="checkbox" name="rightsConfirmed" required /> Joylashtirish va namoyish qilish huquqini tasdiqlayman.</label>
          <div className="tabs">
            <button className="btn ghost" type="submit" value="draft" disabled={!valid}>Qoralamani saqlash</button>
            <button className="btn" type="submit" value="publish" disabled={!valid}>Nashr qilish</button>
          </div>
        </fieldset>
      </form>
      {progress !== null && <label>Yuklash {progress}% <progress value={progress} max="100" /></label>}
      {draftPreview && <video src={draftPreview} controls playsInline preload="metadata" />}
      <ul>
        {listing.items.map((item) => <li key={item._id}>
          <b>{item.title}</b> · {labels[item.processingStatus]} · {item.visibility === "published" ? "Nashr qilingan" : "Qoralama"}
          <div className="tabs">
            {item.processingStatus === "ready" && <>
              <button className="btn ghost" disabled={busy} onClick={() => run(async (signal) => {
                const { data } = await api.get("/native-shorts/media/" + item._id, { params: { preview: 1 }, signal });
                setDraftPreview(data.mediaUrl);
              })}>Ko‘rib chiqish</button>
              <button className="btn ghost" disabled={busy} onClick={() => run((signal) =>
                api.patch(root + "/videos/" + item._id, { publish: item.visibility !== "published" }, { signal }))}>
                {item.visibility === "published" ? "Qoralamaga olish" : "Nashr qilish"}</button>
            </>}
            {item.processingStatus === "pending" && <button className="btn ghost" disabled={busy} onClick={() =>
              run((signal) => api.post(root + "/videos/" + item._id + "/complete", {}, { signal }))}>Qayta tekshirish</button>}
            <button className="btn ghost" disabled={busy} onClick={() => {
              if (!window.confirm("Videoni o‘chirishni tasdiqlaysizmi?")) return;
              setDraftPreview("");
              void run((signal) => api.delete(root + "/videos/" + item._id, { signal }));
            }}>O‘chirish</button>
          </div>
        </li>)}
      </ul>
    </>}
  </section>;
}
