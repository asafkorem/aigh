// Lets the extension use your GitHub CLI login: registers host/gh-token.mjs as a native messaging host
// with every Chromium browser installed here. Run once, and again after moving this folder.
// `--profile <dir>` registers it with that browser profile alone, as the snapshot script does.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join, resolve } from 'node:path';

const HOST = 'com.aigh.gh';
const root = resolve(import.meta.dirname, '..');

const { key } = JSON.parse(readFileSync(join(root, 'static/manifest.json'), 'utf8'));
const extensionId = [...createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + Number.parseInt(c, 16)))
  .join('');

let gh;
try {
  gh = execFileSync('/bin/sh', ['-lc', 'command -v gh'], { encoding: 'utf8' }).trim();
  execFileSync(gh, ['auth', 'token', '--hostname', 'github.com'], { stdio: 'ignore' });
} catch {
  console.error('aigh needs the GitHub CLI, signed in: install gh, run `gh auth login`, then run this again.');
  process.exit(1);
}

// Browsers start hosts with a bare PATH, so the launcher names node and gh by their full paths.
const launcher = join(root, 'host/gh-token.sh');
writeFileSync(launcher, `#!/bin/sh\nAIGH_GH='${gh}' exec '${process.execPath}' '${join(root, 'host/gh-token.mjs')}'\n`);
chmodSync(launcher, 0o755);

const profile = process.argv.includes('--profile') ? resolve(process.argv[process.argv.indexOf('--profile') + 1]) : null;
const support = platform() === 'darwin' ? join(homedir(), 'Library/Application Support') : join(homedir(), '.config');
const browsers =
  platform() === 'darwin'
    ? ['Google/Chrome', 'Google/Chrome Beta', 'Google/Chrome Canary', 'Chromium', 'BraveSoftware/Brave-Browser', 'Microsoft Edge', 'Arc/User Data']
    : ['google-chrome', 'google-chrome-beta', 'chromium', 'BraveSoftware/Brave-Browser', 'microsoft-edge'];

const manifest = {
  name: HOST,
  description: 'aigh: the GitHub CLI token for github.com',
  path: launcher,
  type: 'stdio',
  allowed_origins: [`chrome-extension://${extensionId}/`],
};
const installed = [];
for (const browser of profile ? [profile] : browsers) {
  const dir = profile ?? join(support, browser);
  if (!existsSync(dir)) continue;
  mkdirSync(join(dir, 'NativeMessagingHosts'), { recursive: true });
  writeFileSync(join(dir, 'NativeMessagingHosts', `${HOST}.json`), `${JSON.stringify(manifest, null, 2)}\n`);
  installed.push(profile ? profile : browser.split('/')[0]);
}
if (!installed.length) {
  console.error('Found no Chromium browser to connect.');
  process.exit(1);
}
console.log(`Connected aigh (${extensionId}) to your GitHub CLI login in ${installed.join(', ')}.`);
