const SESSION_MS = 30 * 60 * 1000;
const newSessionId = () => `ai-${Date.now()}-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`;

export function aiDraftKey(userId, scope, sessionId) {
  return `newtube-ai-draft:${userId || "local"}:${scope || "general"}:${sessionId}`;
}

export function aiHistoryKey(scope = "general") {
  return `newtube-ai-history:${scope || "general"}`;
}

export function readAiHistory(scope = "general") {
  try {
    const saved = JSON.parse(localStorage.getItem(aiHistoryKey(scope)) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function readAllAiHistory() {
  const all = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key?.startsWith("newtube-ai-history:")) continue;
    const scope = key.slice("newtube-ai-history:".length) || "general";
    try {
      const sessions = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(sessions)) {
        all.push(...sessions.map((session) => ({ ...session, scope })));
      }
    } catch {
      continue;
    }
  }
  return all.filter((session) => session.messages?.length).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveAiHistory(scope, sessions) {
  localStorage.setItem(aiHistoryKey(scope), JSON.stringify(sessions.slice(0, 30)));
  window.dispatchEvent(new CustomEvent("newtube-ai-history-change", { detail: { scope } }));
}

export function getOrCreateAiSession(scope = "general") {
  const now = Date.now();
  const sessions = readAiHistory(scope);
  const active = sessions.find((session) => session.active);

  if (!active) {
    const session = { id: newSessionId(), title: "Yangi suhbat", messages: [], active: true, createdAt: now, updatedAt: now };
    saveAiHistory(scope, [session, ...sessions.map((item) => ({ ...item, active: false }))]);
    return { session, sessions: [session, ...sessions] };
  }

  if (now - active.updatedAt >= SESSION_MS && active.messages.length) {
    const next = { id: newSessionId(), title: "Yangi suhbat", messages: [], active: true, createdAt: now, updatedAt: now };
    const archived = sessions.map((item) => item.id === active.id ? { ...item, active: false, updatedAt: now } : item);
    saveAiHistory(scope, [next, ...archived]);
    return { session: next, sessions: [next, ...archived] };
  }

  return { session: active, sessions };
}

export function persistAiSession(scope, session, messages) {
  const now = Date.now();
  const firstUser = messages.find((message) => message.role === "user")?.content || "";
  const cleanTitle = firstUser.replace(/\s+/g, " ").trim();
  const title = cleanTitle.length > 34 ? `${cleanTitle.slice(0, 34)}...` : cleanTitle || "Yangi suhbat";
  const updated = { ...session, title, messages: messages.slice(-50), active: true, updatedAt: now };
  const sessions = readAiHistory(scope);
  const next = [updated, ...sessions.filter((item) => item.id !== session.id).map((item) => ({ ...item, active: false }))];
  saveAiHistory(scope, next);
  return updated;
}

export function startNewAiSession(scope = "general", existingMessages = []) {
  const now = Date.now();
  const sessions = readAiHistory(scope);
  const active = sessions.find((session) => session.active);
  const archived = active?.messages?.length
    ? sessions.map((item) => item.id === active.id ? { ...item, active: false, updatedAt: now, messages: existingMessages?.length ? existingMessages : item.messages } : item)
    : sessions.map((item) => ({ ...item, active: false }));
  const next = { id: newSessionId(), title: "Yangi suhbat", messages: [], active: true, createdAt: now, updatedAt: now };
  saveAiHistory(scope, [next, ...archived]);
  return next;
}

export function openAiSession(scope, sessionId) {
  const now = Date.now();
  const sessions = readAiHistory(scope);
  const selected = sessions.find((session) => session.id === sessionId);
  if (!selected) return null;
  const next = sessions.map((session) => ({ ...session, active: session.id === sessionId, updatedAt: session.id === sessionId ? now : session.updatedAt }));
  saveAiHistory(scope, next);
  return { ...selected, active: true, updatedAt: now };
}

export function clearAiScope(scope) {
  saveAiHistory(scope, []);
}

export function clearAllAiHistory() {
  const keys = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith("newtube-ai-history:")) keys.push(key);
  }
  keys.forEach((key) => localStorage.removeItem(key));
  window.dispatchEvent(new CustomEvent("newtube-ai-history-change", { detail: { scope: "all" } }));
}
