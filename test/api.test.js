import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { openDb, createUser } from "../src/db.js";
import { dueReminders, sendDueReminders } from "../src/reminders.js";

let db, server, base, admin, student, other;
const HOUR = 3600 * 1000;
const future = (hours) => new Date(Date.now() + hours * HOUR).toISOString();

before(async () => {
  db = openDb(":memory:");
  admin = createUser(db, { name: "Admin", email: "admin@bilkent.edu.tr", password: "secret123", isAdmin: true });
  student = createUser(db, { name: "Öğrenci", email: "ogr@ug.bilkent.edu.tr", password: "secret123" });
  other = createUser(db, { name: "Diğer", email: "diger@ug.bilkent.edu.tr", password: "secret123" });
  server = buildApp({ db }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

async function api(method, path, user, body) {
  const headers = { "Content-Type": "application/json" };
  if (user) headers.Authorization = `Bearer ${typeof user === "string" ? user : user.api_token}`;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
}
const importEvents = (events, user = admin) => api("POST", "/srs_events", user, { events });
const sync = (srs_ids, user = student) => api("PUT", "/registrations", user, srs_ids === undefined ? {} : { srs_ids });
const regCount = (user = student) => db.prepare("SELECT count(*) AS n FROM registrations WHERE user_id = ?").get(user.id).n;

test("auth: missing or bad token is 401, /me shows who is connected, CORS preflight", async () => {
  assert.deepEqual((await api("GET", "/me")).body, { error: "Siteye giriş yapmalısın" });
  assert.equal((await api("GET", "/me", "nope")).status, 401);
  const me = await api("GET", "/me", student);
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, { name: "Öğrenci", email: "ogr@ug.bilkent.edu.tr", is_admin: false });
  assert.equal(me.headers.get("access-control-allow-origin"), "*");
  const pre = await fetch(base + "/srs_events", { method: "OPTIONS" });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("access-control-allow-headers"), /Authorization/);
});

test("import: non-admin 403, bad token 401", async () => {
  const res = await importEvents([{ srs_id: "X1", title: "T", starts_at: future(5) }], student);
  assert.equal(res.status, 403);
  assert.deepEqual(res.body, { error: "Bu işlem sadece adminler içindir" });
  assert.equal((await importEvents([], "bad")).status, 401);
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE srs_id = 'X1'").get().n, 0);
});

test("import creates then updates without duplicates; ends_at defaults to +2h", async () => {
  const startsAt = future(48);
  const first = await importEvents([{ srs_id: " GE-1 ", title: "  Kariyer   Günü ", starts_at: startsAt, category: "social" }]);
  assert.equal(first.status, 200);
  assert.equal(first.body.imported, 1);
  assert.equal(first.body.events[0].srs_id, "GE-1");
  const id = first.body.events[0].id;
  let row = db.prepare("SELECT * FROM events WHERE id = ?").get(id);
  assert.equal(row.title, "Kariyer Günü");
  assert.equal(row.description, "GE 250 etkinliği (SRS'ten aktarıldı).");
  assert.equal(row.category, "social");
  assert.equal(row.ends_at, new Date(Date.parse(startsAt) + 2 * HOUR).toISOString());

  const second = await importEvents([{ srs_id: "GE-1", title: "x".repeat(100), starts_at: startsAt, location: "B Binası" }]);
  assert.equal(second.status, 200);
  assert.equal(second.body.events[0].id, id);
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE srs_id = 'GE-1'").get().n, 1);
  row = db.prepare("SELECT * FROM events WHERE id = ?").get(id);
  assert.equal(row.title.length, 80);
  assert.equal(row.category, "social", "keeps the existing category when none is sent");
  assert.equal(row.location, "B Binası");
});

test("import: invalid rows come back as 422 errors with their srs_id, valid ones still saved", async () => {
  const res = await importEvents([
    { srs_id: "GE-OK", title: "Fine", starts_at: future(10) },
    { srs_id: "GE-BAD", title: "Bad date", starts_at: "not a date" },
    { srs_id: "GE-NOTITLE", title: "  ", starts_at: future(10) },
  ]);
  assert.equal(res.status, 422);
  assert.equal(res.body.imported, 1);
  assert.deepEqual(res.body.errors.map((e) => e.srs_id), ["GE-BAD", "GE-NOTITLE"]);
  assert.ok(res.body.errors[0].messages.length > 0);
});

test("registration sync: adds (with unknown), idempotent, removes cancelled, upgrades site registrations", async () => {
  await importEvents([
    { srs_id: "S-1", title: "Bir", starts_at: future(30) },
    { srs_id: "S-2", title: "İki", starts_at: future(40) },
    { srs_id: "S-3", title: "Üç", starts_at: future(50) },
  ]);
  const s3 = db.prepare("SELECT id, starts_at FROM events WHERE srs_id = 'S-3'").get();
  db.prepare("INSERT INTO registrations (user_id, event_id, source) VALUES (?, ?, 'site')").run(student.id, s3.id);

  let res = await sync(["S-1", "S-2", "S-3", "NOPE"]);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.added.sort(), ["S-1", "S-2"]);
  assert.deepEqual(res.body.removed, []);
  assert.deepEqual(res.body.unknown, ["NOPE"]);
  const upgraded = db.prepare("SELECT * FROM registrations WHERE user_id = ? AND event_id = ?").get(student.id, s3.id);
  assert.equal(upgraded.source, "srs");
  assert.equal(upgraded.remind_at, new Date(Date.parse(s3.starts_at) - 2 * HOUR).toISOString(), "last reminder 2 hours before");

  res = await sync(["S-1", "S-2", "S-3"]);
  assert.deepEqual(res.body, { added: [], removed: [], unknown: [] });
  assert.equal(regCount(), 3);

  res = await sync(["S-1", "S-3"]);
  assert.deepEqual(res.body, { added: [], removed: ["S-2"], unknown: [] });
  assert.equal(regCount(), 2);

  const check = await api("POST", "/registrations/check", student, { srs_id: "S-1" });
  assert.equal(check.body.known, true);
  assert.equal(check.body.registered, true);
  assert.equal(check.body.event.title, "Bir");
  assert.deepEqual((await api("POST", "/registrations/check", student, { srs_id: "S-2" })).body.registered, false);
  assert.deepEqual((await api("POST", "/registrations/check", student, { srs_id: "zzz" })).body, { known: false, registered: false, event: null });
});

test("registration sync: missing srs_ids is 400 and removes nothing; empty list removes all", async () => {
  const before = regCount();
  assert.ok(before > 0);
  let res = await sync(undefined);
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: "srs_ids eksik" });
  assert.equal((await api("PUT", "/registrations", student, { srs_ids: "S-1" })).status, 400);
  assert.equal(regCount(), before);

  res = await sync([]);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.removed.sort(), ["S-1", "S-3"]);
  assert.equal(regCount(), 0);
});

test("reminders: a day before and 2 hours before, each once, never for removed registrations or ended events", async () => {
  await importEvents([
    { srs_id: "R-1", title: "Hatırlatılacak", starts_at: future(0.5), location: "Mithat Çoruh" },
    { srs_id: "R-2", title: "İptal edilecek", starts_at: future(0.5) },
    { srs_id: "R-3", title: "Uzak", starts_at: future(30) },
  ]);
  await sync(["R-1", "R-2", "R-3"], other);
  await sync(["R-1", "R-3"], other); // R-2 cancelled on SRS

  const due = dueReminders(db);
  assert.deepEqual(due.map((r) => `${r.title}/${r.stage}`), ["Hatırlatılacak/final"], "30 hours away: nothing yet for Uzak");

  const sent = [];
  sendDueReminders(db, new Date(), (msg) => sent.push(msg));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].user.email, "diger@ug.bilkent.edu.tr");
  assert.equal(sent[0].event.title, "Hatırlatılacak");

  sendDueReminders(db, new Date(), (msg) => sent.push(msg));
  assert.equal(sent.length, 1, "not sent twice");

  // 24 hours before R-3: the "day" reminder; 2 hours before: the last one. R-1 has ended by then.
  sendDueReminders(db, new Date(Date.now() + 7 * HOUR), (msg) => sent.push(msg));
  sendDueReminders(db, new Date(Date.now() + 8 * HOUR), (msg) => sent.push(msg));
  sendDueReminders(db, new Date(Date.now() + 28.5 * HOUR), (msg) => sent.push(msg));
  sendDueReminders(db, new Date(Date.now() + 29 * HOUR), (msg) => sent.push(msg));
  assert.deepEqual(sent.map((m) => `${m.event.title}/${m.stage}`), ["Hatırlatılacak/final", "Uzak/day", "Uzak/final"]);

  // Ended events are skipped even if never reminded
  db.prepare("UPDATE registrations SET reminded_at = NULL, day_reminded_at = NULL").run();
  assert.deepEqual(dueReminders(db, new Date(Date.now() + 100 * HOUR)), []);
});
