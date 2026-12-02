const origin = "https://music.youtube.com";
const userAgentWeb =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
const webVersion = "1." + date + ".01.00";

function isBotChallenge(value) {
  return /sign in to confirm.{0,80}not a bot|not a bot|unusual traffic|automated queries/i
    .test(String(value || ""));
}

async function postJson(url, body, userAgent, clientId, clientVersion, visitorData) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json",
    origin,
    referer: origin + "/",
    "user-agent": userAgent,
    "x-youtube-client-name": clientId,
    "x-youtube-client-version": clientVersion
  };
  if (visitorData) headers["x-goog-visitor-id"] = visitorData;
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const text = await response.text();
  if (!response.ok) throw new Error("HTTP " + response.status + ": " + text.slice(0, 300));
  return JSON.parse(text);
}

function findSong(node) {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findSong(item);
      if (found) return found;
    }
  } else if (node && typeof node === "object") {
    const renderer = node.musicResponsiveListItemRenderer;
    if (renderer) {
      const videoId =
        renderer.playlistItemData?.videoId ||
        renderer.overlay?.musicItemThumbnailOverlayRenderer?.content
          ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
      const title =
        renderer.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer
          ?.text?.runs?.map(run => run.text || "").join("").trim();
      if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return { videoId, title: title || videoId };
      }
    }
    for (const value of Object.values(node)) {
      const found = findSong(value);
      if (found) return found;
    }
  }
  return null;
}

const searchBody = {
  context: {
    client: { clientName: "WEB_REMIX", clientVersion: webVersion, hl: "en", gl: "ID" },
    user: {}
  },
  query: "Daft Punk"
};
let search;
try {
  search = await postJson(
    origin + "/youtubei/v1/search?alt=json",
    searchBody,
    userAgentWeb,
    "67",
    webVersion,
    null
  );
} catch (error) {
  if (isBotChallenge(error.message)) {
    console.warn("SKIP YouTube Music direct playback probe: Google applied an upstream anti-bot challenge to the unauthenticated test client.");
    process.exit(0);
  }
  throw error;
}
const song = findSong(search);
if (!song) throw new Error("Search did not return a playable song item");

const profiles = [
  {
    name: "ANDROID_VR",
    id: "28",
    version: "1.43.32",
    userAgent: "com.google.android.apps.youtube.vr.oculus/1.43.32 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)",
    osName: "Android",
    osVersion: "12",
    deviceMake: "Oculus",
    deviceModel: "Quest 3",
    androidSdkVersion: "32"
  },
  {
    name: "IOS",
    id: "5",
    version: "21.26.4",
    userAgent: "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    osName: "iPhone",
    osVersion: "18.3.2.22D82",
    deviceMake: "Apple",
    deviceModel: "iPhone16,2"
  },
  {
    name: "ANDROID",
    id: "3",
    version: "21.26.364",
    userAgent: "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip",
    osName: "Android",
    osVersion: "11",
    androidSdkVersion: "30"
  }
];

const failures = [];
const botChallenges = [];
for (const profile of profiles) {
  try {
    const client = {
      clientName: profile.name,
      clientVersion: profile.version,
      hl: "en",
      gl: "ID",
      userAgent: profile.userAgent
    };
    for (const key of ["osName", "osVersion", "deviceMake", "deviceModel", "androidSdkVersion"]) {
      if (profile[key]) client[key] = profile[key];
    }
    const player = await postJson(
      origin + "/youtubei/v1/player?alt=json",
      {
        context: { client, user: {} },
        videoId: song.videoId,
        contentCheckOk: true,
        racyCheckOk: true
      },
      profile.userAgent,
      profile.id,
      profile.version,
      null
    );
    const status = player.playabilityStatus?.status || "UNKNOWN";
    if (status !== "OK") {
      const reason = player.playabilityStatus?.reason || status;
      if (isBotChallenge(reason)) botChallenges.push(profile.name + ": " + reason);
      else failures.push(profile.name + ": " + reason);
      continue;
    }
    const formats = [
      ...(player.streamingData?.adaptiveFormats || []),
      ...(player.streamingData?.formats || [])
    ];
    const audio = formats
      .filter(format =>
        String(format.mimeType || "").toLowerCase().startsWith("audio/") &&
        String(format.url || "").startsWith("https://") &&
        !format.signatureCipher &&
        !format.cipher
      )
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    let playable = false;
    for (const format of audio) {
      const stream = await fetch(format.url, {
        headers: {
          range: "bytes=0-0",
          accept: "*/*",
          referer: origin + "/",
          "user-agent": profile.userAgent
        },
        signal: AbortSignal.timeout(12000)
      });
      if (stream.status === 200 || stream.status === 206) {
        playable = true;
        break;
      }
    }
    if (playable) {
      console.log(
        "PASS YouTube Music audio stream:",
        song.title,
        "(" + song.videoId + ") via",
        profile.name
      );
      process.exit(0);
    }
    failures.push(profile.name + ": no directly playable audio URL");
  } catch (error) {
    if (isBotChallenge(error.message)) botChallenges.push(profile.name + ": " + error.message);
    else failures.push(profile.name + ": " + error.message);
  }
}
if (botChallenges.length === profiles.length && failures.length === 0) {
  console.warn("SKIP YouTube Music direct playback probe: all tested unauthenticated clients were blocked by Google's upstream anti-bot challenge.");
  for (const reason of botChallenges) console.warn("-", reason);
  process.exitCode = 0;
} else if (failures.length > 0 || botChallenges.length > 0) {
  console.warn("WARN YouTube Music search works, but direct audio stream validation did not pass.");
  for (const failure of failures) console.warn("-", failure);
  for (const reason of botChallenges) console.warn("-", reason);
  process.exitCode = 1;
}
