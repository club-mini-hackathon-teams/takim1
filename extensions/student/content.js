// Isolated-world content script (student). Reads ONLY the GE 250 page,
// sends the full list of registered srs_ids to the background, shows toasts.
(function () {
  "use strict";
  if (window.__bilkentStudentLoaded) return;
  window.__bilkentStudentLoaded = true;
  const SRS = globalThis.BilkentSRS;
  const KEY = "bilkentActivitiesPending";
  let lastSignature = null;
  let timer = null;

  // ---------- toast (shadow DOM, site style) ----------
  let toastHost = null;
  function toast(text, kind) {
    if (!document.body) return;
    if (!toastHost || !toastHost.isConnected) {
      toastHost = document.createElement("div");
      toastHost.setAttribute("data-bilkent-activities", "toast");
      toastHost.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
      const root = toastHost.attachShadow({ mode: "open" });
      root.innerHTML = `<style>
        .t{font:14px Inter,system-ui,sans-serif;color:#1f1a14;background:#f6f1e6;border:2px solid #1f1a14;
           box-shadow:2px 2px 0 #1f1a14;padding:10px 14px;margin-top:8px;max-width:340px;border-radius:4px}
        .t.ok{border-left:8px solid #d9a62e}.t.err{border-left:8px solid #b3412c}
        b{display:block;font-size:12px;letter-spacing:.04em;text-transform:uppercase;margin-bottom:2px}
      </style><div id="w"></div>`;
      document.body.appendChild(toastHost);
    }
    const w = toastHost.shadowRoot.getElementById("w");
    const el = document.createElement("div");
    el.className = "t " + (kind || "ok");
    el.innerHTML = "<b>Bilkent Activities</b>";
    el.appendChild(document.createTextNode(text));
    w.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  }

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : res));
      } catch (e) { resolve({ ok: false, error: String(e) }); }
    });
  }

  function readPending() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { return null; }
  }

  // ---------- sync ----------
  async function sync(force) {
    if (!SRS.isGe250Page(document)) return { ok: false, error: "GE 250 sayfası değil" };
    const events = SRS.findEventRows(document);
    if (SRS.SELECTORS.requireEventRowsForSync && events.length === 0) return { ok: false, error: "Etkinlik satırı bulunamadı" };
    const registered = events.filter((e) => e.registered);
    const srs_ids = registered.map((e) => e.srs_id).sort();
    const signature = srs_ids.join(",");
    if (!force && signature === lastSignature) return { ok: true, skipped: true };
    lastSignature = signature;
    const titles = {};
    for (const e of events) titles[e.srs_id] = e.title;
    const res = await send({ type: "sync", srs_ids, titles });
    if (!res || !res.ok) {
      lastSignature = null;
      toast("Senkronizasyon başarısız: " + ((res && res.error) || "bilinmeyen hata"), "err");
      return res;
    }
    const d = res.data || {};
    const pending = readPending();
    if (pending) {
      const full = (pending.alerts || []).some((a) => SRS.SELECTORS.fullAlertText.test(a));
      if (pending.action === "register" && full && !srs_ids.includes(pending.srs_id)) toast("Etkinlik dolu, hatırlatma kurulmadı.", "err");
      sessionStorage.removeItem(KEY);
    }
    if (d.summary && d.summary.length) d.summary.forEach((s) => toast(s));
    else if (force) toast(srs_ids.length + " kayıtlı GE 250 etkinliği senkronize edildi.");
    return res;
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => sync(false), 1000);
  }

  // ---------- instant feedback from main-world.js ----------
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.source !== "bilkent-activities") return;
    const m = e.data;
    if (m.kind === "confirm" && m.answer && m.click) {
      if (m.click.action === "register") toast("Kayıt gönderildi, SRS sonucu bekleniyor…");
      else toast("İptal gönderildi, SRS sonucu bekleniyor…");
    } else if (m.kind === "alert" && SRS.SELECTORS.fullAlertText.test(m.message || "")) {
      const p = readPending();
      if (!p || p.action === "register") toast("Etkinlik dolu, hatırlatma kurulmadı.", "err");
      sessionStorage.removeItem(KEY);
      schedule();
    }
  });

  // ---------- popup "Şimdi senkronize et" ----------
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== "syncNow") return false;
    if (!SRS.isGe250Page(document) || SRS.findEventRows(document).length === 0) return false; // let the right frame answer
    sync(true).then((r) => sendResponse(r || { ok: true }));
    return true;
  });

  function start() {
    schedule();
    new MutationObserver((muts) => {
      if (muts.every((m) => toastHost && (m.target === toastHost || toastHost.contains(m.target) || Array.from(m.addedNodes).includes(toastHost)))) return;
      schedule();
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
