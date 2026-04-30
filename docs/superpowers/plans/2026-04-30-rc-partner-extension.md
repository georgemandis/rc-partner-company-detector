# RC Partner Company Browser Extension - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome MV3 extension that shows a floating pill and badge icon when browsing a Recurse Center partner company's website.

**Architecture:** Background service worker fetches and caches the RC partner company list, matches tab URLs against company domains, and dynamically injects a content script that renders a Shadow DOM floating pill on matching pages.

**Tech Stack:** Chrome Extension Manifest V3, vanilla JavaScript, Chrome APIs (tabs, storage, alarms, scripting, action)

**Spec:** `docs/superpowers/specs/2026-04-30-rc-partner-extension-design.md`

---

## File Structure

```
manifest.json        - Extension manifest (MV3)
background.js        - Service worker: fetch, parse, cache, match, badge, inject
content.js           - Content script: Shadow DOM floating pill UI
popup.html           - Popup markup
popup.js             - Popup logic
popup.css            - Popup styling
icons/icon-16.png    - Extension icon 16x16
icons/icon-32.png    - Extension icon 32x32
icons/icon-48.png    - Extension icon 48x48
icons/icon-128.png   - Extension icon 128x128
```

---

### Task 1: Manifest and Icons

**Files:**
- Create: `manifest.json`
- Create: `icons/icon-16.png`, `icons/icon-32.png`, `icons/icon-48.png`, `icons/icon-128.png`

- [ ] **Step 1: Create manifest.json**

```json
{
  "manifest_version": 3,
  "name": "RC Partner Company Detector",
  "description": "Shows a badge when you're browsing a Recurse Center partner company's website",
  "version": "1.0.0",
  "icons": {
    "16": "icons/icon-16.png",
    "32": "icons/icon-32.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png"
  },
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png"
    },
    "default_title": "RC Partner Companies"
  },
  "background": {
    "service_worker": "background.js"
  },
  "permissions": [
    "tabs",
    "storage",
    "alarms",
    "scripting"
  ],
  "host_permissions": [
    "https://www.recurse.com/*",
    "https://*/*",
    "http://*/*"
  ]
}
```

Note: `https://*/*` and `http://*/*` are needed for `chrome.scripting.executeScript` to inject the content script on any matching page.

- [ ] **Step 2: Generate placeholder icons**

Use a simple green "RC" icon. Generate 4 sizes. Try ImageMagick first, fall back to a Node.js canvas script.

**Option A: ImageMagick (if available)**
```bash
mkdir -p icons
convert -size 128x128 xc:"#78c06e" -fill white -gravity center -pointsize 48 -annotate +0+0 "RC" icons/icon-128.png
convert icons/icon-128.png -resize 48x48 icons/icon-48.png
convert icons/icon-128.png -resize 32x32 icons/icon-32.png
convert icons/icon-128.png -resize 16x16 icons/icon-16.png
```

**Option B: Node.js with canvas (if ImageMagick unavailable)**
```bash
npm install canvas --no-save
```

Then run this script (save as `generate-icons.js`, delete after):

```javascript
const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

const sizes = [16, 32, 48, 128];
const dir = path.join(__dirname, "icons");
if (!fs.existsSync(dir)) fs.mkdirSync(dir);

for (const size of sizes) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");

  // Green background with rounded appearance
  ctx.fillStyle = "#78c06e";
  ctx.fillRect(0, 0, size, size);

  // White "RC" text
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${Math.floor(size * 0.4)}px sans-serif`;
  ctx.fillText("RC", size / 2, size / 2);

  const buf = canvas.toBuffer("image/png");
  fs.writeFileSync(path.join(dir, `icon-${size}.png`), buf);
}

console.log("Icons generated.");
```

```bash
node generate-icons.js
rm generate-icons.js
```

- [ ] **Step 3: Verify extension loads**

1. Open Chrome → `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" → select the project directory
4. Confirm: extension appears in toolbar with RC icon, no errors in the extension's service worker console

- [ ] **Step 4: Commit**

```bash
git add manifest.json icons/
git commit -m "feat: add manifest.json and placeholder icons"
```

---

### Task 2: Background Service Worker — Fetch and Parse

**Files:**
- Create: `background.js`

- [ ] **Step 1: Create background.js with fetch and parse logic**

```javascript
const COMPANIES_URL = "https://www.recurse.com/companies";
const ALARM_NAME = "refresh-companies";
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

// Fetch and parse company data from recurse.com/companies
async function fetchCompanies() {
  try {
    const response = await fetch(COMPANIES_URL, {
      credentials: "include",
      redirect: "follow",
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    // Detect login redirect: fetch follows 302 automatically,
    // so check if we ended up on a login page
    if (response.url && response.url.includes("/login")) {
      await storeError("Not logged in to recurse.com", "auth");
      return false;
    }

    const html = await response.text();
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
        categories: (company.categories || []).map((cat) =>
          typeof cat === "string" ? cat : cat.name
        ),
        currently_hiring: company.currently_hiring || false,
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
```

- [ ] **Step 2: Load extension and verify fetch works**

1. Reload the extension at `chrome://extensions`
2. Make sure you are logged into `recurse.com` in the same browser
3. Click "service worker" link on the extension card to open DevTools
4. Check console for: `RC Partner Extension: cached X company domains from Y companies`
5. In DevTools console, run: `chrome.storage.local.get(null, (d) => console.log(d))` to verify the domain map is stored

- [ ] **Step 3: Commit**

```bash
git add background.js
git commit -m "feat: add background service worker with company fetch and parse"
```

---

### Task 3: Background Service Worker — Tab Matching and Badge

**Files:**
- Modify: `background.js` (append to existing)

- [ ] **Step 1: Add tab matching and badge logic to background.js**

Append the following to the end of `background.js`:

```javascript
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
    // Set badge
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
```

- [ ] **Step 2: Create a minimal placeholder content.js**

Create `content.js` with just the fallback query so the extension doesn't error on injection:

```javascript
// Placeholder — full UI in next task
if (!window.__rcPartnerInjected) {
  window.__rcPartnerInjected = true;
  chrome.runtime.sendMessage({ type: "RC_CHECK_PARTNER" });
}
```

- [ ] **Step 3: Test badge behavior**

1. Reload the extension
2. Navigate to a known partner company site (e.g., `https://astral.sh`)
3. Verify: extension icon shows green "RC" badge
4. Navigate to a non-partner site (e.g., `https://google.com`)
5. Verify: badge disappears
6. Switch between tabs — badge should update per-tab

- [ ] **Step 4: Commit**

```bash
git add background.js content.js
git commit -m "feat: add tab matching, badge updates, and content script injection"
```

---

### Task 4: Content Script — Floating Pill UI

**Files:**
- Modify: `content.js` (replace placeholder with full implementation)

- [ ] **Step 1: Write the full content.js with Shadow DOM pill**

Replace the contents of `content.js`:

```javascript
(function () {
  // Prevent double-injection
  if (window.__rcPartnerInjected) return;
  window.__rcPartnerInjected = true;

  let pillHost = null;

  function createPill(company) {
    // Don't create duplicates
    if (pillHost) return;

    // Create host element
    pillHost = document.createElement("div");
    pillHost.id = "rc-partner-pill-host";
    const shadow = pillHost.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      :host {
        all: initial;
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 2147483647;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }

      .pill {
        background: #1a1a1a;
        border: 1px solid #333;
        border-radius: 24px;
        padding: 8px 14px;
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: all 0.2s ease;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        max-width: 280px;
        color: #e0e0e0;
        font-size: 13px;
        line-height: 1.4;
      }

      .pill:hover {
        border-color: #78c06e;
        box-shadow: 0 4px 16px rgba(120, 192, 110, 0.15);
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #78c06e;
        flex-shrink: 0;
      }

      .name {
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .close {
        background: none;
        border: none;
        color: #666;
        cursor: pointer;
        padding: 0 0 0 4px;
        font-size: 16px;
        line-height: 1;
        flex-shrink: 0;
      }

      .close:hover {
        color: #aaa;
      }

      .expanded {
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: #1a1a1a;
        border: 1px solid #333;
        border-radius: 12px;
        padding: 16px;
        width: 320px;
        max-height: 400px;
        overflow-y: auto;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
        color: #e0e0e0;
        font-size: 13px;
        line-height: 1.5;
      }

      .expanded-header {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
      }

      .expanded-logo {
        width: 36px;
        height: 36px;
        border-radius: 6px;
        object-fit: contain;
        background: #2a2a2a;
        flex-shrink: 0;
      }

      .expanded-name {
        font-size: 15px;
        font-weight: 600;
        color: #fff;
      }

      .expanded-close {
        margin-left: auto;
        background: none;
        border: none;
        color: #666;
        cursor: pointer;
        font-size: 18px;
        line-height: 1;
        padding: 0;
      }

      .expanded-close:hover {
        color: #aaa;
      }

      .pitch {
        color: #aaa;
        margin-bottom: 12px;
      }

      .tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-bottom: 12px;
      }

      .tag {
        background: #2a2a2a;
        color: #aaa;
        padding: 2px 8px;
        border-radius: 10px;
        font-size: 11px;
      }

      .hiring {
        background: rgba(120, 192, 110, 0.15);
        color: #78c06e;
        padding: 2px 8px;
        border-radius: 10px;
        font-size: 11px;
        font-weight: 500;
      }

      .rc-link {
        display: inline-block;
        margin-top: 4px;
        color: #78c06e;
        text-decoration: none;
        font-size: 12px;
      }

      .rc-link:hover {
        text-decoration: underline;
      }

      .hidden {
        display: none;
      }
    `;

    // Collapsed pill
    const pill = document.createElement("div");
    pill.className = "pill";

    const dot = document.createElement("span");
    dot.className = "dot";

    const nameEl = document.createElement("span");
    nameEl.className = "name";
    nameEl.textContent = company.name;

    const closeBtn = document.createElement("button");
    closeBtn.className = "close";
    closeBtn.textContent = "\u00d7";
    closeBtn.title = "Dismiss";

    pill.appendChild(dot);
    pill.appendChild(nameEl);
    pill.appendChild(closeBtn);

    // Expanded view
    const expanded = document.createElement("div");
    expanded.className = "expanded hidden";

    const header = document.createElement("div");
    header.className = "expanded-header";

    if (company.logo_url) {
      const logo = document.createElement("img");
      logo.className = "expanded-logo";
      logo.src = company.logo_url;
      logo.alt = company.name;
      header.appendChild(logo);
    }

    const expandedName = document.createElement("span");
    expandedName.className = "expanded-name";
    expandedName.textContent = company.name;
    header.appendChild(expandedName);

    const expandedClose = document.createElement("button");
    expandedClose.className = "expanded-close";
    expandedClose.textContent = "\u00d7";
    expandedClose.title = "Close";
    header.appendChild(expandedClose);

    expanded.appendChild(header);

    if (company.pitch) {
      const pitchEl = document.createElement("div");
      pitchEl.className = "pitch";
      pitchEl.textContent = company.pitch;
      expanded.appendChild(pitchEl);
    }

    const tagsContainer = document.createElement("div");
    tagsContainer.className = "tags";

    if (company.currently_hiring) {
      const hiringTag = document.createElement("span");
      hiringTag.className = "hiring";
      hiringTag.textContent = "Currently hiring";
      tagsContainer.appendChild(hiringTag);
    }

    for (const cat of (company.categories || []).slice(0, 8)) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = typeof cat === "string" ? cat : cat.name;
      tagsContainer.appendChild(tag);
    }

    if (tagsContainer.children.length > 0) {
      expanded.appendChild(tagsContainer);
    }

    const rcLink = document.createElement("a");
    rcLink.className = "rc-link";
    rcLink.href = `https://www.recurse.com/companies/${company.slug}`;
    rcLink.target = "_blank";
    rcLink.rel = "noopener";
    rcLink.textContent = "View on Recurse Center \u2192";
    expanded.appendChild(rcLink);

    // Event handlers
    let isExpanded = false;

    pill.addEventListener("click", (e) => {
      if (e.target === closeBtn) return;
      isExpanded = true;
      pill.classList.add("hidden");
      expanded.classList.remove("hidden");
    });

    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      pillHost.remove();
      pillHost = null;
    });

    expandedClose.addEventListener("click", () => {
      isExpanded = false;
      expanded.classList.add("hidden");
      pill.classList.remove("hidden");
    });

    shadow.appendChild(style);
    shadow.appendChild(pill);
    shadow.appendChild(expanded);
    document.body.appendChild(pillHost);
  }

  // Listen for company data from background
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "RC_PARTNER_COMPANY" && message.company) {
      createPill(message.company);
    }
  });

  // Fallback: query background in case message was sent before listener was ready
  chrome.runtime.sendMessage({ type: "RC_CHECK_PARTNER" }, (response) => {
    if (response && response.company) {
      createPill(response.company);
    }
  });
})();
```

- [ ] **Step 2: Test the floating pill**

1. Reload the extension
2. Navigate to `https://astral.sh`
3. Verify: floating pill appears bottom-right with "Astral" and green dot
4. Hover over pill — should show green border glow
5. Click pill — should expand to show logo, pitch, categories, hiring status, RC link
6. Click X on expanded view — should collapse back to pill
7. Click X on pill — should dismiss entirely
8. Navigate away and back — pill should reappear

- [ ] **Step 3: Test on a subdomain**

1. If you can find a subdomain of a partner company (e.g., `docs.astral.sh`), navigate there
2. Verify: pill still appears via suffix matching

- [ ] **Step 4: Commit**

```bash
git add content.js
git commit -m "feat: add floating pill content script with Shadow DOM"
```

---

### Task 5: Popup UI

**Files:**
- Create: `popup.html`
- Create: `popup.css`
- Create: `popup.js`

- [ ] **Step 1: Create popup.html**

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="popup">
    <div class="popup__header">
      <img src="icons/icon-32.png" alt="" class="popup__logo">
      <span class="popup__title">RC Partners</span>
    </div>

    <div id="match" class="popup__section popup__match" style="display: none;">
      <div class="popup__match-dot"></div>
      <span id="matchName" class="popup__match-name"></span>
    </div>

    <div id="status" class="popup__section">
      <p id="trackingCount" class="popup__info"></p>
      <p id="lastRefresh" class="popup__info popup__info--muted"></p>
    </div>

    <div id="error" class="popup__section popup__error" style="display: none;">
      <p id="errorMessage" class="popup__error-text"></p>
    </div>

    <button id="refreshBtn" class="popup__btn">Refresh Now</button>
  </div>

  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create popup.css**

```css
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
  line-height: 1.5;
  color: #e0e0e0;
  background: #1a1a1a;
  min-width: 280px;
}

.popup {
  padding: 14px;
}

.popup__header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid #2a2a2a;
}

.popup__logo {
  width: 20px;
  height: 20px;
  border-radius: 3px;
}

.popup__title {
  font-weight: 600;
  font-size: 14px;
  color: #fff;
}

.popup__section {
  margin-bottom: 10px;
}

.popup__match {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: rgba(120, 192, 110, 0.1);
  border: 1px solid rgba(120, 192, 110, 0.2);
  border-radius: 6px;
}

.popup__match-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #78c06e;
  flex-shrink: 0;
}

.popup__match-name {
  font-weight: 500;
  color: #78c06e;
}

.popup__info {
  color: #ccc;
  font-size: 12px;
}

.popup__info--muted {
  color: #777;
  margin-top: 2px;
}

.popup__error {
  padding: 8px 10px;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.2);
  border-radius: 6px;
}

.popup__error-text {
  color: #ef4444;
  font-size: 12px;
}

.popup__btn {
  display: block;
  width: 100%;
  padding: 8px;
  background: #2a2a2a;
  color: #ccc;
  border: 1px solid #333;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s;
}

.popup__btn:hover {
  background: #333;
  color: #fff;
}

.popup__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
```

- [ ] **Step 3: Create popup.js**

Note: `STORAGE_KEYS` is intentionally duplicated between `background.js` and `popup.js` since there is no build step. Changes to key names must be made in both files.

```javascript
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
```

- [ ] **Step 4: Test the popup**

1. Reload the extension
2. Click the extension icon — popup should show tracking count and last refresh time
3. Navigate to a partner company site, click icon — should show company name in green
4. Click "Refresh Now" — should briefly show "Refreshing..." then update the timestamp
5. If not logged into recurse.com, verify the error state appears

- [ ] **Step 5: Commit**

```bash
git add popup.html popup.css popup.js
git commit -m "feat: add popup with status display and manual refresh"
```

---

### Task 6: Final Testing and Polish

**Files:**
- Review all files for edge cases

- [ ] **Step 1: End-to-end test on several partner company sites**

Test on at least 3 different partner sites from the list:
- `https://astral.sh` (Astral)
- `https://222.place` (222)
- `https://antimetal.com` (Antimetal)

For each, verify:
1. Green "RC" badge appears on extension icon
2. Floating pill appears bottom-right with company name
3. Clicking pill expands to show full details
4. RC link opens the correct company page
5. Dismiss works
6. Navigating away clears the badge

- [ ] **Step 2: Test non-partner sites**

Navigate to `google.com`, `github.com`, etc. — verify no badge, no pill.

- [ ] **Step 3: Test service worker restart**

1. Go to `chrome://extensions`
2. Click "service worker" → DevTools → Application → Service Workers → click "Stop"
3. Navigate to a partner site
4. Verify: badge and pill still work (service worker restarts, reloads from storage)

- [ ] **Step 4: Test tab switching**

Open multiple tabs (mix of partner and non-partner sites). Switch between them and verify the badge updates correctly per tab.

- [ ] **Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix: address edge cases from end-to-end testing"
```

(Only if changes were needed.)
