// Sends the reminder shortly before the event (remind_at = start - 1 hour), unless the student cancelled meanwhile.
// Cancelled registrations are deleted, so they simply never show up here.

export function dueReminders(db, now = new Date()) {
  const iso = now.toISOString();
  return db.prepare(`
    SELECT r.id AS registration_id, r.remind_at,
           u.id AS user_id, u.name AS user_name, u.email AS user_email,
           e.id AS event_id, e.title, e.location, e.starts_at, e.ends_at
    FROM registrations r
    JOIN users u ON u.id = r.user_id
    JOIN events e ON e.id = r.event_id
    WHERE r.remind_at IS NOT NULL AND r.remind_at <= ? AND r.reminded_at IS NULL AND e.ends_at > ?
    ORDER BY r.remind_at
  `).all(iso, iso);
}

export function defaultSend({ user, event }) {
  // No SMTP dependency: even with SMTP_URL set, the reminder is logged (hackathon scope).
  const time = new Date(event.starts_at).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  console.log(
    `📧 Hatırlatma → ${user.email}: "${event.title}" ${time}${event.location ? ` — ${event.location}` : ""}\n` +
    `   Merhaba ${user.name}, kayıtlı olduğun GE 250 etkinliği yaklaşık 1 saat sonra başlıyor.`
  );
}

export function sendDueReminders(db, now = new Date(), send = defaultSend) {
  const sent = [];
  for (const row of dueReminders(db, now)) {
    // Claim first so a slow or failing send never produces duplicates
    const claimed = db.prepare("UPDATE registrations SET reminded_at = ? WHERE id = ? AND reminded_at IS NULL")
      .run(now.toISOString(), row.registration_id);
    if (!claimed.changes) continue;
    const user = { id: row.user_id, name: row.user_name, email: row.user_email };
    const event = { id: row.event_id, title: row.title, location: row.location, starts_at: row.starts_at, ends_at: row.ends_at };
    try {
      send({ user, event });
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
