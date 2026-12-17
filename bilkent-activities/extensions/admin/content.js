// Admin content script: does nothing on its own. When the admin clicks the extension icon,
// the popup asks this frame for the events in the GE 250 "Activities" table
// (not "Registered Activities", and "Past Activities" is skipped by the parser).
(function () {
  "use strict";
  if (window.__bilkentAdminLoaded) return;
  window.__bilkentAdminLoaded = true;
  const SRS = globalThis.BilkentSRS;

  function toPayload(e) {
    const o = { srs_id: e.srs_id, title: e.title, starts_at: e.starts_at };
    if (e.description) o.description = e.description;
    if (e.location) o.location = e.location;
    if (e.ends_at) o.ends_at = e.ends_at;
    if (e.category) o.category = e.category;
    return o;
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== "collectActivities") return false;
    if (!SRS.isGe250Page(document)) return false; // let the frame with the GE 250 page answer
    const rows = SRS.findEventRows(document);
    if (!rows.length) return false;
    const activities = rows.filter((e) => !SRS.SELECTORS.registeredSection.test(e.section));
    sendResponse({ ok: true, events: activities.map(toPayload) });
    return false;
  });
})();
