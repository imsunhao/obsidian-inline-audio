import { PlayerController } from '../src/player.controller';
import { checkNativeAudio } from './native-audio.check';

const paths: Record<string, string[]> = {
  play: ['m9 5 11 7-11 7V5Z'], pause: ['M8 5v14M16 5v14'],
  repeat: ['m17 2 4 4-4 4', 'M3 11V9a3 3 0 0 1 3-3h15', 'm7 22-4-4 4-4', 'M21 13v2a3 3 0 0 1-3 3H3'],
  'repeat-1': ['m17 2 4 4-4 4', 'M3 11V9a3 3 0 0 1 3-3h15', 'm7 22-4-4 4-4', 'M21 13v2a3 3 0 0 1-3 3H3', 'm10 10 2-1v6'],
  'volume-2': ['m11 5-6 4H2v6h3l6 4V5Z', 'M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14'],
  'volume-x': ['m11 5-6 4H2v6h3l6 4V5Z', 'm17 9 5 6m0-6-5 6'],
  ellipsis: ['M5 12h.01M12 12h.01M19 12h.01'],
};
const controllers: PlayerController[] = [];
for (const audio of document.querySelectorAll('audio')) {
  controllers.push(new PlayerController(audio, {
    icon: (el, name) => {
      el.replaceChildren();
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
      for (const d of paths[name] ?? []) { const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', d); svg.append(p); }
      el.append(svg);
    },
    beforePlay: () => controllers.forEach(c => { if (c.audio !== audio) c.audio.pause(); }),
  }));
}
document.querySelector('#check')!.addEventListener('click', async () => {
  const out = document.querySelector('#result')!;
  out.textContent = '正在测试真实媒体结束和循环（无声）…';
  try { out.textContent = JSON.stringify(await checkNativeAudio('/sample.mp3'), null, 2); }
  catch (error) { out.textContent = String(error); }
});
document.querySelector('#theme')!.addEventListener('click', () => document.body.classList.toggle('dark'));

if (location.search === '?demo') {
  document.body.classList.add('demo');
  controllers.forEach((player, index) => {
    const seek = () => { player.audio.currentTime = index === 0 ? 32 : 14; player.render(); };
    if (player.audio.readyState) seek();
    else player.audio.addEventListener('loadedmetadata', seek, { once: true });
  });
  const first = controllers[0]!;
  first.setLoop(true);
  first.audio.playbackRate = 0.75;
  first.element.querySelector<HTMLButtonElement>('.ial-more')!.click();
  first.render();
}
