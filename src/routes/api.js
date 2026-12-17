// JSON endpoints for the browser extensions. They authenticate with the token shown on the student's profile.
import { Router } from "express";
import { CATEGORIES } from "../db.js";

const TITLE_MAX = 80;
const DEFAULT_DESCRIPTION = "GE 250 etkinliği (SRS'ten aktarıldı).";
const HOUR = 60 * 60 * 1000;
// remind_at is the last reminder (2 hours before); the one a day before is worked out from starts_at
const LEAD_TIME = 2 * HOUR;

const squish = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const truncate = (text, max) => (text.length > max ? text.slice(0, max - 3) + "..." : text);
const parseDate = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
export const remindAtFor = (startsAt) => new Date(new Date(startsAt).getTime() - LEAD_TIME).toISOString();

function transaction(db, fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// Creates or updates one event by its SRS id: returns { srs_id, id } or { srs_id, messages }.
function importFromSrs(db, owner, attributes = {}) {
  const srsId = squish(attributes.srs_id) || null;
  const title = truncate(squish(attributes.title), TITLE_MAX);
  const startsAt = parseDate(attributes.starts_at);
  const endsGiven = attributes.ends_at !== undefined && attributes.ends_at !== null && String(attributes.ends_at).trim() !== "";
  const endsAt = endsGiven ? parseDate(attributes.ends_at) : startsAt && new Date(startsAt.getTime() + 2 * HOUR);

  const messages = [];
  if (!srsId) messages.push("SRS kimliği boş olamaz");
  if (!title) messages.push("Başlık boş olamaz");
  if (!startsAt) messages.push("Başlangıç zamanı geçersiz");
  if (endsGiven && !endsAt) messages.push("Bitiş zamanı geçersiz");
  if (startsAt && endsAt && endsAt <= startsAt) messages.push("Bitiş zamanı başlangıçtan sonra olmalı");
  if (messages.length) return { srs_id: srsId, messages };

  const description = String(attributes.description ?? "").trim() || DEFAULT_DESCRIPTION;
  const location = squish(attributes.location) || null;
  const category = Object.hasOwn(CATEGORIES, attributes.category) ? attributes.category : null;
  const existing = db.prepare("SELECT id, category FROM events WHERE srs_id = ?").get(srsId);

  if (existing) {
    db.prepare(
      "UPDATE events SET title = ?, description = ?, location = ?, starts_at = ?, ends_at = ?, category = ? WHERE id = ?"
    ).run(title, description, location, startsAt.toISOString(), endsAt.toISOString(), category ?? existing.category, existing.id);
    // Keep pending reminders in step with a moved start time
    db.prepare("UPDATE registrations SET remind_at = ? WHERE event_id = ? AND source = 'srs' AND reminded_at IS NULL")
      .run(remindAtFor(startsAt), existing.id);
    return { srs_id: srsId, id: existing.id };
  }
  const result = db.prepare(
    "INSERT INTO events (srs_id, title, description, category, location, starts_at, ends_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(srsId, title, description, category ?? "other", location, startsAt.toISOString(), endsAt.toISOString(), owner.id);
  return { srs_id: srsId, id: Number(result.lastInsertRowid) };
}

export default function apiRoutes(db) {
  const router = Router();

  router.use((req, res, next) => {
    if (req.get("Authorization")) res.set("Access-Control-Allow-Origin", "*"); // token clients only; cookies never cross-site
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });

  router.use((req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get("Authorization") || "");
    const token = match && match[1].trim();
    const user = token
      ? db.prepare("SELECT * FROM users WHERE api_token = ?").get(token)
      : req.session?.userId && db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.userId);
    if (!user) return res.status(401).json({ error: token ? "Geçersiz eklenti anahtarı" : "Siteye giriş yapmalısın" });
    req.user = user;
    next();
  });

  const requireAdmin = (req, res, next) =>
    req.user.is_admin ? next() : res.status(403).json({ error: "Bu işlem sadece adminler içindir" });

  router.get("/me", (req, res) => {
    const { name, email, is_admin } = req.user;
    res.json({ name, email, is_admin: Boolean(is_admin) });
  });

  router.post("/srs_events", requireAdmin, (req, res) => {
    const rows = Array.isArray(req.body?.events) ? req.body.events : null;
    if (!rows) return res.status(400).json({ error: "events eksik" });

    const results = transaction(db, () => rows.map((row) => importFromSrs(db, req.user, row ?? {})));
    const saved = results.filter((r) => r.id !== undefined);
    const failed = results.filter((r) => r.messages);
    res.status(failed.length ? 422 : 200).json({ imported: saved.length, events: saved, errors: failed });
  });

  router.put("/registrations", (req, res) => {
    // An empty list is valid (everything was cancelled); a missing one is a broken request, so nothing changes
    if (!Array.isArray(req.body?.srs_ids)) return res.status(400).json({ error: "srs_ids eksik" });
    const srsIds = [...new Set(req.body.srs_ids.map((id) => String(id).trim()))];
    const userId = req.user.id;

    const result = transaction(db, () => {
      const known = srsIds.length
        ? db.prepare(`SELECT id, srs_id, starts_at FROM events WHERE srs_id IN (${srsIds.map(() => "?").join(",")})`).all(...srsIds)
        : [];
      const knownIds = new Set(known.map((e) => e.srs_id));

      const synced = db.prepare(
        "SELECT r.id, e.srs_id FROM registrations r JOIN events e ON e.id = r.event_id WHERE r.user_id = ? AND e.srs_id IS NOT NULL"
      ).all(userId);
      const removed = [];
      for (const row of synced) {
        if (knownIds.has(row.srs_id)) continue;
        db.prepare("DELETE FROM registrations WHERE id = ?").run(row.id);
        removed.push(row.srs_id);
      }

      const added = [];
      for (const event of known) {
        const existing = db.prepare("SELECT id, source FROM registrations WHERE user_id = ? AND event_id = ?").get(userId, event.id);
        if (!existing) {
          db.prepare("INSERT INTO registrations (user_id, event_id, source, remind_at) VALUES (?, ?, 'srs', ?)")
            .run(userId, event.id, remindAtFor(event.starts_at));
          added.push(event.srs_id);
        } else if (existing.source === "site") {
          db.prepare("UPDATE registrations SET source = 'srs', remind_at = ? WHERE id = ?").run(remindAtFor(event.starts_at), existing.id);
        }
      }
      return { added, removed, unknown: srsIds.filter((id) => !knownIds.has(id)) };
    });
    res.json(result);
  });

  router.post("/registrations/check", (req, res) => {
    const srsId = String(req.body?.srs_id ?? "").trim();
    const event = srsId ? db.prepare("SELECT id, title, starts_at FROM events WHERE srs_id = ?").get(srsId) : undefined;
    const registered = Boolean(event && db.prepare("SELECT 1 FROM registrations WHERE user_id = ? AND event_id = ?").get(req.user.id, event.id));
    res.json({ known: Boolean(event), registered, event: event ? { ...event } : null });
  });

  return router;
}
