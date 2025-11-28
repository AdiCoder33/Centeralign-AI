document.addEventListener("DOMContentLoaded", () => {
  const queryInput = document.getElementById("queryInput");
  const runBtn = document.getElementById("runBtn");
  const toggleTraceBtn = document.getElementById("toggleTraceBtn");
  const statusEl = document.getElementById("status");
  const bestTextEl = document.getElementById("bestText");
  const bestScoreEl = document.getElementById("bestScore");
  const bestSourceEl = document.getElementById("bestSource");
  const plannerDecisionEl = document.getElementById("plannerDecision");
  const usedFallbackEl = document.getElementById("usedFallback");
  const tracePanelEl = document.getElementById("tracePanel");

  let traceVisible = false;

  toggleTraceBtn.addEventListener("click", () => {
    traceVisible = !traceVisible;
    tracePanelEl.style.display = traceVisible ? "block" : "none";
    toggleTraceBtn.textContent = traceVisible ? "Hide Trace" : "Show Trace";
  });

  runBtn.addEventListener("click", () => {
    const query = (queryInput.value || "").trim();
    if (!query) {
      statusEl.textContent = "Please enter a query.";
      return;
    }

    statusEl.textContent = "Running agent…";

    chrome.runtime.sendMessage({ query, mode: "auto" }, (response) => {
      if (chrome.runtime.lastError) {
        statusEl.textContent = `Error: ${chrome.runtime.lastError.message}`;
        return;
      }
      if (!response || !response.ok) {
        const msg = response && response.error ? response.error : "Unknown error.";
        statusEl.textContent = `Error: ${msg}`;
        return;
      }

      const data = response.data;
      const bestMatch = data.best_match || { text: "", score: 0, source: "local" };

      bestTextEl.textContent = bestMatch.text || "—";
      bestScoreEl.textContent = typeof bestMatch.score === "number" ? bestMatch.score.toFixed(2) : "—";
      bestSourceEl.textContent = bestMatch.source || "—";
      plannerDecisionEl.textContent = data.planner_decision || "—";
      usedFallbackEl.textContent = data.used_fallback_tool ? "true" : "false";

      if (data.trace) {
        tracePanelEl.textContent = JSON.stringify(data.trace, null, 2);
      } else {
        tracePanelEl.textContent = "No trace available.";
      }

      statusEl.textContent = "Done.";
    });
  });
});
