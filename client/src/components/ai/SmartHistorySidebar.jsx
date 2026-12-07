import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Archive, ArchiveRestore, ChevronDown, ChevronRight, Clock3, FileText, MoreHorizontal, Pin, Plus, Search, Trash2, X } from "lucide-react";
import { AI_CATEGORIES } from "../../utils/smartAiHistory";

const dayMs = 24 * 60 * 60 * 1000;

function getBucket(timestamp) {
  const date = new Date(timestamp || 0);
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (startDate === startToday) return "Bugun";
  if (startDate === startToday - dayMs) return "Kecha";
  if (Date.now() - startDate < 7 * dayMs) return "Oxirgi 7 kun";
  return "Avvalgi suhbatlar";
}

function Highlight({ text, query }) {
  if (!query) return text;
  const parts = String(text || "").split(new RegExp(`(${escapeRegExp(query)})`, "ig"));
  return parts.map((part, index) => part.toLowerCase() === query.toLowerCase()
    ? <mark key={index}>{part}</mark>
    : part);
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatUpdated(timestamp) {
  const elapsed = Math.max(0, Date.now() - (timestamp || 0));
  if (elapsed < 60 * 1000) return "Hozirgina";
  if (elapsed < dayMs) return `${Math.floor(elapsed / (60 * 60 * 1000)) || 1} soat oldin`;
  return new Date(timestamp).toLocaleDateString();
}

export default function SmartHistorySidebar({
  sessions,
  activeSession,
  onNewChat,
  onSelect,
  onAction,
  onEmptyTrash,
  canLoadMore,
  onLoadMore,
  loading,
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [view, setView] = useState("chats");
  const [pinnedOpen, setPinnedOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState("");
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  const filtered = useMemo(() => sessions.filter((session) => {
    const state = session.deletedAt ? "trash" : session.archived ? "archive" : "chats";
    if (state !== view) return false;
    if (category !== "all" && (session.category || "General") !== category) return false;
    if (!query.trim()) return true;
    const needle = query.trim().toLocaleLowerCase();
    return [session.title, ...(session.messages || []).map((message) => message.content)]
      .some((value) => String(value || "").toLocaleLowerCase().includes(needle));
  }), [category, query, sessions, view]);

  const pinned = filtered.filter((session) => session.pinned && view === "chats");
  const recent = filtered.filter((session) => !session.pinned || view !== "chats");
  const groups = ["Bugun", "Kecha", "Oxirgi 7 kun", "Avvalgi suhbatlar"]
    .map((label) => ({ label, items: recent.filter((session) => getBucket(session.updatedAt) === label) }))
    .filter((group) => group.items.length);

  const startRename = (session) => {
    setRenameTarget(session);
    setRenameValue(session.title || "");
    setOpenMenu("");
  };

  const commitRename = (event) => {
    event.preventDefault();
    const title = renameValue.trim();
    if (!title) return;
    onAction(renameTarget, "rename", title);
    setRenameTarget(null);
  };

  const renderItem = (session) => {
    const id = `${session.scope}:${session.id}`;
    const matchMessage = query
      ? session.messages?.find((message) => message.content?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
      : null;
    const lastMessage = matchMessage || [...(session.messages || [])].reverse().find((message) => message.role === "user") || [...(session.messages || [])].reverse()[0];
    const title = session.title || "Yangi suhbat";
    const preview = lastMessage?.content || "Suhbat boshlandi";
    const active = activeSession?.id === session.id && activeSession?.scope === session.scope;
    const isMenuOpen = openMenu === id;

    return (
      <motion.div
        layout
        key={id}
        className={`smart-history-item ${active ? "active" : ""}`}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: -8 }}
        transition={{ duration: 0.16 }}
      >
        <button type="button" className="smart-history-open" onClick={() => onSelect(session)} title={title}>
          <span className="smart-history-title">
            {session.pinned && view === "chats" && <Pin size={12} aria-label="Mahkamlangan" />}
            <span><Highlight text={title} query={query.trim()} /></span>
          </span>
          <span className="smart-history-preview"><Highlight text={preview} query={query.trim()} /></span>
          <span className="smart-history-meta">
            <span className={`smart-history-category category-${(session.category || "General").toLowerCase()}`}>{session.category || "General"}</span>
            <time>{formatUpdated(session.updatedAt)}</time>
          </span>
        </button>
        <button
          type="button"
          className="smart-history-more"
          aria-label="Suhbat amallari"
          aria-expanded={isMenuOpen}
          onClick={() => setOpenMenu(isMenuOpen ? "" : id)}
        >
          <MoreHorizontal size={17} />
        </button>
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              className="smart-history-menu"
              initial={{ opacity: 0, y: -4, scale: .98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: .12 }}
            >
              {view !== "trash" && <button type="button" onClick={() => startRename(session)}>Nomini o‘zgartirish</button>}
              {view === "chats" && <button type="button" onClick={() => { onAction(session, "pin", !session.pinned); setOpenMenu(""); }}>{session.pinned ? "Mahkamlashni bekor qilish" : "Yuqoriga mahkamlash"}</button>}
              {view === "chats" && (
                <label className="smart-history-category-picker">
                  <span>Kategoriya</span>
                  <select value={session.category || "General"} onChange={(event) => { onAction(session, "category", event.target.value); setOpenMenu(""); }}>
                    {AI_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              )}
              {view === "chats" && <button type="button" onClick={() => { onAction(session, "archive"); setOpenMenu(""); }}><Archive size={14} /> Arxivlash</button>}
              {view === "archive" && <button type="button" onClick={() => { onAction(session, "restore-archive"); setOpenMenu(""); }}><ArchiveRestore size={14} /> Arxivdan qaytarish</button>}
              {view !== "trash" && <button type="button" onClick={() => { onAction(session, "export-txt"); setOpenMenu(""); }}><FileText size={14} /> TXT yuklab olish</button>}
              {view !== "trash" && <button type="button" onClick={() => { onAction(session, "export-pdf"); setOpenMenu(""); }}>PDF yuklab olish</button>}
              {view === "trash" ? (
                <>
                  <button type="button" onClick={() => { onAction(session, "restore-trash"); setOpenMenu(""); }}>Qayta tiklash</button>
                  <button type="button" className="danger" onClick={() => { onAction(session, "delete-permanently"); setOpenMenu(""); }}>Butunlay o‘chirish</button>
                </>
              ) : <button type="button" className="danger" onClick={() => { onAction(session, "trash"); setOpenMenu(""); }}><Trash2 size={14} /> Chiqindiga o‘tkazish</button>}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  };

  return (
    <aside className="ai-history smart-history">
      <button type="button" className="ai-history-new" onClick={onNewChat}><Plus size={17} /> Yangi suhbat</button>
      <label className="smart-history-search">
        <Search size={16} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Suhbatlardan qidirish" aria-label="AI suhbatlaridan qidirish" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Qidiruvni tozalash"><X size={14} /></button>}
      </label>
      <div className="smart-history-tabs" role="tablist" aria-label="AI tarix bo‘limlari">
        <button type="button" role="tab" aria-selected={view === "chats"} className={view === "chats" ? "active" : ""} onClick={() => setView("chats")}>Suhbatlar</button>
        <button type="button" role="tab" aria-selected={view === "archive"} className={view === "archive" ? "active" : ""} onClick={() => setView("archive")}><Archive size={13} /> Arxiv</button>
        <button type="button" role="tab" aria-selected={view === "trash"} className={view === "trash" ? "active" : ""} onClick={() => setView("trash")}><Trash2 size={13} /> Chiqindi</button>
      </div>
      <div className="smart-history-filter-row">
        <span><Clock3 size={14} /> {view === "chats" ? "Yaqinda" : view === "archive" ? "Arxivlanganlar" : "O‘chirilganlar"}</span>
        <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Kategoriya bo‘yicha filtrlash">
          <option value="all">Barcha mavzular</option>
          {AI_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
        </select>
        {view === "trash" && <button type="button" className="smart-history-empty-trash" disabled={!filtered.length} onClick={onEmptyTrash}>Tozalash</button>}
      </div>
      <div className="smart-history-content" aria-busy={loading}>
        {loading && <p className="muted" role="status">Tarix yuklanmoqda…</p>}
        {view === "chats" && pinned.length > 0 && (
          <section className="smart-history-group">
            <button type="button" className="smart-history-group-title" onClick={() => setPinnedOpen((open) => !open)}>
              <span><Pin size={13} /> Mahkamlangan</span>{pinnedOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>
            {pinnedOpen && <div className="smart-history-items"><AnimatePresence initial={false}>{pinned.map(renderItem)}</AnimatePresence></div>}
          </section>
        )}
        {groups.map((group) => (
          <section className="smart-history-group" key={group.label}>
            <h3 className="smart-history-group-title">{group.label}</h3>
            <div className="smart-history-items"><AnimatePresence initial={false}>{group.items.map(renderItem)}</AnimatePresence></div>
          </section>
        ))}
        {!filtered.length && !loading && (
          <div className="smart-history-empty-state">
            <Search size={19} />
            <strong>{query ? "Mos suhbat topilmadi" : view === "trash" ? "Chiqindi bo‘sh" : view === "archive" ? "Arxiv bo‘sh" : "Hali suhbat yo‘q"}</strong>
            <span>{query ? "Boshqa so‘z bilan qidirib ko‘ring." : "Yangi suhbat boshlaganingizda u shu yerda ko‘rinadi."}</span>
          </div>
        )}
        {canLoadMore && <button className="btn ghost" type="button" onClick={onLoadMore} disabled={loading}>Yana yuklash</button>}
      </div>
      <AnimatePresence>
        {renameTarget && (
          <motion.div className="smart-history-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.form className="smart-history-rename-modal" onSubmit={commitRename} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
              <h3>Suhbat nomini o‘zgartirish</h3>
              <input autoFocus maxLength={100} value={renameValue} onChange={(event) => setRenameValue(event.target.value)} />
              <div><button type="button" onClick={() => setRenameTarget(null)}>Bekor qilish</button><button type="submit" disabled={!renameValue.trim()}>Saqlash</button></div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
