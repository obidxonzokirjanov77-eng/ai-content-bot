"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Timeline } from "@/components/landing/Timeline";
import { Spinner } from "@/components/ui/Feedback";
import { LogoMark } from "@/components/ui/Logo";
import { useI18n } from "@/i18n/client";
import { api, setToken } from "@/lib/client";
import { initChrome, tgApp } from "@/lib/tg";
import { MiniShell } from "./MiniShell";
import { UserProvider, type MeResponse } from "./UserContext";

type State =
  | { kind: "loading" }
  | { kind: "ready"; me: MeResponse }
  | { kind: "outside"; botUsername: string; devAuth: boolean }
  | { kind: "error" };

/** Signs the user in with Telegram initData, then renders the app. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { t, setLocale } = useI18n();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  async function finish(token: string, startParam?: string | null, preloaded?: MeResponse | null) {
    setToken(token);
    const me = preloaded ?? (await api<MeResponse>("/api/me"));
    setLocale(me.user.locale);
    setState({ kind: "ready", me });
    if (startParam?.startsWith("team_")) router.replace(`/team?join=${encodeURIComponent(startParam.slice(5))}`);
    else if (startParam?.startsWith("tool_")) router.replace(`/tools/${startParam.slice(5)}`);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const wa = tgApp();
      if (wa) {
        initChrome();
        const lc = wa.initDataUnsafe.user?.language_code;
        if (lc) setLocale(lc.slice(0, 2));
        try {
          const r = await api<{ token: string; startParam: string | null; me?: MeResponse | null }>("/api/auth/telegram", { body: { initData: wa.initData } });
          if (!cancelled) await finish(r.token, r.startParam, r.me);
        } catch {
          if (!cancelled) setState({ kind: "error" });
        }
        return;
      }
      try {
        const cfg = await api<{ botUsername: string; devAuth: boolean }>("/api/auth/config");
        if (!cancelled) setState({ kind: "outside", ...cfg });
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.kind === "ready") {
    return (
      <UserProvider initial={state.me}>
        <MiniShell>{children}</MiniShell>
      </UserProvider>
    );
  }

  if (state.kind === "loading") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5" aria-busy="true">
        <LogoMark size={48} />
        <Spinner size={20} className="text-uv-soft" />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-8 text-center">
        <LogoMark size={48} />
        <p className="max-w-xs text-mist">{t.gate.authError}</p>
        <button className="btn-ghost" onClick={() => window.location.reload()}>{t.common.retry}</button>
      </div>
    );
  }

  return <Outside botUsername={state.botUsername} devAuth={state.devAuth} onDevLogin={finish} />;
}

function Outside({ botUsername, devAuth, onDevLogin }: { botUsername: string; devAuth: boolean; onDevLogin: (token: string) => Promise<void> }) {
  const { t } = useI18n();
  const [id, setId] = useState("100001");
  const [name, setName] = useState("Dev");
  const [busy, setBusy] = useState(false);
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="glow-uv pointer-events-none absolute inset-0" aria-hidden />
      <main className="relative mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center gap-10 px-5 py-12 [&>*]:min-w-0">
        <div>
          <LogoMark size={44} />
          <h1 className="mt-6 text-balance text-[32px] leading-[1.08] sm:text-[44px]">{t.gate.openTitle}</h1>
          <p className="mt-4 max-w-lg text-[16px] text-mist">{t.gate.openText}</p>
          {botUsername && (
            <a href={`https://t.me/${botUsername}`} className="btn-primary mt-7 whitespace-normal px-6 py-3 text-center text-[15px]">
              {t.gate.openBtn}
            </a>
          )}
        </div>
        <Timeline />
        {devAuth && (
          <form
            className="panel space-y-3 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const r = await api<{ token: string }>("/api/auth/dev", { body: { id: Number(id), first_name: name } });
                await onDevLogin(r.token);
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="text-[14px] font-semibold text-warn">{t.gate.devTitle}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input className="field" value={id} onChange={(e) => setId(e.target.value)} aria-label={t.gate.devId} inputMode="numeric" />
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label={t.gate.devName} />
              <button className="btn-light" disabled={busy}>{t.gate.devBtn}</button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
