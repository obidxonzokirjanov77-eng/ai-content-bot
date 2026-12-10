import Link from "next/link";

/** Mark: two clips on a track with a playhead — the product's editing-timeline motif. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#120A24" stroke="rgba(255,255,255,.14)" />
      <rect x="6" y="9" width="11" height="5" rx="2.5" fill="#9B6CFF" />
      <rect x="12" y="18" width="14" height="5" rx="2.5" fill="#F7F5FF" />
      <rect x="19.2" y="5" width="1.6" height="22" rx=".8" fill="#C4AAFF" />
    </svg>
  );
}

export function Logo({ href = "/", compact, wordmarkClass = "" }: { href?: string; compact?: boolean; wordmarkClass?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2.5" aria-label="AI CONTENT">
      <LogoMark />
      {!compact && <span className={`whitespace-nowrap font-display text-[15px] font-semibold tracking-[-0.01em] ${wordmarkClass}`}>AI CONTENT</span>}
    </Link>
  );
}
