// Local-only Chromium check. Set CHROMIUM_BIN for a system binary and
// PLAYWRIGHT_MODULE to an installed Playwright module path if needed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const from = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(from && isAbsolute(from) ? pathToFileURL(from).href : from || "playwright");
const protect = await readFile(new URL("../public/text-protection.js", import.meta.url));
const doc = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
assert.match(doc, /<input\b[^>]*\bid="titleSearch"/, "Regression must cover the actual title-field ID");
const browser = await chromium.launch({ headless:true, executablePath:process.env.CHROMIUM_BIN || undefined });
try {
  // Isolate real keyboard defaults from first-visit overlays and avoid live searches.
  const origin = "https://title-edit.example";
  const page = await browser.newPage();
  await page.route("**/*", async route => {
    if (route.request().url() === origin + "/") {
      return route.fulfill({ contentType:"text/html", body:
        '<input type="search" id="titleSearch"><input id="url"><input id="protected"><script src="/protect.js"></script>' });
    }
    if (route.request().url() === origin + "/protect.js") {
      return route.fulfill({ contentType:"text/javascript", body:protect });
    }
    return route.abort();
  });
  await page.goto(origin);
  const selection = field => field.evaluate(i => [i.selectionStart, i.selectionEnd]);
  for (const id of ["titleSearch", "url"]) {
    const field = page.locator("#" + id);
    await field.focus();
    await page.keyboard.type("Alpha Sample");
    await page.keyboard.press("ControlOrMeta+a");
    assert.deepEqual(await selection(field), [0,12], id + " should allow ordinary Select All");
    await page.keyboard.type("Omega Sample");
    assert.equal(await field.inputValue(), "Omega Sample", id + " should replace selected text");
    await page.keyboard.press("End");
    await page.keyboard.press("Shift+Home");
    assert.deepEqual(await selection(field), [0,12], id + " should retain a keyboard selection");
    await page.keyboard.press("Backspace");
    assert.equal(await field.inputValue(), "", id + " should clear selected text");
  }
  const protectedField = page.locator("#protected");
  await protectedField.focus();
  await page.keyboard.type("Restricted");
  await page.keyboard.press("ControlOrMeta+a");
  assert.deepEqual(await selection(protectedField), [10,10], "Unrelated text protection must not be weakened");
  console.log("PASS title field Select All, replace, keyboard-range deletion, and unchanged control protections.");
} finally {
  await browser.close();
}
