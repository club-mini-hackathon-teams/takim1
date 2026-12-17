// Popup: base URL + token, "Bağlan", "Şimdi senkronize et".
const $ = (id) => document.getElementById(id);
const DEFAULT_BASE = "http://localhost:3000";
const IS_ADMIN_EXT = document.documentElement.dataset.ext === "admin";

function setStatus(el, text, kind) { el.textContent = text; el.className = "status " + (kind || ""); }
function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, (r) => resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : r)));
}
function normalizeBase(v) { return (v || DEFAULT_BASE).trim().replace(/\/+$/, ""); }
function isBuiltinHost(base) { return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base); }

async function ensurePermission(base) {
  if (isBuiltinHost(base)) return true;
  let u;
  try { u = new URL(base); } catch (e) { return false; }
  if (u.protocol !== "https:") return false; // only https://*/* is in optional_host_permissions
  const origins = [u.origin + "/*"];
  return chrome.permissions.request({ origins });
}

async function init() {
  const { baseUrl, token, me, autoImport } = await chrome.storage.local.get(["baseUrl", "token", "me", "autoImport"]);
  $("baseUrl").value = baseUrl || DEFAULT_BASE;
  $("token").value = token || "";
  if ($("autoImport")) $("autoImport").checked = !!autoImport;
  if (me) showMe(me);
}

function showMe(me) {
  if (IS_ADMIN_EXT && !me.is_admin) setStatus($("status"), "Bağlı: " + me.name + " — UYARI: bu hesap yönetici değil, aktarım reddedilecek.", "warn");
  else setStatus($("status"), "Bağlı: " + me.name, "ok");
}

$("connect").addEventListener("click", async () => {
  const baseUrl = normalizeBase($("baseUrl").value);
  const token = $("token").value.trim();
  if (!token) return setStatus($("status"), "Token girin.", "err");
  // permissions.request must run inside the click gesture, before other awaits
  const allowed = await ensurePermission(baseUrl);
  if (!allowed) return setStatus($("status"), "Bu adres için izin verilmedi (yalnızca https veya localhost)", "err");
  setStatus($("status"), "Bağlanıyor…");
  const res = await send({ type: "me", baseUrl, token });
  if (!res || !res.ok) {
    await chrome.storage.local.remove("me");
    return setStatus($("status"), "Bağlanılamadı: " + ((res && res.error) || "?"), "err");
  }
  await chrome.storage.local.set({ baseUrl, token, me: res.data });
  showMe(res.data);
});

if ($("autoImport")) $("autoImport").addEventListener("change", (e) => chrome.storage.local.set({ autoImport: e.target.checked }));

if ($("syncNow")) $("syncNow").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  setStatus($("syncStatus"), "Senkronize ediliyor…");
  chrome.tabs.sendMessage(tab.id, { type: "syncNow" }, (res) => {
    if (chrome.runtime.lastError || !res) return setStatus($("syncStatus"), "Önce SRS'te GE 250 sayfasını açın.", "err");
    if (!res.ok) return setStatus($("syncStatus"), "Hata: " + res.error, "err");
    const d = res.data || {};
    setStatus($("syncStatus"), "Tamam. Eklenen: " + ((d.added || []).length) + ", kaldırılan: " + ((d.removed || []).length) + ((d.unknown || []).length ? ", sitede bilinmeyen: " + d.unknown.length : ""), "ok");
  });
});

init();
