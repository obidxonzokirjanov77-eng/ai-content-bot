"use client";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useState } from "react";

type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };
const Ctx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-3), { id, kind, text }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className="panel pointer-events-auto flex max-w-sm animate-pop items-start gap-3 !rounded-card bg-[#140d24]/90 px-4 py-3 text-[14px] shadow-2xl"
          >
            {t.kind === "ok" ? (
              <CircleCheck size={18} className="mt-0.5 shrink-0 text-ok" />
            ) : t.kind === "error" ? (
              <CircleX size={18} className="mt-0.5 shrink-0 text-danger" />
            ) : (
              <Info size={18} className="mt-0.5 shrink-0 text-uv-soft" />
            )}
            <span className="flex-1">{t.text}</span>
            <button
              className="text-haze hover:text-chalk"
              aria-label="Close"
              onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx);
}
