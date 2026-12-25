# Inline Audio · 随文听

Replay a pronunciation, slow down a lecture, or loop a short recording while you read the paragraph beside it. Inline Audio adds compact controls to embedded audio in Obsidian's Reading view on desktop and mobile.

[中文说明](#随文听) · [Download the latest release](https://github.com/imsunhao/obsidian-inline-audio/releases/latest)

![Player preview with repeat enabled at 0.75× and a second player in a narrow pane](./docs/player.png)

## Play a clip

Embed a recording in your note with `![[practice.mp3]]`, then switch to **Reading view**. The editor and Live Preview keep their usual controls.

- Press **Play** to listen once. Starting another enhanced player pauses the previous one.
- Press **Repeat** to loop the entire clip. A highlighted **1** means repeat is on.
- Open **⋯** to change playback mode, choose a speed from 0.5× to 2×, or adjust volume. The panel labels are in Simplified Chinese.
- Drag the timeline to seek. On a narrow screen, the timeline moves below the buttons.

Each player has its own settings. Reopening the note or rebuilding the player resets them. Switching views or scrolling a player out of a rendered section can stop playback. Background playback depends on the device. On iOS, use the hardware volume buttons if the slider has no effect.

## Install manually

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/imsunhao/obsidian-inline-audio/releases/latest).
2. Put those three files directly in `.obsidian/plugins/inline-audio-loop/` inside your vault.
3. Reload Obsidian and enable **Inline Audio** under **Settings → Community plugins**.

## Privacy

The plugin uses the existing audio element and its original source. It makes no requests of its own, collects no analytics, and requires no account or payment. A remote audio embed still uses its original host. Your notes and recordings stay unchanged. Disabling the plugin restores the native controls.

## 随文听

在笔记里写入 `![[听力练习.mp3]]`，切换到**阅读视图**，就能一边看原文一边听录音。支持桌面和手机，编辑视图和实时预览保留原生控件。

- 默认播放一次。点击循环按钮，数字 **1** 亮起后会重复播放整段录音。再点一次即可关闭。
- 点击 **⋯** 调节播放模式、0.5～2 倍速和音量。拖动进度条可以回听某一句。
- 播放另一段时，上一段会自动暂停。每个播放器单独设置，重新打开笔记或重新渲染播放器后恢复默认值。
- 手机端请先确认音频已下载。离开页面或滚动到播放器被回收时，音频可能停止。锁屏播放取决于系统，iOS 上可用机身按键调节音量。

从[最新版本](https://github.com/imsunhao/obsidian-inline-audio/releases/latest)下载 `main.js`、`manifest.json` 和 `styles.css`，放进仓库内的 `.obsidian/plugins/inline-audio-loop/`。重新加载 Obsidian，在「设置 → 第三方插件」中启用 **Inline Audio**。

插件免费，无需账号，不收集使用数据，不修改笔记或音频。它沿用原有的音频地址，远程音频仍由原站提供。停用插件即可恢复原生播放器。

## Development

Use Node.js 24.15 or later in the 24.x line. Run the following from the repository root.

```sh
npm ci
npm run check
npm run lint
npm test
npm run build
```

The build writes `main.js` beside `manifest.json` and `styles.css`. For a local browser preview, run `INLINE_AUDIO_SAMPLE=/path/to/clip.mp3 npx tsx tests/preview.server.ts` and open `http://127.0.0.1:18762/`. Only the local preview serves the selected sample. No recordings are bundled.

## License

[MIT](./LICENSE). The plugin uses Obsidian’s built-in icons. The browser preview uses [Lucide](https://lucide.dev/) icon paths under the [Lucide and Feather licenses](./docs/lucide-license.txt).
