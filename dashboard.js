const statsGrid = document.getElementById("statsGrid");
const historyTable = document.getElementById("historyTable");
const refreshBtn = document.getElementById("refreshBtn");
const clearBtn = document.getElementById("clearBtn");

refreshBtn.addEventListener("click", renderDashboard);
clearBtn.addEventListener("click", async () => {
  await sendRuntimeMessage({ type: "CLEAR_HISTORY" });
  await renderDashboard();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "ANALYSIS_UPDATE" || message?.type === "HISTORY_UPDATED") {
    renderDashboard().catch(() => {});
  }
});

renderDashboard().catch((error) => {
  historyTable.innerHTML = `<div class="empty">Error loading dashboard: ${error.message}</div>`;
});

async function renderDashboard() {
  const response = await sendRuntimeMessage({ type: "GET_HISTORY" });
  const history = response?.history || [];

  const safeCount = history.filter((item) => item.label === "safe").length;
  const suspiciousCount = history.filter((item) => item.label === "suspicious").length;
  const dangerousCount = history.filter((item) => item.label === "dangerous").length;
  const avgScore =
    history.length === 0
      ? 0
      : Math.round(history.reduce((sum, item) => sum + (item.score || 0), 0) / history.length);

  statsGrid.innerHTML = `
    <article class="stat"><div class="label">Total Scans</div><div class="value">${history.length}</div></article>
    <article class="stat"><div class="label">Average Risk</div><div class="value">${avgScore}%</div></article>
    <article class="stat"><div class="label">Suspicious</div><div class="value">${suspiciousCount}</div></article>
    <article class="stat"><div class="label">Dangerous</div><div class="value">${dangerousCount}</div></article>
    <article class="stat"><div class="label">Safe</div><div class="value">${safeCount}</div></article>
  `;

  if (history.length === 0) {
    historyTable.innerHTML = `<div class="empty">No scans available yet. Visit websites to generate data.</div>`;
    return;
  }

  const rows = history
    .map((entry) => {
      const date = new Date(entry.timestamp).toLocaleString();
      return `
        <tr>
          <td title="${entry.url}">${entry.hostname || entry.url}</td>
          <td>${entry.score}%</td>
          <td><span class="status-pill ${entry.label}">${entry.label}</span></td>
          <td>${formatUniqueSignals(entry)}</td>
          <td>${(entry.reasons || []).slice(0, 2).join("; ")}</td>
          <td>${date}</td>
        </tr>
      `;
    })
    .join("");

  historyTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>URL</th>
          <th>Risk</th>
          <th>Status</th>
          <th>Unique Intel</th>
          <th>Reasons</th>
          <th>Scanned At</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function sendRuntimeMessage(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (response) => {
      resolve(response);
    });
  });
}

function formatUniqueSignals(entry) {
  const signals = [];
  if (entry?.uniqueSignals?.brandMimic?.found) signals.push("Brand Mimic");
  if (entry?.uniqueSignals?.credentialTrap?.found) signals.push("Credential Trap");
  if (entry?.uniqueSignals?.sensitiveLeak?.found) signals.push("Sensitive Leak");
  return signals.length ? signals.join(", ") : "None";
}
