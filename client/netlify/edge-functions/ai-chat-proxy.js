const target = "https://newtubeai-backend.onrender.com/api/ai/chat";
const requestHeaders = ["accept", "content-type", "content-encoding", "cookie", "origin", "referer", "sec-fetch-site", "x-expected-account"];

export default async (request) => {
  if (request.method !== "POST") return;

  const headers = new Headers();
  for (const name of requestHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  try {
    // Return the upstream body directly so NDJSON reaches the browser incrementally.
    return await fetch(target, {
      method: "POST",
      headers,
      body: request.body,
      duplex: "half",
      signal: request.signal,
      redirect: "error"
    });
  } catch {
    return Response.json({ success: false, message: "AI xizmatiga ulanib bo‘lmadi. Qayta urinib ko‘ring." }, {
      status: 502,
      headers: { "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "no-store" }
    });
  }
};
