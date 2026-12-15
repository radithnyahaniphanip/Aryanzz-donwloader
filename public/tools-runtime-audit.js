/* ARYANZZ Tools Runtime Audit
 * Checks menu-to-panel wiring after asynchronously injected tools have loaded.
 * This deliberately does not claim to test third-party APIs or backend actions.
 */
(() => {
  "use strict";
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const styleId = "ary-tools-audit-style";
  const buttonId = "aryToolsAuditRun";
  const statusId = "aryToolsAuditStatus";

  function installStyle() {
    if ($( "#" + styleId)) return;
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      .ary-tools-audit{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0 4px;padding:12px 14px;border:1px solid rgba(106,190,220,.22);border-radius:16px;background:linear-gradient(120deg,rgba(25,54,78,.72),rgba(19,27,49,.72));backdrop-filter:blur(14px)}
      .ary-tools-audit button{border:1px solid rgba(106,220,224,.35);border-radius:12px;padding:10px 14px;background:linear-gradient(120deg,#245b72,#334b83);color:#f2fbff;font-weight:800;cursor:pointer;transition:transform .18s,box-shadow .18s}
      .ary-tools-audit button:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(54,190,210,.18)}
      .ary-tools-audit button:disabled{opacity:.6;cursor:wait;transform:none}
      .ary-tools-audit-status{flex:1;min-width:180px;margin:0;color:#b8c8dc;font-size:12px;line-height:1.55}
      .ary-tools-audit-status[data-state="ok"]{color:#79e6b6}
      .ary-tools-audit-status[data-state="warn"]{color:#ffd18a}
      .ary-tools-audit-report{grid-column:1/-1;width:100%;margin:4px 0 0;padding:10px 12px;border-radius:12px;background:rgba(3,10,20,.42);color:#c7d7e9;font-size:12px;line-height:1.6}
      .ary-tools-audit-report ul{margin:6px 0 0;padding-left:20px}
      .ary-tools-audit-report li[data-state="warn"]{color:#ffd18a}
      @media(prefers-reduced-motion:reduce){.ary-tools-audit button{transition:none}.ary-tools-audit button:hover{transform:none}}
    `;
    document.head.append(style);
  }

  function inspect() {
    const grid = $("#toolGrid");
    if (!grid) return { error: "Pusat Alat belum dimuat." };
    const cards = $$(".tool[data-panel]", grid);
    const rows = cards.map(card => {
      const panelId = card.dataset.panel || "";
      const title = $("b", card)?.textContent?.trim() || panelId || "Alat tanpa nama";
      const panel = document.getElementById(panelId);
      let state = panel && panel.classList.contains("panel") ? "ok" : "warn";
      let detail = state === "ok" ? "Panel tersedia" : "Panel tujuan tidak ditemukan";
      if (state === "ok" && panelId === "v1LightTools") {
        const subTool = card.dataset.v1ltOpen || "";
        const view = subTool && panel.querySelector('[data-v1lt-view="' + CSS.escape(subTool) + '"]');
        if (subTool && !view) {
          state = "warn";
          detail = "Panel utama ada; modul alat belum terpasang atau belum selesai dimuat";
        } else if (subTool) detail = "Panel dan modul alat tersedia";
      }
      return { title, panelId, state, detail };
    });
    const missing = rows.filter(row => row.state !== "ok");
    const ready = rows.length - missing.length;
    const unique = new Set(rows.map(row => row.panelId));
    return { rows, ready, missing, total: rows.length, destinations: unique.size };
  }

  function render(report, host) {
    const status = $("#" + statusId, host);
    const old = $(".ary-tools-audit-report", host);
    old?.remove();
    if (report.error) {
      status.textContent = report.error;
      status.dataset.state = "warn";
      return;
    }
    status.textContent = report.missing.length
      ? report.ready + "/" + report.total + " tujuan menu terhubung. " + report.missing.length + " perlu diperiksa."
      : report.total + "/" + report.total + " tujuan menu terhubung.";
    status.dataset.state = report.missing.length ? "warn" : "ok";
    const detail = document.createElement("div");
    detail.className = "ary-tools-audit-report";
    const summary = document.createElement("strong");
    summary.textContent = "Hasil pemeriksaan: " + report.ready + " siap · " + report.missing.length + " bermasalah · " + report.destinations + " panel tujuan.";
    detail.append(summary);
    if (report.missing.length) {
      const list = document.createElement("ul");
      report.missing.forEach(row => {
        const item = document.createElement("li");
        item.dataset.state = "warn";
        item.textContent = row.title + " (" + row.panelId + "): " + row.detail;
        list.append(item);
      });
      detail.append(list);
    } else {
      const note = document.createElement("p");
      note.textContent = "Semua kartu menu memiliki panel tujuan. Pemeriksaan ini belum menguji API eksternal, proses unduhan, atau aksi backend.";
      detail.append(note);
    }
    host.append(detail);
  }

  function install() {
    const heading = $(".v674-tools-head", $("#allTools"));
    if (!heading || $("#" + buttonId)) return false;
    installStyle();
    const host = document.createElement("section");
    host.className = "ary-tools-audit";
    host.setAttribute("aria-label", "Pemeriksaan koneksi menu alat");
    const button = document.createElement("button");
    button.id = buttonId;
    button.type = "button";
    button.textContent = "Periksa koneksi menu alat";
    const status = document.createElement("p");
    status.id = statusId;
    status.className = "ary-tools-audit-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Periksa apakah setiap kartu alat terhubung ke panel yang benar.";
    button.addEventListener("click", () => {
      button.disabled = true;
      button.textContent = "Memeriksa…";
      status.textContent = "Memeriksa panel dan modul yang sudah dimuat…";
      status.dataset.state = "";
      window.setTimeout(() => {
        render(inspect(), host);
        button.disabled = false;
        button.textContent = "Periksa ulang";
      }, 250);
    });
    host.append(button, status);
    heading.after(host);
    return true;
  }

  function boot() {
    if (install()) return;
    const observer = new MutationObserver(() => {
      if (install()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 30000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
