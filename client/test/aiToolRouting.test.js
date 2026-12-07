import test from "node:test";
import assert from "node:assert/strict";
import { AI_TOOL_ROUTE_IDS, getAiToolRequest } from "../src/utils/aiToolRouting.js";

test("every plus-menu tool has an explicit route or an honest unavailable state", () => {
  const expected = [
    "tutor", "planner", "writer", "memory",
    "image-analysis", "ocr", "image-compare", "video", "video-summary",
    "video-questions", "subtitle-translation", "presentation",
    "document", "quiz", "flashcards", "study", "summarize",
  ];
  assert.deepEqual([...AI_TOOL_ROUTE_IDS, "memory"].sort(), expected.sort());
});

test("text tools route to their matching backend modules", () => {
  for (const [toolId, tool] of Object.entries({
    tutor: "tutor",
    planner: "planner",
    writer: "writer",
    presentation: "presentation",
    document: "document",
    quiz: "quiz",
    flashcards: "flashcards",
    study: "study",
    summarize: "summarize",
  })) {
    assert.equal(getAiToolRequest(toolId, "prompt").tool, tool, toolId);
  }
});

test("vision tools require attached images and map to the vision backend", () => {
  assert.throws(() => getAiToolRequest("image-analysis", "Describe"), /rasm/i);
  assert.throws(() => getAiToolRequest("ocr", "Read"), /rasm/i);
  assert.throws(() => getAiToolRequest("image-compare", "Compare", ["one"]), /ikkita rasm/i);
  assert.deepEqual(
    getAiToolRequest("image-analysis", "Describe", ["image-data"]),
    { tool: "vision", capability: "vision", prompt: "Describe", images: ["image-data"] }
  );
  assert.equal(getAiToolRequest("ocr", "Please", ["image-data"]).tool, "vision");
  assert.equal(getAiToolRequest("image-compare", "Please", ["one", "two"]).tool, "vision");
});

test("video tools require a selected video and use transcript-backed backend", () => {
  for (const id of ["video", "video-summary", "video-questions", "subtitle-translation"]) {
    assert.throws(() => getAiToolRequest(id, "prompt"), /video sahifasidan/i, id);
    const request = getAiToolRequest(id, "prompt", [], "abcdefghijk");
    assert.equal(request.tool, "video");
    assert.equal(request.videoId, "abcdefghijk");
    assert.equal(request.capability, "videoTranscript");
  }
});

test("unavailable features are not exposed as active routes", () => {
  for (const id of ["research", "image-generator", "realtime-voice", "audio-transcription"]) {
    assert.ok(!AI_TOOL_ROUTE_IDS.includes(id), `${id} must not appear in the tool menu`);
    assert.throws(() => getAiToolRequest(id, "prompt"), /tanlanmagan/i, id);
  }
  assert.throws(() => getAiToolRequest("unknown", "prompt"), /tanlanmagan/i);
});
