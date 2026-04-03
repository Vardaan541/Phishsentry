# Chrome Web Store — publish PhishSentry

Use this checklist to publish the extension so anyone can install it from Google and you can link it on your resume.

## 1. Prerequisites

1. **Chrome Web Store developer account**  
   - Open [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).  
   - Pay the one-time developer registration fee (see Google’s current pricing).  
   - Accept the developer agreement.

2. **Public privacy policy URL**  
   - Host `docs/privacy.html` so it is reachable over **HTTPS**.  
   - **GitHub Pages (recommended):**  
     - Push this repo to GitHub.  
     - Repo **Settings → Pages**: source **Deploy from a branch**, folder **`/docs`**, branch **main**.  
     - Your policy URL will look like:  
       `https://<your-username>.github.io/<repo-name>/privacy.html`  
     - Put that exact URL in the store listing **Privacy policy** field.

3. **Support contact**  
   - Use a real email you check, or a GitHub Issues URL, in the store **Contact** / support fields.

## 2. Build assets before upload

### Icons (required for listing + manifest)

```bash
npm install
npm run build:icons
```

This writes `icons/icon16.png`, `icons/icon48.png`, `icons/icon128.png`. They are referenced in `manifest.json`.

### Store screenshots (you create these)

Capture in Chrome:

- Toolbar + **popup** open (risk score, safe/unsafe sections).  
- **Full-page warning** on a test dangerous URL (use a local test page or clearly labeled demo).  
- **Options / dashboard** (`dashboard.html`).

Export as **PNG or JPEG** at the sizes required in the Developer Dashboard (often 1280×800 or similar — follow the UI prompts).

### ZIP package (upload to the store)

The upload must be a **zip of the extension only** — **no** `node_modules`, **no** `.git`.

**Option A — PowerShell (from project root):**

```powershell
Compress-Archive -Path manifest.json,background.js,content.js,popup.html,popup.css,popup.js,dashboard.html,dashboard.css,dashboard.js,icons -DestinationPath PhishSentry-upload.zip -Force
```

**Option B — manual:** select those files and folders in File Explorer → Send to → Compressed folder.

**Do not** include `package.json` / `scripts/` in the store zip unless you want them; they are not required to run the extension.

## 3. Store listing copy (paste into the dashboard)

**Name:** PhishSentry

**Short description (132 chars max):**  
Real-time phishing risk scoring, safe vs unsafe reasons, and warnings for dangerous sites.

**Category:** Productivity or Privacy & Security (pick what fits best when you submit).

**Single purpose:**  
PhishSentry analyzes website URLs and page context to estimate phishing risk and show the user a risk score, explanations, and optional blocking UI. It does not serve unrelated purposes.

**Detailed description (draft — edit to match your voice):**

```
PhishSentry helps you spot risky websites before you enter credentials or sensitive information.

• Real-time analysis as you browse — no manual URL entry
• Risk score with Safe / Suspicious / Dangerous labels
• Separate “unsafe indicators” and “safe indicators” for transparency
• Full-page warning on high-risk pages with Go Back and Proceed Anyway
• Scan history and dashboard
• Protection toggle
• Heuristic detection (URL patterns, HTTPS, obfuscation signals) plus optional page-context signals

Note: PhishSentry uses on-device analysis and local storage. It is a helper tool and does not replace antivirus, browser Safe Browsing, or your judgment.
```

## 4. Submit for review

1. [Developer Dashboard](https://chrome.google.com/webstore/devconsole) → **New item** → upload `PhishSentry-upload.zip`.  
2. Fill **Privacy practices** using your hosted `privacy.html` URL.  
3. Declare **permissions** truthfully (same as `manifest.json`: `storage`, `tabs`, `host_permissions` for `<all_urls>`).  
4. Add screenshots, icon, descriptions.  
5. **Submit for review.** Review time varies (often days).

## 5. After approval

- Copy the **Chrome Web Store listing URL** and add it to your resume and portfolio.  
- Example resume line: *“Published PhishSentry — Chrome extension (MV3) for phishing awareness; [link].”*

## 6. Updates

- Bump `"version"` in `manifest.json` (e.g. `1.0.1`).  
- Rebuild icons if needed, re-zip, upload new package in the dashboard.
