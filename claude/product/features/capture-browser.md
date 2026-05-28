# Capture: Browser Extension

A Chromium (Brave/Chrome/Edge) extension that adds an "Send to ADAM" right-click menu so any webpage, selection, link, email, or PR can be captured in one click. Mirrors the existing TickTick context-menu UX the user already likes.

## Why This Exists

The current capture surfaces are: the `CaptureInput` text box on `/ui/tasks/`, the NATIVE app sheet, voice (Siri/Whisper), and Obsidian log files. None cover the most common in-flow situation: reading something in the browser (Gmail thread, GitHub PR, Google Docs note, KCAA memo PDF preview, partnership tender link) and wanting to convert it into an ADAM task or note without context-switching.

The browser is where the user spends most of their day across both job contexts. Right-click capture closes that gap.

## Scope (v1)

In:

- Right-click on a page: send page URL + title to ADAM as a task.
- Right-click on a text selection: send URL + title + selected text as a note (or task with the selection as body).
- Right-click on a link: send the link target URL (not the current page) as a task.
- Toolbar icon click: same as page right-click (for users who prefer the icon).
- Options page: sign in to ADAM, auto-connect the API token, set default job context.

Out (deferred to v2+):

- Gmail API integration. Decided against: user will highlight the relevant part of the email and right-click "Add selection to ADAM". Selection is the signal; the full inbox is noise.
- OAuth / multi-user.
- Server-rendered preview in a popup before sending (v1 sends optimistically; user reviews in the ADAM web UI capture queue).
- Cross-device sync of extension settings.
- Firefox port (manifest v3 is mostly compatible; revisit if needed).

## Architecture

```
[Brave/Chrome page]
    |
    | right-click -> "Send to ADAM"
    v
[background service worker]
    |
    | POST /api/tasks/capture/process/
    | body: { raw, job_context }
    |
    | POST /api/tasks/capture/confirm/
    | body: { task, claude_output, raw, job_context }
    v
[Django task capture app]
    |
    | ProcessCaptureView -> Claude tool-call pipeline
    v
[ConfirmCaptureView]
    |
    | tasks.Task saved + AIInteraction logged
    v
[ADAM task list]
```

Reuses the existing `POST /api/tasks/capture/process/` and `POST /api/tasks/capture/confirm/` flow used by the web UI. There is no persisted capture queue yet, so v1 processes the browser capture and immediately confirms any returned previews.

## Files

```
BROWSER/
  manifest.json
  background.js          # service worker, context menu + fetch
  options.html           # settings form
  options.js             # read/write chrome.storage
```

Single top-level directory in the monorepo, sibling to `ui/` and `NATIVE/`. Tracked in git. No build step. Plain JS, no bundler, no TypeScript for v1. If complexity grows, revisit.

## manifest.json sketch

```json
{
  "manifest_version": 3,
  "name": "ADAM Capture",
  "version": "0.1.0",
  "description": "Send pages, links, and selections to ADAM.",
  "permissions": ["contextMenus", "storage", "activeTab"],
  "host_permissions": ["https://adam.geoffreynyaga.com/*", "http://localhost/*"],
  "background": { "service_worker": "background.js" },
  "action": { "default_title": "Send to ADAM" },
  "options_page": "options.html"
}
```

Host permission limited to the ADAM origin only. Extension never reads page DOM (no `content_scripts`) so it cannot leak page contents anywhere except to ADAM itself, and only when the user clicks.

## background.js shape

```js
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "adam-add-page",
    title: "Add page to ADAM",
    contexts: ["page"],
  });
  chrome.contextMenus.create({
    id: "adam-add-link",
    title: "Add link to ADAM",
    contexts: ["link"],
  });
  chrome.contextMenus.create({
    id: "adam-add-selection",
    title: "Add selection to ADAM",
    contexts: ["selection"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const { baseUrl, token, jobContext } = await chrome.storage.local.get([
    "baseUrl",
    "token",
    "jobContext",
  ]);

  const payload = {
    raw: buildRawText(info, tab),
    job_context: jobContext || "personal",
  };

  const res = await fetch(`${baseUrl}/api/tasks/capture/process/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify(payload),
  });

  await chrome.action.setBadgeText({ text: res.ok ? "OK" : "ERR" });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 2000);
});

function buildRawText(info, tab) {
  if (info.selectionText) {
    return `${info.selectionText}\n\nSource: ${tab.url}`;
  }
  if (info.linkUrl) {
    return `Link: ${info.linkUrl}\n(From: ${tab.url})`;
  }
  return `${tab.title}\n${tab.url}`;
}
```

Badge feedback is the v1 UX: a brief OK/ERR pill on the toolbar icon. No popup, no preview. The user reviews in the ADAM capture queue later.

## Backend: handling browser captures

There is no `RawCapture` model in the current implementation. Browser captures are encoded into the `raw` text with a `capture_kind: browser_page|browser_link|browser_selection` hint and then flow through the existing `ProcessCaptureView` / `ConfirmCaptureView` pair.

When intelligence processes a capture with `source: "browser_extension"`:

- If `metadata.url` is a GitHub PR URL, enrich the prompt by calling the existing `integrations.github` fetcher (uses `gh` CLI or REST). The PR title, status, and a short body excerpt go into the Claude context so the resulting task title is meaningful ("Review PR #1234: refactor doc loader" not "Add link to ADAM").
- If `metadata.url` is a Gmail thread (`mail.google.com/mail/u/0/#inbox/...`), default to creating a task titled "Reply to email: {selection first line or page title}". The selection (if present) goes into the task description. No Gmail API in v1.
- Otherwise, treat as a generic link: Claude creates a task with the page title as the seed and the URL in description.
- All paths must respect `job_context` from the payload. If absent, default to whatever the user set in the extension options.

The Claude prompt receives a short `capture_kind: "browser_link"` hint so the skill file can adjust title style.

## Auth

Single-user. DRF API token stored in `chrome.storage.local`. The extension opens `/accounts/browser-extension/connect/?extension_id=...`; once the user is signed in, ADAM creates/reuses the token and sends it back to that extension instance via `chrome.runtime.sendMessage`.

Do not embed the token in the manifest or any committed file. The extension stores it in `chrome.storage.local` for the current browser profile.

Production should set `ADAM_BROWSER_EXTENSION_IDS` to the known extension ID(s).
Local `DEBUG=True` development allows unpacked extension IDs when that setting is
empty.

If the token leaks, regenerate via the same management command and the old one becomes invalid.

## Installation

Development:

1. Open `chrome://extensions` (or `brave://extensions`).
2. Enable Developer Mode.
3. Click "Load unpacked" and select `BROWSER/`.
4. Open the options page and click "Sign in to ADAM".

Production (still single-user): same flow. No Chrome Web Store submission. Updating means `git pull` and clicking the reload arrow on the extensions page. Acceptable for one user.

## Per-site behaviour notes

| Site | Capture mode | Notes |
|------|--------------|-------|
| Gmail | Selection or page | URL alone is opaque (`#inbox/THREAD_ID`); selection is the high-value signal. Backend defaults to "Reply to email" task. |
| GitHub PR | Page or link | Backend enriches via existing GitHub integration. Result is a `tasks.Task` with `source: github` and a `linked_pr` (future) reference. |
| GitHub Issue | Page or link | Same enrichment path as PR. |
| Google Docs | Selection or page | Page URL is the doc URL; works as a permanent pointer. Selection becomes note body if present. |
| Google Keep / Notes | Selection | Keep URLs are not deep-linkable per-note; selection is the only useful payload. |
| Generic article | Page | Title + URL is enough. Claude can later be asked to summarise via a separate workflow. |
| PDF preview (browser) | Page | URL captures the source; selection captures the quoted passage. No PDF text extraction in v1. |

## Tradeoffs / pushback

- **Selection over Gmail API.** User confirmed: highlight the request, right-click. Gmail API not happening. Less code, fewer scopes, less surface area. Selection is the signal anyway; full thread is noise.
- **No popup preview.** A popup with editable fields before sending would feel more like the web UI capture preview. But it doubles the surface area (HTML, JS, validation, state) and the ADAM capture queue already provides a review surface. v1 stays thin.
- **No content scripts.** Means no per-site DOM scraping (no auto-extracting Gmail subject, no extracting GitHub PR description). The cost is small because the backend can do enrichment via APIs it already has, and the privacy story is simpler.
- **No build step.** Plain JS is fine for ~150 lines. Adding webpack/vite to a 4-file project is over-engineering. If the extension grows past one popup + one settings page, reconsider.
- **One token, all sites.** Any site running malicious JS that somehow reads `chrome.storage` (it cannot from a normal page) would get the ADAM token. Standard extension threat model. Acceptable for single user.
- **Optimistic send.** No retry on network failure in v1. The badge shows ERR and the user can right-click again. If this becomes annoying, add a small in-memory queue in the service worker with up to 3 retries on backoff.

## Open questions for the user

- Should the extension default `job_context` per-domain? For example, `github.com/canonical/*` => `canonical`, `mail.google.com` => mixed (probably needs selection-based heuristic), everything else => current radio selection. Smart but might surprise.
- Should toolbar icon click trigger a tiny inline form for adding a one-line note, or stay equivalent to "add page"?
- Notification when a capture lands? Push to NATIVE app, or stay silent and surface in the capture queue only?

## Implementation order

1. Enable extension-origin CORS for token-authenticated API calls.
2. Add browser capture rules to `claude/agents/skills/capture.md`.
3. Add the authenticated `/accounts/browser-extension/connect/` bridge page.
4. Scaffold `BROWSER/` with manifest, background, options.
5. Load unpacked in Brave, click "Sign in to ADAM", test on: a random article, a Gmail thread (with selection), a Multipass PR, a Google Doc, a GitHub Issue.
6. Iterate on the skill-file rules based on the first week of captures (use the standard `AIInteraction` diff review).

## Future enhancements (not v1)

- Inline summary preview in a small popup before sending.
- Hotkey (Ctrl+Shift+A) as an alternative to right-click.
- "Add as boss task" submenu entry for high-priority captures.
- Per-domain rules engine in the options page.
- Firefox manifest v3 build target.
- Cross-device sync of recently captured URLs (avoid duplicate captures from desktop + laptop).
