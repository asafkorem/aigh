// Takes the README's snapshots: the built extension in Chromium on public pull requests, light and dark,
// reading GitHub with your GitHub CLI login. Run `pnpm snapshots`; it writes docs/*.png.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const docs = join(root, 'docs');

// A prompt edit with code around it, a prose rewrite of a system prompt, and tests moved between crates.
const PANEL_PR = 'https://github.com/openai/codex/pull/62864/files';
const WORDS_PR = 'https://github.com/openai/codex/pull/6588/files';
const MOVED_PR = 'https://github.com/openai/codex/pull/65484/files';

execFileSync('node', ['build.mjs'], { cwd: root, stdio: 'inherit' });

for (const scheme of ['light', 'dark']) {
  const profile = mkdtempSync(join(tmpdir(), 'aigh-'));
  execFileSync('sh', ['install.sh', '--from', dist, '--profile', profile], { cwd: root, stdio: 'inherit' });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const suffix = scheme === 'dark' ? '-dark' : '';
  const page = await context.newPage();

  await page.goto(PANEL_PR);
  await page.locator('.aigh-table').waitFor({ timeout: 120_000 });
  await page.locator('.aigh-panel').screenshot({ path: join(docs, `panel${suffix}.png`) });
  await page.locator('.file-header:has(.aigh-chips)').first().screenshot({ path: join(docs, `file-header${suffix}.png`) });
  // The Ask dialog, opened and left unsent: the script never clicks Comment.
  await page.locator('.aigh-panel .aigh-ask').first().click();
  await page.locator('.aigh-overlay').screenshot({ path: join(docs, `ask${suffix}.png`) });
  await page.keyboard.press('Escape');

  await page.goto(WORDS_PR);
  await page.locator('.aigh-word').first().waitFor({ timeout: 120_000 });
  await page.waitForTimeout(500);
  // From two rows above the first changed word to the end of its run, as wide as the diff.
  const clip = await page.evaluate(() => {
    const first = document.querySelector('.aigh-word').closest('tr');
    const rows = [...first.closest('tbody').querySelectorAll('tr')];
    const at = rows.indexOf(first);
    const top = rows[Math.max(0, at - 2)];
    let last = first;
    for (const row of rows.slice(at)) {
      if (row.querySelector('.blob-code-context') && row !== first) break;
      last = row;
    }
    last = rows[Math.min(rows.length - 1, rows.indexOf(last) + 1)];
    top.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -60);
    const table = first.closest('table').getBoundingClientRect();
    const a = top.getBoundingClientRect();
    const b = last.getBoundingClientRect();
    return { x: table.x + scrollX, y: a.y + scrollY, width: table.width, height: Math.min(b.bottom - a.y, 900) };
  });
  await page.screenshot({ path: join(docs, `word-diff${suffix}.png`), clip, fullPage: true });

  await page.goto(MOVED_PR);
  await page.locator('td[data-aigh-block="moved-start"]').first().waitFor({ timeout: 120_000 });
  await page.screenshot({ path: join(docs, `moved${suffix}.png`), clip: await around(page, 'td[data-aigh-block="moved-start"]', 9), fullPage: true });

  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log('Wrote the snapshots to docs/.');

/** A clip of the page from two rows above the first match to `rows` rows below it, as wide as its diff. */
async function around(page, selector, rows) {
  return page.evaluate(
    ([selector, rows]) => {
      const first = document.querySelector(selector).closest('tr');
      const all = [...first.closest('tbody').querySelectorAll('tr')];
      const at = all.indexOf(first);
      const top = all[Math.max(0, at - 2)];
      const last = all[Math.min(all.length - 1, at + rows)];
      top.scrollIntoView({ block: 'start' });
      window.scrollBy(0, -60);
      const table = first.closest('table').getBoundingClientRect();
      const a = top.getBoundingClientRect();
      return { x: table.x + scrollX, y: a.y + scrollY, width: table.width, height: Math.min(last.getBoundingClientRect().bottom - a.y, 900) };
    },
    [selector, rows],
  );
}
