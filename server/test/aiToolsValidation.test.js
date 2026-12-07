const test = require("node:test");
const assert = require("node:assert/strict");
const { runTool, createItem } = require("../src/controllers/aiToolsController");
const memory = require("../src/controllers/aiMemoryController");
const { getCapabilities, generateCompletion } = require("../src/controllers/aiController");
const { validateAiImages } = require("../src/utils/aiImageValidation");

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("AI tools reject unknown modules before provider calls", async () => {
  const res = response();
  await runTool({ body: { tool: "code-assistant", prompt: "test" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test("AI tools require a prompt and an image for vision requests", async () => {
  const noPrompt = response();
  await runTool({ body: { tool: "tutor", prompt: " " } }, noPrompt);
  assert.equal(noPrompt.statusCode, 400);

  const noImage = response();
  await runTool({ body: { tool: "vision", prompt: "What is shown?" } }, noImage);
  assert.equal(noImage.statusCode, 400);
});

test("AI tools reject unsupported or oversized image input", async () => {
  const res = response();
  await runTool({
    body: {
      tool: "tutor",
      prompt: "Explain this",
      images: ["data:text/plain;base64,SGVsbG8="],
    },
  }, res);
  assert.equal(res.statusCode, 400);
});

test("AI image validation accepts compressed image data and rejects invalid or oversized payloads", () => {
  const image = `data:image/jpeg;base64,${"A".repeat(128)}`;
  assert.deepEqual(validateAiImages([image]), { images: [image], error: null });
  assert.match(validateAiImages(["data:text/plain;base64,QQ=="]).error, /formati/i);
  assert.match(validateAiImages([`data:image/jpeg;base64,${"A".repeat(1_500_001)}`]).error, /hajmi/i);
  assert.match(validateAiImages([image, image, image, image]).error, /3 ta/i);
});

test("research reports missing configuration instead of returning fabricated results", async () => {
  const previous = process.env.TAVILY_API_KEY;
  delete process.env.TAVILY_API_KEY;
  try {
    const res = response();
    await runTool({ body: { tool: "research", prompt: "Current weather" } }, res);
    assert.equal(res.statusCode, 503);
    assert.match(res.body.message, /TAVILY_API_KEY/);
  } finally {
    if (previous !== undefined) process.env.TAVILY_API_KEY = previous;
  }
});

test("saved workspace items and memories validate before database writes", async () => {
  const itemRes = response();
  await createItem({ body: { kind: "plan", title: "", content: "x" } }, itemRes);
  assert.equal(itemRes.statusCode, 400);

  const memoryRes = response();
  await memory.create({ body: { text: " " } }, memoryRes);
  assert.equal(memoryRes.statusCode, 400);
});

test("capabilities never advertise unsupported realtime, image, or transcription services", () => {
  const res = response();
  getCapabilities({}, res);
  assert.equal(res.body.capabilities.realtimeVoice, false);
  assert.equal(res.body.capabilities.imageGeneration, false);
  assert.equal(res.body.capabilities.audioTranscription, false);
});

test("AI completion fails clearly when no provider is configured", async () => {
  const previousOpenRouter = process.env.OPENROUTER_API_KEY;
  const previousAnthropic = process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    await assert.rejects(
      generateCompletion({ messages: [{ role: "user", content: "Hello" }] }),
      (error) => error.status === 503 && /kaliti sozlanmagan/i.test(error.message)
    );
  } finally {
    if (previousOpenRouter !== undefined) process.env.OPENROUTER_API_KEY = previousOpenRouter;
    if (previousAnthropic !== undefined) process.env.ANTHROPIC_API_KEY = previousAnthropic;
  }
});
