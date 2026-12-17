const cellText = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const cellKey = (el) => cellText(el).toLowerCase().replace(/[^a-z#?]/g, "");

function tableColumns(table) {
  const row = [...table.rows].find((r) => r.querySelector("th"));
  return row ? [...row.cells].map(cellKey) : [];
}

// Bir etkinlik satırından ad, saat, yer ve id okur. Saat okunamazsa null döner.
function parseRow(row) {
  const cols = tableColumns(row.closest("table"));
  const at = (name) => (cols.includes(name) ? row.cells[cols.indexOf(name)] : null);
  const m = cellText(at("datetime")).match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
  const nameCell = at("activity");
  if (!m || !nameCell) return null;
  const copy = nameCell.cloneNode(true);
  copy.querySelectorAll(".note").forEach((n) => n.remove());
  const name = cellText(copy);
  const start = `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00+03:00`; // Türkiye saati
  const link = row.querySelector("a.detaillink");
  const id = link && (link.getAttribute("href") || "").match(/[?&]id=(\d+)/);
  return { id: id ? id[1] : `${name}|${start}`, name, start, place: cellText(at("place")), status: cellText(at("activitystatus")) };
}

// "Registered Activities" tablosu. Tablo yoksa null döner; böylece oturum
// düşerse veya sayfa değişirse kurulu hatırlatmalar silinmez.
function parseReservations(doc) {
  // Sayfada tablolar iç içe: yalnızca tablonun kendi başlığına bakılır.
  const find = (title) =>
    [...doc.querySelectorAll("table")].find((t) => t.tHead && cellKey(t.tHead.querySelector("h3")) === title);
  const rows = (table) =>
    [...table.tBodies].flatMap((b) => [...b.rows]).filter((r) => !r.querySelector("th")).map(parseRow).filter(Boolean);

  const registered = find("registeredactivities");
  if (!registered || !tableColumns(registered).includes("datetime")) return null;
  const all = find("activities");
  const places = new Map((all ? rows(all) : []).map((e) => [e.id, e.place]));
  return rows(registered)
    .filter((e) => !/complet|cancel/i.test(e.status))
    .map(({ id, name, start }) => ({ id, name, start, place: places.get(id) || "" }));
}
if (typeof module !== "undefined") module.exports = { parseReservations, parseRow };
