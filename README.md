<h1 align="center">SpellscapeRT · 术境</h1>

<p align="center">
  <a href="https://threert.github.io/SpellscapeRT/"><strong>Play in the browser</strong></a> &nbsp;·&nbsp;
  <a href="https://threert.github.io/SpellscapeRT/preview.mp4">Watch 34 seconds</a> &nbsp;·&nbsp;
  <a href="https://github.com/threert/SpellscapeRT/releases/latest/download/SpellscapeRT.html">Download offline</a> &nbsp;·&nbsp;
  <a href="docs/controls.md">Controls</a> &nbsp;·&nbsp;
  <a href="docs/development.md">Build and test</a> &nbsp;·&nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

<a href="https://threert.github.io/SpellscapeRT/"><img src="docs/cover.webp" width="100%" alt="A traveler watching a black hole above the flooded Obsidian Circle, rendered by ThreeRT on Metal"></a>

Fly down a canyon, carve a river and turn it to ice. Stop time, fill the air with blades, then step aside and let them fly. A spell can pull a rock from the ground, break a tower or turn a stone giant into your traveling companion.

SpellscapeRT is a single-player sandbox built with **three.js**, **ThreeRT** and TypeScript. The same simulation and scene run in the browser and on the native hybrid renderer. Geometry, textures, character poses, spell effects and the score are generated in code. The cover is a native hardware ray tracing capture. The four views below are from the browser.

| [Fallen Orbit](https://threert.github.io/SpellscapeRT/?play=1&world=0) | [Verdant Vale](https://threert.github.io/SpellscapeRT/?play=1&world=2) |
|---|---|
| ![Flying toward the orbital wreckage at sunset](docs/orbit.webp) | ![Stone giants patrolling the river](docs/vale.webp) |
| [Greyhaven](https://threert.github.io/SpellscapeRT/?play=1&world=3) | [Aureole](https://threert.github.io/SpellscapeRT/?play=1&world=4) |
| ![A lightning storm over a flooded city street](docs/greyhaven.webp) | ![Golden ribbons reflected in a shallow sea](docs/aureole.webp) |

## First flight

- Open the [game](https://threert.github.io/SpellscapeRT/?lang=en) and choose **Skip** or step through the introduction. Click the scene to aim. **WASD** moves, **Q / E** changes altitude and **Shift** accelerates. Hold **4** and release to cast a black hole.
- **T** cycles through five worlds. **U** swaps travelers. **K** draws a sword. **Y** summons 96 drones. **L** restores the current world.
- **H** opens the field guide. Hold **Tab**, then add the right mouse button to browse both creation sets. **J** lets you track a challenge. There are 31 discoveries, ten school challenges and a timed finale.
- **P** replays the last nine seconds from four camera angles. **G** changes lighting, color and surface settings per world. **I** switches between English, Simplified Chinese and Japanese.
- On touch screens, steer with the left stick and swipe to look. Use **⇄** to change spell sets, then use the arrows to page through them. [Full controls and combos](docs/controls.md).

## Play with ThreeRT

With a compatible [ThreeRT player](https://threert.dev/download/) installed, select **Open in ThreeRT** on the [title screen](https://threert.github.io/SpellscapeRT/?intro=1&lang=en). The repository descriptor is [threert.json](threert.json). The [native package](https://threert.github.io/SpellscapeRT/threert/v1/files.json) uses the host's renderer and TSL modules. Hardware ray tracing depends on the device and runtime.

The [browser version](https://threert.github.io/SpellscapeRT/) uses WebGPU with a [WebGL 2 fallback](https://threert.github.io/SpellscapeRT/?gl=1). It needs no account or native runtime. Progress and lighting presets stay in local storage where available. Reloading starts a new scene.

For offline play, download [SpellscapeRT.html](https://github.com/threert/SpellscapeRT/releases/latest/download/SpellscapeRT.html) and open it in a recent desktop browser. All of the game code, art and sound fit in one file of roughly 1 MB.

## Build from source

Use Node.js 22.18 or later and npm.

```sh
git clone https://github.com/threert/SpellscapeRT.git
cd SpellscapeRT
npm ci
npm run dev
```

`npm test` runs type checks and simulation tests. `npm run site` builds a static site and verifies the ThreeRT package. These commands use public npm dependencies. The desktop executable and native capture tests need a separate ThreeRT SDK checkout. See the [development guide](docs/development.md) for the render paths, package format, test commands and project structure.

## Origin and license

This is an independent reimplementation inspired by [术境 · Spellscape v1](https://meshy.land/g/spellscape-pp4uxn2byqco). The reference was a Unity WebGL distribution with a web launcher. Its Unity project and C# sources were unavailable. The controls and interactions were studied through the playable build, then implemented here with new code, procedural art and synthesized sound. The maps, two travelers, tuning, camera work and final challenge sequence are this project's interpretations. No original Unity binaries, meshes, textures or recordings are distributed here.

The new work is available under the [MIT License](LICENSE). See the [three.js notice](src/assets/credits.txt). ThreeRT clients and SDKs are distributed separately.
