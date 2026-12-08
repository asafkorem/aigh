<p align="center">
  <img src="static/icon128.png" width="72" height="72" alt="">
</p>

<h1 align="center">aigh</h1>

<p align="center"><b>The missing piece of GitHub code review in the AI era.</b><br>
See what really changed, where the risk is, and who knows the code, right inside the pull request.</p>

---

Agents now write more code than people can read. Pull requests get longer, prompts and docs change a word at a time inside paragraph-long lines, and a reviewer has to decide where to look with nothing but a list of files. GitHub's review screen was built for small human diffs.

**aigh** is a Chrome extension that adds what that screen is missing. It reads your repository's history through your GitHub CLI login and writes it into the pull request page, styled like GitHub itself, in light and dark.

## What it adds

### Word diffs that show the edit

A changed line is often one word in a long sentence: a number, a "never" that became "always", a model name. aigh puts the words that changed in bold on a stronger tint, so a prompt edit reads as its edit. Removed lines and their replacements are compared as one block, so a sentence that moved to the next line still matches, and a line that was rewritten outright is left alone.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/word-diff-dark.png">
  <img src="docs/word-diff.png" alt="A system prompt's first line: 'a coding agent' removed and 'GPT-5.1' added, each in bold, the rest of the line plain">
</picture>

### Review insights: where to look first

A panel above the diff lists every changed file with what a reviewer needs to triage it:

| Column | What it tells you | How it is measured |
|---|---|---|
| **Lines** | How much changed | Additions and deletions, with a diffstat |
| **Commits** | How much the file churned inside this pull request | This pull request's commits that changed the file (merges left out) |
| **Traffic** | How often the file changes | Commits that touched it on the base branch in the last 6 months |
| **Complexity** | How entangled it is | The median number of files changed together with it, per commit |
| **Owners** | Who to ask | Avatars of the people who own its lines today, by `git blame`, linked to their profiles |

A 🔥 **hotspot** is a file that changes often and drags many files with it (20+ commits, 10+ co-changed files): the place a subtle bug costs most. Sort by traffic, complexity, lines or path, and click a file to jump to it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/panel-dark.png">
  <img src="docs/panel.png" alt="The Review insights panel: nine files with their lines, commits, traffic bars, complexity labels and owners' avatars; three marked as hotspots">
</picture>

### The same facts on every file

Each file's header carries its numbers too, so they are there when you reach it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/file-header-dark.png">
  <img src="docs/file-header.png" alt="A file header with chips: 1 of 1 commits, 2× in 6 mo, moves with 17 files, and the owner's avatar">
</picture>

## Install

You need Chrome (or Brave, Edge, Arc), Node 20+, pnpm and the [GitHub CLI](https://cli.github.com), signed in (`gh auth login`).

```bash
git clone git@github.com:asafkorem/aigh.git
cd aigh
pnpm install
pnpm build
pnpm connect
```

Then open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the `dist` folder. Open any pull request's **Files changed** tab.

`pnpm connect` lets the extension use your GitHub CLI login: it registers `host/gh-token.mjs` as a [native messaging host](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) with each Chromium browser you have. Run it again if you move the folder.

## Privacy

- No server, no account, no OAuth app. The extension talks to `api.github.com` only, as you.
- Your token comes from `gh auth token` on your machine and stays in the extension's service worker; GitHub's pages never see it.
- Results are cached for the browser session, per pull request and head commit.

## How it works

| Piece | Where |
|---|---|
| Finding GitHub's diff, file headers and changed lines | [`src/dom.ts`](src/dom.ts) |
| Word diff: blocks of removed and added lines, marked without touching syntax highlighting | [`src/word-diff.ts`](src/word-diff.ts) |
| History, co-change and blame, from GitHub's REST and GraphQL APIs | [`src/insights.ts`](src/insights.ts), [`src/metrics.ts`](src/metrics.ts) |
| The panel and chips | [`src/ui.ts`](src/ui.ts), [`static/content.css`](static/content.css) |
| The token, through the GitHub CLI | [`src/background.ts`](src/background.ts), [`host/gh-token.mjs`](host/gh-token.mjs) |

GitHub blames very large files as empty; for those, **Owners** shows the file's recent commit authors instead, and says so on hover. Pull requests with more than 300 files get insights for the first 300.

## Develop

```bash
pnpm watch       # rebuild on change; reload the extension in chrome://extensions
pnpm test        # unit tests
pnpm typecheck
pnpm snapshots   # retake docs/*.png on public pull requests, light and dark
pnpm icons       # redraw the icon
```

## Roadmap: reviewing agents' work

The next features aim at what agents add to pull requests: bloat, drift and confident noise.

- **Scope creep**: flag files that never changed together with the rest of the pull request in the repository's history.
- **Read this first**: an order for the review, hotspots and core code first, generated files and snapshots folded last.
- **Moved, not changed**: dim blocks that only moved, so a reshuffle doesn't look like a rewrite.
- **Bloat check**: net lines added against what changes to these files usually take; new code that repeats code already in the repository.
- **Instruction diff for prompts**: list the rules a prompt gained or lost (never, always, must) above the file.
- **Tests that didn't move**: source files that changed while their tests stayed the same.
- **Agent share**: how much of each file's change came from commits with an AI co-author trailer.
- **Ask the owner**: when a hotspot has one or two owners, suggest them as reviewers.

## Credits

The traffic and co-change ideas come from [Git Spotlight](https://git-spotlight.com), which finds hotspots, dungeons and dependency magnets from a repository's history.
