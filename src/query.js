// Parses a GitHub pull request search query into a filter object for the
// form, and builds the query back from it. Anything the form cannot show
// (unknown qualifiers, negations, ranges, a second value for the same
// qualifier) is kept verbatim in `extra`, so a round trip never loses a part
// of the query.
(function (global) {
  "use strict";

  // key -> qualifier, for fields holding one plain value.
  const SIMPLE = {
    author: "author",
    assignee: "assignee",
    involves: "involves",
    mentions: "mentions",
    commenter: "commenter",
    review: "review",
    reviewRequested: "review-requested",
    reviewedBy: "reviewed-by",
    teamReviewRequested: "team-review-requested",
    status: "status",
    milestone: "milestone",
    project: "project",
    base: "base",
    head: "head",
    comments: "comments",
    in: "in",
    sort: "sort",
  };
  const QUALIFIER_TO_KEY = Object.fromEntries(
    Object.entries(SIMPLE).map(([k, q]) => [q, k])
  );

  // Fields whose form control is a select: other values go to `extra`.
  const ALLOWED = {
    review: ["none", "required", "approved", "changes_requested"],
    status: ["success", "failure", "pending"],
    in: ["title", "body", "comments"],
    sort: [
      "created-desc",
      "created-asc",
      "updated-desc",
      "updated-asc",
      "comments-desc",
      "comments-asc",
      "reactions-+1-desc",
    ],
  };

  const DATE_KEYS = ["created", "updated", "merged", "closed"];
  const NO_KEYS = { assignee: "noAssignee", label: "noLabel", milestone: "noMilestone" };
  const STATES = { open: "open", closed: "closed", merged: "merged", unmerged: "unmerged" };

  const TOKEN_RE = /(-?)([a-zA-Z][\w-]*):("[^"]*"|\S*)|("[^"]*")|(\S+)/g;

  function emptyFilter() {
    const f = {
      state: "",
      draft: "",
      labels: [],
      excludeLabels: [],
      excludeAuthors: [],
      excludeText: [],
      noAssignee: false,
      noLabel: false,
      noMilestone: false,
      linked: "",
      text: "",
      extra: "",
    };
    for (const k of Object.keys(SIMPLE)) f[k] = "";
    for (const k of DATE_KEYS) f[k] = { op: "", date: "" };
    return f;
  }

  function unquote(v) {
    return v.length >= 2 && v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v;
  }

  function quote(v) {
    v = String(v).replace(/"/g, "");
    return /\s/.test(v) ? `"${v}"` : v;
  }

  function tokenize(q) {
    const out = [];
    TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = TOKEN_RE.exec(q || ""))) {
      if (m[2]) {
        out.push({
          neg: m[1] === "-",
          key: m[2].toLowerCase(),
          value: unquote(m[3]),
          raw: m[0],
        });
      } else {
        out.push({ text: m[4] || m[5], raw: m[0] });
      }
    }
    return out;
  }

  function parse(q) {
    const f = emptyFilter();
    const extra = [];
    const text = [];
    let stateSet = false;
    let draftSet = false;

    const tokens = tokenize(q);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.text !== undefined) {
        // NOT word / NOT "a phrase" excludes text.
        const next = tokens[i + 1];
        if (t.text === "NOT" && next && next.text !== undefined && next.text !== "NOT") {
          f.excludeText.push(unquote(next.text));
          i++;
          continue;
        }
        text.push(t.text);
        continue;
      }
      const { neg, key, value, raw } = t;
      const v = value.toLowerCase();

      if (key === "is" && !neg && v === "pr") continue;

      if ((key === "is" || key === "state") && !neg && STATES[v] && !stateSet) {
        f.state = STATES[v];
        stateSet = true;
        continue;
      }
      if (key === "is" && v === "draft" && !draftSet) {
        f.draft = neg ? "false" : "true";
        draftSet = true;
        continue;
      }
      if (key === "draft" && !neg && (v === "true" || v === "false") && !draftSet) {
        f.draft = v;
        draftSet = true;
        continue;
      }
      if (key === "label") {
        // label:a,b means "a OR b": the chips mean AND, so keep it as is.
        if (value && !value.includes(",")) {
          (neg ? f.excludeLabels : f.labels).push(value);
          continue;
        }
      }
      if (key === "author" && neg && value && !value.includes(",")) {
        f.excludeAuthors.push(value);
        continue;
      }
      if (key === "no" && !neg && NO_KEYS[v] && !f[NO_KEYS[v]]) {
        f[NO_KEYS[v]] = true;
        continue;
      }
      if (key === "linked" && v === "issue" && !f.linked) {
        f.linked = neg ? "none" : "issue";
        continue;
      }
      if (DATE_KEYS.includes(key) && !neg && !f[key].date) {
        const m = value.match(/^(>=|<=|>|<)?(\d{4}-\d{2}-\d{2})$/);
        if (m) {
          f[key] = { op: m[1] || "=", date: m[2] };
          continue;
        }
      }
      const fieldKey = QUALIFIER_TO_KEY[key];
      if (fieldKey && !neg && value && !f[fieldKey]) {
        const allowed = ALLOWED[fieldKey];
        if (!allowed || allowed.includes(v)) {
          f[fieldKey] = allowed ? v : value;
          continue;
        }
      }
      extra.push(raw);
    }

    f.extra = extra.join(" ");
    f.text = text.join(" ");
    return f;
  }

  function build(f) {
    const parts = ["is:pr"];
    const add = (q, v) => v && parts.push(`${q}:${quote(v)}`);

    if (f.state) parts.push(`is:${f.state}`);
    if (f.draft === "true") parts.push("is:draft");
    if (f.draft === "false") parts.push("-is:draft");

    add("author", f.author);
    for (const a of f.excludeAuthors) parts.push(`-author:${quote(a)}`);
    add("assignee", f.assignee);
    if (f.noAssignee) parts.push("no:assignee");
    add("involves", f.involves);
    add("mentions", f.mentions);
    add("commenter", f.commenter);

    add("review", f.review);
    add("review-requested", f.reviewRequested);
    add("reviewed-by", f.reviewedBy);
    add("team-review-requested", f.teamReviewRequested);
    add("status", f.status);

    for (const l of f.labels) add("label", l);
    for (const l of f.excludeLabels) parts.push(`-label:${quote(l)}`);
    if (f.noLabel) parts.push("no:label");
    add("milestone", f.milestone);
    if (f.noMilestone) parts.push("no:milestone");
    add("project", f.project);
    if (f.linked === "issue") parts.push("linked:issue");
    if (f.linked === "none") parts.push("-linked:issue");

    add("base", f.base);
    add("head", f.head);

    for (const k of DATE_KEYS) {
      const { op, date } = f[k] || {};
      if (date) parts.push(`${k}:${op && op !== "=" ? op : ""}${date}`);
    }

    add("comments", f.comments);
    add("in", f.in);
    add("sort", f.sort);

    if (f.extra && f.extra.trim()) parts.push(f.extra.trim());
    if (f.text && f.text.trim()) parts.push(f.text.trim());
    for (const t of f.excludeText) parts.push(`NOT ${/\s/.test(t) ? `"${t.replace(/"/g, "")}"` : t}`);
    return parts.join(" ");
  }

  // Compares two queries regardless of the order of their parts.
  function normalize(q) {
    return tokenize(q)
      .map((t) => t.raw.toLowerCase())
      .sort()
      .join(" ");
  }

  global.GhprcQuery = { parse, build, normalize, emptyFilter, tokenize };
})(globalThis);
