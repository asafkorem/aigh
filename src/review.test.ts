import { describe, expect, it } from 'vitest';
import { movedLines, repeatedLines } from './blocks';
import { bloat, fileKind, reviewOrder, typicalAdditions, unrelatedFiles } from './review';
import type { FileInsight } from './types';

const file = (path: string, over: Partial<FileInsight> = {}): FileInsight => ({
  path,
  previousPath: null,
  status: 'modified',
  additions: 1,
  deletions: 1,
  prCommits: 1,
  traffic: 1,
  complexity: 1,
  people: null,
  peopleBy: null,
  kind: fileKind(path),
  unrelated: false,
  ...over,
});

describe('review order', () => {
  it('starts with hotspots and out-of-scope files and leaves tests and lockfiles last', { timeout: 30_000 }, () => {
    const order = reviewOrder([
      file('pnpm-lock.yaml'),
      file('src/api.test.ts'),
      file('src/util.ts', { traffic: 3 }),
      file('src/router.ts', { traffic: 40, complexity: 12 }),
      file('src/billing.ts', { unrelated: true }),
      file('prompts/agent.md', { traffic: 9 }),
    ]).map((f) => f.path);
    expect(order).toEqual(['src/router.ts', 'src/billing.ts', 'prompts/agent.md', 'src/util.ts', 'src/api.test.ts', 'pnpm-lock.yaml']);
  });
});

describe('scope creep', () => {
  it('flags the file that never changed with the others while they changed together', { timeout: 30_000 }, () => {
    const unrelated = unrelatedFiles(
      new Map([
        ['src/router.ts', ['a', 'b', 'c']],
        ['src/router.test.ts', ['a', 'c']],
        ['src/billing.ts', ['x', 'y', 'z']],
      ]),
    );
    expect([...unrelated]).toEqual(['src/billing.ts']);
  });

  it('flags nothing when no files changed together', { timeout: 30_000 }, () => {
    expect(unrelatedFiles(new Map([['a.ts', ['1', '2', '3']], ['b.ts', ['4', '5', '6']]])).size).toBe(0);
  });
});

describe('bloat', () => {
  it('compares a pull request with the usual commit to its files, each commit once', { timeout: 30_000 }, () => {
    const commit = (oid: string, additions: number) => ({ oid, additions, parents: { totalCount: 1 } });
    const typical = typicalAdditions([commit('a', 20), commit('a', 20), commit('b', 40), commit('c', 60)]);
    expect(typical).toBe(40);
    expect(bloat(412, typical)).toBe(10);
    expect(bloat(90, typical)).toBeNull();
  });
});

describe('moved and repeated code', () => {
  const lines = (file: string, ...texts: string[]) => texts.map((text) => ({ text, file }));
  const body = ['function total(items) {', '  return items.reduce((sum, item) => sum + item.price, 0);', '}'];

  it('finds a function moved to another file, re-indented', { timeout: 30_000 }, () => {
    const moved = movedLines(lines('a.ts', ...body), lines('b.ts', 'import x;', ...body.map((l) => `  ${l}`)));
    expect([...moved.removed]).toEqual([0, 1, 2]);
    expect([...moved.added]).toEqual([1, 2, 3]);
  });

  it('finds code added twice, and not code that was moved', { timeout: 30_000 }, () => {
    const added = [...lines('a.ts', ...body), ...lines('b.ts', ...body)];
    expect([...repeatedLines(added, new Set())].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(repeatedLines(added, new Set([0, 1, 2])).size).toBe(0);
  });
});
