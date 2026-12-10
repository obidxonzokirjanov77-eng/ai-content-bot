"use client";
import { BarChart3, Bookmark, ChevronRight, CreditCard, FileText, Settings, Shield, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAppUser } from "@/components/app/UserContext";
import { Spinner, useErrorText } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/client";
import { haptic } from "@/lib/tg";

function Row({ href, icon: I, label, hint }: { href: string; icon: LucideIcon; label: string; hint?: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 active:bg-white/[0.04]">
      <I size={18} className="text-uv-soft" strokeWidth={1.75} />
      <span className="flex-1 text-[15px]">{label}</span>
      {hint && <span className="text-[13px] text-haze">{hint}</span>}
      <ChevronRight size={16} className="text-haze" />
    </Link>
  );
}

export default function ProfilePage() {
  const { t } = useI18n();
  const { user, refresh } = useAppUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [f, setF] = useState({ niche: user.niche ?? "", brandVoice: user.brandVoice ?? "", bio: user.bio ?? "" });
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/me", { method: "PATCH", body: f });
      await refresh();
      haptic("success");
      toast("ok", t.common.saved);
    } catch (err) {
      toast("error", errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        {user.photoUrl ? (
          <img src={user.photoUrl} alt="" className="h-16 w-16 rounded-full bg-white/[0.06] object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-uv to-uv-deep font-display text-[22px] font-semibold">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-[22px]">{user.name}</h1>
          <p className="text-[13.5px] text-mist">
            {user.username ? `@${user.username}` : t.profile.telegram}, ID {user.telegramId}
          </p>
          <span className="chip mt-2 border-uv/40 text-uv-soft">{user.planName}</span>
        </div>
      </div>

      <nav className="panel divide-y divide-white/[0.06] overflow-hidden !rounded-card p-0">
        <Row href="/library" icon={Bookmark} label={t.nav.library} />
        <Row href="/billing" icon={CreditCard} label={t.nav.billing} hint={user.planName} />
        <Row href="/team" icon={Users} label={t.nav.team} />
        <Row href="/stats" icon={BarChart3} label={t.nav.stats} />
        <Row href="/settings" icon={Settings} label={t.nav.settings} />
        {user.role === "ADMIN" && <Row href="/admin" icon={Shield} label={t.nav.admin} />}
      </nav>

      <form onSubmit={save} className="panel space-y-4 !rounded-card p-5">
        <div>
          <h2 className="text-[17px]">{t.profile.title}</h2>
          <p className="mt-1 text-[13.5px] text-mist">{t.profile.sub}</p>
        </div>
        <div>
          <label className="label" htmlFor="p-niche">{t.profile.niche}</label>
          <input id="p-niche" className="field" maxLength={200} placeholder={t.profile.nichePh} value={f.niche} onChange={(e) => setF((s) => ({ ...s, niche: e.target.value }))} />
        </div>
        <div>
          <label className="label" htmlFor="p-voice">{t.profile.brandVoice}</label>
          <input id="p-voice" className="field" maxLength={300} placeholder={t.profile.brandVoicePh} value={f.brandVoice} onChange={(e) => setF((s) => ({ ...s, brandVoice: e.target.value }))} />
        </div>
        <div>
          <label className="label" htmlFor="p-bio">{t.profile.bio}</label>
          <textarea id="p-bio" className="field min-h-[90px]" maxLength={1000} value={f.bio} onChange={(e) => setF((s) => ({ ...s, bio: e.target.value }))} />
        </div>
        <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />} {t.common.save}</button>
      </form>

      <div className="flex justify-center gap-5 pb-2 text-[13px] text-haze">
        <Link href="/privacy" className="inline-flex items-center gap-1.5"><FileText size={13} /> {t.landing.privacy}</Link>
        <Link href="/terms" className="inline-flex items-center gap-1.5"><FileText size={13} /> {t.landing.terms}</Link>
      </div>
    </div>
  );
}
