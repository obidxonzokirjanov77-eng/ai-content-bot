import "@fontsource-variable/manrope";
import "@fontsource-variable/unbounded";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { ToastProvider } from "@/components/ui/Toast";
import { I18nProvider } from "@/i18n/client";

export const metadata: Metadata = {
  title: "AI CONTENT",
  description: "Telegram Mini App: AI ideas, scripts and content plans for Reels, TikTok and Shorts.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz">
      <body>
        <Script src="https://telegram.org/js/telegram-web-app.js?64" strategy="beforeInteractive" />
        <I18nProvider>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
