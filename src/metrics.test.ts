import { describe, expect, it } from 'vitest';
import { complexity, countCommitsPerFile, owners } from './metrics';

describe('complexity', () => {
  it('is the median commit size, merges left out', { timeout: 30_000 }, () => {
    const commit = (files: number, parents = 1) => ({ changedFilesIfAvailable: files, parents: { totalCount: parents } });
    expect(complexity([commit(3), commit(11), commit(40), commit(1819, 2)])).toBe(11);
  });
});

describe('owners', () => {
  it('ranks people by their share of the lines blame gives them', { timeout: 30_000 }, () => {
    const range = (from: number, to: number, login: string) => ({
      startingLine: from,
      endingLine: to,
      commit: { author: { name: login, user: { login, avatarUrl: `https://a/${login}`, url: `https://github.com/${login}` } } },
    });
    const people = owners([range(1, 30, 'maya'), range(31, 40, 'dan'), range(41, 100, 'maya')]);
    expect(people.map((p) => [p.login, Math.round(p.share * 100)])).toEqual([
      ['maya', 90],
      ['dan', 10],
    ]);
  });
});

describe('countCommitsPerFile', () => {
  it('counts each commit once per file', { timeout: 30_000 }, () => {
    expect(countCommitsPerFile([['a.md', 'b.ts'], ['a.md', 'a.md']]).get('a.md')).toBe(2);
  });
});
