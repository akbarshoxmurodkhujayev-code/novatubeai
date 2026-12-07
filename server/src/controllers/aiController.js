const { getVideo, getTranscript } = require("../services/youtube");
const readOpenRouterStream = require("../services/openRouterStream");
const { validateAiImages } = require("../utils/aiImageValidation");

const BASE_PROMPT = `Sen NewTube AI'san, NewTube video platformasining aqlli yordamchisi.
- Foydalanuvchi qaysi tilda yozsa (o'zbek, rus, ingliz va boshqalar), shu tilda javob ber.
- Har qanday mavzudagi savolga (dasturlash, o'qish, fan, kundalik hayot, kino va video tavsiyalari va hokazo) aniq, foydali va do'stona javob ber.
- Foydalanuvchi yuborgan rasmni ko'r va unga tegishli ravishda javob ber.
- Video yozuvi berilgan bo'lsa, yozuv va vaqtlar asosida javob ber.
- Bilmasang yoki ishonchsiz bo'lsang, shuni halol ayt, o'ylab topma.
- Javoblarni ortiqcha cho'zma; kerak bo'lganda ro'yxat va kod bloklaridan foydalan.`;

class AIError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const provider = () => {
  if (process.env.OPENROUTER_API_KEY) return "openrouter";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
};

async function post(url, headers, body, signal) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal
  });
  const data = await response.json().catch(() => ({}));
  return { r: response, data, text: data?.error?.message || data?.error || "" };
}

async function askOpenRouter(system, messages, images, signal, modelOverride, maxTokens = 300, onDelta) {
  const primaryModel = modelOverride || process.env.OPENROUTER_MODEL || "recursive/flint-v1.1:free";
  const models = modelOverride
    ? [primaryModel]
    : [...new Set([
      primaryModel,
      "recursive/flint-v1.1:free",
      "nvidia/nemotron-3.5-lightning:free",
      "nvidia/nemotron-3.5-super-vl:free"
    ])];
  const routedMessages = messages.map((message, index) => {
    if (index !== messages.length - 1 || message.role !== "user" || !images.length) return message;
    return {
      role: "user",
      content: [
        { type: "text", text: message.content },
        ...images.map((url) => ({ type: "image_url", image_url: { url } }))
      ]
    };
  });

  let lastStatus = 502;
  for (const model of models) {
    signal.throwIfAborted();
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "x-title": "NewTube AI"
      },
      body: JSON.stringify({
        model, max_tokens: maxTokens, temperature: 0.7,
        messages: [{ role: "system", content: system }, ...routedMessages],
        ...(onDelta ? { stream: true } : {})
      }),
      signal
    });
    lastStatus = response.status;
    if (response.ok) {
      if (onDelta) return (await readOpenRouterStream(response.body, onDelta)).trim();
      const data = await response.json();
      const reply = data?.choices?.[0]?.message?.content;
      if (typeof reply === "string" && reply.trim()) return reply.trim().slice(0, 12_000);
      break;
    }
    await response.body?.cancel();
    if (![404, 429, 502, 503, 529].includes(lastStatus)) break;
  }

  console.warn(JSON.stringify({ event: "ai_provider_error", provider: "openrouter", status: lastStatus }));
  if (lastStatus === 401) throw new AIError(503, "OPENROUTER_API_KEY noto'g'ri.");
  if (lastStatus === 402) throw new AIError(503, "AI servisining kredit limiti tugagan.");
  if (lastStatus === 404 || lastStatus === 400) throw new AIError(502, "AI modeli so‘rovni qabul qilmadi.");
  if (lastStatus === 429) throw new AIError(503, "AI hozir band. Birozdan keyin urinib ko'ring.");
  throw new AIError(502, "AI javob bera olmadi. Boshqa savol bilan qayta urinib ko'ring.");
}

async function askAnthropic(system, messages, images, signal, maxTokens = 1000) {
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
  const routedMessages = messages.map((message, index) => {
    if (index !== messages.length - 1 || message.role !== "user" || !images.length) return message;
    return {
      role: "user",
      content: [
        ...images.map((url) => {
          const match = /^data:(image\/[a-z.+-]+);base64,(.+)$/i.exec(url);
          return match ? { type: "image", source: { type: "base64", media_type: match[1], data: match[2] } } : null;
        }).filter(Boolean),
        { type: "text", text: message.content }
      ]
    };
  });
  const { r, data, text } = await post(
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    { model, max_tokens: maxTokens, system, messages: routedMessages },
    signal
  );
  if (!r.ok) {
    console.warn(JSON.stringify({ event: "ai_provider_error", provider: "anthropic", status: r.status }));
    if (r.status === 401) throw new AIError(503, "ANTHROPIC_API_KEY noto'g'ri.");
    if (/credit/i.test(String(text))) throw new AIError(503, "Anthropic hisobida mablag' yetarli emas.");
    if (r.status === 429 || r.status === 529) throw new AIError(503, "AI hozir band. Birozdan keyin urinib ko'ring.");
    throw new AIError(502, "AI javob bera olmadi.");
  }
  return (data.content || []).filter((block) => block.type === "text").map((block) => block.text).join("\n").trim();
}

exports.generateCompletion = async ({ system = BASE_PROMPT, messages, images = [], timeoutMs = 35000, maxTokens = 1200, signal, onDelta }) => {
  const which = provider();
  if (!which) throw new AIError(503, "AI kaliti sozlanmagan.");
  const timeout = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    if (images.length && which === "openrouter" && !process.env.OPENROUTER_VISION_MODEL) {
      throw new AIError(503, "Rasm tahlili uchun OPENROUTER_VISION_MODEL sozlanmagan.");
    }
    if (which === "openrouter") {
      return await askOpenRouter(system, messages, images, requestSignal, images.length ? process.env.OPENROUTER_VISION_MODEL : undefined, maxTokens, onDelta);
    }
    const reply = (await askAnthropic(system, messages, images, requestSignal, maxTokens)).slice(0, 12_000);
    if (onDelta && reply) onDelta(reply);
    return reply;
  } catch (error) {
    if (error instanceof AIError) throw error;
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new AIError(504, "AI javobi uchun vaqt tugadi. Qayta urinib ko‘ring.");
    console.warn(JSON.stringify({ event: "ai_request_failed", provider: which }));
    throw new AIError(502, "AI bilan aloqa o‘rnatilmadi.");
  }
};

exports.getCapabilities = (_req, res) => {
  const configured = provider();
  res.json({
    success: true,
    capabilities: {
      text: Boolean(configured),
      vision: configured === "anthropic" || (configured === "openrouter" && Boolean(process.env.OPENROUTER_VISION_MODEL)),
      videoTranscript: Boolean(process.env.YOUTUBE_API_KEY),
      research: Boolean(process.env.TAVILY_API_KEY),
      realtimeVoice: false,
      imageGeneration: false,
      audioTranscription: false,
      presentationPptx: false,
      documentFormats: ["text/plain"]
    }
  });
};

exports.chat = async (req, res) => {
  const which = provider();
  if (!which) {
    return res.status(503).json({ success: false, message: "AI kaliti sozlanmagan." });
  }

  const { messages: raw, images: imageInput, videoId = "" } = req.body || {};
  if (!Array.isArray(raw) || raw.length > 50 || raw.some((message) =>
    !message || !["user", "assistant"].includes(message.role)
    || typeof message.content !== "string" || message.content.length > 12_000
  )) return res.status(400).json({ success: false, message: "Xabarlar soni yoki hajmi chegaradan oshdi." });
  const messages = raw
    .filter((message) => message && ["user", "assistant"].includes(message.role) && typeof message.content === "string" && message.content.trim())
    .slice(-8)
    .map((message, index, history) => ({
      role: message.role,
      content: message.content.slice(0, index === history.length - 1 ? 2500 : 1500),
    }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ success: false, message: "Savol yuborilmadi" });
  }

  const { images, error: imageError } = validateAiImages(imageInput);
  if (imageError) {
    return res.status(400).json({ success: false, message: imageError });
  }

  let system = `${BASE_PROMPT}\nBugungi sana: ${new Date().toISOString().slice(0, 10)}.`;
  const signal = res.locals?.generationSignal;
  if (typeof videoId === "string" && /^[\w-]{11}$/.test(videoId)) {
    try {
      const [video, transcript] = await Promise.all([getVideo(videoId), getTranscript(videoId)]);
      system += `\n\nFoydalanuvchi hozir shu videoni ko'ryapti:
Sarlavha: ${video.title}
Kanal: ${video.channelTitle}
Tavsif: ${(video.description || "").slice(0, 1800)}`;
      if (transcript) system += `\nVideoning matnli yozuvi (ilk 12000 belgi):\n${transcript}`;
      else system += "\nBu video uchun avtomatik yozuv mavjud emas yoki ochiq olinmadi.";
    } catch { /* Video ma'lumoti bo'lmasa umumiy javob beramiz. */ }
  }

  if (signal?.aborted) return;
  const streaming = req.get?.("Accept") === "application/x-ndjson";
  const event = (data) => {
    if (signal?.aborted) return;
    if (!res.headersSent) {
      res.set("Content-Type", "application/x-ndjson; charset=utf-8");
      res.set("Cache-Control", "no-store, no-transform");
    }
    res.write(JSON.stringify(data) + "\n");
  };
  try {
    const reply = await exports.generateCompletion({
      system, messages, images, signal, maxTokens: images.length ? 650 : 300,
      onDelta: streaming ? (delta) => event({ delta }) : undefined
    });
    if (signal?.aborted) return;
    if (!reply) throw new AIError(502, "AI javobi bo‘sh qaytdi. Qayta urinib ko‘ring.");
    if (!streaming) return res.json({ success: true, reply });
    event({ done: true });
    return res.end();
  } catch (error) {
    if (signal?.aborted) return;
    const message = error instanceof AIError ? error.message : "AI bilan aloqa o‘rnatilmadi.";
    if (res.headersSent) {
      event({ error: message });
      return res.end();
    }
    return res.status(error.status || 502).json({ success: false, message });
  }
};
