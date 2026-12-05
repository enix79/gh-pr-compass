// Talks to the GitHub API for the content script: the token never leaves
// the extension, and api.github.com needs no CORS dance from here.
"use strict";

const API = "https://api.github.com";
const STATS_TTL = 5 * 60 * 1000;
const SUGGEST_TTL = 10 * 60 * 1000;

const statsCache = new Map(); // "owner/repo#n" -> { data, ts }
const suggestCache = new Map(); // "owner/repo" -> { data, ts }

async function getToken() {
  const { token } = await chrome.storage.local.get("token");
  return (token || "").trim();
}

async function gh(path, token, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const err = new Error(`GitHub API ${res.status}`);
    err.status = res.status;
    err.rateLimited = res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0";
    throw err;
  }
  return res.json();
}

function errorKind(err) {
  if (err.rateLimited || err.status === 429) return "rate";
  if (err.status === 401) return "auth";
  if (err.status === 403 || err.status === 404) return "access";
  return "other";
}

async function statsViaGraphQL(owner, name, numbers, token) {
  const out = {};
  for (let i = 0; i < numbers.length; i += 50) {
    const chunk = numbers.slice(i, i + 50);
    const fields = chunk
      .map((n) => `p${n}: pullRequest(number: ${n}) { additions deletions changedFiles }`)
      .join("\n");
    const query = `query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) { ${fields} }
    }`;
    const res = await gh("/graphql", token, {
      method: "POST",
      body: JSON.stringify({ query, variables: { owner, name } }),
    });
    if (!res.data || !res.data.repository) {
      const err = new Error(res.errors?.[0]?.message || "GraphQL error");
      err.status = 404;
      throw err;
    }
    for (const n of chunk) {
      const pr = res.data.repository[`p${n}`];
      if (pr) out[n] = pr;
    }
  }
  return out;
}

async function statsViaRest(owner, name, numbers, token) {
  const out = {};
  const queue = [...numbers];
  async function worker() {
    while (queue.length) {
      const n = queue.shift();
      const pr = await gh(`/repos/${owner}/${name}/pulls/${n}`, token);
      out[n] = {
        additions: pr.additions,
        deletions: pr.deletions,
        changedFiles: pr.changed_files,
      };
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, queue.length) }, worker));
  return out;
}

const REPO_RE = /^[\w.-]+\/[\w.-]+$/;

async function getStats({ repo, numbers }) {
  if (!REPO_RE.test(repo)) return { ok: false, data: {}, error: "other" };
  numbers = [...new Set(numbers.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const [owner, name] = repo.split("/");
  const now = Date.now();
  const result = {};
  const missing = [];
  for (const n of numbers) {
    const hit = statsCache.get(`${repo}#${n}`);
    if (hit && now - hit.ts < STATS_TTL) result[n] = hit.data;
    else missing.push(n);
  }
  if (!missing.length) return { ok: true, data: result };

  const token = await getToken();
  try {
    // GraphQL needs a token; without one the public REST API still works
    // for public repositories (60 requests an hour).
    const fresh = token
      ? await statsViaGraphQL(owner, name, missing, token)
      : await statsViaRest(owner, name, missing, token);
    for (const [n, data] of Object.entries(fresh)) {
      statsCache.set(`${repo}#${n}`, { data, ts: now });
      result[n] = data;
    }
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, data: result, error: errorKind(err), hasToken: !!token };
  }
}

async function listAll(path, token, pages = 3) {
  const items = [];
  for (let page = 1; page <= pages; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const batch = await gh(`${path}${sep}per_page=100&page=${page}`, token);
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return items;
}

async function getSuggestions({ repo }) {
  if (!REPO_RE.test(repo)) return { labels: [], milestones: [], users: [] };
  const hit = suggestCache.get(repo);
  if (hit && Date.now() - hit.ts < SUGGEST_TTL) return hit.data;

  const token = await getToken();
  const [labels, milestones, assignees] = await Promise.allSettled([
    listAll(`/repos/${repo}/labels`, token),
    listAll(`/repos/${repo}/milestones?state=open`, token, 1),
    listAll(`/repos/${repo}/assignees`, token),
  ]);
  const data = {
    labels: labels.status === "fulfilled" ? labels.value.map((l) => l.name) : [],
    milestones: milestones.status === "fulfilled" ? milestones.value.map((m) => m.title) : [],
    users: assignees.status === "fulfilled" ? assignees.value.map((u) => u.login) : [],
  };
  suggestCache.set(repo, { data, ts: Date.now() });
  return data;
}

async function testToken({ token }) {
  try {
    const user = await gh("/user", token.trim());
    return { ok: true, login: user.login };
  } catch (err) {
    return { ok: false, error: errorKind(err) };
  }
}

const HANDLERS = { stats: getStats, suggestions: getSuggestions, testToken };

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const handler = HANDLERS[msg?.type];
  if (!handler) return false;
  handler(msg).then(sendResponse, (err) => sendResponse({ ok: false, error: String(err) }));
  return true; // async response
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.token) {
    statsCache.clear();
    suggestCache.clear();
  }
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
