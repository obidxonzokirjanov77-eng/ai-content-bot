import { ToolPageClient } from "@/components/tools/ToolPage";
import { TOOLS } from "@/lib/tools/meta";

// Every tool page is built ahead of time and served from the CDN, so it opens instantly.
export function generateStaticParams() {
  return TOOLS.map((t) => ({ toolId: t.id }));
}

export default function ToolPage() {
  return <ToolPageClient />;
}
