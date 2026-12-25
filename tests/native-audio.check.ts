// Bundled separately for a bounded smoke test in Obsidian's Chromium runtime.
// Detached DOM, zero volume, no note edits and no changes to existing audio elements.
import { PlayerController } from '../src/player.controller';

export async function checkNativeAudio(src: string) {
  const container = document.createElement('div');
  const audio = document.createElement('audio');
  audio.controls = true;
  audio.volume = 0;
  container.append(audio);
  const controller = new PlayerController(audio, { icon: (el, name) => { el.textContent = name; }, beforePlay: () => {} });
  const waitEvent = (name: string, timeout = 5000) => new Promise<void>((resolve, reject) => {
    const finish = () => { clearTimeout(timer); audio.removeEventListener(name, done); audio.removeEventListener('error', fail); };
    const done = () => { finish(); resolve(); };
    const fail = () => { finish(); reject(new Error(`Media error: ${audio.error?.message}`)); };
    const timer = setTimeout(() => { finish(); reject(new Error(`Timed out: ${name}`)); }, timeout);
    audio.addEventListener(name, done); audio.addEventListener('error', fail);
  });
  try {
    const metadata = waitEvent('loadedmetadata');
    audio.src = src;
    await metadata;
    if (!Number.isFinite(audio.duration) || audio.duration < 1) throw new Error('Invalid duration');
    const duration = audio.duration;
    audio.currentTime = duration - 0.25;
    const ended = waitEvent('ended');
    await controller.togglePlay();
    await ended;
    const onceStops = audio.paused && audio.ended && !audio.loop;
    controller.setLoop(true);
    // ended is still true here; togglePlay restarts from zero. Seek after starting.
    await controller.togglePlay();
    audio.currentTime = duration - 0.25;
    await new Promise(resolve => setTimeout(resolve, 1200));
    const loops = audio.loop && !audio.paused && !audio.ended && audio.currentTime < 3;
    const result = { duration, onceStops, loops, loopTime: audio.currentTime, error: audio.error?.message ?? null };
    if (!onceStops || !loops || audio.error) throw new Error(JSON.stringify(result));
    return result;
  } finally {
    controller.destroy();
    audio.removeAttribute('src'); audio.load(); container.remove();
  }
}
