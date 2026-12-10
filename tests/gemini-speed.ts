/**
 * Gemini speed settings against tests/mock-server.mjs:
 *   npx tsx --conditions=react-server tests/gemini-speed.ts
 * (react-server lets the server-only modules load outside Next.js.)
 */
process.env.AI_PROVIDER = "gemini";
process.env.GEMINI_API_KEY = "test-gemini";
process.env.GEMINI_BASE_URL = "http://127.0.0.1:4010/gemini";
process.env.AI_TIMEOUT_MS = "1500";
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
  ok("thinking headroom added to the output limit", gc.maxOutputTokens === 1000 + 2048, gc);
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

  // Overloaded main model (503 "high demand"): the request goes to the backup model.
  await fetch(`${MOCK}/__reset`);
  const busy = getProvider("gemini-busy-main");
  const br = await busy.complete(params);
  const bc = await lastGemini();
  ok("503 on the main model → answered by the backup model", br.text.includes("Mock javob") && bc.length === 2 && bc[1].path.includes("gemini-3.6-flash") && busy.model === "gemini-3.6-flash", bc.map((c: any) => c.path));
  await fetch(`${MOCK}/__reset`);
  const busyS = getProvider("gemini-busy-main");
  let bs = "";
  for await (const c of busyS.stream(params)) bs += c;
  ok("…streaming too, and the log names the model that answered", bs.includes("Mock javob") && busyS.model === "gemini-3.6-flash", busyS.model);
  await fetch(`${MOCK}/__reset`);
  const emptyMain = getProvider("gemini-empty-main");
  const er = await emptyMain.complete(params);
  ok("empty answer (all thinking, no text) → answered by the backup model", er.text.length > 0 && emptyMain.model !== "gemini-empty-main", { model: emptyMain.model });
  const emptyStream = getProvider("gemini-empty-main");
  let es = "";
  for await (const t of emptyStream.stream(params)) es += t;
  ok("…streaming too", es.length > 0 && emptyStream.model !== "gemini-empty-main", { model: emptyStream.model });

  const { AiProviderError: ProviderErr } = await import("../src/lib/ai/providers");
  let got = "";
  let slowErr: unknown;
  try {
    for await (const t of getProvider("gemini-slow").stream(params)) got += t;
  } catch (e) {
    slowErr = e;
  }
  ok("time limit hit mid-answer → a timeout error (not 'unexpected'), text so far kept", got.length > 300 && slowErr instanceof ProviderErr && slowErr.kind === "timeout", { got: got.length, err: String(slowErr) });

  process.env.AI_FALLBACK_MODELS = "gemini-busy-2,gemini-3.5-flash-lite";
  await fetch(`${MOCK}/__reset`);
  const chain = getProvider("gemini-busy-main");
  await chain.complete(params);
  ok("AI_FALLBACK_MODELS sets the backup list, tried in order", chain.model === "gemini-3.5-flash-lite" && (await lastGemini()).length === 3);
  process.env.AI_FALLBACK_MODELS = "none";
  await fetch(`${MOCK}/__reset`);
  const { AiProviderError } = await import("../src/lib/ai/providers");
  const err = await getProvider("gemini-busy-main").complete(params).catch((e) => e);
  ok("AI_FALLBACK_MODELS=none: no backups, the error says “busy”", err instanceof AiProviderError && err.kind === "rate_limit" && err.status === 503 && (await lastGemini()).length === 1, err?.message);
  delete process.env.AI_FALLBACK_MODELS;
  const { toApiError } = await import("../src/lib/ai/run");
  ok("busy is shown to users as AI_RATE_LIMIT (“busy, try in a minute”), not AI_ERROR", toApiError(err).code === "AI_RATE_LIMIT", toApiError(err).code);

  console.log(failed ? `\n${failed} failed` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
main();
