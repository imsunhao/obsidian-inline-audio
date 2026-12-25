// Development-only server: bind loopback and serve only four whitelisted routes.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import path from 'node:path';

async function main() {
  const sample = process.env.INLINE_AUDIO_SAMPLE;
  if (!sample) throw new Error('Set INLINE_AUDIO_SAMPLE to an existing local MP3.');
  const bundle = await build({ entryPoints: ['tests/preview.entry.ts'], bundle: true, write: false, platform: 'browser', target: 'es2020' });
  const routes = new Map([
    ['/', { mime: 'text/html; charset=utf-8', body: await readFile('tests/preview.html') }],
    ['/styles.css', { mime: 'text/css', body: await readFile('styles.css') }],
    ['/preview.js', { mime: 'text/javascript', body: Buffer.from(bundle.outputFiles[0].contents) }],
    ['/sample.mp3', { mime: 'audio/mpeg', body: await readFile(path.resolve(sample)) }],
  ]);
  createServer((req, res) => {
    const asset = routes.get(req.url === '/?demo' ? '/' : req.url ?? '/');
    if (!asset) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', asset.mime); res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (range) {
      const start = Number(range[1]); const end = Math.min(Number(range[2] || asset.body.length - 1), asset.body.length - 1);
      if (start > end) { res.writeHead(416).end(); return; }
      res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${asset.body.length}`, 'Content-Length': end - start + 1 });
      res.end(asset.body.subarray(start, end + 1));
    } else { res.writeHead(200, { 'Content-Length': asset.body.length }); res.end(asset.body); }
  }).listen(18762, '127.0.0.1', () => console.log('Preview: http://127.0.0.1:18762'));
}
void main();
