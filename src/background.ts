import { GitHub, SignedOut } from './github';
import { headSha, loadInsights } from './insights';
import type { CommentResponse, Insights, InsightsResponse, Message } from './types';

/** The native messaging host install.sh registers: it answers with the GitHub CLI's token. */
const HOST = 'com.aigh.gh';

// The token stays in the service worker; pages and content scripts never see it.
let token: string | null = null;

class NotConnected extends Error {}

async function githubToken(): Promise<string> {
  if (token) return token;
  let reply: { token?: string; error?: string };
  try {
    reply = await chrome.runtime.sendNativeMessage(HOST, { type: 'token' });
  } catch {
    throw new NotConnected('aigh is not connected to your GitHub CLI login yet: run the install command from the README again.');
  }
  if (!reply.token) throw new NotConnected(`The GitHub CLI gave no token: ${reply.error ?? 'run `gh auth login`'}.`);
  token = reply.token;
  return token;
}

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  const work = message.type === 'insights' ? insights(message.owner, message.repo, message.number) : comment(message);
  work.then(sendResponse, (error: unknown) =>
    sendResponse({
      ok: false,
      error: error instanceof NotConnected ? 'not-connected' : 'failed',
      message: error instanceof Error ? error.message : String(error),
    } satisfies InsightsResponse | CommentResponse),
  );
  return true;
});

/** Posts a comment on the pull request as you, after you confirmed its text on the page. */
async function comment(message: Extract<Message, { type: 'comment' }>): Promise<CommentResponse> {
  const gh = new GitHub(await githubToken());
  const posted = await gh.post<{ html_url: string }>(`/repos/${message.owner}/${message.repo}/issues/${message.number}/comments`, {
    body: message.body,
  });
  return { ok: true, url: posted.html_url };
}

async function insights(owner: string, repo: string, number: number, retried = false): Promise<InsightsResponse> {
  const gh = new GitHub(await githubToken());
  try {
    // A pull request's insights hold until a new commit is pushed to it.
    const key = `insights:${owner}/${repo}#${number}@${await headSha(gh, owner, repo, number)}`;
    const cached = (await chrome.storage.session.get(key))[key] as Insights | undefined;
    if (cached) return { ok: true, insights: cached };
    const fresh = await loadInsights(gh, owner, repo, number);
    await chrome.storage.session.set({ [key]: fresh }).catch(() => undefined);
    return { ok: true, insights: fresh };
  } catch (error) {
    // The CLI's token was replaced (gh auth refresh, a new login): ask for it again, once.
    if (error instanceof SignedOut && !retried) {
      token = null;
      return insights(owner, repo, number, true);
    }
    throw error;
  }
}
