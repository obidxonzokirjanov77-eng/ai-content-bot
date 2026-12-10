"use client";
/** Thin, safe wrappers around Telegram.WebApp (https://core.telegram.org/bots/webapps). Every call degrades gracefully outside Telegram. */

type Haptic = {
  impactOccurred(style: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
  notificationOccurred(type: "error" | "success" | "warning"): void;
  selectionChanged(): void;
};

export type WebApp = {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name: string; language_code?: string }; start_param?: string };
  version: string;
  platform: string;
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  setBottomBarColor?(c: string): void;
  disableVerticalSwipes?(): void;
  enableVerticalSwipes?(): void;
  openLink(url: string, opts?: { try_instant_view?: boolean }): void;
  openTelegramLink(url: string): void;
  openInvoice(url: string, cb?: (status: "paid" | "cancelled" | "failed" | "pending") => void): void;
  showConfirm(message: string, cb?: (ok: boolean) => void): void;
  showAlert(message: string, cb?: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback: Haptic;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

export function tgApp(): WebApp | null {
  if (typeof window === "undefined") return null;
  const wa = window.Telegram?.WebApp;
  return wa && wa.initData ? wa : null;
}

const at = (v: string) => {
  const wa = tgApp();
  try {
    return !!wa && wa.isVersionAtLeast(v);
  } catch {
    return false;
  }
};

export function haptic(kind: "success" | "error" | "warning" | "light" | "select") {
  const h = tgApp()?.HapticFeedback;
  if (!h || !at("6.1")) return;
  try {
    if (kind === "select") h.selectionChanged();
    else if (kind === "light") h.impactOccurred("light");
    else h.notificationOccurred(kind);
  } catch {}
}

export function confirmAsk(message: string): Promise<boolean> {
  const wa = tgApp();
  if (wa && at("6.2")) return new Promise((res) => wa.showConfirm(message, (ok) => res(!!ok)));
  return Promise.resolve(window.confirm(message));
}

export function openLink(url: string) {
  const wa = tgApp();
  if (!wa) return void window.open(url, "_blank", "noopener");
  if (/^https:\/\/t\.me\//.test(url)) wa.openTelegramLink(url);
  else wa.openLink(url);
}

export function openInvoice(url: string): Promise<"paid" | "cancelled" | "failed" | "pending"> {
  const wa = tgApp();
  if (wa && at("6.1")) return new Promise((res) => wa.openInvoice(url, (s) => res(s)));
  window.open(url, "_blank", "noopener");
  return Promise.resolve("pending");
}

/** Applies the brand colours to Telegram's chrome and disables swipe-to-close (needed for scrollable chat/calendar). */
export function initChrome() {
  const wa = tgApp();
  if (!wa) return;
  try {
    wa.ready();
    wa.expand();
    if (at("6.1")) {
      wa.setHeaderColor("#000000");
      wa.setBackgroundColor("#000000");
    }
    if (at("7.10")) wa.setBottomBarColor?.("#000000");
    if (at("7.7")) wa.disableVerticalSwipes?.();
  } catch {}
}
