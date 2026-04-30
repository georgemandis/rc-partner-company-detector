const COMPANIES_URL = "https://www.recurse.com/companies";
const ALARM_NAME = "refresh-companies";

const ICONS_DOWN = {
  16: "icons/octo-down-16.png",
  32: "icons/octo-down-32.png",
  48: "icons/octo-down-48.png",
  128: "icons/octo-down-128.png",
};

const ICONS_UP = {
  16: "icons/octo-up-16.png",
  32: "icons/octo-up-32.png",
  48: "icons/octo-up-48.png",
  128: "icons/octo-up-128.png",
};

const STORAGE_KEYS = {
  domainMap: "rc_domain_map",
  companyCount: "rc_company_count",
  lastRefresh: "rc_last_refresh",
  lastError: "rc_last_error",
  lastErrorType: "rc_last_error_type", // "auth", "parse", "network"
};

// In-memory cache (lost on service worker termination, re-populated from storage)
let domainMapCache = null;

// Decode HTML entities (&quot; &amp; &lt; &gt; &#39;)
function decodeHtmlEntities(str) {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/");
}

// Extract hostname from URL, strip www.
function normalizeHostname(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname.startsWith("www.") ? hostname.slice(4) : hostname;
  } catch {
    return null;
  }
}

// Store an error with type classification
async function storeError(message, type) {
  await chrome.storage.local.set({
    [STORAGE_KEYS.lastError]: message,
    [STORAGE_KEYS.lastErrorType]: type,
  });
  console.error("RC Partner Extension:", message);
}

// Fetch HTML via content script on recurse.com (Safari compatibility)
// Safari blocks cross-site cookies in background scripts, so we inject
// a content script into recurse.com where cookies are first-party.
async function fetchViaContentScript() {
  try {
    // Find an existing recurse.com tab, or create one
    const tabs = await chrome.tabs.query({ url: "https://www.recurse.com/*" });
    let tabId;
    let createdTab = false;

    if (tabs.length > 0) {
      tabId = tabs[0].id;
    } else {
      const tab = await chrome.tabs.create({
        url: "https://www.recurse.com/companies",
        active: false,
      });
      tabId = tab.id;
      createdTab = true;
      // Wait for the tab to finish loading
      await new Promise((resolve) => {
        const listener = (id, info) => {
          if (id === tabId && info.status === "complete") {
            chrome.tabs.onUpdated.removeListener(listener);
            resolve();
          }
        };
        chrome.tabs.onUpdated.addListener(listener);
      });
    }

    // Inject a script that fetches the page and returns the HTML
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: async (url) => {
        try {
          const res = await fetch(url, { credentials: "include" });
          if (!res.ok) return { error: `HTTP ${res.status}` };
          if (res.url && res.url.includes("/login")) return { error: "auth" };
          return { html: await res.text() };
        } catch (e) {
          return { error: e.message };
        }
      },
      args: [COMPANIES_URL],
    });

    if (createdTab) {
      chrome.tabs.remove(tabId).catch(() => {});
    }

    if (results && results[0] && results[0].result) {
      return results[0].result;
    }
    return { error: "No result from content script" };
  } catch (e) {
    return { error: e.message };
  }
}

// Fetch and parse company data from recurse.com/companies
async function fetchCompanies() {
  try {
    // First try direct fetch (works in Chrome)
    let response = await fetch(COMPANIES_URL, {
      credentials: "include",
      redirect: "follow",
    });

    let html;
    let isLoginRedirect = response.url && response.url.includes("/login");

    if (isLoginRedirect) {
      // May be Safari blocking cookies — try via content script
      const result = await fetchViaContentScript();
      if (result.error === "auth") {
        await storeError("Not logged in to recurse.com", "auth");
        chrome.action.setBadgeText({ text: "!" });
        chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });
        return false;
      }
      if (result.error) {
        throw new Error(result.error);
      }
      html = result.html;
    } else {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      html = await response.text();
    }

    const match = html.match(/data-react-props="([^"]*)"/);

    if (!match) {
      await storeError(
        "Data format may have changed — please update the extension",
        "parse"
      );
      return false;
    }

    const json = decodeHtmlEntities(match[1]);
    const data = JSON.parse(json);
    const companies = data.companies;

    if (!Array.isArray(companies)) {
      await storeError(
        "Data format may have changed — companies array not found",
        "parse"
      );
      return false;
    }

    // Build domain-to-company map
    const domainMap = {};
    for (const company of companies) {
      if (!company.url) continue;
      const hostname = normalizeHostname(company.url);
      if (!hostname) continue;

      domainMap[hostname] = {
        name: company.name,
        slug: company.slug,
        logo_url: company.logo_url,
        pitch: company.pitch,
        url: company.url,
        jobs_url: company.jobs_url || null,
        categories: (company.categories || []).map((cat) =>
          typeof cat === "string" ? cat : cat.name
        ),
        currently_hiring: company.currently_hiring || false,
        alumni: (company.alumni || []).map((a) => ({
          name: a.name,
          image_path: a.image_path,
        })),
        interview_notes: (company.interview_notes || []).map((n) => ({
          text: n.text,
          created_at: n.created_at,
          author_name: n.author ? n.author.name : null,
        })),
      };
    }

    domainMapCache = domainMap;

    await chrome.storage.local.set({
      [STORAGE_KEYS.domainMap]: domainMap,
      [STORAGE_KEYS.companyCount]: companies.length,
      [STORAGE_KEYS.lastRefresh]: Date.now(),
      [STORAGE_KEYS.lastError]: null,
      [STORAGE_KEYS.lastErrorType]: null,
    });

    // Clear any error badge from previous auth failures
    chrome.action.setBadgeText({ text: "" });

    console.log(`RC Partner Extension: cached ${Object.keys(domainMap).length} company domains from ${companies.length} companies`);
    return true;
  } catch (err) {
    await storeError(`Fetch failed: ${err.message}`, "network");
    return false;
  }
}

// Get domain map from cache or storage
async function getDomainMap() {
  if (domainMapCache) return domainMapCache;

  const result = await chrome.storage.local.get(STORAGE_KEYS.domainMap);
  domainMapCache = result[STORAGE_KEYS.domainMap] || null;
  return domainMapCache;
}

// Look up a URL in the domain map (exact match, then suffix match)
async function lookupCompany(url) {
  const domainMap = await getDomainMap();
  if (!domainMap) return null;

  const hostname = normalizeHostname(url);
  if (!hostname) return null;

  // Exact match
  if (domainMap[hostname]) return domainMap[hostname];

  // Suffix match for subdomains (e.g., docs.astral.sh -> astral.sh)
  for (const domain of Object.keys(domainMap)) {
    if (hostname.endsWith("." + domain)) {
      return domainMap[domain];
    }
  }

  return null;
}

// Install/update handler
chrome.runtime.onInstalled.addListener(() => {
  fetchCompanies();
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 24 * 60 });
});

// Browser startup handler — ensure alarm exists (defensive)
chrome.runtime.onStartup.addListener(async () => {
  const alarm = await chrome.alarms.get(ALARM_NAME);
  if (!alarm) {
    chrome.alarms.create(ALARM_NAME, { periodInMinutes: 24 * 60 });
  }
});

// Alarm handler for daily refresh
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    fetchCompanies();
  }
});

// URLs we should skip entirely
function isSkippableUrl(url) {
  return !url || /^(chrome|chrome-extension|about|file|data|view-source):/.test(url);
}

// Check a tab and update badge + inject content script
async function checkTab(tabId, url) {
  if (isSkippableUrl(url)) {
    chrome.action.setBadgeText({ tabId, text: "" });
    return;
  }

  // If domain map is empty, try to fetch it
  const domainMap = await getDomainMap();
  if (!domainMap) {
    fetchCompanies();
    return;
  }

  const company = await lookupCompany(url);

  if (company) {
    // Swap to arms-up octopus and set RC badge
    chrome.action.setIcon({ tabId, path: ICONS_UP });
    chrome.action.setBadgeText({ tabId, text: "RC" });
    chrome.action.setBadgeBackgroundColor({ tabId, color: "#78c06e" });

    // Inject content script
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
    } catch (err) {
      // Injection can fail on restricted pages — that's fine
      console.log("RC Partner Extension: could not inject content script:", err.message);
    }

    // Send company data to content script
    try {
      await chrome.tabs.sendMessage(tabId, {
        type: "RC_PARTNER_COMPANY",
        company,
      });
    } catch {
      // Content script may not be ready yet — it will query us as fallback
    }
  } else {
    // Swap back to arms-down octopus, clear badge
    chrome.action.setIcon({ tabId, path: ICONS_DOWN });
    chrome.action.setBadgeText({ tabId, text: "" });
  }
}

// Listen for tab navigation completing
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    checkTab(tabId, tab.url);
  }
});

// Listen for tab switches
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url) {
      checkTab(activeInfo.tabId, tab.url);
    }
  } catch {
    // Tab may have been closed
  }
});

// Handle messages from content script (fallback query)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "RC_CHECK_PARTNER" && sender.tab) {
    lookupCompany(sender.tab.url).then((company) => {
      sendResponse({ type: "RC_PARTNER_COMPANY", company });
    });
    return true; // async sendResponse
  }

  if (message.type === "RC_REFRESH_COMPANIES") {
    fetchCompanies().then((success) => {
      sendResponse({ success });
    });
    return true;
  }
});
