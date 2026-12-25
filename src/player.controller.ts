export function formatTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '--:--';
  const total = Math.floor(value);
  const seconds = String(total % 60).padStart(2, '0');
  const minutes = Math.floor(total / 60);
  return minutes < 60 ? `${minutes}:${seconds}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${seconds}`;
}

type Options = {
  icon: (element: HTMLElement, name: string) => void;
  beforePlay: () => void;
};

let nextLabelId = 0;

/** Uses the original media element and resource URL. Never routes audio through Web Audio. */
export class PlayerController {
  readonly element: HTMLDivElement;
  private cleanups: (() => void)[] = [];
  private disposed = false;
  private pendingPlay = false;
  private original: { controls: boolean; loop: boolean; rate: number; hidden: HTMLAudioElement['hidden'] };
  private play: HTMLButtonElement;
  private seek: HTMLInputElement;
  private time: HTMLSpanElement;
  private mode: HTMLButtonElement;
  private mute: HTMLButtonElement;
  private more: HTMLButtonElement;
  private panel: HTMLDivElement;
  private modeSelect: HTMLSelectElement;
  private speed: HTMLSelectElement;
  private volume: HTMLInputElement;
  private status: HTMLDivElement;
  private labels = new Map<HTMLElement, HTMLSpanElement>();
  private icons = new Map<HTMLElement, string>();

  constructor(readonly audio: HTMLAudioElement, private options: Options) {
    const doc = audio.ownerDocument;
    this.original = { controls: audio.controls, loop: audio.loop, rate: audio.playbackRate, hidden: audio.hidden };
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) => {
      const el = doc.createElement(tag);
      el.className = cls;
      parent?.append(el);
      return el;
    };
    this.element = make('div', 'ial-player');
    this.element.setAttribute('role', 'group');
    this.label(this.element, '音频播放器');
    const bar = make('div', 'ial-bar', this.element);
    const button = (cls: string, label: string) => {
      const el = make('button', `ial-button ${cls}`, bar);
      el.type = 'button';
      this.label(el, label);
      return el;
    };
    this.play = button('ial-play', '播放');
    this.time = make('span', 'ial-time', bar);
    this.seek = make('input', 'ial-seek', bar);
    this.seek.type = 'range';
    this.seek.min = '0';
    this.seek.max = '0';
    this.seek.step = '0.1';
    this.seek.value = '0';
    this.label(this.seek, '播放进度');
    this.mode = button('ial-mode', '播放模式：单次播放，点击切换为单曲循环');
    this.mute = button('ial-mute', '静音');
    this.more = button('ial-more', '播放设置');
    this.more.setAttribute('aria-expanded', 'false');
    this.panel = make('div', 'ial-settings', this.element);
    this.panel.hidden = true;
    // Inline disclosure rather than an overflow-prone floating menu: usable in narrow panes.
    const select = (label: string, cls: string, values: [string, string][]) => {
      const row = make('label', 'ial-field', this.panel);
      make('span', 'ial-label', row).textContent = label;
      const el = make('select', cls, row);
      this.label(el, label);
      for (const [value, text] of values) {
        const option = make('option', '', el);
        option.value = value;
        option.textContent = text;
      }
      return el;
    };
    this.modeSelect = select('播放模式', 'ial-mode-select', [['once', '单次播放'], ['loop', '单曲循环']]);
    this.speed = select('播放速度', 'ial-speed', [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(n => [String(n), `${n}×`]));
    const volumeLabel = make('label', 'ial-field', this.panel);
    make('span', 'ial-label', volumeLabel).textContent = '音量';
    this.volume = make('input', 'ial-volume', volumeLabel);
    this.volume.type = 'range';
    this.volume.min = '0';
    this.volume.max = '1';
    this.volume.step = '0.05';
    this.label(this.volume, '音量');
    this.status = make('div', 'ial-status', this.element);
    this.status.setAttribute('role', 'status');
    this.status.hidden = true;
    this.icon(this.more, 'ellipsis');

    this.listen(this.play, 'click', () => { void this.togglePlay(); });
    this.listen(this.seek, 'input', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Math.max(0, Math.min(audio.duration, Number(this.seek.value)));
        this.render();
      }
    });
    this.listen(this.mode, 'click', () => this.setLoop(!audio.loop));
    this.listen(this.modeSelect, 'change', () => this.setLoop(this.modeSelect.value === 'loop'));
    this.listen(this.speed, 'change', () => { audio.playbackRate = Number(this.speed.value); this.render(); });
    this.listen(this.mute, 'click', () => { audio.muted = !audio.muted; this.render(); });
    this.listen(this.volume, 'input', () => { audio.volume = Number(this.volume.value); audio.muted = false; this.render(); });
    this.listen(this.more, 'click', () => this.showSettings(Boolean(this.panel.hidden)));
    this.listen(this.element, 'keydown', event => {
      if ((event as KeyboardEvent).key === 'Escape' && !this.panel.hidden) {
        event.stopPropagation();
        this.showSettings(false);
        this.more.focus();
      }
    });
    this.listen(doc, 'pointerdown', event => {
      if (!this.element.contains(event.target as Node)) this.showSettings(false);
    });
    for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'play', 'pause', 'ended', 'volumechange', 'ratechange', 'emptied']) {
      this.listen(audio, event, () => this.render());
    }
    this.listen(audio, 'playing', () => this.message(''));
    this.listen(audio, 'error', () => this.message('音频无法加载，请确认文件已下载到本机，或暂时停用插件使用原生播放器。'));
    this.listen(audio, 'play', () => options.beforePlay());
    audio.loop = false;
    audio.controls = false;
    audio.hidden = true;
    audio.insertAdjacentElement('afterend', this.element);
    this.render();
  }

  private listen(target: EventTarget, event: string, callback: EventListener) {
    target.addEventListener(event, callback);
    this.cleanups.push(() => target.removeEventListener(event, callback));
  }

  private icon(element: HTMLElement, name: string) {
    if (this.icons.get(element) === name) return;
    this.options.icon(element, name);
    this.icons.set(element, name);
  }

  // Obsidian turns aria-label into a hover tooltip. Referenced, visually hidden
  // labels keep accessible names without either Obsidian or native title tips.
  private label(element: HTMLElement, text: string) {
    let label = this.labels.get(element);
    if (!label) {
      label = element.ownerDocument.createElement('span');
      label.className = 'ial-a11y';
      label.id = `ial-label-${++nextLabelId}`;
      this.element.append(label);
      this.labels.set(element, label);
      element.setAttribute('aria-labelledby', label.id);
    }
    if (label.textContent !== text) label.textContent = text;
  }

  setLoop(enabled: boolean) {
    this.audio.loop = enabled;
    this.render();
  }

  async togglePlay() {
    if (this.disposed || this.pendingPlay) return;
    if (!this.audio.paused) { this.audio.pause(); return; }
    this.options.beforePlay();
    if (this.audio.ended) this.audio.currentTime = 0;
    this.pendingPlay = true;
    this.message('');
    try {
      await this.audio.play();
      if (this.disposed) this.audio.pause();
    } catch (error) {
      if (!this.disposed) this.message(`播放失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.pendingPlay = false;
      if (!this.disposed) this.render();
    }
  }

  private showSettings(open: boolean) {
    this.panel.hidden = !open;
    this.more.setAttribute('aria-expanded', String(open));
  }

  private message(text: string) {
    this.status.textContent = text;
    this.status.hidden = !text;
  }

  render() {
    const a = this.audio;
    const validDuration = Number.isFinite(a.duration) && a.duration > 0;
    this.icon(this.play, a.paused ? 'play' : 'pause');
    this.label(this.play, a.paused ? '播放' : '暂停');
    this.element.classList.toggle('is-playing', !a.paused);
    const time = `${formatTime(a.currentTime)} / ${formatTime(a.duration)}`;
    if (this.time.textContent !== time) this.time.textContent = time;
    this.seek.disabled = !validDuration;
    this.seek.max = validDuration ? String(a.duration) : '0';
    this.seek.value = String(validDuration ? Math.min(a.currentTime, a.duration) : 0);
    this.seek.setAttribute('aria-valuetext', `${formatTime(a.currentTime)}，共 ${formatTime(a.duration)}`);
    this.seek.style.setProperty('--ial-progress', `${validDuration ? 100 * Math.max(0, Math.min(a.currentTime / a.duration, 1)) : 0}%`);
    this.icon(this.mode, a.loop ? 'repeat-1' : 'repeat');
    this.mode.classList.toggle('is-active', a.loop);
    this.mode.setAttribute('aria-pressed', String(a.loop));
    this.label(this.mode, a.loop ? '播放模式：单曲循环，点击切换为单次播放' : '播放模式：单次播放，点击切换为单曲循环');
    this.modeSelect.value = a.loop ? 'loop' : 'once';
    this.speed.value = String(a.playbackRate);
    this.icon(this.mute, a.muted || a.volume === 0 ? 'volume-x' : 'volume-2');
    this.label(this.mute, a.muted ? '取消静音' : '静音');
    this.volume.value = String(a.muted ? 0 : a.volume);
  }

  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.audio.pause();
    this.audio.controls = this.original.controls;
    this.audio.loop = this.original.loop;
    this.audio.playbackRate = this.original.rate;
    this.audio.hidden = this.original.hidden;
    this.element.remove();
  }
}
