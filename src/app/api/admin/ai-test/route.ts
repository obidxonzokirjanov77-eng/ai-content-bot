import { ok, requireAdmin, route } from "@/lib/api";
import { runAi } from "@/lib/ai/run";

export const POST = route(async () => {
  const admin = await requireAdmin();
  const t0 = Date.now();
  const r = await runAi(
    { userId: admin.id, kind: "admin-test" },
    { system: "Reply with exactly: OK", messages: [{ role: "user", content: "ping" }], maxTokens: 20 },
  );
  return ok({ ok: true, reply: r.text.slice(0, 100), latencyMs: Date.now() - t0 });
});
