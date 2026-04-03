# PhishSentry — Privacy Policy

**Last updated:** April 3, 2026

PhishSentry (“the Extension”) helps you assess website URLs for potential phishing risk. This policy describes what the Extension does with information on your device.

## Data we process

- **URLs you visit (HTTP/HTTPS only).** The Extension reads the current tab URL to run local security heuristics (rule-based checks and a scoring model). Processing happens to provide the core feature (risk score, labels, optional warning overlay).

- **Lightweight page signals (optional).** On web pages, the Extension may collect non-personal technical signals (for example, counts of forms or password fields) to improve detection. This is used only for analysis shown to you in the Extension UI.

- **Local history.** Recent scan results (URL, hostname, score, reasons, timestamp) are stored with `chrome.storage.local` on your device so the popup and dashboard can show history. This data does not leave your device through the Extension.

- **Settings.** Your protection on/off preference is stored locally with `chrome.storage.local`.

## Data we do not collect

- We do not sell your data.
- We do not run third-party advertising or analytics inside the Extension.
- We do not transmit your browsing history to our servers (the Extension has no backend operated by the developer for this purpose).

## Permissions

- **storage** — save scan history and settings locally.
- **tabs** — read the active tab URL to analyze it when you navigate.
- **Host access (`<all_urls>`)** — inject the content script on pages you visit so analysis and optional warning overlays can run. The Extension only activates on standard web pages where Chrome allows content scripts.

## Changes

We may update this policy if the Extension’s behavior changes. The “Last updated” date at the top will change when we do.

## Contact

For privacy questions about PhishSentry, contact the developer using the support email or repository link provided on the Chrome Web Store listing.
