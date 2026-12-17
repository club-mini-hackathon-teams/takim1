// Shows who is logged in on the site (the extension acts for that account) and offers a manual sync.
const $ = (id) => document.getElementById(id);
const DEFAULT_BASE = "http://localhost:3001";

function setStatus(el, text, kind, link) {
  el.textContent = text;
  el.className = "status " + (kind || "");
  if (link) {
    const a = document.createElement("a");
    a.href = link.href; a.textContent = link.text; a.target = "_blank";
    el.append(" ", a);
  }
}
const send = (msg) => new Promise((resolve) =>
  chrome.runtime.sendMessage(msg, (r) => resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : r)));

async function base() {
  const { baseUrl } = await chrome.storage.local.get("baseUrl");
  return (baseUrl || DEFAULT_BASE).replace(/\/+$/, "");
}

async function showLogin() {
  const b = await base();
  $("baseUrl").value = b;
  const me = await send({ type: "me" });
  if (me && me.ok) return setStatus($("status"), "Giriş: " + me.data.name + " (" + me.data.email + ")", "ok", { href: b + "/profile#hatirlatmalar", text: "Hatırlatmalarım" });
  if (me && me.code === "login") return setStatus($("status"), "Sitede giriş yapmamışsın; hatırlatma kurulamaz.", "err", { href: b + "/login", text: "Giriş yap" });
  setStatus($("status"), (me && me.error) || "Siteye ulaşılamadı.", "err");
}

$("syncNow").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  setStatus($("syncStatus"), "Senkronize ediliyor…");
  chrome.tabs.sendMessage(tab.id, { type: "syncNow" }, (res) => {
    if (chrome.runtime.lastError || !res) return setStatus($("syncStatus"), "Önce SRS'te GE 250 sayfasını aç.", "err");
    if (!res.ok) return setStatus($("syncStatus"), "Hata: " + res.error, "err");
    const d = res.data || {};
    setStatus($("syncStatus"), "Tamam. Kurulan: " + (d.added || []).length + ", silinen: " + (d.removed || []).length +
      ((d.unknown || []).length ? "\nSitede olmayan etkinlik: " + d.unknown.length + " (admin henüz aktarmamış)" : ""), "ok");
  });
});

$("baseUrl").addEventListener("change", async (e) => {
  const v = e.target.value.trim().replace(/\/+$/, "");
  if (v && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(v)) {
    try { await chrome.permissions.request({ origins: [new URL(v).origin + "/*"] }); } catch (err) {}
  }
  await chrome.storage.local.set({ baseUrl: v || DEFAULT_BASE });
  showLogin();
});

showLogin();
