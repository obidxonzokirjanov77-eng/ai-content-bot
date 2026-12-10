import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <LogoMark size={44} />
      <h1 className="text-[64px] leading-none tabular">404</h1>
      <p className="text-mist">Sahifa topilmadi. Page not found.</p>
      <Link href="/" className="btn-light">AI CONTENT</Link>
    </div>
  );
}
