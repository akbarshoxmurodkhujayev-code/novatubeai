const MAX_IMAGES = 3;
const MAX_IMAGE_LENGTH = 1_500_000;
const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i;

function validateAiImages(value) {
  if (value === undefined) return { images: [], error: null };
  if (!Array.isArray(value) || value.length > MAX_IMAGES) {
    return { images: [], error: "Ko‘pi bilan 3 ta rasm yuborish mumkin." };
  }
  if (value.some((image) =>
    typeof image !== "string"
    || image.length > MAX_IMAGE_LENGTH
    || !IMAGE_DATA_URL.test(image)
  )) {
    return { images: [], error: "Rasm formati yaroqsiz yoki hajmi 1,5 MB dan katta." };
  }
  return { images: value, error: null };
}

module.exports = { validateAiImages };
