// Two reminders per registration, unless the student switched them off:
//   "day":   once the event is less than 24 hours away (skipped if it is already within the last 2 hours)
//   "final": at remind_at = start - 2 hours
// Cancelled registrations are deleted, so they simply never show up here.
const DAY = 24 * 3600000;
const FINAL = 2 * 3600000;

export function dueReminders(db, now = new Date()) {
  const iso = now.toISOString();
  const select = `
    SELECT r.id AS registration_id, r.remind_at,
           u.id AS user_id, u.name AS user_name, u.email AS user_email,
           e.id AS event_id, e.title, e.location, e.starts_at, e.ends_at
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    JOIN events e ON e.id = r.event_id
    WHERE r.remind_at IS NOT NULL AND r.reminder_off = 0 AND r.reminded_at IS NULL AND e.ends_at > ?`;
  const final = db.prepare(`${select} AND r.remind_at <= ? ORDER BY r.remind_at`).all(iso, iso)
    .map((row) => ({ ...row, stage: "final" }));
  const day = db.prepare(`${select} AND r.day_reminded_at IS NULL AND e.starts_at <= ? AND e.starts_at > ? ORDER BY e.starts_at`)
    .all(iso, new Date(now.getTime() + DAY).toISOString(), new Date(now.getTime() + FINAL).toISOString())
    .map((row) => ({ ...row, stage: "day" }));
  return [...final, ...day];
}

const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Mail through Resend (https://resend.com) when RESEND_API_KEY is set; otherwise the reminder is only logged.
// Without a verified domain Resend only delivers from onboarding@resend.dev to the Resend account's own address.
export function defaultSend({ user, event, stage = "final" }) {
  const when = stage === "day" ? "yarın" : "2 saat sonra"
  const time = new Date(event.starts_at).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long", timeStyle: "short" });
  const where = event.location ? ` — ${event.location}` : "";
  console.log(`📧 Hatırlatma (${when}) → ${user.email}: "${event.title}" ${time}${where}`);
  if (!process.env.RESEND_API_KEY) return;

  const site = (process.env.SITE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
  fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || "Bilkent Activities <onboarding@resend.dev>",
      to: [user.email],
      subject: `Hatırlatma: ${event.title} ${when}`,
      text: `Merhaba ${user.name},\n\n"${event.title}" ${time}${where} başlıyor.\n\nEtkinlik: ${site}/events/${event.id}\n\nBilkent Activities`,
      html: `<p>Merhaba ${escapeHtml(user.name)},</p><p><strong>${escapeHtml(event.title)}</strong> ${escapeHtml(time + where)} başlıyor.</p>` +
            `<p><a href="${site}/events/${event.id}">Etkinliği gör</a></p><p>Bilkent Activities</p>`,
    }),
  })
    .then(async (res) => console.log(res.ok ? `   ✓ Resend ile gönderildi (${user.email})` : `   ✗ Resend hatası ${res.status}: ${await res.text()}`))
    .catch((error) => console.error("   ✗ Resend'e ulaşılamadı:", error.message));
}

export function sendDueReminders(db, now = new Date(), send = defaultSend) {
  const sent = [];
  for (const row of dueReminders(db, now)) {
    // Claim first so a slow or failing send never produces duplicates
    const column = row.stage === "day" ? "day_reminded_at" : "reminded_at";
    const claimed = db.prepare(`UPDATE registrations SET ${column} = ? WHERE id = ? AND ${column} IS NULL`)
      .run(now.toISOString(), row.registration_id);
    if (!claimed.changes) continue;
    const user = { id: row.user_id, name: row.user_name, email: row.user_email };
    const event = { id: row.event_id, title: row.title, location: row.location, starts_at: row.starts_at, ends_at: row.ends_at };
    try {
      send({ user, event, stage: row.stage });
      sent.push(row.registration_id);
    } catch (error) {
      console.error(`Hatırlatma gönderilemedi (kayıt ${row.registration_id}):`, error);
    }
  }
  return sent;
}

export function startReminderWorker(db, intervalMs = 30000) {
  const tick = () => {
    try {
      sendDueReminders(db, new Date());
    } catch (error) {
      console.error("Hatırlatma işçisi hatası:", error);
    }
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return timer;
}
