const STORAGE_KEYS = {
  domainMap: "rc_domain_map",
  companyCount: "rc_company_count",
  lastRefresh: "rc_last_refresh",
  lastError: "rc_last_error",
  lastErrorType: "rc_last_error_type",
};

const companyDetailEl = document.getElementById("companyDetail");
const suggestEl = document.getElementById("suggest");
const suggestLinkEl = document.getElementById("suggestLink");
const trackingCountEl = document.getElementById("trackingCount");
const lastRefreshEl = document.getElementById("lastRefresh");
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

function lookupCompany(domainMap, url) {
  if (!domainMap) return null;
  const hostname = normalizeHostname(url);
  if (!hostname) return null;

  if (domainMap[hostname]) return domainMap[hostname];

  for (const domain of Object.keys(domainMap)) {
    if (hostname.endsWith("." + domain)) {
      return domainMap[domain];
    }
  }
  return null;
}

function buildCompanyDetail(company) {
  companyDetailEl.innerHTML = "";
  companyDetailEl.style.display = "block";

  // Header: logo + name
  const header = document.createElement("div");
  header.className = "popup__detail-header";

  if (company.logo_url) {
    const logo = document.createElement("img");
    logo.className = "popup__detail-logo";
    logo.src = company.logo_url;
    logo.alt = company.name;
    header.appendChild(logo);
  }

  const name = document.createElement("span");
  name.className = "popup__detail-name";
  name.textContent = company.name;
  header.appendChild(name);

  companyDetailEl.appendChild(header);

  // Pitch
  if (company.pitch) {
    const pitch = document.createElement("div");
    pitch.className = "popup__detail-pitch";
    pitch.textContent = company.pitch;
    companyDetailEl.appendChild(pitch);
  }

  // Tags
  const tags = document.createElement("div");
  tags.className = "popup__detail-tags";

  if (company.currently_hiring) {
    const hiring = document.createElement("span");
    hiring.className = "popup__tag popup__tag--hiring";
    hiring.textContent = "Currently hiring";
    tags.appendChild(hiring);
  }

  for (const cat of (company.categories || []).slice(0, 8)) {
    const tag = document.createElement("span");
    tag.className = "popup__tag";
    tag.textContent = typeof cat === "string" ? cat : cat.name;
    tags.appendChild(tag);
  }

  if (tags.children.length > 0) {
    companyDetailEl.appendChild(tags);
  }

  // Alumni
  if (company.alumni && company.alumni.length > 0) {
    const section = document.createElement("div");
    section.className = "popup__alumni";

    const label = document.createElement("div");
    label.className = "popup__section-label";
    label.textContent = `Recursers here (${company.alumni.length})`;
    section.appendChild(label);

    const list = document.createElement("div");
    list.className = "popup__alumni-list";

    for (const alum of company.alumni) {
      const item = document.createElement("div");
      item.className = "popup__alumni-item";

      if (alum.image_path) {
        const avatar = document.createElement("img");
        avatar.className = "popup__alumni-avatar";
        avatar.src = alum.image_path;
        avatar.alt = alum.name;
        item.appendChild(avatar);
      }

      const aName = document.createElement("span");
      aName.textContent = alum.name;
      item.appendChild(aName);

      list.appendChild(item);
    }

    section.appendChild(list);
    companyDetailEl.appendChild(section);
  }

  // Interview notes
  if (company.interview_notes && company.interview_notes.length > 0) {
    const section = document.createElement("div");
    section.className = "popup__notes";

    const label = document.createElement("div");
    label.className = "popup__section-label";
    label.textContent = `Interview notes (${company.interview_notes.length})`;
    section.appendChild(label);

    for (const note of company.interview_notes.slice(0, 3)) {
      const noteEl = document.createElement("div");
      noteEl.className = "popup__note";

      const noteText = document.createElement("div");
      noteText.className = "popup__note-text";
      noteText.textContent = note.text;
      noteEl.appendChild(noteText);

      const toggle = document.createElement("button");
      toggle.className = "popup__note-toggle";
      toggle.textContent = "Show more";
      toggle.style.display = "none";
      noteEl.appendChild(toggle);

      // Check overflow after render
      requestAnimationFrame(() => {
        if (noteText.scrollHeight > noteText.clientHeight) {
          toggle.style.display = "block";
        }
      });

      toggle.addEventListener("click", () => {
        const isOpen = noteText.classList.toggle("popup__note-text--expanded");
        toggle.textContent = isOpen ? "Show less" : "Show more";
      });

      const meta = document.createElement("div");
      meta.className = "popup__note-meta";
      const date = new Date(note.created_at).toLocaleDateString();
      meta.textContent = note.author_name ? `${note.author_name} \u2014 ${date}` : date;
      noteEl.appendChild(meta);

      section.appendChild(noteEl);
    }

    companyDetailEl.appendChild(section);
  }

  // Links
  const links = document.createElement("div");
  links.className = "popup__links";

  const rcLink = document.createElement("a");
  rcLink.className = "popup__link";
  rcLink.href = `https://www.recurse.com/companies/${company.slug}`;
  rcLink.target = "_blank";
  rcLink.rel = "noopener";
  rcLink.textContent = "View on Recurse Center \u2192";
  links.appendChild(rcLink);

  if (company.jobs_url) {
    const jobsLink = document.createElement("a");
    jobsLink.className = "popup__link";
    jobsLink.href = company.jobs_url;
    jobsLink.target = "_blank";
    jobsLink.rel = "noopener";
    jobsLink.textContent = "View job listings \u2192";
    links.appendChild(jobsLink);
  }

  companyDetailEl.appendChild(links);

  // Divider before stats
  const divider = document.createElement("hr");
  divider.className = "popup__divider";
  companyDetailEl.appendChild(divider);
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

  // Show error states
  if (lastError) {
    errorEl.style.display = "block";
    if (lastErrorType === "auth") {
      errorMessageEl.textContent = "Not logged in \u2014 please log into recurse.com and refresh";
    } else if (lastErrorType === "parse") {
      errorMessageEl.textContent = lastError;
    } else if (lastRefresh && count) {
      errorMessageEl.textContent = `Last sync failed \u2014 using cached data from ${formatTime(lastRefresh)}`;
    } else {
      errorMessageEl.textContent = "Not yet synced \u2014 please log into recurse.com and refresh";
    }
  } else if (!count && !lastRefresh) {
    errorEl.style.display = "block";
    errorMessageEl.textContent = "Not yet synced \u2014 please log into recurse.com and refresh";
  }

  // Check if current tab is a partner site — show full detail or suggest
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url) {
    const domainMap = data[STORAGE_KEYS.domainMap];
    const company = lookupCompany(domainMap, tab.url);
    if (company) {
      buildCompanyDetail(company);
    } else if (tab.url.startsWith("http")) {
      // Non-partner site — show suggest section
      const subject = encodeURIComponent(`Company suggestion: ${tab.title || tab.url}`);
      const body = encodeURIComponent(
        `Hi RC team!\n\nI think this company would make a great Recurse Center partner:\n\n` +
        `URL: ${tab.url}\n` +
        (tab.title ? `Name: ${tab.title}\n` : "") +
        `\nThanks!\n\n—\nCourtesy of the RC Partner Company Detector browser extension 🐙🔍🖥️`
      );
      suggestLinkEl.href = `mailto:jobs@recurse.com?subject=${subject}&body=${body}`;
      suggestEl.style.display = "block";
    }
  }
}

refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Refreshing...";

  chrome.runtime.sendMessage({ type: "RC_REFRESH_COMPANIES" }, async () => {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh Now";

    errorEl.style.display = "none";
    companyDetailEl.style.display = "none";
    companyDetailEl.innerHTML = "";
    suggestEl.style.display = "none";
    await init();
  });
});

init();
