// End-to-end: the whole demo story through the real HTTP endpoints, plus the web edge cases.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { openDb, createUser } from "../src/db.js";
import { sendDueReminders } from "../src/reminders.js";

const HOUR = 3600000;
let server, base, db, admin;

before(async () => {
  db = openDb(":memory:");
  admin = createUser(db, { name: "GE 250 Admin", email: "admin@bilkent.edu.tr", password: "password123", isAdmin: true });
  server = buildApp({ db }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const form = (path, data = {}, cookie) => fetch(base + path, {
  method: "POST", redirect: "manual",
  headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) },
  body: new URLSearchParams(data),
});
const page = async (path, cookie) => (await fetch(base + path, { headers: cookie ? { cookie } : {} })).text();
const api = (method, path, token, body) => fetch(base + path, {
  method,
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: body && JSON.stringify(body),
});
// Only the board section: the cork board above always shows the next events, whatever the filter
const boardOf = async (path) => (await page(path)).split('id="etkinlikler"')[1];
const sessionCookie = (res) => res.headers.get("set-cookie").split(";")[0];

async function signup(email, name = "Ayşe Yılmaz") {
  const res = await form("/signup", { name, email, password: "password123", password_confirmation: "password123", department: "cs" });
  assert.equal(res.status, 302, `signup failed for ${email}`);
  return sessionCookie(res);
}

test("demo story: admin feeds SRS events, the student's SRS registrations become reminders", async () => {
  const startsAt = new Date(Date.now() + 30 * 60000); // starts in 30 minutes, so the reminder is already due
  const imported = await api("POST", "/api/srs_events", admin.api_token, {
    events: [
      { srs_id: "GE250-7", title: "Yapay Zekâ Semineri", location: "EA-409", starts_at: startsAt.toISOString() },
      { srs_id: "GE250-8", title: "Yılbaşı Konseri", location: "Konser Salonu", starts_at: new Date(Date.now() + 3 * 86400000).toISOString() },
    ],
  });
  assert.equal(imported.status, 200);
  assert.equal((await imported.json()).imported, 2);

  const board = await page("/?when=all");
  assert.match(board, /Yapay Zekâ Semineri/);
  assert.match(board, /Yılbaşı Konseri/);

  // The student signs up; the extension then calls the API as this user (token here, the site login in the browser)
  const cookie = await signup("ayse.yilmaz@ug.bilkent.edu.tr");
  const token = db.prepare("SELECT api_token FROM users WHERE email = ?").get("ayse.yilmaz@ug.bilkent.edu.tr").api_token;
  const me = await (await api("GET", "/api/me", token)).json();
  assert.equal(me.email, "ayse.yilmaz@ug.bilkent.edu.tr");

  // The extension reads SRS: registered for both
  const synced = await (await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-7", "GE250-8"] })).json();
  assert.deepEqual(synced.added.sort(), ["GE250-7", "GE250-8"]);
  assert.match(await page("/profile", cookie), /Yapay Zekâ Semineri/);

  // A completed GE 250 activity from earlier in the term is synced too, but is not shown as a pending reminder
  db.prepare("INSERT INTO events (srs_id, title, description, starts_at, ends_at) VALUES ('GE250-OLD', 'Geçen Ayki Söyleşi', '-', ?, ?)")
    .run(new Date(Date.now() - 30 * 86400000).toISOString(), new Date(Date.now() - 30 * 86400000 + 3600000).toISOString());
  await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-7", "GE250-8", "GE250-OLD"] });
  assert.doesNotMatch((await page("/profile", cookie)).split("Hatırlatmaların")[1], /Geçen Ayki Söyleşi/);

  // Cancelled the concert on SRS: the next sync removes it
  const afterCancel = await (await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-7"] })).json();
  assert.deepEqual(afterCancel.removed.sort(), ["GE250-8", "GE250-OLD"]);

  // The reminder for the seminar goes out once, the concert gets none
  const sent = [];
  sendDueReminders(db, new Date(), (reminder) => sent.push(reminder));
  sendDueReminders(db, new Date(), (reminder) => sent.push(reminder));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].event.title, "Yapay Zekâ Semineri");
  assert.equal(sent[0].user.email, "ayse.yilmaz@ug.bilkent.edu.tr");
});

test("signup validations", async () => {
  const base = { name: "Can", password: "password123", password_confirmation: "password123", department: "cs" };
  for (const email of ["", "can", "can@", "can@gmail", "a b@gmail.com"]) {
    const res = await form("/signup", { ...base, email });
    assert.equal(res.status, 422, email);
  }
  assert.equal((await form("/signup", { ...base, email: "can@gmail.com" })).status, 302, "any email address is fine");
  assert.equal((await form("/signup", { ...base, email: "hoca@bilkent.edu.tr" })).status, 302);
  assert.equal((await form("/signup", { ...base, email: "HOCA@bilkent.edu.tr" })).status, 422, "duplicate email, any case");
  assert.equal((await form("/signup", { ...base, email: "kisa@ug.bilkent.edu.tr", password: "short", password_confirmation: "short" })).status, 422);
  assert.equal((await form("/signup", { ...base, email: "fark@ug.bilkent.edu.tr", password_confirmation: "different1" })).status, 422);
});

test("login, wrong password and logout", async () => {
  await signup("giris@ug.bilkent.edu.tr");
  const wrong = await form("/login", { email: "giris@ug.bilkent.edu.tr", password: "wrongpass" });
  assert.equal(wrong.status, 422);
  assert.match(await wrong.text(), /Email veya şifre hatalı/);

  const ok = await form("/login", { email: "GIRIS@ug.bilkent.edu.tr", password: "password123" });
  assert.equal(ok.status, 302);
  const cookie = sessionCookie(ok);
  assert.match(await page("/profile", cookie), /Chrome eklentisi/);

  await form("/logout", {}, cookie);
  const profile = await fetch(base + "/profile", { headers: { cookie }, redirect: "manual" });
  assert.equal(profile.status, 302);
  assert.equal(profile.headers.get("location"), "/login");
});

test("joining needs login, ended events can't be joined, leaving works", async () => {
  const insert = db.prepare("INSERT INTO events (title, description, category, location, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?)");
  const upcoming = insert.run("Satranç Turnuvası", "Gel oyna", "games", "Oda 2",
    new Date(Date.now() + 2 * 86400000).toISOString(), new Date(Date.now() + 2 * 86400000 + 2 * HOUR).toISOString()).lastInsertRowid;
  const ended = insert.run("Geçen Haftaki Konser", "Bitti", "music", "Salon",
    new Date(Date.now() - 3 * HOUR).toISOString(), new Date(Date.now() - HOUR).toISOString()).lastInsertRowid;

  const anonymous = await form(`/events/${upcoming}/join`);
  assert.equal(anonymous.headers.get("location"), "/login");

  const cookie = await signup("katilan@ug.bilkent.edu.tr");
  await form(`/events/${ended}/join`, {}, cookie);
  assert.equal(db.prepare("SELECT count(*) AS n FROM registrations WHERE event_id = ?").get(ended).n, 0);

  await form(`/events/${upcoming}/join`, {}, cookie);
  await form(`/events/${upcoming}/join`, {}, cookie); // twice is still one registration
  assert.equal(db.prepare("SELECT count(*) AS n FROM registrations WHERE event_id = ?").get(upcoming).n, 1);
  assert.match(await page(`/events/${upcoming}`, cookie), /1<\/strong> kişi katılıyor/);

  await form(`/events/${upcoming}/leave`, {}, cookie);
  assert.equal(db.prepare("SELECT count(*) AS n FROM registrations WHERE event_id = ?").get(upcoming).n, 0);
});

test("board: current and past tabs, 10 events a page; unknown events are 404", async () => {
  const insert = db.prepare("INSERT INTO events (title, description, category, location, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?)");
  const at = (hours) => new Date(Date.now() + hours * HOUR).toISOString();
  insert.run("Geçen Haftaki Konser", "-", "music", "Salon", at(-170), at(-168));
  for (let i = 1; i <= 40; i++) insert.run(`Sayfa Etkinliği ${String(i).padStart(2, "0")}`, "-", "other", "B", at(1000 + i), at(1001 + i));

  const current = await boardOf("/");
  assert.doesNotMatch(current, /Geçen Haftaki Konser/, "ended events are not current");
  assert.doesNotMatch(current, /class="filter/, "no category filters any more");
  assert.equal((current.split("</turbo-frame>")[0].match(/class="board-note /g) || []).length, 10, "10 a page");
  assert.match(current, /Sonraki →/);

  const past = await boardOf("/?when=past");
  assert.match(past, /Geçen Haftaki Konser/);
  assert.doesNotMatch(past, /Sayfa Etkinliği/);

  // the last page has the latest of the 40 and no "next"
  const pages = Number(current.match(/class="pagination__page"[^>]*>(\d+)<\/a>\s*<a[^>]*rel="next"/)?.[1]);
  const last = await boardOf(`/?page=${pages}`);
  assert.match(last, /Sayfa Etkinliği 40/);
  assert.doesNotMatch(last, /Sonraki →/);
  assert.match(await boardOf("/?page=999"), /Sayfa Etkinliği 40/, "page past the end shows the last page");

  assert.equal((await fetch(base + "/events/99999")).status, 404);
});

test("my board: this week's events; dragging a note off removes it (SRS ones only lose the reminder)", async () => {
  const cookie = await signup("panom@ug.bilkent.edu.tr", "Pano Sahibi");
  const myBoard = async () => (await page("/", cookie)).split('aria-label="Panom"')[1].split("</aside>")[0];
  const add = (srs_id, title, hours) => api("POST", "/api/srs_events", admin.api_token, { events: [{ srs_id, title, starts_at: new Date(Date.now() + hours * HOUR).toISOString() }] });
  await add("GE250-P1", "Panodaki SRS Etkinliği", 30);
  await add("GE250-P2", "Gelecek Ayın Etkinliği", 24 * 30);
  const id = (srs) => db.prepare("SELECT id FROM events WHERE srs_id = ?").get(srs).id;
  const token = db.prepare("SELECT api_token FROM users WHERE email = 'panom@ug.bilkent.edu.tr'").get().api_token;
  await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-P1", "GE250-P2"] });

  // dropping a board card on "Panom" = join
  const siteEvent = db.prepare("INSERT INTO events (title, description, starts_at, ends_at) VALUES ('Sürüklenen Etkinlik', '-', ?, ?)")
    .run(new Date(Date.now() + 5 * HOUR).toISOString(), new Date(Date.now() + 6 * HOUR).toISOString()).lastInsertRowid;
  assert.equal((await form(`/events/${siteEvent}/join`, {}, cookie)).status, 302);

  let board = await myBoard();
  assert.match(board, /Panodaki SRS Etkinliği/);
  assert.match(board, /Sürüklenen Etkinlik/);
  assert.doesNotMatch(board, /Gelecek Ayın Etkinliği/, "only this week");

  await form(`/events/${siteEvent}/unpin`, {}, cookie);
  await form(`/events/${id("GE250-P1")}/unpin`, {}, cookie);
  board = await myBoard();
  assert.doesNotMatch(board, /Sürüklenen Etkinlik/);
  assert.doesNotMatch(board, /Panodaki SRS Etkinliği/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM registrations WHERE event_id = ?").get(siteEvent).n, 0, "site registration dropped");
  assert.equal(db.prepare("SELECT reminder_off FROM registrations WHERE event_id = ?").get(id("GE250-P1")).reminder_off, 1, "SRS registration kept, reminder off");

  // the next SRS sync doesn't pin it back
  await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-P1", "GE250-P2"] });
  assert.doesNotMatch(await myBoard(), /Panodaki SRS Etkinliği/);
});

test("titles from SRS are escaped, never run as HTML", async () => {
  await api("POST", "/api/srs_events", admin.api_token, {
    events: [{ srs_id: "GE250-XSS", title: "<script>alert(1)</script> Etkinlik", starts_at: new Date(Date.now() + 86400000).toISOString() }],
  });
  const html = await page("/?when=all");
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;/);
});

test("extensions act for whoever is logged in on the site: no token, just the session cookie", async () => {
  const cookie = await signup("cookie@ug.bilkent.edu.tr", "Çerez Kullanıcı");
  const call = (method, path, body, c = cookie) => fetch(base + path, {
    method, headers: { "content-type": "application/json", ...(c ? { cookie: c } : {}) }, body: body && JSON.stringify(body),
  });

  assert.deepEqual(await (await call("GET", "/api/me", null, null)).json(), { error: "Siteye giriş yapmalısın" });
  assert.deepEqual(await (await call("GET", "/api/me")).json(), { name: "Çerez Kullanıcı", email: "cookie@ug.bilkent.edu.tr", is_admin: false });
  assert.equal((await call("POST", "/api/srs_events", { events: [] })).status, 403, "students can't import");
  // cookies are never shared with other sites: no CORS "*" on cookie requests
  assert.equal((await call("GET", "/api/me")).headers.get("access-control-allow-origin"), null);

  await api("POST", "/api/srs_events", admin.api_token, { events: [{ srs_id: "GE250-C", title: "Çerezle Kayıt", starts_at: new Date(Date.now() + 5 * HOUR).toISOString() }] });
  assert.deepEqual((await (await call("PUT", "/api/registrations", { srs_ids: ["GE250-C"] })).json()).added, ["GE250-C"]);
  assert.match((await page("/profile", cookie)).split("Hatırlatmaların")[1], /Çerezle Kayıt/);
});

test("a reminder can be cancelled on the site, stays cancelled across SRS syncs, and is never sent", async () => {
  const cookie = await signup("iptal@ug.bilkent.edu.tr", "İptal Eden");
  const call = (method, path, body) => fetch(base + path, { method, headers: { "content-type": "application/json", cookie }, body: body && JSON.stringify(body) });
  const soon = new Date(Date.now() + 30 * 60000).toISOString(); // remind_at (start - 1h) is already due
  await api("POST", "/api/srs_events", admin.api_token, { events: [{ srs_id: "GE250-X", title: "İptal Edilecek Söyleşi", starts_at: soon }] });
  await call("PUT", "/api/registrations", { srs_ids: ["GE250-X"] });

  const regId = db.prepare("SELECT r.id FROM registrations r JOIN users u ON u.id = r.user_id WHERE u.email = 'iptal@ug.bilkent.edu.tr'").get().id;
  assert.match(await page("/profile", cookie), new RegExp(`/reminders/${regId}/cancel`));

  assert.equal((await form(`/reminders/${regId}/cancel`, {}, cookie)).status, 302);
  let profile = (await page("/profile", cookie)).split("Hatırlatmaların")[1];
  assert.match(profile, /İptal edildi/);
  assert.match(profile, /Tekrar kur/);

  // the extension syncs again while the SRS registration still exists: the reminder stays off
  const again = await (await call("PUT", "/api/registrations", { srs_ids: ["GE250-X"] })).json();
  assert.deepEqual([again.added, again.removed], [[], []]);
  const sent = [];
  sendDueReminders(db, new Date(), (r) => sent.push(r.event.title));
  assert.ok(!sent.includes("İptal Edilecek Söyleşi"), "a cancelled reminder must not be sent");

  // someone else can't touch it
  const other = await signup("baskasi@ug.bilkent.edu.tr");
  await form(`/reminders/${regId}/restore`, {}, other);
  assert.equal(db.prepare("SELECT reminder_off FROM registrations WHERE id = ?").get(regId).reminder_off, 1);

  // turning it back on: it is sent
  await form(`/reminders/${regId}/restore`, {}, cookie);
  sendDueReminders(db, new Date(), (r) => sent.push(r.event.title));
  assert.ok(sent.includes("İptal Edilecek Söyleşi"));
  profile = (await page("/profile", cookie)).split("Hatırlatmaların")[1];
  assert.match(profile, /Gönderildi/);

  // cancelling the registration on SRS removes the reminder from the site
  assert.deepEqual((await (await call("PUT", "/api/registrations", { srs_ids: [] })).json()).removed, ["GE250-X"]);
  assert.doesNotMatch((await page("/profile", cookie)).split("Hatırlatmaların")[1], /İptal Edilecek Söyleşi/);
});

test("demo: a pending reminder can be sent right away, once, only by its owner", async () => {
  const cookie = await signup("simdi@ug.bilkent.edu.tr", "Hemen Gönder");
  await api("POST", "/api/srs_events", admin.api_token, { events: [{ srs_id: "GE250-NOW", title: "Yarınki Söyleşi", starts_at: new Date(Date.now() + 24 * HOUR).toISOString() }] });
  const token = db.prepare("SELECT api_token FROM users WHERE email = 'simdi@ug.bilkent.edu.tr'").get().api_token;
  await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-NOW"] });
  const regId = db.prepare("SELECT r.id FROM registrations r JOIN users u ON u.id = r.user_id WHERE u.email = 'simdi@ug.bilkent.edu.tr'").get().id;

  const stranger = await signup("yabanci@ug.bilkent.edu.tr");
  await form(`/reminders/${regId}/send`, {}, stranger);
  assert.equal(db.prepare("SELECT reminded_at FROM registrations WHERE id = ?").get(regId).reminded_at, null);

  assert.equal((await form(`/reminders/${regId}/send`, {}, cookie)).status, 302);
  assert.ok(db.prepare("SELECT reminded_at FROM registrations WHERE id = ?").get(regId).reminded_at);
  assert.match((await page("/profile", cookie)).split("Hatırlatmaların")[1], /Gönderildi/);
  const sent = [];
  sendDueReminders(db, new Date(Date.now() + 24 * HOUR), (r) => sent.push(r.event.title));
  assert.ok(!sent.includes("Yarınki Söyleşi"), "not sent a second time by the worker");
});
