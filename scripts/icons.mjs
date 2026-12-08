// Draws the extension's icon, three diff lines with one changed word lit, into static/icon{16,48,128}.png.
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#1f2328"/>
  <rect x="24" y="32" width="80" height="12" rx="6" fill="#ffffff" opacity="0.35"/>
  <rect x="24" y="58" width="22" height="12" rx="6" fill="#ffffff" opacity="0.35"/>
  <rect x="52" y="54" width="40" height="20" rx="7" fill="#fb8f44"/>
  <rect x="24" y="84" width="58" height="12" rx="6" fill="#ffffff" opacity="0.35"/>
</svg>`;

const browser = await chromium.launch();
for (const size of [16, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`);
  await page.screenshot({ path: join(root, 'static', `icon${size}.png`), omitBackground: true });
  await page.close();
}
await browser.close();
