const statusBadge = document.getElementById("statusBadge");
const scanState = document.getElementById("scanState");
const scoreValue = document.getElementById("scoreValue");
const progressFill = document.getElementById("progressFill");
const urlText = document.getElementById("urlText");
const unsafeReasonsList = document.getElementById("unsafeReasonsList");
const safeReasonsList = document.getElementById("safeReasonsList");
const historyList = document.getElementById("historyList");
const openDashboardButton = document.getElementById("openDashboard");
const protectionToggle = document.getElementById("protectionToggle");
const uniqueSignalsList = document.getElementById("uniqueSignalsList");

let currentTabId = null;

initPopup().catch((error) => {
  scanState.textContent = `Error: ${error.message}`;
});

async function initPopup() {
  scanState.classList.add("loading-dot");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab?.id ?? null;

  const settingsResponse = await sendRuntimeMessage({ type: "GET_SETTINGS" });
  const settings = settingsResponse?.settings || { enabled: true };
  protectionToggle.checked = Boolean(settings.enabled);

  const analysisResponse = await sendRuntimeMessage({
    type: "GET_TAB_ANALYSIS",
    tabId: currentTabId,
    url: tab?.url || ""
  });

  updateAnalysis(analysisResponse?.result);
  await renderHistory();

  protectionToggle.addEventListener("change", async (event) => {
    const enabled = Boolean(event.target.checked);
    await sendRuntimeMessage({ type: "TOGGLE_PROTECTION", enabled });
    scanState.textContent = enabled ? "Protection enabled" : "Protection disabled";

    if (currentTabId != null) {
      chrome.tabs.sendMessage(currentTabId, { type: "TRIGGER_SCAN" }, () => {
        void chrome.runtime.lastError;
      });
    }
  });

  openDashboardButton.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "ANALYSIS_UPDATE") {
    if (message.tabId == null || currentTabId == null || message.tabId === currentTabId) {
      updateAnalysis(message.analysis);
    }
    renderHistory().catch(() => {});
  }

  if (message?.type === "HISTORY_UPDATED") {
    renderHistory().catch(() => {});
  }
});

function updateAnalysis(analysis) {
  if (!analysis) {
    scanState.classList.remove("loading-dot");
    scanState.textContent = "No analysis available";
    statusBadge.textContent = "Unknown";
    statusBadge.className = "badge disabled";
    scoreValue.textContent = "0%";
    progressFill.style.width = "0%";
    urlText.textContent = "Open a website to start scanning.";
    unsafeReasonsList.innerHTML = "<li>No signals yet.</li>";
    safeReasonsList.innerHTML = "<li>No safety signals yet.</li>";
    uniqueSignalsList.innerHTML = "<li class='signal-item'>No intelligence signals yet.</li>";
    return;
  }

  const label = analysis.label || "safe";
  const badgeLabel = label[0].toUpperCase() + label.slice(1);

  statusBadge.textContent = badgeLabel;
  statusBadge.className = `badge ${label}`;
  scoreValue.textContent = `${analysis.score}%`;
  progressFill.style.width = `${analysis.score}%`;
  urlText.textContent = analysis.url;

  scanState.classList.remove("loading-dot");
  scanState.textContent = label === "disabled" ? "Protection disabled" : "Live protection active";

  unsafeReasonsList.innerHTML = "";
  (analysis.unsafeReasons || analysis.reasons || []).forEach((reason) => {
    const item = document.createElement("li");
    item.textContent = reason;
    unsafeReasonsList.appendChild(item);
  });

  safeReasonsList.innerHTML = "";
  (analysis.safeReasons || analysis?.trust?.notes || []).forEach((reason) => {
    const item = document.createElement("li");
    item.textContent = reason;
    safeReasonsList.appendChild(item);
  });

  renderUniqueSignals(analysis.uniqueSignals);
}

async function renderHistory() {
  const response = await sendRuntimeMessage({ type: "GET_HISTORY" });
  const history = response?.history || [];
  historyList.innerHTML = "";

  if (history.length === 0) {
    const empty = document.createElement("li");
    empty.className = "history-item";
    empty.textContent = "No scans yet.";
    historyList.appendChild(empty);
    return;
  }

  history.slice(0, 6).forEach((entry) => {
    const row = document.createElement("li");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-top">
        <strong>${entry.score}% risk</strong>
        <span class="tiny-badge ${entry.label}">${entry.label}</span>
      </div>
      <div class="history-url">${entry.hostname || entry.url}</div>
    `;
    historyList.appendChild(row);
  });
}

function sendRuntimeMessage(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (response) => {
      resolve(response);
    });
  });
}

function renderUniqueSignals(signals) {
  uniqueSignalsList.innerHTML = "";
  if (!signals) {
    uniqueSignalsList.innerHTML = "<li class='signal-item'>No advanced signals available.</li>";
    return;
  }

  const cards = [
    {
      label: "Brand Mimic Detector",
      active: signals.brandMimic?.found,
      detail: signals.brandMimic?.detail || "No lookalike brand impersonation detected."
    },
    {
      label: "Credential Trap Monitor",
      active: signals.credentialTrap?.found,
      detail: signals.credentialTrap?.detail || "No credential-harvesting form pattern observed."
    },
    {
      label: "Sensitive Leak Guard",
      active: signals.sensitiveLeak?.found,
      detail: signals.sensitiveLeak?.found
        ? `Sensitive params detected: ${(signals.sensitiveLeak.keys || []).slice(0, 3).join(", ")}`
        : "No sensitive data found in URL parameters."
    }
  ];

  for (const card of cards) {
    const li = document.createElement("li");
    li.className = `signal-item ${card.active ? "active" : ""}`;
    li.textContent = `${card.label}: ${card.detail}`;
    uniqueSignalsList.appendChild(li);
  }
}
