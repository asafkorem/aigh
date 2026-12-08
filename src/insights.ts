import { type GitHub, mapLimit } from './github';
import { type BlameRange, type HistoryNode, authors, complexity, countCommitsPerFile, owners } from './metrics';
import { fileKind, typicalAdditions, unrelatedFiles } from './review';
import type { FileInsight, Insights, Person } from './types';

export const WINDOW_MONTHS = 6;
/** Beyond this many files a review is not read file by file, and the history queries would cost minutes. */
const MAX_FILES = 300;
/** GitHub times out (502) when one query asks too much history or blame at once. */
const HISTORY_BATCH = 5;
const BLAME_BATCH = 2;

interface Pull {
  base: { ref: string };
  head: { sha: string };
  user: { login: string };
}
interface PullFile {
  filename: string;
  previous_filename?: string;
  status: string;
  additions: number;
  deletions: number;
}
interface PullCommit {
  sha: string;
  parents: unknown[];
}
interface CommitDetail {
  files?: { filename: string; previous_filename?: string }[];
}

export async function headSha(gh: GitHub, owner: string, repo: string, number: number): Promise<string> {
  return (await gh.rest<Pull>(`/repos/${owner}/${repo}/pulls/${number}`)).head.sha;
}

export async function loadInsights(gh: GitHub, owner: string, repo: string, number: number): Promise<Insights> {
  const base = `/repos/${owner}/${repo}`;
  const [pull, files, commits, viewer] = await Promise.all([
    gh.rest<Pull>(`${base}/pulls/${number}`),
    gh.restPages<PullFile>(`${base}/pulls/${number}/files?per_page=100`, 3000),
    gh.restPages<PullCommit>(`${base}/pulls/${number}/commits?per_page=100`, 250),
    gh.rest<{ login: string }>('/user'),
  ]);
  const ownCommits = commits.filter((c) => c.parents.length === 1);
  const commitFiles = await mapLimit(ownCommits, 6, async (c) => {
    const detail = await gh.rest<CommitDetail>(`${base}/commits/${c.sha}`);
    return (detail.files ?? []).flatMap((f) => [f.filename, f.previous_filename ?? f.filename]);
  });
  const perFile = countCommitsPerFile(commitFiles);

  const shown = files.slice(0, MAX_FILES);
  // A file's past lives on the base branch under its old name; an added file has none.
  const basePaths = [...new Set(shown.filter((f) => f.status !== 'added').map((f) => f.previous_filename ?? f.filename))];
  const since = new Date();
  since.setMonth(since.getMonth() - WINDOW_MONTHS);
  const [history, blame] = await Promise.all([
    fileHistory(gh, owner, repo, pull.base.ref, basePaths, since),
    fileBlame(gh, owner, repo, pull.base.ref, basePaths),
  ]);

  const unrelated = unrelatedFiles(new Map([...history].map(([path, h]) => [path, h.nodes.map((n) => n.oid)])));
  const insightFiles: FileInsight[] = shown.map((f) => {
    const basePath = f.status === 'added' ? null : (f.previous_filename ?? f.filename);
    const past = basePath ? history.get(basePath) : undefined;
    const blamed = basePath ? blame.get(basePath) : undefined;
    const recent = past?.nodes.length ? authors(past.nodes) : null;
    return {
      path: f.filename,
      previousPath: f.previous_filename ?? null,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      prCommits: perFile.get(f.filename) ?? 0,
      traffic: past ? past.totalCount : null,
      complexity: past ? complexity(past.nodes) : null,
      people: blamed?.length ? blamed : recent,
      peopleBy: blamed?.length ? 'blame' : recent ? 'commits' : null,
      kind: fileKind(f.filename),
      unrelated: basePath ? unrelated.has(basePath) : false,
    };
  });
  return {
    owner,
    repo,
    number,
    baseRef: pull.base.ref,
    windowMonths: WINDOW_MONTHS,
    prCommits: ownCommits.length,
    additions: files.reduce((sum, f) => sum + f.additions, 0),
    deletions: files.reduce((sum, f) => sum + f.deletions, 0),
    files: insightFiles,
    truncated: files.length > shown.length,
    typicalAdditions: typicalAdditions([...history.values()].flatMap((h) => h.nodes)),
    author: pull.user.login,
    viewer: viewer.login,
  };
}

interface History {
  totalCount: number;
  nodes: (HistoryNode & { oid: string; additions: number })[];
}

function fileHistory(gh: GitHub, owner: string, repo: string, rev: string, paths: string[], since: Date) {
  return perPath<History>(gh, owner, repo, rev, paths, HISTORY_BATCH, since, (i) =>
    `f${i}: history(path: $p${i}, since: $since, first: 100) { totalCount nodes { oid additions changedFilesIfAvailable parents { totalCount } author { name user { login avatarUrl url } } } }`,
  );
}

async function fileBlame(gh: GitHub, owner: string, repo: string, rev: string, paths: string[]) {
  const blame = await perPath<{ ranges: BlameRange[] }>(gh, owner, repo, rev, paths, BLAME_BATCH, null, (i) =>
    `f${i}: blame(path: $p${i}) { ranges { startingLine endingLine commit { author { name user { login avatarUrl url } } } } }`,
  );
  return new Map<string, Person[]>([...blame].map(([path, b]) => [path, owners(b.ranges)]));
}

/** Asks one field per path on the base branch's commit, a few paths per query; a failed batch retries path by path. */
async function perPath<T>(
  gh: GitHub,
  owner: string,
  repo: string,
  rev: string,
  paths: string[],
  batchSize: number,
  since: Date | null,
  field: (i: number) => string,
): Promise<Map<string, T>> {
  const ask = async (batch: string[]) => {
    const params = batch.map((_, i) => `$p${i}: String!`).join(', ');
    const query = `query($owner: String!, $name: String!, $rev: String!${since ? ', $since: GitTimestamp!' : ''}, ${params}) {
      repository(owner: $owner, name: $name) { object(expression: $rev) { ... on Commit { ${batch.map((_, i) => field(i)).join('\n')} } } }
    }`;
    const variables: Record<string, unknown> = { owner, name: repo, rev, ...Object.fromEntries(batch.map((p, i) => [`p${i}`, p])) };
    if (since) variables.since = since.toISOString();
    const data = await gh.graphql<{ repository: { object: Record<string, T | null> | null } }>(query, variables);
    return batch.map((path, i) => [path, data.repository.object?.[`f${i}`] ?? null] as const);
  };
  const batches: string[][] = [];
  for (let i = 0; i < paths.length; i += batchSize) batches.push(paths.slice(i, i + batchSize));
  const answers = await mapLimit(batches, 3, async (batch) => {
    try {
      return await ask(batch);
    } catch {
      return (await mapLimit(batch, 2, (path) => ask([path]).catch(() => [[path, null] as const]))).flat();
    }
  });
  const result = new Map<string, T>();
  for (const [path, value] of answers.flat()) if (value) result.set(path, value);
  return result;
}
