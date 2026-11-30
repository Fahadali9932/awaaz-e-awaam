import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('citizen manifest contract', () => {
  it('keeps the root document on a citizen-scoped web manifest', () => {
    const repoRoot = process.cwd();
    const index = fs.readFileSync(path.resolve(repoRoot, 'index.html'), 'utf8');
    const manifestPath = path.resolve(repoRoot, 'public/citizen.webmanifest');

    expect(index).toContain('rel="manifest" href="/citizen.webmanifest"');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.name).toBe('Awaaz-e-Awam');
  });
});
