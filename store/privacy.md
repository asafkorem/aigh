# aigh privacy policy

aigh is a browser extension that adds review insights to GitHub pull request pages.

## What it uses

- **Your GitHub token.** When you sign in with GitHub, GitHub gives aigh a token for your account. aigh keeps it in the extension's own storage, which web pages cannot read, and sends it only to GitHub's API (`api.github.com`).
- **GitHub data you can already see.** aigh reads the pull request you open, its files and commits, and each changed file's history and blame from GitHub's API, and the diff on the page. It keeps the result in the browser until the pull request gets a new commit.
- **Comments you post.** When you ask someone for a review, aigh posts the comment you wrote and confirmed, as you, on that pull request.

## What it does not do

- aigh has no server. Nothing is sent anywhere but GitHub.
- No analytics, tracking or advertising, and no data is sold or shared.

## Removing it

Remove the extension to delete its storage, token included. To revoke the token itself, open GitHub's **Settings › Applications › Authorized OAuth Apps** and revoke aigh.

## Contact

Open an issue on the aigh repository, or write to the publisher at the address on the Chrome Web Store listing.
