// Runs in the PAGE's world (MAIN) at document_start. It only OBSERVES: wraps
// window.confirm / window.alert transparently (same return values, same
// dialogs) and remembers which Register/Cancel button the user clicked.
// It never clicks or submits anything. Data goes to content.js via postMessage
// and sessionStorage (the page may reload right after confirm()).
(function () {
  "use strict";
  if (window.__bilkentActivitiesHooked) return;
  window.__bilkentActivitiesHooked = true;
  const SRS = window.BilkentSRS;
  const KEY = "bilkentActivitiesPending";
  let lastClick = null;

  function post(payload) {
    try { window.postMessage(Object.assign({ source: "bilkent-activities" }, payload), "*"); } catch (e) {}
  }

  document.addEventListener("click", (e) => {
    try {
      const el = e.target && e.target.closest && e.target.closest(SRS.SELECTORS.buttons);
      if (!el) return;
      const label = SRS.clean(el.tagName === "INPUT" ? el.value : el.textContent);
      let action = null;
      if (SRS.SELECTORS.cancelButtonText.test(label)) action = "cancel";
      else if (SRS.SELECTORS.registerButtonText.test(label)) action = "register";
      if (!action) return;
      const row = el.closest("tr");
      const ev = row ? SRS.parseEventRow(row) : null;
      lastClick = { action, at: Date.now(), srs_id: ev && ev.srs_id, title: ev ? ev.title : label };
    } catch (err) {}
  }, true);

  const origConfirm = window.confirm;
  const origAlert = window.alert;

  window.confirm = function (message) {
    const answer = origConfirm.apply(this, arguments);
    try {
      const recent = lastClick && Date.now() - lastClick.at < 15000 ? lastClick : null;
      if (recent && answer) {
        sessionStorage.setItem(KEY, JSON.stringify(Object.assign({}, recent, { confirmedAt: Date.now() })));
      }
      post({ kind: "confirm", message: String(message), answer, click: recent });
    } catch (e) {}
    return answer;
  };

  window.alert = function (message) {
    try {
      let pending = null;
      try { pending = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
      if (pending) {
        pending.alerts = (pending.alerts || []).concat(String(message));
        sessionStorage.setItem(KEY, JSON.stringify(pending));
      }
      post({ kind: "alert", message: String(message), pending });
    } catch (e) {}
    return origAlert.apply(this, arguments);
  };
})();
