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
const browser = await chromium.launch({ headless:true, args:["--no-sandbox"], executablePath:process.env.CHROMIUM_BIN || undefined });
try {
  // Isolate real keyboard defaults from first-visit overlays and avoid live searches.
  const origin = "https://title-edit.example";
  const page = await browser.newPage();
  await page.route("**/*", async route => {
    if (route.request().url() === origin + "/") {
      return route.fulfill({ contentType:"text/html", body:
        '<input type="search" id="titleSearch"><input id="url"><input id="otherTool"><p id="protected">Decorative copy</p><script src="/protect.js"></script>' });
    }
    if (route.request().url() === origin + "/protect.js") {
      return route.fulfill({ contentType:"text/javascript", body:protect });
    }
    return route.abort();
  });
  await page.goto(origin);
  const selection = field => field.evaluate(i => [i.selectionStart, i.selectionEnd]);
  for (const id of ["titleSearch", "url", "otherTool"]) {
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
  const protectedCopy=await page.evaluate(()=>{document.activeElement?.blur();const range=document.createRange();range.selectNodeContents(document.getElementById("protected"));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new Event("selectionchange"));return selection.isCollapsed;});
  assert.ok(protectedCopy,"Decorative UI text remains protected");
  console.log("PASS title and all tool input Select All, replacement, range deletion and decorative protection.");
} finally {
  await browser.close();
}
