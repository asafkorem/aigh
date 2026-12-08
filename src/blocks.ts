/** Blocks of lines a pull request moved rather than changed, and blocks it added more than once. */

export interface Line {
  text: string;
  /** The file the line belongs to: a moved block's two halves are compared in order within each file. */
  file: string;
}

/** Shorter blocks match by chance: braces, blank lines, `return`. */
const MIN_LINES = 3;
const MIN_CHARS = 40;

function key(text: string): string {
  return text.trim();
}

/** Indexes of the runs of at least MIN_LINES lines that `a` and `b` share verbatim, in order. */
function sharedRuns(a: Line[], b: Line[], sameList: boolean): { a: Set<number>; b: Set<number> } {
  const at = new Map<string, number[]>();
  b.forEach((line, j) => {
    const k = key(line.text);
    if (k) at.set(k, [...(at.get(k) ?? []), j]);
  });
  const inA = new Set<number>();
  const inB = new Set<number>();
  for (let i = 0; i < a.length; i++) {
    if (key(a[i].text).length < 3) continue;
    for (const j of at.get(key(a[i].text)) ?? []) {
      if (sameList && j <= i) continue;
      let n = 0;
      let lines = 0;
      let chars = 0;
      while (
        i + n < a.length &&
        j + n < b.length &&
        (!sameList || i + n < j) &&
        a[i + n].file === a[i].file &&
        b[j + n].file === b[j].file &&
        key(a[i + n].text) === key(b[j + n].text)
      ) {
        const length = key(a[i + n].text).length;
        chars += length;
        if (length) lines++;
        n++;
      }
      if (lines >= MIN_LINES && chars >= MIN_CHARS) {
        for (let k = 0; k < n; k++) {
          inA.add(i + k);
          inB.add(j + k);
        }
      }
    }
  }
  return { a: inA, b: inB };
}

/** Removed lines that reappear unchanged as added lines elsewhere: the code moved. */
export function movedLines(removed: Line[], added: Line[]): { removed: Set<number>; added: Set<number> } {
  const runs = sharedRuns(removed, added, false);
  return { removed: runs.a, added: runs.b };
}

/** Added lines that the pull request adds again elsewhere: copied code. */
export function repeatedLines(added: Line[], moved: Set<number>): Set<number> {
  // A moved line is no copy; a text no line has keeps it from matching.
  const fresh = added.map((line, i) => (moved.has(i) ? { ...line, text: `\u0000${i}` } : line));
  const runs = sharedRuns(fresh, fresh, true);
  return new Set([...runs.a, ...runs.b]);
}
