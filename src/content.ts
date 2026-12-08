import { movedLines, repeatedLines } from './blocks';
import { changeRuns, changedLines, fileAnchor, fileHeaders, openFoldButton, panelAnchor } from './dom';
import type { CommentResponse, FileInsight, InsightsResponse, Message, SignInPoll, SignInStart } from './types';
import { type PanelActions, type PanelState, type SortKey, askDialog, chips, panel } from './ui';
import { markSpans, wordDiff } from './word-diff';

const COLLAPSED_KEY = 'aigh:collapsed';

let pageKey: string | null = null;
let state: PanelState = freshState();
let panelEl: HTMLElement | null = null;
let dialogEl: HTMLElement | null = null;
const folded = new Set<string>();

function freshState(): PanelState {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {}
  return { status: 'loading', sort: 'order', collapsed, anchors: new Map() };
}

function pullRequest(): { owner: string; repo: string; number: number } | null {
  const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)\/(files|changes)/);
  return match ? { owner: match[1], repo: match[2], number: Number(match[3]) } : null;
}

async function load(owner: string, repo: string, number: number, key: string): Promise<void> {
  const response = await send<InsightsResponse>({ type: 'insights', owner, repo, number });
  if (key !== pageKey) return;
  if (response.ok) {
    const anchors = new Map(await Promise.all(response.insights.files.map(async (f) => [f.path, await fileAnchor(f.path)] as const)));
    state = { ...state, status: 'ready', insights: response.insights, anchors };
  } else {
    const message = response.error === 'failed' ? `Could not load the insights: ${response.message ?? 'unknown error'}` : response.message;
    state = { ...state, status: response.error, message };
  }
  renderPanel();
}

const actions: PanelActions = {
  sortBy(sort: SortKey) {
    state = { ...state, sort };
    renderPanel();
  },
  toggle() {
    state = { ...state, collapsed: !state.collapsed };
    try {
      localStorage.setItem(COLLAPSED_KEY, state.collapsed ? '1' : '0');
    } catch {}
    renderPanel();
  },
  ask(file, button) {
    openDialog(file, button);
  },
  signIn() {
    void signIn();
  },
  confirmOnGitHub() {
    if (!state.signIn) return;
    void navigator.clipboard.writeText(state.signIn.userCode).catch(() => undefined);
    window.open(state.signIn.verificationUri, '_blank');
  },
};

/** Signs in with GitHub: shows the code to confirm there, then waits for GitHub and loads the insights. */
async function signIn(): Promise<void> {
  const key = pageKey;
  const pr = pullRequest();
  const started = await send<SignInStart>({ type: 'sign-in' });
  if (key !== pageKey || !pr) return;
  if (!started.ok) {
    state = { ...state, status: 'failed', message: `Could not sign in: ${started.message}` };
    renderPanel();
    return;
  }
  state = { ...state, status: 'signing-in', signIn: started };
  renderPanel();
  let interval = started.interval;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, interval * 1000));
    if (key !== pageKey) return;
    const poll = await send<SignInPoll>({ type: 'sign-in-poll', interval });
    if (poll.status === 'pending') {
      interval = poll.interval;
      continue;
    }
    state = poll.status === 'done' ? { ...state, status: 'loading', signIn: undefined } : { ...state, status: 'failed', message: `Could not sign in: ${poll.message}` };
    renderPanel();
    if (poll.status === 'done' && key) void load(pr.owner, pr.repo, pr.number, key);
    return;
  }
}

async function send<T>(message: Message): Promise<T> {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch (error) {
    return { ok: false, status: 'failed', error: 'failed', message: String(error) } as T;
  }
}

function closeDialog(): void {
  dialogEl?.remove();
  dialogEl = null;
  document.removeEventListener('mousedown', onOutside, true);
  document.removeEventListener('keydown', onEscape, true);
}

function onOutside(event: MouseEvent): void {
  if (dialogEl && !dialogEl.contains(event.target as Node)) closeDialog();
}

function onEscape(event: KeyboardEvent): void {
  if (event.key === 'Escape') closeDialog();
}

function openDialog(file: FileInsight, button: HTMLElement): void {
  const pr = pullRequest();
  const insights = state.insights;
  if (!pr || !insights) return;
  closeDialog();
  const post = (body: string) => send<CommentResponse>({ type: 'comment', owner: pr.owner, repo: pr.repo, number: pr.number, body });
  dialogEl = askDialog(file, insights, post, closeDialog);
  document.body.append(dialogEl);
  const rect = button.getBoundingClientRect();
  const width = dialogEl.offsetWidth;
  dialogEl.style.top = `${rect.bottom + window.scrollY + 6}px`;
  dialogEl.style.left = `${Math.max(16, Math.min(rect.right - width, window.innerWidth - width - 16)) + window.scrollX}px`;
  dialogEl.querySelector('textarea')?.focus();
  document.addEventListener('mousedown', onOutside, true);
  document.addEventListener('keydown', onEscape, true);
}

function renderPanel(): void {
  const next = panel(state, actions);
  if (panelEl?.isConnected) panelEl.replaceWith(next);
  panelEl = next;
  placePanel();
}

function placePanel(): void {
  if (!panelEl || panelEl.isConnected) return;
  const paths = state.insights?.files.map((f) => f.path) ?? [];
  const anchor = panelAnchor([...fileHeaders(paths.slice(0, 2)).values()].map((header) => header.element));
  anchor?.before(panelEl);
}

function placeChips(): void {
  const insights = state.insights;
  if (state.status !== 'ready' || !insights) return;
  const byPath = new Map(insights.files.map((f) => [f.path, f]));
  for (const [path, header] of fileHeaders([...byPath.keys()])) {
    const holder = header.place === 'append' ? header.element : header.element.parentElement;
    if (!holder || holder.querySelector(':scope > .aigh-chips')) continue;
    const file = byPath.get(path) as FileInsight;
    const el = chips(file, insights, actions);
    if (header.place === 'append') header.element.append(el);
    else header.element.after(el);
    if (file.kind === 'generated' && !folded.has(path)) {
      folded.add(path);
      openFoldButton(header)?.click();
    }
  }
}

/** Dims code the pull request only moved, and flags code it adds more than once. */
function markBlocks(): void {
  const lines = changedLines(document);
  const removed = lines.filter((l) => l.kind === 'del');
  const added = lines.filter((l) => l.kind === 'add');
  const toLine = (l: (typeof lines)[number]) => ({ text: l.text.textContent ?? '', file: l.file });
  const moved = movedLines(removed.map(toLine), added.map(toLine));
  const repeated = repeatedLines(added.map(toLine), moved.added);
  const tag = (list: typeof lines, indexes: Set<number>, block: 'moved' | 'repeated') => {
    for (const i of indexes) {
      const cell = list[i].text.closest('td') ?? list[i].text;
      const start = !indexes.has(i - 1) || list[i - 1].file !== list[i].file;
      cell.setAttribute('data-aigh-block', start ? `${block}-start` : block);
      cell.title = block === 'moved' ? 'Moved: these lines appear unchanged elsewhere in this pull request' : 'Repeated: this pull request adds these lines more than once';
    }
  };
  tag(removed, moved.removed, 'moved');
  tag(added, moved.added, 'moved');
  tag(added, repeated, 'repeated');
}

function markWordChanges(): void {
  for (const run of changeRuns(document)) {
    if (!run.removed.length || !run.added.length) continue;
    const lines = [...run.removed, ...run.added];
    if (lines.every((l) => l.text.querySelector('.aigh-word') || l.text.dataset.aighChecked === l.text.textContent)) continue;
    const spans = wordDiff(
      run.removed.map((l) => l.text.textContent ?? ''),
      run.added.map((l) => l.text.textContent ?? ''),
    );
    run.removed.forEach((l, i) => mark(l.text, 'del', spans?.old[i] ?? []));
    run.added.forEach((l, i) => mark(l.text, 'add', spans?.new[i] ?? []));
  }
}

function mark(text: HTMLElement, kind: 'add' | 'del', spans: [number, number][]): void {
  text.dataset.aighKind = kind;
  text.dataset.aighChecked = text.textContent ?? '';
  markSpans(text, spans);
}

function update(): void {
  markWordChanges();
  markBlocks();
  const pr = pullRequest();
  const key = pr && `${pr.owner}/${pr.repo}#${pr.number}`;
  if (key !== pageKey) {
    pageKey = key;
    closeDialog();
    folded.clear();
    panelEl?.remove();
    panelEl = null;
    state = freshState();
    if (!pr || !key) return;
    renderPanel();
    void load(pr.owner, pr.repo, pr.number, key);
  }
  if (!pr) return;
  placePanel();
  placeChips();
}

// GitHub swaps pages without reloading and renders diffs as they scroll in, so every change to the page is a cue.
let timer: number | undefined;
new MutationObserver(() => {
  clearTimeout(timer);
  timer = window.setTimeout(update, 200);
}).observe(document.body, { childList: true, subtree: true });
update();
