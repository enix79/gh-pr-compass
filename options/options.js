"use strict";

const $ = (id) => document.getElementById(id);

const MESSAGES = {
  auth: "Token ungültig oder abgelaufen.",
  access: "Token wird abgelehnt (fehlende Rechte oder SSO nicht freigegeben).",
  rate: "API-Limit erreicht, bitte später nochmal prüfen.",
  other: "GitHub ist gerade nicht erreichbar.",
};

function status(el, text, kind) {
  el.textContent = text;
  el.className = kind || "";
}

async function init() {
  const { token } = await chrome.storage.local.get("token");
  $("token").value = token || "";
  if (token) status($("status"), "Token ist gespeichert.", "ok");
}

$("toggle").addEventListener("click", () => {
  const input = $("token");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  $("toggle").textContent = show ? "Verbergen" : "Anzeigen";
});

$("token-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const token = $("token").value.trim();
  if (!token) {
    status($("status"), "Bitte einen Token eingeben.", "err");
    return;
  }
  status($("status"), "Prüfe…");
  const res = await chrome.runtime.sendMessage({ type: "testToken", token });
  if (res && res.ok) {
    await chrome.storage.local.set({ token });
    status($("status"), `Gespeichert. Angemeldet als ${res.login}.`, "ok");
  } else {
    status($("status"), `Nicht gespeichert: ${MESSAGES[res && res.error] || MESSAGES.other}`, "err");
  }
});

$("remove").addEventListener("click", async () => {
  await chrome.storage.local.remove("token");
  $("token").value = "";
  status($("status"), "Token entfernt.", "ok");
});

$("export").addEventListener("click", async () => {
  const all = await chrome.storage.sync.get(null);
  const filters = Object.entries(all)
    .filter(([k]) => k.startsWith("filter:"))
    .map(([, v]) => v);
  const blob = new Blob([JSON.stringify({ version: 1, filters }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "gh-pr-compass-filter.json";
  a.click();
  URL.revokeObjectURL(a.href);
  status($("filter-status"), `${filters.length} Filter exportiert.`, "ok");
});

$("import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const { filters } = JSON.parse(await file.text());
    const valid = (filters || []).filter(
      (f) => f && typeof f.id === "string" && typeof f.name === "string" && typeof f.query === "string"
    );
    const items = Object.fromEntries(
      valid.map((f) => [
        `filter:${f.id}`,
        { id: f.id, name: f.name, query: f.query, repo: typeof f.repo === "string" ? f.repo : null, createdAt: Number(f.createdAt) || Date.now() },
      ])
    );
    await chrome.storage.sync.set(items);
    status($("filter-status"), `${valid.length} Filter importiert.`, "ok");
  } catch {
    status($("filter-status"), "Die Datei ist kein gültiger Export.", "err");
  }
});

init();
