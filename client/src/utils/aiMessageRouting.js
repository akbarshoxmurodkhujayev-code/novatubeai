export function shouldUseVideoLookup({ hasImages, isRecommendation, isDirectPlay, isTitleOnly }) {
  return !hasImages && (isRecommendation || isDirectPlay || isTitleOnly);
}
