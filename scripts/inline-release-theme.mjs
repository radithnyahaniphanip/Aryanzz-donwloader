import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// These four files contain first-paint design and not user data. Keep the
// original cascade positions and use the same bytes as the source CSS. A
// navigation, even from an older active service worker, cannot render the
// legacy blue shell simply because one stylesheet times out or is unavailable.
export function inlineReleaseTheme(html, publicRoot) {
  for (const name of ["arya-glass-bento.css", "ary-neutral-surfaces.css", "owner.css", "workspace-library.css"]) {
    const escaped = name.replaceAll(".", "\\.");
    const link = new RegExp('<link\\s+rel=["\']stylesheet["\']\\s+href=["\']/' + escaped + '(?:\\?[^"\']*)?["\']\\s*/?>', "gi");
    html = html.replace(link, () => {
      const css = readFileSync(resolve(publicRoot, name), "utf8");
      if (/<\/style/i.test(css) || /@import\s/i.test(css)) {
        throw new Error("Inline theme contains an unsupported HTML terminator or CSS import: " + name);
      }
      return '<style data-ary-release-theme="' + name + '">\n' + css + '\n</style>';
    });
  }
  return html;
}
