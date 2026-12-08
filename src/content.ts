import { changeRuns, fileAnchor, fileHeaders, panelAnchor } from './dom';
import type { InsightsResponse, Message } from './types';
import { type PanelState, type SortKey, chips, panel } from './ui';
import { markSpans, wordDiff } from './word-diff';

const COLLAPSED_KEY = 'aigh:collapsed';

let pageKey: string | null = null;
let state: PanelState = freshState();
let panelEl: HTMLElement | null = null;

function freshState(): PanelState {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {}
  return { status: 'loading', sort: 'traffic', collapsed, anchors: new Map() };
}

function pullRequest(): { owner: string; repo: string; number: number } | null {
  const match = location.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)\/(files|changes)/);
  return match ? { owner: match[1], repo: match[2], number: Number(match[3]) } : null;
}

async function load(owner: string, repo: string, number: number, key: string): Promise<void> {
  const message: Message = { type: 'insights', owner, repo, number };
  let response: InsightsResponse;
  try {
    response = await chrome.runtime.sendMessage(message);
  } catch (error) {
    response = { ok: false, error: 'failed', message: String(error) };
  }
  if (key !== pageKey) return;
  if (response.ok) {
    const anchors = new Map(await Promise.all(response.insights.files.map(async (f) => [f.path, await fileAnchor(f.path)] as const)));
    state = { ...state, status: 'ready', insights: response.insights, anchors };
  } else {
    state = { ...state, status: response.error, message: response.message };
  }
  renderPanel();
}

const actions = {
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
};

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
    const el = chips(byPath.get(path)!, insights);
    if (header.place === 'append') header.element.append(el);
    else header.element.after(el);
  }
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
  const pr = pullRequest();
  const key = pr && `${pr.owner}/${pr.repo}#${pr.number}`;
  if (key !== pageKey) {
    pageKey = key;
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
