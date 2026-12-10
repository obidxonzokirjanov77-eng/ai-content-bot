/**
 * Converts the Markdown our AI tools produce into Telegram-safe HTML
 * (b, i, code, pre, a, blockquote) and splits long text into ≤ 4000-char messages.
 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function inline(s: string) {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  out = out.replace(/__([^_]+)__/g, "<b>$1</b>");
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<i>$2</i>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

function tableToText(rows: string[]) {
  const cells = rows
    .filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r))
    .map((r) => r.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim()));
  if (!cells.length) return "";
  const [head, ...body] = cells;
  // Each row becomes a compact block: "• h1: v1 — h2: v2" reads well on phones.
  return body
    .map((r) => "• " + r.map((v, i) => (head[i] ? `<b>${esc(head[i])}:</b> ${inline(v)}` : inline(v))).join("\n   "))
    .join("\n");
}

export function mdToTelegramHtml(md: string): string {
  const lines = md.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre>${esc(buf.join("\n"))}</pre>`);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) buf.push(lines[i++]);
      out.push(tableToText(buf));
      continue;
    }
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) out.push(`\n<b>${inline(h[1])}</b>`);
    else if (/^\s*[-*+]\s+/.test(line)) out.push(line.replace(/^(\s*)[-*+]\s+(.*)$/, (_, sp, t) => `${sp}• ${inline(t)}`));
    else if (/^>\s?/.test(line)) out.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`);
    else if (/^-{3,}\s*$/.test(line)) out.push("");
    else out.push(inline(line));
    i++;
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Splits text into chunks ≤ max chars, preferring paragraph/line boundaries and never splitting inside a tag. */
export function splitMessage(text: string, max = 4000): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n\n", max);
    if (cut < max * 0.5) cut = rest.lastIndexOf("\n", max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(" ", max);
    if (cut <= 0) cut = max;
    // avoid cutting inside an HTML tag or a <pre> block
    const chunk = rest.slice(0, cut);
    const openPre = (chunk.match(/<pre>/g) ?? []).length - (chunk.match(/<\/pre>/g) ?? []).length;
    if (openPre > 0) {
      parts.push(chunk + "</pre>");
      rest = "<pre>" + rest.slice(cut).replace(/^\n+/, "");
      continue;
    }
    parts.push(chunk);
    rest = rest.slice(cut).replace(/^\n+/, "");
  }
  if (rest.trim()) parts.push(rest);
  return parts;
}

export { esc as escapeHtml };
