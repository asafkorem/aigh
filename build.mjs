// Builds the extension into dist/, or with --store the Chrome Web Store's build into dist-store/:
// that one signs in with GitHub alone, so it drops the fixed ID and the native host the GitHub CLI login needs.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as esbuild from 'esbuild';

const store = process.argv.includes('--store');
const outdir = store ? 'dist-store' : 'dist';

if (store && /CLIENT_ID = ''/.test(readFileSync('src/sign-in.ts', 'utf8'))) {
  console.error('The store build signs in with GitHub: set CLIENT_ID in src/sign-in.ts to the aigh OAuth App’s client ID first.');
  process.exit(1);
}

rmSync(outdir, { recursive: true, force: true });
cpSync('static', outdir, { recursive: true });
if (store) {
  const manifest = JSON.parse(readFileSync(`${outdir}/manifest.json`, 'utf8'));
  delete manifest.key;
  manifest.permissions = manifest.permissions.filter((permission) => permission !== 'nativeMessaging');
  writeFileSync(`${outdir}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
} else {
  cpSync('host', `${outdir}/host`, { recursive: true });
}

const options = {
  entryPoints: ['src/background.ts', 'src/content.ts'],
  outdir,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  logLevel: 'info',
};
if (process.argv.includes('--watch')) await (await esbuild.context(options)).watch();
else await esbuild.build(options);
