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

A 🔥 **hotspot** is a file that changes often and drags many files with it (20+ commits, 10+ co-changed files): the place a subtle bug costs most. Click a file to jump to it.

### Review order: read this first

Files come in the order to review them, not alphabetically:

| Section | What goes there |
|---|---|
| **Start here** | Hotspots, and files outside the change's usual scope |
| **Then** | The rest of the code, prompts and docs, busiest and most entangled first |
| **Tests** | Read against the code they check |
| **Generated** | Lockfiles, snapshots, build output: folded in the diff so they don't eat your attention |

Sort by traffic, complexity, lines or path instead with one click.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/panel-dark.png">
  <img src="docs/panel.png" alt="The Review insights panel: nine files with their lines, commits, traffic bars, complexity labels and owners' avatars; three marked as hotspots">
</picture>

### Signals against agent bloat

Agents produce large, plausible pull requests. These flags tell a reviewer where the size and scope came from:

- **Unrelated** marks a file that, in its last 100 commits, never changed in one commit with any other file of the pull request, while those files did change together. It is likely outside the change's scope.
- **N× the usual size** appears next to the totals when the pull request adds at least 3 times the lines that recent commits to the same files added (median, from 100 lines up).
- **Moved** code is dimmed in the diff: blocks of 3 or more lines the pull request removed in one place and added, unchanged or only re-indented, in another. A reshuffle no longer reads like a rewrite.
- **Repeated** code is marked on its edge: blocks of 3 or more lines the pull request adds more than once.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/moved-dark.png">
  <img src="docs/moved.png" alt="Tests moved to another crate: the added lines dimmed and marked Moved">
</picture>

### Ask the owner

Every file with owners has an **Ask for review** button. It opens a comment that mentions the person who knows the file best, with their share of it; pick another owner, edit the text, and post it to the pull request as you. Nothing is posted until you press **Comment**. The author and you are left out of the list.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/ask-dark.png">
  <img src="docs/ask.png" alt="The Ask for review dialog: four owners with their share of the file's recent commits, the first chosen, and a prefilled comment mentioning them">
</picture>

### The same facts on every file

Each file's header carries its numbers too, so they are there when you reach it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/file-header-dark.png">
  <img src="docs/file-header.png" alt="A file header with chips: 1 of 1 commits, 2× in 6 mo, moves with 17 files, the owner's avatar and an Ask for review button">
</picture>

## Install

You need Chrome (or Brave, Edge, Arc) and the [GitHub CLI](https://cli.github.com), signed in (`gh auth login`). Then run:

```bash
gh api repos/asafkorem/aigh/contents/install.sh -H 'Accept: application/vnd.github.raw' | sh
```

It downloads the latest release to `~/.aigh/extension`, connects it to your GitHub CLI login, and opens Chrome's extensions page next to the folder. The first time, turn on **Developer mode** there and drag the folder onto the page. That's it: open any pull request's **Files changed** tab.

To update, run the same command and click the reload icon on aigh's card in `chrome://extensions`.

<details>
<summary>What the installer does</summary>

The extension reads GitHub as you, with the GitHub CLI's token, so there is no sign-in or OAuth app. Chrome lets an extension reach a program on your machine only through a [native messaging host](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) registered for it; the installer registers [`host/gh-token.sh`](host/gh-token.sh), which answers with `gh auth token`, for each Chromium browser you have. Read [`install.sh`](install.sh) before you run it.

</details>

## Privacy

- No server. The extension talks to GitHub only, as you.
- It reads, except for one write: the comment you post from **Ask for review**.
- Your token comes from `gh auth token` on your machine, or from signing in with GitHub in the Chrome Web Store's build, and stays in the extension; GitHub's pages never see it.
- Results are cached for the browser session, per pull request and head commit.

## How it works

| Piece | Where |
|---|---|
| Finding GitHub's diff, file headers and changed lines | [`src/dom.ts`](src/dom.ts) |
| Word diff: blocks of removed and added lines, marked without touching syntax highlighting | [`src/word-diff.ts`](src/word-diff.ts) |
| Moved and repeated blocks | [`src/blocks.ts`](src/blocks.ts) |
| Review order, scope creep and the bloat baseline | [`src/review.ts`](src/review.ts) |
| History, co-change and blame, from GitHub's REST and GraphQL APIs | [`src/insights.ts`](src/insights.ts), [`src/metrics.ts`](src/metrics.ts) |
| The panel and chips | [`src/ui.ts`](src/ui.ts), [`static/content.css`](static/content.css) |
| The token, through the GitHub CLI | [`src/background.ts`](src/background.ts), [`host/gh-token.sh`](host/gh-token.sh), [`install.sh`](install.sh) |
| The token, by signing in with GitHub (the store's build) | [`src/sign-in.ts`](src/sign-in.ts) |

GitHub blames very large files as empty; for those, **Owners** shows the file's recent commit authors instead, and says so on hover. Pull requests with more than 300 files get insights for the first 300.

## Develop

Needs Node 20+ and pnpm.

```bash
pnpm install
pnpm build && sh install.sh --from dist   # load dist/ unpacked instead of ~/.aigh/extension
pnpm watch       # rebuild on change; reload the extension in chrome://extensions
pnpm test        # unit tests
pnpm typecheck
pnpm snapshots   # retake docs/*.png on public pull requests, light and dark
pnpm icons       # redraw the icon
pnpm release     # publish dist as the release install.sh downloads (bump the version first)
pnpm store       # store/*.png and aigh-store.zip for the Chrome Web Store; store/listing.md says what goes where
```

## Roadmap

- **Instruction diff for prompts**: list the rules a prompt gained or lost (never, always, must) above the file.
- **Tests that didn't move**: source files that changed while their tests stayed the same.
- **Agent share**: how much of each file's change came from commits with an AI co-author trailer.
- **Copies of existing code**: added blocks that repeat code already in the repository, not only within the pull request.

## Credits

The traffic and co-change ideas come from [Git Spotlight](https://git-spotlight.com), which finds hotspots, dungeons and dependency magnets from a repository's history.
