export interface Person {
  login: string | null;
  name: string;
  avatarUrl: string | null;
  url: string | null;
  lines: number;
  share: number;
}

export interface FileInsight {
  path: string;
  previousPath: string | null;
  status: string;
  additions: number;
  deletions: number;
  /** The pull request's own commits (merges left out) that touched the file. */
  prCommits: number;
  /** Commits that touched the file on the base branch within the window. */
  traffic: number | null;
  /** Median number of files changed by those commits. */
  complexity: number | null;
  /** Owners of the file's current lines on the base branch, by blame, or its recent authors where blame is empty. */
  people: Person[] | null;
  peopleBy: 'blame' | 'commits' | null;
  kind: 'source' | 'test' | 'generated';
  /** Never changed in one commit with the pull request's other files, while they changed together. */
  unrelated: boolean;
}

export interface Insights {
  owner: string;
  repo: string;
  number: number;
  baseRef: string;
  windowMonths: number;
  prCommits: number;
  additions: number;
  deletions: number;
  files: FileInsight[];
  /** True when the pull request has more files than the insights cover. */
  truncated: boolean;
  /** Median lines added by recent commits to these files. */
  typicalAdditions: number | null;
  author: string;
  viewer: string;
}

/** not-connected: no GitHub CLI login reached the extension; signed-out: the same, and signing in with GitHub is offered. */
export type ErrorKind = 'not-connected' | 'signed-out' | 'failed';

export type InsightsResponse = { ok: true; insights: Insights } | { ok: false; error: ErrorKind; message?: string };

export type CommentResponse = { ok: true; url: string } | { ok: false; error: ErrorKind; message?: string };

export type SignInStart = { ok: true; userCode: string; verificationUri: string; interval: number } | { ok: false; message: string };

export type SignInPoll = { status: 'pending'; interval: number } | { status: 'done' } | { status: 'failed'; message: string };

export type Message =
  | { type: 'insights'; owner: string; repo: string; number: number }
  | { type: 'comment'; owner: string; repo: string; number: number; body: string }
  | { type: 'sign-in' }
  | { type: 'sign-in-poll'; interval: number };
