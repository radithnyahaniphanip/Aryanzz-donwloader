import assert from "node:assert/strict";
import { MembershipStore } from "../src/membership-store.js";

const values = new Map();
const storage = {
  get: async key => values.get(key),
  put: async (key, value) => { values.set(key, value); },
  delete: async key => { values.delete(key); },
  list: async ({ prefix = "", limit = 100 } = {}) =>
    new Map([...values.entries()].filter(([key]) => key.startsWith(prefix)).slice(0, limit))
};
const store = new MembershipStore({ storage }, {});
const hostToken = "a".repeat(64);
const viewerToken = "b".repeat(64);
const episodeUrl = "https://anichin.ro/renegade-immortal-episode-168";

function request(path, token, method = "GET", body = null) {
  const headers = { cookie: "aryanzz_device_lock=" + token };
  if (body) headers["content-type"] = "application/json";
  return new Request("https://worker.test" + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined
  });
}

const unauthorized = await store.fetch(new Request("https://worker.test/api/tube/nobar/rooms"));
assert.equal(unauthorized.status, 401, "Nobar room endpoints require a device identity");

const createdResponse = await store.fetch(request("/api/tube/nobar/rooms", hostToken, "POST", {
  episodeUrl,
  title: "Nobar Renegade Immortal",
  seriesTitle: "Renegade Immortal",
  episodeTitle: "Episode 168",
  displayName: "Host",
  maxParticipants: 4
}));
assert.equal(createdResponse.status, 201);
const created = await createdResponse.json();
assert.equal(created.ok, true);
assert.match(created.room.code, /^[A-F0-9]{6}$/);
assert.equal(created.room.isHost, true);
assert.equal(created.room.episodeUrl, episodeUrl);
const code = created.room.code;

const listedResponse = await store.fetch(request("/api/tube/nobar/rooms", hostToken));
const listed = await listedResponse.json();
assert.equal(listed.count, 1, "Active rooms must be discoverable");
assert.equal(listed.rooms[0].code, code);
assert.equal(Object.hasOwn(listed.rooms[0], "episodeUrl"), false, "Public room discovery must not expose the full episode URL");
assert.equal(Object.hasOwn(listed.rooms[0], "participants"), false, "Public room discovery must not expose participant names");
const beforeAnonymousDiscovery = (await storage.get("tube-nobar:room:" + code)).updatedAt;
await store.fetch(request("/api/tube/nobar/rooms", "e".repeat(64)));
const afterAnonymousDiscovery = (await storage.get("tube-nobar:room:" + code)).updatedAt;
assert.equal(afterAnonymousDiscovery, beforeAnonymousDiscovery, "Public room discovery must not rewrite room activity timestamps");

const unjoinedRoomResponse = await store.fetch(request("/api/tube/nobar/room?code=" + code, viewerToken));
assert.equal(unjoinedRoomResponse.status, 403, "Unjoined devices must not read participant lists or room chat");

const joinedResponse = await store.fetch(request("/api/tube/nobar/join", viewerToken, "POST", {
  code, displayName: "Viewer"
}));
assert.equal(joinedResponse.status, 200);
const joined = await joinedResponse.json();
assert.equal(joined.room.participantCount, 2);
assert.equal(joined.room.isHost, false, "The viewer must not inherit host permissions");

const viewerRoomResponse = await store.fetch(request("/api/tube/nobar/room?code=" + code, viewerToken));
const viewerRoom = await viewerRoomResponse.json();
assert.equal(viewerRoom.ok, true);
assert.equal(viewerRoom.room.participantCount, 2);

const hostStateResponse = await store.fetch(request("/api/tube/nobar/state", hostToken, "POST", {
  code, status: "playing", positionMs: 12500
}));
assert.equal(hostStateResponse.status, 200);
const hostState = await hostStateResponse.json();
assert.equal(hostState.room.status, "playing");
assert.equal(hostState.room.positionMs, 12500);

const forbiddenState = await store.fetch(request("/api/tube/nobar/state", viewerToken, "POST", {
  code, status: "paused", positionMs: 0
}));
assert.equal(forbiddenState.status, 403, "Only the host may update room playback state");

const chatResponse = await store.fetch(request("/api/tube/nobar/chat", viewerToken, "POST", {
  code, message: "Siap mulai!"
}));
assert.equal(chatResponse.status, 201);
const chat = await chatResponse.json();
assert.equal(chat.message.sender, "Viewer");
assert.equal(chat.message.message, "Siap mulai!");

const chatListResponse = await store.fetch(request("/api/tube/nobar/chat?code=" + code, hostToken));
const chatList = await chatListResponse.json();
assert.equal(chatList.messages.length, 1);

const leftResponse = await store.fetch(request("/api/tube/nobar/leave", viewerToken, "POST", { code }));
assert.equal(leftResponse.status, 200);
const left = await leftResponse.json();
assert.equal(left.room.participantCount, 1);

const nextHostToken = "d".repeat(64);
const nextJoinResponse = await store.fetch(request("/api/tube/nobar/join", nextHostToken, "POST", {
  code, displayName: "Next host"
}));
assert.equal(nextJoinResponse.status, 200);
const hostLeaveResponse = await store.fetch(request("/api/tube/nobar/leave", hostToken, "POST", { code }));
assert.equal(hostLeaveResponse.status, 200);
const promotedRoom = await (await store.fetch(request("/api/tube/nobar/room?code=" + code, nextHostToken))).json();
assert.equal(promotedRoom.ok, true);
assert.equal(promotedRoom.room.isHost, true, "The next active participant must become host after the original host leaves");
assert.equal(promotedRoom.room.participants[0].role, "host");

const invalidEpisode = await store.fetch(request("/api/tube/nobar/rooms", "c".repeat(64), "POST", {
  episodeUrl: "https://evil.example/renegade-immortal-episode-168"
}));
assert.equal(invalidEpisode.status, 400, "Room creation must reject unapproved episode domains");

const closedResponse = await store.fetch(request("/api/tube/nobar/close", nextHostToken, "POST", { code }));
assert.equal(closedResponse.status, 200);
const emptyRooms = await (await store.fetch(request("/api/tube/nobar/rooms", hostToken))).json();
assert.equal(emptyRooms.count, 0, "Closing a room must remove it from the active room list");

console.log("ARYANZZ Tube Nobar room creation, join, host handoff, host permissions, chat, presence, source validation and close checks passed.");
