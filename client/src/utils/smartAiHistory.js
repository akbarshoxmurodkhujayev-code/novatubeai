import { readAiHistory, readAllAiHistory, saveAiHistory } from "./aiHistory.js";

export const AI_CATEGORIES = ["Programming", "Education", "YouTube", "Translation", "Technology", "General"];

export function readUserAiHistory(userId) {
  if (!userId) return [];
  const ownerKey = "newtube-ai-history-legacy-owner";
  let legacyOwner = localStorage.getItem(ownerKey);
  if (!legacyOwner) {
    legacyOwner = userId;
    localStorage.setItem(ownerKey, userId);
  }
  const sessions = readAllAiHistory();
  const owned = sessions.filter((session) => session.ownerId === userId || (!session.ownerId && legacyOwner === userId));
  owned.forEach((session) => {
    if (!session.ownerId) updateAiSession(session.scope, session.id, { ownerId: userId });
  });
  return owned.map((session) => ({ ...session, ownerId: userId }));
}

export function readAiMemory(userId = "local") {
  try {
    const saved = JSON.parse(localStorage.getItem(`newtube-ai-memory:${userId}`) || "{}");
    return { enabled: saved.enabled === true, items: Array.isArray(saved.items) ? saved.items : [] };
  } catch {
    return { enabled: false, items: [] };
  }
}

export function saveAiMemory(userId = "local", memory) {
  localStorage.setItem(`newtube-ai-memory:${userId}`, JSON.stringify(memory));
}

const categoryTerms = {
  Programming: /(code|coding|program|programming|javascript|typescript|react|python|html|css|bug|debug|kod|dastur|loyiha|api)/i,
  Education: /(learn|teach|lesson|study|education|course|explain|o.rg|dars|ta.lim|mavzu)/i,
  YouTube: /\b(youtube|video|shorts|channel|view|subscriber|youtub|kanal|obuna|tomosha)\b/i,
  Translation: /\b(translate|translation|tarjima|tarjima qil|inglizcha|ruscha|uzbekcha)\b/i,
  Technology: /\b(technology|tech|ai|artificial intelligence|computer|phone|internet|texnolog|sun.iy intellekt|kompyuter)\b/i,
};

export function inferAiCategory(messages = []) {
  const firstUser = messages.find((message) => message.role === "user")?.content || "";
  const category = AI_CATEGORIES.find((name) => name !== "General" && categoryTerms[name].test(firstUser));
  return category || "General";
}

export function updateAiSession(scope, sessionId, updates) {
  const sessions = readAiHistory(scope);
  const current = sessions.find((session) => session.id === sessionId);
  if (!current) return null;
  const updated = { ...current, ...updates, updatedAt: Date.now() };
  saveAiHistory(scope, sessions.map((session) => session.id === sessionId ? updated : session));
  return updated;
}

export function removeAiSessionPermanently(scope, sessionId) {
  const sessions = readAiHistory(scope);
  saveAiHistory(scope, sessions.filter((session) => session.id !== sessionId));
}

export function downloadConversationText(session) {
  const lines = [
    session.title || "NewTube AI conversation",
    `Date: ${new Date(session.createdAt || session.updatedAt).toLocaleString()}`,
    "",
  ];
  (session.messages || []).forEach((message) => {
    lines.push(`${message.role === "user" ? "You" : "NewTube AI"}:`);
    lines.push(message.content || "");
    lines.push("");
  });
  downloadBlob(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }), `${safeFilename(session.title)}.txt`);
}

export function downloadConversationPdf(session) {
  const textLines = [
    session.title || "NewTube AI conversation",
    `Date: ${new Date(session.createdAt || session.updatedAt).toLocaleString()}`,
    "",
    ...(session.messages || []).flatMap((message) => [
      `${message.role === "user" ? "You" : "NewTube AI"}:`,
      ...(message.content || "").split(/\r?\n/),
      "",
    ]),
  ];
  const wrapped = textLines.flatMap((line) => wrapPdfLine(toPdfText(line), 88));
  const pages = [];
  while (wrapped.length) pages.push(wrapped.splice(0, 48));
  if (!pages.length) pages.push([]);

  const objects = [];
  const addObject = (value) => { objects.push(value); return objects.length; };
  const catalogId = addObject("");
  const pagesId = addObject("");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = pages.map((pageLines) => {
    const commands = ["BT", "/F1 10 Tf", "48 790 Td", "14 TL"];
    pageLines.forEach((line) => commands.push(`(${escapePdf(line)}) Tj`, "T*"));
    commands.push("ET");
    const content = commands.join("\n");
    const streamId = addObject(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    return addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${streamId} 0 R >>`);
  });
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  downloadBlob(new Blob([pdf], { type: "application/pdf" }), `${safeFilename(session.title)}.pdf`);
}

function toPdfText(text) {
  return String(text)
    .replace(/[ʻ‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "?");
}

function wrapPdfLine(line, maxLength) {
  if (!line) return [""];
  const words = line.split(/\s+/);
  const result = [];
  let current = "";
  words.forEach((word) => {
    if (current && `${current} ${word}`.length > maxLength) {
      result.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  });
  if (current) result.push(current);
  return result;
}

function escapePdf(text) {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function safeFilename(title = "conversation") {
  return String(title).replace(/[<>:"/\\|?*]/g, "").trim().slice(0, 80) || "conversation";
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
