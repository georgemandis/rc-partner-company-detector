// Placeholder — full UI in next task
if (!window.__rcPartnerInjected) {
  window.__rcPartnerInjected = true;
  chrome.runtime.sendMessage({ type: "RC_CHECK_PARTNER" });
}
