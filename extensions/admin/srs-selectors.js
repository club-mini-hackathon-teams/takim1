/*
 * srs-selectors.js — TÜM SRS DOM seçicileri ve ayrıştırma mantığı bu dosyadadır.
 * ALL SRS DOM selectors and parsing live in this file. If the SRS GE 250 page
 * changes (or once we see its real HTML), ONLY edit this file.
 *
 * The file is identical in extensions/admin and extensions/student (Chrome
 * extensions cannot share files), keep both copies in sync.
 *
 * It exposes globalThis.BilkentSRS = { SELECTORS, parseEventRow, findEventRows,
 * isGe250Page, ...pure helpers }. The pure helpers (date/time parsing, id
 * extraction, hashing, parseRowData) take plain strings/objects so they can be
 * tested from Node (see extensions/fixtures/check-parser.mjs).
 *
 * How the default (heuristic) parser works:
 *  1. Candidate rows = every <tr> without a nested table (SELECTORS.eventRow).
 *  2. A row is an event if its cells contain a date (dd.mm.yyyy, dd/mm/yyyy or
 *     yyyy-mm-dd) AND a time (HH:MM). "13:30-15:20" gives start and end.
 *  3. title = longest cell that is not date/time/location/button/number.
 *  4. location = cell that looks like a Bilkent room (B-Z01, EE 101, FFB05...)
 *     or contains Hall/Salon/Amfi/Online..., else the short cell after the time.
 *  5. srs_id = id found in the row (link ?id=/eventId=, onclick numeric
 *     argument, data-* attribute, numeric input value), else "h-" + hash of
 *     title+date+time (stable across page loads).
 *  6. registered = row has a Cancel/İptal button or a cell whose whole text is
 *     "Registered"/"Kayıtlı" (or the row is inside SELECTORS.myRegistrationsContainer).
 *  Dates are Europe/Istanbul local time (UTC+3, no DST) → ISO UTC strings.
 */
(function (g) {
  "use strict";

  const SELECTORS = {
    // Page is considered the GE 250 page if its text/URL (or a parent frame's) contains one of these.
    pageMarkers: ["GE 250", "GE250", "GE 251", "GE251", "GE-250"],
    // Candidate event rows. Replace with e.g. "table#activities tr.event" once known.
    eventRow: "tr",
    // Cells inside a row.
    cell: ":scope > td, :scope > th",
    // Optional explicit cell selectors inside a row (null = heuristic). E.g. "td:nth-child(2)".
    titleCell: null,
    // Header texts that name the title / location columns (used when titleCell etc. are not set)
    titleHeader: /^(activity|activities|event|etkinlik|aktivite|title|başlık|name|ad[ıi]?)$/i,
    locationHeader: /^(place|location|venue|room|yer|mekan|mekân|konum|salon)$/i,
    durationHeader: /^(activity )?duration$|^(etkinlik )?süre(si)?$/i,
    // Real SRS GE 250 page (stars.bilkent.edu.tr/ge250/srs): each table starts with an <h3> title.
    // Rows under "Registered Activities" are the student's registrations; "Past Activities" are skipped.
    registeredSection: /registered activities|kayıtlı etkinlikler/i,
    skipSection: /past activities|previous|geçmiş/i,
    // Inside a cell, text that is not part of the value (e.g. "Language: English" under the title)
    cellNoise: ".note",
    dateCell: null,
    timeCell: null,
    locationCell: null,
    // Attributes on the row (or elements in it) that directly hold the SRS event id.
    idAttributes: ["data-id", "data-event-id", "data-eventid", "data-activity-id", "data-activityid"],
    // Query-string / argument names that hold the id in links or onclick handlers.
    idParamNames: ["id", "eventId", "event_id", "eventid", "activityId", "activity_id", "actId", "aid"],
    // Clickable elements inside a row.
    buttons: "input[type=button], input[type=submit], button, a",
    registerButtonText: /(?<!\p{L})(register|kaydol|kayıt ol|katıl|enroll)(?!\p{L})/iu,
    cancelButtonText: /(?<!\p{L})(cancel|[iİ]ptal|unregister|withdraw|drop|vazgeç)(?!\p{L})/iu,
    // A cell whose WHOLE text matches this marks the row as registered.
    registeredCellText: /^\s*(registered|kayıtlı|KAYITLI|kayıt olundu|enrolled|✓|✔)\s*$/i,
    // Optional container listing ONLY the student's registrations (e.g. "#myRegistrations").
    // If set and present, every event row inside it counts as registered.
    myRegistrationsContainer: null,
    // Room-like location cell.
    locationPattern: /^([A-Z]{1,3}-?\s?Z?\d{2,3}\b|.*\b(hall|salon|amfi|amphi|auditorium|odeon|online|zoom|meeting room|library|kütüphane|spor|sports|stadium|dormitory|yurt)\b)/i,
    // Alert text meaning "event is full".
    fullAlertText: /dolu|full|kontenjan|capacity|quota|no (available )?seats?/i,
    // Sync safety: do not send a registration list unless at least one event row was parsed.
    requireEventRowsForSync: true,
    defaultCategory: "GE 250",
  };

  const DATE_RE = /\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/;
  const TIME_RE = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;

  function clean(s) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  }

  /** "05.03.2026" | "2026-03-05" → {y,m,d} or null */
  function parseDate(str) {
    const m = DATE_RE.exec(String(str || ""));
    if (!m) return null;
    if (m[1]) return { y: +m[3], m: +m[2], d: +m[1] };
    return { y: +m[4], m: +m[5], d: +m[6] };
  }

  /** all "HH:MM" in a string → [{h,min}] */
  function parseTimes(str) {
    const out = [];
    const s = String(str || "");
    TIME_RE.lastIndex = 0;
    let m;
    while ((m = TIME_RE.exec(s))) out.push({ h: +m[1], min: +m[2] });
    return out;
  }

  /** Istanbul local (UTC+3, no DST) → ISO UTC */
  function toIsoIstanbul(date, time) {
    if (!date) return null;
    const t = time || { h: 0, min: 0 };
    const ms = Date.UTC(date.y, date.m - 1, date.d, t.h - 3, t.min);
    return isNaN(ms) ? null : new Date(ms).toISOString();
  }

  /** convenience: parseDateTime("05.03.2026", "13:30") → "2026-03-05T10:30:00.000Z" */
  function parseDateTime(dateStr, timeStr) {
    const d = parseDate(dateStr);
    const t = parseTimes(timeStr || dateStr)[0];
    return toIsoIstanbul(d, t);
  }

  /** FNV-1a 32-bit → base36 */
  function hash(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  }

  /** Try to pull an SRS id out of one string (href, onclick, attribute value). */
  function extractIdFromString(str) {
    const s = String(str || "");
    if (!s) return null;
    const names = SELECTORS.idParamNames.join("|");
    let m = new RegExp("[?&;](?:" + names + ")=([A-Za-z0-9_-]+)", "i").exec(s);
    if (m) return m[1];
    m = new RegExp("\\b(?:" + names + ")\\s*[:=]\\s*['\"]?([A-Za-z0-9_-]+)", "i").exec(s);
    if (m && /\d/.test(m[1])) return m[1];
    // onclick="register(1234)" / "doCancel('5678', ...)"
    m = /[A-Za-z_$][\w$.]*\s*\(\s*['"]?(\d{2,})['"]?/.exec(s);
    if (m) return m[1];
    if (/^\s*\d{2,}\s*$/.test(s)) return s.trim();
    return null;
  }

  /**
   * Pure row parser. data = {
   *   cells: [string],                     // visible text of each cell
   *   idSources: [string],                 // attribute values (href, onclick, data-*, value) in priority order
   *   buttons: [{text, source}],           // clickable things: label + onclick/href/value
   *   inMyRegistrations: boolean
   * }  → event object or null
   */
  function parseRowData(data) {
    const cells = (data.cells || []).map(clean);
    const buttons = data.buttons || [];
    // only action buttons count as "junk" text (a title is often itself a link)
    const buttonTexts = new Set(buttons.map((b) => clean(b.text))
      .filter((t) => t && t.length < 25 && (SELECTORS.registerButtonText.test(t) || SELECTORS.cancelButtonText.test(t))));

    let dateIdx = -1, date = null;
    for (let i = 0; i < cells.length; i++) {
      const d = parseDate(cells[i]);
      if (d) { dateIdx = i; date = d; break; }
    }
    if (!date) return null;
    let timeIdx = -1, times = [];
    for (let i = 0; i < cells.length; i++) {
      const withoutDate = cells[i].replace(DATE_RE, " ");
      const t = parseTimes(withoutDate);
      if (t.length) { timeIdx = i; times = t; break; }
    }
    if (!times.length) return null;

    const used = new Set([dateIdx, timeIdx]);
    // Columns named by the table header (Activity / Place …) beat guessing
    const columns = data.columns || {};
    const validCol = (i) => Number.isInteger(i) && i >= 0 && i < cells.length && !used.has(i) && cells[i];
    let locIdx = validCol(columns.location) ? columns.location : -1;
    for (let i = 0; locIdx < 0 && i < cells.length; i++) {
      if (used.has(i) || buttonTexts.has(cells[i])) continue;
      if (cells[i].length <= 60 && SELECTORS.locationPattern.test(cells[i])) { locIdx = i; break; }
    }

    const isJunk = (c) =>
      !c || buttonTexts.has(c) || /^[\d\s/.:%-]+$/.test(c) ||
      SELECTORS.registerButtonText.test(c) && c.length < 20 ||
      SELECTORS.cancelButtonText.test(c) && c.length < 20 ||
      SELECTORS.registeredCellText.test(c);

    let titleIdx = validCol(columns.title) && columns.title !== locIdx && !isJunk(cells[columns.title]) ? columns.title : -1;
    for (let i = 0; titleIdx !== columns.title && i < cells.length; i++) {
      if (used.has(i) || i === locIdx || isJunk(cells[i])) continue;
      if (titleIdx < 0 || cells[i].length > cells[titleIdx].length) titleIdx = i;
    }
    if (titleIdx < 0) return null;
    used.add(titleIdx);

    if (locIdx < 0 && !columns.hasHeader) {
      const after = timeIdx + 1;
      if (after < cells.length && !used.has(after) && !isJunk(cells[after]) && cells[after].length <= 60) locIdx = after;
    }
    if (locIdx >= 0) used.add(locIdx);

    const title = cells[titleIdx];
    const dateStr = cells[dateIdx];
    const starts_at = toIsoIstanbul(date, times[0]);
    let ends_at = times[1] ? toIsoIstanbul(date, times[1]) : null;
    const minutes = validCol(columns.duration) && /(\d+)\s*(min|dk|dakika)/i.exec(cells[columns.duration]);
    if (!ends_at && minutes) ends_at = new Date(new Date(starts_at).getTime() + Number(minutes[1]) * 60000).toISOString();
    if (validCol(columns.duration)) used.add(columns.duration);

    let srs_id = null;
    for (const s of data.idSources || []) { srs_id = extractIdFromString(s); if (srs_id) break; }
    if (!srs_id) for (const b of buttons) { srs_id = extractIdFromString(b.source); if (srs_id) break; }
    if (!srs_id) srs_id = "h-" + hash(title.toLowerCase() + "|" + dateStr + "|" + times[0].h + ":" + times[0].min);

    const hasCancel = buttons.some((b) => SELECTORS.cancelButtonText.test(clean(b.text)));
    const hasRegister = buttons.some((b) => SELECTORS.registerButtonText.test(clean(b.text)) && !SELECTORS.cancelButtonText.test(clean(b.text)));
    const registered = !!data.inMyRegistrations || hasCancel || cells.some((c) => SELECTORS.registeredCellText.test(c));

    const names = data.headerNames || [];
    const description = cells
      .map((c, i) => (!used.has(i) && !isJunk(c) && c !== "-" && c !== "N/A" ? (names[i] ? names[i] + ": " + c : c) : null))
      .filter((c) => c && c.length > 3)
      .join(" · ") || null;

    return {
      srs_id: String(srs_id),
      title,
      description,
      location: locIdx >= 0 ? cells[locIdx] : null,
      starts_at,
      ends_at,
      category: SELECTORS.defaultCategory,
      section: data.section || "",
      registered,
      canRegister: hasRegister,
    };
  }

  // ---------------- DOM part (browser only) ----------------

  function textOf(el) {
    return clean(el ? (el.innerText != null && el.innerText !== "" ? el.innerText : el.textContent) : "");
  }

  function collectAttrs(el, out) {
    if (!el || !el.attributes) return;
    for (const a of SELECTORS.idAttributes) if (el.getAttribute(a)) out.push(el.getAttribute(a));
    for (const a of ["href", "onclick", "value", "name", "id"]) {
      const v = el.getAttribute(a);
      if (v) out.push(v);
    }
    for (const attr of Array.from(el.attributes)) if (/^data-/.test(attr.name)) out.push(attr.name.replace(/^data-/, "") + "=" + attr.value);
  }

  /** DOM row → plain data for parseRowData */
  function rowToData(row) {
    let cells = Array.from(row.querySelectorAll(SELECTORS.cell)).map(cellText);
    // explicit cell selectors override heuristics: put them first in a known order
    const pick = (sel) => (sel ? textOf(row.querySelector(sel)) : null);
    if (SELECTORS.titleCell || SELECTORS.dateCell) {
      const explicit = [pick(SELECTORS.titleCell), pick(SELECTORS.dateCell), pick(SELECTORS.timeCell), pick(SELECTORS.locationCell)].filter(Boolean);
      cells = explicit.concat(cells.filter((c) => !explicit.includes(c)));
    }
    const idSources = [];
    for (const a of SELECTORS.idAttributes) if (row.getAttribute && row.getAttribute(a)) idSources.push(row.getAttribute(a));
    const buttons = Array.from(row.querySelectorAll(SELECTORS.buttons)).map((b) => {
      const parts = [];
      collectAttrs(b, parts);
      return { text: b.value && b.tagName === "INPUT" ? b.value : textOf(b), source: parts.join(" ") };
    });
    for (const el of row.querySelectorAll("[href], [onclick], input[type=hidden], input[type=checkbox], input[type=radio], [data-id], [data-event-id]")) {
      collectAttrs(el, idSources);
    }
    const inMy = !!(SELECTORS.myRegistrationsContainer && row.closest && row.closest(SELECTORS.myRegistrationsContainer));
    const columns = SELECTORS.titleCell || SELECTORS.dateCell ? {} : headerColumns(row);
    const section = tableSection(row);
    return {
      cells, idSources, buttons, columns, section, headerNames: columns.names,
      inMyRegistrations: inMy || SELECTORS.registeredSection.test(section),
    };
  }

  function cellText(el) {
    if (!SELECTORS.cellNoise || !el.querySelector || !el.querySelector(SELECTORS.cellNoise)) return textOf(el);
    const copy = el.cloneNode(true);
    copy.querySelectorAll(SELECTORS.cellNoise).forEach((n) => n.remove());
    return clean(copy.textContent);
  }

  /** The <h3> (or caption) that titles the row's table, e.g. "Registered Activities" */
  function tableSection(row) {
    const table = row.closest && row.closest("table");
    if (!table) return "";
    const head = table.querySelector("caption, h1, h2, h3, h4");
    return head ? textOf(head) : "";
  }

  /** Column indexes from the table's header row: { title, location, duration, names, hasHeader } */
  function headerColumns(row) {
    const table = row.closest && row.closest("table");
    const header = table && Array.from(table.querySelectorAll("tr")).find((tr) => tr.querySelector("th"));
    if (!header || header === row) return {};
    const names = Array.from(header.querySelectorAll("th, td")).map(textOf);
    const find = (re) => names.findIndex((n) => re.test(n));
    const out = { names, hasHeader: true };
    const duration = find(SELECTORS.durationHeader);
    if (duration >= 0) out.duration = duration;
    const title = find(SELECTORS.titleHeader);
    const location = find(SELECTORS.locationHeader);
    if (title >= 0) out.title = title;
    if (location >= 0) out.location = location;
    return out;
  }

  function parseEventRow(row) {
    try { return parseRowData(rowToData(row)); } catch (e) { return null; }
  }

  /** All events on a document (deduped by srs_id; registered wins). */
  function findEventRows(doc) {
    doc = doc || document;
    const rows = Array.from(doc.querySelectorAll(SELECTORS.eventRow))
      .filter((r) => !r.querySelector("tr, table") && !SELECTORS.skipSection.test(tableSection(r)));
    const byId = new Map();
    for (const row of rows) {
      const ev = parseEventRow(row);
      if (!ev) continue;
      const prev = byId.get(ev.srs_id);
      if (prev) prev.registered = prev.registered || ev.registered;
      else byId.set(ev.srs_id, Object.assign(ev, { _row: row }));
    }
    return Array.from(byId.values());
  }

  function hasMarker(text) {
    const t = String(text || "").toUpperCase();
    return SELECTORS.pageMarkers.some((m) => t.includes(m.toUpperCase()));
  }

  /** GE 250 page? Checks this frame's text/URL/title, then same-origin parent frames. */
  function isGe250Page(doc) {
    doc = doc || document;
    try {
      if (hasMarker(doc.title) || hasMarker(doc.location && doc.location.href)) return true;
      if (doc.body && hasMarker(doc.body.innerText || doc.body.textContent)) return true;
    } catch (e) {}
    try {
      let w = doc.defaultView;
      while (w && w.parent && w.parent !== w) {
        w = w.parent;
        const d = w.document; // throws if cross-origin
        if (hasMarker(d.title) || (d.body && hasMarker(d.body.innerText || d.body.textContent))) return true;
      }
    } catch (e) {}
    return false;
  }

  g.BilkentSRS = {
    SELECTORS, clean, parseDate, parseTimes, toIsoIstanbul, parseDateTime, hash,
    extractIdFromString, parseRowData, rowToData, parseEventRow, findEventRows, isGe250Page, hasMarker,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
