// Service worker: ALL network calls to the Bilkent Activities site happen here
// (content scripts message us), so the SRS page origin never talks to our API.
const DEFAULT_BASE = "http://localhost:3000";

async function getConfig() {
  const { baseUrl, token } = await chrome.storage.local.get(["baseUrl", "token"]);
  return { baseUrl: (baseUrl || DEFAULT_BASE).replace(/\/+$/, ""), token: token || "" };
}

async function api(method, path, body, override) {
  const cfg = Object.assign(await getConfig(), override || {});
  cfg.baseUrl = cfg.baseUrl.replace(/\/+$/, "");
  if (!cfg.token) throw new Error("Token girilmemiş. Eklenti simgesine tıklayıp bağlanın.");
  let res;
  try {
    res = await fetch(cfg.baseUrl + path, {
      method,
      headers: { Authorization: "Bearer " + cfg.token, "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error("Siteye ulaşılamadı (" + cfg.baseUrl + ")");
  }
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (res.status === 401) throw new Error("Token geçersiz (401).");
  if (!res.ok) throw new Error((data && (data.error || data.message)) || "HTTP " + res.status);
  return data;
}

function notify(title, message) {
  chrome.notifications.create({ type: "basic", iconUrl: "icon.png", title, message: message.slice(0, 250) }, () => void chrome.runtime.lastError);
}

async function handle(msg) {
  switch (msg && msg.type) {
    case "me":
      return api("GET", "/api/me", null, msg.baseUrl ? { baseUrl: msg.baseUrl, token: msg.token } : null);
    case "sync": {
      const result = await api("PUT", "/api/registrations", { srs_ids: msg.srs_ids });
      const titles = msg.titles || {};
      const name = (id) => titles[id] || id;
      const added = (result && result.added) || [];
      const removed = (result && result.removed) || [];
      const parts = [];
      if (added.length) parts.push("Hatırlatma kuruldu: " + added.map(name).join(", "));
      if (removed.length) parts.push("Hatırlatma kaldırıldı: " + removed.map(name).join(", "));
      if (parts.length) notify("Bilkent Activities", parts.join("\n"));
      await chrome.storage.local.set({ lastSync: { at: Date.now(), count: msg.srs_ids.length, added, removed } });
      return Object.assign({}, result, { summary: parts });
    }
    default:
      throw new Error("Bilinmeyen mesaj");
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !["me", "sync"].includes(msg.type)) return false;
  handle(msg).then(
    (data) => sendResponse({ ok: true, data }),
    (err) => sendResponse({ ok: false, error: String((err && err.message) || err) })
  );
  return true;
});
