import { isHotspot, median } from './metrics';
import type { FileInsight } from './types';

export type FileKind = 'source' | 'test' | 'generated';

const GENERATED = [
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|go\.sum|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock|Package\.resolved)$/,
  /\.snap$/,
  /(^|\/)(__snapshots__|snapshots)\//,
  /\.min\.(js|css)$/,
  /(^|\/)(dist|vendor|node_modules)\//,
  /\.generated\.[^/]+$/,
  /\.pb\.go$|_pb2(_grpc)?\.py$/,
];
const TEST = [/(^|\/)(__tests__|tests?|spec|e2e)\//, /\.(test|spec)\.[^/]+$/, /_tests?\.(go|py|rs)$/, /(^|\/)test_[^/]+\.py$/];

export function fileKind(path: string): FileKind {
  if (GENERATED.some((re) => re.test(path))) return 'generated';
  if (TEST.some((re) => re.test(path))) return 'test';
  return 'source';
}

export type Section = 'start' | 'then' | 'tests' | 'generated';

export const SECTIONS: { key: Section; title: string; hint: string }[] = [
  { key: 'start', title: 'Start here', hint: 'Hotspots and files outside the change’s usual scope' },
  { key: 'then', title: 'Then', hint: 'The rest of the code, prompts and docs, busiest first' },
  { key: 'tests', title: 'Tests', hint: 'Read against the code they check' },
  { key: 'generated', title: 'Generated', hint: 'Lockfiles, snapshots and build output; folded in the diff' },
];

export function section(file: FileInsight): Section {
  if (file.kind === 'generated') return 'generated';
  if (isHotspot(file) || file.unrelated) return 'start';
  return file.kind === 'test' ? 'tests' : 'then';
}

/** Files in the order to review them: by section, then the busiest and most entangled first. */
export function reviewOrder(files: FileInsight[]): FileInsight[] {
  const rank = (f: FileInsight) => SECTIONS.findIndex((s) => s.key === section(f));
  const weight = (f: FileInsight) => (f.traffic ?? 0) * Math.max(1, f.complexity ?? 1);
  return [...files].sort(
    (a, b) => rank(a) - rank(b) || weight(b) - weight(a) || b.additions + b.deletions - (a.additions + a.deletions),
  );
}

/**
 * Files that never changed in one commit with any other file of the pull request, while the others did change
 * together: likely outside the change's scope. Files with under 3 commits of history give no evidence.
 */
export function unrelatedFiles(commitsByPath: Map<string, string[]>): Set<string> {
  const sets = new Map([...commitsByPath].map(([path, oids]) => [path, new Set(oids)]));
  const sharesWithOthers = (path: string) =>
    [...sets].some(([other, oids]) => other !== path && [...(sets.get(path) as Set<string>)].some((oid) => oids.has(oid)));
  const coupled = [...sets.keys()].filter(sharesWithOthers);
  if (coupled.length < 2) return new Set();
  return new Set([...sets].filter(([path, oids]) => oids.size >= 3 && !sharesWithOthers(path)).map(([path]) => path));
}

/** Median lines added by the recent commits to these files, each commit once, merges left out. */
export function typicalAdditions(commits: { oid: string; additions: number; parents: { totalCount: number } }[]): number | null {
  const seen = new Map(commits.filter((c) => c.parents.totalCount === 1).map((c) => [c.oid, c.additions]));
  const m = median([...seen.values()]);
  return m === null ? null : Math.round(m);
}

/** How many times the usual size this pull request is; shown from 3× and 100 added lines. */
export function bloat(additions: number, typical: number | null): number | null {
  if (!typical || additions < 100) return null;
  const ratio = additions / typical;
  return ratio >= 3 ? Math.round(ratio) : null;
}
