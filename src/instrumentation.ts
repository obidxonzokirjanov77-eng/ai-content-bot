/**
 * Runs once when the Node.js server starts:
 *  - bootstrap: migrations, default plans, Telegram bot registration (see lib/bootstrap.ts)
 *  - on long-running hosts, delivers calendar reminders every minute (REMINDER_LOOP=off for serverless + cron)
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __aicBooted?: boolean; __reminderLoop?: NodeJS.Timeout };
  if (g.__aicBooted) return;
  g.__aicBooted = true;

  const { bootstrap } = await import("./lib/bootstrap");
  try {
    await bootstrap();
  } catch (e) {
    console.error("✗ startup bootstrap failed:", e);
  }

  // Serverless (Vercel) instances freeze between requests, so reminders go out from
  // incoming traffic (see maybeProcessReminders) and the daily cron instead.
  if (process.env.REMINDER_LOOP === "off" || process.env.VERCEL) return;
  const { processDueReminders } = await import("./lib/notify");
  g.__reminderLoop = setInterval(() => {
    processDueReminders().catch((e) => console.error("[reminders]", e));
  }, 60_000);
}
