# ThreeRT VFX · 特效清单

Visual effects by [ThreeRT](https://vfx.threert.dev/). The game uses the MIT-licensed [@threert/vfx](https://www.npmjs.com/package/@threert/vfx) player and 18 publicly distributed ThreeRT source packs. Select a screenshot to run that cast. The images are native Metal ray tracing captures.

以下特效由 ThreeRT 提供。点击实机图可在独立演示场景里试播，点击英文包名可打开 ThreeRT 发布的源码页。ThreeRT 和 WebGPU 使用完整特效。WebGL 2 与轻量模式优先使用最后一列的变体，空白处使用本项目的程序化特效。

| ThreeRT | Key | Spell | Full effect | Light variant |
|---|---|---|---|---|
| [![Native Singularity](vfx/hole.webp)](https://threert.github.io/SpellscapeRT/?showcase=hole) | 4 | 黑洞 · Black hole | [Singularity](https://vfx.threert.dev/singularity) | [Black Hole](https://vfx.threert.dev/black-hole) |
| [![Native Solar Cannon](vfx/qi.webp)](https://threert.github.io/SpellscapeRT/?showcase=qi) | 1 | 气功波 · Chi beam | [Solar Cannon](https://vfx.threert.dev/solar-cannon) | [Energy Beam](https://vfx.threert.dev/energy-beam) |
| [![Native Sky Rift](vfx/rift.webp)](https://threert.github.io/SpellscapeRT/?showcase=rift) | 5 | 星陨 · Skyfall | [Sky Rift](https://vfx.threert.dev/sky-rift) | — |
| [![Native World Splitter](vfx/ex.webp)](https://threert.github.io/SpellscapeRT/?showcase=ex) | 6 | 开天 · Sky cleaver | [World Splitter](https://vfx.threert.dev/world-splitter) | — |
| [![Native Blade Formation](vfx/court.webp)](https://threert.github.io/SpellscapeRT/?showcase=court) | 7 | 剑阵 · Sword rain | [Blade Formation](https://vfx.threert.dev/blade-formation) | — |
| [![Native Blossom Bow](vfx/bloom.webp)](https://threert.github.io/SpellscapeRT/?showcase=bloom) | 8 | 花之弓 · Bloom bow | [Blossom Bow](https://vfx.threert.dev/blossom-bow) | — |
| [![Native Cyclone Shuriken](vfx/blade.webp)](https://threert.github.io/SpellscapeRT/?showcase=blade) | 3 | 手里剑 · Shuriken | [Cyclone Shuriken](https://vfx.threert.dev/cyclone-shuriken) | [Spiral Shuriken](https://vfx.threert.dev/spiral-shuriken) |
| [![Native Signal Barrage](vfx/scan.webp)](https://threert.github.io/SpellscapeRT/?showcase=scan) | 2 | 信息弹 · Seeker scan | [Signal Barrage](https://vfx.threert.dev/signal-barrage) | — |
| [![Native Thunder Strike](vfx/thunder.webp)](https://threert.github.io/SpellscapeRT/?showcase=thunder) | F → LMB | 引雷 · Thunder call | [Thunder Strike](https://vfx.threert.dev/thunder-strike) | [Call Lightning](https://vfx.threert.dev/call-lightning) |
| [![Native Crimson Tempest](vfx/eye.webp)](https://threert.github.io/SpellscapeRT/?showcase=eye) | V | 绯暴天眼 · Crimson eye | [Crimson Tempest](https://vfx.threert.dev/crimson-tempest) | — |
| [![Native Celestial Downpour](vfx/field.webp)](https://threert.github.io/SpellscapeRT/?showcase=field) | B | 星陨潮 · Starfall | [Celestial Downpour](https://vfx.threert.dev/celestial-downpour) | [Meteor Tide](https://vfx.threert.dev/meteor-tide) |
| [![Native Detonation](vfx/blast.webp)](https://threert.github.io/SpellscapeRT/?showcase=blast) | R → LMB | 爆裂魔法 · Explosion | [Detonation](https://vfx.threert.dev/detonation) | — |
| [![Native Moonlit Blade](vfx/sword.webp)](https://threert.github.io/SpellscapeRT/?showcase=sword) | K → RMB¹ | 月蚀 · Eclipse | [Moonlit Blade](https://vfx.threert.dev/moonlit-blade) | — |

¹ Build energy with sword strikes, then right-click for the finisher. The reel charges it after four cuts. In pointer mode R and F open a targeting circle before the click.

¹ 按 K 进入剑士模式，连斩积满能量后按右键施放月蚀。演示场景会在四次斩击后补满能量。R 和 F 需要先指定落点，再按左键确认。

## How a cast reaches the screen

1. [Simulation cues](../src/game/cues.ts) capture the hand, heading, target, element and projectile identity on release. Contact creates a new record so an earlier replay frame cannot acquire a future impact.
2. [Timing](../src/fx/timeline.ts) maps the world clock to the lift, flight, strike and decay of each effect. It moves a second perspective camera into the coordinate system of the pack. Matching both clip planes keeps depth tests aligned with the player, terrain and enemies.
3. [The director](../src/fx/director.ts) runs the ThreeRT effect player on that clock, including when time stops. The world pass draws the effects into the existing HDR target before bloom. [Lighting](../src/fx/lighting.ts) maps a dominant local light back to the scene and modulates the sky. [Framing](../src/art/framing.ts) follows overhead attacks without changing the hit ray.
4. At most three detailed effects appear together, two on Low. A repeated move uses the newest detailed instance. Other projectiles, collisions and fields keep simulating. The cache retains up to six effects, three on Low. Gameplay has procedural fallbacks while a pack loads. The reel waits for the selected pack and requests the next one ahead of the cut.

## Sources and adaptations

See the [manifest and SHA-256 digests](../vendor/vfx/sources.json), [importer](../scripts/import-vfx.mjs) and [credits](../src/assets/credits.txt). The versioned source in this project is enough for a normal build. Recreating the imported files from the public downloads is optional.

```sh
npm ci
npm run import:vfx
npm run site
npm run test:vfx
```

The importer bundles only the effect modules and their reachable dependencies, omits the gallery character, practice targets, camera and controls, and saves the motion channels used by the effects. It converts textures and atlases to portable binary data. Raw textures are bounded to 512 pixels, or 1024 for selected atlases. The five light variants carry motion alone. TSL replaces the WGSL-only cloud in Call Lightning. The ice beam changes incident light and the effect colors while preserving the scene behind the refraction pass.

The [game code license](../LICENSE) applies to the original work in this project. The gallery downloads request acknowledgment of ThreeRT. Credit ThreeRT when reusing the packs and retain each dependency’s notice. The project uses the public archives and npm packages, so contributors need no private repository access.

本项目的原创代码与配乐采用 MIT 许可。特效作者为 ThreeRT，使用时请保留 ThreeRT 署名和相关依赖声明。日常构建直接使用已提交的文件。重新生成时，导入脚本会检查公开下载包的摘要，若上游内容已变化，会停止并提示审核。
