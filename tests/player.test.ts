import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { PlayerController, formatTime } from '../src/player.controller';

function fixture() {
  const dom = new JSDOM('<div><audio controls src="app://vault/audio.mp3"></audio></div>');
  const doc = dom.window.document;
  const audio = doc.querySelector('audio')!;
  let paused = true;
  let duration = 51.372;
  let ended = false;
  Object.defineProperties(audio, {
    paused: { get: () => paused }, duration: { get: () => duration }, ended: { get: () => ended },
  });
  audio.play = async () => { paused = false; audio.dispatchEvent(new dom.window.Event('play')); };
  audio.pause = () => { paused = true; audio.dispatchEvent(new dom.window.Event('pause')); };
  let beforePlay = 0;
  const controller = new PlayerController(audio, {
    icon: (el, name) => { el.textContent = name; }, beforePlay: () => { beforePlay++; },
  });
  const find = <T extends HTMLElement>(selector: string) => doc.querySelector<T>(selector)!;
  return { dom, doc, audio, controller, find, setDuration: (v: number) => { duration = v; }, setEnded: () => { ended = true; }, beforePlay: () => beforePlay };
}

test('format unknown durations, minutes and hours', () => {
  assert.equal(formatTime(NaN), '--:--');
  assert.equal(formatTime(Infinity), '--:--');
  assert.equal(formatTime(-1), '--:--');
  assert.equal(formatTime(51.372), '0:51');
  assert.equal(formatTime(3661), '1:01:01');
});

test('unchanged playback updates do not rebuild icon or text nodes', async () => {
  const f = fixture();
  const records: MutationRecord[] = [];
  const observer = new f.dom.window.MutationObserver(changes => records.push(...changes));
  observer.observe(f.controller.element, { childList: true, subtree: true });
  for (let i = 0; i < 200; i++) f.controller.render();
  await Promise.resolve();
  assert.equal(records.length, 0);
  await f.controller.togglePlay();
  assert.equal(f.find('.ial-play').textContent, 'pause');
  observer.disconnect();
  f.controller.destroy(); f.dom.window.close();
});

test('enhances the same media without changing URL; defaults to once and restores on unload', () => {
  const f = fixture();
  assert.equal(f.audio.getAttribute('src'), 'app://vault/audio.mp3');
  assert.equal(f.audio.controls, false);
  assert.equal(f.audio.hidden, true);
  assert.equal(f.audio.loop, false);
  assert.equal(f.find('.ial-time').textContent, '0:00 / 0:51');
  f.controller.setLoop(true);
  f.audio.playbackRate = 1.5;
  f.controller.destroy();
  assert.equal(f.audio.controls, true);
  assert.equal(f.audio.hidden, false);
  assert.equal(f.audio.loop, false);
  assert.equal(f.audio.playbackRate, 1);
  assert.equal(f.doc.querySelector('.ial-player'), null);
  f.controller.destroy();
  f.dom.window.close();
});

test('mode button and settings select stay in sync; controls are independent', () => {
  const f = fixture();
  const mode = f.find<HTMLButtonElement>('.ial-mode');
  mode.click();
  assert.equal(f.audio.loop, true);
  assert.equal(mode.getAttribute('aria-pressed'), 'true');
  const select = f.find<HTMLSelectElement>('.ial-mode-select');
  assert.equal(select.value, 'loop');
  select.value = 'once';
  select.dispatchEvent(new f.dom.window.Event('change'));
  assert.equal(f.audio.loop, false);
  assert.equal(mode.getAttribute('aria-pressed'), 'false');
  const second = fixture();
  f.controller.setLoop(true);
  assert.equal(second.audio.loop, false);
  f.controller.destroy(); second.controller.destroy(); f.dom.window.close(); second.dom.window.close();
});

test('play/pause reflects media events and restarts ended audio', async () => {
  const f = fixture();
  await f.controller.togglePlay();
  assert.equal(f.audio.paused, false);
  assert.equal(f.doc.getElementById(f.find('.ial-play').getAttribute('aria-labelledby')!)?.textContent, '暂停');
  assert.ok(f.beforePlay() > 0);
  await f.controller.togglePlay();
  assert.equal(f.audio.paused, true);
  f.audio.currentTime = 51;
  f.setEnded();
  await f.controller.togglePlay();
  assert.equal(f.audio.currentTime, 0);
  f.controller.destroy(); f.dom.window.close();
});

test('rejected play promises are visible, not unhandled', async () => {
  const f = fixture();
  f.audio.play = async () => { throw new Error('NotAllowedError'); };
  await f.controller.togglePlay();
  assert.match(f.find('.ial-status').textContent!, /NotAllowedError/);
  assert.equal(f.find('.ial-status').hidden, false);
  f.controller.destroy(); f.dom.window.close();
});

test('seek/unknown duration, speed, volume and mute', () => {
  const f = fixture();
  const seek = f.find<HTMLInputElement>('.ial-seek');
  seek.value = '25'; seek.dispatchEvent(new f.dom.window.Event('input'));
  assert.equal(f.audio.currentTime, 25);
  f.setDuration(NaN); f.controller.render();
  assert.equal(seek.disabled, true);
  assert.equal(seek.max, '0');
  const speed = f.find<HTMLSelectElement>('.ial-speed');
  speed.value = '1.5'; speed.dispatchEvent(new f.dom.window.Event('change'));
  assert.equal(f.audio.playbackRate, 1.5);
  const volume = f.find<HTMLInputElement>('.ial-volume');
  volume.value = '0.5'; volume.dispatchEvent(new f.dom.window.Event('input'));
  assert.equal(f.audio.volume, 0.5);
  f.find<HTMLButtonElement>('.ial-mute').click();
  assert.equal(f.audio.muted, true);
  f.controller.destroy(); f.dom.window.close();
});

test('settings are keyboard dismissible, outside click closes, teardown removes listeners', () => {
  const f = fixture();
  const more = f.find<HTMLButtonElement>('.ial-more');
  more.click();
  assert.equal(more.getAttribute('aria-expanded'), 'true');
  f.controller.element.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  assert.equal(f.doc.activeElement, more);
  more.click();
  f.doc.body.dispatchEvent(new f.dom.window.Event('pointerdown', { bubbles: true }));
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  const oldMode = f.find<HTMLButtonElement>('.ial-mode');
  f.controller.destroy();
  oldMode.click();
  assert.equal(f.audio.loop, false);
  f.dom.window.close();
});

test('pending play resolved after teardown is paused', async () => {
  const f = fixture();
  let resolve!: () => void;
  let pauses = 0;
  f.audio.pause = () => { pauses++; };
  f.audio.play = () => new Promise<void>(r => { resolve = r; });
  const playing = f.controller.togglePlay();
  f.controller.destroy();
  resolve(); await playing;
  assert.equal(pauses, 2);
  f.dom.window.close();
});

test('no hover-tip attributes; accessible names remain and update during playback', async () => {
  const f = fixture();
  await f.controller.togglePlay();
  f.controller.setLoop(true);
  assert.equal(f.controller.element.querySelectorAll('[title], [aria-label]').length, 0);
  assert.equal(f.controller.element.hasAttribute('aria-label'), false);
  for (const el of [f.controller.element, ...f.controller.element.querySelectorAll('button, input, select')]) {
    const label = f.doc.getElementById(el.getAttribute('aria-labelledby')!);
    assert.ok(label?.textContent, 'each control retains an accessible name');
  }
  assert.match(f.doc.getElementById(f.find('.ial-mode').getAttribute('aria-labelledby')!)!.textContent!, /单曲循环/);
  f.controller.destroy(); f.dom.window.close();
});
