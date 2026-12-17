// Admin content script: on the SRS GE 250 page, parse all events and offer
// "Siteye aktar" (POST /api/srs_events via the background worker).
(function () {
  "use strict";
  if (window.__bilkentAdminLoaded) return;
  window.__bilkentAdminLoaded = true;
  const SRS = globalThis.BilkentSRS;
  let events = [];
  let host = null, root = null, timer = null, busy = false;

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : res));
      } catch (e) { resolve({ ok: false, error: String(e) }); }
    });
  }

  function toPayload(e) {
    const o = { srs_id: e.srs_id, title: e.title, starts_at: e.starts_at };
    if (e.description) o.description = e.description;
    if (e.location) o.location = e.location;
    if (e.ends_at) o.ends_at = e.ends_at;
    if (e.category) o.category = e.category;
    return o;
  }

  function panel() {
    if (host && host.isConnected) return root;
    host = document.createElement("div");
    host.setAttribute("data-bilkent-activities", "admin-panel");
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
    root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      .p{font:14px Inter,system-ui,sans-serif;color:#1f1a14;background:#f6f1e6;border:2px solid #1f1a14;
         box-shadow:2px 2px 0 #1f1a14;padding:12px 14px;width:280px;border-radius:4px}
      b{display:block;font-size:12px;letter-spacing:.04em;text-transform:uppercase;margin-bottom:6px}
      button{margin-top:8px;background:#d9a62e;color:#1f1a14;border:2px solid #1f1a14;box-shadow:2px 2px 0 #1f1a14;
         padding:6px 12px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;border-radius:4px}
      button:disabled{opacity:.6;cursor:default}
      .x{float:right;margin:0;padding:0 6px;box-shadow:none;background:transparent;border:0}
      .msg{margin-top:8px;font-size:13px;white-space:pre-line;max-height:160px;overflow:auto}
      .err{color:#b3412c}.ok{color:#2f6b2f}
    </style><div class="p"><button class="x" id="x" title="Kapat">×</button><b>Bilkent Activities</b>
      <div id="count"></div><button id="go">Siteye aktar</button><div id="msg" class="msg"></div></div>`;
    root.getElementById("go").addEventListener("click", () => doImport(false));
    root.getElementById("x").addEventListener("click", () => host.remove());
    document.body.appendChild(host);
    return root;
  }

  function setMsg(text, kind) {
    const m = panel().getElementById("msg");
    m.textContent = text;
    m.className = "msg " + (kind || "");
  }

  async function doImport(auto) {
    if (busy || !events.length) return;
    busy = true;
    const btn = panel().getElementById("go");
    btn.disabled = true;
    setMsg(auto ? "Otomatik aktarılıyor…" : "Aktarılıyor…");
    const res = await send({ type: "import", events: events.map(toPayload) });
    busy = false;
    btn.disabled = false;
    if (!res || !res.ok) return setMsg("Hata: " + ((res && res.error) || "bilinmeyen"), "err");
    const d = res.data || {};
    const errs = (d.errors || []).map((e) => e.srs_id + ": " + [].concat(e.messages || []).join(", "));
    setMsg((d.imported != null ? d.imported : (d.events || []).length) + " etkinlik aktarıldı." + (errs.length ? "\nHatalar:\n" + errs.join("\n") : ""), errs.length ? "err" : "ok");
    try { sessionStorage.setItem("bilkentActivitiesImported", signature()); } catch (e) {}
  }

  function signature() {
    return events.map((e) => e.srs_id + "@" + e.starts_at).sort().join(",");
  }

  async function scan() {
    if (!SRS.isGe250Page(document)) return;
    const found = SRS.findEventRows(document);
    if (!found.length) return;
    const changed = found.length !== events.length || found.some((e, i) => !events[i] || events[i].srs_id !== e.srs_id);
    events = found;
    panel().getElementById("count").textContent = events.length + " GE 250 etkinliği bulundu";
    if (!changed) return;
    const { autoImport } = await chrome.storage.local.get("autoImport");
    let done = null;
    try { done = sessionStorage.getItem("bilkentActivitiesImported"); } catch (e) {}
    if (autoImport && done !== signature()) doImport(true);
  }

  function schedule() { clearTimeout(timer); timer = setTimeout(scan, 1000); }

  function start() {
    scan();
    new MutationObserver((muts) => {
      if (host && muts.every((m) => m.target === host || host.contains(m.target) || Array.from(m.addedNodes).includes(host))) return;
      schedule();
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
