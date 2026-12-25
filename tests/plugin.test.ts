import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const bundle = buildSync({ entryPoints: ['src/plugin.entry.ts'], bundle: true, write: false, platform: 'browser', format: 'cjs', external: ['obsidian'] }).outputFiles[0].text;

test('existing and delayed embeds: no duplicate players, independent repeat, cleanup on mode switch and unload', async () => {
  const dom = new JSDOM('<div id="view"><div class="markdown-preview-view"></div></div>');
  dom.window.HTMLMediaElement.prototype.pause = function () {};
  const root = dom.window.document.querySelector<HTMLElement>('#view')!;
  const preview = root.firstElementChild!;
  for (let i = 0; i < 7; i++) {
    const audio = dom.window.document.createElement('audio');
    audio.controls = true;
    audio.src = `app://vault/${i}.mp3`;
    preview.append(audio);
  }
  class MarkdownView {
    contentEl = root;
    mode = 'preview';
    getMode() { return this.mode; }
  }
  const view = new MarkdownView();
  const callbacks: Record<string, () => void> = {};
  const app = { workspace: {
    getLeavesOfType: () => [{ view }],
    on: (name: string, callback: () => void) => { callbacks[name] = callback; return {}; },
    onLayoutReady: (callback: () => void) => callback(),
  } };
  class Plugin {
    app = app;
    registerEvent() {}
    registerMarkdownPostProcessor(callback: () => void) { callbacks.processor = callback; }
  }
  const module = { exports: {} as any };
  vm.runInNewContext(bundle, { module, exports: module.exports, window: dom.window,
    require: () => ({ Plugin, MarkdownView, setIcon: (el: HTMLElement, name: string) => { el.textContent = name; } }),
  });
  const plugin = new module.exports.default();
  const settle = () => new Promise(resolve => setTimeout(resolve, 80));
  let scans = 0;
  const reconcile = plugin.reconcile.bind(plugin);
  plugin.reconcile = () => { scans++; reconcile(); };
  plugin.onload(); await settle();
  assert.equal(root.querySelectorAll('.ial-player').length, 7);
  assert.equal(scans, 1, 'mounting controls must not trigger another scan');
  const initialScans = scans;
  for (let i = 0; i < 200; i++) {
    const text = dom.window.document.createElement('span');
    text.textContent = String(i);
    preview.append(text);
    text.remove();
    root.querySelector('audio')!.dispatchEvent(new dom.window.Event('timeupdate'));
  }
  await settle();
  assert.equal(scans, initialScans, 'unrelated DOM and playback updates must not rescan');
  for (let i = 0; i < 200; i++) callbacks.processor();
  callbacks.processor(); callbacks['layout-change'](); await settle();
  assert.equal(scans, initialScans + 1, 'bursts are coalesced into one timer');
  assert.equal(root.querySelectorAll('.ial-player').length, 7);
  root.querySelector<HTMLButtonElement>('.ial-mode')!.click();
  assert.equal(root.querySelectorAll('audio')[0].loop, true);
  assert.equal(root.querySelectorAll('audio')[1].loop, false);
  const delayed = dom.window.document.createElement('audio');
  delayed.controls = true;
  preview.append(delayed); await settle();
  assert.equal(root.querySelectorAll('.ial-player').length, 8);
  delayed.remove(); await settle();
  assert.equal(root.querySelectorAll('.ial-player').length, 7);
  view.mode = 'source'; callbacks['layout-change'](); await settle();
  assert.equal(root.querySelectorAll('.ial-player').length, 0);
  assert.ok([...root.querySelectorAll('audio')].every(audio => audio.controls && !audio.hidden && !audio.loop));
  view.mode = 'preview'; callbacks['layout-change'](); await settle();
  assert.equal(root.querySelectorAll('.ial-player').length, 7);
  callbacks.processor();
  const scansBeforeUnload = scans;
  plugin.onunload(); callbacks.processor(); await settle();
  assert.equal(scans, scansBeforeUnload, 'unload cancels queued work');
  assert.equal(root.querySelectorAll('.ial-player').length, 0);
  assert.ok([...root.querySelectorAll('audio')].every(audio => audio.controls && !audio.hidden));
  dom.window.close();
});
