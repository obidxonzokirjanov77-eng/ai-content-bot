import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/" className="mb-8 inline-flex items-center gap-2.5" aria-label="AI CONTENT">
        <LogoMark />
        <span className="font-display text-[15px] font-semibold">AI CONTENT</span>
      </Link>
      {children}
    </main>
  );
}
