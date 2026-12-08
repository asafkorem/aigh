import { diffWordsWithSpace } from 'diff';

export type Span = [start: number, end: number];

/** Below this share of unchanged text, the lines were rewritten, and marking every word helps nobody. */
const MIN_SHARED = 0.3;

/**
 * The changed words of a block of removed lines against the added lines that replace it, as character
 * spans per line. The block is diffed as one text, so a sentence that moved to the next line still matches.
 */
export function wordDiff(oldLines: string[], newLines: string[]): { old: Span[][]; new: Span[][] } | null {
  const oldText = oldLines.join('\n');
  const newText = newLines.join('\n');
  const removed: Span[] = [];
  const added: Span[] = [];
  let o = 0;
  let n = 0;
  let shared = 0;
  for (const part of diffWordsWithSpace(oldText, newText)) {
    const length = part.value.length;
    if (part.added) {
      added.push([n, n + length]);
      n += length;
    } else if (part.removed) {
      removed.push([o, o + length]);
      o += length;
    } else {
      shared += visible(part.value);
      o += length;
      n += length;
    }
  }
  const longest = Math.max(visible(oldText), visible(newText));
  if (!longest || shared / longest < MIN_SHARED) return null;
  return { old: perLine(removed, oldLines), new: perLine(added, newLines) };
}

function visible(text: string): number {
  return text.replace(/\s/g, '').length;
}

function perLine(spans: Span[], lines: string[]): Span[][] {
  let start = 0;
  return lines.map((line) => {
    const end = start + line.length;
    const own: Span[] = [];
    for (const [a, b] of spans) {
      const s = Math.max(a, start) - start;
      const e = Math.min(b, end) - start;
      if (e <= s) continue;
      const text = line.slice(s, e);
      const lead = text.length - text.trimStart().length;
      const trail = text.length - text.trimEnd().length;
      if (lead + trail < text.length) own.push([s + lead, e - trail]);
    }
    start = end + 1;
    return own;
  });
}

/** Wraps each span of the element's text in a bold mark, keeping the syntax highlighting around it. */
export function markSpans(element: Element, spans: Span[]): void {
  if (!spans.length || element.querySelector('.aigh-word')) return;
  const doc = element.ownerDocument;
  const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const pieces: { node: Text; from: number; to: number }[] = [];
  let offset = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const length = node.data.length;
    for (const [a, b] of spans) {
      const from = Math.max(a, offset);
      const to = Math.min(b, offset + length);
      if (to > from) pieces.push({ node, from: from - offset, to: to - offset });
    }
    offset += length;
  }
  // From the end, so the offsets of earlier pieces in the same text node stay valid.
  for (const { node, from, to } of pieces.reverse()) {
    const range = doc.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    const mark = doc.createElement('strong');
    mark.className = 'aigh-word';
    range.surroundContents(mark);
  }
}
