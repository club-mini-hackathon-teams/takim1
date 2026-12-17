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

  // The student signs up and copies the token from their profile into the extension
  const cookie = await signup("ayse.yilmaz@ug.bilkent.edu.tr");
  const token = (await page("/profile", cookie)).match(/[0-9a-f]{48}/)?.[0];
  assert.ok(token, "profile shows the extension token");
  const me = await (await api("GET", "/api/me", token)).json();
  assert.equal(me.email, "ayse.yilmaz@ug.bilkent.edu.tr");

  // The extension reads SRS: registered for both
  const synced = await (await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-7", "GE250-8"] })).json();
  assert.deepEqual(synced.added.sort(), ["GE250-7", "GE250-8"]);
  assert.match(await page("/profile", cookie), /Yapay Zekâ Semineri/);

  // Cancelled the concert on SRS: the next sync removes it
  const afterCancel = await (await api("PUT", "/api/registrations", token, { srs_ids: ["GE250-7"] })).json();
  assert.deepEqual(afterCancel.removed, ["GE250-8"]);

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
  for (const email of ["can@gmail.com", "can@bilkent.edu.tr.evil.com", "can@notbilkent.edu.tr"]) {
    const res = await form("/signup", { ...base, email });
    assert.equal(res.status, 422, email);
  }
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
  assert.match(await page("/profile", cookie), /Eklenti anahtarın/);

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

test("board filters by time and category; unknown events are 404", async () => {
  const insert = db.prepare("INSERT INTO events (title, description, category, location, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?)");
  const at = (days) => new Date(Date.now() + days * 86400000 + HOUR);
  insert.run("Bugünkü Kahve Buluşması", "Sohbet", "social", "Kafe", at(0).toISOString(), new Date(at(0).getTime() + HOUR).toISOString());
  insert.run("Ay Sonu Gezisi", "Kapadokya", "travel", "Otobüs", at(20).toISOString(), new Date(at(20).getTime() + HOUR).toISOString());

  const today = await boardOf("/?when=today");
  assert.match(today, /Bugünkü Kahve Buluşması/);
  assert.doesNotMatch(today, /Ay Sonu Gezisi/);

  assert.doesNotMatch(await boardOf("/?when=week"), /Ay Sonu Gezisi/);
  assert.match(await boardOf("/?when=all"), /Ay Sonu Gezisi/);

  const travel = await boardOf("/?when=all&category=travel");
  assert.match(travel, /Ay Sonu Gezisi/);
  assert.doesNotMatch(travel, /Bugünkü Kahve Buluşması/);

  assert.equal((await fetch(base + "/events/99999")).status, 404);
});

test("titles from SRS are escaped, never run as HTML", async () => {
  await api("POST", "/api/srs_events", admin.api_token, {
    events: [{ srs_id: "GE250-XSS", title: "<script>alert(1)</script> Etkinlik", starts_at: new Date(Date.now() + 86400000).toISOString() }],
  });
  const html = await page("/?when=all");
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;/);
});
