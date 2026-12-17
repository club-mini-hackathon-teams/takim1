// SQLite through Node's built-in driver: no database server to install.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const CATEGORIES = {
  sports: "Spor", study: "Ders", project: "Proje", social: "Sosyal", games: "Oyun",
  music: "Müzik", arts: "Sanat", travel: "Gezi", volunteering: "Gönüllülük", other: "Diğer",
};

// Bilkent accounts only: bilkent.edu.tr or a subdomain such as ug.bilkent.edu.tr
// Any address works; the reminder mails go to whatever the student signs up with
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function openDb(file = process.env.DB_FILE || "data/app.sqlite") {
  if (file !== ":memory:") mkdirSync("data", { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 50),
      email TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
      password_hash TEXT NOT NULL,
      department TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      api_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,
      srs_id TEXT UNIQUE,                       -- set for GE 250 events imported from SRS
      title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80),
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      location TEXT,
      starts_at TEXT NOT NULL,                  -- ISO 8601, UTC
      ends_at TEXT NOT NULL CHECK (ends_at > starts_at),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      source TEXT NOT NULL DEFAULT 'site' CHECK (source IN ('site', 'srs')),  -- srs = confirmed by the student extension
      remind_at TEXT,                           -- when the reminder is due (event start - 1 hour)
      reminded_at TEXT,                         -- set once the reminder went out
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, event_id)
    );
  `);
  // Added after the first schema: the student can switch a reminder off without leaving the event
  try { db.exec("ALTER TABLE registrations ADD COLUMN reminder_off INTEGER NOT NULL DEFAULT 0"); } catch {}
  // Two reminders: a day before (day_reminded_at) and 2 hours before (remind_at / reminded_at)
  try { db.exec("ALTER TABLE registrations ADD COLUMN day_reminded_at TEXT"); } catch {}
  return db;
}

export const newToken = () => randomBytes(24).toString("hex");

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const candidate = scryptSync(password, salt, 64);
  return timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}

export function createUser(db, { name, email, password, department = "cs", isAdmin = false }) {
  const result = db.prepare(
    "INSERT INTO users (name, email, password_hash, department, is_admin, api_token) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(name.trim(), email.trim().toLowerCase(), hashPassword(password), department, isAdmin ? 1 : 0, newToken());
  return db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
}
