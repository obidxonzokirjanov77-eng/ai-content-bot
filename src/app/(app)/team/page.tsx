"use client";
import { Copy, Crown, Link2, LogOut, Send, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { EmptyState, PageHeader, Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { confirmAsk, haptic, openLink } from "@/lib/tg";

type Team = {
  id: string;
  name: string;
  myRole: string;
  maxMembers: number;
  members: { id: string; userId: string; name: string; username: string | null; photoUrl: string | null; role: string }[];
  invites: { id: string; code: string; role: string; uses: number; link: string }[];
};

function TeamInner() {
  const { t } = useI18n();
  const { user, refresh } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const joinParam = useSearchParams().get("join");
  const [team, setTeam] = useState<Team | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState(joinParam ?? "");
  const [role, setRole] = useState<"EDITOR" | "VIEWER">("EDITOR");

  const load = useCallback(() => api<{ team: Team | null }>("/api/team").then((r) => setTeam(r.team)).catch(() => setTeam(null)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, okText?: string) {
    setBusy(true);
    try {
      await fn();
      if (okText) toast("ok", okText);
      haptic("success");
      await Promise.all([load(), refresh()]);
      return true;
    } catch (e) {
      const msg = (e as { message?: string }).message;
      toast("error", msg === "already_in_team" ? t.errors.CONFLICT : msg === "team_full" ? t.errors.CONFLICT : errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const share = (link: string) => openLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t.team.shareText)}`);
  const copy = async (link: string) => {
    await navigator.clipboard.writeText(link);
    toast("ok", t.common.copied);
  };

  if (team === undefined) return <div className="flex justify-center py-16"><Spinner size={22} className="text-uv-soft" /></div>;
  const isOwner = team?.myRole === "OWNER";

  return (
    <>
      <PageHeader title={t.team.title} sub={t.team.sub} />
      {!team && (
        <div className="space-y-5">
          <form
            className="panel space-y-3 !rounded-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api("/api/team/join", { body: { code: code.replace(/^.*team_/, "") } }), t.team.joined);
            }}
          >
            <h2 className="text-[16px]">{t.team.joinTitle}</h2>
            <div className="flex gap-2">
              <input className="field" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.team.joinCode} aria-label={t.team.joinCode} required minLength={6} />
              <button className="btn-primary" disabled={busy}>{t.team.joinBtn}</button>
            </div>
          </form>
          {user.features.includes("team") ? (
            <form
              className="panel space-y-3 !rounded-card p-5"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => api("/api/team", { body: { name } }), t.common.saved);
              }}
            >
              <h2 className="text-[16px]">{t.team.createTitle}</h2>
              <div className="flex gap-2">
                <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.team.teamName} aria-label={t.team.teamName} required minLength={2} maxLength={80} />
                <button className="btn-primary" disabled={busy}>{busy && <Spinner />} {t.team.create}</button>
              </div>
            </form>
          ) : (
            <EmptyState title={t.team.businessOnly} />
          )}
        </div>
      )}

      {team && (
        <div className="space-y-5">
          <section className="panel !rounded-card p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="truncate text-[18px]">{team.name}</h2>
              <span className="text-[12.5px] text-haze">{fmt(t.team.limit, { n: team.maxMembers })}</span>
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {team.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  {m.photoUrl ? (
                    <img src={m.photoUrl} alt="" className="h-9 w-9 rounded-full bg-white/[0.06] object-cover" />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.07] font-semibold">{m.name.slice(0, 1).toUpperCase()}</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-semibold">
                      {m.name} {m.role === "OWNER" && <Crown size={14} className="text-warn" />}
                    </p>
                    {m.username && <p className="truncate text-[12.5px] text-mist">@{m.username}</p>}
                  </div>
                  {isOwner && m.role !== "OWNER" ? (
                    <>
                      <select
                        className="field !w-auto !py-1.5 text-[13px]"
                        value={m.role}
                        aria-label={t.team.role}
                        onChange={(e) => run(() => api(`/api/team/members/${m.id}`, { method: "PATCH", body: { role: e.target.value } }))}
                      >
                        <option value="EDITOR" className="bg-[#120a24]">{t.team.roles.EDITOR}</option>
                        <option value="VIEWER" className="bg-[#120a24]">{t.team.roles.VIEWER}</option>
                      </select>
                      <button
                        className="btn-quiet !p-2 hover:!text-danger"
                        aria-label={t.team.remove}
                        onClick={async () => (await confirmAsk(t.common.confirmDelete)) && run(() => api(`/api/team/members/${m.id}`, { method: "DELETE" }))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  ) : (
                    <span className="chip">{t.team.roles[m.role as "OWNER"]}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {isOwner && (
            <section className="panel space-y-4 !rounded-card p-5">
              <div>
                <h2 className="flex items-center gap-2 text-[16px]"><Link2 size={17} className="text-uv-soft" /> {t.team.inviteLinks}</h2>
                <p className="mt-1 text-[13.5px] text-mist">{t.team.linkHint}</p>
              </div>
              <div className="flex gap-2">
                <select className="field !w-auto" value={role} onChange={(e) => setRole(e.target.value as "EDITOR" | "VIEWER")} aria-label={t.team.role}>
                  <option value="EDITOR" className="bg-[#120a24]">{t.team.roles.EDITOR}</option>
                  <option value="VIEWER" className="bg-[#120a24]">{t.team.roles.VIEWER}</option>
                </select>
                <button className="btn-primary flex-1" disabled={busy} onClick={() => run(() => api("/api/team/invites", { body: { role } }))}>
                  {t.team.createLink}
                </button>
              </div>
              {team.invites.length > 0 && (
                <ul className="space-y-2">
                  {team.invites.map((i) => (
                    <li key={i.id} className="tile p-3">
                      <p className="break-all text-[13px] text-chalk/90">{i.link || i.code}</p>
                      <p className="mt-1 text-[12px] text-haze">{t.team.roles[i.role as "EDITOR"]}, {fmt(t.team.uses, { n: i.uses })}</p>
                      <div className="-ml-2.5 mt-1.5 flex flex-wrap items-center gap-1">
                        <button className="btn-quiet btn-sm" onClick={() => copy(i.link || i.code)}><Copy size={14} /> {t.common.copy}</button>
                        {i.link && <button className="btn-quiet btn-sm" onClick={() => share(i.link)}><Send size={14} /> {t.team.shareLink}</button>}
                        <button className="btn-quiet btn-sm !text-danger" onClick={() => run(() => api(`/api/team/invites/${i.id}`, { method: "DELETE" }))}>{t.team.revoke}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {isOwner ? (
            <button className="btn-danger btn-sm" onClick={async () => (await confirmAsk(t.common.confirmDelete)) && run(() => api("/api/team", { method: "DELETE" }))}>
              <Trash2 size={15} /> {t.common.delete}
            </button>
          ) : (
            <button
              className="btn-danger btn-sm"
              onClick={async () => {
                const me = team.members.find((m) => m.userId === user.id);
                if (me && (await confirmAsk(`${t.team.leave}?`))) run(() => api(`/api/team/members/${me.id}`, { method: "DELETE" }));
              }}
            >
              <LogOut size={15} /> {t.team.leave}
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function TeamPage() {
  return (
    <Suspense>
      <TeamInner />
    </Suspense>
  );
}
