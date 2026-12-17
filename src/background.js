// Talks to the GitHub API for the content script: the token never leaves
// the extension, and api.github.com needs no CORS dance from here.
"use strict";

const API = "https://api.github.com";
const STATS_TTL = 5 * 60 * 1000; // only without a token, see getStats
const SUGGEST_TTL = 10 * 60 * 1000;

const statsCache = new Map(); // "owner/repo#n" -> { data, ts }
const suggestCache = new Map(); // "owner/repo" -> { data, ts }

// Names of requested teams need a token that may read the organization's
// teams. A token that may not gets the query without them from then on.
let teamFields = true;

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

// The reviewers of a pull request, for the reviewer cell: everyone whose
// review is requested, then everyone else who has reviewed it, each once.
// A reviewer's state is their last approval or change request (or its
// dismissal); a later comment doesn't undo it. Someone asked again keeps it
// as "previous". The author's own replies don't count.
const REVIEW_STATES = new Set(["APPROVED", "CHANGES_REQUESTED", "COMMENTED", "DISMISSED"]);

function reviewers(requests, reviews, author) {
  const verdicts = new Map(); // login (lower case) -> { login, avatar, state }
  for (const r of reviews) {
    const login = r.login && r.login.toLowerCase();
    if (!login || login === author || !REVIEW_STATES.has(r.state)) continue;
    if (r.state === "COMMENTED" && verdicts.has(login)) continue;
    verdicts.set(login, { login: r.login, avatar: r.avatar, state: r.state });
  }
  const out = [];
  for (const r of requests) {
    const login = r.login && r.login.toLowerCase();
    const previous = login && verdicts.get(login);
    if (previous) verdicts.delete(login);
    out.push({ ...r, state: "REQUESTED", ...(previous ? { previous: previous.state } : {}) });
  }
  for (const v of verdicts.values()) out.push({ kind: "user", ...v });
  return out;
}

function requestFromGraphQL(node) {
  const r = node && node.requestedReviewer;
  // null: a team the token may not read.
  if (!r || r.__typename === "Team") {
    return { kind: "team", name: r ? r.combinedSlug || r.name : undefined, avatar: r ? r.avatarUrl : undefined };
  }
  return { kind: "user", login: r.login, avatar: r.avatarUrl };
}

function pullFragment(withTeams) {
  const team = withTeams ? "... on Team { name combinedSlug avatarUrl(size: 40) }" : "";
  return `fragment Pull on PullRequest {
    additions deletions changedFiles isDraft reviewDecision
    author { login }
    reviewRequests(first: 20) {
      nodes { requestedReviewer { __typename ... on Actor { login avatarUrl(size: 40) } ${team} } }
    }
    reviews(last: 100) { nodes { state author { login avatarUrl(size: 40) } } }
  }`;
}

async function queryPulls(owner, name, numbers, token, withTeams) {
  const out = {};
  for (let i = 0; i < numbers.length; i += 50) {
    const chunk = numbers.slice(i, i + 50);
    const fields = chunk.map((n) => `p${n}: pullRequest(number: ${n}) { ...Pull }`).join("\n");
    const query = `query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) { ${fields} }
    }
    ${pullFragment(withTeams)}`;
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
      if (!pr) continue;
      const author = pr.author && pr.author.login.toLowerCase();
      const reviews = (pr.reviews?.nodes || []).filter(Boolean).map((r) => ({
        state: r.state,
        login: r.author && r.author.login,
        avatar: r.author && r.author.avatarUrl,
      }));
      out[n] = {
        additions: pr.additions,
        deletions: pr.deletions,
        changedFiles: pr.changedFiles,
        reviewers: reviewers((pr.reviewRequests?.nodes || []).map(requestFromGraphQL), reviews, author),
        reviewsKnown: true,
        // What GitHub's own review column shows: REVIEW_REQUIRED, APPROVED,
        // CHANGES_REQUESTED, or null when no rule asks for a review.
        decision: pr.reviewDecision || null,
        decisionKnown: true,
        isDraft: pr.isDraft,
      };
    }
  }
  return out;
}

async function statsViaGraphQL(owner, name, numbers, token) {
  try {
    return await queryPulls(owner, name, numbers, token, teamFields);
  } catch (err) {
    const retry = teamFields && err.status !== 401 && err.status !== 429 && !err.rateLimited;
    if (!retry) throw err;
    const out = await queryPulls(owner, name, numbers, token, false);
    teamFields = false;
    return out;
  }
}

async function statsViaRest(owner, name, numbers, token) {
  const out = {};
  const queue = [...numbers];
  async function worker() {
    while (queue.length) {
      const n = queue.shift();
      const pr = await gh(`/repos/${owner}/${name}/pulls/${n}`, token);
      const requests = [
        ...(pr.requested_reviewers || []).map((u) => ({ kind: "user", login: u.login, avatar: u.avatar_url })),
        ...(pr.requested_teams || []).map((t) => ({ kind: "team", name: `${owner}/${t.slug}` })),
      ];
      out[n] = {
        additions: pr.additions,
        deletions: pr.deletions,
        changedFiles: pr.changed_files,
        // The reviews would cost one more request per pull request, and the
        // REST API has no review decision.
        reviewers: reviewers(requests, [], ""),
        reviewsKnown: false,
        decision: null,
        decisionKnown: false,
        isDraft: pr.draft,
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
  const token = await getToken();
  const now = Date.now();
  const result = {};
  const missing = [];
  for (const n of numbers) {
    // With a token every page of the list asks GitHub again, so a review
    // requested a moment ago shows up. Without one, the 60 requests an hour
    // need the cache.
    const hit = !token && statsCache.get(`${repo}#${n}`);
    if (hit && now - hit.ts < STATS_TTL) result[n] = hit.data;
    else missing.push(n);
  }
  if (!missing.length) return { ok: true, data: result };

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
    teamFields = true;
  }
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
