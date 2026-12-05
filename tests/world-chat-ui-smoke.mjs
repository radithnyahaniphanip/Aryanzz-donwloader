import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html");
const css=read("public/world-chat.css");
const sw=read("public/sw.js");
const script=read("public/world-chat.js");
const backend=read("src/ai-world-chat.js");
assert.ok(html.includes('/world-chat.css?v=__ARYANZZ_VERSION__'),"World Chat must load its dedicated visual stylesheet.");
assert.ok(sw.includes('/world-chat.css?v=__ARYANZZ_VERSION__'),"World Chat CSS must be cached in the PWA shell.");
for(const selector of [
  ".ary-world-chat-header",".ary-world-chat-gamebar",".ary-world-chat-rooms",
  ".ary-world-chat-feed",".ary-world-chat-message",".ary-world-chat-form",
  ".ary-world-chat-status",".ary-world-chat-emblem"
])assert.ok(css.includes(selector),"Missing World Chat UI style: "+selector);
assert.ok(css.includes("max-height:min(54vh,470px)")&&css.includes("@media(max-width:640px)"),
  "World Chat must have a bounded scrollable feed and mobile responsive layout.");
assert.ok(css.includes("prefers-reduced-motion:reduce")&&css.includes(":focus-visible"),
  "World Chat motion and controls must respect accessibility preferences.");
assert.ok(script.includes('roomLabels={global:"GLOBAL LOBBY",lounge:"LOUNGE",party:"PARTY CHANNEL",guild:"GUILD CHANNEL"}')
  &&script.includes("setPolling")&&script.includes("MAX_VISIBLE_MESSAGES=100"),
  "World Chat must retain its four channels, visibility-aware polling and bounded message feed.");
assert.ok(backend.includes("WORLD_CHAT_COST=5")&&backend.includes("WORLD_CHAT_FREE_DAILY_MESSAGES=FREE_MESSAGES")
  &&backend.includes("worldChatWibState")&&backend.includes("reserveFreeDailyMessage")
  &&backend.includes("cost:access.isFree?0:WORLD_CHAT_COST")&&script.includes("Gratis · tanpa Credits"),
  "World Chat must enforce free messages without Credits, retain paid Credits and apply server-side WIB access windows.");
console.log("PASS ARYANZZ World Chat responsive game-lobby UI, PWA cache, accessibility, rooms and server access rules.");
