# PhishSentry (Chrome Extension - Manifest V3)

PhishSentry is a modern phishing detection Chrome extension that analyzes URLs in real time and warns users before they continue to dangerous websites.

## Features

- Real-time phishing analysis on page load (no manual input).
- Hybrid scoring:
  - Rule-based URL checks (length, `@`, subdomains, HTTPS, hyphen, suspicious patterns).
  - Simulated ML-style score blended with rule score.
- Risk scoring and labels:
  - Safe (green)
  - Suspicious (yellow)
  - Dangerous (red)
- Full-page warning overlay on dangerous websites with:
  - `Go Back`
  - `Proceed Anyway`
- Modern popup UI:
  - Live risk score with animated progress bar
  - Website status badge
  - "Why is this unsafe?" explanations
  - Recent scan history
- Dedicated dashboard page for full scan history and summary statistics.
- Protection toggle (enable/disable).
- Persistent storage with `chrome.storage.local`.

## Project Structure

- `manifest.json` - MV3 config
- `background.js` - service worker, scoring logic, storage, messaging
- `content.js` - real-time scan trigger + on-page warning overlay
- `popup.html`, `popup.css`, `popup.js` - extension popup UI
- `dashboard.html`, `dashboard.css`, `dashboard.js` - history dashboard

## How To Run

1. Open Chrome and go to `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder:
   - `d:\college\coding\Phishing-website-detector-google`
5. Pin **PhishSentry** from the extensions menu.
6. Visit websites and open the popup to see live risk updates.

## Notes

- The model logic is currently a simulated ML score combined with deterministic URL rules.
- You can replace `simulateMlScore()` in `background.js` with a real model integration later.
