// Core rule-based reasoning agent with local semantic/keyword search and Pinecone stub.
const LOCAL_SNIPPETS = [
  "CenterAlign orchestrates AI agents directly in the browser.",
  "Semantic search uses cosine similarity on term frequency vectors.",
  "Keyword search checks exact word overlap to find relevant snippets.",
  "Chrome extensions can run background service workers in Manifest V3.",
  "Pinecone is a vector database often used for semantic search storage.",
  "Hybrid search blends semantic similarity with keyword precision.",
  "Local-only reasoning avoids external API calls for privacy.",
  "Short queries often benefit from keyword search to keep intent crisp.",
  "Longer descriptive questions lean on semantic search for nuance.",
  "Fallback stubs simulate remote recall when local confidence is low.",
  "Rule-based planners can pick tools deterministically without LLMs.",
  "Embedding-like approximations can be mimicked with bag-of-words vectors.",
  "Latency tracking helps observe agent responsiveness in the browser.",
  "Chrome storage permissions allow lightweight agent settings.",
  "Pinecone stubs should never call real APIs in offline demos."
];

function tokenize(text) {
  if (!text) return [];
  const matches = text.toLowerCase().match(/\b\w+\b/g);
  return matches ? matches : [];
}

function buildFreqMap(tokens) {
  return tokens.reduce((acc, token) => {
    acc[token] = (acc[token] || 0) + 1;
    return acc;
  }, {});
}

function cosineSimilarity(freqA, freqB) {
  let dot = 0;
  let magASq = 0;
  let magBSq = 0;
  for (const [token, count] of Object.entries(freqA)) {
    magASq += count * count;
    if (freqB[token]) {
      dot += count * freqB[token];
    }
  }
  for (const count of Object.values(freqB)) {
    magBSq += count * count;
  }
  const magA = Math.sqrt(magASq);
  const magB = Math.sqrt(magBSq);
  if (magA === 0 || magB === 0) return 0;
  return dot / (magA * magB);
}

const DOC_FREQS = LOCAL_SNIPPETS.map((text) => buildFreqMap(tokenize(text)));

function semanticSearch(query, k = 3) {
  const queryTokens = tokenize(query);
  const queryFreq = buildFreqMap(queryTokens);

  const scored = DOC_FREQS.map((freq, idx) => {
    const score = cosineSimilarity(queryFreq, freq);
    return { text: LOCAL_SNIPPETS[idx], score, source: "local" };
  });

  scored.sort((a, b) => b.score - a.score);
  const topK = scored.slice(0, k);
  const maxScore = topK.length ? topK[0].score : 0;
  return { results: topK, maxScore };
}

function keywordSearch(query, k = 3) {
  const queryTokens = tokenize(query);
  const querySet = new Set(queryTokens);

  const scoredRaw = LOCAL_SNIPPETS.map((text) => {
    const docTokens = tokenize(text);
    const docSet = new Set(docTokens);
    let rawScore = 0;
    for (const token of querySet) {
      if (docSet.has(token)) rawScore += 1;
    }
    return { text, rawScore, source: "local" };
  });

  const maxRaw = scoredRaw.reduce((max, item) => Math.max(max, item.rawScore), 0);
  const scored = scoredRaw.map((item) => {
    const norm = maxRaw > 0 ? item.rawScore / maxRaw : 0;
    return { text: item.text, score: norm, source: item.source };
  });

  scored.sort((a, b) => b.score - a.score);
  const topK = scored.slice(0, k);
  const maxScore = topK.length ? topK[0].score : 0;
  return { results: topK, maxScore };
}

function decidePlanner(query, semanticMax, keywordMax) {
  const tokenCount = tokenize(query).length;
  if (tokenCount > 5 && semanticMax >= keywordMax) {
    return "semantic_search";
  }
  if (tokenCount <= 5 && keywordMax >= 0.4 && keywordMax >= semanticMax + 0.1) {
    return "keyword_search";
  }
  if (Math.abs(semanticMax - keywordMax) <= 0.1) {
    return "hybrid";
  }
  return semanticMax >= keywordMax ? "semantic_search" : "keyword_search";
}

function pineconeFallbackStub(query, localBest) {
  const boostedScore = Math.min(1, Math.max(0.8, (localBest?.score || 0) + 0.1));
  return {
    text: localBest && localBest.text
      ? localBest.text
      : "Pinecone stub: no confident local match, returning generic help.",
    score: boostedScore,
    source: "pinecone"
  };
}

function mergeCandidates(semanticResults, keywordResults) {
  const map = new Map();
  for (const item of [...semanticResults, ...keywordResults]) {
    const existing = map.get(item.text);
    if (!existing || existing.score < item.score) {
      map.set(item.text, item);
    }
  }
  return Array.from(map.values());
}

export async function runAgent({ query, mode = "auto" }) {
  const start = (globalThis.performance && performance.now) ? performance.now() : Date.now();
  const semantic = semanticSearch(query, 3);
  const keyword = keywordSearch(query, 3);

  const semanticMax = semantic.maxScore;
  const keywordMax = keyword.maxScore;

  const plannerDecision = decidePlanner(query, semanticMax, keywordMax);

  let candidates = [];
  if (plannerDecision === "semantic_search") {
    candidates = semantic.results;
  } else if (plannerDecision === "keyword_search") {
    candidates = keyword.results;
  } else {
    candidates = mergeCandidates(semantic.results, keyword.results);
  }

  candidates.sort((a, b) => b.score - a.score);
  const localBest = candidates[0] || { text: "", score: 0, source: "local" };

  let bestMatch = localBest;
  let usedFallbackTool = false;
  if (localBest.score < 0.75) {
    bestMatch = pineconeFallbackStub(query, localBest);
    usedFallbackTool = true;
  }

  const end = (globalThis.performance && performance.now) ? performance.now() : Date.now();
  const latencyMs = Math.round(end - start);

  const reasoningParts = [
    `Query tokens: ${tokenize(query).length}`,
    `Semantic max score: ${semanticMax.toFixed(3)}`,
    `Keyword max score: ${keywordMax.toFixed(3)}`,
    `Planner decision: ${plannerDecision}`,
    `Fallback used: ${usedFallbackTool ? "yes" : "no"}`,
    `Final source: ${bestMatch.source}`
  ];

  const trace = {
    reasoning: reasoningParts.join(" | "),
    semantic_top_k_scores: semantic.results.map((r) => ({ text: r.text, score: r.score })),
    keyword_top_k_scores: keyword.results.map((r) => ({ text: r.text, score: r.score })),
    latency_ms: latencyMs
  };

  return {
    planner_decision: plannerDecision,
    used_fallback_tool: usedFallbackTool,
    best_match: {
      text: bestMatch.text,
      score: bestMatch.score,
      source: bestMatch.source
    },
    trace
  };
}

// Optional named exports for potential reuse.
export {
  semanticSearch,
  keywordSearch,
  decidePlanner,
  pineconeFallbackStub
};
