const STORAGE_KEYS = {
  domainMap: "rc_domain_map",
  companyCount: "rc_company_count",
  lastRefresh: "rc_last_refresh",
  lastError: "rc_last_error",
  lastErrorType: "rc_last_error_type",
};

const trackingCountEl = document.getElementById("trackingCount");
const lastRefreshEl = document.getElementById("lastRefresh");
const matchEl = document.getElementById("match");
const matchNameEl = document.getElementById("matchName");
const errorEl = document.getElementById("error");
const errorMessageEl = document.getElementById("errorMessage");
const refreshBtn = document.getElementById("refreshBtn");

function normalizeHostname(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname.startsWith("www.") ? hostname.slice(4) : hostname;
  } catch {
    return null;
  }
}

function formatTime(timestamp) {
  if (!timestamp) return "Never";
  const date = new Date(timestamp);
  return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

async function init() {
  const data = await chrome.storage.local.get(Object.values(STORAGE_KEYS));

  const count = data[STORAGE_KEYS.companyCount];
  const lastRefresh = data[STORAGE_KEYS.lastRefresh];
  const lastError = data[STORAGE_KEYS.lastError];
  const lastErrorType = data[STORAGE_KEYS.lastErrorType];

  // Show tracking count
  if (count) {
    trackingCountEl.textContent = `Tracking ${count} partner companies`;
  } else {
    trackingCountEl.textContent = "Not yet synced";
  }

  // Show last refresh time
  lastRefreshEl.textContent = lastRefresh
    ? `Last updated: ${formatTime(lastRefresh)}`
    : "";

  // Show error states from spec:
  // 1. "Not yet synced — please log into recurse.com" (no data, auth error or never fetched)
  // 2. "Last sync failed — using cached data from [date]" (fetch failed, cache exists)
  // 3. "Data format may have changed — please update the extension" (parse error)
  if (lastError) {
    errorEl.style.display = "block";
    if (lastErrorType === "auth") {
      errorMessageEl.textContent = "Not logged in — please log into recurse.com and refresh";
    } else if (lastErrorType === "parse") {
      errorMessageEl.textContent = lastError;
    } else if (lastRefresh && count) {
      errorMessageEl.textContent = `Last sync failed — using cached data from ${formatTime(lastRefresh)}`;
    } else {
      errorMessageEl.textContent = "Not yet synced — please log into recurse.com and refresh";
    }
  } else if (!count && !lastRefresh) {
    errorEl.style.display = "block";
    errorMessageEl.textContent = "Not yet synced — please log into recurse.com and refresh";
  }

  // Check if current tab is a partner site
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url) {
    const domainMap = data[STORAGE_KEYS.domainMap];
    if (domainMap) {
      const hostname = normalizeHostname(tab.url);
      if (hostname) {
        let company = domainMap[hostname];
        if (!company) {
          for (const domain of Object.keys(domainMap)) {
            if (hostname.endsWith("." + domain)) {
              company = domainMap[domain];
              break;
            }
          }
        }
        if (company) {
          matchEl.style.display = "flex";
          matchNameEl.textContent = company.name;
        }
      }
    }
  }
}

refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Refreshing...";

  chrome.runtime.sendMessage({ type: "RC_REFRESH_COMPANIES" }, async (response) => {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh Now";

    // Re-init to show updated data
    errorEl.style.display = "none";
    await init();
  });
});

init();
