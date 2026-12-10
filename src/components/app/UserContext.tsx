"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { api } from "@/lib/client";

export type MeResponse = {
  user: {
    id: string;
    telegramId: number;
    name: string;
    username: string | null;
    photoUrl: string | null;
    role: "USER" | "ADMIN";
    locale: string;
    outputLanguage: "uz" | "ru" | "en";
    niche: string | null;
    bio: string | null;
    brandVoice: string | null;
    botReminders: boolean;
    createdAt: string;
    plan: { code: string; name: string; features: string[] };
    planExpiresAt: string | null;
    teamId: string | null;
    teamRole: string | null;
  };
  usage: Usage;
};

export type AppUser = MeResponse["user"] & { planCode: string; planName: string; features: string[] };
export type Usage = { used: number; limit: number; remaining: number; resetsAt: string };

const toAppUser = (u: MeResponse["user"]): AppUser => ({ ...u, planCode: u.plan.code, planName: u.plan.name, features: u.plan.features });

const Ctx = createContext<{
  user: AppUser;
  usage: Usage;
  setUsage: (u: Usage) => void;
  refresh: () => Promise<MeResponse | null>;
} | null>(null);

export function UserProvider({ initial, children }: { initial: MeResponse; children: React.ReactNode }) {
  const [user, setUser] = useState(() => toAppUser(initial.user));
  const [usage, setUsage] = useState(initial.usage);
  const refresh = useCallback(async () => {
    try {
      const me = await api<MeResponse>("/api/me");
      setUser(toAppUser(me.user));
      setUsage(me.usage);
      return me;
    } catch {
      return null;
    }
  }, []);
  return <Ctx.Provider value={{ user, usage, setUsage, refresh }}>{children}</Ctx.Provider>;
}

export function useAppUser() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppUser must be used inside UserProvider");
  return v;
}
