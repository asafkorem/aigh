import { complexityLevel, isHotspot } from './metrics';
import { SECTIONS, bloat, reviewOrder, section } from './review';
import type { CommentResponse, FileInsight, Insights, Person } from './types';

type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) if (value !== undefined) el.setAttribute(name, value);
  for (const child of children) if (child) el.append(child);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(path: string, className = 'aigh-icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

const FLAME = 'M8 1c.7 2.9 4.5 4.3 4.5 8.6A4.5 4.5 0 0 1 8 14.1a4.5 4.5 0 0 1-4.5-4.5c0-1.9.9-3.2 1.9-4.2 0 1.7.9 2.8 1.9 2.8C7.3 5.8 6.3 3.8 8 1Z';
const CHEVRON = 'M12.78 5.22a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L3.22 6.28a.75.75 0 0 1 1.06-1.06L8 8.94l3.72-3.72a.75.75 0 0 1 1.06 0Z';
const MENTION = 'M4.75 2.37a6.501 6.501 0 0 0 6.5 11.26.75.75 0 0 1 .75 1.298A8.001 8.001 0 1 1 16 8v.5a2.75 2.75 0 0 1-5.072 1.475A3.5 3.5 0 1 1 11.5 8v.5a1.25 1.25 0 0 0 2.5 0V8a6.5 6.5 0 0 0-9.25-5.63ZM10 8a2 2 0 1 0-4.001-.001A2 2 0 0 0 10 8Z';

export type SortKey = 'order' | 'traffic' | 'complexity' | 'lines' | 'path';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'order', label: 'Review order' },
  { key: 'traffic', label: 'Traffic' },
  { key: 'complexity', label: 'Complexity' },
  { key: 'lines', label: 'Lines' },
  { key: 'path', label: 'Path' },
];

export interface PanelState {
  status: 'loading' | 'ready' | 'not-connected' | 'signed-out' | 'signing-in' | 'failed';
  insights?: Insights;
  /** While signing in: the code to confirm on GitHub. */
  signIn?: { userCode: string; verificationUri: string };
  message?: string;
  sort: SortKey;
  collapsed: boolean;
  anchors: Map<string, string>;
}

export interface PanelActions {
  sortBy(key: SortKey): void;
  toggle(): void;
  ask(file: FileInsight, button: HTMLElement): void;
  signIn(): void;
  /** Copies the sign-in code and opens GitHub's page to confirm it. */
  confirmOnGitHub(): void;
}

export function panel(state: PanelState, actions: PanelActions): HTMLElement {
  const { insights } = state;
  const toggle = h(
    'button',
    { type: 'button', class: 'aigh-toggle', 'aria-expanded': String(!state.collapsed), 'aria-label': state.collapsed ? 'Show review insights' : 'Hide review insights' },
    icon(CHEVRON),
  );
  toggle.addEventListener('click', actions.toggle);
  const header = h(
    'div',
    { class: 'aigh-header' },
    toggle,
    icon(FLAME, 'aigh-icon aigh-flame'),
    h('h2', { class: 'aigh-title' }, 'Review insights'),
    insights &&
      h(
        'span',
        { class: 'aigh-muted' },
        `${insights.files.length}${insights.truncated ? '+' : ''} files · `,
        h('span', { class: 'aigh-add' }, `+${insights.additions}`),
        ' ',
        h('span', { class: 'aigh-del' }, `−${insights.deletions}`),
        ` · ${insights.prCommits} ${insights.prCommits === 1 ? 'commit' : 'commits'}`,
      ),
    insights && bloatLabel(insights),
    h('span', { class: 'aigh-spacer' }),
    insights && !state.collapsed && sortControl(state.sort, actions),
  );
  return h('section', { class: 'aigh-panel', 'aria-label': 'Review insights' }, header, !state.collapsed && body(state, actions));
}

function bloatLabel(insights: Insights): Child {
  const times = bloat(insights.additions, insights.typicalAdditions);
  if (!times) return null;
  return h(
    'span',
    {
      class: 'aigh-label aigh-label-attention',
      title: `This pull request adds ${insights.additions} lines; recent commits to these files added ${insights.typicalAdditions} (median)`,
    },
    `${times}× the usual size`,
  );
}

function sortControl(current: SortKey, actions: PanelActions): HTMLElement {
  const group = h('div', { class: 'aigh-segmented', role: 'group', 'aria-label': 'Sort files by' });
  for (const { key, label } of SORTS) {
    const button = h('button', { type: 'button', 'aria-pressed': String(key === current) }, label);
    button.addEventListener('click', () => actions.sortBy(key));
    group.append(button);
  }
  return group;
}

function body(state: PanelState, actions: PanelActions): Child {
  switch (state.status) {
    case 'loading':
      return h('div', { class: 'aigh-note' }, h('span', { class: 'aigh-spinner', 'aria-hidden': 'true' }), 'Reading each file’s history, co-changes and blame…');
    case 'not-connected':
      return h('div', { class: 'aigh-note' }, `${state.message} Word diffs and moved code work without it.`);
    case 'signed-out':
      return h(
        'div',
        { class: 'aigh-note' },
        h('span', {}, `${state.message} Word diffs and moved code work without it.`),
        button('Sign in with GitHub', actions.signIn),
      );
    case 'signing-in':
      return h(
        'div',
        { class: 'aigh-note' },
        h('span', { class: 'aigh-spinner', 'aria-hidden': 'true' }),
        h('span', {}, 'Confirm the code ', h('code', { class: 'aigh-code' }, state.signIn?.userCode ?? ''), ' on GitHub to sign in.'),
        button('Copy code and open GitHub', actions.confirmOnGitHub, 'aigh-button-primary'),
      );
    case 'failed':
      return h('div', { class: 'aigh-note aigh-error' }, state.message ?? 'Something went wrong.');
    case 'ready':
      return table(state, actions);
  }
}

function button(label: string, onClick: () => void, variant = ''): HTMLElement {
  const element = h('button', { type: 'button', class: `aigh-button aigh-button-small ${variant}`.trim() }, label);
  element.addEventListener('click', onClick);
  return element;
}

function sorted(files: FileInsight[], key: SortKey): FileInsight[] {
  if (key === 'order') return reviewOrder(files);
  const by: Record<Exclude<SortKey, 'order'>, (a: FileInsight, b: FileInsight) => number> = {
    traffic: (a, b) => (b.traffic ?? -1) - (a.traffic ?? -1),
    complexity: (a, b) => (b.complexity ?? -1) - (a.complexity ?? -1),
    lines: (a, b) => b.additions + b.deletions - (a.additions + a.deletions),
    path: (a, b) => a.path.localeCompare(b.path),
  };
  return [...files].sort(by[key]);
}

function table(state: PanelState, actions: PanelActions): HTMLElement {
  const insights = state.insights as Insights;
  const maxTraffic = Math.max(1, ...insights.files.map((f) => f.traffic ?? 0));
  const head = h(
    'div',
    { class: 'aigh-row aigh-head', role: 'row' },
    ...['File', 'Lines', 'Commits', 'Traffic', 'Complexity', 'Owners'].map((label) => h('span', { role: 'columnheader' }, label)),
  );
  const rows: HTMLElement[] = [];
  let lastSection: string | null = null;
  for (const file of sorted(insights.files, state.sort)) {
    const fileSection = SECTIONS.find((s) => s.key === section(file));
    if (state.sort === 'order' && fileSection && fileSection.key !== lastSection) {
      lastSection = fileSection.key;
      rows.push(h('div', { class: 'aigh-section', role: 'row' }, h('span', { role: 'cell' }, h('b', {}, fileSection.title), h('span', { class: 'aigh-muted' }, fileSection.hint))));
    }
    rows.push(row(file, state, insights, maxTraffic, actions));
  }
  const legend = h(
    'div',
    { class: 'aigh-legend' },
    h('span', {}, h('b', {}, 'Traffic'), ` commits to the file on ${insights.baseRef} in the last ${insights.windowMonths} months`),
    h('span', {}, h('b', {}, 'Complexity'), ' median files changed with it per commit'),
    h('span', {}, h('b', {}, 'Owners'), ' share of today’s lines, by blame'),
    h('span', {}, h('b', {}, 'Moved'), ' code is dimmed in the diff, ', h('b', {}, 'Repeated'), ' code is flagged'),
    insights.truncated && h('span', {}, `Covers the first ${insights.files.length} files`),
  );
  return h('div', { role: 'table', class: 'aigh-table', 'aria-label': 'Changed files' }, head, ...rows, legend);
}

function row(file: FileInsight, state: PanelState, insights: Insights, maxTraffic: number, actions: PanelActions): HTMLElement {
  const slash = file.path.lastIndexOf('/') + 1;
  return h(
    'div',
    { class: 'aigh-row', role: 'row' },
    h(
      'span',
      { role: 'cell', class: 'aigh-file' },
      isHotspot(file) ? hotspotIcon() : h('span', { class: 'aigh-icon-slot', 'aria-hidden': 'true' }),
      h(
        'a',
        { href: `#${state.anchors.get(file.path) ?? ''}`, title: file.previousPath ? `${file.previousPath} → ${file.path}` : file.path },
        h('span', { class: 'aigh-name' }, file.path.slice(slash), ...flags(file)),
        slash > 0 && h('span', { class: 'aigh-dir' }, file.path.slice(0, slash - 1)),
      ),
    ),
    h('span', { role: 'cell', class: 'aigh-lines' }, h('span', { class: 'aigh-add' }, `+${file.additions}`), h('span', { class: 'aigh-del' }, `−${file.deletions}`), diffstat(file)),
    h('span', { role: 'cell', class: 'aigh-commits', title: `${file.prCommits} of this pull request’s ${insights.prCommits} commits changed this file` }, `${file.prCommits} of ${insights.prCommits}`),
    h('span', { role: 'cell' }, traffic(file, maxTraffic, insights)),
    h('span', { role: 'cell' }, complexityLabel(file)),
    h('span', { role: 'cell', class: 'aigh-owners' }, people(file, 3), askButton(file, insights, actions)),
  );
}

function flags(file: FileInsight): Child[] {
  return [
    file.status === 'added' && h('span', { class: 'aigh-label aigh-label-small' }, 'New'),
    file.unrelated && unrelatedLabel(),
    file.kind === 'generated' && h('span', { class: 'aigh-label aigh-label-small', title: 'A lockfile, snapshot or build output: folded in the diff' }, 'Generated'),
  ];
}

const HOTSPOT_TITLE = 'Hotspot: changes often, and its commits touch many files';
const UNRELATED_TITLE = 'Outside the usual scope: in its recent history this file never changed in one commit with the other files of this pull request, while they changed together';

function hotspotIcon(): HTMLElement {
  return h('span', { class: 'aigh-hot', title: HOTSPOT_TITLE, role: 'img', 'aria-label': 'Hotspot' }, icon(FLAME));
}

function hotspotLabel(): HTMLElement {
  return h('span', { class: 'aigh-label aigh-label-severe', title: HOTSPOT_TITLE }, icon(FLAME), 'Hotspot');
}

function unrelatedLabel(small = true): HTMLElement {
  return h('span', { class: `aigh-label aigh-label-attention${small ? ' aigh-label-small' : ''}`, title: UNRELATED_TITLE }, 'Unrelated');
}

function diffstat(file: FileInsight): HTMLElement {
  const total = file.additions + file.deletions;
  const added = total ? Math.round((5 * file.additions) / total) : 0;
  const removed = total ? Math.min(5 - added, Math.round((5 * file.deletions) / total)) : 0;
  const blocks = h('span', { class: 'aigh-diffstat', 'aria-hidden': 'true' });
  for (let i = 0; i < 5; i++) blocks.append(h('span', { class: i < added ? 'aigh-block-add' : i < added + removed ? 'aigh-block-del' : 'aigh-block' }));
  return blocks;
}

function traffic(file: FileInsight, max: number, insights: Insights): Child {
  if (file.traffic === null) return h('span', { class: 'aigh-muted', title: 'Not on the base branch yet' }, '—');
  const bar = h(
    'span',
    { class: 'aigh-bar', 'aria-hidden': 'true' },
    h('span', { class: isHotspot(file) ? 'aigh-bar-fill aigh-bar-hot' : 'aigh-bar-fill', style: `width: ${Math.max(4, Math.round((100 * file.traffic) / max))}%` }),
  );
  return h('span', { class: 'aigh-traffic', title: `${file.traffic} commits changed this file on ${insights.baseRef} in the last ${insights.windowMonths} months` }, bar, String(file.traffic));
}

function complexityLabel(file: FileInsight, prefix = ''): Child {
  if (file.complexity === null) return prefix ? null : h('span', { class: 'aigh-muted' }, '—');
  return h(
    'span',
    { class: `aigh-label aigh-complexity-${complexityLevel(file.complexity)}`, title: `Commits that change this file change ${file.complexity} files (median)` },
    `${prefix}${file.complexity} ${file.complexity === 1 ? 'file' : 'files'}`,
  );
}

function shareText(file: FileInsight, person: Person): string {
  const share = Math.round(person.share * 100);
  return file.peopleBy === 'blame' ? `${share}% of its lines` : `${share}% of its recent commits`;
}

export function people(file: FileInsight, max: number, showShare = true): Child {
  const list = file.people;
  if (!list?.length) return h('span', { class: 'aigh-muted', title: 'No blame: a new file, or GitHub could not blame it' }, '—');
  const faces = h('span', { class: 'aigh-faces' });
  for (const person of list.slice(0, max)) {
    const label = `${person.name}: ${shareText(file, person)}`;
    const face = person.avatarUrl
      ? h('img', { src: `${person.avatarUrl}${person.avatarUrl.includes('?') ? '&' : '?'}s=40`, alt: '', width: '20', height: '20' })
      : h('span', { class: 'aigh-initials' }, person.name.slice(0, 2).toUpperCase());
    faces.append(person.url ? h('a', { href: person.url, title: label, 'aria-label': label, class: 'aigh-face' }, face) : h('span', { title: label, class: 'aigh-face' }, face));
  }
  const top = list[0];
  return h('span', { class: 'aigh-people' }, faces, showShare && h('span', { class: 'aigh-muted', title: `${top.name}: ${shareText(file, top)}` }, `${Math.round(top.share * 100)}%`));
}

/** The people worth asking: owners with a GitHub account, other than the author and you. */
export function askable(file: FileInsight, insights: Insights): Person[] {
  return (file.people ?? []).filter((p) => p.login && p.login !== insights.author && p.login !== insights.viewer).slice(0, 4);
}

function askButton(file: FileInsight, insights: Insights, actions: PanelActions, withText = false): Child {
  if (!askable(file, insights).length) return null;
  const label = `Ask an owner to review ${file.path}`;
  const button = h('button', { type: 'button', class: withText ? 'aigh-button aigh-button-small' : 'aigh-ask', title: label, 'aria-label': label, 'aria-haspopup': 'dialog' }, icon(MENTION), withText && 'Ask for review');
  button.addEventListener('click', (event) => {
    event.preventDefault();
    actions.ask(file, button);
  });
  return button;
}

/** The chips in a file's header: the same facts as its row in the panel. */
export function chips(file: FileInsight, insights: Insights, actions: PanelActions): HTMLElement {
  return h(
    'span',
    { class: 'aigh-chips' },
    isHotspot(file) && hotspotLabel(),
    file.unrelated && unrelatedLabel(false),
    h('span', { class: 'aigh-label', title: `${file.prCommits} of this pull request’s ${insights.prCommits} commits changed this file` }, `${file.prCommits} of ${insights.prCommits} commits`),
    file.traffic !== null &&
      h('span', { class: 'aigh-label', title: `Commits that changed this file on ${insights.baseRef} in the last ${insights.windowMonths} months` }, `${file.traffic}× in ${insights.windowMonths} mo`),
    complexityLabel(file, 'moves with '),
    people(file, 3, false),
    askButton(file, insights, actions, true),
  );
}

/** The dialog that asks an owner to review a file: a comment you read, can edit, and post. */
export function askDialog(
  file: FileInsight,
  insights: Insights,
  post: (body: string) => Promise<CommentResponse>,
  close: () => void,
): HTMLElement {
  const candidates = askable(file, insights);
  const textarea = h('textarea', { class: 'aigh-textarea', rows: '4', 'aria-label': 'Comment' });
  const message = (person: Person) =>
    `@${person.login} could you review \`${file.path}\` in this pull request? You know it best: ${shareText(file, person)} ${file.peopleBy === 'blame' ? 'are yours' : 'were yours'}.`;
  const choices = h('div', { class: 'aigh-choices', role: 'radiogroup', 'aria-label': 'Who to ask' });
  const pick = (person: Person) => {
    for (const el of choices.children) el.setAttribute('aria-checked', String(el.getAttribute('data-login') === person.login));
    textarea.value = message(person);
  };
  for (const person of candidates) {
    const choice = h(
      'button',
      { type: 'button', role: 'radio', class: 'aigh-choice', 'data-login': person.login ?? '' },
      person.avatarUrl && h('img', { src: `${person.avatarUrl}${person.avatarUrl.includes('?') ? '&' : '?'}s=40`, alt: '', width: '20', height: '20' }),
      h('span', { class: 'aigh-choice-name' }, person.name),
      h('span', { class: 'aigh-muted' }, shareText(file, person)),
    );
    choice.addEventListener('click', () => pick(person));
    choices.append(choice);
  }
  const status = h('span', { class: 'aigh-muted' }, `Comments on this pull request as @${insights.viewer}`);
  const cancel = h('button', { type: 'button', class: 'aigh-button' }, 'Cancel');
  const send = h('button', { type: 'button', class: 'aigh-button aigh-button-primary' }, 'Comment');
  cancel.addEventListener('click', close);
  send.addEventListener('click', async () => {
    send.disabled = true;
    cancel.disabled = true;
    status.textContent = 'Posting…';
    const result = await post(textarea.value);
    if (result.ok) {
      status.replaceChildren('Commented. ', h('a', { href: result.url }, 'View comment'));
      send.remove();
      cancel.textContent = 'Done';
      cancel.disabled = false;
    } else {
      status.className = 'aigh-error';
      status.textContent = `Could not comment: ${result.message ?? result.error}`;
      send.disabled = false;
      cancel.disabled = false;
    }
  });
  const dialog = h(
    'div',
    { class: 'aigh-overlay', role: 'dialog', 'aria-label': `Ask for a review of ${file.path}` },
    h('div', { class: 'aigh-overlay-title' }, 'Ask for a review of ', h('code', {}, file.path.slice(file.path.lastIndexOf('/') + 1))),
    choices,
    textarea,
    h('div', { class: 'aigh-overlay-actions' }, status, h('span', { class: 'aigh-spacer' }), cancel, send),
  );
  pick(candidates[0]);
  return dialog;
}
