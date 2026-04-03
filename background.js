const HISTORY_LIMIT = 150;
const THRESHOLDS = {
  safe: 28,
  suspicious: 55
};

const DEFAULT_SETTINGS = {
  enabled: true
};

const bypassedOriginsByTab = new Map();
const latestAnalysisByTab = new Map();
const SUSPICIOUS_TLDS = new Set([
  "zip",
  "tk",
  "xyz",
  "top",
  "gq",
  "work",
  "support",
  "click",
  "country",
  "stream",
  "download",
  "racing",
  "fit",
  "rest"
]);
const BRAND_TARGETS = [
  "google",
  "microsoft",
  "apple",
  "amazon",
  "paypal",
  "netflix",
  "bank",
  "instagram",
  "facebook",
  "whatsapp",
  "telegram",
  "steam",
  "binance",
  "coinbase"
];
const TRUSTED_ALLOWLIST = [
  "google.com",
  "microsoft.com",
  "apple.com",
  "amazon.com",
  "paypal.com",
  "github.com",
  "wikipedia.org",
  "mozilla.org",
  "linkedin.com",
  "youtube.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "reddit.com",
  "cloudflare.com",
  "amazon.in",
  "flipkart.com",
  "walmart.com",
  "ebay.com",
  "nytimes.com",
  "bbc.com",
  "cnn.com",
  "stackoverflow.com",
  "openai.com",
  "chatgpt.com",
  "canva.com",
  "adobe.com",
  "notion.so",
  "dropbox.com",
  "zoom.us",
  "spotify.com",
  "netflix.com",
  "hotstar.com",
  "mydeister.com"
];
const POPULAR_SAFE_DOMAINS = new Set([
  "google.com",
  "youtube.com",
  "amazon.com",
  "amazon.in",
  "facebook.com",
  "instagram.com",
  "whatsapp.com",
  "x.com",
  "twitter.com",
  "reddit.com",
  "wikipedia.org",
  "microsoft.com",
  "apple.com",
  "linkedin.com",
  "github.com",
  "stackoverflow.com",
  "netflix.com",
  "spotify.com",
  "adobe.com",
  "paypal.com",
  "openai.com",
  "chatgpt.com",
  "cloudflare.com",
  "zoom.us",
  "dropbox.com",
  "canva.com",
  "bbc.com",
  "nytimes.com",
  "walmart.com",
  "ebay.com",
  "mydeister.com"
]);

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get("settings");
  if (!settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab?.url) {
    await analyzeTabAndNotify(tabId, tab.url);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  if (tab?.url) {
    await analyzeTabAndNotify(tabId, tab.url);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  latestAnalysisByTab.delete(tabId);
  bypassedOriginsByTab.delete(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((response) => sendResponse(response))
    .catch((error) => {
      sendResponse({ ok: false, error: error?.message || "Unknown error" });
    });

  return true;
});

async function handleMessage(message, sender) {
  switch (message?.type) {
    case "ANALYZE_URL_FROM_CONTENT": {
      const tabId = sender?.tab?.id;
      const result = await analyzeTabAndNotify(tabId, message.url, message.pageSignals || null);
      return { ok: true, result };
    }
    case "GET_TAB_ANALYSIS": {
      const { tabId, url } = message;
      let result = tabId != null ? latestAnalysisByTab.get(tabId) : null;

      if (!result && url) {
        result = await analyzeUrl(url);
      }

      return { ok: true, result };
    }
    case "GET_HISTORY": {
      const history = await getHistory();
      return { ok: true, history };
    }
    case "CLEAR_HISTORY": {
      await chrome.storage.local.set({ history: [] });
      await safeBroadcast({ type: "HISTORY_UPDATED" });
      return { ok: true };
    }
    case "GET_SETTINGS": {
      const settings = await getSettings();
      return { ok: true, settings };
    }
    case "TOGGLE_PROTECTION": {
      const enabled = Boolean(message.enabled);
      const settings = { enabled };
      await chrome.storage.local.set({ settings });
      await safeBroadcast({ type: "SETTINGS_UPDATED", settings });
      return { ok: true, settings };
    }
    case "PROCEED_ANYWAY": {
      const tabId = sender?.tab?.id;
      if (tabId == null || !message.origin) {
        return { ok: false, error: "Missing tab or origin" };
      }

      const currentBypassed = bypassedOriginsByTab.get(tabId) || new Set();
      currentBypassed.add(message.origin);
      bypassedOriginsByTab.set(tabId, currentBypassed);

      await safeSendMessageToTab(tabId, { type: "HIDE_WARNING" });
      return { ok: true };
    }
    default:
      return { ok: false, error: "Unknown message type" };
  }
}

async function analyzeTabAndNotify(tabId, url, pageSignals = null) {
  if (!isHttpUrl(url)) {
    return null;
  }

  const settings = await getSettings();
  const analysis = await analyzeUrl(url, settings.enabled, pageSignals);
  const origin = safeGetOrigin(url);

  if (tabId != null) {
    latestAnalysisByTab.set(tabId, analysis);
  }

  await saveAnalysis(analysis);
  await safeBroadcast({ type: "ANALYSIS_UPDATE", analysis, tabId });

  if (tabId != null && settings.enabled) {
    const isBypassed = bypassedOriginsByTab.get(tabId)?.has(origin);
    if (analysis.label === "dangerous" && !isBypassed) {
      await safeSendMessageToTab(tabId, {
        type: "SHOW_WARNING",
        analysis
      });
    } else {
      await safeSendMessageToTab(tabId, { type: "HIDE_WARNING" });
    }
  } else if (tabId != null) {
    await safeSendMessageToTab(tabId, { type: "HIDE_WARNING" });
  }

  return analysis;
}

async function analyzeUrl(rawUrl, protectionEnabled = true, pageSignals = null) {
  const url = new URL(rawUrl);
  const host = url.hostname.toLowerCase();
  const hostnameNoWww = host.replace(/^www\./, "");
  const baseDomain = getBaseDomain(hostnameNoWww);
  const isPopularSafeDomain = POPULAR_SAFE_DOMAINS.has(baseDomain);
  const full = rawUrl.toLowerCase();
  const pathname = url.pathname.toLowerCase();
  const search = url.search.toLowerCase();
  const unsafeReasons = [];
  const safeReasons = [];
  const trustNotes = [];
  let score = 0;

  const length = rawUrl.length;
  const dotCount = (host.match(/\./g) || []).length;
  const hasAt = rawUrl.includes("@");
  const hasHyphen = host.includes("-");
  const usesHttps = url.protocol === "https:";
  const isIpHost = /^(\d{1,3}\.){3}\d{1,3}$/.test(host);
  const hasPunycode = host.includes("xn--");
  const hasSuspiciousWords = /(login|verify|update|secure|banking|signin|account|wallet|payment|invoice|reset|confirm)/i.test(
    full
  );
  const hasCredentialWords = /(password|otp|2fa|recover|unlock)/i.test(full);
  const tld = host.split(".").pop() || "";
  const suspiciousTld = SUSPICIOUS_TLDS.has(tld);
  const slashCount = (pathname.match(/\//g) || []).length;
  const percentEncodedCount = (full.match(/%[0-9a-f]{2}/gi) || []).length;
  const queryParamCount = search ? search.split("&").length : 0;
  const subdomainCount = Math.max(dotCount - 1, 0);
  const digitRatio = getDigitRatio(hostnameNoWww);
  const labelEntropy = estimateEntropy(hostnameNoWww.replaceAll(".", ""));
  const looksLikeShortener = /^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|buff\.ly)$/i.test(host);
  const fakeBrand = detectBrandImpersonation(hostnameNoWww);
  const encodedAtSign = /%40/i.test(full);
  const hasLongHexToken = /[a-f0-9]{24,}/i.test(full);
  const manySeparators = (hostnameNoWww.match(/[-_]/g) || []).length >= 2;
  const allowlisted = isAllowlistedHost(hostnameNoWww);
  const sensitiveLeak = detectSensitiveLeak(url, hostnameNoWww);
  const lookalike = detectLookalikeDomain(hostnameNoWww);
  const credentialTrap = detectCredentialTrap({
    usesHttps,
    pageSignals,
    hasSuspiciousWords,
    fakeBrand,
    allowlisted
  });

  if (allowlisted && usesHttps && !hasPunycode) {
    score -= 18;
    trustNotes.push("Domain appears on trusted allowlist");
    safeReasons.push("Domain appears on trusted allowlist");
  }

  if (length > 100) {
    score += 30;
    unsafeReasons.push("URL is unusually long");
  } else if (length > 75) {
    score += 20;
    unsafeReasons.push("URL length is higher than average");
  }

  if (hasAt) {
    score += 30;
    unsafeReasons.push("URL contains '@' which can hide true destination");
  }

  if (dotCount >= 4) {
    score += 26;
    unsafeReasons.push("Too many subdomains detected");
  } else if (dotCount >= 3 || subdomainCount >= 2) {
    score += 15;
    unsafeReasons.push("Multiple subdomains increase risk");
  }

  if (hasHyphen) {
    score += 12;
    unsafeReasons.push("Domain uses hyphen, common in spoofed sites");
  }

  if (!usesHttps) {
    score += 22;
    unsafeReasons.push("Site is not using HTTPS");
  } else {
    safeReasons.push("Uses secure HTTPS connection");
  }

  if (isIpHost) {
    score += 35;
    unsafeReasons.push("Domain is a raw IP address");
  }

  if (hasSuspiciousWords) {
    score += 18;
    unsafeReasons.push("Contains common phishing bait words");
  }

  if (hasCredentialWords) {
    score += 16;
    unsafeReasons.push("Requests credential-related actions");
  }

  if (suspiciousTld) {
    score += 16;
    unsafeReasons.push("Uses a high-risk top-level domain");
  }

  if (hasPunycode) {
    score += 24;
    unsafeReasons.push("Uses punycode domain (possible homograph attack)");
  }

  if (percentEncodedCount >= 3) {
    score += 14;
    unsafeReasons.push("URL uses heavy encoding to obfuscate content");
  }

  if (queryParamCount >= 6 || search.length > 90) {
    score += 10;
    unsafeReasons.push("Query string pattern looks unusually complex");
  }

  if (slashCount >= 5 || pathname.length > 80) {
    score += 8;
    unsafeReasons.push("Deep or unusually long path structure");
  }

  if (digitRatio > 0.35) {
    score += 10;
    unsafeReasons.push("Hostname contains excessive numeric characters");
  }

  if (labelEntropy > 3.8) {
    score += 13;
    unsafeReasons.push("Domain appears algorithmically generated");
  }

  if (looksLikeShortener) {
    score += 18;
    unsafeReasons.push("Shortened link hides final destination");
  }

  if (fakeBrand) {
    score += 28;
    unsafeReasons.push(`Possible brand impersonation of ${fakeBrand}`);
  }

  if (encodedAtSign) {
    score += 16;
    unsafeReasons.push("URL contains encoded '@' obfuscation");
  }

  if (hasLongHexToken) {
    score += 8;
    unsafeReasons.push("Contains long opaque token often used in phishing links");
  }

  if (manySeparators) {
    score += 8;
    unsafeReasons.push("Domain has excessive separators");
  }

  if (sensitiveLeak.found) {
    score += 20;
    unsafeReasons.push(`Sensitive data exposed in URL parameters: ${sensitiveLeak.keys.slice(0, 3).join(", ")}`);
  }

  if (lookalike.found) {
    score += 24;
    unsafeReasons.push(`Domain resembles ${lookalike.closestDomain} (${lookalike.distance} edit difference)`);
  }

  if (credentialTrap.found) {
    score += 26;
    unsafeReasons.push(credentialTrap.reason);
  }

  if (usesHttps && !suspiciousTld && !fakeBrand && !hasPunycode && allowlisted) {
    score -= 10;
  }

  const ruleScore = clamp(score, 0, 100);
  const mlScore = simulateMlScore({
    length,
    dotCount,
    hasAt,
    hasHyphen,
    usesHttps,
    isIpHost,
    hasSuspiciousWords,
    suspiciousTld,
    hasPunycode,
    subdomainCount,
    queryParamCount,
    digitRatio,
    labelEntropy,
    fakeBrand: Boolean(fakeBrand),
    percentEncodedCount,
    credentialTrap: credentialTrap.found,
    lookalike: lookalike.found,
    sensitiveLeak: sensitiveLeak.found
  });

  let finalScore = Math.round(clamp(ruleScore * 0.72 + mlScore * 0.28, 0, 100));
  const hasCriticalSignals =
    hasAt ||
    isIpHost ||
    hasPunycode ||
    Boolean(fakeBrand) ||
    lookalike.found ||
    sensitiveLeak.found ||
    credentialTrap.found;

  // Popular domains are aggressively trusted unless critical phishing indicators are present.
  if (isPopularSafeDomain && usesHttps && !suspiciousTld && !hasCriticalSignals) {
    finalScore = Math.min(finalScore, 12);
    trustNotes.unshift(`Popular trusted domain detected (${baseDomain})`);
    safeReasons.unshift(`Popular trusted domain detected (${baseDomain})`);
  } else if (allowlisted && usesHttps && !hasCriticalSignals) {
    finalScore = Math.min(finalScore, 18);
  }

  const label = protectionEnabled ? scoreToLabel(finalScore) : "disabled";

  if (!hasAt && !isIpHost && !hasPunycode && !suspiciousTld) {
    safeReasons.push("No critical phishing URL patterns detected");
  }
  if (!lookalike.found && !fakeBrand) {
    safeReasons.push("No brand impersonation pattern detected");
  }
  if (!credentialTrap.found) {
    safeReasons.push("No credential-trap behavior observed");
  }

  if (unsafeReasons.length === 0) {
    unsafeReasons.push("No suspicious URL patterns were detected");
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    url: rawUrl,
    hostname: host,
    score: finalScore,
    label,
    reasons: unsafeReasons,
    unsafeReasons,
    safeReasons,
    timestamp: Date.now(),
    features: {
      length,
      dotCount,
      subdomainCount,
      hasAt,
      hasHyphen,
      usesHttps,
      isIpHost,
      hasPunycode,
      suspiciousTld,
      queryParamCount
    },
    uniqueSignals: {
      brandMimic: {
        found: lookalike.found || Boolean(fakeBrand),
        suggestion: lookalike.closestDomain || (fakeBrand ? `${fakeBrand}.com` : ""),
        detail: lookalike.found
          ? `This domain is visually close to ${lookalike.closestDomain}`
          : fakeBrand
            ? `Potential brand spoofing pattern detected for ${fakeBrand}`
            : ""
      },
      credentialTrap: {
        found: credentialTrap.found,
        detail: credentialTrap.reason || ""
      },
      sensitiveLeak: {
        found: sensitiveLeak.found,
        keys: sensitiveLeak.keys
      }
    },
    model: {
      ruleScore,
      mlScore
    },
    trust: {
      baseDomain,
      allowlisted,
      popularSafe: isPopularSafeDomain,
      notes: trustNotes
    }
  };
}

function simulateMlScore(features) {
  let score = 0;
  score += normalize(features.length, 20, 160) * 20;
  score += normalize(features.dotCount, 1, 6) * 10;
  score += normalize(features.subdomainCount, 0, 4) * 14;
  score += normalize(features.queryParamCount, 0, 10) * 8;
  score += normalize(features.percentEncodedCount, 0, 6) * 8;
  score += normalize(features.digitRatio, 0.05, 0.5) * 10;
  score += normalize(features.labelEntropy, 2.6, 4.4) * 14;
  score += features.hasAt ? 26 : 0;
  score += features.hasHyphen ? 6 : 0;
  score += features.usesHttps ? 0 : 14;
  score += features.isIpHost ? 24 : 0;
  score += features.hasSuspiciousWords ? 12 : 0;
  score += features.suspiciousTld ? 10 : 0;
  score += features.hasPunycode ? 18 : 0;
  score += features.fakeBrand ? 24 : 0;
  score += features.credentialTrap ? 20 : 0;
  score += features.lookalike ? 14 : 0;
  score += features.sensitiveLeak ? 16 : 0;
  return clamp(Math.round(score), 0, 100);
}

async function saveAnalysis(item) {
  if (!item || !item.url) {
    return;
  }

  const history = await getHistory();

  const existingIndex = history.findIndex((entry) => entry.url === item.url);
  if (existingIndex >= 0) {
    history.splice(existingIndex, 1);
  }

  history.unshift(item);

  if (history.length > HISTORY_LIMIT) {
    history.length = HISTORY_LIMIT;
  }

  await chrome.storage.local.set({ history });
}

async function getHistory() {
  const { history = [] } = await chrome.storage.local.get("history");
  return history;
}

async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return {
    ...DEFAULT_SETTINGS,
    ...(settings || {})
  };
}

function scoreToLabel(score) {
  if (score >= THRESHOLDS.suspicious) return "dangerous";
  if (score >= THRESHOLDS.safe) return "suspicious";
  return "safe";
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalize(value, min, max) {
  if (max === min) return 0;
  return clamp((value - min) / (max - min), 0, 1);
}

function safeGetOrigin(value) {
  try {
    return new URL(value).origin;
  } catch (_error) {
    return "";
  }
}

function isHttpUrl(value) {
  if (!value) return false;
  return value.startsWith("http://") || value.startsWith("https://");
}

function getDigitRatio(value) {
  const lettersOrDigits = value.replace(/[^a-z0-9]/gi, "");
  if (!lettersOrDigits) return 0;
  const digits = (lettersOrDigits.match(/[0-9]/g) || []).length;
  return digits / lettersOrDigits.length;
}

function estimateEntropy(value) {
  if (!value) return 0;
  const counts = new Map();
  for (const ch of value) {
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  let entropy = 0;
  const len = value.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function detectBrandImpersonation(hostname) {
  for (const brand of BRAND_TARGETS) {
    const hasBrand = hostname.includes(brand);
    if (!hasBrand) continue;

    const exactTrusted = hostname === `${brand}.com` || hostname.endsWith(`.${brand}.com`);
    const mixedWithExtraTokens =
      hostname.includes(`${brand}-`) ||
      hostname.includes(`-${brand}`) ||
      hostname.includes(`${brand}secure`) ||
      hostname.includes(`secure${brand}`) ||
      hostname.includes(`${brand}verify`) ||
      hostname.includes(`${brand}login`) ||
      hostname.includes(`${brand}account`);

    if (!exactTrusted && mixedWithExtraTokens) {
      return brand;
    }
  }
  return "";
}

function isAllowlistedHost(hostname) {
  return TRUSTED_ALLOWLIST.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function getBaseDomain(hostname) {
  const parts = hostname.split(".").filter(Boolean);
  if (parts.length <= 2) return hostname;
  const secondLevelTlds = new Set(["co.uk", "org.uk", "gov.uk", "ac.in", "co.in", "com.au", "co.jp"]);
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  const lastThree = `${parts[parts.length - 3]}.${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (parts.length >= 3 && secondLevelTlds.has(lastTwo)) {
    return lastThree;
  }
  return lastTwo;
}

function detectSensitiveLeak(url, hostnameNoWww) {
  const allowlisted = isAllowlistedHost(hostnameNoWww);
  const sensitiveKeys = [];
  for (const [key, value] of url.searchParams.entries()) {
    const k = key.toLowerCase();
    const v = (value || "").toLowerCase();
    const keyLooksSensitive = /(password|pass|pwd|token|auth|session|secret|otp|2fa|email|phone|card|cvv|ssn|dob)/i.test(
      k
    );
    const valueLooksSensitive = /(bearer|eyj[a-z0-9_-]{10,}|[a-f0-9]{24,})/i.test(v);
    if (keyLooksSensitive) {
      sensitiveKeys.push(key);
    } else if (!allowlisted && valueLooksSensitive) {
      sensitiveKeys.push(key);
    }
  }
  return { found: sensitiveKeys.length > 0, keys: sensitiveKeys };
}

function detectLookalikeDomain(hostname) {
  const normalized = hostname.replace(/^www\./, "");
  const firstLabel = normalized.split(".")[0] || normalized;
  let closestDomain = "";
  let minDistance = Number.POSITIVE_INFINITY;

  for (const domain of TRUSTED_ALLOWLIST) {
    const trustedLabel = domain.split(".")[0];
    const distance = levenshtein(firstLabel, trustedLabel);
    if (distance < minDistance) {
      minDistance = distance;
      closestDomain = domain;
    }
  }

  const found = minDistance > 0 && minDistance <= 2 && !isAllowlistedHost(normalized);
  return {
    found,
    closestDomain: found ? closestDomain : "",
    distance: found ? minDistance : 0
  };
}

function detectCredentialTrap({ usesHttps, pageSignals, hasSuspiciousWords, fakeBrand, allowlisted }) {
  if (!pageSignals) return { found: false, reason: "" };

  const hasCredentialForm = pageSignals.passwordInputs > 0 || pageSignals.visiblePasswordInputs > 0;
  const hasExternalPost = pageSignals.externalFormPosts > 0;
  const hasHiddenIframes = pageSignals.hiddenIframes > 0;
  const riskyTitle = /(verify|login|account|secure|wallet|bank|reset)/i.test(pageSignals.pageTitle || "");

  if (hasCredentialForm && (!usesHttps || hasExternalPost)) {
    return {
      found: true,
      reason: "Credential form detected with insecure or external submission target"
    };
  }

  if (hasCredentialForm && (hasSuspiciousWords || fakeBrand || riskyTitle) && !allowlisted) {
    return {
      found: true,
      reason: "Login-style credential capture pattern detected on a non-trusted domain"
    };
  }

  if (hasHiddenIframes >= 2 && (hasCredentialForm || hasSuspiciousWords)) {
    return {
      found: true,
      reason: "Hidden iframe pattern suggests stealth form hijacking behavior"
    };
  }

  return { found: false, reason: "" };
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
    }
  }
  return matrix[a.length][b.length];
}

async function safeSendMessageToTab(tabId, payload) {
  try {
    await chrome.tabs.sendMessage(tabId, payload);
  } catch (_error) {
    // Ignore messaging failures for restricted pages.
  }
}

async function safeBroadcast(payload) {
  try {
    await chrome.runtime.sendMessage(payload);
  } catch (_error) {
    // Ignore if no listeners (e.g., popup closed).
  }
}
