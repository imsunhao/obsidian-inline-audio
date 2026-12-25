import { MarkdownView, Plugin, setIcon } from 'obsidian';
import { PlayerController } from './player.controller';

/** Reading-view only. Observers follow Markdown leaves and include asynchronous embeds. */
export default class InlineAudioPlugin extends Plugin {
  private players = new Map<HTMLAudioElement, PlayerController>();
  private watchers = new Map<HTMLElement, MutationObserver>();
  private timer: number | undefined;
  private stopped = false;

  onload() {
    this.registerEvent(this.app.workspace.on('layout-change', () => this.schedule()));
    this.registerEvent(this.app.workspace.on('file-open', () => this.schedule()));
    this.registerMarkdownPostProcessor(() => this.schedule());
    this.app.workspace.onLayoutReady(() => this.schedule());
  }

  private schedule() {
    if (this.stopped || this.timer !== undefined) return;
    // Yield to input/paint even if the host renderer reacts to our DOM changes.
    // A microtask observer/reconcile chain can otherwise starve the WebView.
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      if (!this.stopped) this.reconcile();
    }, 50);
  }

  private reconcile() {
    const roots = new Set<HTMLElement>();
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      if (!(leaf.view instanceof MarkdownView) || leaf.view.getMode() !== 'preview') continue;
      const root = leaf.view.contentEl;
      roots.add(root);
      if (!this.watchers.has(root)) {
        const Observer = root.ownerDocument.defaultView!.MutationObserver;
        const observer = new Observer(records => {
          // Text, icons and unrelated note changes do not affect the audio set.
          // Inspect changed subtrees, not just the mutation target: our wrapper
          // is inserted into an Obsidian-owned parent, outside .ial-player.
          if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => {
            if (node.nodeType !== 1) return false;
            const element = node as Element;
            return element.matches('audio') || element.querySelector('audio') !== null;
          }))) this.schedule();
        });
        observer.observe(root, { childList: true, subtree: true });
        this.watchers.set(root, observer);
      }
    }
    for (const [root, observer] of this.watchers) {
      if (!roots.has(root)) { observer.disconnect(); this.watchers.delete(root); }
    }
    const active = new Set<HTMLAudioElement>();
    for (const root of roots) {
      for (const audio of root.querySelectorAll<HTMLAudioElement>('.markdown-preview-view audio')) active.add(audio);
    }
    for (const [audio, player] of this.players) {
      if (!active.has(audio)) { player.destroy(); this.players.delete(audio); }
    }
    for (const audio of active) {
      if (this.players.has(audio)) continue;
      const player = new PlayerController(audio, {
        icon: setIcon,
        beforePlay: () => {
          for (const other of this.players.keys()) if (other !== audio && !other.paused) other.pause();
        },
      });
      this.players.set(audio, player);
    }
  }

  onunload() {
    this.stopped = true;
    if (this.timer !== undefined) window.clearTimeout(this.timer);
    this.timer = undefined;
    for (const observer of this.watchers.values()) observer.disconnect();
    this.watchers.clear();
    for (const player of this.players.values()) player.destroy();
    this.players.clear();
  }
}
