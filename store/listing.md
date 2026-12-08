# Chrome Web Store listing

What to fill in on the developer dashboard, field by field. `pnpm store` makes the images beside this file and `aigh-store.zip`.

## Store listing

| Field | Value |
|---|---|
| Name | aigh (from the manifest) |
| Summary | Review what changed, not what moved: word diffs, hotspots, complexity and owners on every GitHub pull request. (from the manifest) |
| Category | Developer Tools |
| Language | English |
| Icon | `static/icon128.png` |
| Screenshots | `1-review-insights.png`, `2-word-diffs.png`, `3-moved-code.png`, `4-ask-the-owner.png` (1280×800) |
| Small promo tile | `promo-tile.png` (440×280) |
| Homepage URL | leave empty while the repository is private |
| Support URL | leave empty, or a public issues page |

### Description

```
aigh is the missing piece of GitHub code review in the AI era. When agents write most of a pull request, the hard part is knowing where to look. aigh adds that to every pull request's Files changed tab:

• Word diffs: the words that changed in a line are bold, so a one-word edit to a prompt or a doc stands out.
• Review insights: every changed file with its lines, how many of the pull request's commits touched it, how often it changes on the main branch, how many files change with it, and who owns it by blame.
• Review order: hotspots and files outside the change's usual scope first, then the rest, then tests, with generated files folded.
• Signals against bloat: files unrelated to the rest of the change, a pull request many times the usual size, code that was only moved (dimmed), and code repeated within it (flagged).
• Ask the owner: one click drafts a comment asking a file's owner to review it; you edit it and post it yourself.

Sign in with GitHub once. aigh reads GitHub's API with your account and keeps your token in the extension; nothing goes anywhere but GitHub.
```

## Privacy practices

| Field | Value |
|---|---|
| Single purpose | Adds review insights (word diffs, file hotspots, complexity, owners and review order) to GitHub pull request pages. |
| `storage` | Keeps your GitHub sign-in token and caches each pull request's insights until a new commit is pushed. |
| Host permission `https://api.github.com/*` | Reads the pull request's files and commits, each file's history and blame, and posts the review request comments you confirm. |
| Host permission `https://github.com/login/*` | Signs you in with GitHub's device flow. |
| Content script on `https://github.com/*` | Draws the insights on pull request pages. |
| Remote code | No: all code is in the package. |
| Data collected | Authentication information: the GitHub token, kept in the extension to call GitHub's API. Website content: GitHub pages' diffs, read in the page to mark changed words and moved code. |
| Certifications | Not sold or transferred to third parties; used only for the single purpose; not used for creditworthiness or lending. |
| Privacy policy URL | https://gist.github.com/asafkorem/feb156e03ef5a40d744a2a1ab56e2834 (`privacy.md`, published as a public gist: update both together) |

## Distribution

| Field | Value |
|---|---|
| Visibility | Unlisted: only people with the link can install it. |
| Regions | All regions |
