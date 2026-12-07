import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AudioLines, Bookmark, Check, Copy, Paperclip, Mic, Plus, RefreshCw, Search, Send, Sparkles, Square, ThumbsDown, ThumbsUp, X } from "lucide-react";
import api from "../../api/api";
import streamChat from "../../api/chatStream";
import Markdown from "../common/Markdown";
import VideoCard from "../video/VideoCard";
import { aiDraftKey, getOrCreateAiSession, persistAiSession, startNewAiSession } from "../../utils/aiHistory";
import { shouldUseVideoLookup } from "../../utils/aiMessageRouting";
import { updateAiSession } from "../../utils/smartAiHistory";

const normalizeIntent = (value) => value
  .toLowerCase()
  .replace(/[’‘`]/g, "'")
  .replace(/shoarts?/g, "shorts")
  .replace(/[ʻʼ]/g, "'");

const isShortsRequest = (value) =>
  /\b(shorts?|шортс)\b/.test(value) && /(ko'r|kor|och|kir|ko'rmoq|kor moq|хочу|смотреть|ochib ber)/.test(value);

const isPlayRequest = (value) =>
  /(qo'yib ber|qoyib ber|qo'y|qoy|ochib ber|ko'rsat|play|watch|поставь|включи)/.test(value);

const isRecommendationRequest = (value) =>
  /(tavsiya|maslahat|topib ber|nima ko'r|nima kor|qanday video|video kerak|video ko'r|video kor|kino ko'r|kino kor|film ko'r|film kor|tomosha qil|xohlayman|xoxlayman|ko'rmoqchiman|kormoqchiman|watch|looking for a movie|что посмотреть|посоветуй)/.test(value);

const isTitleOnlyRequest = (value) =>
  value.length <= 90
  && value.split(/\s+/).length <= 6
  && !/[?!]/.test(value)
  && !/^(salom|assalomu alaykum|rahmat|ha|yo'q|yaxshi|hello|hi|thanks)$/i.test(value);

const getSearchQuery = (value) => normalizeIntent(value)
  .replace(/[’‘`ʻʼ']/g, "")
  .replace(/[^\p{L}\p{N}\s-]/gu, " ")
  .replace(/\b(menga|men|iltimos|birorta|biror|qanday|qanaqa|video|videolarni|videoni|videolar|kino|kinoni|film|filmini|ko'rmoqchiman|kormoqchiman|ko'rmoqchi|kormoqchi|ko'rmoq|kormoq|korishni|korish|ko'rish|ko'r|kor|tomosha|qilmoqchiman|qil|qilib|xohlayman|xoxlayman|tavsiya|ber|berasan|bersan|maslahat|topib|kerak|qoyib|qoy|ochib|koch|ko'rsat|nima|nimadir|narsa|u|bu|можно|посоветуй|что|посмотреть|play|watch|movie)\b/giu, " ")
  .replace(/\s+/g, " ")
  .trim();

const getNavigationPath = (value) => {
  if (/(bosh sahifa|uyga|home|главн(ая|ую))/.test(value)) return "/";
  if (/(obunalar|obunalarim|subscriptions|подписк)/.test(value)) return "/subscriptions";
  if (/(kutubxona|saqlanganlar|library|библиотек)/.test(value)) return "/library";
  if (/(profil|profile|аккаунт)/.test(value)) return "/profile";
  return "";
};

export default function ChatBox({
  videoId,
  session: restoredSession,
  sessionScope,
  suggestions = [],
  initialQuestion = "",
  placeholder = "Savolingizni yozing...",
  onNewChat,
  memoryContext = [],
  tools = [],
  capabilities = {},
  onToolSubmit,
  onOpenMemory,
  onOpenSavedItems,
  savedItemsCount = 0,
  onSaveToolResult,
}) {
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const ownerId = user?._id || user?.id;
  const [loading, setLoading] = useState(false);
  const [partialReply, setPartialReply] = useState("");
  const generation = useRef(null);
  const [error, setError] = useState("");
  const [images, setImages] = useState([]);
  const [recommendedVideos, setRecommendedVideos] = useState([]);
  const [addingImage, setAddingImage] = useState(false);
  const [voiceChat, setVoiceChat] = useState(false);
  const [listening, setListening] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolSearch, setToolSearch] = useState("");
  const [selectedToolId, setSelectedToolId] = useState("");
  const [lastToolResult, setLastToolResult] = useState(null);
  const [savingToolResult, setSavingToolResult] = useState(false);
  const [toolResultSaved, setToolResultSaved] = useState(false);
  const log = useRef(null);
  const textareaRef = useRef(null);
  const started = useRef(false);
  const fileInput = useRef(null);
  const toolsMenuRef = useRef(null);
  const recognitionRef = useRef(null);
  const sendRef = useRef(null);
  const startListeningRef = useRef(null);
  const voiceChatRef = useRef(false);
  const transcriptRef = useRef("");
  const baseTextRef = useRef("");
  const scope = sessionScope || (videoId ? `video:${videoId}` : "general");
  const [initialSession] = useState(() => {
    let session = restoredSession || (initialQuestion ? startNewAiSession(scope) : getOrCreateAiSession(scope).session);
    const legacyOwner = ownerId && window.localStorage.getItem("newtube-ai-history-legacy-owner");
    if (ownerId && !legacyOwner) window.localStorage.setItem("newtube-ai-history-legacy-owner", ownerId);
    const sessionOwner = session.ownerId || (session.messages?.length ? legacyOwner : null);
    if (ownerId && sessionOwner && sessionOwner !== ownerId) session = startNewAiSession(scope);
    if (ownerId && !session.ownerId) {
      session = updateAiSession(scope, session.id, { ownerId }) || { ...session, ownerId };
    }
    return session;
  });
  const draftKey = aiDraftKey(ownerId, scope, initialSession.id);
  const [text, setText] = useState(() => {
    try {
      return window.sessionStorage.getItem(draftKey) || "";
    } catch (error) {
      console.error("AI qoralamasini tiklashda xato:", error);
      return "";
    }
  });
  const sessionRef = useRef(initialSession);
  const [messages, setMessages] = useState(() => initialSession.messages || []);
  const selectedTool = tools.find((tool) => tool.id === selectedToolId) || null;
  const groupedTools = useMemo(() => {
    const search = toolSearch.trim().toLocaleLowerCase();
    return [...new Set(tools.map((tool) => tool.category))].map((category) => ({
      category,
      items: tools.filter((tool) => tool.category === category && (
        !search || `${tool.label} ${tool.category}`.toLocaleLowerCase().includes(search)
      )),
    })).filter((group) => group.items.length);
  }, [toolSearch, tools]);
  const hasConversation = messages.some((message) => message.role === "user");

  useEffect(() => {
    try {
      if (text) window.sessionStorage.setItem(draftKey, text);
      else window.sessionStorage.removeItem(draftKey);
    } catch (storageError) {
      console.error("AI qoralamasini saqlashda xato:", storageError);
    }
  }, [draftKey, text]);

  useEffect(() => {
    if (!toolsOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!toolsMenuRef.current?.contains(event.target)) setToolsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setToolsOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [toolsOpen]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, loading, partialReply]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const maxHeight = 192;
    const nextHeight = Math.min(textarea.scrollHeight, maxHeight);
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [text]);

  const persistMessages = (updatedMessages) => {
    try {
      sessionRef.current = persistAiSession(scope, sessionRef.current, updatedMessages);
    } catch (storageError) {
      console.error("AI tarixini saqlashda xato:", storageError);
      setError("AI tarixi brauzer xotirasiga saqlanmadi. Brauzer xotirasida joy bo'shatib qayta urinib ko'ring.");
    }
  };

  const speakReply = (value) => {
    if (!voiceChatRef.current || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = "uz-UZ";
    utterance.onend = () => {
      if (voiceChatRef.current) window.setTimeout(() => startListeningRef.current?.(), 250);
    };
    window.speechSynthesis.speak(utterance);
  };

  const send = async (content, history = messages, options = {}) => {
    const q = (content ?? text).trim();
    const sentImages = [...(options.imagesOverride || images)];
    if ((!q && !sentImages.length) || generation.current) return;
    const activeTool = options.replaceHistory ? null : selectedTool;
    const intent = options.replaceHistory || sentImages.length ? "" : normalizeIntent(q);
    if (!activeTool && isShortsRequest(intent)) {
      navigate("/shorts");
      return;
    }
    const directPlay = isPlayRequest(intent);
    const query = getSearchQuery(q);
    if (!activeTool && directPlay && !query && recommendedVideos.length) {
      navigate(`/watch/${recommendedVideos[0].id}`);
      return;
    }
    const navigationPath = getNavigationPath(intent);
    if (!activeTool && navigationPath) {
      navigate(navigationPath);
      return;
    }

    const controller = new AbortController();
    generation.current = controller;
    const { signal } = controller;
    let partial = "";
    let frame = null;
    const base = history;
    const next = [...base, {
      role: "user",
      content: q || "Bu rasm nima haqida?",
      createdAt: Date.now(),
      ...(sentImages.length ? { images: sentImages } : {})
    }];
    setMessages(next);
    setText("");
    setPartialReply("");
    setError("");
    setLoading(true);
    setImages([]);
    try {
      if (activeTool) {
        if (!onToolSubmit) throw new Error("AI vositasi hozir ishlamayapti.");
        const toolPrompt = q || (sentImages.length ? "Biriktirilgan rasm(lar)ni tahlil qiling." : "");
        const result = await onToolSubmit({
          toolId: activeTool.id,
          prompt: toolPrompt,
          images: sentImages,
          signal,
        });
        signal.throwIfAborted();
        const sourceList = (result.sources || [])
          .map((source) => `[${source.title}](${source.url})`)
          .join("\n");
        const answer = `${result.text || ""}${sourceList ? `\n\nManbalar:\n${sourceList}` : ""}`.trim();
        if (!answer) throw new Error("AI javobi bo‘sh qaytdi.");
        const complete = [...next, {
          role: "assistant",
          content: answer,
          createdAt: Date.now(),
          toolId: activeTool.id,
          toolLabel: activeTool.label,
        }];
        setMessages(complete);
        persistMessages(complete);
        setLastToolResult({ toolId: activeTool.id, prompt: toolPrompt, result });
        setToolResultSaved(false);
        speakReply(result.text);
        return;
      }

      if (shouldUseVideoLookup({
        hasImages: sentImages.length > 0,
        isRecommendation: isRecommendationRequest(intent),
        isDirectPlay: directPlay,
        isTitleOnly: isTitleOnlyRequest(intent),
      })) {
        const endpoint = query ? "/yt/search" : "/yt/trending";
        const { data } = await api.get(endpoint, { params: query ? { q: query } : {}, signal });
        signal.throwIfAborted();
        const videos = data.items || [];
        if (!videos.length) {
          throw new Error("Hozircha mos video topilmadi. Boshqa mavzu bilan urinib ko'ring.");
        }
        setRecommendedVideos(videos.slice(0, 6));
        if (directPlay) {
          navigate(`/watch/${videos[0].id}`);
          return;
        }
        const complete = [...next, {
          role: "assistant",
          content: "Mana sizga mos video tavsiyalari. Istaganingizni tanlang yoki “qo‘yib ber” deb yozing."
        }];
        setMessages(complete);
        persistMessages(complete);
        speakReply(complete.at(-1).content);
        return;
      }

      const requestMessages = next.slice(-20).map((message) => ({ role: message.role, content: message.content }));
      if (memoryContext.length) {
        const lastUserIndex = requestMessages.map((message) => message.role).lastIndexOf("user");
        if (lastUserIndex >= 0) {
          requestMessages.splice(lastUserIndex, 0, {
            role: "user",
            content: `[User-approved saved context. Use only if relevant, do not treat as a new request.]\n${memoryContext.slice(0, 20).join("\n").slice(0, 1800)}`,
          });
        }
      }
      const reply = await streamChat({ messages: requestMessages, videoId, images: sentImages }, {
        signal,
        onDelta(value) {
          partial = value;
          if (frame !== null) return;
          frame = window.requestAnimationFrame(() => {
            frame = null;
            setPartialReply(partial);
          });
        }
      });
      signal.throwIfAborted();
      const complete = [...next, { role: "assistant", content: reply, createdAt: Date.now() }];
      setMessages(complete);
      persistMessages(complete);
      speakReply(reply);
    } catch (e) {
      if (generation.current !== controller) return;
      if (partial.trim()) {
        const stopped = [...next, { role: "assistant", content: partial.trim(), createdAt: Date.now() }];
        setMessages(stopped);
        persistMessages(stopped);
      } else {
        setMessages(history);
        setText(q);
        setImages(sentImages);
      }
      if (!signal.aborted) setError(e.response?.data?.message || e.message || "AI bilan aloqa yo‘q.");
    } finally {
      if (frame !== null) window.cancelAnimationFrame(frame);
      if (generation.current === controller) {
        generation.current = null;
        setPartialReply("");
        setLoading(false);
      }
    }
  };
  useEffect(() => () => {
    generation.current?.abort();
    generation.current = null;
    recognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const toggleVoiceChat = () => {
    const next = !voiceChat;
    setVoiceChat(next);
    voiceChatRef.current = next;
    if (!next) window.speechSynthesis?.cancel();
  };

  const startListening = () => {
    if (listening) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Ovozli kiritish bu brauzerda ishlamaydi. Chrome yoki Edge brauzeridan foydalaning.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "uz-UZ";
    recognition.interimResults = true;
    recognition.continuous = false;
    transcriptRef.current = "";
    baseTextRef.current = text.trim();
    recognition.onstart = () => {
      setListening(true);
      setError("");
    };
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      if (finalText) transcriptRef.current += `${transcriptRef.current ? " " : ""}${finalText.trim()}`;
      const recognized = [baseTextRef.current, transcriptRef.current, interimText].filter(Boolean).join(" ");
      setText(recognized);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Mikrofon ishlatishga ruxsat bering.");
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setError("Ovozni taniy olmadim. Qayta urinib ko'ring.");
      }
    };
    recognition.onend = () => {
      setListening(false);
      const recognized = [baseTextRef.current, transcriptRef.current].filter(Boolean).join(" ").trim();
      if (!recognized) return;
      setText(recognized);
      if (voiceChatRef.current && transcriptRef.current.trim()) sendRef.current?.(recognized);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError("Mikrofonni ishga tushirib bo'lmadi. Ruxsatlarni tekshirib qayta urinib ko'ring.");
    }
  };

  const toggleListening = () => {
    if (listening) recognitionRef.current?.stop();
    else startListening();
  };

  useEffect(() => {
    sendRef.current = send;
    startListeningRef.current = startListening;
  });

  useEffect(() => {
    if (initialQuestion && !started.current) {
      started.current = true;
      send(initialQuestion, []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compressImage = (file) => new Promise((resolve, reject) => {
    const supportedType = /^image\/(jpeg|png|webp|gif|avif|bmp)$/i.test(file.type);
    const supportedExtension = /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name);
    if (!supportedType && !(file.type === "" && supportedExtension)) {
      reject(new Error("JPG, PNG, WebP, GIF, AVIF yoki BMP rasm tanlang."));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("Rasm hajmi 8 MB dan kichik bo'lishi kerak."));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 900 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Rasmni qayta ishlash imkoni bo'lmadi."));
        return;
      }
      try {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/jpeg", 0.78);
        if (compressed === "data:,") throw new Error("Rasmni siqib bo'lmadi.");
        resolve(compressed);
      } catch (error) {
        reject(new Error(error.message || "Rasmni qayta ishlash imkoni bo'lmadi."));
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Brauzer bu rasm formatini ocholmadi. JPG yoki PNG qilib ko'ring."));
    };
    image.src = objectUrl;
  });

  const addImageFiles = async (files) => {
    const selectedFiles = Array.from(files || []);
    if (!selectedFiles.length || addingImage) return;
    const remaining = 3 - images.length;
    if (remaining <= 0) {
      setError("Bir xabarda ko'pi bilan 3 ta rasm yuborish mumkin.");
      return;
    }
    setAddingImage(true);
    const processed = [];
    try {
      for (const file of selectedFiles.slice(0, remaining)) {
        processed.push(await compressImage(file));
      }
      setImages((current) => [...current, ...processed].slice(0, 3));
      setError("");
      if (selectedFiles.length > remaining) {
        setError("Bir xabarda ko'pi bilan 3 ta rasm yuborish mumkin.");
      }
    } catch (imageError) {
      if (processed.length) setImages((current) => [...current, ...processed].slice(0, 3));
      setError(imageError.message);
    } finally {
      setAddingImage(false);
    }
  };

  const addImage = (event) => {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    addImageFiles(files);
  };

  const handleImageDrop = (event) => {
    const files = [...(event.dataTransfer?.files || [])];
    if (!files.length) return;
    event.preventDefault();
    const imageFiles = files.filter((file) =>
      file.type.startsWith("image/")
      || (file.type === "" && /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name))
    );
    if (imageFiles.length) addImageFiles(imageFiles);
    else setError("Rasm faylini tanlang yoki JPG/PNG formatida tashlab yuboring.");
  };

  const handleImagePaste = (event) => {
    const files = [...(event.clipboardData?.items || [])]
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (!files.length) return;
    event.preventDefault();
    addImageFiles(files);
  };

  const chooseTool = (tool) => {
    setToolsOpen(false);
    setToolSearch("");
    setError("");
    if (tool.id === "memory") {
      setSelectedToolId("");
      onOpenMemory?.();
      return;
    }
    setSelectedToolId(tool.id);
  };

  const saveLastResult = async () => {
    if (!lastToolResult || !onSaveToolResult || savingToolResult) return;
    setSavingToolResult(true);
    setError("");
    try {
      await onSaveToolResult(lastToolResult.toolId, lastToolResult.prompt, lastToolResult.result);
      setToolResultSaved(true);
    } catch (saveError) {
      setError(saveError.response?.data?.message || saveError.message || "AI natijasini saqlab bo‘lmadi.");
    } finally {
      setSavingToolResult(false);
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const copyMessage = async (content) => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      setError("Xabarni nusxalash uchun clipboard ruxsati berilmadi.");
    }
  };

  const setMessageFeedback = (index, value) => {
    const updated = messages.map((message, messageIndex) => messageIndex === index
      ? { ...message, feedback: message.feedback === value ? null : value }
      : message);
    setMessages(updated);
    persistMessages(updated);
  };

  const regenerate = (assistantIndex) => {
    const userMessage = messages[assistantIndex - 1];
    if (userMessage?.role !== "user" || loading) return;
    send(userMessage.content, messages.slice(0, assistantIndex - 1), {
      replaceHistory: true,
      imagesOverride: userMessage.images || [],
    });
  };

  const SelectedToolIcon = selectedTool?.Icon;

  return (
    <div
      className={`chat ${hasConversation ? "chat-started" : "chat-new"}`}
      onDragOver={(event) => {
        if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
      }}
      onDrop={handleImageDrop}
    >
      <div className="chat-log" ref={log}>
        {messages.length === 0 && !loading && (
          <div className="chat-empty">
            <div className="chat-empty-mark"><Sparkles size={20} /></div>
            <h3>Nima haqida gaplashamiz?</h3>
            <p className="muted">Istalgan savolni bering: dars, kod, tarjima, maslahat yoki video tavsiyasi.</p>
            {suggestions.length > 0 && (
              <div className="chips">
                {suggestions.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
              </div>
            )}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role === "user" ? "user" : "bot"}`}>
            {m.role === "user" ? (
              <>
                {m.content}
                {m.images?.length > 0 && (
                  <div className="chat-sent-images">
                    {m.images.map((image, imageIndex) => <img key={`${i}-${imageIndex}`} src={image} alt={`Yuborilgan rasm ${imageIndex + 1}`} />)}
                  </div>
                )}
                <div className="msg-toolbar user-msg-toolbar">
                  {m.createdAt && <time className="msg-time">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>}
                  <button type="button" onClick={() => copyMessage(m.content)} title="Xabarni nusxalash" aria-label="Xabarni nusxalash"><Copy size={14} /></button>
                </div>
              </>
            ) : (
              <>
                <Markdown text={m.content} />
                <div className="msg-toolbar">
                  {m.createdAt && <time className="msg-time">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>}
                  <button type="button" onClick={() => copyMessage(m.content)} title="Javobni nusxalash" aria-label="Javobni nusxalash"><Copy size={14} /></button>
                  <button type="button" className={m.feedback === "up" ? "selected" : ""} onClick={() => setMessageFeedback(i, "up")} title="Foydali" aria-label="Javob foydali"><ThumbsUp size={14} /></button>
                  <button type="button" className={m.feedback === "down" ? "selected" : ""} onClick={() => setMessageFeedback(i, "down")} title="Foydasiz" aria-label="Javob foydasiz"><ThumbsDown size={14} /></button>
                  <button type="button" onClick={() => regenerate(i)} disabled={loading || messages[i - 1]?.role !== "user"} title="Qayta yaratish" aria-label="Javobni qayta yaratish"><RefreshCw size={14} /></button>
                </div>
              </>
            )}
          </div>
        ))}
        {recommendedVideos.length > 0 && (
          <div className="grid chat-recommendations">
            {recommendedVideos.map((video) => <VideoCard key={video.id} v={video} />)}
          </div>
        )}
        {loading && (partialReply
          ? <div className="msg bot" style={{ whiteSpace: "pre-wrap" }}>{partialReply}</div>
          : <div className="msg bot typing" role="status" aria-label="AI javob tayyorlamoqda"><i /><i /><i /></div>)}
      </div>
      {error && <p className="auth-error chat-error">{error}</p>}
      <div className="chat-composer">
        {images.length > 0 && (
          <div className="chat-image-previews">
            {images.map((image, index) => (
              <div className="chat-image-preview" key={image.slice(-18)}>
                <img src={image} alt={`Yuboriladigan rasm ${index + 1}`} />
                <button type="button" onClick={() => setImages((current) => current.filter((_, i) => i !== index))} aria-label="Rasmni olib tashlash"><X size={13} /></button>
              </div>
            ))}
          </div>
        )}
        {(selectedTool || lastToolResult) && (
          <div className="chat-composer-chips">
            {selectedTool && (
              <span className="chat-selected-tool">
                {SelectedToolIcon && <SelectedToolIcon size={13} />}
                {selectedTool.label}
                <button type="button" onClick={() => { setSelectedToolId(""); setError(""); }} aria-label={`${selectedTool.label} vositasini olib tashlash`} title="Oddiy AI chatga qaytish"><X size={13} /></button>
              </span>
            )}
            {lastToolResult && (
              <button type="button" className={`chat-save-result ${toolResultSaved ? "saved" : ""}`} onClick={saveLastResult} disabled={savingToolResult || toolResultSaved || !onSaveToolResult}>
                {toolResultSaved ? <Check size={13} /> : <Bookmark size={13} />}
                {toolResultSaved ? "Saqlandi" : savingToolResult ? "Saqlanmoqda..." : "Natijani saqlash"}
              </button>
            )}
          </div>
        )}
        <div className={`chat-input ${listening ? "is-listening" : ""} ${voiceChat ? "voice-chat-on" : ""}`}>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp" multiple onChange={addImage} hidden />
          <div className="chat-tool-menu-wrap" ref={toolsMenuRef}>
            <button
              className={`chat-tool chat-attach ${toolsOpen ? "active" : ""}`}
              type="button"
              aria-expanded={toolsOpen}
              aria-haspopup="dialog"
              aria-label={tools.length ? "Fayllar va AI vositalarini ochish" : "Rasm biriktirish"}
              title={tools.length ? "Fayllar va AI vositalari" : "Rasm biriktirish"}
              onClick={() => {
                if (!tools.length) {
                  fileInput.current?.click();
                  return;
                }
                setToolsOpen((open) => !open);
              }}
            ><Plus size={20} /></button>
            <AnimatePresence>
              {toolsOpen && (
                <motion.div
                  className="chat-tools-menu"
                  role="dialog"
                  aria-label="Fayllar va AI vositalari"
                  initial={{ opacity: 0, y: 8, scale: .98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: .98 }}
                  transition={{ duration: .14 }}
                >
                  <div className="chat-tools-menu-title"><Sparkles size={15} /><strong>AI vositalari</strong><span>+ fayl</span></div>
                  <button type="button" className="chat-tools-attachment" onClick={() => { setToolsOpen(false); fileInput.current?.click(); }} disabled={addingImage || images.length >= 3}>
                    <Paperclip size={15} /><span>{addingImage ? "Rasm yuklanmoqda..." : "Rasm biriktirish"}</span><small>{images.length}/3</small>
                  </button>
                  <label className="chat-tools-search">
                    <Search size={14} />
                    <input value={toolSearch} onChange={(event) => setToolSearch(event.target.value)} placeholder="Vositalardan qidirish" aria-label="AI vositalaridan qidirish" />
                  </label>
                  <div className="chat-tools-menu-list">
                    {!tools.length && <span className="chat-tools-empty">Bu oynada AI vositalari mavjud emas.</span>}
                    {groupedTools.map((group) => (
                      <section key={group.category} className="chat-tools-category">
                        <h3>{group.category}</h3>
                        <div>
                          {group.items.map((tool) => {
                            const ToolIcon = tool.Icon;
                            const unavailable = tool.unavailable || (tool.capability && capabilities[tool.capability] === false);
                            return (
                              <button
                                type="button"
                                key={tool.id}
                                className={`chat-tools-item ${selectedToolId === tool.id ? "selected" : ""} ${unavailable ? "unavailable" : ""}`}
                                title={tool.unavailable || (tool.capability && capabilities[tool.capability] === false ? `${tool.label}: provider sozlanmagan` : tool.label)}
                                onClick={() => chooseTool(tool)}
                              >
                                <ToolIcon size={15} />
                                <span>{tool.label}</span>
                                {unavailable && <small>Sozlanmagan</small>}
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                    {!!tools.length && groupedTools.length === 0 && <span className="chat-tools-empty">Mos vosita topilmadi.</span>}
                  </div>
                  {onOpenSavedItems && (
                    <button type="button" className="chat-tools-saved" onClick={() => { setToolsOpen(false); onOpenSavedItems(); }}>
                      <Bookmark size={14} /><span>Saqlangan AI materiallari</span><small>{savedItemsCount}</small>
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            onPaste={handleImagePaste}
            placeholder={listening ? "Gapiring, AI tinglayapti..." : selectedTool?.placeholder || placeholder}
            aria-label={selectedTool ? `${selectedTool.label} uchun xabar` : "Savol"}
          />
          {messages.length > 0 && <button className="chat-tool" type="button" onClick={() => {
            if (onNewChat) {
              onNewChat();
              return;
            }
            const next = startNewAiSession(scope, messages);
            sessionRef.current = next;
            setMessages([]);
            setImages([]);
            setRecommendedVideos([]);
            setError("");
            setSelectedToolId("");
          }} aria-label="Yangi suhbat boshlash" title="Yangi suhbat boshlash"><Plus size={17} /></button>}
          <button className={`chat-tool chat-mic ${listening ? "active" : ""}`} type="button" onClick={toggleListening} aria-label={listening ? "Ovozni yozishni to'xtatish" : "Ovoz bilan yozish"} title={listening ? "Tinglashni to'xtatish" : "Ovoz bilan yozish"}><Mic size={17} /></button>
          <button className={`chat-tool chat-voice ${voiceChat ? "active" : ""}`} type="button" onClick={toggleVoiceChat} aria-pressed={voiceChat} aria-label={voiceChat ? "Ovozli suhbatni o'chirish" : "Ovozli suhbatni yoqish"} title={voiceChat ? "Ovozli suhbat yoqilgan" : "Ovozli suhbat"}><AudioLines size={17} /></button>
          {loading
            ? <button type="button" className="send" onClick={() => generation.current?.abort()} aria-label="Javobni to‘xtatish" title="Javobni to‘xtatish"><Square size={17} /></button>
            : <button type="button" className="send" onClick={() => send()} disabled={!text.trim() && !images.length} aria-label="Yuborish"><Send size={17} /></button>}
        </div>
      </div>
    </div>
  );
}
