import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ImagePlus } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import api from "../../api/api";
import { logoutUser, updateSessionUser } from "../../redux/slices/authSlice";

const MAX_IMAGE_SIZE = 350 * 1024;
const MAX_FILE_SIZE = 8 * 1024 * 1024;

const compressImage = async (file) => {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("JPG, PNG yoki WebP formatidagi rasm tanlang.");
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("Rasm hajmi 8 MB dan oshmasin.");
  }

  const source = await createImageBitmap(file);
  try {
    if (source.width * source.height > 40_000_000) {
      throw new Error("Rasm o'lchami juda katta. Kichikroq rasm tanlang.");
    }
    const scale = Math.min(1, 512 / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Rasmni tayyorlab bo'lmadi.");
    context.drawImage(source, 0, 0, canvas.width, canvas.height);

    let dataUrl = "";
    for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
      dataUrl = canvas.toDataURL("image/jpeg", quality);
      const encoded = dataUrl.split(",")[1] || "";
      const estimatedBytes = Math.floor(encoded.length * 3 / 4);
      if (estimatedBytes <= MAX_IMAGE_SIZE) break;
    }

    const encoded = dataUrl.split(",")[1] || "";
    if (Math.floor(encoded.length * 3 / 4) > MAX_IMAGE_SIZE) {
      throw new Error("Rasm hajmi siqilgandan keyin ham katta. Boshqa rasm tanlang.");
    }
    return dataUrl;
  } finally {
    source.close();
  }
};

export default function Profile() {
  const dispatch = useDispatch();
  const { user } = useSelector((s) => s.auth);
  const [form, setForm] = useState({ name: user?.name || "", avatar: user?.avatar || "" });
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectingImage, setSelectingImage] = useState(false);
  const fileInput = useRef(null);

  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage("");
    setSelectingImage(true);
    try {
      const avatar = await compressImage(file);
      setForm((current) => ({ ...current, avatar }));
    } catch (error) {
      setMessage(error.message || "Rasmni tanlab bo'lmadi.");
    } finally {
      setSelectingImage(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setMessage("");
    setSaving(true);
    try {
      const { data } = await api.put("/auth/profile", form);
      dispatch(updateSessionUser(data.user));
      setForm({ name: data.user.name, avatar: data.user.avatar || "" });
      setMessage("Profil saqlandi");
    } catch (e2) {
      setMessage(e2.response?.data?.message || "Saqlab bo'lmadi");
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <h2 className="title">Profil</h2>
      <div className="profile-account-actions">
        {user?.role === "admin" && <Link className="btn ghost" to="/admin">Administrator paneli</Link>}
        <button className="btn ghost" type="button" onClick={() => dispatch(logoutUser())}>Hisobdan chiqish</button>
      </div>
      <form className="panel profile-panel" onSubmit={save}>
        <div className="profile-image-control">
          {form.avatar
            ? <img className="profile-avatar" src={form.avatar} alt="Profil rasmi" />
            : <span className="profile-avatar profile-avatar-placeholder" aria-hidden="true">{form.name[0]?.toUpperCase() || "?"}</span>}
          <div>
            <label htmlFor="profile-image">Profil rasmi</label>
            <input
              ref={fileInput}
              id="profile-image"
              className="profile-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={chooseImage}
              disabled={selectingImage || saving}
            />
            <button className="btn ghost profile-image-button" type="button" onClick={() => fileInput.current?.click()} disabled={selectingImage || saving}>
              <ImagePlus size={17} /> {selectingImage ? "Rasm tayyorlanmoqda..." : "Rasm tanlash"}
            </button>
            <small className="muted">JPG, PNG yoki WebP; 8 MB gacha</small>
          </div>
        </div>
        <label htmlFor="profile-name">Ism yoki taxallus</label>
        <input id="profile-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={50} required />
        <label htmlFor="profile-avatar-url">Yoki rasm havolasi</label>
        <input id="profile-avatar-url" type="url" value={form.avatar.startsWith("data:") ? "" : form.avatar} onChange={(e) => setForm({ ...form, avatar: e.target.value })} placeholder="https://..." />
        <p><b>Email:</b> {user?.email}</p>
        <p><b>Rol:</b> {user?.role}</p>
        {message && <p className={message === "Profil saqlandi" ? "muted" : "auth-error"} role="status">{message}</p>}
        <button className="btn" disabled={saving || selectingImage}>{saving ? "Saqlanmoqda..." : "Saqlash"}</button>
      </form>
    </>
  );
}
