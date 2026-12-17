(() => {
  // Eski dönem ve detay sayfaları güncel listeyi bozmasın.
  if (/old_registered|details/.test(location.pathname)) return;

  let last = null;
  let timer = null;

  function toast(message, ok) {
    document.getElementById("ge250-reminder-toast")?.remove();
    const box = document.createElement("div");
    box.id = "ge250-reminder-toast";
    box.setAttribute("role", "status");
    box.textContent = message;
    box.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:99999;max-width:340px;padding:12px 16px;" +
      "border-radius:8px;font:14px/1.4 sans-serif;color:#fff;background:" + (ok ? "#1b6e3c" : "#a32020");
    document.body.append(box);
    setTimeout(() => box.remove(), 9000);
  }

  const format = (ms) =>
    new Date(ms).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  // Register'a basıldığı an satırdaki etkinlik bilgisi okunur. SRS'nin kendi
  // işleyişine dokunulmaz; kayıt gerçekten oluştu mu diye sonraki sayfada bakılır.
  document.addEventListener("click", (e) => {
    const link = e.target.closest?.("a.register_activity");
    const event = link && parseRow(link.closest("tr"));
    if (event) chrome.storage.local.set({ pending: { id: event.id, name: event.name, at: Date.now() } });
  }, true);

  async function sync() {
    const events = parseReservations(document);
    if (!events) return;
    const snapshot = JSON.stringify(events);
    if (snapshot === last) return;
    last = snapshot;

    const { pending } = await chrome.storage.local.get("pending");
    await chrome.storage.local.remove("pending");
    const clicked = pending && Date.now() - pending.at < 10 * 60000 ? pending : null;
    const added = clicked && events.find((ev) => ev.id === clicked.id);

    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: "sync", events });
    } catch {
      return toast("GE250 Hatırlatıcı: eklentiye ulaşılamadı, sayfayı yenile.", false);
    }
    if (!res.ok) return toast("GE250 Hatırlatıcı: " + res.message, false);
    if (added) {
      const remindAt = new Date(added.start).getTime() - 3 * 3600000;
      toast(`“${added.name}” için hatırlatma kuruldu. ` +
        (remindAt > Date.now() ? `Mail ${format(remindAt)} civarında gelecek.` : "3 saatten az kaldığı için mail birazdan gelecek."), true);
    } else if (clicked) {
      toast(`“${clicked.name}” kayıtlı görünmüyor, hatırlatma kurulmadı.`, false);
    }
  }

  sync();
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(sync, 800);
  }).observe(document.body, { childList: true, subtree: true });
})();
