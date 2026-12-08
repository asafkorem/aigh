import { complexityLevel, isHotspot } from './metrics';
import type { FileInsight, Insights } from './types';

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

const FLAME = 'M8 1c.6 2.6 3.9 3.8 3.9 7.6A3.9 3.9 0 0 1 8 12.5a3.9 3.9 0 0 1-3.9-3.9c0-1.6.8-2.8 1.6-3.6 0 1.5.8 2.4 1.6 2.4C7.3 5 6.5 3.3 8 1Zm0 13.5a.75.75 0 0 1 0 1.5.75.75 0 0 1 0-1.5Z';
const CHEVRON = 'M12.78 5.22a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L3.22 6.28a.75.75 0 0 1 1.06-1.06L8 8.94l3.72-3.72a.75.75 0 0 1 1.06 0Z';

export type SortKey = 'traffic' | 'complexity' | 'lines' | 'path';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'traffic', label: 'Traffic' },
  { key: 'complexity', label: 'Complexity' },
  { key: 'lines', label: 'Lines' },
  { key: 'path', label: 'Path' },
];

export interface PanelState {
  status: 'loading' | 'ready' | 'not-connected' | 'failed';
  insights?: Insights;
  message?: string;
  sort: SortKey;
  collapsed: boolean;
  anchors: Map<string, string>;
}

export interface PanelActions {
  sortBy(key: SortKey): void;
  toggle(): void;
}

export function panel(state: PanelState, actions: PanelActions): HTMLElement {
  const { insights } = state;
  const toggle = h('button', { type: 'button', class: 'aigh-toggle', 'aria-expanded': String(!state.collapsed), 'aria-label': state.collapsed ? 'Show review insights' : 'Hide review insights' }, icon(CHEVRON));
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
    h('span', { class: 'aigh-spacer' }),
    insights && !state.collapsed && h('span', { class: 'aigh-muted aigh-window' }, `History: last ${insights.windowMonths} months of ${insights.baseRef}`),
    insights && !state.collapsed && sortControl(state.sort, actions),
  );
  return h('section', { class: 'aigh-panel', 'aria-label': 'Review insights' }, header, !state.collapsed && body(state));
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

function body(state: PanelState): Child {
  switch (state.status) {
    case 'loading':
      return h('div', { class: 'aigh-note' }, h('span', { class: 'aigh-spinner', 'aria-hidden': 'true' }), 'Reading each file’s history, co-changes and blame…');
    case 'not-connected':
      return h('div', { class: 'aigh-note' }, `${state.message} Word diffs work without it.`);
    case 'failed':
      return h('div', { class: 'aigh-note aigh-error' }, `Could not load the insights: ${state.message ?? 'unknown error'}`);
    case 'ready':
      return table(state);
  }
}

function sorted(files: FileInsight[], key: SortKey): FileInsight[] {
  const by: Record<SortKey, (a: FileInsight, b: FileInsight) => number> = {
    traffic: (a, b) => (b.traffic ?? -1) - (a.traffic ?? -1),
    complexity: (a, b) => (b.complexity ?? -1) - (a.complexity ?? -1),
    lines: (a, b) => b.additions + b.deletions - (a.additions + a.deletions),
    path: (a, b) => a.path.localeCompare(b.path),
  };
  return [...files].sort(by[key]);
}

function table(state: PanelState): HTMLElement {
  const insights = state.insights as Insights;
  const maxTraffic = Math.max(1, ...insights.files.map((f) => f.traffic ?? 0));
  const head = h(
    'div',
    { class: 'aigh-row aigh-head', role: 'row' },
    ...['File', 'Lines', 'Commits', 'Traffic', 'Complexity', 'Owners'].map((label) => h('span', { role: 'columnheader' }, label)),
  );
  const rows = sorted(insights.files, state.sort).map((file) => {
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
          h('span', { class: 'aigh-name' }, file.path.slice(slash), file.status === 'added' && h('span', { class: 'aigh-label aigh-label-small' }, 'New')),
          slash > 0 && h('span', { class: 'aigh-dir' }, file.path.slice(0, slash - 1)),
        ),
      ),
      h('span', { role: 'cell', class: 'aigh-lines' }, h('span', { class: 'aigh-add' }, `+${file.additions}`), h('span', { class: 'aigh-del' }, `−${file.deletions}`), diffstat(file)),
      h('span', { role: 'cell', class: 'aigh-commits', title: `${file.prCommits} of this pull request’s ${insights.prCommits} commits changed this file` }, `${file.prCommits} of ${insights.prCommits}`),
      h('span', { role: 'cell' }, traffic(file, maxTraffic, insights)),
      h('span', { role: 'cell' }, complexityLabel(file)),
      h('span', { role: 'cell' }, people(file, 3)),
    );
  });
  const legend = h(
    'div',
    { class: 'aigh-legend' },
    h('span', {}, h('b', {}, 'Traffic'), ` commits to the file on ${insights.baseRef}`),
    h('span', {}, h('b', {}, 'Complexity'), ' median files changed with it per commit'),
    h('span', {}, h('b', {}, 'Owners'), ' share of today’s lines, by blame'),
    insights.truncated && h('span', {}, `Covers the first ${insights.files.length} files`),
  );
  return h('div', { role: 'table', class: 'aigh-table', 'aria-label': 'Changed files' }, head, ...rows, legend);
}

const HOTSPOT_TITLE = 'Hotspot: changes often, and its commits touch many files';

function hotspotIcon(): HTMLElement {
  return h('span', { class: 'aigh-hot', title: HOTSPOT_TITLE, role: 'img', 'aria-label': 'Hotspot' }, icon(FLAME));
}

function hotspotLabel(): HTMLElement {
  return h('span', { class: 'aigh-label aigh-label-severe', title: HOTSPOT_TITLE }, icon(FLAME), 'Hotspot');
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
  const bar = h('span', { class: 'aigh-bar', 'aria-hidden': 'true' }, h('span', { class: isHotspot(file) ? 'aigh-bar-fill aigh-bar-hot' : 'aigh-bar-fill', style: `width: ${Math.max(4, Math.round((100 * file.traffic) / max))}%` }));
  return h('span', { class: 'aigh-traffic', title: `${file.traffic} commits changed this file on ${insights.baseRef} in the last ${insights.windowMonths} months` }, bar, String(file.traffic));
}

function complexityLabel(file: FileInsight): Child {
  if (file.complexity === null) return h('span', { class: 'aigh-muted' }, '—');
  const level = complexityLevel(file.complexity);
  return h(
    'span',
    { class: `aigh-label aigh-complexity-${level}`, title: `Commits that change this file change ${file.complexity} files (median)` },
    `${file.complexity} ${file.complexity === 1 ? 'file' : 'files'}`,
  );
}

export function people(file: FileInsight, max: number, showShare = true): Child {
  const list = file.people;
  if (!list?.length) return h('span', { class: 'aigh-muted', title: 'No blame: a new file, or GitHub could not blame it' }, '—');
  const faces = h('span', { class: 'aigh-faces' });
  for (const person of list.slice(0, max)) {
    const share = Math.round(person.share * 100);
    const label = file.peopleBy === 'blame' ? `${person.name} owns ${share}% of the lines` : `${person.name} made ${share}% of the recent commits`;
    const face = person.avatarUrl
      ? h('img', { src: `${person.avatarUrl}${person.avatarUrl.includes('?') ? '&' : '?'}s=40`, alt: '', width: '20', height: '20' })
      : h('span', { class: 'aigh-initials' }, person.name.slice(0, 2).toUpperCase());
    faces.append(person.url ? h('a', { href: person.url, title: label, 'aria-label': label, class: 'aigh-face' }, face) : h('span', { title: label, class: 'aigh-face' }, face));
  }
  const top = list[0];
  return h('span', { class: 'aigh-people' }, faces, showShare && h('span', { class: 'aigh-muted', title: file.peopleBy === 'blame' ? `${top.name} owns the most lines` : `${top.name} made the most recent commits (too large to blame)` }, `${Math.round(top.share * 100)}%`));
}

/** The chips in a file's header: the same facts as its row in the panel. */
export function chips(file: FileInsight, insights: Insights): HTMLElement {
  return h(
    'span',
    { class: 'aigh-chips' },
    isHotspot(file) && hotspotLabel(),
    h('span', { class: 'aigh-label', title: `${file.prCommits} of this pull request’s ${insights.prCommits} commits changed this file` }, `${file.prCommits} of ${insights.prCommits} commits`),
    file.traffic !== null &&
      h('span', { class: 'aigh-label', title: `Commits that changed this file on ${insights.baseRef} in the last ${insights.windowMonths} months` }, `${file.traffic}× in ${insights.windowMonths} mo`),
    file.complexity !== null &&
      h('span', { class: `aigh-label aigh-complexity-${complexityLevel(file.complexity)}`, title: `Commits that change this file change ${file.complexity} files (median)` }, `moves with ${file.complexity} files`),
    people(file, 3, false),
  );
}
