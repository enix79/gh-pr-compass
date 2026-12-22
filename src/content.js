// gh-pr-compass: a filter side sheet with saved filters, the diff size and
// reviewers of every pull request, and column headings, on a repository's
// pull request list.
(() => {
  "use strict";
  if (window.__ghprcLoaded) return;
  window.__ghprcLoaded = true;

  const Q = globalThis.GhprcQuery;
  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
  const LANG = chrome.i18n.getUILanguage();
  const DEFAULT_QUERY = "is:pr is:open";
  const INPUT_SELECTORS = [
    "#repo-pulls-dashboard-filter-input",
    'input[role="combobox"][id$="-filter-input"]',
    "#js-issues-search",
  ];

  // ---------------------------------------------------------------- helpers

  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v; // only for our own static SVGs
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v !== "string") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function send(msg) {
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch {
      return null; // extension reloaded: this page needs a reload too
    }
  }

  const ICONS = {
    compass:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z"/></svg>',
    close:
      '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>',
    pencil:
      '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M11.013 1.427a1.75 1.75 0 0 1 2.474 0l1.086 1.086a1.75 1.75 0 0 1 0 2.474l-8.61 8.61c-.21.21-.47.364-.756.445l-3.251.93a.75.75 0 0 1-.927-.928l.929-3.25c.081-.286.235-.547.445-.758l8.61-8.61Zm1.414 1.06a.25.25 0 0 0-.354 0L10.811 3.75l1.439 1.44 1.263-1.263a.25.25 0 0 0 0-.354Zm-2.677 2.32-6.13 6.13a.25.25 0 0 0-.064.108l-.558 1.953 1.953-.558a.25.25 0 0 0 .108-.064l6.13-6.13Z"/></svg>',
    trash:
      '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M6.5 1.75a.25.25 0 0 1 .25-.25h2.5a.25.25 0 0 1 .25.25V3h-3ZM11 3V1.75A1.75 1.75 0 0 0 9.25 0h-2.5A1.75 1.75 0 0 0 5 1.75V3H2.75a.75.75 0 0 0 0 1.5h.58l.81 9.71A1.75 1.75 0 0 0 5.88 16h4.24a1.75 1.75 0 0 0 1.74-1.79l.81-9.71h.58a.75.75 0 0 0 0-1.5Zm-6.17 1.5h6.34l-.8 9.59a.25.25 0 0 1-.25.23H5.88a.25.25 0 0 1-.25-.23Z"/></svg>',
    chevron:
      '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z"/></svg>',
    people:
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 0 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z"/></svg>',
    approved:
      '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.6 5.2 4.3 6.9 7.4 3.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    changes:
      '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3.3 3.3 6.7 6.7M6.7 3.3 3.3 6.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    file:
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.062V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z"/></svg>',
  };

  // ------------------------------------------------------------ GitHub page

  // The list itself (/pulls) and GitHub's views of it, such as
  // /pulls/<user>, /pulls/assigned/<user> or /pulls/review-requested/<user>.
  function repoFromPath(pathname = location.pathname) {
    const m = pathname.match(/^\/([^/]+)\/([^/]+)\/pulls(?:\/.*)?$/);
    return m ? `${m[1]}/${m[2]}` : null;
  }

  function findInput() {
    for (const sel of INPUT_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function currentQuery() {
    const q = new URLSearchParams(location.search).get("q");
    if (q !== null) return q.trim();
    const input = findInput();
    return (input && input.value.trim()) || DEFAULT_QUERY;
  }

  function findSearchButton(input) {
    let node = input.parentElement;
    for (let i = 0; node && i < 6; i++, node = node.parentElement) {
      const icon = node.querySelector("button svg.octicon-search");
      if (icon) return icon.closest("button");
    }
    return null;
  }

  // Writes the query into GitHub's own search field and runs its search, so
  // the page, its URL and the sheet stay in step. Falls back to loading the
  // URL when the field is missing or GitHub ignores the change.
  async function applyToPage(query) {
    // Not location.pathname: a view such as /pulls/<user> adds its own
    // qualifier (author:<user>) to the query in the URL.
    const target = `/${repoFromPath()}/pulls?q=${encodeURIComponent(query)}`;
    const input = findInput();
    if (!input) {
      location.assign(target);
      return;
    }
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    input.focus();
    setValue.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(60);

    const button = findSearchButton(input);
    if (button) {
      button.click();
    } else {
      for (const type of ["keydown", "keypress", "keyup"]) {
        input.dispatchEvent(
          new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, bubbles: true })
        );
      }
    }
    input.blur();

    await sleep(1500);
    const now = new URLSearchParams(location.search).get("q") || "";
    if (Q.normalize(now) !== Q.normalize(query)) location.assign(target);
  }

  // ----------------------------------------------------------- form fields

  const STATE_OPTS = [["", t("stateAll")], ["open", t("stateOpen")], ["closed", t("stateClosed")], ["merged", t("stateMerged")], ["unmerged", t("stateUnmerged")]];
  const ANY = ["", t("any")];

  const SECTIONS = [
    {
      title: t("secStatus"),
      fields: [
        { key: "state", label: t("fState"), type: "select", options: STATE_OPTS },
        { key: "draft", label: t("fDraft"), type: "select", options: [ANY, ["true", t("draftOnly")], ["false", t("draftNone")]] },
      ],
    },
    {
      title: t("secPeople"),
      fields: [
        { key: "author", label: t("fAuthor"), type: "user" },
        { key: "excludeAuthors", label: t("fExcludeAuthors"), sub: t("subExcludeAuthors"), type: "chips", list: "users", placeholder: t("phLogin"), wide: true, exclude: true },
        { key: "assignee", label: t("fAssignee"), type: "user", no: ["noAssignee", t("noAssignee")] },
        { key: "involves", label: t("fInvolves"), type: "user", sub: t("subInvolves") },
        { key: "commenter", label: t("fCommenter"), type: "user" },
        { key: "mentions", label: t("fMentions"), type: "user" },
      ],
    },
    {
      title: t("secReviews"),
      fields: [
        {
          key: "review",
          label: t("fReview"),
          type: "select",
          options: [ANY, ["none", t("reviewNone")], ["required", t("reviewRequired")], ["approved", t("reviewApproved")], ["changes_requested", t("reviewChanges")]],
        },
        { key: "status", label: t("fChecks"), type: "select", options: [ANY, ["success", t("checksSuccess")], ["failure", t("checksFailure")], ["pending", t("checksPending")]] },
        { key: "reviewRequested", label: t("fReviewRequested"), type: "user" },
        { key: "reviewedBy", label: t("fReviewedBy"), type: "user" },
        { key: "teamReviewRequested", label: t("fTeamReview"), type: "text", placeholder: "org/team", wide: true },
      ],
    },
    {
      title: t("secLabels"),
      fields: [
        { key: "labels", label: t("fLabels"), sub: t("subLabels"), type: "chips", list: "labels", wide: true, no: ["noLabel", t("noLabel")] },
        { key: "excludeLabels", label: t("fExcludeLabels"), type: "chips", list: "labels", wide: true, exclude: true },
        { key: "milestone", label: t("fMilestone"), type: "text", list: "milestones", no: ["noMilestone", t("noMilestone")] },
        { key: "project", label: t("fProject"), type: "text", placeholder: "org/1" },
        { key: "linked", label: t("fLinked"), type: "select", options: [ANY, ["issue", t("linkedYes")], ["none", t("linkedNo")]] },
      ],
    },
    {
      title: t("secBranches"),
      fields: [
        { key: "base", label: t("fBase"), type: "text", placeholder: "main" },
        { key: "head", label: t("fHead"), type: "text" },
      ],
    },
    {
      title: t("secDates"),
      fields: [
        { key: "created", label: t("fCreated"), type: "date" },
        { key: "updated", label: t("fUpdated"), type: "date" },
        { key: "merged", label: t("fMerged"), type: "date" },
        { key: "closed", label: t("fClosed"), type: "date" },
      ],
    },
    {
      title: t("secText"),
      fields: [
        { key: "text", label: t("fText"), type: "text", wide: true, placeholder: t("phText") },
        { key: "excludeText", label: t("fExcludeText"), sub: t("subExcludeText"), type: "chips", placeholder: t("phPhrase"), wide: true, exclude: true },
        { key: "in", label: t("fIn"), type: "select", options: [["", t("inAll")], ["title", t("inTitle")], ["body", t("inBody")], ["comments", t("inComments")]] },
        { key: "comments", label: t("fComments"), type: "text", placeholder: t("phComments") },
        {
          key: "sort",
          label: t("fSort"),
          type: "select",
          wide: true,
          options: [
            ["", t("sortDefault")],
            ["created-desc", t("sortNewest")],
            ["created-asc", t("sortOldest")],
            ["updated-desc", t("sortUpdated")],
            ["updated-asc", t("sortStale")],
            ["comments-desc", t("sortMostComments")],
            ["comments-asc", t("sortFewestComments")],
            ["reactions-+1-desc", t("sortThumbs")],
          ],
        },
      ],
    },
    {
      title: t("secExtra"),
      fields: [
        {
          key: "extra",
          label: t("fExtra"),
          sub: t("subExtra"),
          type: "text",
          wide: true,
        },
      ],
    },
  ];

  const DATE_OPS = [["=", t("opOn")], [">=", t("opFrom")], ["<=", t("opUntil")], [">", t("opAfter")], ["<", t("opBefore")]];

  // ------------------------------------------------------------------ sheet

  const ui = {}; // element references
  const chipValues = {}; // chips field key -> string[]
  let hadText = false; // whether the form held text at the last change
  let host = null;
  let lastRepo = null;

  function buildField(field) {
    const id = `ghprc-${field.key}`;
    const wrap = h("div", { class: `field${field.wide ? " wide" : ""}` });
    const labelFor = field.type === "chips" ? `${id}-input` : field.type === "date" ? `${id}-date` : id;
    wrap.append(h("label", { for: labelFor }, field.label));

    if (field.type === "select") {
      wrap.append(
        h("select", { id, name: field.key }, field.options.map(([v, t]) => h("option", { value: v }, t)))
      );
    } else if (field.type === "text") {
      wrap.append(
        h("input", { id, name: field.key, type: "text", placeholder: field.placeholder || "", list: field.list ? `ghprc-dl-${field.list}` : false, autocomplete: "off", spellcheck: "false" })
      );
    } else if (field.type === "user") {
      const input = h("input", { id, name: field.key, type: "text", list: "ghprc-dl-users", autocomplete: "off", spellcheck: "false", placeholder: t("phLoginShort") });
      const me = h(
        "button",
        {
          type: "button",
          class: "btn small me-btn",
          title: t("meTitle"),
          onclick: () => {
            input.value = input.value === "@me" ? "" : "@me";
            input.dispatchEvent(new Event("input", { bubbles: true }));
          },
        },
        "@me"
      );
      wrap.append(h("div", { class: "input-row" }, input, me));
    } else if (field.type === "date") {
      wrap.append(
        h(
          "div",
          { class: "input-row" },
          h("select", { name: `${field.key}.op`, "aria-label": t("dateCompare", field.label) }, DATE_OPS.map(([v, t]) => h("option", { value: v }, t))),
          h("input", { id: `${id}-date`, name: `${field.key}.date`, type: "date" })
        )
      );
    } else if (field.type === "chips") {
      chipValues[field.key] = [];
      const box = h("div", { class: "chips", "data-key": field.key });
      const input = h("input", { id: `${id}-input`, type: "text", list: field.list ? `ghprc-dl-${field.list}` : false, autocomplete: "off", spellcheck: "false", placeholder: field.placeholder || t("phLabel") });
      const commit = () => {
        const v = input.value.trim().replace(/^"|"$/g, "");
        if (v && !chipValues[field.key].includes(v)) {
          chipValues[field.key].push(v);
          renderChips(field.key);
          onFormChange();
        }
        input.value = "";
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === ",") {
          e.preventDefault();
          commit();
        } else if (e.key === "Backspace" && !input.value && chipValues[field.key].length) {
          chipValues[field.key].pop();
          renderChips(field.key);
          onFormChange();
        }
      });
      // Typing a label is not a change of the filter yet; picking an entry
      // from the suggestions (no key press) adds it right away.
      input.addEventListener("input", (e) => {
        e.stopPropagation();
        if (e.inputType === "insertReplacementText") commit();
      });
      input.addEventListener("blur", commit);
      box.append(input);
      box.addEventListener("click", (e) => e.target === box && input.focus());
      ui[`chips-${field.key}`] = { box, input, exclude: !!field.exclude };
      wrap.append(box);
    }

    if (field.sub) wrap.append(h("span", { class: "sub" }, field.sub));
    if (field.no) {
      const [noKey, noLabel] = field.no;
      wrap.append(h("label", { class: "check" }, h("input", { type: "checkbox", name: noKey }), noLabel));
    }
    return wrap;
  }

  function renderChips(key) {
    const { box, input, exclude } = ui[`chips-${key}`];
    box.querySelectorAll(".chip").forEach((c) => c.remove());
    for (const value of chipValues[key]) {
      const chip = h(
        "span",
        { class: `chip${exclude ? " exclude" : ""}` },
        value,
        h(
          "button",
          {
            type: "button",
            "aria-label": t("removeChip", value),
            onclick: () => {
              chipValues[key] = chipValues[key].filter((v) => v !== value);
              renderChips(key);
              onFormChange();
            },
          },
          "×"
        )
      );
      box.insertBefore(chip, input);
    }
  }

  // Every category is a collapsible group, closed at first. Its header says
  // how many of its filters the page has applied, and marks the categories
  // changed in the form but not applied yet, so a closed group still tells.
  const groups = [];

  function buildGroup(section) {
    const pending = h("span", { class: "pending", hidden: true }, t("pendingChange"));
    const count = h("span", { class: "count", hidden: true });
    const details = h(
      "details",
      { class: "group" },
      h(
        "summary",
        {},
        h("span", { class: "chevron", html: ICONS.chevron }),
        h("span", { class: "group-title" }, section.title),
        h("span", { class: "badges" }, pending, count)
      ),
      h("div", { class: "group-body" }, section.fields.map(buildField))
    );
    details.addEventListener("toggle", syncToggleAll);
    groups.push({ details, count, pending, section });
    return details;
  }

  function isSet(field, f) {
    const v = f[field.key];
    const set = Array.isArray(v) ? v.length > 0 : field.type === "date" ? !!v.date : !!v;
    return set || (field.no ? !!f[field.no[0]] : false);
  }

  function fieldValue(field, f) {
    return JSON.stringify([f[field.key], field.no ? !!f[field.no[0]] : null]);
  }

  // `form` is what the sheet shows, the applied filter is the page's query.
  function updateCounts(form) {
    const applied = Q.parse(currentQuery());
    for (const { count, pending, section } of groups) {
      const n = section.fields.filter((field) => isSet(field, applied)).length;
      count.hidden = n === 0;
      count.textContent = t("activeCount", n);
      pending.hidden = section.fields.every((field) => fieldValue(field, form) === fieldValue(field, applied));
    }
  }

  function syncToggleAll() {
    if (!ui.toggleAll) return;
    const allOpen = groups.every((g) => g.details.open);
    ui.toggleAll.textContent = t(allOpen ? "collapseAll" : "expandAll");
  }

  function toggleAll() {
    const open = !groups.every((g) => g.details.open);
    for (const g of groups) g.details.open = open;
    syncToggleAll();
  }

  function fillForm(filter) {
    const form = ui.form;
    for (const section of SECTIONS) {
      for (const field of section.fields) {
        if (field.type === "chips") {
          chipValues[field.key] = [...filter[field.key]];
          renderChips(field.key);
        } else if (field.type === "date") {
          const { op, date } = filter[field.key];
          form.elements[`${field.key}.op`].value = op || ">=";
          form.elements[`${field.key}.date`].value = date || "";
        } else {
          form.elements[field.key].value = filter[field.key] || "";
        }
        if (field.no) form.elements[field.no[0]].checked = !!filter[field.no[0]];
      }
    }
    syncDisabled();
    updateCounts(filter);
    hadText = hasText(filter);
  }

  function hasText(f) {
    return !!(f.text || f.excludeText.length);
  }

  function readForm() {
    const form = ui.form;
    const f = Q.emptyFilter();
    for (const section of SECTIONS) {
      for (const field of section.fields) {
        if (field.type === "chips") {
          f[field.key] = [...chipValues[field.key]];
        } else if (field.type === "date") {
          const date = form.elements[`${field.key}.date`].value;
          f[field.key] = { op: date ? form.elements[`${field.key}.op`].value : "", date };
        } else {
          f[field.key] = form.elements[field.key].value.trim();
        }
        if (field.no) f[field.no[0]] = form.elements[field.no[0]].checked;
      }
    }
    return f;
  }

  // "Ohne Assignee" and a given assignee contradict each other.
  function syncDisabled() {
    const el = ui.form.elements;
    el.assignee.disabled = el.noAssignee.checked;
    el.milestone.disabled = el.noMilestone.checked;
  }

  function onFormChange() {
    syncDisabled();
    const f = readForm();
    // Text typed into the form searches the titles, unless a scope is set.
    // GitHub's own default (title, description and comments) stays one
    // choice away under "Search in", and a query from the page keeps its
    // scope: only the step from no text to some text sets it.
    if (hasText(f) && !hadText && !f.in) {
      ui.form.elements.in.value = "title";
      f.in = "title";
    }
    hadText = hasText(f);
    updateCounts(f);
    ui.preview.value = Q.build(f);
    renderSaved();
  }

  function syncFromPage() {
    const query = currentQuery();
    fillForm(Q.parse(query));
    ui.preview.value = query;
    renderSaved();
  }

  function setStatus(text) {
    ui.status.textContent = text;
    clearTimeout(setStatus.timer);
    if (text) setStatus.timer = setTimeout(() => (ui.status.textContent = ""), 3000);
  }

  async function runFilter(query) {
    query = (query || "").trim() || DEFAULT_QUERY;
    ui.preview.value = query;
    setStatus(t("filtering"));
    await applyToPage(query);
    setStatus("");
  }

  // ---------------------------------------------------------- saved filters

  let savedFilters = [];

  async function loadSaved() {
    const all = await chrome.storage.sync.get(null);
    savedFilters = Object.entries(all)
      .filter(([k]) => k.startsWith("filter:"))
      .map(([, v]) => v)
      .sort((a, b) => a.name.localeCompare(b.name, LANG, { sensitivity: "base" }));
    renderSaved();
  }

  function visibleSaved() {
    const repo = repoFromPath();
    return savedFilters.filter((f) => !f.repo || f.repo === repo);
  }

  function renderSaved() {
    if (!ui.savedList) return;
    const list = visibleSaved();
    const active = Q.normalize(ui.preview.value || currentQuery());
    ui.savedList.replaceChildren(...list.map((f) => savedItem(f, Q.normalize(f.query) === active)));
    ui.savedEmpty.hidden = list.length > 0;
  }

  function savedItem(filter, active) {
    const li = h("li", { class: `saved-item${active ? " active" : ""}` });
    const apply = h(
      "button",
      {
        type: "button",
        class: "saved-apply",
        title: t("applyFilter", filter.query),
        "aria-current": active ? "true" : false,
        onclick: () => {
          fillForm(Q.parse(filter.query));
          runFilter(filter.query);
          renderSaved();
        },
      },
      h("span", { class: "saved-name" }, h("span", {}, filter.name), h("span", { class: "scope" }, filter.repo ? filter.repo.split("/")[1] : t("allRepos"))),
      h("span", { class: "saved-query" }, filter.query)
    );

    const rename = h("button", {
      type: "button",
      class: "icon-btn",
      title: t("rename"),
      "aria-label": t("renameNamed", filter.name),
      html: ICONS.pencil,
      onclick: () => startRename(li, filter),
    });

    let armed = false;
    const del = h("button", {
      type: "button",
      class: "icon-btn",
      title: t("delete"),
      "aria-label": t("deleteNamed", filter.name),
      html: ICONS.trash,
      onclick: async () => {
        if (!armed) {
          armed = true;
          del.style.color = "var(--danger)";
          del.title = t("deleteConfirmTitle");
          setStatus(t("deleteConfirm", filter.name));
          setTimeout(() => {
            armed = false;
            del.style.color = "";
            del.title = t("delete");
          }, 3000);
          return;
        }
        await chrome.storage.sync.remove(`filter:${filter.id}`);
        setStatus(t("deleted", filter.name));
      },
    });

    li.append(apply, rename, del);
    return li;
  }

  function startRename(li, filter) {
    const input = h("input", { type: "text", class: "saved-rename", value: filter.name, "aria-label": t("newName") });
    let done = false;
    const finish = async (save) => {
      if (done) return;
      done = true;
      const name = input.value.trim();
      if (save && name && name !== filter.name) {
        await chrome.storage.sync.set({ [`filter:${filter.id}`]: { ...filter, name } });
      } else {
        renderSaved();
      }
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") {
        e.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));
    li.replaceChildren(input);
    input.focus();
    input.select();
  }

  async function saveCurrent(e) {
    e.preventDefault();
    const name = ui.saveName.value.trim();
    if (!name) {
      ui.saveName.focus();
      return;
    }
    const repo = ui.saveScoped.checked ? repoFromPath() : null;
    const query = (ui.preview.value || currentQuery()).trim();
    const existing = savedFilters.find(
      (f) => f.name.toLowerCase() === name.toLowerCase() && (f.repo || null) === repo
    );
    const id = existing ? existing.id : crypto.randomUUID();
    await chrome.storage.sync.set({
      [`filter:${id}`]: { id, name, query, repo, createdAt: existing?.createdAt || Date.now() },
    });
    ui.saveName.value = "";
    setStatus(t(existing ? "updated" : "saved", name));
  }

  // ------------------------------------------------------------ suggestions

  async function loadSuggestions(repo) {
    const data = await send({ type: "suggestions", repo });
    if (!data || repo !== repoFromPath()) return;
    const fill = (id, values) =>
      ui[id].replaceChildren(...values.map((v) => h("option", { value: v })));
    fill("dlLabels", data.labels || []);
    fill("dlMilestones", data.milestones || []);
    fill("dlUsers", ["@me", ...(data.users || [])]);
  }

  // ------------------------------------------------------------- build UI

  function buildUI() {
    host = h("div", { id: "gh-pr-compass" });
    host.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;z-index:2147483000;";
    const shadow = host.attachShadow({ mode: "open" });
    const sheetCss = new CSSStyleSheet();
    sheetCss.replaceSync(globalThis.GHPRC_SHEET_CSS);
    shadow.adoptedStyleSheets = [sheetCss];

    const root = h("div", { class: "root" });
    ui.root = root;

    ui.fab = h("button", {
      type: "button",
      class: "fab",
      title: t("openSheet"),
      "aria-label": t("openSheet"),
      "aria-expanded": "false",
      html: ICONS.compass,
      onclick: () => setOpen(true),
    });

    ui.repoLabel = h("span", { class: "repo" });
    ui.closeBtn = h("button", { type: "button", class: "icon-btn", "aria-label": t("close"), title: t("closeTitle"), html: ICONS.close, onclick: () => setOpen(false) });

    // Saved filters
    ui.savedList = h("ul", { class: "saved-list" });
    ui.savedEmpty = h("p", { class: "hint" }, t("noSaved"));
    ui.saveName = h("input", { type: "text", placeholder: t("phSaveName"), "aria-label": t("saveNameLabel"), autocomplete: "off" });
    ui.saveScoped = h("input", { type: "checkbox", checked: true });
    ui.scopeLabel = h("span");
    const saveForm = h(
      "form",
      { class: "save-form", onsubmit: saveCurrent },
      h("div", { class: "save-row" }, ui.saveName, h("button", { type: "submit", class: "btn" }, t("save"))),
      h("label", { class: "check" }, ui.saveScoped, ui.scopeLabel)
    );

    // Filter form
    ui.form = h(
      "form",
      { class: "filters", onsubmit: (e) => { e.preventDefault(); runFilter(ui.preview.value); } },
      h("div", { class: "groups" }, SECTIONS.map(buildGroup))
    );
    ui.form.addEventListener("input", onFormChange);
    ui.form.addEventListener("change", onFormChange);

    ui.toggleAll = h("button", { type: "button", class: "link-btn", onclick: toggleAll }, t("expandAll"));
    ui.dlLabels = h("datalist", { id: "ghprc-dl-labels" });
    ui.dlMilestones = h("datalist", { id: "ghprc-dl-milestones" });
    ui.dlUsers = h("datalist", { id: "ghprc-dl-users" });

    // Footer
    ui.preview = h("textarea", { id: "ghprc-preview", rows: 2, spellcheck: "false" });
    let previewTimer;
    ui.preview.addEventListener("input", () => {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        fillForm(Q.parse(ui.preview.value));
        renderSaved();
      }, 300);
    });
    ui.preview.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        runFilter(ui.preview.value);
      }
    });
    ui.status = h("span", { class: "status", role: "status" });

    const sheet = h(
      "aside",
      { class: "sheet", role: "dialog", "aria-label": t("sheetTitle") },
      h("header", { class: "sheet-header" }, h("h2", {}, h("span", { html: ICONS.compass }), t("sheetTitle")), ui.repoLabel, ui.closeBtn),
      h(
        "div",
        { class: "sheet-body" },
        h("section", {}, h("h3", {}, t("savedFilters")), ui.savedList, ui.savedEmpty, saveForm),
        h(
          "section",
          {},
          h("div", { class: "section-head" }, h("h3", {}, t("filters")), ui.toggleAll),
          ui.form,
          ui.dlLabels,
          ui.dlMilestones,
          ui.dlUsers
        )
      ),
      h(
        "footer",
        { class: "sheet-footer" },
        h("label", { class: "label", for: "ghprc-preview" }, t("query"), h("span", { class: "sub" }, t("queryHint"))),
        ui.preview,
        h(
          "div",
          { class: "actions" },
          ui.status,
          h("button", { type: "button", class: "btn", onclick: () => { fillForm(Q.parse(DEFAULT_QUERY)); onFormChange(); } }, t("reset")),
          h("button", { type: "button", class: "btn primary", onclick: () => runFilter(ui.preview.value) }, t("apply"))
        )
      )
    );
    ui.sheet = sheet;

    sheet.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });

    // GitHub's keyboard shortcuts (s, /, g …) listen on the document. Seen
    // from there, a key typed in the sheet comes from our host element,
    // not from a text field, so GitHub would act on it and take the focus.
    for (const type of ["keydown", "keypress", "keyup"]) {
      root.addEventListener(type, (e) => e.stopPropagation());
    }

    root.append(ui.fab, sheet);
    shadow.append(root);
    document.body.append(host);
  }

  function setOpen(open) {
    ui.root.classList.toggle("open", open);
    ui.fab.setAttribute("aria-expanded", String(open));
    document.documentElement.classList.toggle("ghprc-sheet-open", open);
    sessionStorage.setItem("ghprc-open", open ? "1" : "");
    if (open) {
      syncFromPage();
      setTimeout(() => ui.closeBtn.focus(), 50);
    } else {
      ui.fab.focus({ preventScroll: true });
    }
  }

  function onRepo(repo) {
    if (repo === lastRepo) return;
    lastRepo = repo;
    ui.repoLabel.textContent = repo;
    ui.scopeLabel.textContent = t("saveScoped", repo);
    loadSuggestions(repo);
    renderSaved();
  }

  // ------------------------------------------------- diff size and reviewers

  // One request per page brings both cells. The data of a pull request is
  // loaded again after every navigation, so a review requested on the pull
  // request's page shows up when you come back to the list.
  const stats = new Map(); // "owner/repo#n" -> { ...data | error, v }
  const fresh = new Set(); // keys loaded since the last navigation
  const inflight = new Set();
  let version = 0;

  const SIZES = [
    [10, "xs", "XS"],
    [100, "s", "S"],
    [500, "m", "M"],
    [1000, "l", "L"],
    [Infinity, "xl", "XL"],
  ];

  const ERRORS = {
    access: t("errAccess"),
    auth: t("errAuth"),
    rate: t("errRate"),
    other: t("errOther"),
  };

  function fmt(n) {
    return n >= 10000 ? `${Math.round(n / 1000)}k` : n.toLocaleString(LANG);
  }

  function createCells(li) {
    const container = li.querySelector('[class*="metadataContainer"]');
    const template = container && container.querySelector('[class*="metadataCell"]:not(.ghprc-cell)');
    const base = template ? template.className + " " : "";
    const cells = [h("div", { class: `${base}ghprc-cell ghprc-stats` }), h("div", { class: `${base}ghprc-cell ghprc-reviewers` })];
    if (container) container.prepend(...cells);
    else li.append(...cells);
    return cells;
  }

  function renderStats(cell, data) {
    if (!data) {
      cell.replaceChildren(h("span", { class: "ghprc-muted" }, "…"));
      cell.title = t("loadingDiff");
      return;
    }
    if (data.error) {
      cell.replaceChildren(h("span", { class: "ghprc-muted" }, "±?"));
      cell.title = ERRORS[data.error] || ERRORS.other;
      return;
    }
    const lines = data.additions + data.deletions;
    const [, cls, label] = SIZES.find(([max]) => lines < max);
    cell.title = t(data.changedFiles === 1 ? "diffTitleOne" : "diffTitleMany", fmt(data.changedFiles), fmt(data.additions), fmt(data.deletions));
    cell.replaceChildren(
      h("span", { class: `ghprc-size ghprc-size-${cls}` }, label),
      h("span", { class: "ghprc-files", html: ICONS.file }, fmt(data.changedFiles)),
      h("span", { class: "ghprc-add" }, `+${fmt(data.additions)}`),
      h("span", { class: "ghprc-del" }, `−${fmt(data.deletions)}`)
    );
  }

  // Order of the reviewers in the cell, with the class and text of each state.
  const REVIEW_STATES = {
    REQUESTED: ["requested", t("reviewRequested")],
    CHANGES_REQUESTED: ["changes", t("reviewChanges")],
    APPROVED: ["approved", t("reviewApproved")],
    COMMENTED: ["commented", t("reviewCommented")],
    DISMISSED: ["dismissed", t("reviewDismissed")],
  };
  const STATE_ORDER = Object.keys(REVIEW_STATES);
  const MAX_AVATARS = 3;

  function reviewerName(r) {
    return r.login || r.name || t("hiddenTeam");
  }

  // "(previously: changes requested)" for someone asked again.
  function previousNote(r) {
    const previous = r.previous && REVIEW_STATES[r.previous];
    return previous ? ` (${t("reviewBefore", previous[1])})` : "";
  }

  function reviewerAvatar(r) {
    const [cls, label] = REVIEW_STATES[r.state];
    // Someone asked again keeps the badge of their last verdict.
    const badge = r.state === "REQUESTED" && r.previous ? REVIEW_STATES[r.previous][0] : cls;
    return h(
      "span",
      {
        class: `ghprc-rv ghprc-rv-${cls}${r.kind === "team" ? " ghprc-rv-team" : ""}`,
        title: `${reviewerName(r)} · ${label}${previousNote(r)}`,
      },
      r.avatar
        ? h("img", { src: r.avatar, alt: "", width: 20, height: 20, loading: "lazy" })
        : h("span", { class: "ghprc-rv-icon", html: ICONS.people }),
      ICONS[badge] && h("span", { class: `ghprc-rv-badge ghprc-rv-badge-${badge}`, html: ICONS[badge] })
    );
  }

  // The review decision, in a slot of its own before the avatars, so they
  // line up in every row: a red dot while a review is required, a grey ring
  // for a draft (GitHub requires the review there as well). Approved and
  // changes requested show in the rings of the avatars.
  function decisionSlot(data) {
    if (data.decision !== "REVIEW_REQUIRED") return h("span", { class: "ghprc-decision" });
    const cls = data.isDraft ? "draft" : "required";
    return h("span", { class: `ghprc-decision ghprc-decision-${cls}` });
  }

  function renderReviewers(cell, data) {
    if (!data || data.error) {
      cell.replaceChildren(h("span", { class: "ghprc-muted" }, data ? "?" : "…"));
      cell.title = data ? ERRORS[data.error] || ERRORS.other : t("loadingReviewers");
      return;
    }
    const list = [...(data.reviewers || [])].sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state));
    const lines = STATE_ORDER.flatMap((state) => {
      const names = list.filter((r) => r.state === state).map((r) => reviewerName(r) + previousNote(r));
      return names.length ? [`${REVIEW_STATES[state][1]}: ${names.join(", ")}`] : [];
    });
    if (data.decision === "REVIEW_REQUIRED") lines.unshift(t(data.isDraft ? "reviewRequiredDraft" : "reviewRequired"));
    if (!list.length) lines.push(t("noReviewRequested"));
    if (!data.reviewsKnown) lines.push(t("reviewsNeedToken"));
    cell.title = lines.join("\n");

    const slot = data.decisionKnown ? [decisionSlot(data)] : [];
    if (!list.length) {
      cell.replaceChildren(...slot, h("span", { class: "ghprc-muted" }, "—"));
      return;
    }
    const shown = list.length > MAX_AVATARS + 1 ? list.slice(0, MAX_AVATARS) : list;
    const rest = list.length - shown.length;
    cell.replaceChildren(...slot, ...shown.map(reviewerAvatar), ...(rest ? [h("span", { class: "ghprc-rv-more" }, `+${rest}`)] : []));
  }

  // ---------------------------------------------------------- column heads

  // GitHub's list has no column headings. A row of them sits between the
  // list's toolbar and its rows, lined up with the cells of the first row.
  const COLUMNS = {
    title: ["colTitle", "colTitleHint"],
    size: ["colSize", "colSizeHint"],
    reviewers: ["colReviewers", "colReviewersHint"],
    stack: ["colStack", "colStackHint"],
    review: ["colReview", "colReviewHint"],
    checks: ["colChecks", "colChecksHint"],
    comments: ["colComments", "colCommentsHint"],
    assignees: ["colAssignees", "colAssigneesHint"],
  };

  let heads = null; // { row, labels: { kind: el }, list, observer }

  function buildHeads() {
    const labels = {};
    const row = h("div", { class: "ghprc-heads", "aria-hidden": "true" });
    for (const [kind, [label, hint]] of Object.entries(COLUMNS)) {
      labels[kind] = h("span", { class: "ghprc-head", title: t(hint) }, t(label));
      row.append(labels[kind]);
    }
    return { row, labels, list: null, observer: new ResizeObserver(() => layoutHeads()) };
  }

  // GitHub's cells carry no names, only CSS module classes; of its two
  // "utility" cells the first shows a pull request's place in a stack, the
  // second the number of comments.
  function columnKinds(container) {
    const cells = [...container.children];
    const utility = cells.filter((c) => !c.classList.contains("ghprc-cell") && /metadataUtility/.test(c.className));
    return cells.map((c) => {
      if (c.classList.contains("ghprc-stats")) return "size";
      if (c.classList.contains("ghprc-reviewers")) return "reviewers";
      if (/metadataReview/.test(c.className)) return "review";
      if (/metadataStatus/.test(c.className)) return "checks";
      if (/metadataAssignees/.test(c.className)) return "assignees";
      if (utility.length === 2) return utility[0] === c ? "stack" : utility[1] === c ? "comments" : null;
      return null;
    });
  }

  function layoutHeads() {
    const link = document.querySelector('a[data-testid="listitem-title-link"]');
    const li = link && link.closest("li");
    const container = li && li.querySelector('[class*="metadataContainer"]');
    if (!repoFromPath() || !container || !li.parentElement) {
      if (heads) heads.row.remove();
      return;
    }
    if (!heads) heads = buildHeads();
    const list = li.parentElement;
    if (heads.row.nextElementSibling !== list) list.before(heads.row);
    if (heads.list !== list) {
      heads.observer.disconnect();
      heads.observer.observe(list);
      heads.list = list;
    }

    const base = heads.row.getBoundingClientRect().left;
    const cells = [...container.children];
    const kinds = columnKinds(container);
    const titleLeft = link.getBoundingClientRect().left;
    const boxes = { title: [titleLeft, container.getBoundingClientRect().left - titleLeft - 8, "left"] };
    cells.forEach((cell, i) => {
      const r = cell.getBoundingClientRect();
      // Left-aligned headings may run into the 8px gap to the next cell.
      if (!kinds[i] || !r.width) return;
      boxes[kinds[i]] = kinds[i] === "assignees" ? [r.left, r.width, "center"] : [r.left, r.width + 6, "left"];
    });
    for (const [kind, el] of Object.entries(heads.labels)) {
      const box = boxes[kind];
      el.style.display = box ? "" : "none";
      if (!box) continue;
      el.style.left = `${Math.round(box[0] - base)}px`;
      el.style.width = `${Math.max(0, Math.round(box[1]))}px`;
      el.style.textAlign = box[2];
    }
  }

  function decorateRows() {
    if (!repoFromPath()) {
      if (heads) heads.row.remove();
      return;
    }
    const want = new Map(); // repo -> numbers
    for (const link of document.querySelectorAll('a[data-testid="listitem-title-link"]')) {
      const m = new URL(link.href, location.href).pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
      const li = link.closest("li");
      if (!m || !li) continue;
      const repo = `${m[1]}/${m[2]}`;
      const key = `${repo}#${m[3]}`;

      let cells = [li.querySelector(".ghprc-stats"), li.querySelector(".ghprc-reviewers")];
      if (!cells[0] || !cells[1]) {
        cells.forEach((c) => c && c.remove());
        cells = createCells(li);
      }
      const entry = stats.get(key);
      const v = entry ? String(entry.v) : "";
      if (cells[0].dataset.key !== key || cells[0].dataset.v !== v) {
        cells.forEach((c) => Object.assign(c.dataset, { key, v }));
        renderStats(cells[0], entry);
        renderReviewers(cells[1], entry);
      }

      if (!fresh.has(key) && !inflight.has(key)) {
        inflight.add(key);
        if (!want.has(repo)) want.set(repo, []);
        want.get(repo).push(Number(m[3]));
      }
    }
    for (const [repo, numbers] of want) fetchStats(repo, numbers);
    layoutHeads();
  }

  async function fetchStats(repo, numbers) {
    const res = await send({ type: "stats", repo, numbers });
    for (const n of numbers) {
      const key = `${repo}#${n}`;
      inflight.delete(key);
      fresh.add(key);
      const data = (res && res.data && res.data[n]) || { error: (res && res.error) || "other" };
      const old = stats.get(key);
      // A failed reload (such as the rate limit without a token) keeps what
      // was loaded before, and unchanged data keeps its version, so the
      // cells are not drawn again.
      if (old && data.error && !old.error) continue;
      if (old && JSON.stringify({ ...data, v: old.v }) === JSON.stringify(old)) continue;
      stats.set(key, { ...data, v: ++version });
    }
    // With the review decision in the reviewer cell, GitHub's review column
    // only repeats it. Without it (no token, or an error) the column stays.
    const known = !!(res && res.ok && Object.values(res.data || {}).some((d) => d && d.decisionKnown));
    document.documentElement.classList.toggle("ghprc-own-review", known);
    decorateRows();
  }

  // ---------------------------------------------------------- push notices

  // Long-lived branches: GitHub's "<branch> had recent pushes" notice, which
  // offers to open a pull request, is only noise for them.
  const QUIET_BRANCHES = new Set(["next"]);

  function hidePushNotices() {
    const onList = !!repoFromPath();
    for (const notice of document.querySelectorAll('main [class*="prc-Flash-Flash"]')) {
      const link = [...notice.querySelectorAll("a")].find((a) => /had recent pushes/.test(a.parentElement.textContent));
      const quiet = onList && !!link && QUIET_BRANCHES.has(link.textContent.trim());
      notice.toggleAttribute("data-ghprc-quiet", quiet);
    }
  }

  // ------------------------------------------------------------- lifecycle

  let lastHref = null;
  let decorateTimer = null;

  function scheduleDecorate() {
    if (decorateTimer) return;
    decorateTimer = setTimeout(() => {
      decorateTimer = null;
      hidePushNotices();
      decorateRows();
    }, 150);
  }

  function tick() {
    const repo = repoFromPath();
    if (repo && !host) {
      buildUI();
      loadSaved();
      if (sessionStorage.getItem("ghprc-open")) setOpen(true);
    }
    if (host) {
      if (!host.isConnected) document.body.append(host);
      host.style.display = repo ? "" : "none";
      document.documentElement.classList.toggle("ghprc-sheet-open", !!repo && ui.root.classList.contains("open"));
    }
    if (location.href !== lastHref) {
      lastHref = location.href;
      fresh.clear();
      if (repo && host) {
        onRepo(repo);
        if (ui.root.classList.contains("open")) syncFromPage();
      }
      scheduleDecorate();
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && Object.keys(changes).some((k) => k.startsWith("filter:")) && host) loadSaved();
    if (area === "local" && changes.token) {
      stats.clear();
      fresh.clear();
      scheduleDecorate();
    }
  });

  new MutationObserver(scheduleDecorate).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(tick, 400);
  tick();
})();
