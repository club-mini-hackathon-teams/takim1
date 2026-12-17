const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const HOUR = 3600000;
const EMAIL = "ogrenci@ug.bilkent.edu.tr";

// Google servislerinin bellekte çalışan taklitleri; gerçek mail gitmez.
function service() {
  const s = { now: Date.UTC(2027, 0, 1), store: {}, cache: {}, mails: [], quota: 100 };
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [s.now])); }
    static now() { return s.now; }
  }
  const context = vm.createContext({
    Date: FakeDate,
    console,
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => s.store[k] ?? null,
      setProperty: (k, v) => { s.store[k] = v; },
      getProperties: () => ({ ...s.store }),
      setProperties: (o) => Object.assign(s.store, o),
      deleteProperty: (k) => { delete s.store[k]; },
    }) },
    CacheService: { getScriptCache: () => ({ get: (k) => s.cache[k] ?? null, put: (k, v) => { s.cache[k] = v; }, remove: (k) => { delete s.cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    MailApp: { getRemainingDailyQuota: () => s.quota, sendEmail: (to, subject, body) => { s.quota--; s.mails.push({ to, subject, body }); } },
    Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d) => d.toISOString() },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../mail-servisi/Kod.gs"), "utf8"), context);
  s.post = (body) => context.doPost({ postData: { contents: JSON.stringify({ email: EMAIL, ...body }) } });
  s.tick = () => context.hatirlat();
  s.login = () => {
    s.post({ action: "code" });
    const code = s.mails.pop().subject.slice(-6);
    return s.post({ action: "verify", code }).token;
  };
  return s;
}
const event = (start) => ({ id: "2", name: "Konser", place: "Salon", start: new Date(start).toISOString() });

test("mail 3 saat kala ve yalnızca bir kez gider", () => {
  const s = service();
  const token = s.login();
  const start = s.now + 10 * HOUR;
  assert.equal(s.post({ action: "sync", token, events: [event(start)] }).count, 1);
  s.now = start - 3 * HOUR - 60000;
  s.tick();
  assert.equal(s.mails.length, 0);
  s.now = start - 3 * HOUR;
  s.tick();
  s.post({ action: "sync", token, events: [event(start)] });
  s.tick();
  assert.equal(s.mails.length, 1);
  assert.equal(s.mails[0].to, EMAIL);
});

test("iptal edilen etkinlik için mail gitmez", () => {
  const s = service();
  const token = s.login();
  const start = s.now + 10 * HOUR;
  s.post({ action: "sync", token, events: [event(start)] });
  s.post({ action: "sync", token, events: [] });
  s.now = start - 2 * HOUR;
  s.tick();
  assert.equal(s.mails.length, 0);
});

test("yanlış token, yanlış kod ve Bilkent dışı mail reddedilir", () => {
  const s = service();
  s.login();
  assert.equal(s.post({ action: "sync", token: "x", events: [] }).ok, false);
  s.post({ action: "code" });
  assert.equal(s.post({ action: "verify", code: "yanlis" }).ok, false);
  assert.equal(s.post({ action: "code", email: "a@gmail.com" }).ok, false);
});

test("kod mailleri hatırlatmaların günlük hakkını tüketemez", () => {
  const s = service();
  for (let i = 0; i < 200; i++) {
    s.cache = {}; // saatlik sınır sıfırlanmış olsa bile
    s.post({ action: "code", email: `ogrenci${i}@ug.bilkent.edu.tr` });
  }
  assert.equal(s.quota, 50);
});

test("geçersiz doğrulamada eklentiden yeniden giriş istenir", () => {
  const s = service();
  assert.equal(s.post({ action: "sync", token: "x", events: [] }).reauth, true);
});
