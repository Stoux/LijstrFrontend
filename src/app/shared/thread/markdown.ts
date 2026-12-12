/**
 * The limited markdown comments allow (contract M5): `**bold**`, `*italic*`, `||spoiler||` and
 * `@username`. Parsed into nodes the template renders, never HTML, so nothing else can sneak in.
 */
export type MdNode =
  | { t: 'text'; v: string }
  | { t: 'br' }
  | { t: 'mention'; v: string }
  | { t: 'b' | 'i' | 'spoiler'; c: MdNode[] };

const MARKS: { open: string; t: 'b' | 'i' | 'spoiler' }[] = [
  { open: '||', t: 'spoiler' },
  { open: '**', t: 'b' },
  { open: '*', t: 'i' },
];

const MENTION = /^@([a-z0-9_.-]{2,32})/i;

export function parseMarkdown(text: string, depth = 0): MdNode[] {
  const nodes: MdNode[] = [];
  let plain = '';
  const flush = () => {
    if (plain) nodes.push({ t: 'text', v: plain });
    plain = '';
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\n') {
      flush();
      nodes.push({ t: 'br' });
      i++;
      continue;
    }
    if (ch === '@' && (i === 0 || /[\s(]/.test(text[i - 1]))) {
      const m = MENTION.exec(text.slice(i));
      if (m) {
        flush();
        nodes.push({ t: 'mention', v: m[1] });
        i += m[0].length;
        continue;
      }
    }
    const mark = depth < 4 ? MARKS.find((k) => text.startsWith(k.open, i)) : undefined;
    if (mark) {
      const start = i + mark.open.length;
      const end = closing(text, start, mark.open);
      if (end > start) {
        flush();
        nodes.push({ t: mark.t, c: parseMarkdown(text.slice(start, end), depth + 1) });
        i = end + mark.open.length;
        continue;
      }
    }
    plain += ch;
    i++;
  }
  flush();
  return nodes;
}

/** Where `mark` closes on the same line, not counting a `**` when looking for `*`. */
function closing(text: string, from: number, mark: string): number {
  let i = from;
  while (i < text.length && text[i] !== '\n') {
    if (mark === '*' && text.startsWith('**', i)) {
      const inner = closing(text, i + 2, '**');
      if (inner < 0) return -1;
      i = inner + 2;
      continue;
    }
    if (text.startsWith(mark, i)) return i;
    i++;
  }
  return -1;
}

/** The plain text of a comment (previews, aria labels): marks dropped, spoilers blanked. */
export function plainText(text: string, spoiler = '…'): string {
  const walk = (nodes: MdNode[]): string =>
    nodes
      .map((n) => {
        switch (n.t) {
          case 'text':
            return n.v;
          case 'br':
            return ' ';
          case 'mention':
            return '@' + n.v;
          case 'spoiler':
            return spoiler;
          default:
            return walk(n.c);
        }
      })
      .join('');
  return walk(parseMarkdown(text));
}

/** The `@word` being typed right before the caret, for the mention picker. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|[\s(])@([a-z0-9_.-]{0,32})$/i.exec(before);
  if (!m) return null;
  return { start: caret - m[2].length - 1, query: m[2].toLowerCase() };
}
