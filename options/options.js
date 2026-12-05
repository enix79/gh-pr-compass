"use strict";

const $ = (id) => document.getElementById(id);
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

const MESSAGES = {
  auth: t("optErrAuth"),
  access: t("optErrAccess"),
  rate: t("optErrRate"),
  other: t("optErrOther"),
};

// Texts come from _locales; the HTML ones are our own static markup.
function localize() {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-html]")) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
}

function status(el, text, kind) {
  el.textContent = text;
  el.className = kind || "";
}

async function init() {
  const { token } = await chrome.storage.local.get("token");
  $("token").value = token || "";
  if (token) status($("status"), t("optTokenSaved"), "ok");
}

$("toggle").addEventListener("click", () => {
  const input = $("token");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  $("toggle").textContent = t(show ? "optHide" : "optShow");
});

$("token-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const token = $("token").value.trim();
  if (!token) {
    status($("status"), t("optEnterToken"), "err");
    return;
  }
  status($("status"), t("optChecking"));
  const res = await chrome.runtime.sendMessage({ type: "testToken", token });
  if (res && res.ok) {
    await chrome.storage.local.set({ token });
    status($("status"), t("optSavedAs", res.login), "ok");
  } else {
    status($("status"), t("optNotSaved", MESSAGES[res && res.error] || MESSAGES.other), "err");
  }
});

$("remove").addEventListener("click", async () => {
  await chrome.storage.local.remove("token");
  $("token").value = "";
  status($("status"), t("optRemoved"), "ok");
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
  status($("filter-status"), t("optExported", filters.length), "ok");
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
    status($("filter-status"), t("optImported", valid.length), "ok");
  } catch {
    status($("filter-status"), t("optBadFile"), "err");
  }
});

localize();
init();
