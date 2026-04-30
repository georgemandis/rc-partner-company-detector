# RC Partner Company Detector

A browser extension that detects when you're browsing a Recurse Center partner company's website. Works in Chrome and Safari.

## Features

- **Floating pill badge** — appears on partner company sites with the company name, expandable to show pitch, alumni, interview notes, and links
- **Icon swap** — the toolbar octopus raises its arms when you're on a partner company site
- **Green "RC" badge** — shown on the toolbar icon for partner sites
- **Red "!" badge** — shown when you're not logged into recurse.com
- **Popup details** — click the extension icon to see full company info (logo, pitch, categories, alumni, interview notes, job listings)
- **Suggest a company** — on non-partner sites, the popup offers a mailto link to suggest the company to RC
- **Auto-refresh** — company data refreshes from recurse.com every 24 hours

## How It Works

The extension fetches the partner company list from `https://www.recurse.com/companies` using your existing recurse.com session cookies. It parses the company data, builds a domain map, and matches the sites you visit against it.

Data is cached in `chrome.storage.local` and refreshed automatically via `chrome.alarms` every 24 hours. You can also manually refresh from the popup.

## Installation (Chrome)

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions`
3. Enable **Developer mode** (toggle in the top right)
4. Click **Load unpacked** and select this project folder
5. Make sure you're logged into [recurse.com](https://www.recurse.com)
6. Click the extension icon and hit **Refresh Now** to do the initial sync

## Installation (Safari)

1. Clone or download this repository
2. Open Safari and enable the developer tools: **Safari → Settings → Advanced → Show features for web developers**
3. Enable unsigned extensions: **Safari → Develop → Allow Unsigned Extensions** (you'll need to re-enable this each time Safari restarts)
4. Open **Safari → Settings → Extensions** and enable the extension
5. Grant it access to all websites when prompted (needed for domain matching and the floating pill)
6. Make sure you're logged into [recurse.com](https://www.recurse.com)
7. Click the extension icon and hit **Refresh Now** to do the initial sync

> **Note:** Safari's privacy protections block cross-site cookies in extension background scripts. The extension handles this automatically by fetching data through a recurse.com tab where your session cookies are available as a first-party context.

## Suggesting Companies

When you're on a site that isn't a recognized partner company, click the extension icon and you'll see a "Suggest to RC" button. This opens a pre-filled email to jobs@recurse.com with the page URL and title so you can recommend new partner companies.

## Requirements

- Google Chrome (or Chromium-based browser), or Safari 16+
- An active Recurse Center login at recurse.com

---

Made by [George Mandis](https://george.mand.is) (W2'20, S2'26)
