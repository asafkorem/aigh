/** Where things are on GitHub's diff pages. GitHub serves two layouts; each selector says which it is for. */

export type Kind = 'add' | 'del' | 'ctx';

export interface DiffLine {
  kind: Kind;
  /** The element whose text is the line's code, without its + or − marker. */
  text: HTMLElement;
}

export interface Run {
  removed: DiffLine[];
  added: DiffLine[];
}

const LAYOUTS: { cell: string; text: string; kind: (cell: Element) => Kind }[] = [
  // The classic diff (pull request "Files changed", commits, compare).
  {
    cell: 'td.blob-code',
    text: '.blob-code-inner',
    kind: (cell) =>
      cell.classList.contains('blob-code-addition') ? 'add' : cell.classList.contains('blob-code-deletion') ? 'del' : 'ctx',
  },
  // The React diff (pull request "Changes").
  {
    cell: 'td.diff-text-cell',
    text: '.diff-text-inner',
    kind: (cell) => {
      const classes = `${cell.className} ${cell.querySelector('code')?.className ?? ''}`;
      return /\baddition\b/.test(classes) ? 'add' : /\bdeletion\b/.test(classes) ? 'del' : 'ctx';
    },
  },
];

function linesOfRow(row: Element): DiffLine[] {
  const lines: DiffLine[] = [];
  for (const layout of LAYOUTS) {
    for (const cell of row.querySelectorAll(layout.cell)) {
      const text = cell.querySelector<HTMLElement>(layout.text);
      if (text) lines.push({ kind: layout.kind(cell), text });
    }
  }
  return lines;
}

/**
 * Each block of removed lines with the added lines that replace it. A context line, a hunk header or another
 * file ends a block; in the split view a row holds a removed and an added line side by side.
 */
export function changeRuns(root: ParentNode): Run[] {
  const runs: Run[] = [];
  let run: Run | null = null;
  let runTable: Element | null = null;
  for (const row of root.querySelectorAll('tr')) {
    const lines = linesOfRow(row);
    const changed = lines.length > 0 && lines.every((l) => l.kind !== 'ctx');
    const table = row.closest('table');
    if (run && (!changed || table !== runTable)) {
      runs.push(run);
      run = null;
    }
    if (!changed) continue;
    run ??= { removed: [], added: [] };
    runTable = table;
    for (const line of lines) (line.kind === 'del' ? run.removed : run.added).push(line);
  }
  if (run) runs.push(run);
  return runs;
}

export interface ChangedLine extends DiffLine {
  /** The file's diff the line belongs to. */
  file: string;
}

const tableIds = new WeakMap<Element, string>();

/** Every removed and added line on the page, in order, with the file it belongs to. */
export function changedLines(root: ParentNode): ChangedLine[] {
  const lines: ChangedLine[] = [];
  for (const row of root.querySelectorAll('tr')) {
    const table = row.closest('table');
    if (!table) continue;
    if (!tableIds.has(table)) tableIds.set(table, table.getAttribute('data-diff-anchor') ?? `table-${Math.random()}`);
    for (const line of linesOfRow(row)) if (line.kind !== 'ctx') lines.push({ ...line, file: tableIds.get(table) as string });
  }
  return lines;
}

/** The classic header's button that folds a file's diff, when the diff is open. */
export function openFoldButton(header: FileHeader): HTMLButtonElement | null {
  return header.element.closest('.file-header')?.querySelector<HTMLButtonElement>('button.js-details-target[aria-expanded="true"]') ?? null;
}

export interface FileHeader {
  element: HTMLElement;
  /** Chips go inside the classic header's info row, and right after the React header's title. */
  place: 'append' | 'after';
}

export function fileHeaders(paths: string[]): Map<string, FileHeader> {
  const found = new Map<string, FileHeader>();
  const wanted = new Set(paths);
  for (const header of document.querySelectorAll<HTMLElement>('.file-header[data-path]')) {
    const path = header.dataset.path as string;
    if (!wanted.delete(path)) continue;
    found.set(path, { element: header.querySelector<HTMLElement>('.file-info') ?? header, place: 'append' });
  }
  if (!wanted.size) return found;
  // The React diff names each file by its path as a heading's text.
  const walker = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node && wanted.size; node = walker.nextNode()) {
    const text = node.nodeValue?.replace(/[‎‏]/g, '').trim();
    const parent = node.parentElement;
    if (!text || !parent || !wanted.has(text) || parent.closest('.aigh-panel, .aigh-chips')) continue;
    wanted.delete(text);
    found.set(text, { element: parent.closest<HTMLElement>('h3, h2') ?? parent, place: 'after' });
  }
  return found;
}

/** The element the panel goes right before: the list of files. */
export function panelAnchor(headers: HTMLElement[]): HTMLElement | null {
  const classic = document.getElementById('files');
  if (classic) return classic;
  const [first, second] = headers;
  if (!first) return null;
  if (second) {
    let list: HTMLElement | null = first.parentElement;
    while (list && !list.contains(second)) list = list.parentElement;
    if (list) return list;
  }
  return first.closest<HTMLElement>('[id^="diff-"]') ?? first.parentElement;
}

export async function fileAnchor(path: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path));
  return `diff-${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
