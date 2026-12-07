import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlignLeft,
  Archive,
  BookOpen,
  Bookmark,
  CalendarDays,
  Clapperboard,
  ClipboardList,
  Clock3,
  Copy,
  Download,
  Ellipsis,
  FileText,
  GraduationCap,
  Image,
  Layers3,
  Languages,
  MemoryStick,
  Pencil,
  Pin,
  Presentation,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import api, { AI_REQUEST_TIMEOUT } from "../../api/api";
import { getAiToolRequest } from "../../utils/aiToolRouting";
import ChatBox from "../../components/ai/ChatBox";
import SmartHistorySidebar from "../../components/ai/SmartHistorySidebar";
import { openAiSession, readAiHistory, saveAiHistory, startNewAiSession } from "../../utils/aiHistory";
import {
  downloadConversationPdf,
  downloadConversationText,
  inferAiCategory,
  readAiMemory,
  readUserAiHistory,
  removeAiSessionPermanently,
  saveAiMemory,
  updateAiSession,
} from "../../utils/smartAiHistory";

const sessionKey = (session) => `${session.scope}:${session.id}`;

const suggestedPrompts = [
  "Menga JavaScriptni o‘rgat.",
  "React loyihamni tahlil qil.",
  "YouTube uchun video g‘oya ber.",
  "Menga yangi loyiha yaratishda yordam ber.",
];

const aiTools = [
  { id: "tutor", label: "AI Tutor", category: "AI Intelligence", kind: "study", Icon: BookOpen, placeholder: "Qaysi mavzuni o‘rganmoqchisiz?" },
  { id: "planner", label: "AI Planner", category: "AI Intelligence", kind: "plan", Icon: CalendarDays, placeholder: "Rejalashtirmoqchi bo‘lgan ishlaringizni yozing..." },
  { id: "writer", label: "AI Writer", category: "AI Intelligence", kind: "document", Icon: Pencil, placeholder: "Yozish, tahrirlash yoki tarjima vazifasini kiriting..." },
  { id: "memory", label: "AI Memory", category: "AI Intelligence", Icon: MemoryStick },
  { id: "image-analysis", label: "Image Analysis", category: "AI Vision & Video", capability: "vision", Icon: Image, placeholder: "Rasm haqida savol bering yoki tahlil so‘rang..." },
  { id: "ocr", label: "OCR", category: "AI Vision & Video", capability: "vision", Icon: FileText, placeholder: "Rasmdagi matnni chiqarish uchun rasm biriktiring..." },
  { id: "image-compare", label: "Image Comparison", category: "AI Vision & Video", capability: "vision", Icon: Layers3, placeholder: "Kamida ikkita rasm biriktirib taqqoslashni so‘rang..." },
  { id: "video", label: "Video Analysis", category: "AI Vision & Video", capability: "videoTranscript", Icon: Clapperboard, placeholder: "Video transkripti haqida savolingiz..." },
  { id: "video-summary", label: "Video Summary", category: "AI Vision & Video", capability: "videoTranscript", Icon: AlignLeft, placeholder: "Tanlangan video transkriptini qisqacha xulosa qiling." },
  { id: "video-questions", label: "Video Questions", category: "AI Vision & Video", capability: "videoTranscript", Icon: ClipboardList, placeholder: "Video mazmuniga oid savolingizni yozing..." },
  { id: "subtitle-translation", label: "Subtitle Translation", category: "AI Vision & Video", capability: "videoTranscript", Icon: Languages, placeholder: "Video transkriptini qaysi tilga tarjima qilay?" },
  { id: "presentation", label: "Presentation Generator", category: "AI Creation", kind: "presentation", Icon: Presentation, placeholder: "Taqdimot mavzusi va kerakli slaydlar..." },
  { id: "document", label: "Document Assistant", category: "AI Creation", kind: "document", Icon: FileText, placeholder: "Hujjat uchun topshiriq yoki matn kiriting..." },
  { id: "quiz", label: "Quiz Generator", category: "AI Learning", kind: "quiz", Icon: ClipboardList, placeholder: "Quiz tuzish uchun mavzu yoki matn kiriting..." },
  { id: "flashcards", label: "Flashcards", category: "AI Learning", kind: "flashcards", Icon: Layers3, placeholder: "Flashcard’lar uchun mavzu yoki matn kiriting..." },
  { id: "study", label: "Study Mode", category: "AI Learning", kind: "study", Icon: GraduationCap, placeholder: "Birgalikda o‘rganmoqchi bo‘lgan mavzu..." },
  { id: "summarize", label: "Summarizer", category: "AI Learning", kind: "summary", Icon: AlignLeft, placeholder: "Xulosalash uchun matn yoki suhbatni kiriting..." },
];

const isAiDocumentReload = typeof window !== "undefined"
  && /^\/ai\/?$/.test(window.location.pathname)
  && window.performance?.getEntriesByType("navigation")?.[0]?.type === "reload";
let documentReloadSession = null;

function getDocumentReloadSession(userId) {
  if (!isAiDocumentReload) return null;
  if (!documentReloadSession) {
    documentReloadSession = startNewAiSession("general");
    if (userId) updateAiSession("general", documentReloadSession.id, { ownerId: userId });
  }
  return documentReloadSession;
}

export default function AI() {
  const user = useSelector((state) => state.auth.user);
  const userId = user?._id || user?.id || "local";
  const [reloadSession] = useState(() => getDocumentReloadSession(userId));
  return <AIPage key={userId} userId={userId} reloadSessionId={reloadSession?.id || ""} />;
}

function AIPage({ userId, reloadSessionId }) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const sessionId = params.get("session");
  const selectedScope = params.get("scope") || "general";
  const [initialRoute] = useState(() => ({ sessionId, scope: selectedScope, q }));
  const [localHistory, setHistory] = useState(() => readUserAiHistory(userId));
  const [remoteHistory, setRemoteHistory] = useState([]);
  const [historyCursor, setHistoryCursor] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyRequest = useRef(null);
  const { combined, history } = useMemo(() => {
    const sessions = new Map(remoteHistory.map((session) => [sessionKey(session), session]));
    for (const session of localHistory) {
      const remote = sessions.get(sessionKey(session));
      if (!remote || remote.updatedAt <= session.updatedAt) sessions.set(sessionKey(session), session);
    }
    return { combined: sessions, history: [...sessions.values()].sort((a, b) => b.updatedAt - a.updatedAt) };
  }, [localHistory, remoteHistory]);
  const [historySyncError, setHistorySyncError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toolbarMenuOpen, setToolbarMenuOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memory, setMemory] = useState(() => readAiMemory(userId));
  const [memoryDraft, setMemoryDraft] = useState("");
  const [memoryError, setMemoryError] = useState("");
  const [capabilities, setCapabilities] = useState(null);
  const [toolError, setToolError] = useState("");
  const [savedItems, setSavedItems] = useState([]);
  const [savedItemsLoading, setSavedItemsLoading] = useState(false);
  const [savedItemsOpen, setSavedItemsOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summary, setSummary] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const cloudReady = useRef(false);
  const syncTimer = useRef(null);
  const lastSynced = useRef(new Map());
  const savedItemsLoaded = useRef(false);
  const savedItemsRequest = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const loadWorkspace = async () => {
      try {
        const [capabilityResponse, memoryResponse] = await Promise.all([
          api.get("/ai/capabilities"),
          api.get("/ai/memory"),
        ]);
        if (cancelled) return;
        setCapabilities(capabilityResponse.data.capabilities || {});
        const serverItems = memoryResponse.data.items || [];
        const migrationKey = `newtube_ai_memory_migrated:${userId}`;
        const locallySaved = readAiMemory(userId);
        if (!window.localStorage.getItem(migrationKey)) {
          if (!serverItems.length && locallySaved.items?.length) {
            const migrated = await Promise.allSettled(locallySaved.items.slice(0, 20).map((item) =>
              api.post("/ai/memory", { text: item.text })
            ));
            const failed = migrated.find((result) => result.status === "rejected");
            if (failed) throw failed.reason;
            const refreshed = await api.get("/ai/memory");
            if (!cancelled) setMemory({ enabled: locallySaved.enabled, items: refreshed.data.items || [] });
          } else {
            setMemory({ enabled: locallySaved.enabled, items: serverItems });
          }
          window.localStorage.setItem(migrationKey, "1");
        } else {
          setMemory({ enabled: locallySaved.enabled, items: serverItems });
        }
      } catch (error) {
        if (!cancelled) setMemoryError(error.response?.data?.message || "AI ma’lumotlarini serverdan yuklab bo‘lmadi.");
      }
    };
    loadWorkspace();
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    const handleIdleReset = (event) => {
      if (event.detail?.userId && event.detail.userId !== userId) return;
      const newSessionId = event.detail?.sessionId;
      if (!newSessionId) return;
      setParams({ scope: "general", session: newSessionId }, { replace: true });
      setHistory(readUserAiHistory(userId));
      setSummary("");
    };
    window.addEventListener("newtube-ai-idle-reset", handleIdleReset);
    return () => window.removeEventListener("newtube-ai-idle-reset", handleIdleReset);
  }, [setParams, userId]);

  const showingReloadSession = Boolean(
    reloadSessionId
    && initialRoute.sessionId === sessionId
    && initialRoute.scope === selectedScope
    && initialRoute.q === q
  );
  const selectedSession = showingReloadSession
    ? readAiHistory("general").find((session) => session.id === reloadSessionId && session.ownerId === userId) || null
    : sessionId ? combined.get(`${selectedScope}:${sessionId}`)
      || readAiHistory(selectedScope).find((session) => session.id === sessionId && session.ownerId === userId)
      || null : null;
  const activeSession = selectedSession || (q ? null : history.find((session) => session.active && !session.archived && !session.deletedAt && session.scope === "general"));
  const videoId = selectedScope.startsWith("video:") ? selectedScope.slice("video:".length) : undefined;

  const fetchHistory = useCallback(async (cursor) => {
    if (historyRequest.current) return;
    const controller = new AbortController();
    historyRequest.current = controller;
    setHistoryLoading(true);
    try {
      const { data } = await api.get("/ai/conversations", {
        params: { view: "all", cursor }, signal: controller.signal
      });
      controller.signal.throwIfAborted();
      const sessions = (data.conversations || []).map((session) => ({ ...session, ownerId: userId }));
      sessions.forEach((session) => {
        const key = sessionKey(session);
        lastSynced.current.set(key, Math.max(lastSynced.current.get(key) || 0, session.updatedAt));
      });
      setRemoteHistory((current) => {
        const merged = new Map(current.map((session) => [sessionKey(session), session]));
        sessions.forEach((session) => {
          const key = sessionKey(session);
          if ((merged.get(key)?.updatedAt || 0) <= session.updatedAt) merged.set(key, session);
        });
        return [...merged.values()];
      });
      setHistoryCursor(data.nextCursor);
      setHistorySyncError("");
    } catch (error) {
      if (!controller.signal.aborted) setHistorySyncError(error.response?.data?.message || "AI tarixi yuklanmadi.");
    } finally {
      if (historyRequest.current === controller) {
        historyRequest.current = null;
        setHistoryLoading(false);
      }
    }
  }, [setHistorySyncError, userId]);

  const hasSelectedSession = Boolean(selectedSession);
  useEffect(() => {
    if (!sessionId || hasSelectedSession || showingReloadSession) return;
    const controller = new AbortController();
    api.get(`/ai/conversations/${encodeURIComponent(sessionId)}`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted && data.conversation.scope === selectedScope) {
          const session = { ...data.conversation, ownerId: userId };
          lastSynced.current.set(sessionKey(session), session.updatedAt);
          setRemoteHistory((current) => [session, ...current.filter((item) => sessionKey(item) !== sessionKey(session))]);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hasSelectedSession, selectedScope, sessionId, showingReloadSession, userId]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const syncConversation = (session) => api.put(`/ai/conversations/${encodeURIComponent(session.id)}`, {
      scope: session.scope,
      title: session.title,
      category: session.category || inferAiCategory(session.messages),
      messages: (session.messages || []).map(({ role, content, createdAt, feedback }) => ({ role, content, createdAt, feedback })),
      pinned: session.pinned === true,
      archived: session.archived === true,
      deletedAt: session.deletedAt || null,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    }, { signal: controller.signal });

    const refresh = () => {
      const refreshed = readUserAiHistory(userId);
      setHistory(refreshed);
      if (cloudReady.current) {
        const pending = refreshed.filter((session) => (lastSynced.current.get(sessionKey(session)) || 0) < session.updatedAt);
        window.clearTimeout(syncTimer.current);
        syncTimer.current = window.setTimeout(() => {
          const syncPending = async () => {
            for (let start = 0; start < pending.length && !cancelled; start += 5) {
              await Promise.all(pending.slice(start, start + 5).map(async (session) => {
                const { data } = await syncConversation(session);
                lastSynced.current.set(sessionKey(session), data.conversation.updatedAt);
                if (!cancelled) setRemoteHistory((current) => {
                  const serverSession = { ...data.conversation, ownerId: userId };
                  return [serverSession, ...current.filter((item) => sessionKey(item) !== sessionKey(serverSession))];
                });
              }));
            }
          };
          syncPending().catch((error) => {
            if (!cancelled) setHistorySyncError(error.response?.data?.message || "AI tarixi server bilan sinxronlanmadi.");
          });
        }, 500);
      }
    };

    window.addEventListener("newtube-ai-history-change", refresh);
    const initTimer = window.setTimeout(async () => {
      await fetchHistory();
      if (cancelled) return;
      cloudReady.current = true;
      refresh();
    }, 0);
    return () => {
      cancelled = true;
      cloudReady.current = false;
      window.clearTimeout(initTimer);
      controller.abort();
      historyRequest.current?.abort();
      historyRequest.current = null;
      window.removeEventListener("newtube-ai-history-change", refresh);
      window.clearTimeout(syncTimer.current);
    };
  }, [fetchHistory, userId]);

  const cacheConversation = (session) => {
    const cached = readAiHistory(session.scope);
    if (cached.some((item) => item.id === session.id && item.updatedAt >= session.updatedAt)) return;
    saveAiHistory(session.scope, [session, ...cached.filter((item) => item.id !== session.id)]);
  };

  const newChat = () => {
    const session = startNewAiSession("general");
    updateAiSession("general", session.id, { category: "General", ownerId: userId });
    setParams({ scope: "general", session: session.id }, { replace: true });
    setHistory(readUserAiHistory(userId));
    setHistoryOpen(false);
    setSummary("");
  };

  const selectSession = (session) => {
    cacheConversation(session);
    openAiSession(session.scope, session.id);
    setParams({ scope: session.scope, session: session.id });
    setHistory(readUserAiHistory(userId));
    setHistoryOpen(false);
    setSummary("");
  };

  const handleHistoryAction = async (session, action, value) => {
    cacheConversation(session);
    if (action === "rename") {
      updateAiSession(session.scope, session.id, { title: value });
    } else if (action === "pin") {
      updateAiSession(session.scope, session.id, { pinned: value });
    } else if (action === "category") {
      updateAiSession(session.scope, session.id, { category: value });
    } else if (action === "archive") {
      updateAiSession(session.scope, session.id, { archived: true, pinned: false });
    } else if (action === "restore-archive") {
      updateAiSession(session.scope, session.id, { archived: false });
    } else if (action === "trash") {
      updateAiSession(session.scope, session.id, { deletedAt: Date.now(), archived: false, pinned: false });
    } else if (action === "restore-trash") {
      updateAiSession(session.scope, session.id, { deletedAt: null, archived: false });
    } else if (action === "delete-permanently") {
      if (!window.confirm("Bu suhbatni butunlay o‘chirishni tasdiqlaysizmi? Bu amalni ortga qaytarib bo‘lmaydi.")) return;
      try {
        await api.delete(`/ai/conversations/${encodeURIComponent(session.id)}`);
        removeAiSessionPermanently(session.scope, session.id);
        setRemoteHistory((current) => current.filter((item) => sessionKey(item) !== sessionKey(session)));
        setHistorySyncError("");
      } catch (error) {
        setHistorySyncError(error.response?.data?.message || "Suhbat serverdan butunlay o‘chirilmadi.");
      }
    } else if (action === "export-txt") {
      downloadConversationText(session);
    } else if (action === "export-pdf") {
      downloadConversationPdf(session);
    }
    setHistory(readUserAiHistory(userId));
  };

  const emptyTrash = async () => {
    const deleted = history.filter((session) => session.deletedAt);
    if (!deleted.length || !window.confirm(`Chiqindidagi ${deleted.length} ta suhbatni butunlay o‘chirishni tasdiqlaysizmi?`)) return;
    try {
      await api.delete("/ai/conversations/trash");
      setRemoteHistory((current) => current.filter((session) => !session.deletedAt));
      deleted.forEach((session) => removeAiSessionPermanently(session.scope, session.id));
      setHistory(readUserAiHistory(userId));
      setHistorySyncError("");
    } catch (error) {
      setHistorySyncError(error.response?.data?.message || "Serverdagi chiqindini tozalab bo‘lmadi.");
    }
  };

  const startSummary = async () => {
    if (!activeSession?.messages?.length || summarizing) return;
    setSummaryError("");
    setSummary("");
    setSummaryOpen(true);
    setSummarizing(true);
    try {
      const response = await api.post("/ai/chat", {
        messages: [
          ...activeSession.messages.map(({ role, content }) => ({ role, content })),
          {
            role: "user",
            content: "Summarize this conversation in Uzbek. Include: main topics, important conclusions, and practical next steps. Use clear headings and only rely on the conversation context.",
          },
        ],
        videoId: activeSession.scope?.startsWith("video:") ? activeSession.scope.slice("video:".length) : undefined,
      }, { timeout: AI_REQUEST_TIMEOUT });
      if (!response.data?.reply?.trim()) throw new Error("AI javobi bo‘sh qaytdi.");
      setSummary(response.data.reply.trim());
    } catch (error) {
      setSummaryError(error.response?.data?.message || error.message || "Suhbat xulosasini olishda xatolik yuz berdi.");
    } finally {
      setSummarizing(false);
    }
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summary);
    } catch {
      setSummaryError("Xulosani nusxalash uchun clipboard ruxsati berilmadi.");
    }
  };

  const saveMemoryPreference = (enabled) => {
    const next = { ...memory, enabled };
    setMemory(next);
    saveAiMemory(userId, next);
  };

  const addMemory = async (event) => {
    event.preventDefault();
    const item = memoryDraft.trim();
    if (!item || memory.items.length >= 100) return;
    setMemoryError("");
    try {
      const { data } = await api.post("/ai/memory", { text: item });
      const next = { ...memory, items: [data.item, ...memory.items] };
      setMemory(next);
      saveAiMemory(userId, next);
      setMemoryDraft("");
    } catch (error) {
      setMemoryError(error.response?.data?.message || "Xotirani saqlab bo‘lmadi.");
    }
  };

  const editMemory = async (item) => {
    if (!item._id) {
      setMemoryError("Xotira server bilan yuklanishini kuting.");
      return;
    }
    const text = window.prompt("Xotirani tahrirlash", item.text);
    if (!text?.trim() || text.trim() === item.text) return;
    try {
      const { data } = await api.patch(`/ai/memory/${encodeURIComponent(item._id)}`, { text: text.trim() });
      const next = { ...memory, items: memory.items.map((entry) => entry._id === item._id ? data.item : entry) };
      setMemory(next);
      saveAiMemory(userId, next);
      setMemoryError("");
    } catch (error) {
      setMemoryError(error.response?.data?.message || "Xotirani tahrirlab bo‘lmadi.");
    }
  };

  const handleMemory = async (itemId) => {
    if (!itemId) return;
    try {
      await api.delete(`/ai/memory/${encodeURIComponent(itemId)}`);
      const next = { ...memory, items: memory.items.filter((item) => item._id !== itemId) };
      setMemory(next);
      saveAiMemory(userId, next);
      setMemoryError("");
    } catch (error) {
      setMemoryError(error.response?.data?.message || "Xotirani o‘chirib bo‘lmadi.");
    }
  };

  const runAiTool = async ({ toolId, prompt, images, signal }) => {
    const definition = aiTools.find((tool) => tool.id === toolId);
    if (!definition) throw new Error("AI vositasi tanlanmagan.");
    const request = getAiToolRequest(toolId, prompt, images, videoId);
    if (request.capability && !capabilities?.[request.capability]) {
      throw new Error(`${definition.label} uchun serverda mos provider sozlanmagan.`);
    }
    const body = { ...request };
    delete body.capability;
    const { data } = await api.post("/ai/tools", {
      ...body,
    }, { timeout: AI_REQUEST_TIMEOUT, signal });
    return { text: data.result, sources: data.sources || [] };
  };

  const openSavedItems = () => {
    setSavedItemsOpen(true);
    if (savedItemsLoaded.current || savedItemsRequest.current) return;
    setSavedItemsLoading(true);
    savedItemsRequest.current = api.get("/ai/items")
      .then(({ data }) => {
        savedItemsLoaded.current = true;
        setSavedItems(data.items || []);
        setToolError("");
      })
      .catch((error) => {
        setToolError(error.response?.data?.message || "Saqlangan AI materiallarini yuklab bo‘lmadi.");
      })
      .finally(() => {
        savedItemsRequest.current = null;
        setSavedItemsLoading(false);
      });
  };

  const saveToolResult = async (toolId, prompt, result) => {
    const definition = aiTools.find((tool) => tool.id === toolId);
    if (!definition?.kind || !result?.text) return;
    const content = `${result.text}${result.sources?.length ? `\n\nManbalar:\n${result.sources.map((source) => `${source.title}: ${source.url}`).join("\n")}` : ""}`;
    const { data } = await api.post("/ai/items", {
      kind: definition.kind,
      title: prompt.trim().slice(0, 160) || definition.label,
      content,
    });
    setSavedItems((items) => [data.item, ...items]);
    setToolError("");
  };

  const deleteSavedItem = async (item) => {
    try {
      await api.delete(`/ai/items/${encodeURIComponent(item._id)}`);
      setSavedItems((items) => items.filter((saved) => saved._id !== item._id));
    } catch (error) {
      setToolError(error.response?.data?.message || "Saqlangan AI materialini o‘chirib bo‘lmadi.");
    }
  };

  return (
    <section className={`ai-workspace ${historyOpen ? "history-drawer-open" : ""}`}>
      <button type="button" className="ai-mobile-history-toggle" onClick={() => setHistoryOpen((open) => !open)}>
        {historyOpen ? <X size={17} /> : <Clock3 size={17} />} {historyOpen ? "Yopish" : "AI tarixi"}
      </button>
      {historyOpen && <button type="button" className="ai-history-backdrop" onClick={() => setHistoryOpen(false)} aria-label="Tarix oynasini yopish" />}
      <div className="ai-layout">
        <SmartHistorySidebar
          sessions={history}
          activeSession={activeSession}
          onNewChat={newChat}
          onSelect={selectSession}
          onAction={handleHistoryAction}
          onEmptyTrash={emptyTrash}
          canLoadMore={Boolean(historyCursor)}
          loading={historyLoading}
          onLoadMore={() => fetchHistory(historyCursor)}
        />
        <div className="ai-main-column">
          {historySyncError && <p className="ai-history-sync-error" role="status">{historySyncError}</p>}
          {activeSession && (
            <header className="ai-chat-toolbar">
              <div className="ai-chat-toolbar-title">
                <Sparkles size={16} />
                <span title={activeSession.title}>{activeSession.title || "AI suhbat"}</span>
              </div>
              <div className="ai-chat-toolbar-actions">
                <button type="button" onClick={() => setMemoryOpen(true)} title="AI xotirasi"><MemoryStick size={16} /><span>Xotira</span></button>
                <button type="button" onClick={startSummary} disabled={summarizing || !activeSession.messages?.length} title="Suhbatni xulosalash"><Sparkles size={16} /><span>Xulosa</span></button>
                <button type="button" onClick={() => {
                  const title = window.prompt("Suhbat nomi", activeSession.title || "");
                  if (title?.trim()) handleHistoryAction(activeSession, "rename", title.trim());
                }} title="Nomini o‘zgartirish"><Pencil size={15} /></button>
                <button type="button" onClick={() => handleHistoryAction(activeSession, "pin", !activeSession.pinned)} title={activeSession.pinned ? "Mahkamlashni bekor qilish" : "Mahkamlash"}><Pin size={16} /></button>
                <button type="button" onClick={() => downloadConversationText(activeSession)} title="TXT eksport"><Download size={16} /></button>
                <div className="ai-toolbar-more-wrap">
                  <button type="button" onClick={() => setToolbarMenuOpen((open) => !open)} aria-expanded={toolbarMenuOpen} title="Boshqa amallar"><Ellipsis size={18} /></button>
                  {toolbarMenuOpen && (
                    <div className="ai-toolbar-menu">
                      <button type="button" onClick={() => { handleHistoryAction(activeSession, "export-pdf"); setToolbarMenuOpen(false); }}>PDF yuklab olish</button>
                      <button type="button" onClick={() => { handleHistoryAction(activeSession, "archive"); setToolbarMenuOpen(false); }}><Archive size={14} /> Arxivlash</button>
                    </div>
                  )}
                </div>
              </div>
            </header>
          )}
          <div className="chat-page">
            <ChatBox
              key={`${selectedScope}:${activeSession?.id || q}`}
              videoId={videoId}
              sessionScope={selectedScope}
              session={activeSession || undefined}
              initialQuestion={activeSession ? "" : q}
              suggestions={activeSession?.messages?.length ? [] : suggestedPrompts}
              onNewChat={newChat}
              memoryContext={memory.enabled ? memory.items.map((item) => item.text) : []}
              tools={aiTools}
              capabilities={capabilities || {}}
              onToolSubmit={runAiTool}
              onOpenMemory={() => setMemoryOpen(true)}
              onOpenSavedItems={openSavedItems}
              savedItemsCount={savedItems.length}
              onSaveToolResult={saveToolResult}
            />
          </div>
        </div>
      </div>
      <AnimatePresence>
        {memoryOpen && (
          <motion.div className="ai-smart-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setMemoryOpen(false); }}>
            <motion.section className="ai-smart-modal" initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}>
              <header><div><MemoryStick size={18} /><h2>AI xotirasi</h2></div><button type="button" onClick={() => setMemoryOpen(false)} aria-label="Yopish"><X size={17} /></button></header>
              <p>Faqat o‘zingiz saqlagan ma’lumotlar AI suhbatlarida ishlatiladi. Xotira chat tarixidan alohida saqlanadi.</p>
              {memoryError && <p className="ai-tool-error" role="alert">{memoryError}</p>}
              <label className="ai-memory-toggle"><input type="checkbox" checked={memory.enabled} onChange={(event) => saveMemoryPreference(event.target.checked)} /> Xotiradan foydalanish</label>
              <form className="ai-memory-add" onSubmit={addMemory}><input value={memoryDraft} onChange={(event) => setMemoryDraft(event.target.value)} maxLength={500} placeholder="Masalan: JavaScriptni o‘rganayapman" /><button type="submit" disabled={!memoryDraft.trim() || memory.items.length >= 100}>Saqlash</button></form>
              <div className="ai-memory-list">
                {memory.items.map((item) => <div key={item._id || item.id}><span>{item.text}</span><button type="button" onClick={() => editMemory(item)} aria-label="Xotirani tahrirlash"><Pencil size={14} /></button><button type="button" onClick={() => handleMemory(item._id)} aria-label="Xotira elementini o‘chirish"><X size={14} /></button></div>)}
                {!memory.items.length && <span className="muted">Hozircha saqlangan xotira yo‘q.</span>}
              </div>
              <button type="button" className="ai-memory-clear" disabled={!memory.items.length} onClick={() => {
                if (window.confirm("Barcha saqlangan AI xotirasini o‘chirishni tasdiqlaysizmi?")) {
                  api.delete("/ai/memory")
                    .then(() => { const next = { ...memory, items: [] }; setMemory(next); saveAiMemory(userId, next); setMemoryError(""); })
                    .catch((error) => setMemoryError(error.response?.data?.message || "Xotiralarni o‘chirib bo‘lmadi."));
                }
              }}>Barcha xotirani tozalash</button>
            </motion.section>
          </motion.div>
        )}
        {savedItemsOpen && (
          <motion.div className="ai-smart-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setSavedItemsOpen(false); }}>
            <motion.section className="ai-smart-modal ai-saved-modal" initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}>
              <header><div><Bookmark size={18} /><h2>Saqlangan AI materiallari</h2></div><button type="button" onClick={() => setSavedItemsOpen(false)} aria-label="Yopish"><X size={17} /></button></header>
              {toolError && <p className="ai-tool-error" role="alert">{toolError}</p>}
              <div className="ai-saved-items">
                {savedItemsLoading && <span>Yuklanmoqda...</span>}
                {!savedItemsLoading && !savedItems.length && <span>Hozircha saqlangan natija yo‘q.</span>}
                {savedItems.map((item) => (
                  <article key={item._id}>
                    <div><b>{item.title}</b><small>{item.kind} · {new Date(item.updatedAt).toLocaleDateString()}</small><p>{item.content}</p></div>
                    <button type="button" onClick={() => deleteSavedItem(item)} aria-label={`${item.title} materialini o‘chirish`}><Trash2 size={15} /></button>
                  </article>
                ))}
              </div>
            </motion.section>
          </motion.div>
        )}
        {summaryOpen && (
          <motion.div className="ai-smart-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget && !summarizing) setSummaryOpen(false); }}>
            <motion.section className="ai-smart-modal ai-summary-modal" initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}>
              <header><div><Sparkles size={18} /><h2>Suhbat xulosasi</h2></div><button type="button" onClick={() => setSummaryOpen(false)} aria-label="Yopish"><X size={17} /></button></header>
              {summarizing ? <div className="ai-summary-loading"><span className="spinner" /> Suhbat tahlil qilinmoqda...</div> : summaryError ? <p className="auth-error">{summaryError}</p> : <div className="ai-summary-content">{summary}</div>}
              {summary && <button type="button" className="ai-summary-copy" onClick={copySummary}><Copy size={15} /> Nusxalash</button>}
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
