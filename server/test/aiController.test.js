const test = require("node:test");
const assert = require("node:assert/strict");
const { chat } = require("../src/controllers/aiController");

const image = "data:image/png;base64,AAAA";

test("AI chat routes image requests to the configured OpenRouter vision model", async () => {
  const original = {
    apiKey: process.env.OPENROUTER_API_KEY,
    textModel: process.env.OPENROUTER_MODEL,
    visionModel: process.env.OPENROUTER_VISION_MODEL,
    fetch: global.fetch,
  };
  let requestBody;
  process.env.OPENROUTER_API_KEY = "test-key";
  process.env.OPENROUTER_MODEL = "text-model";
  process.env.OPENROUTER_VISION_MODEL = "vision-model";
  global.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Rasm tahlil qilindi." } }] }),
    };
  };

  try {
    let responseBody;
    await chat({
      body: {
        messages: [{ role: "user", content: "Bu rasmda nima bor?" }],
        images: [image],
      },
    }, {
      json: (body) => { responseBody = body; },
      status: (status) => {
        assert.fail(`Kutilmagan HTTP ${status}: ${responseBody?.message}`);
      },
    });

    assert.equal(requestBody.model, "vision-model");
    assert.deepEqual(requestBody.messages.at(-1).content, [
      { type: "text", text: "Bu rasmda nima bor?" },
      { type: "image_url", image_url: { url: image } },
    ]);
    assert.equal(responseBody.reply, "Rasm tahlil qilindi.");
  } finally {
    if (original.apiKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = original.apiKey;
    if (original.textModel === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = original.textModel;
    if (original.visionModel === undefined) delete process.env.OPENROUTER_VISION_MODEL;
    else process.env.OPENROUTER_VISION_MODEL = original.visionModel;
    global.fetch = original.fetch;
  }
});
