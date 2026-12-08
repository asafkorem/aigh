// Publishes the built extension as the GitHub release install.sh downloads: aigh.zip on tag v<manifest version>.
// Bump "version" in static/manifest.json and package.json first; running it again replaces that release's zip.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(join(root, 'static/manifest.json'), 'utf8'));
const tag = `v${version}`;
const zip = join(root, 'aigh.zip');

execFileSync('node', ['build.mjs'], { cwd: root, stdio: 'inherit' });
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.'], { cwd: join(root, 'dist') });

let exists = true;
try {
  execFileSync('gh', ['release', 'view', tag], { cwd: root, stdio: 'ignore' });
} catch {
  exists = false;
}
if (exists) execFileSync('gh', ['release', 'upload', tag, zip, '--clobber'], { cwd: root, stdio: 'inherit' });
else execFileSync('gh', ['release', 'create', tag, zip, '--title', `aigh ${version}`, '--generate-notes'], { cwd: root, stdio: 'inherit' });
rmSync(zip);
console.log(`Released ${tag}.`);
