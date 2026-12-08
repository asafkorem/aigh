import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('install.sh', () => {
  it('connects the extension ID the manifest key makes', { timeout: 30_000 }, () => {
    const { key } = JSON.parse(readFileSync('static/manifest.json', 'utf8'));
    const id = [...createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)]
      .map((c) => String.fromCharCode(97 + Number.parseInt(c, 16)))
      .join('');
    expect(readFileSync('install.sh', 'utf8')).toContain(`EXTENSION_ID=${id}`);
  });
});
