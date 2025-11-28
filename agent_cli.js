import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { runAgent } from "./agent.js";

async function main() {
  const rl = createInterface({ input, output, historySize: 10, prompt: "Query> " });
  rl.prompt();

  for await (const line of rl) {
    const query = line.trim();
    if (!query) {
      break;
    }
    try {
      const result = await runAgent({ query, mode: "auto" });
      console.log(JSON.stringify(result, null, 2));
    } catch (err) {
      console.error("Agent error:", err?.message || err);
    }
    rl.prompt();
  }

  rl.close();
}

main();
