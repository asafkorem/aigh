import { GitHub, SignedOut } from './github';
import { headSha, loadInsights } from './insights';
import { CLIENT_ID, pollSignIn, startSignIn } from './sign-in';
import type { CommentResponse, Insights, InsightsResponse, Message, SignInPoll } from './types';

/** The native messaging host install.sh registers: it answers with the GitHub CLI's token. */
const HOST = 'com.aigh.gh';
/** Where a token from signing in with GitHub is kept; web pages cannot read extension storage. */
const SAVED = 'token';

// The token stays in the extension; web pages never see it.
let token: string | null = null;

class NotConnected extends Error {}

/** The token from signing in with GitHub, else the GitHub CLI's (builds with the native host only). */
async function githubToken(): Promise<string> {
  if (token) return token;
  const saved = (await chrome.storage.local.get(SAVED))[SAVED] as string | undefined;
  if (saved) return (token = saved);
  let reply: { token?: string; error?: string } = {};
  try {
    // Without the nativeMessaging permission, as in the store's build, the function is missing.
    if (chrome.runtime.sendNativeMessage) reply = await chrome.runtime.sendNativeMessage(HOST, { type: 'token' });
  } catch {}
  if (reply.token) return (token = reply.token);
  if (CLIENT_ID) throw new NotConnected('Sign in with GitHub to see each file’s history, hotspots and owners.');
  throw new NotConnected(
    reply.error
      ? `The GitHub CLI gave no token: ${reply.error}.`
      : 'aigh is not connected to your GitHub CLI login yet: run the install command from the README again.',
  );
}

async function forgetToken(): Promise<void> {
  token = null;
  await chrome.storage.local.remove(SAVED);
}

function handle(message: Message): Promise<unknown> {
  switch (message.type) {
    case 'insights':
      return insights(message.owner, message.repo, message.number);
    case 'comment':
      return comment(message);
    case 'sign-in':
      return startSignIn();
    case 'sign-in-poll':
      return signedIn(message.interval);
  }
}

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  handle(message).then(sendResponse, (error: unknown) =>
    sendResponse({
      ok: false,
      status: 'failed',
      error: error instanceof NotConnected ? (CLIENT_ID ? 'signed-out' : 'not-connected') : 'failed',
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  return true;
});

async function signedIn(interval: number): Promise<SignInPoll> {
  const { token: fresh, ...poll } = await pollSignIn(interval);
  if (fresh) {
    token = fresh;
    await chrome.storage.local.set({ [SAVED]: fresh });
  }
  return poll;
}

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
    // The token was revoked or replaced (gh auth refresh, a new login): look for one again, once.
    if (error instanceof SignedOut && !retried) {
      await forgetToken();
      return insights(owner, repo, number, true);
    }
    throw error;
  }
}
