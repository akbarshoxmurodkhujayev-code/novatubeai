async function readOpenRouterStream(body, onDelta) {
  if (!body) throw new Error("missing response stream");
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    if (buffer.length > 262_144) throw new Error("upstream event too large");
    let end;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end).trimEnd();
      buffer = buffer.slice(end + 1);
      if (!line.startsWith("data:")) continue;
      const value = line.slice(5).trimStart();
      if (value === "[DONE]") return reply;
      const event = JSON.parse(value);
      const choice = event.choices?.[0];
      if (event.error || choice?.finish_reason === "error") throw new Error("upstream stream error");
      if (typeof choice?.delta?.content === "string") {
        const delta = choice.delta.content.slice(0, 12_000 - reply.length);
        reply += delta;
        if (delta) onDelta(delta);
        if (reply.length >= 12_000) return reply;
      }
    }
  }
  throw new Error("upstream stream closed early");
}

module.exports = readOpenRouterStream;
