import test from "node:test";
import assert from "node:assert/strict";
import { shouldUseVideoLookup } from "../src/utils/aiMessageRouting.js";

test("image-only messages are sent to AI instead of being treated as video discovery", () => {
  assert.equal(shouldUseVideoLookup({
    hasImages: true,
    isRecommendation: false,
    isDirectPlay: false,
    isTitleOnly: true,
  }), false);
});

test("text-only recommendation and title requests can still use video discovery", () => {
  assert.equal(shouldUseVideoLookup({
    hasImages: false,
    isRecommendation: true,
    isDirectPlay: false,
    isTitleOnly: false,
  }), true);
  assert.equal(shouldUseVideoLookup({
    hasImages: false,
    isRecommendation: false,
    isDirectPlay: false,
    isTitleOnly: true,
  }), true);
});
