import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { openDb, createUser } from "../src/db.js";

let server, base, db, eventId;

before(async () => {
  db = openDb(":memory:");
  const admin = createUser(db, { name: "Admin", email: "admin@bilkent.edu.tr", password: "password123", isAdmin: true });
  const start = new Date(Date.now() + 2 * 86400000);
  eventId = db.prepare("INSERT INTO events (srs_id, title, description, category, location, starts_at, ends_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run("GE250-1", "Kariyer Günleri 2026", "Şirketler kampüste", "other", "Amfi", start.toISOString(), new Date(start.getTime() + 3600000).toISOString(), admin.id).lastInsertRowid;
  server = buildApp({ db }).listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const post = (path, data, cookie) => fetch(base + path, {
  method: "POST", redirect: "manual",
  headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) },
  body: new URLSearchParams(data),
});
const signupData = (email) => ({ name: "Test Öğrenci", email, password: "password123", password_confirmation: "password123", department: "cs" });

test("signup rejects non-Bilkent email", async () => {
  const res = await post("/signup", signupData("someone@gmail.com"));
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Email Bilkent adresi olmalı/);
});

let cookie;
test("signup accepts ug.bilkent.edu.tr and logs in", async () => {
  const res = await post("/signup", signupData("ogrenci@ug.bilkent.edu.tr"));
  assert.equal(res.status, 302);
  cookie = res.headers.get("set-cookie").split(";")[0];
  const profile = await fetch(base + "/profile", { headers: { cookie } });
  assert.equal(profile.status, 200);
  assert.match(await profile.text(), /Eklenti anahtarın/);
});

test("home page lists an upcoming event", async () => {
  const html = await (await fetch(base + "/?when=all")).text();
  assert.match(html, /Kariyer Günleri 2026/);
  assert.match(html, /GE 250/);
});

test("join creates a registration", async () => {
  const res = await post(`/events/${eventId}/join`, {}, cookie);
  assert.equal(res.status, 302);
  const row = db.prepare("SELECT * FROM registrations WHERE event_id = ?").get(eventId);
  assert.equal(row.source, "site");
  assert.ok(row.remind_at);
  const page = await (await fetch(`${base}/events/${eventId}`, { headers: { cookie } })).text();
  assert.match(page, /Ayrıl/);
});
