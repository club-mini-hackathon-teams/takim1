const HOURS_BEFORE = 3;
const REMINDER_RESERVE = 50; // günlük mail hakkının hatırlatmalara ayrılan kısmı
const EMAIL_RE = /^[^@\s]+@([a-z]+\.)?bilkent\.edu\.tr$/;

// Bir kez elle çalıştır: izinleri alır ve 5 dakikalık zamanlayıcıyı kurar.
function kurulum() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === "hatirlat") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("hatirlat").timeBased().everyMinutes(5).create();
  console.log("Kurulum tamam. Kalan günlük mail hakkı: " + MailApp.getRemainingDailyQuota());
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const body = JSON.parse(e.postData.contents);
    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return json_({ ok: false, message: "Geçerli bir Bilkent maili gir." });
    if (body.action === "code") return json_(sendCode_(email));
    if (body.action === "verify") return json_(verify_(email, String(body.code || "")));
    if (body.action === "sync") return json_(sync_(email, body.token, body.events));
    return json_({ ok: false, message: "Geçersiz istek." });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, message: "İstek işlenemedi. Biraz sonra tekrar dene." });
  } finally {
    lock.releaseLock();
  }
}

function sendCode_(email) {
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get("n_" + email) || 0);
  const total = Number(cache.get("n_total") || 0);
  // Kimse başkasının kutusunu dolduramasın, günlük mail hakkı kodlara gitmesin.
  if (count >= 3 || total >= 20) return { ok: false, message: "Çok fazla kod istendi. Bir saat sonra tekrar dene." };
  if (MailApp.getRemainingDailyQuota() <= REMINDER_RESERVE) return { ok: false, message: "Bugünlük yeni kayıt sınırı doldu. Yarın tekrar dene." };
  const code = String(parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 8), 16) % 1000000).padStart(6, "0");
  MailApp.sendEmail(email, "GE250 Hatırlatıcı kodun: " + code,
    "Eklentiye girmen gereken kod: " + code + "\n\nKod 15 dakika geçerli. Bunu sen istemediysen maili yok say.");
  cache.put("n_" + email, String(count + 1), 3600);
  cache.put("n_total", String(total + 1), 3600);
  cache.put("c_" + email, JSON.stringify({ code: code, tries: 0 }), 900);
  return { ok: true };
}

function verify_(email, code) {
  const cache = CacheService.getScriptCache();
  const saved = JSON.parse(cache.get("c_" + email) || "null");
  if (!saved || saved.tries >= 5) return { ok: false, message: "Kodun süresi doldu. Yeni kod iste." };
  if (saved.code !== code) {
    saved.tries++;
    cache.put("c_" + email, JSON.stringify(saved), 900);
    return { ok: false, message: "Kod yanlış." };
  }
  cache.remove("c_" + email);
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty("u_" + email) || Utilities.getUuid();
  props.setProperty("u_" + email, token);
  return { ok: true, token: token };
}

// Eklenti güncel rezervasyon listesinin tamamını gönderir; listede olmayan silinir.
function sync_(email, token, events) {
  const props = PropertiesService.getScriptProperties();
  const stored = props.getProperties();
  if (!token || stored["u_" + email] !== token) return { ok: false, reauth: true, message: "Eklenti simgesine tıklayıp mailini yeniden doğrula." };
  if (!Array.isArray(events) || events.length > 50) return { ok: false, message: "Geçersiz liste." };
  const prefix = "ev_" + email + "_";
  const keep = {};
  events.forEach((ev) => {
    const start = new Date(ev.start).getTime();
    if (!(start > Date.now())) return;
    const key = prefix + String(ev.id).slice(0, 150);
    const old = JSON.parse(stored[key] || "null");
    keep[key] = JSON.stringify({
      email: email,
      name: String(ev.name || "").slice(0, 300),
      place: String(ev.place || "").slice(0, 200),
      start: start,
      sent: Boolean(old && old.sent && old.start === start), // saat değişirse yeniden hatırlat
    });
  });
  Object.keys(stored).forEach((k) => {
    if (k.indexOf(prefix) === 0 && !keep[k]) props.deleteProperty(k);
  });
  props.setProperties(keep);
  return { ok: true, count: Object.keys(keep).length };
}

// Zamanlayıcı 5 dakikada bir çalıştırır.
function hatirlat() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const now = Date.now();
    const stored = props.getProperties();
    Object.keys(stored).filter((k) => k.indexOf("ev_") === 0).forEach((k) => {
      const ev = JSON.parse(stored[k]);
      if (ev.start <= now) return props.deleteProperty(k);
      if (ev.sent || ev.start - now > HOURS_BEFORE * 3600000) return;
      const tarih = Utilities.formatDate(new Date(ev.start), "Europe/Istanbul", "dd.MM.yyyy");
      const saat = Utilities.formatDate(new Date(ev.start), "Europe/Istanbul", "HH:mm");
      const dk = Math.round((ev.start - now) / 60000);
      const kalan = ((dk >= 60 ? Math.floor(dk / 60) + " saat " : "") + (dk % 60 ? (dk % 60) + " dakika" : "")).trim();
      try {
        MailApp.sendEmail(ev.email, "Hatırlatma: " + ev.name + " (" + saat + ")",
          "Merhaba,\n\nYaklaşan bir GE250/251 etkinliğin var:\n\n" + ev.name + "\nTarih: " + tarih + " " + saat + "\n" +
          (ev.place ? "Yer: " + ev.place + "\n" : "") + "Kalan süre: " + kalan);
        ev.sent = true;
        props.setProperty(k, JSON.stringify(ev));
      } catch (err) {
        console.error(err); // gönderilemeyen mail 5 dakika sonra yeniden denenir
      }
    });
  } finally {
    lock.releaseLock();
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Test: 3 saat sonra başlayan sahte bir etkinlik ekler ve hatırlatmayı hemen çalıştırır.
const DENEME_MAILI = ""; // kendi mailini yaz, commit'leme
function deneme() {
  if (!DENEME_MAILI) throw new Error("Önce DENEME_MAILI değerine kendi mailini yaz.");
  PropertiesService.getScriptProperties().setProperty("ev_" + DENEME_MAILI + "_deneme", JSON.stringify({
    email: DENEME_MAILI, name: "DENEME etkinliği", place: "Test salonu", start: Date.now() + HOURS_BEFORE * 3600000 - 1000, sent: false,
  }));
  hatirlat();
}
