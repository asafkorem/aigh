// Signing in with GitHub's device flow: GitHub shows you aigh's code to confirm, then gives the extension a token.
import type { SignInPoll, SignInStart } from './types';

/** The aigh OAuth App's client ID: public, not a secret. Empty until the app is registered; sign-in is offered only once it is set. */
export const CLIENT_ID = '';

// Reading history and blame of private repositories, and commenting on their pull requests, needs the repo scope.
const SCOPE = 'repo';
const PENDING = 'signIn';

async function post<T>(url: string, body: Record<string, string>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: CLIENT_ID, ...body }),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

export async function startSignIn(): Promise<SignInStart> {
  const code = await post<{ device_code: string; user_code: string; verification_uri: string; interval: number }>(
    'https://github.com/login/device/code',
    { scope: SCOPE },
  );
  await chrome.storage.session.set({ [PENDING]: code.device_code });
  return { ok: true, userCode: code.user_code, verificationUri: code.verification_uri, interval: code.interval };
}

/** Asks GitHub once whether you confirmed the code; returns the token when you did. */
export async function pollSignIn(interval: number): Promise<SignInPoll & { token?: string }> {
  const deviceCode = (await chrome.storage.session.get(PENDING))[PENDING] as string | undefined;
  if (!deviceCode) return { status: 'failed', message: 'The sign-in expired: start it again.' };
  const reply = await post<{ access_token?: string; error?: string; error_description?: string; interval?: number }>(
    'https://github.com/login/oauth/access_token',
    { device_code: deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' },
  );
  if (reply.access_token) {
    await chrome.storage.session.remove(PENDING);
    return { status: 'done', token: reply.access_token };
  }
  if (reply.error === 'authorization_pending') return { status: 'pending', interval };
  if (reply.error === 'slow_down') return { status: 'pending', interval: reply.interval ?? interval + 5 };
  await chrome.storage.session.remove(PENDING);
  return { status: 'failed', message: reply.error_description ?? reply.error ?? 'GitHub did not sign you in.' };
}
