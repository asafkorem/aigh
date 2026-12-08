// Prepares the Chrome Web Store submission: store/*.png (1280×800 screenshots on public pull requests and the
// 440×280 promo tile), then aigh-store.zip, the store's build, to upload. `--images` stops before the zip.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const out = join(root, 'store');

const PANEL_PR = 'https://github.com/openai/codex/pull/62864/files';
const WORDS_PR = 'https://github.com/openai/codex/pull/6588/files';
const MOVED_PR = 'https://github.com/openai/codex/pull/65484/files';

// The screenshots use the GitHub CLI build: the same pages, already signed in.
execFileSync('node', ['build.mjs'], { cwd: root, stdio: 'inherit' });
const profile = mkdtempSync(join(tmpdir(), 'aigh-'));
execFileSync('sh', ['install.sh', '--from', dist, '--profile', profile], { cwd: root, stdio: 'inherit' });
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const page = await context.newPage();

/** Waits for the insights, then scrolls the first match to `offset` pixels below the top of the window. */
async function scrollTo(selector, offset) {
  await page.locator('.aigh-table').waitFor({ timeout: 120_000 });
  await page.waitForTimeout(1000);
  await page.locator(selector).first().evaluate((element, offset) => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - offset);
  }, offset);
  await page.waitForTimeout(500);
}

await page.goto(PANEL_PR);
await scrollTo('.aigh-panel', 16);
await page.screenshot({ path: join(out, '1-review-insights.png') });
// The Ask dialog, opened and left unsent: the script never clicks Comment.
await scrollTo('.aigh-panel .aigh-row', 140);
await page.locator('.aigh-panel .aigh-ask').first().click();
await page.screenshot({ path: join(out, '4-ask-the-owner.png') });
await page.keyboard.press('Escape');

await page.goto(WORDS_PR);
await page.locator('.aigh-word').first().waitFor({ timeout: 120_000 });
await scrollTo('tr:has(.aigh-word)', 140);
await page.screenshot({ path: join(out, '2-word-diffs.png') });

await page.goto(MOVED_PR);
await page.locator('td[data-aigh-block="moved-start"]').first().waitFor({ timeout: 120_000 });
await scrollTo('tr:has(td[data-aigh-block="moved-start"])', 140);
await page.screenshot({ path: join(out, '3-moved-code.png') });

await context.close();
rmSync(profile, { recursive: true, force: true });

const browser = await chromium.launch();
const tile = await browser.newPage({ viewport: { width: 440, height: 280 } });
const icon = readFileSync(join(root, 'static/icon128.png')).toString('base64');
await tile.setContent(`<style>
  body { margin: 0; width: 440px; height: 280px; display: flex; flex-direction: column; justify-content: center; gap: 14px;
    padding: 0 40px; box-sizing: border-box; background: #f6f8fa; font-family: -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 40px; font-weight: 600; color: #1f2328; letter-spacing: -0.02em; }
  .name img { width: 56px; height: 56px; }
  p { margin: 0; font-size: 21px; line-height: 1.35; color: #59636e; }
  b { color: #1f2328; font-weight: 600; }
</style>
<div class="name"><img src="data:image/png;base64,${icon}">aigh</div>
<p>Review <b>what changed</b>, not what moved: word diffs, hotspots and owners on GitHub.</p>`);
await tile.screenshot({ path: join(out, 'promo-tile.png') });
await browser.close();
console.log('Wrote the store images to store/.');

if (!process.argv.includes('--images')) {
  execFileSync('node', ['build.mjs', '--store'], { cwd: root, stdio: 'inherit' });
  const zip = join(root, 'aigh-store.zip');
  rmSync(zip, { force: true });
  execFileSync('zip', ['-qr', zip, '.'], { cwd: join(root, 'dist-store') });
  console.log('Wrote aigh-store.zip: upload it in the Chrome Web Store developer dashboard.');
}
