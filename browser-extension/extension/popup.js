const $ = (id) => document.getElementById(id);
const status = (message = "", ok = false) => {
  $("status").textContent = message;
  $("status").className = ok ? "good" : "bad";
};

async function render() {
  const s = await chrome.storage.local.get(["email", "token", "events", "codeFor"]);
  $("emailForm").hidden = Boolean(s.token || s.codeFor);
  $("codeForm").hidden = Boolean(s.token || !s.codeFor);
  $("ready").hidden = !s.token;
  $("address").textContent = s.email || "";
  const upcoming = (s.events || []).filter((e) => new Date(e.start) > new Date());
  $("list").replaceChildren(...upcoming.map((e) => {
    const li = document.createElement("li");
    const info = document.createElement("small");
    info.textContent = new Date(e.start).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" }) + (e.place ? " · " + e.place : "");
    li.append(e.name, document.createElement("br"), info);
    return li;
  }));
  if (!upcoming.length) $("list").textContent = "Henüz yok. SRS'de bir etkinliğe Register olunca burada görünür.";
}

async function run(button, msg) {
  button.disabled = true;
  status("Bekle…", true);
  const res = await chrome.runtime.sendMessage(msg);
  button.disabled = false;
  status(res.ok ? "" : res.message);
  return res.ok;
}

$("emailForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim().toLowerCase();
  if (!/^[^@\s]+@([a-z]+\.)?bilkent\.edu\.tr$/.test(email)) return status("Bilkent mailini gir (…bilkent.edu.tr).");
  if (await run(e.submitter, { type: "code", email })) {
    // Kodu almak için popup kapanırsa kaldığı yerden devam etsin.
    await chrome.storage.local.set({ codeFor: email });
    await render();
    $("code").focus();
  }
});
$("codeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { codeFor } = await chrome.storage.local.get("codeFor");
  if (await run(e.submitter, { type: "verify", email: codeFor, code: $("code").value.trim() })) {
    await chrome.storage.local.remove("codeFor");
    status("Hazır. Artık SRS'de Register'a basman yeterli.", true);
  }
  await render();
});
$("back").addEventListener("click", async () => {
  await chrome.storage.local.remove("codeFor");
  status();
  render();
});
$("logout").addEventListener("click", async (e) => {
  if (await run(e.target, { type: "logout" })) render();
});
render();
