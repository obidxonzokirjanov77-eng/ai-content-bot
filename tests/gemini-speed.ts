/**
 * Gemini speed settings against tests/mock-server.mjs:
 *   npx tsx --conditions=react-server tests/gemini-speed.ts
 * (react-server lets the server-only modules load outside Next.js.)
 */
process.env.AI_PROVIDER = "gemini";
process.env.GEMINI_API_KEY = "test-gemini";
process.env.GEMINI_BASE_URL = "http://127.0.0.1:4010/gemini";
const MOCK = "http://127.0.0.1:4010";

let failed = 0;
const ok = (name: string, c: unknown, d?: unknown) => {
  if (!c) failed++;
  console.log(`${c ? "✓" : "✗"} ${name}`, c ? "" : JSON.stringify(d ?? "").slice(0, 400));
};
const lastGemini = async () => {
  const log = await (await fetch(`${MOCK}/__log`)).json();
  return log.filter((x: any) => x.path?.startsWith("/gemini/")).map((x: any) => ({ path: x.path, body: x.body }));
};

async function main() {
  const { getProvider } = await import("../src/lib/ai/providers");
  const params = { system: "Write the ENTIRE answer in Uzbek", messages: [{ role: "user" as const, content: "Kofe" }], maxTokens: 1000, temperature: 0.7 };

  await fetch(`${MOCK}/__reset`);
  const p = getProvider("gemini-3.8-flash");
  const r = await p.complete(params);
  let [call] = await lastGemini();
  const gc = call?.body?.generationConfig ?? {};
  ok("3.8 Flash: thinking set to low (its default is medium)", gc.thinkingConfig?.thinkingLevel === "low", gc);
  ok("3.x: temperature left at the model default", !("temperature" in gc), gc);
  ok("thinking headroom added to the output limit", gc.maxOutputTokens === 1000 + 1536, gc);
  ok("answer text returned", r.text.includes("Mock javob"), r.text);

  await fetch(`${MOCK}/__reset`);
  let streamed = "";
  for await (const c of getProvider("gemini-3.8-flash").stream(params)) streamed += c;
  [call] = await lastGemini();
  ok("streaming uses the same settings", call?.body?.generationConfig?.thinkingConfig?.thinkingLevel === "low" && streamed.includes("Mock javob"), call?.body);

  await fetch(`${MOCK}/__reset`);
  process.env.AI_THINKING = "minimal";
  await getProvider("gemini-3.6-flash").complete(params);
  [call] = await lastGemini();
  ok("AI_THINKING overrides the level", call?.body?.generationConfig?.thinkingConfig?.thinkingLevel === "minimal", call?.body);
  delete process.env.AI_THINKING;

  await fetch(`${MOCK}/__reset`);
  await getProvider("gemini-2.5-flash").complete(params);
  [call] = await lastGemini();
  ok("2.5 Flash: thinking turned off with a zero budget, temperature kept", call?.body?.generationConfig?.thinkingConfig?.thinkingBudget === 0 && call.body.generationConfig.temperature === 0.7, call?.body);

  await fetch(`${MOCK}/__reset`);
  const nt = await getProvider("gemini-9-nothink").complete(params);
  const calls = await lastGemini();
  ok("model that rejects thinkingConfig: retried once without it", calls.length === 2 && !calls[1].body.generationConfig.thinkingConfig && nt.text.includes("Mock javob"), calls.map((c: any) => c.body.generationConfig));
  await fetch(`${MOCK}/__reset`);
  await getProvider("gemini-9-nothink").complete(params);
  ok("…and the setting is skipped from then on", (await lastGemini()).length === 1);

  console.log(failed ? `\n${failed} failed` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
main();
