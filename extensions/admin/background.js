// Service worker: all calls to the Bilkent Activities site happen here, never from the SRS page.
const DEFAULT_BASE = "http://localhost:3001";

async function getBase() {
  const { baseUrl } = await chrome.storage.local.get("baseUrl");
  return (baseUrl || DEFAULT_BASE).replace(/\/+$/, "");
}

// The browser sends the Bilkent Activities login cookie with the request, so whoever is
// logged in on the site is the one the extension acts for. No token to copy.
async function api(method, path, body) {
  const base = await getBase();
  let res;
  try {
    res = await fetch(base + path, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error("Siteye ulaşılamadı (" + base + ")");
  }
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (res.status === 401) throw Object.assign(new Error("Siteye giriş yapmalısın."), { code: "login" });
  if (!res.ok) throw new Error((data && (data.error || data.message)) || "HTTP " + res.status);
  return data;
}

function reply(promise, sendResponse) {
  promise.then(
    (data) => sendResponse({ ok: true, data }),
    (err) => sendResponse({ ok: false, error: String((err && err.message) || err), code: err && err.code })
  );
  return true;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "me") return reply(api("GET", "/api/me"), sendResponse);
  if (msg && msg.type === "import") return reply(api("POST", "/api/srs_events", { events: msg.events }), sendResponse);
  return false;
});
