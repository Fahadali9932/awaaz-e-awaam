import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

// Render the existing public components with no browser, user credentials or backend.
export async function renderHomepageSnapshot(dist) {
  const temporary = await mkdtemp(join(process.cwd(), '.awaaz-prerender-'));
  try {
    await build({
      logLevel: 'warn',
      build: {
        ssr: resolve('src/entry-prerender.tsx'),
        outDir: temporary,
        emptyOutDir: true,
        manifest: false,
        ssrEmitAssets: false,
        rollupOptions: { output: { entryFileNames: 'render.mjs' } },
      },
    });
    const { renderPublicHomepage } = await import(pathToFileURL(join(temporary, 'render.mjs')).href);
    let markup = renderPublicHomepage();
    // The SSR and client builds can assign different asset URLs. Use the client manifest.
    const manifest = JSON.parse(await readFile(join(dist, '.vite', 'manifest.json'), 'utf8'));
    for (const [source, asset] of Object.entries(manifest)) {
      if (!/\.(png|jpe?g|svg|webp|avif|gif)$/i.test(source)) continue;
      const filename = source.split('/').pop();
      const stem = filename.slice(0, filename.lastIndexOf('.'));
      const extension = filename.slice(filename.lastIndexOf('.'));
      markup = markup.replaceAll('/' + source, '/' + asset.file);
      // Vite SSR normally emits identical hashed names; reconcile any hash difference.
      markup = markup.replaceAll(/\/(?:assets)\/[^"'\s<>]+/g, url => {
        const basename = url.split('/').pop();
        return basename.startsWith(stem + '-') && basename.endsWith(extension) ? '/' + asset.file : url;
      });
    }
    assert.match(markup, /data-home-snapshot="true"/);
    assert.match(markup, /<h1\b/);
    assert.match(markup, /YOUR COMPLAINT\./);
    assert.match(markup, /YOUR VOICE\./);
    assert.match(markup, /Report a public-service issue in your own words/);
    assert.match(markup, /href="\/submit"/);
    assert.match(markup, /href="\/about"/);
    assert.ok(!markup.includes('/src/assets/'), 'Unpublished source image URL in snapshot');
    for (const match of markup.matchAll(/(?:src|srcSet|href)="(\/assets\/[^"]+)"/gi)) {
      assert.ok((await stat(join(dist, match[1]))).isFile(), 'Snapshot asset must exist: ' + match[1]);
    }
    assert.ok(!/<(?:script|iframe)\b/i.test(markup), 'Unexpected executable or embedded content in snapshot');
    assert.ok(Buffer.byteLength(markup) < 300_000, 'Homepage snapshot exceeds 300KB');
    console.log('Static public homepage rendered:', Buffer.byteLength(markup), 'HTML bytes');
    return markup;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
