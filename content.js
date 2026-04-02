const OVERLAY_ID = "phishsentry-warning-overlay";
let lastAnalyzedUrl = "";

function initPhishSentryContent() {
  requestScan();
  registerSpaListeners();
}

function registerSpaListeners() {
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  history.pushState = function (...args) {
    originalPushState.apply(this, args);
    requestScan();
  };

  history.replaceState = function (...args) {
    originalReplaceState.apply(this, args);
    requestScan();
  };

  window.addEventListener("popstate", requestScan);
  window.addEventListener("hashchange", requestScan);
}

function requestScan() {
  const currentUrl = window.location.href;
  if (currentUrl === lastAnalyzedUrl) {
    return;
  }
  lastAnalyzedUrl = currentUrl;
  const pageSignals = collectPageSignals();

  chrome.runtime.sendMessage(
    {
      type: "ANALYZE_URL_FROM_CONTENT",
      url: currentUrl,
      pageSignals
    },
    (_response) => {
      // Response is handled by background + runtime messages.
      void chrome.runtime.lastError;
    }
  );
}

function collectPageSignals() {
  const forms = Array.from(document.forms || []);
  const passwordInputs = document.querySelectorAll('input[type="password"]').length;
  const visiblePasswordInputs = Array.from(document.querySelectorAll('input[type="password"]')).filter(
    (el) => isElementVisible(el)
  ).length;
  const hiddenIframes = Array.from(document.querySelectorAll("iframe")).filter(
    (iframe) => !isElementVisible(iframe)
  ).length;
  const externalFormPosts = forms.filter((form) => {
    const method = (form.getAttribute("method") || "get").toLowerCase();
    if (method !== "post") return false;
    const action = (form.getAttribute("action") || "").trim();
    if (!action) return false;
    try {
      const actionUrl = new URL(action, window.location.href);
      return actionUrl.origin !== window.location.origin;
    } catch (_error) {
      return false;
    }
  }).length;

  return {
    pageTitle: (document.title || "").slice(0, 140),
    formCount: forms.length,
    passwordInputs,
    visiblePasswordInputs,
    externalFormPosts,
    hiddenIframes
  };
}

function isElementVisible(element) {
  const style = window.getComputedStyle(element);
  return (
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.opacity !== "0" &&
    element.offsetWidth > 0 &&
    element.offsetHeight > 0
  );
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SHOW_WARNING" && message.analysis) {
    renderDangerOverlay(message.analysis);
    sendResponse({ ok: true });
  } else if (message?.type === "HIDE_WARNING") {
    removeDangerOverlay();
    sendResponse({ ok: true });
  } else if (message?.type === "TRIGGER_SCAN") {
    requestScan();
    sendResponse({ ok: true });
  }
});

function renderDangerOverlay(analysis) {
  if (document.getElementById(OVERLAY_ID)) return;

  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.style.cssText = [
    "position:fixed",
    "inset:0",
    "z-index:2147483647",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "background:radial-gradient(circle at top, rgba(239,68,68,0.28), rgba(11,15,26,0.95))",
    "backdrop-filter: blur(10px)",
    "font-family: Inter, Segoe UI, Roboto, Arial, sans-serif",
    "animation: phishFadeIn 0.25s ease"
  ].join(";");

  const card = document.createElement("div");
  card.style.cssText = [
    "width:min(700px, 92vw)",
    "border-radius:22px",
    "padding:28px",
    "background:linear-gradient(145deg, rgba(19,30,49,0.96), rgba(12,18,31,0.95))",
    "border:1px solid rgba(239,68,68,0.35)",
    "box-shadow:0 20px 60px rgba(0,0,0,0.5)",
    "color:#f9fafb"
  ].join(";");

  card.innerHTML = `
    <div style="display:flex; gap:12px; align-items:center; margin-bottom:12px;">
      <div style="width:42px;height:42px;border-radius:12px;background:rgba(239,68,68,0.2);display:grid;place-items:center;font-size:20px;">⚠️</div>
      <div>
        <div style="font-size:20px;font-weight:700;letter-spacing:0.2px;">Potential Phishing Site Detected</div>
        <div style="font-size:13px;color:#d1d5db;">PhishSentry blocked this page for your safety.</div>
      </div>
    </div>
    <div style="margin:16px 0;padding:12px;border-radius:12px;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.3);">
      <div style="font-size:14px;color:#fee2e2;">Risk score: <strong>${analysis.score}%</strong> (${analysis.label.toUpperCase()})</div>
      <div style="font-size:12px;color:#fecaca; margin-top:4px; word-break:break-all;">${analysis.url}</div>
    </div>
    <div style="margin:12px 0;">
      <div style="font-size:14px;font-weight:600;margin-bottom:8px;">Why this looks unsafe:</div>
      <ul style="margin:0;padding-left:18px;color:#e5e7eb;font-size:13px;line-height:1.5;">
        ${analysis.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}
      </ul>
    </div>
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px;">
      <button id="phishsentry-go-back" style="cursor:pointer;border:none;padding:10px 14px;border-radius:10px;background:#111827;color:#f9fafb;font-weight:600;">Go Back</button>
      <button id="phishsentry-proceed" style="cursor:pointer;border:none;padding:10px 14px;border-radius:10px;background:#ef4444;color:white;font-weight:700;">Proceed Anyway</button>
    </div>
  `;

  overlay.appendChild(card);
  injectKeyframes();
  document.documentElement.appendChild(overlay);

  const goBackButton = card.querySelector("#phishsentry-go-back");
  const proceedButton = card.querySelector("#phishsentry-proceed");

  goBackButton?.addEventListener("click", () => {
    if (document.referrer) {
      history.back();
    } else {
      window.location.href = "about:blank";
    }
  });

  proceedButton?.addEventListener("click", () => {
    chrome.runtime.sendMessage(
      {
        type: "PROCEED_ANYWAY",
        origin: window.location.origin
      },
      () => {
        removeDangerOverlay();
      }
    );
  });
}

function removeDangerOverlay() {
  const element = document.getElementById(OVERLAY_ID);
  if (element) {
    element.remove();
  }
}

function injectKeyframes() {
  if (document.getElementById("phishsentry-animations")) return;
  const style = document.createElement("style");
  style.id = "phishsentry-animations";
  style.textContent = `
    @keyframes phishFadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `;
  document.documentElement.appendChild(style);
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

initPhishSentryContent();
