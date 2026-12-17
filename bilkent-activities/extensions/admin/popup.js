// Clicking the icon: check the login on the site, check the tab is SRS GE 250, then import its Activities.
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
const ask = (tabId, msg) => new Promise((resolve) =>
  chrome.tabs.sendMessage(tabId, msg, (r) => resolve(chrome.runtime.lastError ? null : r)));

async function run() {
  const { baseUrl } = await chrome.storage.local.get("baseUrl");
  const base = (baseUrl || DEFAULT_BASE).replace(/\/+$/, "");
  $("baseUrl").value = base;

  const me = await send({ type: "me" });
  if (!me || !me.ok) {
    if (me && me.code === "login") return setStatus($("status"), "Sitede giriş yapmamışsın.", "err", { href: base + "/login", text: "Giriş yap" });
    return setStatus($("status"), (me && me.error) || "Siteye ulaşılamadı.", "err");
  }
  if (!me.data.is_admin) return setStatus($("status"), me.data.name + " yönetici değil; aktarım sadece yöneticiler içindir.", "err");
  setStatus($("status"), "Giriş: " + me.data.name, "ok");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const page = tab && (await ask(tab.id, { type: "collectActivities" }));
  if (!page || !page.ok) return setStatus($("result"), "Bu sekme SRS GE 250 sayfası değil. SRS'te GE 250'yi açıp tekrar tıkla.", "warn");
  if (!page.events.length) return setStatus($("result"), "Activities tablosunda etkinlik yok.", "warn");

  setStatus($("result"), page.events.length + " etkinlik aktarılıyor…");
  const res = await send({ type: "import", events: page.events });
  if (!res || !res.ok) return setStatus($("result"), "Hata: " + ((res && res.error) || "bilinmeyen"), "err");
  const d = res.data || {};
  const errs = (d.errors || []).map((e) => e.srs_id + ": " + [].concat(e.messages || []).join(", "));
  setStatus($("result"), d.imported + " etkinlik siteye aktarıldı." + (errs.length ? "\nHatalı: " + errs.join("; ") : ""), errs.length ? "warn" : "ok");
}

// "Siteye çek": import again on demand (opening the popup already imports once)
$("again").addEventListener("click", async () => {
  $("again").disabled = true;
  await run();
  $("again").disabled = false;
});
$("baseUrl").addEventListener("change", async (e) => {
  const v = e.target.value.trim().replace(/\/+$/, "");
  if (v && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(v)) {
    try { await chrome.permissions.request({ origins: [new URL(v).origin + "/*"] }); } catch (err) {}
  }
  await chrome.storage.local.set({ baseUrl: v || DEFAULT_BASE });
  run();
});

run();
