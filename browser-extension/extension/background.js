importScripts("config.js");

async function call(body) {
  if (!SERVICE_URL) return { ok: false, message: "Mail servisi henüz bağlanmadı." };
  try {
    const res = await fetch(SERVICE_URL, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
    return JSON.parse(await res.text());
  } catch {
    return { ok: false, message: "Mail servisine ulaşılamadı. Biraz sonra tekrar dene." };
  }
}

async function sync(events) {
  await chrome.storage.local.set({ events });
  const { email, token } = await chrome.storage.local.get(["email", "token"]);
  if (!token) return { ok: false, message: "Hatırlatma için eklenti simgesine tıklayıp mailini gir." };
  const result = await call({ action: "sync", email, token, events });
  // Doğrulama geçersizse yeniden denemek işe yaramaz; popup maili tekrar sorar.
  if (result.reauth) {
    await chrome.storage.local.remove(["email", "token"]);
    await chrome.alarms.clear("retry");
    return result;
  }
  // Başarısızsa Chrome açık olduğu sürece 10 dakikada bir yeniden dene.
  if (result.ok) await chrome.alarms.clear("retry");
  else await chrome.alarms.create("retry", { delayInMinutes: 10 });
  return result;
}

async function handle(msg) {
  if (msg.type === "sync") return sync(msg.events);
  if (msg.type === "code") return call({ action: "code", email: msg.email });
  if (msg.type === "verify") {
    const res = await call({ action: "verify", email: msg.email, code: msg.code });
    if (!res.ok) return res;
    await chrome.storage.local.set({ email: msg.email, token: res.token });
    const { events } = await chrome.storage.local.get("events");
    return events ? sync(events) : { ok: true };
  }
  if (msg.type === "logout") {
    const { email, token } = await chrome.storage.local.get(["email", "token"]);
    const res = await call({ action: "sync", email, token, events: [] });
    if (!res.ok && !res.reauth) return res;
    await chrome.storage.local.remove(["email", "token"]);
    await chrome.alarms.clear("retry");
    return { ok: true };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  handle(msg).then(reply);
  return true;
});
chrome.alarms.onAlarm.addListener(async () => {
  const { events } = await chrome.storage.local.get("events");
  if (events) await sync(events);
});
