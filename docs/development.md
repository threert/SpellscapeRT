# Development guide · 开发说明

[Play](https://threert.github.io/SpellscapeRT/) · [Controls](controls.md) · [ThreeRT VFX](effects.md) · [中文首页](../README.zh-CN.md)

## Browser and package

Use Node.js 22.18 or later. The scripts run TypeScript directly in Node. The lockfile pins three.js r187 and the toolchain. Vite serves the browser app from `src`. It inserts the module tag at build time, leaving the source HTML usable by the native host.

```sh
npm ci
npm run dev
```

| Command | Output |
|---|---|
| `npm run build` | Type-check and build a standalone browser game in `dist` |
| `npm run package` | Build and verify a native package in `.threert/package` |
| `npm run site` | Build the browser game, package, descriptor, poster and license notices in `dist` |
| `npm run preview` | Serve the latest build at a local HTTP address |
| `npm run format` | Format source, build scripts and tests |

The browser game uses relative paths. Serve the whole `dist` folder over HTTPS or localhost. Opening `dist/index.html` directly can block the external ES module. For an offline build, `npm run site` also writes `output/SpellscapeRT.html`. Its embedded module and license notices are ready to open from disk. No database, API key, remote art bundle or runtime CDN is required.

网页与 ThreeRT 包都能通过公开 npm 依赖构建。执行 `npm ci` 后用 `npm run dev` 开发。执行 `npm run site` 后，用 `npm run preview` 预览，或把 `dist` 目录发布到 HTTPS 静态服务器。需要双击运行时，请使用同时生成的单文件 `output/SpellscapeRT.html`。

### Render paths

- The browser uses `WebGPURenderer` from `three/webgpu` with a TSL post-processing pass, terrain normal maps, shadow maps and an optional planar water reflection. `?gl=1` selects WebGL 2. Low quality removes shadow maps and planar reflection. Standard and high use different shadow sizes and reflection resolutions.
- On ThreeRT, the scene reuses the host's three.js and TSL objects. The [descriptor](../threert.json) requests hybrid rendering, temporal denoising and two reflection samples. The native renderer supplies tracing when supported. Short-lived transparent glow and trails use the compositing pass. A tracer can therefore handle solid objects without rebuilding geometry for every particle.
- The [package builder](../scripts/package.ts) keeps host modules external to the bundle, inlines the three.js bloom addon and checks that the module has no unresolved imports. `files.json` indexes the HTML, JavaScript, credits and 18 VFX packs by byte length and SHA-256. The module length is counted in UTF-16 code units.

The [effect source map](effects.md) lists 13 full effects and five light variants. Their modules and media are checked in. The browser and ThreeRT package share the same files in `dist/threert/v1/assets/vfx`. Each file is a gzip stream with an uncompressed ZIP inside. A browser uses streaming decompression. The standalone SDK build expands the outer stream ahead of time and reindexes its local files. The offline HTML embeds all packs as data blocks.

### URL options

| Query | Effect |
|---|---|
| `?lang=zh`, `?lang=en`, `?lang=ja` | Initial language |
| `?intro=1` or `?play=1` | Show the introduction or go directly to the world |
| `?world=2&play=1` | Start in the Vale. World indices run from 0 to 4 |
| `?gl=1` | Force the WebGL 2 backend |
| `?showcase=hole` | Launch the real-time reel. Substitute any ID in the [source manifest](../vendor/vfx/sources.json) without the Lite suffix |
| `?vfx=lite` or `?vfx=off` | Select the compact packs or compare with procedural effects only |
| `?touch=1` or `?touch=0` | Force touch or desktop controls |
| `?test=1` | Expose `window.g`, `window.s` and `window.app` to the local test harness |

## Native SDK

The player can open `threert://github.com/threert/SpellscapeRT` with the [published manifest](https://threert.github.io/SpellscapeRT/threert/v1/files.json). To build the desktop host from source, use a compatible, initialized ThreeRT SDK checkout containing `cli/threert.ts` and its native dependencies. Set `THREERT_DIR` to the checkout root. It defaults to `../ThreeRT`. No SDK code or player binaries are vendored here.

```sh
export THREERT_DIR=/absolute/path/to/ThreeRT
npm run package:sdk
npm run desktop
npm run native
```

In PowerShell, set `$env:THREERT_DIR = 'D:\path\to\ThreeRT'`. The SDK and the public packer share the `.threert/package` output folder. Running `npm run site` always rebuilds that package with the public packer.

普通玩家可从标题页启动 ThreeRT。编译原生宿主时，需自行准备已完成依赖配置的 ThreeRT SDK 源码目录，设置 `THREERT_DIR`。`npm run desktop` 生成桌面版，`npm run native` 构建并启动窗口。游戏内按 **O**、**]**、**I** 可避免桌面宿主保留的功能键。

## Windows sound

In a browser or a ThreeRT host with Web Audio, the [orchestra](../src/ui/orchestra.ts) schedules the live score against the audio clock. The score uses 32 bars at 144 BPM, 10 synthesized instruments and independent music and spell buses. `npm run score` writes WAV and MP3 versions of *Fallen Orbit* in `output/audio`. Add `-- --effects` for 23 individual cues. The export uses Chrome and FFmpeg. The sound bank is also available as a [ZIP](https://threert.github.io/SpellscapeRT/SpellscapeRT-audio.zip).

For a Windows desktop SDK shell without Web Audio, install Chrome and FFmpeg and build on Windows with the SDK configured as above. The following commands create a separate preview under `.threert/windows`. The shortcut step targets the current user's desktop.

```powershell
npm run windows
.\.threert\windows\Shortcut.ps1
```

Open **SpellscapeRT 1.1 - ThreeRT** from the desktop. The [companion](../scripts/windows/Player.cs) uses .NET Framework and WPF on Windows. It plays a rendered loop of the full combat theme and triggers local effects from the same simulation events. M and N control the two buses. The theme in this mode stays in one key and arrangement. Closing the window ends playback. Run `SpellscapePlayer.exe --test-audio` from the generated folder for a silent check of both audio clocks. The result goes to `sound.log`.

Windows 独立 SDK 宿主缺少 Web Audio 时，可用上述命令构建带配乐的桌面试玩版。通过用户桌面的快捷方式启动。配乐采用完整战斗编曲的循环录音，音效仍由实时命中事件触发。浏览器和支持 Web Audio 的宿主会随世界、剑士模式和时停改变编曲。SDK 运行时文件需自行安装。

## Tests

```sh
npm test
npm run site
npx playwright install chromium
npm run test:web
```

`npm test` checks the bindings in all five worlds, earns all 31 discoveries and 11 seals, exercises the finale timeout, and checks collisions, gravity, reconstruction, time stop, water strength and replay. It also compares incremental terrain normals, colors and plant transforms with a full rebuild after edits, floods and undo.

The browser suite runs against `dist`. It uses a clean browser context and captures the introduction, all five realms, charged magic, flight, the atlas, a drone fight, sword stance, replay, lighting controls and portrait and landscape touch controls. It then verifies the downloaded package hashes and loads its game module with stock three.js globals on WebGL 2. That last test checks module compatibility independently of the native tracer. Screenshots go to `output/web`.

Use `BROWSER_CHANNEL=chrome` to select an installed Chrome. Set `SPELLSCAPE_URL` to a published site with the trailing slash to test a deployment. The native checks require the SDK.

```sh
SPELLSCAPE_URL=https://threert.github.io/SpellscapeRT/ npm run test:web
npm run capture
npm run test:native
```

`capture` renders the native scene into `output/threert.png`. The desktop HUD is a separate surface and is absent from this capture. `test:native` runs 450 frames, 90 per world. [The input script](../tests/native.scene.ts) uses a fixed simulation step, checks gameplay state at each stop and records the renderer log in `output/tour.log`. Its timing output is for comparisons on the same device. It excludes the first ten frames of each world.

先构建站点再运行网页测试。`npm run test:web` 会模拟键盘、鼠标、双指触控和存档恢复，同时校验下载包。原生测试中，`npm run capture` 输出无 HUD 的原生截图，`npm run test:native` 在五个世界分别运行 90 帧并检查实际游戏状态。

The following WebGPU checks use Chrome by default. Set `BROWSER_CHANNEL` to change the Playwright channel. The native capture test uses the separately installed ThreeRT SDK.

```sh
npm run test:vfx
npm run test:vfx:native
npm run test:vfx:native -- hole court sword
```

The browser test checks 41 WebGPU and 16 WebGL 2 frames. It reads the scene HDR attachment before tone mapping, reports invalid color values and captures `output/checks`. On both backends it then rotates four casts through three cache slots and checks that the number of textures, geometries and uniform buffers and the texture allocation size settle. The native pass renders each cast in a fresh process, saves PNGs and logs under `output/vfx`, and checks load and render status. The tests also cover the reel clock, cache limits, score timing and snapshots before and after a projectile hits.

## Record the gameplay preview

After `npm run site`, run `npm run film -- --board` to check the shot list, then `npm run film` to render a 1080p, 30 fps movie. You need Chromium and an FFmpeg build with libx264. Allow about 1.5 GB of scratch space. `FILM_LANG=en` selects English. The default is Chinese.

The [capture script](../scripts/film.ts) plays the same 13 casts available in the interactive reel over 1,600 frames, advances the simulation by one frame at a time and schedules the in-game synthesizer in an offline audio context. The high-resolution version is `output/SpellscapeRT.mp4`. Copy `output/preview.mp4` to `dist/preview.mp4` when publishing the optional 720p video. Game startup never downloads the film.

## Where to change things

| Files | Responsibility |
|---|---|
| [catalog.ts](../src/game/catalog.ts) | Three language tables, action names and key bindings |
| [game.ts](../src/game/game.ts) | Input state, aiming and simulation steps of at most 1/60 second |
| [spells.ts](../src/game/spells.ts), [creation.ts](../src/game/creation.ts) | Charge, release, targeting, melee, structures, portals and terrain tools |
| [physics.ts](../src/game/physics.ts), [terrain.ts](../src/game/terrain.ts) | Collision, motion, water levels, destruction and restoration |
| [atlas.ts](../src/game/atlas.ts), [reel.ts](../src/game/reel.ts) | Discovery signals, ordered challenges and a nine-second rolling replay |
| [stage.ts](../src/art/stage.ts), [weather.ts](../src/art/weather.ts), [light.ts](../src/art/light.ts) | Camera, sky, lighting and render passes |
| [surface.ts](../src/art/surface.ts), [ground.ts](../src/art/ground.ts), [vegetation.ts](../src/art/vegetation.ts) | Editable mesh, affected regions, river strips and instanced foliage |
| [hero.ts](../src/art/hero.ts), [actors.ts](../src/art/actors.ts), [magic.ts](../src/art/magic.ts) | Articulated travelers, creatures, props and effects |
| [ui](../src/ui), [index.html](../src/index.html) | Desktop and touch input, overlays, audio synthesis and local settings |

The player clock continues while the world clock is stopped. Delayed strikes, projectiles, moving enemies and fields use world time. Replays hold a ring of state snapshots so the camera can be changed during playback without changing live objects. The atlas, settings and saved light presets use local storage under `spellscape.rt.v1.`. Scene edits and replay frames are temporary.

## Scope

This project reconstructs the visible play systems of the supplied WebGL build. It has its own world layouts, art direction, physics constants, scoring, editor channels and finale order. It does not read Unity data or import previous saves. Sound is synthesized when a host offers Web Audio. A host without Web Audio runs silently unless paired with the optional Windows companion. To report a rendering issue, include the world, key sequence, device, backend shown by **F4** and whether `?gl=1` changes the result.
