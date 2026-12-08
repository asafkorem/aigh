import type { FileInsight, Person } from './types';

type Author = { name: string | null; user: { login: string; avatarUrl: string; url: string } | null } | null;

export interface HistoryNode {
  changedFilesIfAvailable: number | null;
  parents: { totalCount: number };
  author?: Author;
}

export interface BlameRange {
  startingLine: number;
  endingLine: number;
  commit: { author: Author };
}

/** A file is a hotspot when it changes often and its commits tend to touch many files. */
export const HOTSPOT = { traffic: 20, complexity: 10 };

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median files changed per commit, merges left out: a merge counts every file it brings in. */
export function complexity(nodes: HistoryNode[]): number | null {
  const sizes = nodes
    .filter((n) => n.parents.totalCount === 1 && n.changedFilesIfAvailable)
    .map((n) => n.changedFilesIfAvailable as number);
  const m = median(sizes);
  return m === null ? null : Math.round(m);
}

/** People by their share of the file's lines today. */
export function owners(ranges: BlameRange[]): Person[] {
  return byShare(ranges.map((r) => [r.commit.author, r.endingLine - r.startingLine + 1]));
}

/** People by their share of the file's recent commits: for a file too large for GitHub to blame. */
export function authors(nodes: HistoryNode[]): Person[] {
  return byShare(nodes.map((n) => [n.author ?? null, 1]));
}

function byShare(weights: [Author, number][]): Person[] {
  const byKey = new Map<string, Person>();
  let total = 0;
  for (const [author, weight] of weights) {
    total += weight;
    const user = author?.user ?? null;
    const key = user?.login ?? author?.name ?? 'unknown';
    const person = byKey.get(key) ?? {
      login: user?.login ?? null,
      name: user?.login ?? author?.name ?? 'Unknown',
      avatarUrl: user?.avatarUrl ?? null,
      url: user?.url ?? null,
      lines: 0,
      share: 0,
    };
    person.lines += weight;
    byKey.set(key, person);
  }
  return [...byKey.values()]
    .map((p) => ({ ...p, share: total ? p.lines / total : 0 }))
    .sort((a, b) => b.lines - a.lines);
}

export function countCommitsPerFile(commitFiles: string[][]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const files of commitFiles) for (const file of new Set(files)) counts.set(file, (counts.get(file) ?? 0) + 1);
  return counts;
}

export function isHotspot(file: Pick<FileInsight, 'traffic' | 'complexity'>): boolean {
  return (file.traffic ?? 0) >= HOTSPOT.traffic && (file.complexity ?? 0) >= HOTSPOT.complexity;
}

export function complexityLevel(value: number): 'low' | 'medium' | 'high' {
  return value > 20 ? 'high' : value > 8 ? 'medium' : 'low';
}
