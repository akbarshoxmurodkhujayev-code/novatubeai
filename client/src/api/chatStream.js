import api, { AI_REQUEST_TIMEOUT } from "./api";

export default async function streamChat(body, { signal, onDelta }) {
  const response = await fetch(api.getUri({ url: "/ai/chat" }), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(AI_REQUEST_TIMEOUT)])
  });

  if (!response.headers.get("Content-Type")?.includes("application/x-ndjson")) {
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.reply) {
      throw new Error(data?.message || "AI so‘rovi bajarilmadi. Qayta urinib ko‘ring.");
    }
    return data.reply;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error("AI javobi uzilib qoldi. Qayta urinib ko‘ring.");
      buffer += decoder.decode(value, { stream: true });
      let end;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!line) continue;
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.done) return reply.trim();
        if (typeof event.delta === "string") {
          reply += event.delta;
          onDelta(reply);
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
