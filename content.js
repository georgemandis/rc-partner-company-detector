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
