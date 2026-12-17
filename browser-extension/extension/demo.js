// SRS'deki tablo yapısının sahte etkinlikli kopyası. Yakalama ve mail kodu
// gerçek sayfadakiyle aynı: parser.js, content.js, background.js.
(() => {
  const MINUTE = 60000;
  const read = () => JSON.parse(localStorage.getItem("demo") || "null");
  const write = (state) => localStorage.setItem("demo", JSON.stringify(state));
  const fresh = () => ({ base: Math.floor(Date.now() / MINUTE) * MINUTE, registered: [] });

  let state = read();
  if (!state || state.base + 115 * MINUTE < Date.now()) write((state = fresh()));

  const events = [
    { name: "DEMO: Kısa film gösterimi", place: "Demo Salonu A", after: 120, note: "2 saat sonra başlıyor: mail yaklaşık 5 dakika içinde gelir" },
    { name: "DEMO: Satranç turnuvası", place: "Demo Salonu B", after: 185, note: "3 saat 5 dakika sonra başlıyor: mail yaklaşık 5-10 dakika sonra gelir" },
    { name: "DEMO: Kampüs koşusu", place: "Demo Parkuru", after: 1440, note: "Yarın: hatırlatma kurulur, mail şimdi gelmez" },
  ].map((e, i) => ({ ...e, id: (state.base / MINUTE) * 10 + i, start: state.base + e.after * MINUTE }));

  const srsDate = (ms) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(ms).map((x) => [x.type, x.value]));
    return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
  };
  const table = (title, columns, rows) => `<table><thead><tr><td colspan="${columns.length}"><h3>${title}</h3></td></tr></thead>
    <tbody><tr>${columns.map((c) => `<th>${c}</th>`).join("")}</tr>${rows.join("")}</tbody></table>`;
  const name = (e) => `<td>${e.name}<div class="note">${e.note}</div></td><td>${srsDate(e.start)}</td>`;
  const hidden = (e) => `<a class="detaillink" href="details?id=${e.id}" hidden></a>`;
  const isRegistered = (e) => state.registered.includes(e.id);

  document.getElementById("tables").innerHTML =
    table("Registered Activities", ["Activity", "Date Time", "Activity<br>Status", "Operation"],
      events.filter(isRegistered).map((e) => `<tr>${name(e)}<td>Active</td><td><a href="#" data-cancel="${e.id}">Cancel</a>${hidden(e)}</td></tr>`)) +
    table("Activities", ["Activity", "Date Time", "Place", "Operation"],
      events.map((e) => `<tr>${name(e)}<td>${e.place}</td><td>${isRegistered(e) ? "" : `<a href="#" class="register_activity" data-register="${e.id}">Register</a>`}${hidden(e)}</td></tr>`));

  document.addEventListener("click", (e) => {
    const { register, cancel } = e.target.dataset;
    if (!register && !cancel) return;
    e.preventDefault();
    if (!confirm(register ? "Bu demo etkinliğine kaydolmak istiyor musun?" : "Demo kaydını iptal etmek istiyor musun?")) return;
    const id = Number(register || cancel);
    write({ ...state, registered: register ? [...state.registered, id] : state.registered.filter((x) => x !== id) });
    location.reload();
  });
  document.getElementById("reset").addEventListener("click", () => {
    write(fresh());
    location.reload();
  });
})();
