const AIWorkspaceItem = require("../models/AIWorkspaceItem");
const { getVideo, getTranscript } = require("../services/youtube");
const { generateCompletion } = require("./aiController");
const { validateAiImages } = require("../utils/aiImageValidation");

const isMongoId = (id) => /^[a-f\d]{24}$/i.test(id);
const toolInstructions = {
  tutor: "Act as a patient multilingual tutor. Explain step by step, adapt to the requested level, use examples, then ask one short check-for-understanding question.",
  planner: "Create a practical plan with clear tasks, priorities, realistic dates or durations, milestones, and measurable next steps. Never claim calendar reminders were created.",
  writer: "Help draft, edit, translate, localize, shorten, or expand the supplied text. Preserve requested meaning and tone. Return only the useful result and brief notes when needed.",
  quiz: "Create a quiz from the supplied topic or material. Include multiple-choice, true/false, and short-answer questions where appropriate. Put the answer key and explanations in a clearly separated section so the learner can avoid spoilers.",
  flashcards: "Create concise study flashcards from the supplied topic or material. Format each as numbered Front and Back pairs, with accurate facts and no invented source claims.",
  summarize: "Summarize only the supplied content. Include a short overview, key points, important terms, and conclusions. Say when the supplied content is insufficient.",
  study: "Run an interactive study session: explain the concept briefly, ask one question at a time, wait for the learner's answer, then check it and explain mistakes constructively.",
  document: "Work only with the document text provided. Explain it, extract key information, summarize, or rewrite it according to the user's request. Never imply that an unsupported file format was parsed.",
  presentation: "Create a slide-by-slide presentation outline with concise titles and bullets, an opening and conclusion, and speaker notes when useful. Clearly return editable text; do not claim a PPTX was exported.",
  vision: "Analyze only the image content actually attached to this request. Describe uncertainty and do not claim OCR accuracy or details that are not visible.",
  video: "Analyze only the supplied video transcript. Do not claim to have watched the video, and do not invent chapter timestamps because this transcript has no timestamp data.",
};

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

exports.runTool = async (req, res) => {
  const tool = String(req.body?.tool || "");
  const prompt = String(req.body?.prompt || "").trim();
  const context = String(req.body?.context || "").trim();
  const { images, error: imageError } = validateAiImages(req.body?.images);
  const allowedTools = new Set([...Object.keys(toolInstructions), "research", "video"]);
  if (!allowedTools.has(tool)) return sendError(res, 400, "AI vositasi tanlovi noto‘g‘ri.");
  if (!prompt || prompt.length > 8000 || context.length > 20000) {
    return sendError(res, 400, "Topshiriq 1–8 000 belgi, material esa 20 000 belgidan oshmasin.");
  }
  if (tool === "vision" && (!Array.isArray(images) || !images.length)) {
    return sendError(res, 400, "Rasm tahlili uchun rasm biriktiring.");
  }
  if (imageError) return sendError(res, 400, imageError);

  let promptContext = context;
  if (tool === "video") {
    const videoId = String(req.body?.videoId || "");
    if (!/^[\w-]{11}$/.test(videoId)) return sendError(res, 400, "Video sahifasidan video tanlang.");
    try {
      const [transcript, video] = await Promise.all([getTranscript(videoId), getVideo(videoId)]);
      if (!transcript) return sendError(res, 422, "Bu video uchun foydalanish mumkin bo‘lgan subtitr/transkript topilmadi; video mazmuni tahlil qilinmadi.");
      promptContext = `Video sarlavhasi: ${video.title}\nKanal: ${video.channelTitle}\nMAVJUD TRANSKRIPT (tahlil faqat shu matnga asoslanadi):\n${transcript.slice(0, 12000)}`;
    } catch (error) {
      return sendError(res, error.status || 502, error.status ? error.message : "Video transkriptini yuklab bo‘lmadi.");
    }
  }

  if (tool === "research") {
    const key = process.env.TAVILY_API_KEY;
    if (!key) return sendError(res, 503, "Internet tadqiqoti hozircha mavjud emas: serverda TAVILY_API_KEY sozlanmagan.");
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      let response;
      try {
        response = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ api_key: key, query: prompt, search_depth: "basic", max_results: 5, include_answer: false }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) return sendError(res, response.status === 401 ? 503 : 502, "Internet qidiruv provayderi so‘rovni bajara olmadi.");
      const data = await response.json();
      const results = Array.isArray(data.results) ? data.results.slice(0, 5) : [];
      if (!results.length) return sendError(res, 404, "Qidiruvda ishonchli natija topilmadi.");
      const sourceContext = results.map((item, index) => `[${index + 1}] ${item.title}\nURL: ${item.url}\n${String(item.content || "").slice(0, 1200)}`).join("\n\n");
      const reply = await generateCompletion({
        system: "Research assistant. Summarize only the supplied search result snippets. Distinguish supported claims from uncertainty. Cite sources using the supplied numeric labels; never invent citations.",
        messages: [{ role: "user", content: `${prompt}\n\nSearch results:\n${sourceContext}` }],
        timeoutMs: 35000,
        maxTokens: 1400,
      });
      return res.json({
        success: true,
        tool,
        result: reply,
        sources: results.flatMap((item) => {
          try {
            const url = new URL(item.url);
            return ["http:", "https:"].includes(url.protocol) ? [{ title: String(item.title || "Search result").slice(0, 300), url: url.toString() }] : [];
          } catch {
            return [];
          }
        }),
      });
    } catch (error) {
      return sendError(res, error.status || 502, error.status ? error.message : "Internet tadqiqoti bajarilmadi.");
    }
  }

  if (tool === "vision" && images.length > 0) promptContext = `${context}\n\nAnalyze the attached image(s), not the filenames.`;
  const userContent = [prompt, promptContext && `\n\nProvided material:\n${promptContext}`].filter(Boolean).join("");
  try {
    const result = await generateCompletion({
      system: `${toolInstructions[tool] || "Answer the user using only the supplied context."}\nRespond in the language used by the user. Never fabricate sources.`,
      messages: [{ role: "user", content: userContent }],
      images,
      timeoutMs: 35000,
      maxTokens: 1800,
    });
    if (!result) return sendError(res, 502, "AI javobi bo‘sh qaytdi.");
    return res.json({ success: true, tool, result });
  } catch (error) {
    return sendError(res, error.status || 502, error.status ? error.message : "AI vositasi so‘rovni bajara olmadi.");
  }
};

exports.listItems = async (req, res) => {
  const kind = String(req.query.kind || "");
  const allowed = ["plan", "document", "presentation", "quiz", "flashcards", "summary", "study", "research"];
  if (kind && !allowed.includes(kind)) return sendError(res, 400, "Material turi noto‘g‘ri.");
  const filter = { user: req.user._id };
  if (kind) filter.kind = kind;
  const items = await AIWorkspaceItem.find(filter).sort({ updatedAt: -1 }).limit(100).lean();
  return res.json({ success: true, items });
};

exports.createItem = async (req, res) => {
  const { kind, title, content, metadata } = req.body || {};
  const allowed = ["plan", "document", "presentation", "quiz", "flashcards", "summary", "study", "research"];
  if (!allowed.includes(kind) || typeof title !== "string" || !title.trim() || title.length > 160 || typeof content !== "string" || !content.trim() || content.length > 50000) {
    return sendError(res, 400, "Saqlanadigan natija noto‘g‘ri yoki belgilangan hajmdan katta.");
  }
  const safeMetadata = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata : {};
  if (JSON.stringify(safeMetadata).length > 4000) return sendError(res, 400, "Saqlanadigan qo‘shimcha ma’lumot hajmi juda katta.");
  const item = await AIWorkspaceItem.create({
    user: req.user._id,
    kind,
    title: title.trim(),
    content,
    metadata: safeMetadata,
  });
  return res.status(201).json({ success: true, item });
};

exports.updateItem = async (req, res) => {
  if (!isMongoId(req.params.id)) return sendError(res, 400, "Material ID noto‘g‘ri.");
  const { title, content } = req.body || {};
  const updates = {};
  if (typeof title === "string" && title.trim() && title.length <= 160) updates.title = title.trim();
  if (typeof content === "string" && content.trim() && content.length <= 50000) updates.content = content;
  if (!Object.keys(updates).length) return sendError(res, 400, "O‘zgartirish uchun yaroqli maydon topilmadi.");
  const item = await AIWorkspaceItem.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!item) return sendError(res, 404, "Saqlangan AI materiali topilmadi.");
  return res.json({ success: true, item });
};

exports.deleteItem = async (req, res) => {
  if (!isMongoId(req.params.id)) return sendError(res, 400, "Material ID noto‘g‘ri.");
  const item = await AIWorkspaceItem.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!item) return sendError(res, 404, "Saqlangan AI materiali topilmadi.");
  return res.json({ success: true });
};
