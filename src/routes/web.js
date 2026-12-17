// Server-rendered pages: board, event detail, join/leave, signup/login, profile.
import { Router } from "express";
import { defaultSend } from "../reminders.js";
import { CATEGORIES, EMAIL, createUser, checkPassword } from "../db.js";

export const DEPARTMENTS = [
  "ctis", "thm", "arch", "comd", "fa", "gra", "iaed", "laud", "man",
  "econ", "hist", "ir", "pols", "psyc", "edu", "cs", "eee", "ie", "me",
  "amer", "hart", "trin", "elit", "phil", "edeb", "law", "mus", "thea",
  "chem", "math", "mbg", "phys",
];

const TZ = "Europe/Istanbul";
const fmt = (opts) => new Intl.DateTimeFormat("tr-TR", { timeZone: TZ, ...opts });
const longFmt = fmt({ day: "numeric", month: "long", weekday: "long", hour: "2-digit", minute: "2-digit" });
const clockFmt = fmt({ hour: "2-digit", minute: "2-digit" });
const dayFmt = fmt({ day: "numeric" });
const monFmt = fmt({ month: "short" });
const ymdFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

// "18 Aralık Perşembe 15:40"
function formatLong(iso) {
  const parts = Object.fromEntries(longFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.day} ${parts.month} ${parts.weekday} ${parts.hour}:${parts.minute}`;
}
const localDay = (date) => ymdFmt.format(date); // YYYY-MM-DD in Istanbul
const dayNumber = (date) => Date.parse(localDay(date) + "T00:00:00Z") / 86400000;

export const helpers = {
  CATEGORIES,
  categoryLabel: (c) => CATEGORIES[c] || CATEGORIES.other,
  departmentLabel: (d) => (d || "").toUpperCase(),
  formatLong,
  dateDay: (iso) => dayFmt.format(new Date(iso)),
  dateMonth: (iso) => monFmt.format(new Date(iso)).replace(".", ""),
  timeRange(e) {
    const s = new Date(e.starts_at), en = new Date(e.ends_at);
    return `${formatLong(e.starts_at)} – ${localDay(s) === localDay(en) ? clockFmt.format(en) : formatLong(e.ends_at)}`;
  },
  daysLeft(e) {
    const days = dayNumber(new Date(e.starts_at)) - dayNumber(new Date());
    if (days <= 0) return "Bugün!";
    if (days === 1) return "Yarın";
    return `${days} gün kaldı`;
  },
  isHappening: (e) => { const n = new Date().toISOString(); return e.starts_at <= n && e.ends_at > n; },
  stamp(e) {
    if (helpers.isHappening(e)) return { label: "Şu an", style: "happening" };
    if (e.ends_at <= new Date().toISOString()) return { label: "Bitti", style: "inactive" };
    if (e.srs_id) return { label: "GE 250", style: "open" };
    return null;
  },
  truncate: (s, n) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s || ""),
  boardUrl(params) {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    const s = q.toString();
    return "/" + (s ? "?" + s : "") + "#etkinlikler";
  },
  formatDateTime: (iso) => (iso ? formatLong(iso) : "—"),
};

const gcalStamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function googleCalendarUrl(e) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${gcalStamp(e.starts_at)}/${gcalStamp(e.ends_at)}`,
    details: e.description,
    location: e.location || "",
  });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}

const PER_PAGE = 10;
const EVENT_COLUMNS = `e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS participants_count`;

export default function webRoutes(db) {
  const router = Router();

  // Current user, flash and helpers for every view
  router.use((req, res, next) => {
    const user = req.session?.userId ? db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.userId) : null;
    if (req.session && req.session.userId && !user) delete req.session.userId;
    res.locals.currentUser = user || null;
    res.locals.flash = req.session?.flash || {};
    // Set when Turbo asks for one part of a page (a <turbo-frame>); only that part is swapped in the browser
    res.locals.frameRequest = Boolean(req.get("Turbo-Frame"));
    if (req.session) delete req.session.flash;
    res.locals.title = null;
    Object.assign(res.locals, helpers);
    next();
  });

  const flash = (req, type, message) => { req.session.flash = { [type]: message }; };
  const requireLogin = (req, res, next) => {
    if (res.locals.currentUser) return next();
    flash(req, "alert", "Önce giriş yapmalısın.");
    res.redirect("/login");
  };

  // ---- Board ----
  router.get("/", (req, res) => {
    const now = new Date();
    const nowIso = now.toISOString();
    const weekEnd = new Date(now.getTime() + 7 * 86400000).toISOString();
    const groups = { current: "Güncel etkinlikler", past: "Geçmiş etkinlikler" };
    const group = req.query.when === "past" ? "past" : "current";
    const where = { current: "e.ends_at > ?", past: "e.ends_at <= ?" };

    const counts = {};
    for (const g of Object.keys(groups)) counts[g] = db.prepare(`SELECT COUNT(*) AS n FROM events e WHERE ${where[g]}`).get(nowIso).n;
    const pages = Math.max(1, Math.ceil(counts[group] / PER_PAGE));
    const page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const events = db.prepare(
      `SELECT ${EVENT_COLUMNS} FROM events e WHERE ${where[group]} ORDER BY e.starts_at ${group === "past" ? "DESC" : "ASC"} LIMIT ? OFFSET ?`
    ).all(nowIso, PER_PAGE, (page - 1) * PER_PAGE);
    const pinned = db.prepare(`SELECT ${EVENT_COLUMNS} FROM events e WHERE e.ends_at > ? ORDER BY e.starts_at LIMIT 3`).all(nowIso);

    // "Panom": the student's own board with this week's events (reminder still on)
    const user = res.locals.currentUser;
    const mine = user ? db.prepare(
      `SELECT ${EVENT_COLUMNS}, r.source, r.remind_at FROM registrations r JOIN events e ON e.id = r.event_id
       WHERE r.user_id = ? AND r.reminder_off = 0 AND e.ends_at > ? ORDER BY e.starts_at`
    ).all(user.id, nowIso) : [];
    const myWeek = mine.filter((e) => e.starts_at < weekEnd);
    const myIds = new Set(mine.map((e) => e.id));
    const myStats = user && {
      week: myWeek.length,
      upcoming: mine.length,
      srs: mine.filter((e) => e.source === "srs").length,
      next: mine[0] || null,
    };

    res.render("index", { title: "Etkinlikler", groups, group, counts, events, pinned, page, pages, myWeek, myIds, myStats });
  });

  // Dragging a note off "Panom": a site registration is dropped, an SRS one only loses its reminder
  // (the SRS registration is still real, so the next sync must not bring the reminder back).
  router.post("/events/:id/unpin", requireLogin, (req, res) => {
    const user = res.locals.currentUser;
    const reg = db.prepare("SELECT * FROM registrations WHERE user_id = ? AND event_id = ?").get(user.id, req.params.id);
    if (reg?.source === "srs") db.prepare("UPDATE registrations SET reminder_off = 1 WHERE id = ?").run(reg.id);
    else if (reg) db.prepare("DELETE FROM registrations WHERE id = ?").run(reg.id);
    flash(req, reg ? "notice" : "alert", reg ? "Panondan kaldırıldı, hatırlatma silindi." : "Bu etkinlik panonda değil.");
    res.redirect("/#etkinlikler");
  });

  // ---- Event detail ----
  const findEvent = (id) => db.prepare(`SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = ?`).get(Number(id));

  router.get("/events/:id", (req, res) => {
    const event = findEvent(req.params.id);
    if (!event) return res.status(404).render("not_found", { title: "Bulunamadı" });
    const participants = db.prepare(
      "SELECT u.id, u.name, r.source FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.event_id = ? ORDER BY r.created_at, r.id"
    ).all(event.id);
    const user = res.locals.currentUser;
    const joined = user ? participants.some((p) => p.id === user.id) : false;
    res.render("show", { title: event.title, event, participants, joined, calendarUrl: googleCalendarUrl(event) });
  });

  router.post("/events/:id/join", requireLogin, (req, res) => {
    const event = findEvent(req.params.id);
    if (!event) return res.status(404).render("not_found", { title: "Bulunamadı" });
    if (event.ends_at <= new Date().toISOString()) {
      flash(req, "alert", "Bu etkinlik bitti.");
    } else {
      const remindAt = new Date(Date.parse(event.starts_at) - 2 * 3600000).toISOString();
      db.prepare("INSERT OR IGNORE INTO registrations (user_id, event_id, source, remind_at) VALUES (?, ?, 'site', ?)")
        .run(res.locals.currentUser.id, event.id, remindAt);
      flash(req, "notice", "Etkinliğe katıldın. 1 gün ve 2 saat kala hatırlatacağız.");
    }
    res.redirect(`/events/${event.id}`);
  });

  // Switch a reminder off (or back on). The registration stays, so an SRS sync won't bring the reminder back.
  const setReminder = (off) => (req, res) => {
    const result = db.prepare("UPDATE registrations SET reminder_off = ? WHERE id = ? AND user_id = ?")
      .run(off, req.params.id, res.locals.currentUser.id);
    flash(req, result.changes ? "notice" : "alert",
      result.changes ? (off ? "Hatırlatma iptal edildi." : "Hatırlatma tekrar kuruldu.") : "Hatırlatma bulunamadı.");
    res.redirect("/profile#hatirlatmalar");
  };
  router.post("/reminders/:id/cancel", requireLogin, setReminder(1));
  // Demo: send the reminder mail now instead of waiting until an hour before the event
  router.post("/reminders/:id/send", requireLogin, (req, res) => {
    const user = res.locals.currentUser;
    const row = db.prepare(
      `SELECT r.id, e.id AS event_id, e.title, e.location, e.starts_at, e.ends_at FROM registrations r JOIN events e ON e.id = r.event_id
       WHERE r.id = ? AND r.user_id = ? AND r.reminded_at IS NULL AND r.reminder_off = 0`
    ).get(req.params.id, user.id);
    if (row) {
      db.prepare("UPDATE registrations SET reminded_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
      defaultSend({ user, event: { id: row.event_id, title: row.title, location: row.location, starts_at: row.starts_at, ends_at: row.ends_at } });
    }
    flash(req, row ? "notice" : "alert", row ? `Hatırlatma ${user.email} adresine gönderildi.` : "Bu hatırlatma gönderilemez.");
    res.redirect("/profile#hatirlatmalar");
  });
  router.post("/reminders/:id/restore", requireLogin, setReminder(0));

  router.post("/events/:id/leave", requireLogin, (req, res) => {
    const event = findEvent(req.params.id);
    if (!event) return res.status(404).render("not_found", { title: "Bulunamadı" });
    db.prepare("DELETE FROM registrations WHERE user_id = ? AND event_id = ?").run(res.locals.currentUser.id, event.id);
    flash(req, "notice", "Etkinlikten ayrıldın.");
    res.redirect(`/events/${event.id}`);
  });

  // ---- Signup ----
  router.get("/signup", (req, res) => {
    if (res.locals.currentUser) return res.redirect("/");
    res.render("signup", { title: "Hesap aç", values: {}, errors: [], DEPARTMENTS });
  });

  router.post("/signup", (req, res) => {
    const b = req.body || {};
    const values = {
      name: String(b.name || "").trim(),
      email: String(b.email || "").trim().toLowerCase(),
      department: String(b.department || ""),
    };
    const password = String(b.password || "");
    const errors = [];
    if (!values.name) errors.push("İsim boş olamaz");
    else if (values.name.length > 50) errors.push("İsim en fazla 50 karakter olabilir");
    if (!EMAIL.test(values.email)) errors.push("Geçerli bir email adresi gir");
    else if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(values.email)) errors.push("Bu email ile zaten bir hesap var");
    if (password.length < 8) errors.push("Şifre en az 8 karakter olmalı");
    if (password !== String(b.password_confirmation || "")) errors.push("Şifre tekrarı şifreyle uyuşmuyor");
    if (!DEPARTMENTS.includes(values.department)) errors.push("Bölüm seçmelisin");

    if (errors.length) return res.status(422).render("signup", { title: "Hesap aç", values, errors, DEPARTMENTS });

    const user = createUser(db, { ...values, password });
    req.session.userId = user.id;
    flash(req, "notice", "Hesabın açıldı. Hoş geldin!");
    res.redirect("/");
  });

  // ---- Login / logout ----
  router.get("/login", (req, res) => {
    if (res.locals.currentUser) return res.redirect("/");
    res.render("login", { title: "Giriş yap", email: "", error: null });
  });

  router.post("/login", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !checkPassword(password, user.password_hash)) {
      return res.status(422).render("login", { title: "Giriş yap", email, error: "Email veya şifre hatalı." });
    }
    req.session.regenerate(() => {
      req.session.userId = user.id;
      flash(req, "notice", "Giriş yaptın.");
      res.redirect("/");
    });
  });

  router.post("/logout", (req, res) => {
    req.session.destroy(() => res.redirect("/"));
  });

  // ---- Profile ----
  router.get("/profile", requireLogin, (req, res) => {
    const user = res.locals.currentUser;
    const nowIso = new Date().toISOString();
    const joined = db.prepare(
      `SELECT ${EVENT_COLUMNS} FROM events e JOIN registrations reg ON reg.event_id = e.id
       WHERE reg.user_id = ? AND e.ends_at > ? ORDER BY e.starts_at`
    ).all(user.id, nowIso);
    const reminders = db.prepare(
      `SELECT r.*, e.title, e.starts_at FROM registrations r JOIN events e ON e.id = r.event_id
       WHERE r.user_id = ? AND (r.source = 'srs' OR r.remind_at IS NOT NULL) AND e.ends_at > ?
       ORDER BY COALESCE(r.remind_at, e.starts_at)`
    ).all(user.id, nowIso); // past events (completed GE 250 activities) need no reminder
    res.render("profile", { title: user.name, user, joined, reminders });
  });

  return router;
}
