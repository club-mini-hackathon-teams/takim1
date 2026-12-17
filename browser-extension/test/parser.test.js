const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { parseReservations, parseRow } = require("../extension/parser.js");

const note = '<div class="note">Language: English</div>';
const registeredRow = (name, date, status, id) =>
  `<tr><td>${name}${note}</td><td>${date}</td><td>${status}</td><td><a class="detaillink" href="details?id=${id}">Details</a></td></tr>`;

// SRS'deki gibi: iki tablo, ikisi de bir dış tablonun içinde.
const page = (rows) => new JSDOM(`<table><tr><td>
  <table><thead><tr><td><h3>Registered Activities</h3></td></tr></thead><tbody>
    <tr><th>Activity</th><th>Date Time</th><th>Activity<br>Status</th><th>Operation</th></tr>${rows}</tbody></table>
  <table><thead><tr><td><h3>Activities</h3></td></tr></thead><tbody>
    <tr><th>Activity</th><th>Date Time</th><th>Place</th><th>Operation</th></tr>
    <tr><td>Konser</td><td>20/02/2027 20:30</td><td>Konser Salonu</td><td><a class="register_activity" href="#">Register</a>
    <a class="detaillink" href="details?id=2">Details</a></td></tr></tbody></table>
</td></tr></table>`).window.document;

const konser = { id: "2", name: "Konser", start: "2027-02-20T20:30:00+03:00", place: "Konser Salonu" };

test("yaklaşan rezervasyonu okur, tamamlananı atlar", () => {
  const doc = page(registeredRow("Eski", "10/10/2026 15:00", "Completed", 1) + registeredRow("Konser", "20/02/2027 20:30", "Active", 2));
  assert.deepEqual(parseReservations(doc), [konser]);
});

test("rezervasyon yoksa boş liste, tablo yoksa null döner", () => {
  assert.deepEqual(parseReservations(page("")), []);
  assert.equal(parseReservations(new JSDOM("<p>Giriş yap</p>").window.document), null);
});

test("Register satırından ad, saat ve yeri okur", () => {
  const row = page("").querySelector("a.register_activity").closest("tr");
  const { status, ...event } = parseRow(row);
  assert.deepEqual(event, konser);
});
