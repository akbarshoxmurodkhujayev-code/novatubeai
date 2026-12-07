export const fmtViews = (n = 0) =>
  n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + " mln" : n >= 1e3 ? Math.round(n / 1e3) + " ming" : String(n);

export const fmtCount = (value) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("uz-UZ", {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(Number(value));
};

export const combineCounts = (youtubeCount, newTubeCount) => {
  const youtube = Number.isFinite(Number(youtubeCount)) ? Number(youtubeCount) : 0;
  const newTube = Number.isFinite(Number(newTubeCount)) ? Number(newTubeCount) : 0;
  return youtube + newTube;
};

export const fmtDuration = (s = 0) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
};

export const timeAgo = (iso) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  const units = [[31536000, "yil"], [2592000, "oy"], [604800, "hafta"], [86400, "kun"], [3600, "soat"], [60, "daqiqa"]];
  for (const [sec, label] of units) if (d >= sec) return `${Math.floor(d / sec)} ${label} oldin`;
  return "hozirgina";
};
