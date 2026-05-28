# ADAM Capture Extension Publishing

## Recommended Order

1. Publish to Chrome Web Store first.
2. Brave users install the same listing from Chrome Web Store.
3. Add Firefox/Mozilla later after a Firefox-specific auth compatibility pass.

Brave does not need a separate store submission for normal extension distribution.
Brave supports Chrome Web Store extensions, so Chrome Web Store covers both Chrome
and Brave.

## Chrome Web Store / Brave

1. Create or open a Chrome Web Store developer account:

   https://chrome.google.com/webstore/devconsole

   Google requires developer registration and a one-time registration fee before
   publishing.

2. Build a zip with `manifest.json` at the zip root:

   ```bash
   cd /Users/geoff/Documents/code/ADAM/BROWSER
   zip -r ../adam-capture-extension.zip .
   ```

3. Upload `adam-capture-extension.zip` in the Chrome Web Store Developer Dashboard.

4. Choose visibility:

   - `Unlisted`: best first release. Only people with the link can install.
   - `Public`: searchable in Chrome Web Store.
   - `Private`: mostly for Google Workspace/internal distribution.

5. Fill the listing:

   - Name: `ADAM Capture`
   - Summary: `Send pages, links, and selections to ADAM.`
   - Category: `Productivity`
   - Add screenshots and the extension icon.
   - Add a privacy policy URL.

6. Complete the privacy/data-use forms. State clearly:

   - The extension sends page URL, page title, link URL, or selected text only
     when the user explicitly chooses an ADAM capture action.
   - The extension stores an ADAM API token in `chrome.storage.local`.
   - The extension communicates with `https://adam.geoffreynyaga.com`.

7. After Chrome assigns the final extension ID, add it to production:

   ```text
   ADAM_BROWSER_EXTENSION_IDS=<chrome_store_extension_id>
   ```

   Then deploy the backend.

## Important ID Note

The unpacked development extension ID is not necessarily the final Chrome Web
Store extension ID. Production should allow the final store ID, not just the
local unpacked ID.

## Firefox / Mozilla Add-ons

Mozilla Add-ons submission starts here:

https://addons.mozilla.org/en-US/developers/

Do not submit the current `BROWSER/` build to Mozilla as-is. Firefox does not
support Chrome's `externally_connectable` manifest key, and the current ADAM
sign-in flow uses that key to send the token from the ADAM web page back to the
extension.

Before Mozilla submission, create a Firefox variant using one of:

- Manual token fallback.
- `identity.launchWebAuthFlow`.
- A short one-time pairing code flow.

For now, ship Chrome Web Store unlisted first. That gives Chrome and Brave users
a stable install path and a stable extension ID for the production allowlist.
