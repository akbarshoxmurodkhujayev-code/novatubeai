const routes = {
  tutor: { tool: "tutor" },
  planner: { tool: "planner" },
  writer: { tool: "writer" },
  "image-analysis": { tool: "vision", capability: "vision", needsImage: true },
  ocr: { tool: "vision", capability: "vision", needsImage: true, prompt: "Extract all legible text from the attached image(s), preserving line breaks and language." },
  "image-compare": { tool: "vision", capability: "vision", needsImage: true, minImages: 2, prompt: "Compare the attached images and describe meaningful similarities and differences." },
  video: { tool: "video", capability: "videoTranscript", needsVideo: true },
  "video-summary": { tool: "video", capability: "videoTranscript", needsVideo: true, prompt: "Summarize the available transcript of this video." },
  "video-questions": { tool: "video", capability: "videoTranscript", needsVideo: true, prompt: "Answer the user's question using only the available video transcript." },
  "subtitle-translation": { tool: "video", capability: "videoTranscript", needsVideo: true, prompt: "Translate the available video transcript into the language requested by the user." },
  presentation: { tool: "presentation" },
  document: { tool: "document" },
  quiz: { tool: "quiz" },
  flashcards: { tool: "flashcards" },
  study: { tool: "study" },
  summarize: { tool: "summarize" },
};

export const AI_TOOL_ROUTE_IDS = Object.keys(routes);

export function getAiToolRequest(toolId, prompt, images = [], videoId) {
  const route = routes[toolId];
  if (!route) throw new Error("AI vositasi tanlanmagan.");
  if (route.unavailable) throw new Error(route.unavailable);
  if (route.needsImage && images.length < (route.minImages || 1)) {
    throw new Error(route.minImages > 1 ? "Taqqoslash uchun kamida ikkita rasm biriktiring." : "Bu vosita uchun rasmni + menyusidan biriktiring.");
  }
  if (route.needsVideo && !videoId) throw new Error("Video vositalari uchun NewTube’dagi video sahifasidan AI’ni oching.");
  return {
    tool: route.tool,
    capability: route.capability,
    prompt: route.prompt ? `${route.prompt} ${prompt}`.trim() : prompt,
    ...(route.needsImage ? { images } : {}),
    ...(route.needsVideo ? { videoId } : {}),
  };
}
