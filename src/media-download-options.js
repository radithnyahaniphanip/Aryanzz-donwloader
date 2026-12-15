// Explicit output choices shared by the Worker and the self-hosted media API.
export const EXACT_VIDEO_HEIGHTS = Object.freeze([144,180,240,360,480,720,1080,1440,2160,4320]);
export const MP3_TARGET_BITRATES = Object.freeze([128,192,256,320]);

function exactNumber(value, allowed, fallback, label) {
  if (value == null || value === "auto") return fallback;
  const raw = typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
  if (/^[1-9]\d*$/.test(raw) && allowed.includes(Number(raw))) return Number(raw);
  throw new Error(label + " tidak didukung. Pilih salah satu kualitas yang tersedia.");
}

export function exactDownloadOptions({ mode, quality, bitrate } = {}) {
  if (mode != null && !["auto","audio","video"].includes(mode)) {
    throw new Error("Format unduhan tidak didukung. Pilih MP4 atau MP3.");
  }
  if (mode === "audio") {
    return { mode, audioBitrate: exactNumber(bitrate, MP3_TARGET_BITRATES, 192, "Bitrate MP3") };
  }
  return { mode: "video", height: exactNumber(quality, EXACT_VIDEO_HEIGHTS, 720, "Resolusi MP4") };
}
