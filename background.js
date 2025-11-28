import { runAgent } from "./agent.js";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.query !== "string") {
    sendResponse({ ok: false, error: "Invalid query" });
    return;
  }

  (async () => {
    try {
      const result = await runAgent({ query: message.query, mode: message.mode || "auto" });
      sendResponse({ ok: true, data: result });
    } catch (err) {
      console.error("Agent error:", err);
      const errorMsg = err && err.message ? err.message : String(err);
      sendResponse({ ok: false, error: errorMsg });
    }
  })();

  return true;
});
