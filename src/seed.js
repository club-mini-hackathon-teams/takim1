// Demo data: npm run seed (uses DB_FILE or data/app.sqlite). Safe to run again: wipes existing rows first.
import { openDb, createUser } from "./db.js";

const db = openDb();
db.exec("DELETE FROM registrations; DELETE FROM events; DELETE FROM users;");

const PASSWORD = "password123";
const admin = createUser(db, { name: "Etkinlik Yöneticisi", email: "admin@bilkent.edu.tr", password: PASSWORD, department: "cs", isAdmin: true });
const studentData = [
  ["Ayşe Yılmaz", "cs"], ["Mehmet Kaya", "eee"], ["Zeynep Demir", "psyc"],
  ["Can Öztürk", "ie"], ["Elif Şahin", "arch"], ["Burak Çelik", "econ"],
];
const students = studentData.map(([name, department], i) =>
  createUser(db, { name, email: `ogrenci0${i + 1}@ug.bilkent.edu.tr`, password: PASSWORD, department }));

const HOUR = 3600000;
const now = Date.now();
// Start of today in Istanbul (UTC+3), in ms
const todayStart = Date.parse(new Date(now + 3 * HOUR).toISOString().slice(0, 10) + "T00:00:00+03:00");
const at = (dayOffset, hour, minute = 0) => todayStart + dayOffset * 24 * HOUR + hour * HOUR + minute * 60000;
const iso = (ms) => new Date(ms).toISOString();

const events = [
  // [srs_id, title, description, category, location, start ms, duration hours]
  [null, "Akşam Basketbol Maçı", "Spor salonunda dostluk maçı. Herkes gelebilir, takımlar sahada kurulur.", "sports", "Ana Spor Salonu", now - HOUR, 2],
  ["GE250-1001", "Kariyer Günleri 2026", "Türkiye'nin önde gelen şirketleri kampüste. Staj ve iş fırsatları için standları gez, özgeçmişini getirmeyi unutma.", "other", "Mithat Çoruh Amfi", Math.max(at(0, 15, 40), now + 2 * HOUR), 1.5],
  [null, "Final Öncesi Çalışma Grubu", "MATH 102 finaline birlikte hazırlanıyoruz. Geçmiş yıl soruları çözülecek.", "study", "Kütüphane Grup Odası 3", at(1, 14), 3],
  ["GE250-1002", "Yapay Zekâ Semineri", "Büyük dil modelleri nasıl çalışır? Konuk konuşmacıyla soru-cevaplı bir seminer.", "other", "EE-01 Amfi", at(1, 17, 30), 1.5],
  ["GE250-1003", "Yılbaşı Konseri", "Bilkent Senfoni Orkestrası'ndan yeni yıla özel konser.", "music", "Bilkent Konser Salonu", at(3, 19, 30), 2],
  [null, "Masa Oyunları Akşamı", "Catan, Codenames ve daha fazlası. Oyunlar bizden, eğlence sizden.", "games", "Kafe Bilkent", at(2, 18), 3],
  ["GE250-1004", "Çağdaş Sanat Atölyesi", "Grafik tasarım bölümüyle birlikte uygulamalı bir atölye. Malzemeler sağlanır.", "arts", "FF Binası Atölye", at(5, 13, 40), 2],
  [null, "Köy Okulu Gönüllü Ziyareti", "Ankara çevresindeki bir köy okuluna kitap ve kırtasiye götürüyoruz.", "volunteering", "Ana Kapı (servis)", at(6, 9), 6],
  ["GE250-1005", "Girişimcilik Paneli", "Bilkent mezunu girişimciler deneyimlerini anlatıyor.", "other", "Mithat Çoruh Amfi", at(10, 15, 40), 2],
  [null, "Kapadokya Gezisi", "Hafta sonu Kapadokya'ya iki günlük kulüp gezisi.", "travel", "Doğu Kampüs otobüs durağı", at(14, 7), 36],
];

const insertEvent = db.prepare(
  "INSERT INTO events (srs_id, title, description, category, location, starts_at, ends_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
const eventIds = events.map(([srsId, title, description, category, location, start, hours]) =>
  insertEvent.run(srsId, title, description, category, location, iso(start), iso(start + hours * HOUR), admin.id).lastInsertRowid);

const insertReg = db.prepare("INSERT OR IGNORE INTO registrations (user_id, event_id, source, remind_at) VALUES (?, ?, ?, ?)");
const register = (user, eventIndex, source = "site") => {
  const start = Date.parse(db.prepare("SELECT starts_at FROM events WHERE id = ?").get(eventIds[eventIndex]).starts_at);
  insertReg.run(user.id, eventIds[eventIndex], source, iso(start - HOUR));
};
register(students[0], 1, "srs"); register(students[0], 3, "srs"); register(students[0], 5);
register(students[1], 0); register(students[1], 1, "srs"); register(students[1], 4, "srs");
register(students[2], 2); register(students[2], 4); register(students[3], 5); register(students[3], 7);
register(students[4], 6, "srs"); register(students[5], 8, "srs"); register(students[5], 2);

console.log(`Seeded ${events.length} events, ${students.length + 1} users into ${process.env.DB_FILE || "data/app.sqlite"}.`);
console.log("Admin:    admin@bilkent.edu.tr / password123");
console.log("Students: ogrenci01..06@ug.bilkent.edu.tr / password123");
