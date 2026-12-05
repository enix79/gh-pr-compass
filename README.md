# gh-pr-compass

A Chrome extension for the pull request list of a GitHub repository
(`github.com/<owner>/<repo>/pulls`). It helps you find the pull request that
fits right now, without remembering GitHub's search syntax.

- **Filter side sheet**: a button on the right edge opens a side sheet with
  every pull request search qualifier as a form field: status, draft, people
  (including excluded authors), reviews, checks, labels, milestone, branches,
  dates, free text (including text the title must not contain) and sorting.
  **Apply** writes the query into GitHub's own search field and runs the
  search, so the page, its URL and the sheet stay in step. When you search in
  GitHub directly, the sheet picks up the new query.
- **Saved filters**: save the current filter under a name, for one
  repository or for all of them. One click applies it. Filters can be renamed
  and deleted, and they are synced with your Chrome profile.
- **Diff size per pull request**: every row of the list shows a size class
  (XS < 10, S < 100, M < 500, L < 1000 changed lines, otherwise XL), the
  number of changed files and the added and removed lines.

The extension is available in English and German and follows the language of
your Chrome.

## Install

The extension is not in the Chrome Web Store. Load it from source:

1. Get the code:
   ```sh
   git clone https://github.com/enix79/gh-pr-compass.git
   ```
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `gh-pr-compass` folder.
5. Optional, but needed for private repositories: click the extension's
   icon in the toolbar (pin it via the puzzle icon first). This opens the
   settings, where you add a GitHub token, see below.
6. Open the pull request list of any repository, for example
   `https://github.com/<owner>/<repo>/pulls`. The compass button appears on
   the right edge.

### Update

1. `git pull` in the `gh-pr-compass` folder.
2. On `chrome://extensions`, click the reload icon on the gh-pr-compass card.
3. Reload the open GitHub tabs.

## GitHub token

GitHub does not include the diff size in the pull request list, so the
extension fetches it from the GitHub API, with one GraphQL request per page.
Without a token this only works for public repositories, and for at most 60
requests an hour.

You need **one** token, either of these:

- **Fine-grained token** (recommended): on
  [Settings → Developer settings → Fine-grained tokens](https://github.com/settings/personal-access-tokens/new)
  pick the organization (or yourself) as resource owner, select the
  repositories and grant **Pull requests: Read-only**. Metadata: Read-only is
  added automatically. Depending on the organization's settings, an admin has
  to approve the token.
- **or** a **classic token** with the `repo` scope. It is only used for
  reading. If your organization uses SAML SSO, authorize the token for it via
  **Configure SSO** in your token list.

Paste the token in the extension's settings and click **Save and check**. The
token stays in `chrome.storage.local` of this browser and is only sent to
`api.github.com`.

## Use

1. Click the compass button on the right edge of a pull request list.
2. Fill in the fields you need. The search query at the bottom of the sheet
   follows every change. You can also edit the query there directly; the
   form follows it.
3. Click **Apply** (or press Enter in the query field).
4. To keep a filter, enter a name under **Saved filters** and click
   **Save**. Uncheck **Save for owner/repo only** to see it in every
   repository. Saving again under the same name updates the filter.
5. Click a saved filter to apply it. Use the pencil to rename it and the bin
   to delete it (click twice to confirm).
6. Press Esc or the close button to hide the sheet.

Parts of a query the form has no field for (such as `label:a,b` or date
ranges like `created:2026-01-01..2026-02-01`) are kept under **More
qualifiers**, so no part of a query gets lost.

Hover a diff size cell for the exact numbers. `±?` means the size could not
be loaded; hover it to see why (usually a missing token).

### Back up saved filters

Saved filters are synced with your Chrome profile. On the settings page you
can also **Export** them to a JSON file and **Import** them again, for
example on another computer.

## Project layout

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 |
| `_locales/en`, `_locales/de` | All texts, in English (default) and German |
| `src/query.js` | Turns a search query into the form's fields and back |
| `src/content.js` | Floating button, side sheet, saved filters, diff size cells |
| `src/sheet-styles.js` | Styles of the sheet (shadow DOM; uses GitHub's Primer variables, so light and dark mode follow the page) |
| `src/content.css` | Styles of the diff size cells |
| `src/background.js` | GitHub API: diff stats, suggestions for labels, milestones and people, token check |
| `options/` | Settings page: token, export and import of saved filters |

### Add a language

1. Copy `_locales/en/messages.json` to `_locales/<code>/messages.json`, for
   example `_locales/fr/messages.json`.
2. Translate every `message`. Keep the `$P1$`-style placeholders and the
   HTML tags in the `opt…` messages.
3. Reload the extension. Chrome picks the language from its own UI language.

### When GitHub changes its page

The extension relies on a few parts of GitHub's markup:

- the search field `#repo-pulls-dashboard-filter-input` and the search
  button next to it,
- `a[data-testid="listitem-title-link"]` for the rows of the list,
- an element whose class contains `metadataContainer` for the columns.

If the search field is missing, **Apply** loads the URL with `?q=…` instead.
If the diff size column disappears, the row markup has changed.

## License

[MIT](LICENSE) © 2026 Igor Gonak. The icons from
[Octicons](https://github.com/primer/octicons) and
[Feather](https://github.com/feathericons/feather) are MIT-licensed as well;
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
