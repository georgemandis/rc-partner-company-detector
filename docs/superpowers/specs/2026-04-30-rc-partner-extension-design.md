# RC Partner Company Browser Extension - Design Spec

## Overview

A Chrome Manifest V3 browser extension that detects when the user is browsing a Recurse Center partner company's website and shows a floating pill badge with company info. The extension icon also displays an "RC" badge on partner sites.

## Data Source

- **URL:** `https://www.recurse.com/companies`
- **Format:** HTML page containing a React component with a `data-react-props` attribute holding a JSON blob of all partner companies (~167 currently)
- **Authentication:** Requires active RC session cookies in the browser. The service worker fetch uses `credentials: "include"` which, combined with the `host_permissions` grant for `https://www.recurse.com/*`, sends the user's existing cookies.
- **Response validation:** The fetch handler must check for HTTP 200 AND verify the response body contains the expected `data-react-props` attribute. A redirect to `/login` (302) or HTML without the expected attribute indicates the user is not logged in.
- **Company fields used:** `name`, `slug`, `url`, `logo_url`, `pitch`, `categories`, `currently_hiring`
- **Logo URLs:** These are absolute URLs from a CDN (`d289faoyhfnj66.cloudfront.net`), so no base URL resolution is needed.
- **Fragility note:** The extension depends on scraping a React prop from HTML. If RC changes their frontend, parsing will silently fail. The fetch handler should log a specific error and surface a "data format changed" warning in the popup when the expected structure is missing.
- **Note:** Some companies have `url: null` — these are skipped for domain matching

## Architecture

```
manifest.json
background.js       - Service worker: fetch/cache companies, domain matching, badge control
content.js          - Content script: renders floating pill on matching pages (injected dynamically)
popup.html          - Minimal status/refresh UI
popup.js            - Popup logic
popup.css           - Popup styling
icons/              - Extension icons (16/32/48/128)
```

No separate `content.css` file — all pill styles live inside the Shadow DOM via a `<style>` element within the shadow root.

### Data Flow

1. Background service worker fetches `recurse.com/companies` on install/update and daily via `chrome.alarms`
2. Parses the HTML via regex to extract the `data-react-props` JSON, then decodes HTML entities (`&quot;` -> `"`, etc.) before `JSON.parse()`. MV3 service workers have no `DOMParser`, so regex extraction is the approach.
3. Extracts company list, builds a domain-to-company lookup map, stores in `chrome.storage.local`
4. On every tab update (`chrome.tabs.onUpdated` with `status: "complete"`) and tab switch (`chrome.tabs.onActivated`), background loads the domain map from `chrome.storage.local` (lazily cached in a module-level variable, re-populated if lost due to service worker termination), extracts the hostname from the current URL, and checks against the map
5. If match: sets extension badge text to "RC" (green background, per-tab via `tabId`) and uses `chrome.scripting.executeScript` to inject the content script, then sends company data via `chrome.tabs.sendMessage`
6. If no match: clears the badge for that tab
7. Content script receives company data and renders the floating pill

### Content Script Injection Strategy

Instead of declaring `content_scripts` in the manifest with `<all_urls>` (which injects on every page), the background script dynamically injects the content script only when a domain match is found, using `chrome.scripting.executeScript`. This avoids unnecessary injection on non-partner pages.

The content script, once injected, also sends a message to the background asking "am I on a partner site?" as a fallback, in case the background's `sendMessage` arrives before the listener is ready. This dual approach handles the race condition.

### Service Worker Lifecycle

MV3 service workers are terminated after ~30 seconds of inactivity. The domain map is stored in `chrome.storage.local` and lazily loaded into a module-level cache variable on each event. If the cache is empty (service worker was terminated and restarted), it's re-populated from storage before proceeding.

## Domain Matching

- Extract hostname from each company's `url` field
- Strip `www.` prefix for normalization (`www.getabacus.com` -> `getabacus.com`)
- Store as a map: `{ "astral.sh": {company data}, "getabacus.com": {company data}, ... }`
- On tab navigation, extract hostname from current URL, strip `www.`
- **Matching strategy:** First try exact hostname match. If no match, try suffix match against stored domains to catch subdomains (e.g., `docs.astral.sh` matches `astral.sh`). The suffix match checks that the hostname ends with `.{domain}`.
- Companies with `url: null` are excluded from the map

## Floating Pill (Content Script)

### Default State
- Small pill fixed to bottom-right corner
- Shows a green dot/RC indicator and the company name
- Semi-transparent, ~40px tall
- High z-index, `position: fixed`

### Expanded State (on hover/click)
- Company name + logo (from `logo_url`)
- Pitch text (one-liner description)
- Category tags (e.g., "Python", "New York")
- "Currently hiring" indicator if `currently_hiring` is true
- Link to RC company page: `https://www.recurse.com/companies/{slug}`

### Isolation
- Uses Shadow DOM to prevent style conflicts in both directions
- All CSS is defined within a `<style>` element inside the shadow root (no external CSS file injection)

### Dismissal
- X button to dismiss the pill on the current page
- Pill reappears on next navigation (not persisted)

## Extension Badge

- On partner company site: green background (#78c06e), text "RC"
- On non-partner site: badge cleared
- Updates use `tabId` parameter for per-tab badge state
- Updates on `chrome.tabs.onUpdated` (with `status: "complete"`) and `chrome.tabs.onActivated` (tab switch)

## Popup (Minimal)

- Displays: "Tracking X partner companies"
- Displays: "Last updated: [date/time]"
- Button: "Refresh now" to manually re-fetch company list
- If current tab is a partner site, shows the company name
- **Error states:**
  - "Not yet synced — please log into recurse.com" (no data cached, never fetched)
  - "Last sync failed — using cached data from [date]" (fetch failed but cache exists)
  - "Data format may have changed — please update the extension" (parsing failed)

## Data Refresh

- **On install/update:** Immediate fetch via `chrome.runtime.onInstalled` (handles both `reason: "install"` and `reason: "update"`)
- **Daily:** `chrome.alarms` with a 24-hour period
- **Manual:** "Refresh now" button in popup
- **Failure handling:** If fetch fails (not logged in, network error, parse error), keep cached data, store error info for popup display, retry on next scheduled alarm
- **Storage:** `chrome.storage.local` for the domain map, last-refresh timestamp, and last-error info

## Manifest Permissions

- `tabs` — read tab URLs passively from `onUpdated`/`onActivated` events
- `storage` — persist company data and settings
- `alarms` — schedule daily refresh
- `scripting` — dynamically inject content script on matching pages
- `host_permissions`: `https://www.recurse.com/*` — fetch company data

## Out of Scope

- Options page for configuration (no settings needed beyond what the popup provides)
- Safari/Firefox support (Chrome only for now)
- Notification system for new partner companies
- Any interaction with the RC API beyond scraping the companies page
