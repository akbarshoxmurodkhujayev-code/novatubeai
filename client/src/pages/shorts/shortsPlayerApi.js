let pending;

export function loadShortsPlayerApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (pending) return pending;

  const script = document.createElement("script");
  const previous = window.onYouTubeIframeAPIReady;
  const request = new Promise((resolve, reject) => {
    const timeout = window.setTimeout(fail, 10000);
    function restore() {
      window.clearTimeout(timeout);
      if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
    }
    function fail() {
      restore();
      script.remove();
      reject(new Error("YouTube pleyerini ulab bo‘lmadi."));
    }
    function ready() {
      if (!window.YT?.Player) return fail();
      restore();
      resolve(window.YT);
      previous?.();
    }
    window.onYouTubeIframeAPIReady = ready;
    script.onerror = fail;
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    document.head.append(script);
  });
  pending = request.catch((error) => { pending = null; throw error; });
  return pending;
}
