<h1 align="center">术境 · SpellscapeRT</h1>

<p align="center">
  <a href="https://threert.github.io/SpellscapeRT/?lang=zh"><strong>直接试玩</strong></a> &nbsp;·&nbsp;
  <a href="https://threert.github.io/SpellscapeRT/preview.mp4">34 秒实机演示</a> &nbsp;·&nbsp;
  <a href="https://github.com/threert/SpellscapeRT/releases/latest/download/SpellscapeRT.html">下载离线版</a> &nbsp;·&nbsp;
  <a href="docs/controls.md">键位与连招</a> &nbsp;·&nbsp;
  <a href="docs/development.md">开发与测试</a> &nbsp;·&nbsp;
  <a href="README.md">English</a>
</p>

<a href="https://threert.github.io/SpellscapeRT/?lang=zh"><img src="docs/cover.webp" width="100%" alt="夜石阵水面上方的黑洞，ThreeRT 在 Metal 上的原生渲染实拍"></a>

沿着峡谷飞行，开出一条河再将它冻成冰。暂停时间，向空中连发三轮飞刃，调整好位置再让时间流动。瞄准巨石，你可以把它抛出去、聚在身边，或将它唤醒为同行的巨像。

这是用 **three.js、ThreeRT 和 TypeScript** 重写的单人施法沙盒。浏览器和原生渲染器共用同一套场景与玩法。地形、几何体、材质贴图、角色动作、法术特效与配乐都由代码生成。封面来自 ThreeRT 原生硬件光追，下方为浏览器实机截图。

| [坠环盆地](https://threert.github.io/SpellscapeRT/?play=1&lang=zh&world=0) | [青岚谷](https://threert.github.io/SpellscapeRT/?play=1&lang=zh&world=2) |
|---|---|
| ![夕照下的飞环残骸和哨兵](docs/orbit.webp) | ![沿河巡行的石巨像](docs/vale.webp) |
| [灰港](https://threert.github.io/SpellscapeRT/?play=1&lang=zh&world=3) | [悬金渊](https://threert.github.io/SpellscapeRT/?play=1&lang=zh&world=4) |
| ![绯色雷暴笼罩积水的街道](docs/greyhaven.webp) | ![水面上映出成排的金色轨道](docs/aureole.webp) |

## 第一次飞行

- [打开游戏](https://threert.github.io/SpellscapeRT/?lang=zh)后阅读引导或点「跳过」。点击画面后用鼠标转向。**WASD** 移动，**Q / E** 升降，**Shift** 冲刺。按住 **4** 蓄力，瞄准碎石后松开，观察黑洞如何把它们卷进来。
- **T** 在五个世界间切换，**U** 切换两位旅者，**K** 拔剑，**Y** 召唤 96 架无人机，**L** 复原场景。
- **H** 查看指南。按住 **Tab** 显示造物术，再按住鼠标右键切到另一组。按 **J** 打开图鉴并追踪挑战，共有 31 项发现、十类挑战和一个限时终章。
- **P** 从四个机位回看最近约九秒。**G** 单独调整并保存各世界的光照、色彩和表面参数。**I** 循环切换简体中文、英语、日语。
- 触屏左下摇杆移动，滑动空白区域转向。点 **⇄** 切换术式组，用左右箭头翻页。[完整键位与连招](docs/controls.md)。

## 用 ThreeRT 运行

安装兼容的 [ThreeRT 客户端](https://threert.dev/download/)后，在[标题页](https://threert.github.io/SpellscapeRT/?intro=1&lang=zh)选择「用 ThreeRT 打开」。也可以在客户端中输入 `threert://github.com/threert/SpellscapeRT`。项目由 [threert.json](threert.json) 描述，[原生包](https://threert.github.io/SpellscapeRT/threert/v1/files.json)直接使用宿主提供的渲染器和 TSL。硬件光追取决于设备与运行时支持。

[网页](https://threert.github.io/SpellscapeRT/?lang=zh)优先使用 WebGPU，也可[强制使用 WebGL 2](https://threert.github.io/SpellscapeRT/?lang=zh&gl=1)。无需登录。设备支持本地存储时，图鉴、偏好和手动保存的调色参数会留在本机。重新加载会重建场景。

也可下载 [SpellscapeRT.html](https://github.com/threert/SpellscapeRT/releases/latest/download/SpellscapeRT.html)，用较新的桌面浏览器打开。单文件约 1 MB，代码、画面和声音均可离线运行。

## 从源码运行

准备 Node.js 22.18 或更高版本和 npm。

```sh
git clone https://github.com/threert/SpellscapeRT.git
cd SpellscapeRT
npm ci
npm run dev
```

`npm test` 执行类型检查和模拟测试。`npm run site` 生成静态站点并校验 ThreeRT 包。以上命令只依赖公开的 npm 包。编译桌面宿主及运行原生截图测试需要另备 ThreeRT SDK，详见[开发说明](docs/development.md)。

## 原作与授权

本项目独立重写自[《术境 Spellscape》v1](https://meshy.land/g/spellscape-pp4uxn2byqco)。参考材料为可运行的 Unity WebGL 发布包和网页启动代码，未提供 Unity 工程或 C# 源码。我们逐项试玩参考版本，重新编写了模拟逻辑、程序化美术和声音。地图、两位角色、参数、镜头和终章步骤采用本项目的设计。仓库不包含原版的 Unity 二进制文件、模型、贴图或录音。

新实现采用 [MIT 许可](LICENSE)，另见 [three.js 版权声明](src/assets/credits.txt)。ThreeRT 客户端和 SDK 单独分发。
