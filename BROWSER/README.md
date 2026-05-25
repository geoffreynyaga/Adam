# ADAM Capture Browser Extension

Chromium extension for Brave, Chrome, and Edge. It sends the current page, a link,
or selected text into ADAM using the existing task capture API.

## API Contract

This project uses the live ADAM endpoints, not the older `/api/v1/capture/` sketch:

- `POST /api/tasks/capture/process/`
- `POST /api/tasks/capture/confirm/`
- `GET /api/core/job-contexts/`
- `GET /api/accounts/me/`

Authentication is DRF token auth:

```text
Authorization: Token <token>
```

Issue a token from the repo root:

```bash
python manage.py issue_api_token user@example.com
```

Rotate a leaked token:

```bash
python manage.py issue_api_token user@example.com --rotate
```

## Install

1. Open `brave://extensions` or `chrome://extensions`.
2. Enable Developer Mode.
3. Click "Load unpacked".
4. Select this `BROWSER/` folder.
5. The options page opens automatically. Click "Sign in to ADAM".
6. Sign in if prompted. ADAM will connect the extension automatically.

The default base URL is production: `https://adam.geoffreynyaga.com`.
For local testing, change it to `http://localhost:8000` in the options page,
then click "Sign in to ADAM" again while the local server is running.

The API token is stored in `chrome.storage.local`, so it stays in this browser
profile instead of syncing through the user's Chrome account.

## Production Security

In production, set `ADAM_BROWSER_EXTENSION_IDS` to a comma-separated list of
extension IDs that are allowed to receive tokens from the connect page.

For local development, `DEBUG=True` allows any unpacked extension ID when the
setting is empty.

The extension processes a capture and immediately confirms any returned previews,
because ADAM currently has a process/confirm flow rather than a persisted capture queue.
