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

      @keyframes pill-enter {
        0% {
          opacity: 0;
          transform: translateY(12px);
        }
        100% {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .pill {
        background: #1a1a1a;
        border: 1px solid #78c06e;
        border-radius: 24px;
        padding: 8px 14px;
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: all 0.2s ease;
        box-shadow: 0 2px 10px rgba(120, 192, 110, 0.1);
        max-width: 280px;
        color: #e0e0e0;
        font-size: 13px;
        line-height: 1.4;
        animation: pill-enter 0.4s ease-out;
      }

      .pill:hover {
        box-shadow: 0 4px 16px rgba(120, 192, 110, 0.2);
      }

      .pill-icon {
        width: 20px;
        height: 20px;
        border-radius: 4px;
        flex-shrink: 0;
        object-fit: contain;
      }

      .pill-rc {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        object-fit: contain;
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
        width: 360px;
        max-height: 500px;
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

      .section-label {
        font-size: 11px;
        font-weight: 600;
        color: #666;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 6px;
      }

      .alumni {
        margin-bottom: 12px;
      }

      .alumni-list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .alumni-item {
        display: flex;
        align-items: center;
        gap: 6px;
        background: #2a2a2a;
        border-radius: 14px;
        padding: 3px 10px 3px 3px;
        font-size: 11px;
        color: #ccc;
      }

      .alumni-avatar {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        object-fit: cover;
        background: #333;
      }

      .notes {
        margin-bottom: 12px;
      }

      .note {
        background: #222;
        border-radius: 8px;
        padding: 10px;
        margin-bottom: 6px;
      }

      .note-text {
        color: #bbb;
        font-size: 12px;
        line-height: 1.5;
        white-space: pre-wrap;
        max-height: 80px;
        overflow: hidden;
        position: relative;
      }

      .note-text.note-expanded {
        max-height: none;
      }

      .note-toggle {
        background: none;
        border: none;
        color: #78c06e;
        cursor: pointer;
        font-size: 11px;
        padding: 4px 0 0;
      }

      .note-toggle:hover {
        text-decoration: underline;
      }

      .note-meta {
        font-size: 11px;
        color: #666;
        margin-top: 6px;
      }

      .links {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .rc-link {
        display: inline-block;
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

    const octoImg = document.createElement("img");
    octoImg.className = "pill-icon";
    octoImg.src = chrome.runtime.getURL("icons/octo-up-32.png");
    octoImg.alt = "";

    const rcImg = document.createElement("img");
    rcImg.className = "pill-rc";
    rcImg.src = chrome.runtime.getURL("icons/recurse.png");
    rcImg.alt = "RC";

    const nameEl = document.createElement("span");
    nameEl.className = "name";
    nameEl.textContent = company.name;

    const closeBtn = document.createElement("button");
    closeBtn.className = "close";
    closeBtn.textContent = "\u00d7";
    closeBtn.title = "Dismiss";

    pill.appendChild(octoImg);
    pill.appendChild(rcImg);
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

    // Alumni section
    if (company.alumni && company.alumni.length > 0) {
      const alumniSection = document.createElement("div");
      alumniSection.className = "alumni";

      const alumniLabel = document.createElement("div");
      alumniLabel.className = "section-label";
      alumniLabel.textContent = `Recursers here (${company.alumni.length})`;
      alumniSection.appendChild(alumniLabel);

      const alumniList = document.createElement("div");
      alumniList.className = "alumni-list";

      for (const alum of company.alumni) {
        const item = document.createElement("div");
        item.className = "alumni-item";

        if (alum.image_path) {
          const avatar = document.createElement("img");
          avatar.className = "alumni-avatar";
          avatar.src = alum.image_path;
          avatar.alt = alum.name;
          item.appendChild(avatar);
        }

        const name = document.createElement("span");
        name.textContent = alum.name;
        item.appendChild(name);

        alumniList.appendChild(item);
      }

      alumniSection.appendChild(alumniList);
      expanded.appendChild(alumniSection);
    }

    // Interview notes section
    if (company.interview_notes && company.interview_notes.length > 0) {
      const notesSection = document.createElement("div");
      notesSection.className = "notes";

      const notesLabel = document.createElement("div");
      notesLabel.className = "section-label";
      notesLabel.textContent = `Interview notes (${company.interview_notes.length})`;
      notesSection.appendChild(notesLabel);

      for (const note of company.interview_notes.slice(0, 3)) {
        const noteEl = document.createElement("div");
        noteEl.className = "note";

        const noteText = document.createElement("div");
        noteText.className = "note-text";
        noteText.textContent = note.text;
        noteEl.appendChild(noteText);

        // Show more/less toggle for long notes
        const toggle = document.createElement("button");
        toggle.className = "note-toggle";
        toggle.textContent = "Show more";
        toggle.style.display = "none";
        noteEl.appendChild(toggle);

        // Check if note is truncated after render
        requestAnimationFrame(() => {
          if (noteText.scrollHeight > noteText.clientHeight) {
            toggle.style.display = "block";
          }
        });

        toggle.addEventListener("click", () => {
          const isOpen = noteText.classList.toggle("note-expanded");
          toggle.textContent = isOpen ? "Show less" : "Show more";
        });

        const meta = document.createElement("div");
        meta.className = "note-meta";
        const date = new Date(note.created_at).toLocaleDateString();
        meta.textContent = note.author_name ? `${note.author_name} \u2014 ${date}` : date;
        noteEl.appendChild(meta);

        notesSection.appendChild(noteEl);
      }

      expanded.appendChild(notesSection);
    }

    // Links section
    const linksSection = document.createElement("div");
    linksSection.className = "links";

    const rcLink = document.createElement("a");
    rcLink.className = "rc-link";
    rcLink.href = `https://www.recurse.com/companies/${company.slug}`;
    rcLink.target = "_blank";
    rcLink.rel = "noopener";
    rcLink.textContent = "View on Recurse Center \u2192";
    linksSection.appendChild(rcLink);

    if (company.jobs_url) {
      const jobsLink = document.createElement("a");
      jobsLink.className = "rc-link";
      jobsLink.href = company.jobs_url;
      jobsLink.target = "_blank";
      jobsLink.rel = "noopener";
      jobsLink.textContent = "View job listings \u2192";
      linksSection.appendChild(jobsLink);
    }

    expanded.appendChild(linksSection);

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
