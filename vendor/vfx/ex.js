// ThreeRT VFX · World Splitter · https://vfx.threert.dev/world-splitter
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:stage/cast.ts
var castControls = [
  {
    id: "playRate",
    label: "Cast speed",
    min: 0.3,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    live: true
  },
  {
    id: "haloGain",
    label: "Bloom strength",
    min: 0,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    live: true
  }
];

// gallery:index.ts
import * as T12 from "three/webgpu";

// gallery:geometry.ts
import { fetchAsset as fetch, makeTexture } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "ex/" + name;

// gallery:geometry.ts
import * as T from "three/webgpu";
var hit = 142 / 30;
var eruption = 203 / 30;
var stations = [16, 34, 56, 82, 114, 154, 204, 270, 360];
function burstTime(z) {
  return eruption + 0.42 * (1 - Math.exp(-z / 110));
}
var textureNames = [
  "Field",
  "Lava",
  "Ink",
  "Stroke",
  "Rake",
  "Burst",
  "Spray",
  "Chips",
  "Star",
  "Rock",
  "Glow",
  "Spark",
  "Smoke",
  "Cloud",
  "Pale",
  "Grit"
];
function arenaMaps(scene) {
  const maps = /* @__PURE__ */ new Map();
  for (const o of scene.children) {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshBasicNodeMaterial) || o.material.name !== "ArenaFloor")
      continue;
    o.material.colorNode?.traverse((n) => {
      if ("value" in n && n.value instanceof T.Texture) maps.set(n.value.name, n.value);
    });
    break;
  }
  return maps;
}
async function loadArt(scene) {
  const shared = arenaMaps(scene);
  const response = await fetch(assetUrl("fx/ex/atlas.bin"));
  if (!response.ok) throw new Error("EX atlas load failed (" + response.status + ")");
  const bytes = await response.arrayBuffer();
  const mesh2 = new T.BufferGeometry();
  const verts = new T.InterleavedBuffer(new Float32Array(bytes, 0, 772 * 10), 10);
  mesh2.setAttribute("position", new T.InterleavedBufferAttribute(verts, 3, 0));
  mesh2.setAttribute("normal", new T.InterleavedBufferAttribute(verts, 3, 3));
  mesh2.setAttribute("inlay", new T.InterleavedBufferAttribute(verts, 4, 6));
  mesh2.setIndex(new T.BufferAttribute(new Uint16Array(bytes, 30880, 1092), 1));
  const field = new T.DataTexture(new Uint8Array(bytes, 33064, 384 * 384 * 4), 384, 384);
  const atlas = {};
  atlas.Field = field;
  const images = [];
  let offset = 33064 + 384 * 384 * 4;
  const view = new DataView(bytes);
  await Promise.all(
    textureNames.slice(1).map(async (name) => {
      const n = view.getUint32(offset, true);
      if (!n) {
        offset += 4;
        return;
      }
      const tex = atlas[name] = makeTexture(new Uint8Array(bytes, offset + 4, n));
      offset += n + 4;
      tex.colorSpace = ["Glow", "Spark", "Smoke", "Cloud", "Pale", "Grit"].includes(name) ? T.NoColorSpace : T.SRGBColorSpace;
    })
  );
  for (const name of textureNames) {
    const tex = atlas[name];
    if (!tex) continue;
    const mips = [
      "Field",
      "Stroke",
      "Spray",
      "Rock",
      "Glow",
      "Spark",
      "Smoke",
      "Cloud",
      "Pale",
      "Grit"
    ].includes(name);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter;
    tex.generateMipmaps = mips;
    tex.name = "EX " + name;
    tex.needsUpdate = true;
  }
  const owned = Object.values(atlas);
  atlas.Rock ??= shared.get("T_ArenaStone") ?? atlas.Grit;
  atlas.Relief = shared.get("T_ArenaStoneN") ?? atlas.Rock;
  const animation = new Float32Array(bytes, offset + 3 & ~3);
  return {
    mesh: mesh2,
    atlas,
    animation,
    dispose() {
      for (const tex of owned) tex.dispose();
      for (const image of images) image.close();
    }
  };
}
function seeded(seed) {
  const buf = new Int32Array(56);
  const big = 2147483647;
  let mj = 161803398 - Math.abs(seed), mk = 1;
  buf[55] = mj;
  for (let i = 1; i < 55; i++) {
    const ii = 21 * i % 55;
    buf[ii] = mk;
    mk = mj - mk;
    if (mk < 0) mk += big;
    mj = buf[ii];
  }
  for (let pass = 0; pass < 4; pass++)
    for (let i = 1; i <= 55; i++) {
      buf[i] -= buf[1 + (i + 30) % 55];
      if (buf[i] < 0) buf[i] += big;
    }
  let a = 0, b = 21;
  return () => {
    if (++a > 55) a = 1;
    if (++b > 55) b = 1;
    let x = buf[a] - buf[b];
    if (x === big) x--;
    if (x < 0) x += big;
    buf[a] = x;
    return Math.fround(x / big);
  };
}
function mesh(vertex, uv5, indices) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertex, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv5, 2));
  geo.setIndex(indices);
  return geo;
}
function foldedSail() {
  const cols = 80, rows = 36, v = [], uv5 = [], tri = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const t = j / rows, u = i / cols, x = u * 2 - 1, a = Math.abs(x), k = j * (cols + 1) + i;
      const lateral = x * t * (0.47 + 1.22 * t);
      const rise = T.MathUtils.lerp(1.57 * t, 0.151 * (1 - Math.exp(-5.3 * t)) + 0.137 * t, a ** 1.18);
      const curl = 0.09 * t * (a * a + 0.25 * Math.cos(x * 21 + t * 3));
      v.push(lateral, rise, curl);
      uv5.push(u, t);
      if (i && j) tri.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
    }
  return mesh(v, uv5, tri);
}
function bowWaves() {
  const cols = 40, rows = 8, stride = cols + 1, v = [], uv5 = [], tri = [];
  for (const sign of [-1, 1])
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const z = i / cols, y = j / rows, k = v.length / 3, kick = Math.sin(z * 2.55);
        v.push(
          sign * (0.06 + (1 - z) * (0.34 + 0.83 * y) + y * 0.12),
          y * (0.23 + 0.74 * kick),
          z - 0.15 * y * kick
        );
        uv5.push(z, y);
        if (i && j) tri.push(k - stride - 1, k - stride, k, k - stride - 1, k, k - 1);
      }
  return mesh(v, uv5, tri);
}
function fissure() {
  const v = [], uv5 = [], tri = [];
  for (let i = 0; i <= 384; i++) {
    const k = i / 384, z = 0.1 + 900 * k * k, width = 1.74 + 9e-3 * z, a = i * 2;
    v.push(-width, 0.068, z, width, 0.068, z);
    uv5.push(-1, z, 1, z);
    if (i) tri.push(a - 2, a, a - 1, a, a + 1, a - 1);
  }
  return mesh(v, uv5, tri);
}
function cards(kind) {
  const v = [], aux = [], foot = [];
  if (kind === "debris") {
    const r = seeded(19741);
    for (let i = 0; i < 1380; i++) {
      v.push(r(), r(), r());
      aux.push(r(), r(), r(), i < 86 ? 0 : i < 218 ? 1 : 2);
    }
  } else if (kind === "shale") {
    const r = seeded(243);
    for (let i = 0; i < 81; i++) {
      const z = r();
      let size = 9e-3 + r() ** 4 * 0.041;
      if (i < 9) size = 0.028 + 0.031 * r();
      aux.push(r(), r(), size, i === 0 ? 2 : i < 9 ? 3 + i : z);
      v.push((i % 2 === 0 ? -1 : 1) * (0.013 + r() * 0.96), 0.24 + r() * 1.11, -0.05 - z * 0.14);
    }
  } else {
    const r = seeded(8071);
    for (let s = stations.length - 1; s >= 0; s--)
      for (let j = 0; j < 12; j++) {
        const z = stations[s], spread = 1 + z * 0.022;
        foot.push(z + (1 - 2 * (j + r()) / 12) * Math.min(5 * spread, z * 0.33));
        v.push((j % 2 === 0 ? 1 : -1) * (0.05 + 0.94 * r()), r(), r());
        aux.push(spread, burstTime(z) + 0.17 * r(), 1.19 + 0.69 * r(), r());
      }
  }
  const g = instancedQuad(v.length / 3);
  g.setAttribute("seed", new T.InstancedBufferAttribute(new Float32Array(v), 3));
  g.setAttribute("aux", new T.InstancedBufferAttribute(new Float32Array(aux), 4));
  if (foot.length) g.setAttribute("foot", new T.InstancedBufferAttribute(new Float32Array(foot), 1));
  return g;
}
function instancedQuad(n) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)
  );
  g.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 2, 1, 2, 3, 1]);
  g.instanceCount = n;
  return g;
}
function halfWidth(length, z) {
  const far = length - 45;
  if (z <= 0 || z >= length) return 0;
  if (z < 7) return (1.5 + 7 * 9e-3) * z / 7;
  if (z > far) return (1.5 + far * 9e-3) * (length - z) / 45;
  return 1.5 + z * 9e-3;
}
function trenchMesh(length) {
  const r = seeded(9173), zs = [0, 7, length - 45, length];
  for (let z = 0.9, step = 0.9; z < length; z += step, step = Math.min(step * 1.045, 14)) zs.push(z);
  zs.sort((a, b) => a - b);
  for (let i = zs.length - 1; i > 0; i--) if (zs[i] - zs[i - 1] < 0.05) zs.splice(i, 1);
  const v = [], tag = [], piv = [], tri = [];
  for (const side of [-1, 1])
    for (let j = 0; j < zs.length; j++) {
      const z = zs[j], w = halfWidth(length, z), d = w * 1.7 + (w > 0 ? 1.1 : 0);
      const start = v.length / 3, lip = w * (0.1 + 0.3 * r());
      const p = (x, y, heat) => {
        v.push(x * side, y, z);
        tag.push(heat, r(), 0, 0);
        piv.push(0, 0, 0, 0);
      };
      p(0, -d, 0.97);
      p(w * (0.26 + 0.1 * r()), -d * (0.8 + 0.08 * r()), 0.62);
      p(w * (0.55 + 0.12 * r()), -d * (0.46 + 0.1 * r()), 0.07);
      p(w * (0.84 + 0.08 * r()), -d * (0.13 + 0.06 * r()), 0.14);
      p(w, 0, 0.62);
      p(w * (1.22 + 0.22 * r()), lip, 0.36);
      p(w * (1.9 + 0.8 * r()), -0.03, 0);
      if (!j) continue;
      for (let k = 1; k < 7; k++) {
        const b = start + k, a = b - 7;
        if (r() < 0.5) tri.push(a - 1, b - 1, b, a - 1, b, a);
        else tri.push(a - 1, b - 1, a, a, b - 1, b);
      }
    }
  function stone(px, pz, size, kind, land, flight, heat, lean) {
    const seed = r(), turn = r() * Math.PI * 2, cs = Math.cos(turn), sn = Math.sin(turn);
    const add = (x, y, z, dx = 0) => v.push((x * cs - z * sn + dx) * size, y * size, (x * sn + z * cs) * size);
    const at = v.length / 3, tall = kind === 2 ? 0.3 + 0.45 * r() : 0.5 + 0.5 * r();
    add(-0.6, 0, -0.5);
    add(0.62, 0, -0.38);
    add(0.05, 0, 0.72);
    add(lean * 0.6, tall, 0.1 * (r() - 0.5), Math.sign(px) * lean * 0.5);
    for (let i = 0; i < 4; i++) {
      tag.push(heat, seed, kind, 0);
      piv.push(px, pz, land, flight);
    }
    tri.push(at, at + 1, at + 3, at + 1, at + 2, at + 3, at + 2, at, at + 3, at, at + 2, at + 1);
  }
  for (let j = 1; j < zs.length - 1; j++) {
    const z = zs[j], w = halfWidth(length, z), gap = zs[j + 1] - z;
    if (w < 0.2) continue;
    for (let k = 0; k < (z < 90 ? 2 : 1); k++) {
      const s = r() < 0.5 ? -1 : 1;
      stone(
        s * w * (1.15 + 0.75 * r()),
        z + gap * r(),
        w * (0.35 + 0.75 * r()),
        2,
        0,
        0,
        0.16 + 0.2 * r(),
        0.4 + 0.8 * r()
      );
    }
    for (let k = 0; k < (z < 160 ? 3 : 1); k++) {
      const s = r() < 0.5 ? -1 : 1;
      stone(
        s * w * (0.9 + 0.5 * r()),
        z + gap * r(),
        w * (0.16 + 0.42 * r()),
        1,
        s * w * (1.8 + 6.5 * r()),
        0.55 + 0.7 * r(),
        0.55,
        0.3
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setAttribute("tag", new T.Float32BufferAttribute(tag, 4));
  geo.setAttribute("pivot", new T.Float32BufferAttribute(piv, 4));
  geo.setIndex(tri);
  return geo;
}

// gallery:sheets.ts
import * as T5 from "three/webgpu";
import {
  attribute as attribute2,
  bool,
  cameraFar,
  cameraNear,
  cameraPosition as cameraPosition2,
  float as float2,
  frontFacing,
  max,
  normalGeometry,
  perspectiveDepthToViewZ,
  positionGeometry,
  positionLocal,
  positionView,
  positionWorld as positionWorld2,
  projectionDepth,
  screenUV as screenUV2,
  smoothstep,
  texture as texture2,
  uniform as uniform2,
  uv as uv2,
  varying,
  vec4,
  wgslFn as wgslFn3
} from "three/tsl";

// gallery:programs.ts
var common = `
fn exFlow(fieldTex: texture_2d<f32>, samp: sampler, p: vec2f) -> vec4f {
    return textureSample(fieldTex, samp, p) - .5;
}
fn rev(lo: f32, hi: f32, x: f32) -> f32 { return 1.-smoothstep(lo,hi,x); }
fn ridge(d: f32, a: f32) -> f32 { return exp2(-abs(d)/a); }
fn bell(x: f32, c: f32, w: f32) -> f32 {
    let d=(x-c)/w;
    return exp2(-1.44*d*d);
}
fn lum(c: vec4f) -> f32 { return sqrt(max(0.,c.r))*c.a; }
fn safeUV(p: vec2f) -> vec2f { return clamp(p,vec2f(.003),vec2f(.997)); }
`;
var ashColor = `
fn ExAshColor(_Field:texture_2d<f32>,samp:sampler,p:vec2f,signedSeed:f32,age:f32,opacity:f32,strength:f32) -> vec4f {
var seed: f32 = abs(signedSeed); var side: f32 = sign(signedSeed);
var d2: f32 = dot(p,p);
var feather: f32 = (1.-smoothstep(.38,.97,d2))*smoothstep(-.89,-.34,p.y);
var q: vec2f = p*vec2f(side,1.);
// Advect the outside and inside of each puff at different angular velocities.
var sn: f32; var cs: f32;sn=sin((.47+seed)*age*(1.46-1.96*d2)); cs=cos((.47+seed)*age*(1.46-1.96*d2));
var turn: vec2f = vec2f(q.x*cs-q.y*sn,q.x*sn+q.y*cs);
var uv: vec2f = turn*.235+seed*vec2f(7.81,3.21)-age*vec2f(.031,.117);
var large: vec4f = textureSample(_Field,samp,uv)-vec4f(.41,.46,.50,.53);
var fold: vec4f = textureSample(_Field,samp,uv*1.91+large.ar*.137+vec2f(.06,-.12)*age)-.48;
var detail: vec4f = textureSample(_Field,samp,uv*3.73+fold.rg*.081+age*.077)-.49;
var clouds: f32 = .68*large.a+.58*fold.r+.24*fold.g+.16*detail.r;
var depth: f32 = .64-.84*d2+clouds-.27*age*age;
var soft: f32 = smoothstep(-.09,.72,depth);
var thin: f32 = saturate(1.-soft+.33*detail.g);
var light: f32 = saturate(.51-.54*q.x+.25*q.y+.48*large.r-.28*fold.r);
var ember: f32 = exp2(-3.52*age)*(.83+.44*seed);
var body: vec3f = mix(vec3f(.065,.047,.038),vec3f(.31,.235,.169),saturate(.33+.56*light+clouds));
var rim: vec3f = vec3f(1.27,.48,.164)*(.19+.94*thin)*light;
body+=rim*(.11+1.23*ember)+vec3f(.85,.204,.046)*ember*(.31+.48*light);
var a: f32 = opacity*strength*feather*soft*(.76+.24*light);
return vec4f(body*a,a);
}
`;
var fan = `fn exfan(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Lava: texture_2d<f32>, _Ink: texture_2d<f32>, _Stroke: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord; let t=control.y; let k=control.w; let skirt=control.x<.5; let p=chart.xy;
    var x: f32 = abs(p.x); var y: f32 = max(0.,p.y); var u: f32 = uv.x*2.-1.; var a: f32 = abs(u); var r: f32 = uv.y;
    // Integrate acceleration at each break. A change in speed must not reset the texture phase.
    var clock: f32 = 1.83*t+.21*smoothstep(1.70,1.93,t)+.37*smoothstep(2.77,3.14,t);
    var f: vec2f = vec2f(u*.59,r*.98-clock*.69);
    var n: vec4f = exFlow(_Field,samp,f+vec2f(.31,.044));
    var m: vec4f = exFlow(_Field,samp,f*vec2f(1.72,.79)+vec2f(.08*n.r,.11*n.a-.45*clock));
    var wet: f32 = textureSample(_Lava,samp,vec2f(1.24*u+.12*m.r,r*.62-clock*.49)).a;
    var edge: f32 = rev(.88,.999,a)*rev(.84,.993,r+.054*n.g)*smoothstep(.0,.013,r);
    var first: f32 = rev(2.61,2.74,t);
    var open: f32 = bell(t,1.92,.188);
    var lock: f32 = bell(t,2.55,.175);
    var rise: f32 = bell(t,2.91,.17);
    var release: f32 = smoothstep(2.69,2.98,t);
    var flare: f32 = bell(t,1.82,.079)+bell(t,2.78,.075);
    var redbeat: f32 = .8+.19*sin(t*12.)+.12*sin(t*26.);
    var curl: vec2f = vec2f(r*1.39-clock*.82,a*3.13+.126*n.r+step(0.,u)*.36);
    var silk: f32 = lum(textureSample(_Stroke,samp,curl));
    var chop: f32 = (n.a*.11+.052*m.g+.045*(wet-.5))*smoothstep(.02,.54,r);
    var band: f32 = a+chop+.025*sin(r*17.-clock*8.+u*5.)*r;
    var breaks: f32 = smoothstep(.07,.74,wet+.51*silk+.47*m.a);
    var seam: f32 = rev(.04,.22,abs(band-.732+.28*chop+.12*silk));
    var prune: f32 = saturate(first*(1.-open)*.89+lock*.18);
    var pressure: f32 = saturate(.8*open+rise+flare);
    var result: vec4f = vec4f(0,0,0,0);
    if(skirt)
    {
        var mist: f32 = rev(.72,.965,band)*(.14+.18*wet+.22*silk);
        var vein: f32 = band-.83-.052*(n.r+.35*silk)-.044*sin(r*6.-t*5.+u*3.);
        var lower: f32 = ridge(vein,.029)*smoothstep(.08,.76,wet+.61*silk)*rev(.49,.9,r+.19*m.g);
        var c: vec3f = vec3f(.61,.001,.016)*mist;
        c+=vec3f(.064,.001,1.04)*lower*(.09+1.36*release+.19*open);
        c+=vec3f(.72,.001,.03)*ridge(band-.61,.093)*(.13+.37*wet);
        result=vec4f(c,.22*mist)*(1.-.68*prune)*(.21+.79*breaks);
    }
    else
    {
    // Broad split plume, then a narrower, scalloped second flare. Widths sampled at 18/38/60/76% of frame height.
    var firstOuter: f32 = .285*(1.-exp(-5.15*y))*(1.-.50*lock)+open*(.72*y*y-.049*y);
    var secondOuter: f32 = y*(.235+.13*rev(.0,.27,y)+.119*smoothstep(.53,.82,y)+rise*(.17+.16*smoothstep(.3,.71,y)));
    var outer: f32 = mix(secondOuter*.816,firstOuter,first)+.021*flare;
    outer*=1.-.16*smoothstep(3.24,3.64,t);
    var gap: f32 = mix(y*(.041+.05*rise)+.009*smoothstep(.17,.55,y),.127*(1.-exp(-3.1*y))*(1.-.5*lock),first);
    gap*=1.-.64*open;
    var taper: f32 = smoothstep(.0,.32,y);
    var cx: f32 = x+taper*(.022*n.r+.019*m.g+.019*(wet-.5)+.008*sin(6.*y+10.*t+u*2.));
    var d: f32 = cx-outer+chop*.73+.049*(silk-.35)*taper;
    d+=first*(.045*rev(.21,.55,y)+.041*lock*smoothstep(.5,.8,y))*(1.-open);
    d+=.042*release*smoothstep(.18,.61,y);
    // Flame tips fold back into the red body instead of ending on a smooth parabola.
    var swale: f32 = lum(textureSample(_Stroke,samp,vec2f(r*1.83-clock*1.1,x*3.12/(y+.32)+.19*n.r+u*.3)));
    d+=.092*open*swale*rev(.13,.48,abs(d));
    var slit: f32 = cx-gap+(.028*n.g+.026*(swale-.48))*taper;
    var aa: f32 = clamp(fwidth(d),.00085,.0031);
    var bank: f32 = rev(-aa,aa,d)*smoothstep(-aa,aa,slit);
    var inside: f32 = rev(-aa,aa,slit)*smoothstep(.0,.11,y);
    var brightLip: f32 = ridge(d-.014,.005+.005*pressure);
    var hot: f32 = rev(.016,.106+.036*open,d);
    var scallop: f32 = band-.55-.065*sin(8.*r-6.*t+u*3.)-.067*wet;
    var broken: f32 = smoothstep(.14,.67,silk+.67*wet+.22*n.r);
    var strip: f32 = ridge(scallop,.06)*broken+ridge(scallop-.175,.022)*smoothstep(.18,.62,wet);
    var torn: f32 = rev(.57,.67,band-.11*wet-.07*silk)*smoothstep(-.23,.22,wet+.34*silk+n.r-.31);
    var plumes: f32 = (.18+.44*redbeat+.52*pressure)*torn;
    // Black channels between the outward gusts; narrow violet underside rather than a continuous rainbow.
    var notch: f32 = smoothstep(.0,.095,abs(scallop+.098)+.04*wet);
    var mass: f32 = saturate(.49*plumes*notch+strip*.91);
    mass*=1.-.74*lock;
    mass*=mix(.8,1.26,open)*rev(.71,.86,band);
    mass*=.77+.23*smoothstep(.07,.55,wet+.44*silk);
    var rgb: vec3f = vec3f(1.35,.001,.018)*mass;
    rgb+=vec3f(.8,.001,.136)*ridge(scallop+.17,.046)*broken;
    rgb+=vec3f(1.56,.032,.34)*ridge(scallop-.04,.016)*silk;
    var jet: f32 = rev(.014,.116+.045*wet,d)*smoothstep(-.12,-.015,d);
    var undercut: f32 = smoothstep(.52,.88,band)*release;
    rgb*=.13+.98*breaks;
    rgb*=1.-.81*seam*(1.-silk);
    rgb=mix(rgb,vec3f(.095,.001,.085)*(.23+.69*silk),undercut);
    rgb=mix(rgb,vec3f(1.4,.001,.42)*(.81+.62*wet),hot);
    // First ripple exposes a red return stroke under the lip before the violet layer emerges.
    var returnStroke: f32 = ridge(scallop-.083+.032*silk,.069)*open*rev(.75,.91,band);
    rgb+=vec3f(2.34,.001,.022)*returnStroke;
    rgb+=vec3f(.78,.019,.84)*brightLip;
    rgb+=vec3f(.75,.001,1.72)*jet*(.18+.96*release+.25*open)*(.55+.66*wet);
    rgb+=vec3f(.77,.001,1.14)*release*ridge(d-.078,.062)*broken;
    var core: vec3f = vec3f(1.27,.618,.99)*(.86+.11*wet+.14*pressure);
    core+=vec3f(.39,.28,.29)*ridge(slit-.018,.018);
    rgb=mix(rgb,core,bank);
    rgb=mix(rgb,vec3f(1.64,.0006,.063)*(.78+.49*wet)+vec3f(.17,.013,.031)*open,inside);
    // Thin cracks carried up within the main white areas. UVs are skewed toward the axis.
    var ink: f32 = textureSample(_Ink,samp,vec2f((p.x/(.16+y))*7.64+.026*n.g,y*2.77-t*3.46)).a;
    var scratch: f32 = smoothstep(.46,.78,ink)*smoothstep(.15,.5,y)*bank;
    var dry: f32 = smoothstep(.21,.56,wet+.39*m.a-.18*silk);
    rgb*=1.-.92*scratch*dry*(.58+.42*release);
    rgb+=vec3f(.82,.12,.37)*ridge(x,.029)*rev(.12,.34,y);
    rgb+=vec3f(.38,.16,.32)*flare*hot;
    var lines: f32 = bell(t,1.748,.067)+bell(t,2.564,.056)+bell(t,2.875,.081);
    var scissor: f32 = .137*sin(32.*t)+.349;
    var bar: f32 = rev(.013,.041,abs(y-scissor-.005*n.r))+rev(.021,.062,abs(y-scissor-.117-.007*n.r));
    rgb*=1.-.96*saturate(lines*bar);
    var redRift: f32 = ridge(scallop+.03,.037)*swale;
    var ribbon: f32 = abs(band-.493-.093*sin(8.7*r-4.19*clock+u*3.)+.078*m.r);
    var fracture: f32 = smoothstep(.021,.077,ribbon+.013*silk);
    rgb*=mix(1.,.09+.91*fracture,smoothstep(.061,.14,d));
    rgb+=release*vec3f(1.86,.001,.026)*ridge(ribbon-.073,.014)*smoothstep(.1,.63,wet+n.a);
    rgb+=vec3f(1.7,.001,.011)*redRift;
    rgb*=mix(1.,.044,prune*smoothstep(.026,.128,d));
    rgb*=mix(1.,.29+.74*breaks,release*smoothstep(.05,.15,d));
    // Crisp negative space beside the white faces, directional highlight outside the cut.
    var outline: f32 = (rev(.004,.0065,abs(d-.011))+rev(.002,.004,abs(slit+.007)))*smoothstep(.06,.27,y);
    var shard: f32 = rev(.016,.021,abs(ribbon-.064))*smoothstep(.03,.38,wet+n.g)*smoothstep(.11,.31,r);
    var shard2: f32 = rev(.005,.008,abs(scallop-.01-.03*swale))*smoothstep(.14,.31,wet+.34*m.g);
    rgb=mix(rgb,vec3f(.093,.0006,.026),saturate(outline)*.88);
    rgb=mix(rgb,vec3f(1.25,.004,.033),shard*smoothstep(.08,.17,d)*(.88-.72*lock));
    rgb+=vec3f(.97,.016,.23)*shard2*smoothstep(.087,.14,d);
    var cover: f32 = saturate(max(hot,mass+.27*strip)+.72*shard+.8*outline);
    // Gather the brilliance on the central blade. Keep torn, receding layers of
    // red silk in the banks so the long exposure still shows motion and direction.
    var ordinate: f32 = x/(.11+y);
    var foldInk: f32 = lum(textureSample(_Stroke,samp,vec2f(r*1.34-clock*1.27,ordinate*2.08+.16*n.r+.19*u)));
    var foldRock: f32 = textureSample(_Ink,samp,vec2f(2.38*ordinate+.17*swale,r*1.83-clock*1.37)).a;
    var layers: f32 = smoothstep(.21,.79,.41*wet+.36*foldInk+.46*foldRock+.35*n.a);
    var fault: f32 = ridge(slit-.047-.019*m.r,.013)*smoothstep(.084,.36,y);
    var garnet: vec3f = vec3f(.039,.0006,.008)+vec3f(1.37,.012,.067)*(.07+.87*layers*layers)*(.38+swale+.22*wet);
    garnet+=vec3f(1.26,.16,.22)*fault*(.12+1.04*foldInk)+vec3f(.72,.019,.091)*foldRock*swale;
    var spine: f32 = ridge(x,.010+.008*y);
    var running: f32 = pow(.5+.5*sin(39.*y-18.4*t+1.8*n.g),5.);
    var ribs: f32 = ridge(x-.026-.009*y-.006*n.b,.004)*(.37+foldRock);
    rgb*=vec3f(.81,.55,.29);
    var eruptive: f32 = bell(t,1.91,.128)+.69*bell(t,2.096,.21)+.94*bell(t,2.96,.26);
    var shine: f32 = saturate(eruptive*(.41+.38*swale+.44*layers));
    garnet+=vec3f(1.67,.41,.67)*shine+vec3f(1.08,.06,.179)*foldInk*layers;
    rgb=mix(rgb,garnet,bank*(.94-.41*shine));
    rgb=mix(rgb,vec3f(.14,.002,.009)+vec3f(1.38,.054,.044)*(spine+.38*swale+.38*foldInk),inside*.92);
    rgb+=vec3f(1.93,.56,.36)*spine*(.37+.89*running)+vec3f(2.4,.18,.09)*ribs*(.49+.85*running);
    rgb+=vec3f(1.87,.093,.051)*ridge(abs(slit),.009)*(.21+foldRock)*(.46+.54*release);
    rgb*=mix(vec3f(.89,.53,.37),vec3f(1.,1.,1.),saturate(spine*3.+ribs*.47+inside*.6+shine));
    result=vec4f(rgb*(.86+.14*k),max(cover,inside*.88));
    }
    return result*edge*control.z;
}

${common}
`;
var front = `fn exfront(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Lava: texture_2d<f32>, _Ink: texture_2d<f32>, _Stroke: texture_2d<f32>, _Rake: texture_2d<f32>, _Spray: texture_2d<f32>, samp: sampler) -> vec4f {
    let p=vec2f(texcoord.x*2.-1.,texcoord.y*1.08-.08); let t=control.y; let eruption=control.w;
    var peel: f32 = smoothstep(5.062,5.568,t)*rev(5.78,5.91,t);
    if (t>6.) { peel=smoothstep(6.99,7.41,t); }
    var x: f32 = abs(p.x); var y: f32 = p.y;
    var n: vec4f = exFlow(_Field,samp,vec2f(.51*p.x+1.26,y*.37-t*.84));
    var m: vec4f = exFlow(_Field,samp,vec2f(x*.79-t*.63,.61*y+.09*n.r));
    var bite: f32 = textureSample(_Lava,samp,vec2f(p.x*.71+n.r*.056,y*.74-t*.96)).a;
    var splinter: f32 = textureSample(_Ink,samp,vec2f(.91*p.x,y*.56-t*1.54)).a;
    var v: f32 = max(y,0.);
    var side: f32 = sign(p.x);
    // Signed blade profile. Fix the silhouette to the strike axis; turbulence lives outside it.
    var taper: f32 = rev(.36,.966,v);
    var channel: f32 = abs(p.x);
    var root: f32 = smoothstep(-.01,.071,v);
    var w: f32 = (.008+.011*root+.013*smoothstep(.046,.26,v)+.005*eruption)*taper+.0016;
    w*=mix(1.,.038,peel);
    var aa: f32 = clamp(fwidth(p.x),.00033,.003);
    var hull: f32 = rev(w-aa,w+aa,channel);
    var core: f32 = rev(.44*w-aa,.44*w+aa,channel)*taper;
    var aura: f32 = ridge(channel,.82*w);
    var crack: f32 = ridge(channel-.064-.047*v-.028*n.r,.004);
    var arch: f32 = .022+.79*x-.38*x*x+.09*x*eruption;
    var d: f32 = (y-arch-.003*n.r-.006*m.g-.004*side)/(1.-.89*peel);
    // Distance along the crescent, not screen x. Both banks pull away from the bright keel.
    var ribbonUV: vec2f = vec2f(1.96*x-t*2.54+side*.23,d*5.1+.47+.158*m.r+.08*bite);
    var silk: f32 = lum(textureSample(_Stroke,samp,ribbonUV));
    var whisker: f32 = textureSample(_Ink,samp,vec2f(d*4.2+.071*n.g+.23*side,x*2.93-t*3.76)).a;
    var edgeNoise: f32 = textureSample(_Lava,samp,vec2f(x*1.49-t*1.71,d*4.72+.25*silk)).a;
    var shear: f32 = smoothstep(.069,.46,x)*rev(.59,.95,x);
    var span: f32 = rev(.23,.93,x+.11*m.r);
    var wing: f32 = rev(.0028-aa,.0028+aa,abs(d))*span;
    var wing2: f32 = rev(.0015,.003,abs(d+.11*x+.012*bite))*span;
    var razor: f32 = textureSample(_Rake,samp,safeUV(vec2f(1.-x,(d+.26)*1.92))).a*(.35+.95*silk);
    var bash: f32 = textureSample(_Spray,samp,safeUV(vec2f(.5+.48*p.x,y+.02))).a;
    var spray: f32 = rev(.21,.71,v)*smoothstep(-.22,.17,.37*bash+.63*bite+.28*m.g-.50-.33*v);
    var floorWake: f32 = ridge(y-.005,.034)*rev(.1,.87,x);
    var fill: f32 = rev(-.05,.01,d)*rev(.22,.93,x)*smoothstep(.05,.42,bite+.41*n.g);
    var burn: f32 = rev(.91,1.,eruption); var shave: f32 = smoothstep(.1,.52,bite+.35*m.r);
    var col: vec3f = vec3f(.83,.001,.03)*(aura+.11*fill+.21*spray*eruption*shave);
    col+=vec3f(1.52,.001,.29)*(.65*crack+.84*wing2+.51*razor)*span;
    col+=vec3f(.76,.003,.033)*(ridge(d,.018)*span+floorWake*.51);
    col+=vec3f(1.41,.43,.72)*wing+vec3f(1.03,.016,.009)*bash*eruption*rev(.06,.34,y)*(.23+.67*shave);
    col+=vec3f(.22,.001,.46)*ridge(d-.018,.009)*span;
    var sliver: f32 = ridge(channel-.051-.19*v-.021*m.g,.007)*taper*(.27+.73*shave);
    col+=vec3f(1.8,.024,.32)*sliver*(.15+.85*smoothstep(.09,.58,bite+m.r));
    // Hard, leaning blade facets catch the light in strips behind the advancing edge.
    var rake: f32 = lum(textureSample(_Stroke,samp,vec2f(.86*v-1.84*t,channel*5.8+.17*n.a)));
    var blaze: f32 = rev(.073,.21,channel-.04*v)*rake*smoothstep(.19,.41,v);
    col+=vec3f(1.34,.001,.068)*blaze;
    col+=vec3f(.71,.001,.044)*ridge(d+.04,.024)*smoothstep(.2,.67,shave)*span;
    col*=.87+.13*burn;
    var wide: f32 = ridge(d-.013,.048)*shear;
    var striae: f32 = saturate(silk*1.71+whisker*.54+edgeNoise*.19);
    var streak: f32 = smoothstep(.32,.74,striae)*wide;
    var sail: f32 = ridge(d-.031-.045*edgeNoise,.007)*shear*striae;
    col+=vec3f(2.39,.024,.11)*streak+vec3f(2.21,.27,.96)*sail;
    col+=vec3f(.94,.006,.21)*wide*silk;
    col+=vec3f(1.19,.018,.021)*ridge(channel-w,.043)*(.23+.82*bite);
    var wingOuter: f32 = rev(.010,.0115,abs(d+.004))*span;
    var wingBody: f32 = rev(.008,.0092,abs(d+.004))*span;
    col=mix(col,vec3f(.049,.0004,.024),wingOuter);
    col=mix(col,vec3f(.91,.004,.048)+vec3f(.33,.07,.081)*shave,wingBody);
    col=mix(col,vec3f(2.62,1.16,1.01)*(.9+.43*striae),wing);
    var rail: f32 = rev(w+.0039-aa,w+.0039+aa,channel)*taper;
    var facet: f32 = channel/w;
    var rim: f32 = smoothstep(.87-aa/w,.89+aa/w,facet);
    var chip: f32 = rev(.022,.076,abs(facet-.48-.035*n.a))*smoothstep(.28,.78,bite+splinter*.65);
    var face: vec3f = mix(vec3f(.96,.001,.053),vec3f(1.38,.026,.096),step(0.,p.x));
    face*=.8+.33*rake+.12*shave;
    face=mix(face,vec3f(.25,.0002,.037),smoothstep(.55,.84,facet)*.93);
    face+=vec3f(.98,.02,.072)*chip;
    face=mix(face,vec3f(1.34,.055,.19),rim);
    var relay: f32 = smoothstep(-.53,.72,sin(31.*v-15.6*t+1.98*m.b+facet*1.62));
    face=mix(face,mix(vec3f(.68,.003,.066),vec3f(3.27,1.57,1.23),relay)*(.79+.31*shave),core);
    col=mix(col,vec3f(.066,.0004,.017),rail);
    col=mix(col,face,hull*taper);
    var needle: f32 = ridge(abs(channel-w-.009-.012*v+.002*m.g),.0011)*rev(.36,.82,v);
    col+=vec3f(1.15,.033,.1)*needle*shave;
    var seat: f32 = ridge(x,.039)*ridge(v-.017,.018)+.61*ridge(v-.021,.003)*rev(.047,.247,x);
    col+=vec3f(3.24,.84,.201)*seat;
    // A hot narrow secondary thread outside the dark outline; leave the original outline readable.
    col+=vec3f(2.22,.19,.094)*ridge(channel-w-.007,.0042)*taper*(.35+.81*rake);
    col+=vec3f(1.06,.033,.078)*ridge(d,.023)*(.26+.89*striae)*span;
    var edge: f32 = rev(.78,.997,x)*rev(.85,.996,y)*smoothstep(-.007,.026,y);
    var field: f32 = .19+.74*v+.74*x+.26*bite+.22*m.r+.21*edgeNoise;
    var torn: f32 = 1.-smoothstep(1.19,1.34,field*.51+1.27*peel);
    col+=vec3f(1.86,.28,.09)*ridge(field*.51+1.27*peel-1.20,.042)*saturate(rail+wingOuter+streak)*peel;
    var fan: f32 = smoothstep(.01,.19,x)*rev(.61,.98,x);
    var glass: f32 = lum(textureSample(_Stroke,samp,vec2f(x*1.18-t*2.45,d*3.37+.5+.19*m.a)));
    var gash: f32 = ridge(d-.063-.069*glass-.019*n.a,.012+.009*silk)*fan;
    var fold: f32 = ridge(d+.018-.041*silk,.019)*fan;
    col+=vec3f(1.63,.03,.086)*gash*(.36+glass+shave)+vec3f(1.46,.24,.16)*fold*glass;
    col+=vec3f(.84,.006,.066)*ridge(d,.081)*fan*(.46+.51*silk);
    var bodyAlpha: f32 = saturate(rail+.34*aura+wingOuter+.36*fill+.22*spray*eruption+.37*streak);
    var slot: f32 = smoothstep(.0,.057,channel);
    return vec4f(col*vec3f(.93,.78,.68),bodyAlpha)*edge*torn*mix(.32,1.,slot)*control.z;
}

${common}
`;
var score = `fn exscore(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Lava: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    // A world-aligned scar and spreading banks of flame, looking along +V.
    var s: f32 = abs(p.x); var z: f32 = uv.y;
    var n: vec4f = exFlow(_Field,samp,vec2f(p.x*.61,z*3.8-t*1.82));
    var g: f32 = textureSample(_Lava,samp,vec2f(s*1.27-.74*t,z*4.1+n.r*.084)).a;
    var r: f32 = abs(s-.197-.021*n.r);
    var l: f32 = ridge(s,.043); var b: f32 = ridge(r,.025);
    var smoke: f32 = rev(.17,.82,s+.28*n.a-.15*g)*smoothstep(.06,.34,s);
    var spray: f32 = ridge(r-.114-.077*n.a,.018)*g;
    var c: vec3f = vec3f(.44,.046,.022)*l+vec3f(2.35,.081,.024)*b*(.52+.83*g)+vec3f(.74,.001,.039)*smoke*(.41+g)+vec3f(1.8,.031,.069)*spray;
    var unzip: f32 = smoothstep(6.78,7.98,t);
    var kEdge: f32 = 1.-smoothstep(.86,1.,1.24*unzip+.41*(1.-z)+n.r*.15);
    return vec4f(c,.21*smoke)*smoothstep(0.,.03,z)*rev(.88,.998,z)*rev(.73,.97,s)*alpha*kEdge;
}

${common}
`;
var pool = `fn expool(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    var r: f32 = length(p);var n: vec4f = exFlow(_Field,samp,.45*p+.06*t);
    var d: f32 = abs(r-.64+.04*n.r);
    return vec4f(vec3f(1.42,.004,.027)*(ridge(r,.26)+k*ridge(d,.018))*rev(.65,.99,r),0)*alpha;
}

${common}
`;
var gather = `fn exgather(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Stroke: texture_2d<f32>, _Star: texture_2d<f32>, samp: sampler) -> vec4f {
    let t=control.y; let k=control.w; let p=texcoord*2.-1.;
    var r: f32 = length(p); var frame: f32 = t*30.;
    var n: vec4f = exFlow(_Field,samp,.45*p+vec2f(.032*t,-t*.27));
    // Left hook, right answer, short final scoop. No repeated lanes after frame 24.
    var current: vec4f = vec4f(0.);
    if(frame<24.){
        current=intakeStroke(_Field,_Stroke,samp,p,r,n,frame/11.,2.36,1.31,.17);
        current+=intakeStroke(_Field,_Stroke,samp,p,r,n,(frame-7.)/11.,-.72,1.09,.46);
        current+=intakeStroke(_Field,_Stroke,samp,p,r,n,(frame-16.)/8.,2.78,.89,.79)*.91;
        // The last intake splits briefly into a counter-curl on the two frames before lock.
        current+=intakeStroke(_Field,_Stroke,samp,p,r,n,(frame-19.)/5.,-.23,.94,.38)*.91;
        current+=intakeStroke(_Field,_Stroke,samp,p,r,n,(frame-20.)/4.,-1.86,.57,.53)*.78;
    }
    var contact: f32 = .44*bell(frame,7.8,1.19)+.68*bell(frame,14.7,1.36)+bell(frame,21.9,1.22);
    var surge: f32 = bell(t,.72,.15)+.8*bell(t,1.28,.11)+contact;
    var star: f32 = lum(textureSample(_Star,samp,safeUV(vec2f(p.x,p.y*3.9)*.5+.5)))*rev(.21,.26,abs(p.y));
    var lineGlow: f32 = ridge(p.y,.0021)*rev(.0,.87,abs(p.x));
    var fog: f32 = ridge(r,.35)*rev(.57,.994,r)*(.42+.65*(n.a+.5));
    var c: vec3f = vec3f(.61,.0006,.011)*fog;
    c+=vec3f(1.38,.09,.216)*(star+lineGlow)*(.55+k+.51*contact)+vec3f(2.58,.47,1.01)*ridge(r,.036)*(1.+surge);
    var shell: f32 = r-3.9*(t-.966)+n.r*.134+.04*n.a;
    var radial: vec2f = p/max(.002,r);
    var fold: vec4f = exFlow(_Field,samp,radial*2.9+.094*t);
    shell+=.16*fold.r+.17*fold.a+.061*fold.b;
    var fan: f32 = rev(.0,.26,abs(shell))*(.5+.58*fold.r+.57*fold.g);
    c+=vec3f(3.12,.19,.41)*(ridge(shell,.029)+.41*ridge(shell+.052,.071)+fan*.91)*bell(t,1.126,.089)*rev(.67,.98,r);
    var diagonal: f32 = abs(p.x)*1.25-abs(p.y);
    c+=vec3f(2.89,.42,.84)*ridge(diagonal,.007+.031*r)*bell(frame,23.84,1.19)*rev(.28,.84,r);
    c+=vec3f(3.89,1.43,.83)*ridge(r,.066)*contact;
    var intake: f32 = rev(.81,1.15,t);
    var bloom: f32 = ridge(r,.48)*intake*rev(.73,.994,r);
    c+=vec3f(.53,.002,.043)*bloom*(.29+.73*contact+.41*n.g);
    c+=vec3f(2.93,.11,.48)*ridge(p.x,.0049)*rev(.11,.45,abs(p.y))*intake*(.41+contact);
    return vec4f(c*(.36+.64*smoothstep(.13,.72,t))+current.rgb,saturate(current.a))*control.z;
}
fn intakeStroke(_Field:texture_2d<f32>,_Stroke:texture_2d<f32>,samp:sampler,p:vec2f,r:f32,n:vec4f,u:f32,angle:f32,curl:f32,seed:f32) -> vec4f {
if (u<=0. || u>=1.) { return vec4f(0.); }
var inner: f32 = .93*rev(.0,.69,u);
var outer: f32 = .99*rev(.32,1.,u);
var along: f32 = saturate((r-inner)/max(.01,outer-inner));
var sn: f32; var cs: f32;
// The long lip bends under the returning tip, then flattens into the grip.
var leaf: f32 = sin(3.14159*along);
var turn: f32 = curl*(.84*r*r+.54*r)+.48*(u-.5)+.084*leaf*(1.-2.*along)+.034*n.r;
sn=sin(angle+turn); cs=cos(angle+turn);
var axial: f32 = dot(p,vec2f(cs,sn));
var perp: f32 = dot(p,vec2f(-sn,cs));
var fade: f32 = smoothstep(0.,.17,u)*rev(.74,1.,u);
var ends: f32 = smoothstep(inner-.028,inner+.10,r)*rev(outer-.23,outer,r);
var live: f32 = fade*ends*smoothstep(.0,.094,axial)*rev(.79,.985,r);
var width: f32 = (.029+.18*r)*(.15+.89*pow(saturate(leaf),.68))*(.64+.46*smoothstep(.0,.49,along));
var d: f32 = perp/max(.008,width)+.14*n.a;
var sweep: f32 = r*.86+u*1.28+seed;
var ink: f32 = lum(textureSample(_Stroke,samp,vec2f(sweep,.46+.31*d+.07*n.g)));
var curlN: vec4f = exFlow(_Field,samp,vec2f(sweep*.62,.18*d-.24*u));
var sheet: f32 = rev(.14,1.23,abs(d+.27*curlN.r));
var tip: f32 = ridge(along-.2,.18);
var filament: f32 = ridge(d+.24+.23*curlN.a,.066)+.49*ridge(d-.38-.32*curlN.r,.045);
var twist: f32 = smoothstep(.05,.74,ink+.24+.32*curlN.g);
var heat: f32 = (.27+.73*rev(.25,.95,along))*(.24+.76*rev(.60,.89,u));
var contour: f32 = d-.21*curlN.b-.06*sin(sweep*19.);
var kink: f32 = sin(5.38*(along-.213*u+.12*seed));
var lip: f32 = contour+.38-.37*kink;
var wing: f32 = contour-.46-.38*leaf-.26*kink;
var spread: f32 = rev(.014,.63,abs(lip-.18));
var seam: f32 = rev(.011,.081,abs(lip));
var fork: f32 = ridge(wing,.045)+.47*ridge(wing-.26,.021);
var threads: f32 = lum(textureSample(_Stroke,samp,vec2f(sweep*1.63,d*.54+.13*kink+.18*curlN.g)));
var black: f32 = rev(.04,.19,abs(contour-.19+.42*kink));
var flights: f32 = rev(.008,.041,abs(fract(4.*along+.38*d-.17*u+.12*curlN.a)-.5));
var ember: f32 = pow(saturate(.51+.49*cos(32.*along-11.*u+seed*84.)),9.);
var body: f32 = rev(.031,.25,abs(wing+.014))*(.34+.66*twist);
var col: vec3f = vec3f(.079,.001,.031)*sheet+vec3f(.17,.007,.41)*body;
col+=vec3f(1.69,.003,.074)*spread*(.24+threads+twist*.31)*(.28+.76*heat);
col+=vec3f(.79,.014,.53)*filament*(.2+.8*twist);
col*=1.-.88*black;
col+=vec3f(3.56,.79,.36)*seam*(.41+.68*tip+.61*threads);
col+=vec3f(1.38,.115,1.27)*fork*(.54+ink+.92*ember);
col+=vec3f(2.64,.42,.18)*(flights*spread*.38+ember*seam+tip*spread*.47)*heat;
var pennant: f32 = ridge(wing-.86*leaf,.046)*(.34+.66*twist);
var wing2: f32 = contour+1.46+.74*leaf-.65*kink;
var crease: f32 = ridge(wing2,.048+.024*leaf)*smoothstep(.04,.32,along);
var dust: f32 = pow(saturate(.5+.5*cos(61.*along+1.88*contour+2.12*u)),13.);
var launch: f32 = saturate((.63+.43*kink)*leaf);
col+=vec3f(2.41,.045,.26)*pennant+vec3f(2.54,.43,.24)*crease*(.34+ember);
col+=vec3f(2.84,.74,.52)*ridge(wing2+.53*leaf,.14)*dust*launch;
col+=vec3f(.38,.009,.21)*ridge(wing+.31,.41)*leaf*threads;
return vec4f(col*live,saturate((.74*sheet+.51*body+.51*black+.65*spread)*live));
}

${common}
`;
var shroud = `fn exshroud(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Burst: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    // A dark wine backing lets the painted silhouettes and chips read against bright levels.
    var n: vec4f = exFlow(_Field,samp,p*.35+vec2f(t*.076,-.21*t));var r: f32 = length(p);
    var ray: f32 = lum(textureSample(_Burst,samp,safeUV(uv)))*smoothstep(.38,.98,r);
    var edge: f32 = exp2(-4.37*r*r)*rev(.71,1.,r);
    var c: vec3f = vec3f(.022,.0009,.016)+vec3f(.34,.0005,.016)*ridge(r,.32)*(.66+.88*n.r);
    c+=vec3f(.55,.015,.06)*ray*k;
    var hush: f32 = bell(t,3.817,.18);
    var compress: f32 = bell(t,4.34,.28)+bell(t,1.3,.34);
    var darken: f32 = rev(1.41,1.61,t)+.63*bell(t,3.79,.34);
    var cloak: f32 = mix(edge,rev(.42,.996,r),.44*darken);
    return vec4f(c*(1.-.24*hush)*.38,saturate(.57+.11*hush+.25*compress+.23*darken))*cloak*max(alpha,hush);
}

${common}
`;
var pillar = `fn expillar(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Lava: texture_2d<f32>, _Ink: texture_2d<f32>, _Stroke: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    // Compressed uprush, tracking the tilted blade during the wind-up.
    var y: f32 = uv.y;
    var waist: f32 = mix(.16,1.,smoothstep(.0,.27,y));
    p.x/=mix(1.,waist,smoothstep(3.76,4.02,t));
    var x: f32 = abs(p.x);var n: vec4f = exFlow(_Field,samp,vec2f(p.x*.84,y*1.39-t*3.78));
    var w: f32 = .006+.017*y;
    var a: f32 = ridge(x,w); var b: f32 = ridge(x-.15*y-.047*n.r,.013);
    var d: f32 = textureSample(_Ink,samp,vec2f(p.x*1.91,y*1.54-t*3.54)).a;
    var torn: f32 = lum(textureSample(_Stroke,samp,vec2f(2.58*y-3.36*t,p.x*2.86+.47+.27*n.a)));
    var c: vec3f = vec3f(1.79,.001,.062)*ridge(x,w*3.1)+vec3f(2.77,.79,1.58)*a+vec3f(1.6,.002,.13)*b;
    var tip: f32 = textureSample(_Lava,samp,vec2f(p.x*1.64+.12*n.a,y*1.4-2.94*t)).a;
    c+=vec3f(.48,.001,.84)*d*ridge(x,.122)+vec3f(2.32,.001,.033)*torn*ridge(x,.17)*(.19+1.13*tip);
    c+=vec3f(1.53,.002,.046)*ridge(x-.084-.167*y-.065*n.r,.009)*smoothstep(.28,.74,tip);
    var hard: f32 = rev(w+.026,w+.029,x);
    var enamel: f32 = rev(w+.013,w+.016,x);
    var light: f32 = rev(.003,.005,x);
    c=mix(c,vec3f(.086,.0006,.021),hard);
    c=mix(c,vec3f(1.09,.008,.098),enamel);
    c=mix(c,vec3f(1.49,.81,1.26),light);
    a=max(a,hard);
    var filigree: f32 = ridge(x-.051-.014*n.r,.004)*smoothstep(.24,.88,d+.25*tip);
    c*=vec3f(.96,.87,.61);
    c+=vec3f(2.91,1.57,.92)*ridge(x,.009+.005*y)*(.69+.58*torn)+vec3f(1.62,.17,.14)*filigree;
    var rearm: f32 = smoothstep(3.81,4.09,t);
    var vent: f32 = 1.-smoothstep(1.64,1.86,t)+rearm;
    var silk: vec4f = exFlow(_Field,samp,vec2f(.83*p.x+.14*n.a,1.31*y-2.61*t));
    var phase: f32 = 1.17*y-t*3.01+.26*silk.b;
    var slab: f32 = lum(textureSample(_Stroke,samp,vec2f(phase,x*2.1+.18*n.r+.23*step(0.,p.x))));
    var lay: f32 = abs(x-(.13+.21*y+.094*n.a+.044*silk.r));
    var arch: f32 = rev(.017,.228,lay)*smoothstep(.05,.81,.24+slab+.49*silk.a+.24*tip);
    var ink: f32 = rev(.028,.27,lay)*(.69+.31*tip);
    var under: f32 = rev(.13,.43+.28*y,x+.12*n.g+.19*silk.b);
    var lip: f32 = ridge(lay-.03,.015)*smoothstep(.02,.58,tip+.44*silk.a)*(.41+.73*slab);
    var seam: f32 = ridge(x-.32-.26*y-.113*n.b,.007)*smoothstep(.12,.7,slab+.29*tip);
    var foil: f32 = rev(.024,.034,x-.059*n.a*y)*(.68+.49*slab);
    c*=1.-.37*vent*smoothstep(.026,.089,x);
    var streaks: f32 = smoothstep(.14,.69,.67*slab+.15*tip+.79*silk.g+.3*d);
    c*=1.-vent*smoothstep(.065,.16,x)*.41;
    c+=vent*(vec3f(.036,.0004,.009)*under+vec3f(1.88,.008,.043)*arch*arch*(.21+streaks)+vec3f(2.73,.23,.19)*(lip+seam)+vec3f(.83,.032,.058)*slab*arch);
    c+=rearm*(vec3f(3.08,1.23,.61)*foil+vec3f(2.61,.071,.039)*ridge(x,.103)*(.37+.62*torn));
    // Negative space INSIDE the bright keel. A succession of ruby packets rises
    // between two unequal white-hot rims, with finer filaments peeling away.
    var flood: vec4f = exFlow(_Field,samp,vec2f(.21+y*.42-t*.16,y*2.6-t*1.42));
    var shift: f32 = sin(22.*y-9.1*t+2.4*flood.g);
    var keel: f32 = (.016+.018*y)*(.94+.086*shift+.16*flood.a);
    var local: f32 = p.x/max(.006,keel);
    var u: f32 = local-.155*shift-.22*flood.b;
    var phaseA: f32 = 31.*y-13.6*t+2.17*flood.a+.89*sin(local*4.7+y*15.-t*8.6);
    var live: f32 = smoothstep(-.68,.86,sin(phaseA));
    var ember: f32 = .5+.5*cos(phaseA*1.78+local*1.9+t*1.1);
    var width: f32 = .113+.46*live+.18*ember;
    var aa: f32 = min(.31,max(.025,fwidth(local)));
    var lane: f32 = rev(width-aa*.49,width+aa,abs(u));
    var hair: f32 = ridge(u+.28*shift+.21,.047+aa*.27);
    var edgeLine: f32 = ridge(abs(u)-width-.10,.087+.04*ember);
    var hotSheet: f32 = rev(.57,.97,abs(local));
    var river: vec3f = mix(vec3f(.064,.0004,.009),vec3f(1.09,.008,.103),.12+.78*ember);
    river+=vec3f(1.47,.17,.064)*hair*(.24+.89*live);
    var molten: vec3f = mix(vec3f(1.87,.052,.13),vec3f(3.27,1.61,1.03),hotSheet*(.54+.46*live));
    molten=mix(molten,river,lane)+vec3f(2.96,1.48,.86)*edgeLine*(.66+ember);
    var sheath: f32 = rev(1.01,1.39,abs(local));
    var splines: f32 = ridge(abs(u)-1.61-.21*shift,.07+.07*ember);
    c=mix(c,molten,sheath);
    c+=vec3f(2.44,.38,.11)*splines*(.19+live);
    var cover: f32 = saturate(a+.36*b+vent*(.62*under+.62*ink)+sheath);
    return vec4f(c,cover)*smoothstep(0.,.052,y)*rev(.79,1.,y)*rev(.58,.93,x)*alpha;
}

${common}
`;
var shale = `fn exshale(texcoord: vec2f, chart: vec3f, control: vec4f, _Chips: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    var h: f32 = chart.x; var life: f32 = chart.y; var front: f32 = chart.z;
    var cell: vec2f = vec2f(step(.5,h),step(.5,fract(h*2.)));
    var q: vec2f = cell*.5+uv*.494+.003;
    var chip: vec4f = textureSample(_Chips,samp,q);
    var rim: f32 = saturate(chip.a-textureSample(_Chips,samp,q-vec2f(.015,.007)).a);
    var c: vec3f = vec3f(.021,.003,.012)+chip.rgb*vec3f(.083,.024,.087)+vec3f(.92,.005,.038)*rim*(.35+.65*h);
    var a: f32 = chip.a*smoothstep(.01,.21,life)*(select(select(rev(.78,1.,life),smoothstep(3.14,3.31,t),front>1.),smoothstep(3.45,3.66,t)*rev(3.96,4.19,t),front>3.))*alpha;
    c+=vec3f(.56,.001,.052)*bell(t,3.46,.097)*step(1.,front)*(.15+uv.y*.79);
    return vec4f(c*a,a);
}

${common}
`;
var wake = `fn exwake(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Ink: texture_2d<f32>, _Stroke: texture_2d<f32>, _Rake: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    // Twin curved wakes. Their height dies away behind the moving tip, not as screen-aligned bands.
    var side: f32 = select(0.,1.,chart.x>0.);
    var n: vec4f = exFlow(_Field,samp,vec2f(1.74*uv.x-t*2.61,uv.y*.71+.33*side));
    var st: vec2f = vec2f(uv.x*1.6-2.01*t,uv.y+n.r*.11+side*.23);
    var ink: f32 = lum(textureSample(_Stroke,samp,st));
    var tear: f32 = textureSample(_Rake,samp,safeUV(vec2f(uv.x,uv.y-.104*n.r))).a;
    var e: f32 = rev(.79,.999,uv.y)*smoothstep(.0,.12,uv.x)*rev(.84,1.,uv.x)*smoothstep(.0,.137,uv.y);
    var low: f32 = ridge(uv.y-.12-n.r*.06,.109);
    var slash: f32 = ridge(uv.y-.36-.23*uv.x-.14*n.a,.017)*ink;
    var broke: f32 = smoothstep(.09,.8,ink+.28*n.r)*(.24+.76*tear);
    var c: vec3f = vec3f(1.31,.0007,.033)*(broke+low)+vec3f(.83,.003,.19)*tear*(.11+.91*ink);
    c+=vec3f(2.77,.57,1.32)*slash;
    var dry: f32 = textureSample(_Ink,samp,vec2f(uv.y*2.9+.16*n.g,uv.x*2.12-3.94*t)).a;
    var slip: f32 = lum(textureSample(_Stroke,samp,vec2f(3.02*uv.x-3.4*t,uv.y*1.89+.18*n.r)));
    var fronts: f32 = rev(.052,.219,abs(uv.y-.39-.15*n.a))*smoothstep(.04,.67,slip+.38*dry);
    c+=vec3f(1.6,.047,.26)*fronts+vec3f(1.66,.19,.24)*slip*slash;
    var pull: f32 = smoothstep(5.02,5.46,t);
    var retreat: f32 = smoothstep(-.20,.05,uv.x+.14*n.r+.07*dry-1.32*pull);
    return vec4f(c,saturate(broke+low+slash+.49*fronts))*alpha*e*retreat;
}

${common}
`;
var ink = `fn exink(texcoord: vec2f, origin: vec3f, control: vec4f, _Field: texture_2d<f32>, _Ink: texture_2d<f32>, _Burst: texture_2d<f32>, samp: sampler) -> vec4f {
    let frame=control.y; let aspect=control.w; let uv=texcoord;
    var p: vec2f = (uv-origin.xy)*vec2f(aspect,1.);
    var x: f32 = abs(p.x); var y: f32 = p.y; var r: f32 = length(p);
    var a: f32 = atan2(p.y,p.x+.00001)*.159155;
    var n: vec4f = exFlow(_Field,samp,vec2f(a*7.,r*.54+frame*.038));
    var comb: f32 = lum(textureSample(_Burst,samp,safeUV(.5+p*.44)));
    var dry: f32 = textureSample(_Ink,samp,vec2f(a*5.,r*.61-.037*frame)).a;
    var rag: f32 = .12*n.r+.15*dry+.17*comb;
    var star: f32 = ridge(min(x,abs(y)),.002+.006*rev(.01,.24,r))*rev(.22,.88,r);
    var black: vec3f = vec3f(.006,.002,.004); var milk: vec3f = vec3f(.97,.83,.81);
    var rgb: vec3f = black;
    if(frame<40.)
    {
        var spike: f32 = saturate(rag+.091*abs(sin(a*51.))+n.g*.14);
        var halo: f32 = rev(.13,.36,r-spike)*(.43+.57*smoothstep(.03,.38,rag));
        var ink: f32 = rev(.0009,.005,min(x,abs(y))-.0011/(.019+r));
        var high: f32 = rev(.007,.041,x-y*(.08+.16*rag))*step(0.,y);
        var diagonal: f32 = rev(.079,.116,abs(x-.62*y)-rag*.47)*step(.0,y);
        var cut: f32 = saturate(high+diagonal+ink+rev(.005,.093,r-rag));
        var v: f32 = saturate(ink+ridge(x-abs(y),.013)*rev(.11,.65,r)+high);
        v=mix(v,halo*(1.-ink),smoothstep(24.7,27.,frame));
        v=mix(v,1.-saturate(ink+.88*mix(cut,high,smoothstep(29.,32.,frame))+.39*halo*comb),smoothstep(27.6,30.9,frame));
        rgb=mix(black,milk*vec3f(1.,.69,.75),v);
        rgb=mix(rgb,vec3f(.93,.52,.51),star);
    }
    else if(frame<100.)
    {
        var spread: f32 = .18+.30*smoothstep(77.4,83.6,frame);
        var branch: f32 = abs(x-y*(2.46+.41*r));
        var stem: f32 = abs(x-y*spread);
        var tear: f32 = rag*(.031+.267*r);
        var nib: f32 = saturate(1.-abs(y-.31));
        var shoot: f32 = rev(.002,.014,stem-(.009+.084*r+tear))*rev(.54,.89,y-.78*rag);
        var side: f32 = rev(.002,.021,branch-(.018+.121*r+tear))*rev(.41,.81,r-rag);
        shoot+=.83*ridge(stem-.12*r-.39*tear,.007)*nib;
        side+=.73*ridge(branch-.093-.33*tear,.009)*rev(.44,.94,r);
        var ink: f32 = saturate((shoot+side*smoothstep(77.,81.,frame)+.39*comb*rev(.03,.43,r))*smoothstep(-.018,.02,y)+star);
        var red: vec3f = mix(black,vec3f(.74,.034,.062),ink);
        var paper: vec3f = mix(vec3f(.79,.73,.72),black,ink);
        rgb=mix(red,paper,smoothstep(78.25,80.73,frame)*rev(81.8,84.59,frame));
    }
    else
    {
        var vign: f32 = rev(.34,1.2,length((uv-.5)*vec2f(1.34,1.)));
        var q: vec2f = uv-vec2f(.52,.39);
        var streak: f32 = ridge(q.y,.013)+ridge(q.x,.009);
        var sweep: f32 = (.15+.85*rev(.02,.32,abs(q.y+.033*n.r)))*(.63+.37*vign);
        rgb=(select(vec3f(1.47,1.04,.78),vec3f(1.21,.53,.63),frame<190.))*(sweep+.49*streak);
    }
    // Keep detail near the actor and the edges: the impact grows from the real point of release.
    var zone: f32 = rev(.19,.82,r-.52*rag);
    if (frame>55. && frame<120.) { zone=rev(.23,.91,abs(x)-.32*y-.37*rag)*smoothstep(-.12,.02,y); }
    if (frame>150.) { zone=rev(.10,.85,length((uv-vec2f(.5,.38))*vec2f(1.27,1.))); }
    var mask: f32 = mix(.03,.92,zone);
    if(frame<50.){
        var inkDrop: f32 = bell(frame,28.65,.88);
        var split: f32 = abs(x-.11*abs(y)*n.r);
        var pillar: f32 = rev(.002,.011,split-.033*max(0.,y))*smoothstep(-.09,.0,y);
        var burst: f32 = rev(.021,.28,r-.39*rag-.042*sin(a*155.));
        var hit: f32 = bell(frame,26.46,.96)+bell(frame,30.97,.93);
        rgb=mix(rgb,milk*(1.28+.71*burst),saturate(hit*1.25)*saturate(burst+pillar+star));
        rgb=mix(rgb,black+vec3f(1.75,.62,.74)*saturate(star+pillar+.63*ridge(split,.022)),inkDrop);
        mask=mix(mask,.978,rev(.54,1.15,r)*.91);
    }
    if (frame>150.) { mask*=.94; }
    // Fit the two-tone drawings to the stage's HDR shoulder before bloom.
    let peak=max(rgb.r,max(rgb.g,rgb.b));
    var opacity=mask*control.z;
    if(frame<50.){
        rgb*=mix(vec3f(.87,.93,.86),vec3f(1.24,1.28,1.21),smoothstep(.29,1.76,peak));
    }else if(frame<100.){
        let plate=smoothstep(78.25,80.73,frame)*rev(81.8,84.59,frame);
        let dark=1.-smoothstep(.04,.38,peak);
        opacity*=1.+.123*plate*dark;
        rgb*=mix(vec3f(.56,.64,.56),vec3f(1.15,1.13,1.07),smoothstep(.54,.89,mask))*(.79+.21*plate);
    }else{
        let shoulder=select(.74,.92,frame>190.);
        rgb*=(.87+.44*smoothstep(.45,1.53,peak))*mix(shoulder,1.,smoothstep(.13,.51,control.z));
    }
    return vec4f(rgb*mask*control.z,opacity);
}

${common}
`;
var eruption2 = `fn exeruption(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Lava: texture_2d<f32>, _Stroke: texture_2d<f32>, _Spray: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord; let age=control.y;
    var x: f32 = uv.x*2.-1.; var y: f32 = uv.y;var f: vec2f = vec2f(x*1.62,y*.68-age*.88);
    var n: vec4f = exFlow(_Field,samp,f);
    var lava: f32 = textureSample(_Lava,samp,vec2f(f.x*.67+n.r*.19,f.y*.91)).a;
    var q: vec2f = vec2f(uv.x,uv.y*.88-.06*n.g);
    var tongue: f32 = textureSample(_Spray,samp,safeUV(q)).a;
    var torn: f32 = lum(textureSample(_Stroke,samp,vec2f(y*1.48-age*1.9,x*2.14+n.a*.25)));
    var wall: f32 = .32+.32*tongue+.16*n.g+.13*lava+.092*torn-.12*abs(x);
    var edge: f32 = rev(.65,.98,abs(x))*smoothstep(.017,.13,y)*rev(.76,.99,y);
    var breaks: f32 = rev(wall-.12,wall+.12,y);
    var v: f32 = ridge(y-.129,.16)*(.53+.65*lava+.58*torn);
    var foot: f32 = ridge(y-.112,.016);
    var c: vec3f = vec3f(1.57,.145,.015)*breaks*(.38+lava+.44*torn);
    c+=vec3f(2.08,.72,.056)*v+vec3f(1.76,1.2,.63)*foot;
    c+=vec3f(1.01,.23,.018)*ridge(y-wall,.041)*torn;
    // The two banks break outwards in lobes; leave a chimney along the score.
    var side: f32 = abs(x);
    var dir: f32 = side-.33*y;
    var bank: vec4f = exFlow(_Field,samp,vec2f(dir*3.5+.21*n.r,1.31*y-age*.92));
    var smoke: f32 = textureSample(_Lava,samp,vec2f(1.8*x+.31*bank.b,1.16*y-age*.71)).a;
    var flame: f32 = smoothstep(.24,.85,.36*tongue+.59*lava+.27*torn+.65*bank.g);
    var split: f32 = smoothstep(.019,.144,side-.19*max(0.,y-.13)+.048*n.a);
    var roof: f32 = rev(.29,.63,y-.13*bank.g-.173*flame-.08*torn);
    var fuel: f32 = roof*(.065+.96*flame*flame+.37*smoke*smoke)*(.24+.76*split);
    var column: f32 = rev(.075,.29,y)*(.66+lava)*(.43+.57*split);
    var ash: f32 = smoothstep(.17,.66,smoke+.43*bank.g+.41*n.a)*rev(.36,.89,y+.16*n.b)*split;
    var cool: f32 = smoothstep(.27,1.18,age);
    var coal: vec3f = vec3f(.052,.013,.022)*ash*(.21+.9*smoke);
    c=c*vec3f(.64,.34,.39)*(fuel+.26*column)*(1.-.72*cool);
    c+=vec3f(.82,.063,.018)*ash*fuel+vec3f(1.52,.52,.19)*foot;
    c+=vec3f(1.93,.26,.081)*flame*flame*column;
    c+=vec3f(2.31,.96,.28)*column*split*(.46+flame)*(.34+.96*exp2(-3.06*age));
    return vec4f(c+coal,saturate(.82*ash+.44*fuel+.6*column))*edge*control.z;
}

${common}
`;
var cross = `fn excross(texcoord: vec2f, chart: vec3f, control: vec4f) -> vec4f {
    let uv=texcoord;
    let t=control.y; let k=control.w; let alpha=control.z;
    var p=2.*uv-1.;
    // EX Breaklight only. Horizontal / vertical blades narrow from a shared cusp.
    var q: vec2f = abs(p); var across: vec2f = q.yx;
    var taper: vec2f = saturate(1.-q/vec2f(.89,.78));
    var radius: vec2f = taper*(vec2f(.011,.009)+.042*exp2(-20.*q));
    // Integrate both edges over one pixel, including tips thinner than a pixel.
    // Differentiate the signed UV: abs would lose the footprint across the axis.
    var pixel: vec2f = max(fwidth(p.yx),vec2f(.00001));
    var coverage: vec2f = saturate(.5+(radius-across)/pixel)-saturate(.5-(radius+across)/pixel);
    var rays: vec2f = coverage*(.34+.66*taper);
    var streak: f32 = max(rays.x,.85*rays.y);
    var r: f32 = length(p);
    var core: f32 = rev(.013,.032,q.x+q.y)+.74*ridge(r,.015);
    var halo: f32 = (.36*ridge(r,.067)+.065*ridge(r,.17))*rev(.48,.84,r);
    halo+=.25*ridge(q.y,.015)*taper.x+.16*ridge(q.x,.012)*taper.y;
    var hot: vec3f = mix(vec3f(2.19,.024,.06),vec3f(.65,.04,2.14),k);
    var c: vec3f = hot*(streak+halo)+vec3f(2.11,1.62,1.81)*(core+.47*streak);
    return vec4f(c,0.)*alpha;
}

${common}
`;
var debris = `fn exdebris(texcoord: vec2f, chart: vec3f, control: vec4f, contact:f32, _Field: texture_2d<f32>, _Chips: texture_2d<f32>, samp: sampler) -> vec4f {
    var t: f32 = control.y; var seed: f32 = chart.x; var kind: f32 = chart.z;
    var cover: f32 = chart.y*control.z;
    var uv: vec2f = texcoord; var p: vec2f = 2.*uv-1.;var d: f32 = saturate(1.-dot(p,p));
    var result: vec4f = vec4f(0.);
    var plume: vec4f = ExAshColor(_Field,samp,p,.01+seed,saturate(t),cover*contact,.145);
    if(kind<.5){
        result=plume;
    }
    else if(kind<1.5){
        var cell: vec2f = vec2f(step(.5,seed),step(.5,fract(seed*2.)));
        var q: vec2f = cell*.5+uv*.49+.005;
        let rock = textureSampleLevel(_Chips,samp,q,0.); let lip = saturate(rock.a-textureSampleLevel(_Chips,samp,q-vec2f(.019,.009),0.).a);
        var c: vec3f = vec3f(.014,.005,.011)+rock.rgb*vec3f(.14,.042,.024)+vec3f(1.7,.24,.036)*lip*exp2(-3.2*t);
        result=vec4f(c,1)*rock.a*cover;
    }else{
        var fleck: vec3f = mix(vec3f(2.53,.083,.069),vec3f(5.13,2.47,.68),seed*seed);
        result=vec4f(fleck*d*d*cover,0.);
    }
    return result;
}
${ashColor}
`;
var forge = `fn exforge(texcoord: vec2f, chart: vec3f, control: vec4f) -> vec4f {
    var p: vec2f = texcoord*2.-1.;var d: f32 = dot(p,p);
    var hot: f32 = chart.y;
    var core: vec3f = mix(vec3f(3.3,.083,.032),vec3f(7.2,4.8,1.91),hot*hot);
    if (control.x>14.5) { core*=vec3f(.53,.15,.21); }
    var v: f32 = exp2(-d*15.)+.18*exp2(-4.4*d);
    return vec4f(core*v*chart.x*control.z,0.);
}
`;
var recall = `fn exrecall(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Stroke: texture_2d<f32>, samp: sampler) -> vec4f {
    var p=texcoord*2.-1.; let t=control.y;
    p*=1.+3.1*smoothstep(3.58,3.97,t);
    var r: f32 = length(p); var a: f32 = atan2(p.y,p.x+.00001);
    var u: f32 = saturate((t-3.41)/.55);
    var n: vec4f = exFlow(_Field,samp,vec2f(p.x*.8,p.y*.69+t*1.41));
    var turn: f32 = a-.72*r+.26*n.r;
    var phase: f32 = turn*1.91;
    var ink: f32 = lum(textureSample(_Stroke,samp,vec2f(.74*r+u*1.46,phase*.5+.09*n.g)));
    var arcs: f32 = abs(fract(phase+.13*n.a)-.5);
    var jet: f32 = ridge(arcs,.052)*(.25+ink);
    var rail: f32 = ridge(arcs-.097,.013)*smoothstep(.06,.64,ink+.21*n.g);
    var crest: f32 = abs(r-(.90-.87*u)+.132*n.a+.034*sin(8.*turn));
    var ring: f32 = ridge(crest,.067)*(.13+.87*ink);
    var gate: f32 = rev(.72,.99,r)*rev(.04,.29,r-.96+u*.78)*smoothstep(-.16,.11,p.y);
    var glow: f32 = ridge(r,.25)*(.57+1.7*u);
    var rgb: vec3f = vec3f(1.65,.003,.045)*(glow+jet+ring)+vec3f(3.3,.65,.26)*(jet*jet+rail+.49*ring);
    rgb+=vec3f(4.31,2.33,.76)*ridge(r,.074)*(.53+u);
    return vec4f(rgb*vec3f(.74,.39,.43),saturate(.45*jet+.32*ring))*gate*control.z;
}

${common}
`;
var fissure2 = `fn exfissure(texcoord: vec2f, chart: vec3f, control: vec4f, _Field: texture_2d<f32>, _Stroke: texture_2d<f32>, samp: sampler) -> vec4f {
    let uv=texcoord;let t=control.y;let reach=control.w;
    var z: f32 = uv.y;var x: f32 = uv.x;
    var open: f32 = smoothstep(6.74,7.18,t);
    var f: vec4f = exFlow(_Field,samp,vec2f(.09*z,.41));
    var n: vec4f = exFlow(_Field,samp,vec2f(z*.048-2.45*t,x*.83+.19*f.a));
    var ex_thread: f32 = lum(textureSample(_Stroke,samp,vec2f(z*.065-1.89*t,x*1.25+.47+.21*n.a)));
    var chip: vec4f = exFlow(_Field,samp,vec2f(.57*z+.25*f.a,.13*x));
    var wriggle: f32 = (.39*f.r+.16*chip.g+.06*sin(2.69*z)+.038*sin(z*6.04))*smoothstep(.0,3.,z);
    var d: f32 = abs(x-wriggle);
    var front: f32 = reach-z;
    var surge: f32 = .72*bell(t,5.645,.127)+1.12*bell(t,6.75,.16)+.56*exp2(-abs(front)/7.);
    var w: f32 = .031+.041*ex_thread+.032*n.a+.024*surge+.01*chip.r;
    var wire: f32 = rev(w*.42,w+.028,d);
    var scar: f32 = ridge(d,.136+.063*surge)*(.66+.46*n.r+.56*ex_thread);
    var fold: f32 = ridge(d-.18-.13*f.a-.061*n.g,.017)*ex_thread;
    var col: vec3f = vec3f(5.11,2.26,.98)*wire+vec3f(2.17,.041,.017)*scar+vec3f(2.82,.38,.083)*fold;
    var spur: f32 = ridge(abs(x)-.11-.21*abs(chip.b)-.13*f.a,.012)*smoothstep(.07,.49,chip.r+.29*ex_thread);
    col+=vec3f(2.63,.57,.101)*spur;
    col*=.74+.64*surge;
    var lift: f32 = smoothstep(.04,1.2,z)*smoothstep(0.,min(2.,reach*.14),front)*rev(.72,.99,abs(x));
    return vec4f(col,0)*control.z*lift*(1.-.94*open);
}

${common}
`;
var ash = `fn exash(texcoord: vec2f, chart: vec3f, control: vec4f, contact:f32, _Field: texture_2d<f32>, samp: sampler) -> vec4f {
    var u: f32 = chart.y;
    var fade: f32 = smoothstep(.0,.093,u)*(1.-smoothstep(.38,1.,u));
    var cover: f32 = fade*control.z*contact;
    return ExAshColor(_Field,samp,texcoord*2.-1.,chart.x,u,cover,.255);
}
${ashColor}
`;
var meridian = `fn exmeridian(texcoord: vec2f, chart: vec3f, control: vec4f, eye:f32, clipW:f32, _Field: texture_2d<f32>, samp: sampler) -> vec4f {
    var x: f32 = texcoord.x*2.-1.; var y: f32 = texcoord.y; var ax: f32 = abs(x);
    var t: f32 = control.y; var age: f32 = max(0.,t-4.73333); var travel: f32 = control.w;
    var strike: f32 = exp2(-3.8*age);
    var eruption: f32 = exp2(-6.*abs(t-6.86));
    var late: f32 = smoothstep(7.1,9.3,t);
    var px: f32 = max(fwidth(x),.0002);
    var reach: f32 = saturate(y*1.38);
    var n: vec4f = textureSample(_Field,samp,vec2f(.78*x+.26,y*.87-2.23*t));
    var plume: vec4f = textureSample(_Field,samp,vec2f(x*2.65+n.g*.18,y*1.55-3.01*t));
    var edge: f32 = 1.-smoothstep(.62,1.,ax);
    var tip: f32 = 1.-smoothstep(.67,1.,y);
    var throat: f32 = smoothstep(.0,.084,y);
    // Perspective compresses the ruby bevel and the white edge separately.
    // The width floor is measured in screen pixels, never an opacity fade.
    var shape: f32 = (.39+.82*throat)*(.51+.49*tip)*(1.-.56*reach);
    var w: f32 = (.004+.079*travel+.002*eruption)*shape;
    var cool: f32 = smoothstep(9.36,9.99,t);
    var halfCore: f32 = max(w,px*mix(1.85,1.12,late))*(1.-.82*cool);
    var core: f32 = 1.-smoothstep(halfCore-.62*px,halfCore+.62*px,ax);
    var facet: f32 = step(.0,x);
    var bevelW: f32 = halfCore*(1.41+.96*facet)+px*(.86+.67*facet);
    var bevel: f32 = 1.-smoothstep(bevelW-px,bevelW+px,ax);
    var bed: f32 = 1.-smoothstep(bevelW+.25*px,bevelW+px*(2.7+1.15*strike),ax);
    var s: f32 = (.54+.46*travel)*(.91-.42*reach);
    var halo: f32 = lobe(ax,.044*s+.086*travel)*(.67+.34*n.r);
    var shear: f32 = abs(x-(n.a-.5)*.12*s)-bevelW;
    var ribs: f32 = lobe(shear-.046*s,.009*s)*smoothstep(.38,.78,plume.g);
    var strands: f32 = lobe(ax-.07*s-.22*s*n.r,.046*s)*smoothstep(.38,.72,plume.b+.24*n.a);
    var glow: vec3f = vec3f(1.36,.019,.051)*(halo*.86+strands*.37*s)+vec3f(1.12,.024,.23)*ribs*(.34+travel);
    // Retain the white edge; coloured streams race along the facets, not over it.
    var silk: vec4f = textureSample(_Field,samp,vec2f(x*1.46+.18*plume.b,1.59*y-1.77*t));
    var grit: vec4f = textureSample(_Field,samp,vec2f(x*5.82+.17*silk.r,2.35*y-3.18*t));
    var vx: f32 = abs(x+.38*(n.g-.5)*s+.064*(grit.b-.5));
    var fold: f32 = lobe(vx-bevelW-s*(.037+.19*silk.a),.026*s);
    var crossing: f32 = smoothstep(.28,.68,.66*grit.g+.61*silk.b);
    var flashes: f32 = lobe(ax-bevelW-(.08+.32*plume.r)*s,.014*s)*smoothstep(.35,.72,grit.b);
    var trail: f32 = lobe(ax-bevelW,.16*s)*crossing*throat;
    glow+=vec3f(1.81,.022,.061)*trail*(.44+plume.a)+vec3f(2.97,.37,.19)*(fold*crossing+flashes);
    var outer: f32 = lobe(ax-bevelW-s*(.21+.23*silk.g+.41*grit.g),.065*s)*smoothstep(.26,.69,plume.b+.41*silk.g);
    var flicker: f32 = smoothstep(.36,.68,grit.a+.21*n.b);
    glow+=vec3f(2.02,.048,.065)*outer*(.29+flicker);
    glow*=1.-.81*late;
    var scorch: f32 = lobe(ax,.24*s)*lobe(y-.018,.091)*(.36+strike+eruption);
    var gliss: f32 = lobe(ax-bevelW-.076*s-.038*s*plume.g,.009*s)*smoothstep(.34,.76,n.r+.34*plume.b);
    glow+=vec3f(2.1,.184,.083)*gliss*(.29+travel)*throat;
    glow*=smoothstep(.0,.055+.038*n.a,y);
    var col: vec3f = vec3f(.055,.0005,.012)*bed+glow*(1.-.84*bed);
    col+=vec3f(1.53,.037,.079)*bevel*(.22+.69*flicker+.23*facet)+vec3f(.86,.09,.038)*scorch;
    // A receding razor remains legible even at 3 px. Resolve the travelling gaps
    // along its length rather than relying on subpixel details across the width.
    var veinX: f32 = x/max(halfCore,px);
    var stream: vec4f = textureSample(_Field,samp,vec2f(.43+y*.29-.09*t,2.11*y-1.26*t));
    var arc: f32 = 34.*y-15.7*t+2.85*stream.a+1.6*sin(16.*y-6.9*t);
    var dart: f32 = smoothstep(-.34,.79,cos(arc+.82*veinX));
    var peak: f32 = pow(saturate(.5+.5*cos(2.13*arc+1.61*veinX)),6.);
    var groove: f32 = 1.-smoothstep(.17,.69,abs(veinX-.21*sin(arc*.74)));
    var rolling: f32 = mix(.97,.16+.84*dart,groove);
    var liveCore: vec3f = mix(vec3f(.72,.008,.071),vec3f(4.34,2.46,1.43),rolling);
    liveCore*=.51+.49*dart+.23*peak+.28*eruption;
    col+=liveCore*core;
    col+=vec3f(2.31,.22,.075)*bevel*(1.-core)*peak;
    col+=vec3f(1.21,.06,.017)*lobe(ax-bevelW-1.3*px,1.12*px)*dart*(1.-late);
    var root: f32 = lobe(ax,.23)*lobe(y-.012,.009)+lobe(ax,.049)*lobe(y-.014,.058);
    col+=vec3f(2.83,.97,.36)*root*(.46+1.26*strike+1.4*eruption)*(.24+.76*exp2(-1.42*age));

    var cover: f32 = smoothstep(1.,4.,clipW-eye);
    var nearActor: f32 = cover*(1.-smoothstep(5.,14.,eye))*(1.-smoothstep(.035,.17,y));
    var visibility: f32 = (1.-nearActor*.97)*(1.-cover*(.24+.47*(1.-bed)));
    var fade: f32 = edge*smoothstep(.0,.005+.15*ax*ax,y)*(1.-smoothstep(.925,1.,y))*control.z;
    var alpha: f32 = saturate(.88*bed+.31*halo+.26*scorch+.47*trail*(1.-late));
    var ash: f32 = (1.-y)*.58+.32*grit.r+.23*silk.g-.14*ax;
    var front: f32 = ash-1.37*cool+.079;
    var burn: f32 = 1.-smoothstep(.01,.116,abs(front));
    col+=vec3f(2.26,.21,.016)*burn*(bevel+.4*halo);
    fade*=smoothstep(-.05,.09,front)*(1.-smoothstep(.63,1.,cool));
    return vec4f(col,alpha)*fade*visibility;
}
fn lobe(d:f32,w:f32)->f32 {return exp2(-abs(d)/max(.0001,w));}`;
var sword = `fn exsword(point:vec3f,norm:vec3f,tint:vec4f,eye:vec3f,face:bool,control:vec4f) -> vec4f {
    var p: vec3f = point;
    var t: f32 = control.y; var y: f32 = p.y; var x: f32 = p.x/section(y); var u: f32 = abs(x);
    var aa: f32 = clamp(fwidth(x),.013,.46);
    var v: vec3f = normalize((eye-p)*vec3f(1.36,1.,1.));
    var grazing: f32 = 1.-saturate(abs(dot(normalize(norm/vec3f(1.36,1.,1.)),v)));
    var fres: f32 = grazing*grazing;
    var eyeOS: vec3f = normalize(eye-p);
    var q: vec3f = vec3f(36.*p.x,y*4.2-t*5.4,12.*p.z);
    var flow: f32 = Noise3(q);
    var streak: f32 = Noise3(vec3f(p.x*145.+.45*flow,y*8.13-t*9.81,p.z*19.+flow));
    var front: f32 = Front(p,control.z)+.036*(flow-.5);
    if(front < 0.) { discard; }
    var blade: f32 = smoothstep(.15,.197,y);
    var hot: f32 = saturate(control.w); var detail: f32 = 1.-smoothstep(.09,.33,aa);
    var glyph: f32 = smoothstep(.64,.84,tint.a);
    var burn: f32 = 1.-smoothstep(.001,.087,front);
    var forging: f32 = exp2(-front*31.);
    var tip: f32 = smoothstep(1.39,1.5,y);
    // Reflect the actual six-sided section and a steeper inner cut. The latter is
    // seen through the polished bevel: its colour changes even on a frontal shot.
    var shoulder: f32 = smoothstep(.419-aa,.421+aa,u);
    var side: f32 = sign(x);
    var slope: f32 = mix(-.27,1.16,shoulder)+.48*smoothstep(.71,.95,u);
    var facetOS: vec3f = normalize(vec3f(side*slope,.16*(flow-.5),select(1.,-1.,eyeOS.z<0.)));
    var ndv: f32 = saturate(abs(dot(eyeOS,facetOS)));
    var rFacet: f32 = (1.-ndv)*(1.-ndv);
    var reflectance: f32 = saturate(.052+1.47*fres+1.64*rFacet);
    var reflected: vec3f = reflect(-eyeOS,facetOS);
    var chroma: f32 = saturate(.48+.56*reflected.x+.13*reflected.y+.24*hot);
    var film: vec3f = mix(vec3f(.21,.19,2.34),vec3f(2.64,.084,.31),chroma);
    var sheenPhase: f32 = y*1.33-t*.82+.18*reflected.x+.24*reflected.y+.113*x+.054*flow;
    var sheen: f32 = pow(saturate(.5+.5*cos(6.283185*sheenPhase)),9.);
    var glint: f32 = edgeLine(fract(sheenPhase+.029)-.5,.035+.21*aa);
    // Two offset planes of ruby / violet refraction behind a clear dark fuller.
    var depthX: f32 = x+.38*eyeOS.x*(1.-u)+.061*(flow-.5);
    var shard: f32 = abs(fract(y*2.37+.069*flow-.057*t+.113*eyeOS.y)-.5);
    var cut: f32 = shard-.293*abs(depthX);
    var fold: f32 = smoothstep(-.012-.31*aa,.012+.31*aa,cut);
    var facet: f32 = mix(.16,.73,step(0.,depthX));
    facet=mix(facet,1.-facet,fold);
    var core: vec3f = mix(vec3f(.011,.004,.054),vec3f(.16,.013,.245),facet*(.43+.57*flow));
    core+=vec3f(.36,.008,.035)*facet*hot*(.25+.75*streak);
    var bevel: vec3f = mix(vec3f(.021,.011,.086),vec3f(.55,.027,.126),.13+.67*facet);
    var crystal: vec3f = mix(core,bevel,shoulder);
    crystal+=film*reflectance*(.51+.67*sheen+.43*glint);
    crystal+=vec3f(.66,.48,1.11)*sheen*(.29+.68*shoulder)*(.19+.64*streak);
    var caustic: f32 = edgeLine(cut,.013+.245*aa)*(.27+.73*streak);
    var vein: f32 = edgeLine(u-.421,.023+.64*aa);
    var spine: f32 = edgeLine(x,.024+.57*aa);
    var energy: f32 = pow(saturate(.5+.5*cos(19.*y-13.*t+.74*flow)),5.);
    crystal+=detail*(film*.53*caustic+vec3f(1.84,.22,.53)*vein*(.43+.84*energy));
    crystal+=vec3f(1.27,.047,.16)*(.06+.23*hot)*edgeLine(u-.19,.192)*(.45+flow);
    crystal+=vec3f(1.11,.26,.62)*spine*(.31+.68*hot+.41*energy)*detail;
    // The raised diamonds, unlike the lower solid inlay, carry their own highlights.
    var rune: f32 = glyph*smoothstep(.0142,.0151,abs(p.z));
    crystal+=rune*(vec3f(1.74,.34,.86)+vec3f(2.43,1.32,.95)*(.15+.66*energy));
    var edge: f32 = edgeLine(u-.962,.065+.61*aa);
    var lip: f32 = smoothstep(.745-.21*aa,.916+.11*aa,u);
    crystal+=lip*mix(vec3f(.97,.073,.23),vec3f(1.48,.53,.24),hot);
    crystal+=vec3f(2.43,1.32,.95)*(edge+.39*tip)*(.81+.34*hot+.48*sheen);
    // Keep the fittings distinct from the refracting blade and make the boss catch light.
    var gold: f32 = smoothstep(.48,.74,tint.r);
    var fitting: vec3f = mix(vec3f(.018,.011,.096),vec3f(.48,.11,.031),gold)*(.62+.89*flow);
    fitting+=vec3f(.94,.057,.61)*(.08+.54*fres)+vec3f(2.43,1.32,.95)*(.31*gold*sheen+.54*fres);
    fitting+=glyph*(vec3f(1.12,.043,.51)+vec3f(.56,.26,1.31)*energy);
    var c: vec3f = mix(fitting,crystal,blade);
    c+=vec3f(2.94,.61,.56)*burn*(.4+.8*burn);
    c+=vec3f(7.2,4.36,1.91)*forging+vec3f(2.85,.26,.021)*exp2(-front*11.4);
    var density: f32 = mix(.73+.22*glyph,.889+.064*shoulder+.042*hot,blade);
    var layer: f32 = select(.79,.96,face);
    return vec4f(c*layer,saturate((density+.25*burn)*layer));
}
fn Hash3(point:vec3f)->f32 { var p=point; p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
fn Noise3(x:vec3f)->f32 { var i: vec3f = floor(x); var f: vec3f = fract(x); f = f * f * (3.0 - 2.0 * f);
return mix(mix(mix(Hash3(i), Hash3(i + vec3f(1, 0, 0)), f.x), mix(Hash3(i + vec3f(0, 1, 0)), Hash3(i + vec3f(1, 1, 0)), f.x), f.y),
            mix(mix(Hash3(i + vec3f(0, 0, 1)), Hash3(i + vec3f(1, 0, 1)), f.x), mix(Hash3(i + vec3f(0, 1, 1)), Hash3(i + vec3f(1, 1, 1)), f.x), f.y), f.z); }
fn Front(p:vec3f,_Reveal:f32)->f32 { var n: f32 = Noise3(p * vec3f(38.0, 16.0, 38.0)) * 0.7 + Noise3(p * 110.0) * 0.3;
// the grip and pommel (below 0) come out of the palm together with the first of the blade
var y: f32 = select(p.y,-p.y*.6,p.y<0.);
return _Reveal - y - (n - 0.5) * .192 + .025*sin(73.*p.x+14.*p.y); }
fn edgeLine(x:f32,w:f32)->f32 { return 1.-smoothstep(.12*w,w,abs(x)); }
fn section(y:f32)->f32 { var w: f32 = mix(.050,.062,saturate((y-.125)/.075));
w=mix(w,.056,saturate((y-.20)/.10));
w=mix(w,.050,saturate((y-.30)/.65));
w=mix(w,.046,saturate((y-.95)/.35));
w=mix(w,.034,saturate((y-1.30)/.11));
return mix(w,.0015,saturate((y-1.41)/.09)); }`;
var flare = `fn exflare(texcoord: vec2f, chart: vec3f, control: vec4f) -> vec4f {
    var p: vec2f = (texcoord - 0.5) * 2.0; var q: vec2f = abs(p);
    var r: f32 = length(p);
    var core: f32 = exp(-r * r * 9.);
    var sx: f32 = exp(-q.y * 26.) * pow(saturate(1.0 - q.x), 2.0);
    var sy: f32 = exp(-q.x * 26. * 1.5) * pow(saturate(1.0 - q.y), 2.0) * .48;
    // the hard star: an astroid with long arms; white all through
    var s: f32 = max(.1, 1e-3);
    var star: f32 = pow(q.x / s, .22 * 2.0 + 0.3) + pow(q.y / (s * max(.48, 0.15)), .22 * 2.0 + 0.3);
    var aw: f32 = fwidth(star) + 1e-4;
    var hard: f32 = (1.-smoothstep(1.0-aw,1.0+aw,star)) * step(1e-3, .1);
    let ring = 0.;
    var edge: f32 = (1.-smoothstep(.8,1.,max(q.x,q.y)));
    var solo: f32 = 1.;
    var c: vec3f = vec3f(1.9,.012,.15) * ((core * 0.9 + sx + sy) * solo + ring) + (hard + core * core * 2.0) * solo * vec3f(1.0, 1.0, 1.0);
    return vec4f(c * (control.z * edge), 0.0);
}
`;
var programs = {
  fan,
  front,
  score,
  pool,
  gather,
  shroud,
  pillar,
  shale,
  wake,
  ink,
  eruption: eruption2,
  cross,
  debris,
  forge,
  recall,
  fissure: fissure2,
  ash,
  meridian,
  sword,
  flare
};

// gallery:motion.ts
var shale2 = `fn shaleVertex(seed:vec3f, uv:vec2f, aux:vec4f, ctl:vec4f, chart:bool)->vec3f {
    var p=seed;
    let h=aux.x;
    let b=aux.y;
    let k=ctl.w;
    let t=ctl.y;
    let life=saturate((k-b*.58)*1.48);
    if (chart) {return vec3f(h,life,aux.w);}
    let corner=uv*2-1;
    let angle=27.*h+life*(2.+h*5.);
    let sn=sin(angle);
    let cs=cos(angle);
    let q=vec2f(cs*corner.x-sn*corner.y,sn*corner.x+cs*corner.y);
    var size=aux.z*(.22+life*life*1.64)*smoothstep(0.,.24,life);
    p.x=p.x*(.32+.72*life)+sign(p.x)*(.022+.07*life)+.036*sin(2.*angle);
    p.y=mix(-.14,p.y,life)+.125*sin(3.14*life);
    if (aux.w>3.) {
        let fly=saturate((t-3.41-.09*b)*1.79);
        let sideOfLane=select(1.,-1.,fract(aux.w*.5)>.1);
        p.x=sideOfLane*(.23+.31*h)+.08*sin(3.14*fly+aux.w);
        p.y=-.61+1.83*fly+.21*b;
        p.z=-.24-.25*fly;
        size=(.084+.121*fly)*(.75+.6*b);
    } else if(aux.w>1.) {
        let fly=saturate((t-3.20)*1.87);
        p.x=.27-.12*fly; p.y=-.28+fly*1.27;
        size=.048+.129*fly;
    }
    return vec3f(p.xy+q*size,p.z-.41*life);
}`;
var forge2 = `fn forgeVertex(seed:vec3f, uv:vec2f, aux:vec4f, ctl:vec4f, chart:bool)->vec3f {
    let t=ctl.y;
    let recall=ctl.x>14.5;
    let start=select(.143+.624*seed.x,3.39+.36*seed.x,recall);
    let span=select(.19+.39*aux.y,.235+.171*aux.z,recall);
    let u=saturate((t-start)/span);
    let life=smoothstep(.0,.064,u)*(1.-smoothstep(.45,1.,u));
    if (chart) {return vec3f(life,aux.x,aux.z);}
    let a=6.283185*seed.z;
    var p:vec3f;
    let q=uv*2.-1.;
    var radius=.0026+.0081*aux.x*aux.x;
    var axis:vec2f;
    if(recall){
        let r=(1.-u*u)*(.121+.73*seed.y)*(1.-.79*smoothstep(3.62,3.99,t));
        let phase=a+.65*u;
        axis=vec2f(cos(phase),sin(phase));
        p=vec3f(axis.x*r,(.34+.71*abs(axis.y))*r+.039,-.031-.18*r*aux.y);
        axis=normalize(-vec2f(axis.x,.38+abs(axis.y)));
        radius*=.21*(1.-.43*u);
    }else{
        let z=min(1.5,1.68*smoothstep(.14,.79,start));
        radius*=.83;
        let rim=.073*(1.-.91*smoothstep(1.32,1.52,z));
        let dist=pow(u,.85)*(.039+.36*seed.y*seed.y);
        let side=select(-1.,1.,seed.z>.5);
        p=vec3f(side*rim+side*dist*(.35+.77*aux.z),z+dist*(cos(a)*1.05+.39)-.16*u*u,.034*sin(a)-.015-.23*dist);
        axis=normalize(vec2f(side*.61,cos(a)+.17-u*.62));
    }
    let len=radius*(1.1+step(.67,aux.z)*select(4.6,13.,recall)*(.23+.77*u));
    let shift=(axis*q.y*len+vec2f(-axis.y,axis.x)*q.x*radius)*step(.0001,life)*1.78;
    return p+vec3f(shift,0.);
}`;
var debris2 = `fn ejectVertex(seed:vec3f, uv:vec2f, aux:vec4f, ctl:vec4f, chart:bool)->vec3f {
    let h=fract(seed+ctl.w*vec3f(.31,.47,.71));
    let direction=select(1.,-1.,h.x<.5);
    let kind=aux.w;
    let z=h.y*h.y*31.;
    let age=ctl.y-z*.008-.087*aux.y+.089;
    let span=select(select(.19+.42*aux.x,.52+.46*aux.x,kind<1.5),.77+.44*h.z,kind<.5);
    let u=saturate(age/span);
    let alive=smoothstep(0.,.061,u)*(1.-smoothstep(.47,1.,u));
    if(chart){return vec3f(aux.z,alive,kind);}
    let speed=select(select(13.+41.*aux.z,3.+19.*aux.z,kind<1.5),5.+10.*aux.z,kind<.5);
    let rise=select(select(1.5+36.*h.z*h.z,5.+22.*h.z,kind<1.5),3.2+6.3*aux.x,kind<.5);
    let clock=max(0.,age);
    let v=vec3f(direction*speed,rise,(h.x*2.-1.)*6.+3.7);
    var c=vec3f(direction*(.31+.75*aux.y),.13,z)+v*(clock*(1.-.32*u));
    if(kind>.5){c.y-=clock*clock*11.;}
    let width=select(select(.011+.041*h.y,.035+.42*aux.y*aux.y*aux.y,kind<1.5),(1.8+2.5*u)*(.49+.82*aux.y),kind<.5);
    let len=select(width,width*(1.42+12.1*aux.x)*(1.-.57*u),kind>1.5);
    let angle=select(aux.x*31.+clock*direction*select(8.6,1.1,kind<.5),atan2(v.y-18.*clock,v.x)-1.570796,kind>1.5);
    let sn=sin(angle);
    let cs=cos(angle);
    let q=(uv*2.-1.)*vec2f(width,len);
    return c+vec3f(vec2f(q.x*cs-q.y*sn,q.y*cs+q.x*sn)*step(.001,alive),0.);
}`;
var plow = `fn plowVertex(seed:vec3f, uv:vec2f, aux:vec4f, ctl:vec4f, chart:bool)->vec3f {
    let z=1.7+seed.y*seed.y*157.;
    let side=select(1.,-1.,seed.x<.5);
    let birth=.684*(sqrt(2401.+388.*max(0.,z-5.))-49.)/194.;
    let age=max(0.,ctl.y-birth-aux.x*.075);
    let rock=aux.w<1.5;
    let span=select(.22+.38*aux.y,.36+.56*aux.y,rock);
    let u=saturate(age/span);
    let life=smoothstep(0.,.055,u)*(1.-smoothstep(.46,1.,u))*step(z,ctl.w);
    if(chart){return vec3f(aux.y,life,select(2.,1.,rock));}
    let size=select(.016+.029*aux.z,.077+.32*aux.z*aux.z,rock)*(1.+z*.022);
    let c=vec3f(side*(.26+u*(1.47+9.3*seed.z)),.17+select(1.,1.56,rock)*(.63+aux.x*3.46)*4.*u*(1.-u),z+(2.7+5.*aux.y)*u);
    let angle=select(atan2(2.6-5.2*u,side*(.43+seed.z))-1.570796,seed.z*26.+side*u*10.,rock);
    let sn=sin(angle);
    let cs=cos(angle);
    let q=(uv*2.-1.)*size*vec2f(1.,select(6.1,.79,rock));
    return c+vec3f(vec2f(q.x*cs-q.y*sn,q.y*cs+q.x*sn)*step(.001,life),0.);
}`;
var ash2 = `fn ashVertex(seed:vec3f, uv:vec2f, aux:vec4f, ctl:vec4f, chart:bool, foot:f32, right:vec3f, up:vec3f)->vec3f {
    let u=saturate((ctl.y-aux.y)/aux.z);
    let side=sign(seed.x);
    let scale=aux.x;
    let drift=1.-exp2(-4.8*u);
    let radius=scale*(.72+2.01*drift+1.23*u)*(.64+.57*aux.w);
    if (chart) {return vec3f(seed.x,u,radius);}
    let x=side*scale*(.42+(.96+4.14*seed.y)*drift+.31*sin(6.*u+aux.w*5.));
    let h=scale*(.18+(.68+3.92*seed.z)*(.44*drift+.91*u));
    let center=vec3f(x,h,foot+scale*(.7+aux.w)*u);
    let q=(uv*2.-1.)*radius*vec2f(1.13,.81+.31*seed.z)*step(.0001,u)*step(u,.9999);
    return center+right*q.x+up*q.y;
}`;
var trench = `fn trenchVertex(point:vec3f, tag:vec4f, pivot:vec4f, ctl:vec4f, chart:bool)->vec3f {
    var heat=tag.x;
    let seed=tag.y;
    let kind=tag.z;
    var p=point;
    if (kind>.5) {
        let z=pivot.y;
        let t=ctl.y-ctl.w-.42*(1.-exp(-z/110.))-fract(seed*13.7)*.12;
        var at=vec3f(pivot.x,0.,z);
        var born=step(0.,t);
        if (kind<1.5) {
            let flight=max(pivot.w,.05);
            let f=saturate(t/flight);
            let a=fract(seed*37.61);
            let b=fract(seed*17.9);
            let turn=(1.-f)*(1.-f)*(4.+9.*b)*select(-1.,1.,a>.5);
            let sn=sin(turn);
            let cs=cos(turn);
            p=vec3f(cs*p.x-sn*p.y,sn*p.x+cs*p.y,p.z);
            let high=(1.2+5.5*a)*(1.+z*.01);
            at+=vec3f(pivot.z*f,high*4.*f*(1.-f),(b-.5)*3.*f);
            born*=1.-smoothstep(flight+.42,flight+1.22+.29*a,t);
            heat*=1.-.8*f;
        } else {
            let f=1.-pow(1.-saturate(t/.16),2.);
            let s=.6+.4*f;
            p=vec3f(p.x*s,p.y*f*mix(.51,.91,fract(seed*8.91))-.077*f,p.z*s);
        }
        p=at+p*born;
    }
    if(chart){return vec3f(heat,seed,kind);}
    return p;
}`;
var motion = { shale: shale2, forge: forge2, debris: debris2, plow, ash: ash2, trench };

// gallery:surface.ts
var trench2 = `fn exTrench(local:vec3f, point:vec3f, toEye:vec3f, data:vec3f, ctl:vec4f, _Rock:texture_2d<f32>, samp:sampler)->vec4f {
    let world=point*vec3f(1.,1.,-1.);
    let age=ctl.y;
    let delay=age-ctl.w;
    var n=normalize(cross(dpdy(world),dpdx(world)));
    if(dot(n,toEye*vec3f(1.,1.,-1.))<0.){n=-n;}
    let uv=vec2f(world.x+world.z,world.y*1.3+(world.x-world.z)*.7);
    let rock=textureSample(_Rock,samp,uv*.17);
    let grain=textureSample(_Rock,samp,uv*vec2f(.071,.43)+.31);
    let depth=saturate((ctl.x-world.y)/3.);
    let strata=.75+.25*step(.5,fract(world.y*1.7+grain.r*.6));
    let stone=vec3f(.10,.105,.12)*(.45+1.3*rock.rgb)*strata*(1.-.75*depth);
    let lit=.30+.45*saturate(n.y)+.9*saturate(dot(n,normalize(vec3f(-.51,.7,.49))));
    var c=stone*lit*vec3f(1.39,1.34,1.28);
    let cool=.55+.45*exp(-max(delay,0.)*.55);
    let early=saturate(1.-delay*.6);
    let vein=1.-smoothstep(.02,.1,abs(rock.a*.6+grain.a*.4-.5));
    var h=data.x*cool*(.7+.5*vein)+data.x*early*.6;
    h*=.9+.1*sin(age*4.+world.z*.6+data.y*6.);
    let ember=vec3f(.55,.04,.02);
    let warm=vec3f(2.4,.55,.06);
    let hot=vec3f(3.4,2.3,.9);
    let fire=select(mix(ember+warm*.6,hot,saturate((h-.5)*2.)),ember*smoothstep(.14,.5,h)+warm*smoothstep(.3,.5,h)*.6,h<.5);
    let bounce=depth*depth*cool*(1.-data.x)*(.3+.7*saturate(-n.y*.5+.5));
    c+=fire+warm*bounce*.18;
    let before=1.-smoothstep(-.02,.168,delay);
    let facing=saturate(.49+.42*dot(n,vec3f(.74,.07,.63)));
    let hotKeel=smoothstep(.62,.93,data.x);
    let band=smoothstep(.38,.59,data.x);
    let curl=.72+.28*sin(local.z*1.63+grain.g*17.-age*12.);
    var glass=stone*(.52+facing)+vec3f(.041,.0007,.018)*strata;
    glass+=vec3f(1.32,.011,.039)*band*curl*(.82+.53*vein);
    glass+=vec3f(4.8,.73,.21)*hotKeel*(.9+.3*curl);
    glass+=vec3f(.46,.001,.03)*step(.45,rock.a)*vein*facing;
    let along=local.z*ctl.z;
    let w=abs(local.x)/max(.18,1.5+.009*local.z);
    let grain2=textureSample(_Rock,samp,uv*.74);
    let fault=abs(.41*grain2.a+.32*rock.a+.27*grain.a-.496);
    let edgeHot=exp2(-abs(w-.96-.064*(grain.a-.5))*8.);
    let ripple=.71+.29*sin(along*1.35-age*18.+4.3*grain2.a);
    let erupt=exp2(-1.72*max(0.,delay));
    let crest=smoothstep(.0,.17,delay)*erupt;
    let flow=exp2(-fault*26.)*(.45+.72*ripple);
    let wall=1.-smoothstep(.3,1.52,w);
    var basalt=mix(vec3f(.019,.009,.014),vec3f(.146,.084,.062),saturate(.21*grain.g+.87*rock.r+.48*grain2.a));
    basalt*=lit*(.42+.68*strata)*(.51+.49*(1.-depth));
    let magma=vec3f(2.32,.118,.013)*(flow+.33)*(.82*wall+.77*edgeHot);
    let whiteHot=vec3f(5.7,2.31,.77)*smoothstep(.47,.96,data.x)*(.67+.48*ripple);
    let rimHeat=vec3f(1.98,.165,.029)*edgeHot*(.44+.69*flow);
    var cutRock=basalt+(magma+whiteHot+rimHeat)*(.047+.93*erupt+1.18*crest);
    cutRock+=vec3f(.76,.063,.009)*wall*flow*(.104+.53*erupt);
    let shallow=glass*.54+vec3f(2.43,.052,.013)*wall*(.55+.51*ripple)+whiteHot*1.74+rimHeat;
    c=mix(mix(c*.68+basalt*.47,cutRock,1.-step(.5,data.z)),shallow,before);
    return vec4f(c,1.);
}`;
var cameraPass = `fn exPrint(uv:vec2f,ctl:vec4f,optics:vec4f,scene:texture_2d<f32>,samp:sampler)->vec4f {
    let size=vec2f(textureDimensions(scene));
    let noise=fract(52.9829189*fract(dot(floor(uv*size),vec2f(.06711056,.00583715))));
    var source=textureSampleLevel(scene,samp,uv,0.).rgb;
    if(optics.z>.00001) {
        let ray=uv-optics.xy;
        let s=optics.z*saturate(length(ray)/.4);
        let base=uv+ray*(s*(-.2+.1*noise));
        let ext=base+ray*s*.12;
        let fringe=(uv-.5)*(s*.05);
        source.r=exBlur(scene,samp,base,ext).r;
        source.g=exBlur(scene,samp,base+fringe,ext+fringe).g;
        source.b=exBlur(scene,samp,base+fringe*2.,ext+fringe*2.).b;
    }
    if(abs(ctl.z)+ctl.w<=.001){return vec4f(source,1.);}
    let delta=uv-ctl.xy;
    let q=delta*vec2f(size.x/size.y,1.);
    let r=length(q);
    let pull=ctl.w;
    let edge=smoothstep(.068,.44,r);
    let span=(.045+.24*edge)*pull;
    var dragged=source*2.;
    for(var j=0;j<7;j++){
        let u=(f32(j)+.15+.68*noise)/7.;
        dragged+=textureSampleLevel(scene,samp,uv-delta*span*u,0.).rgb*(1.-.56*u);
    }
    var c=mix(source,dragged/7.04,saturate(1.04*edge*pull));
    let y=max(0.,dot(c,vec3f(.2126,.7152,.0722)));
    let hot=max(c.r,max(c.g,c.b));
    let light=.67*y+.33*hot;
    let a=atan2(q.y,q.x+1.e-6)*.159154943+.5;
    let ray=a*197.;
    let cell=floor(ray);
    var seeds=fract(vec2f(cell,cell+31.)*vec2f(.1031,.13787));
    seeds=fract((seeds+dot(seeds,seeds.yx+19.19))*seeds.yx*83.7);
    let root=.119+.36*seeds.x+.13*(1.-pull);
    let blade=smoothstep(root,root+.24,r);
    let width=(.021+.158*seeds.y*seeds.y)*blade;
    let aa=clamp(31.4/(size.y*max(r,.04)),.006,.19);
    var nib=(1.-smoothstep(width-aa,width+aa,abs(fract(ray)-.5)))*blade;
    nib*=smoothstep(.18,.53,seeds.y)*(.57+.43*noise);
    let grain=(noise-.5)*.051;
    let key=smoothstep(.12,.31,light+grain);
    let hi=smoothstep(.57,1.32,light);
    var grey=.007+.061*smoothstep(.034,.124,light)+.78*key+1.32*hi;
    grey+=min(1.2,.20*max(0.,light-1.));
    let paper=1.18-.21*smoothstep(.02,.12,light)-.92*smoothstep(.14,.34,light+grain);
    // Compensate for the stage's highlight roll-off on the inverted drawing.
    let plate=.003+1.42*pow(saturate((paper-.05)/1.13),2.73);
    let negative=step(ctl.z,0.);
    let amount=saturate(abs(ctl.z));
    let stock=plate*(.875+.125*smoothstep(.39,.8,amount));
    let printed=mix(vec3f(1.,1.,.97)*grey,vec3f(1.02,.975,.925)*stock,negative);
    c=mix(c,printed,amount);
    return vec4f(mix(c,vec3f(mix(1.42,.003,negative)),nib*pull*(.29+.63*amount)),1.);
}
fn exBlur(scene:texture_2d<f32>,samp:sampler,base:vec2f,ext:vec2f)->vec3f {
    return (textureSampleLevel(scene,samp,base,0.).rgb+3.*textureSampleLevel(scene,samp,ext,0.).rgb)*.25;
}`;

// gallery:lighting.ts
import * as T2 from "three/webgpu";
import { cameraPosition, normalWorld, positionWorld, texture, vec3, wgslFn } from "three/tsl";
var radiance = wgslFn(`fn exRadiance(value:vec4f)->vec4f {
    let red=max(value.r,0.);
    let weight=1.-smoothstep(.53,.94,value.g/max(red,.001));
    let accent=weight*red;
    let reflected=min(1.65,accent)*smoothstep(.018,.21,red);
    let curve=.262-.149*smoothstep(.13,.75,red)+.143*smoothstep(1.65,3.,red);
    return value+vec4f(-accent*curve,reflected*.047,reflected*.033,0.);
}`);
var spill = wgslFn(`fn exBounce(plate:vec3f,base:vec3f,p:vec3f,n:vec3f,view:vec3f,lamps:mat4x4f,tints:mat4x4f)->vec3f {
    var c=plate;
    let eye=normalize(view);
    let grazing=pow(1.-saturate(dot(n,eye)),4.);
    for(var j=0;j<4;j++){
        let dp=lamps[j].xyz-p;
        let d2=max(dot(dp,dp),.038);
        let l=dp*inverseSqrt(d2);
        let mask=saturate(1.-d2*lamps[j].w);
        let power=mask*mask/max(.17,d2);
        let nl=saturate(dot(l,n));
        let ndh=saturate(dot(n,normalize(eye+l)));
        let shine=pow(ndh,72.)*.21+pow(ndh,9.)*.026;
        let face=(base*.52+.014)*nl+shine*(.37+.63*nl);
        let back=.009*(.5+.5*dot(l,n))+.024*grazing;
        c+=tints[j].rgb*vec3f(.94,.68,.55)*(face+back)*power;
    }
    return c;
}`);
function illuminate(h) {
  const hero = h.scene.getObjectByName("Nyx");
  if (!(hero instanceof T2.SkinnedMesh) || !(hero.material instanceof T2.MeshBasicNodeMaterial)) return () => {
  };
  const original = hero.material;
  if (!original.colorNode) return () => {
  };
  const lit = original.clone();
  const base = original.map ? texture(original.map).rgb : vec3(0.055);
  lit.colorNode = spill(
    original.colorNode,
    base,
    positionWorld,
    normalWorld,
    cameraPosition.sub(positionWorld),
    h.state.lamps,
    h.state.colors
  );
  hero.material = lit;
  return () => {
    if (hero.material === lit) hero.material = original;
    lit.dispose();
  };
}

// gallery:pressure.ts
import * as T4 from "three/webgpu";
import { attribute, float, screenUV, uniform, uv, wgslFn as wgslFn2 } from "three/tsl";

// gallery:cast.ts
import * as T3 from "three/webgpu";
var clamp = T3.MathUtils.clamp;
var lerp = T3.MathUtils.lerp;
var rad = Math.PI / 180;
var swing = 4.54;
function smooth(a, b, t) {
  const u = clamp((t - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}
function bell(t, c, w) {
  const u = (t - c) / w;
  return Math.exp(-u * u);
}
function shifted(p, v, d) {
  return p.clone().addScaledVector(v, d);
}
function grip(sample) {
  const { bones, marks } = sample;
  if (marks.grip) return marks.grip;
  if (bones.RightHand && bones.RightForeArm) {
    return shifted(bones.RightHand, bones.RightHand.clone().sub(bones.RightForeArm).normalize(), 0.059);
  }
  return bones.RightHand ?? shifted(sample.hero, up, 1.2);
}
function castBasis(h) {
  const seed = h.at(0.35);
  const front2 = (seed.marks.front ?? seed.forward).clone().setY(0).normalize();
  const frame = basis(front2);
  const side = frame[0];
  const base = seed.marks.base ?? seed.hero.clone().setY(0);
  const start = shifted(base, front2, 1.2);
  const V = (x, y, z) => new T3.Vector3(0, y, 0).addScaledVector(side, x).addScaledVector(front2, z);
  const B = (x, y, z) => V(x, y, z).add(base);
  const colossus = h.at(6.5).marks.colossus;
  const extent = h.at(6.5).marks.extent;
  const length = extent?.x || 620;
  const height = extent?.y ?? 0;
  const clockShift = (seed.marks.clock?.x ?? seed.t) - seed.t;
  const sample = (t) => h.at(Math.max(0, t - clockShift));
  const clock = (f) => {
    const tick = f.marks.clock?.x;
    return tick !== void 0 && tick < 9.36 && f.t < 9.36 - clockShift ? tick : f.t + clockShift;
  };
  return { V, B, frame, front: front2, side, base, start, length, height, colossus, sample, clock };
}
function swordBasis(t, c) {
  const theta = rad * (t < 3.7 ? 0 : t < 4.32 ? -7 * smooth(3.7, 4.32, t) : t < swing ? lerp(-7, -35, smooth(4.32, swing, t)) : t < hit ? lerp(-35, 125, ((t - swing) / (hit - swing)) ** 1.7) : lerp(125, 150, smooth(7.86, 8.72, t)));
  const dir = c.V(0, Math.cos(theta), Math.sin(theta));
  const normal = c.V(0, -Math.sin(theta), Math.cos(theta));
  const turn = rad * lerp(-31 * (1 - smooth(1.43, 1.87, t)), 90, smooth(3.7, 4.4, t));
  const z = normal.multiplyScalar(Math.cos(turn)).addScaledVector(c.side, Math.sin(turn));
  return basis(z, dir);
}
function shot(t, f, c) {
  const s = (a, b) => smooth(a, b, t);
  const pulse = (center, w) => bell(t, center, w);
  const pull = s(1.43, 1.87), lock = s(3.53, 4.32);
  const dist = 3.02 + 14.79 * pull + 2.1 * s(1.9, 3.48) - 13.31 * lock;
  let fov = 43 + 9 * pull - 5 * lock + 3.6 * pulse(1.8, 0.102) + 2.8 * pulse(2.84, 0.09);
  const axis = shifted(c.front, c.side, -0.76 * (1 - pull)).normalize();
  const g = grip(f);
  const focus = shifted(f.hero, up, 0.48).lerp(g, s(0.11, 0.56) * (1 - lock));
  const pos = shifted(focus, axis, -dist).addScaledVector(up, lerp(0.24, -0.64, pull));
  pos.y = Math.max(pos.y, c.base.y + 0.38);
  const offset = lerp(0.19 + 0.22 * s(0.15, 0.74), 0.658, pull) - 0.385 * lock;
  const elevation = Math.atan2(focus.y - pos.y, dist) + Math.atan(offset * Math.tan(0.5 * fov * rad));
  const view = shifted(axis, up, Math.tan(elevation)).normalize();
  const down = s(4.44, 4.88), travel = s(hit, 5.56);
  const kick = pulse(hit + 0.07, 0.12) + 1.12 * pulse(eruption + 0.12, 0.149);
  const chase = c.V(2.1 + 0.78 * travel, 2.52 + 3.53 * travel, -9.8 - 3.6 * travel - 1.56 * kick).add(f.hero);
  const toward = c.V(0, 2.62 + 3.3 * travel, 14 + 40 * travel).add(f.hero);
  pos.lerp(chase, down);
  const delta = toward.sub(chase).normalize();
  const angle = view.angleTo(delta);
  if (angle > 1e-6) {
    view.multiplyScalar(Math.sin((1 - down) * angle)).addScaledVector(delta, Math.sin(down * angle)).normalize();
  }
  fov = lerp(fov, 56 + 6 * kick + 2 * travel - 6.7 * (s(5.62, 6.64) - s(6.64, 6.84)), down);
  fov += -3.3 * pulse(3.843, 0.123) + 4.3 * pulse(4.065, 0.097) - 3.8 * pulse(4.521, 0.117) + 3.4 * pulse(hit + 0.042, 0.076) - 2.8 * pulse(eruption - 0.118, 0.128) + 3.1 * pulse(eruption + 0.07, 0.091);
  if (t >= 7.25 && f.marks.view) pos.copy(f.marks.view);
  const size = Math.max(1, 2 * g.clone().sub(pos).dot(view) * Math.tan(0.5 * fov * rad));
  return { pos, view, face: basis(view), size, fov };
}

// gallery:pressure.ts
var current = wgslFn2(`fn exAir(uv:vec2f,depth:f32,actor:vec4f,aspect:f32,ripple:vec4f,width:f32,time:f32,
        p0:mat4x4f,p1:mat4x4f,p2:mat4x4f,d0:mat4x4f,d1:mat4x4f,d2:mat4x4f)->vec2f {
    let ratio=vec2f(aspect,1.);
    var warped=uv;
    if(ripple.w>0.){
        let d=(uv-ripple.xy)*ratio;
        let r=length(d)+1.e-5;
        let x=(r-ripple.z)/max(width,1.e-4);
        warped-=d/r/ratio*(x*exp(-x*x)*2.33*ripple.w);
    }
    if(actor.w<0.&&ripple.w<=.004){return warped;}
    let centers=array(p0,p1,p2);
    let waves=array(d0,d1,d2);
    let scale=ratio;
    let p=uv*scale;
    var offset=vec2f(0.);
    for(var i=0;i<9;i++){
        let s=centers[i/4][i%4];
        if(s.w<=0.){continue;}
        let v=(p-s.xy)/max(.002,s.z);
        let rr=dot(v,v);
        if(rr>=1.){continue;}
        let d=waves[i/4][i%4];
        let exposed=smoothstep(d.x-.54,d.x+.23,depth);
        let radial=sqrt(max(.0000001,rr));
        let n=v/radial;
        let clock=d.y;
        let swirl=sin(6.4*v.x+3.6*v.y+clock*1.3)*cos(5.8*v.y-2.2*v.x+clock*.87);
        let wave=radial-d.z+.082*swirl;
        let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*(wave-.225)*(wave-.225));
        let heat=sin(17.*v.y+clock*1.84+swirl*2.)*.38+.62*swirl;
        let gate=smoothstep(.083,d.z*.71,radial)*(1.-smoothstep(.78,1.,radial));
        offset+=(n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*s.w;
    }
    if(ripple.w>.004&&ripple.z>.02){
        let delta=p-ripple.xy*scale;
        let distance=length(delta);
        let radius=distance/ripple.z;
        if(radius<1.1&&radius>.21){
            let n=delta/max(.0001,distance);
            let phase=17.*time;
            let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
            let rim=(radius-.78+.057*curl)*6.;
            let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
            offset+=(n*rim+vec2f(n.y,-n.x)*curl*.33)*exp2(-rim*rim)*fade*.0165;
        }
    }
    let edge=min(uv,1.-uv)*scale;
    var gain=smoothstep(.001,.036,min(edge.x,edge.y));
    if(actor.w>0.){
        let radius=vec2f(1.,.49)/max(.005,actor.z);
        let nearActor=(p-actor.xy)*radius;
        gain*=smoothstep(.61,1.26,min(length(nearActor),length(nearActor+offset*radius)));
    }
    return warped+offset/scale*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
}`);
var streak = wgslFn2(`fn exStrike(tc:vec2f,power:f32)->vec4f{
    let v=exp2(-tc.y*tc.y*9.)*saturate(1.-tc.x*tc.x);
    return vec4f(vec3f(1.,.6,.16)*(power*v),0.);
}`);
function hash(k) {
  let n = Math.imul(k, 747796405) + 2891336453;
  n = Math.imul(n ^ n >>> 16, 2246822519);
  return (n & 65535) / 65536;
}
var vectors = Array.from({ length: 9 * 14 }, (_, k) => {
  const j = k % 14, id = (1 + Math.floor(k / 14)) * 17 + j * 37;
  const h = hash(id), g = hash(id + 1), b = hash(id + 2);
  const a = j * 2.4 + g * 0.71;
  const axis = new T4.Vector3(Math.cos(a), 1.25 + 2 * g, -Math.sin(a)).normalize();
  return { axis, h, g, b };
});
var matrices = () => Array.from({ length: 3 }, () => uniform(new T4.Matrix4()));
var Air = class {
  mesh;
  centers = matrices();
  waves = matrices();
  cover = uniform(new T4.Vector4());
  aspect = uniform(1);
  ripple = uniform(new T4.Vector4());
  width = uniform(1);
  time = uniform(0);
  pos = new T4.BufferAttribute(new Float32Array(9 * 14 * 4 * 3), 3).setUsage(T4.DynamicDrawUsage);
  fire = new T4.BufferAttribute(new Float32Array(9 * 14 * 4), 1).setUsage(T4.DynamicDrawUsage);
  constructor(material) {
    const geo = new T4.BufferGeometry();
    const coord = [], idx = [];
    for (let i = 0; i < vectors.length; i++) {
      const k = i * 4;
      coord.push(-1, -1, 1, -1, 1, 1, -1, 1);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    geo.setIndex(idx);
    geo.setAttribute("position", this.pos);
    geo.setAttribute("uv", new T4.Float32BufferAttribute(coord, 2));
    geo.setAttribute("power", this.fire);
    material.fragmentNode = streak(uv(), attribute("power", "float"));
    material.name = "EX pressure front";
    this.mesh = new T4.Mesh(geo, material);
    this.mesh.layers.set(2);
    this.mesh.renderOrder = 7;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  warp(depth) {
    return current(
      screenUV,
      depth ?? float(1e5),
      this.cover,
      this.aspect,
      this.ripple,
      this.width,
      this.time,
      ...this.centers,
      ...this.waves
    );
  }
  update(t, f, c) {
    const cam = f.camera;
    const focal = 0.5 / Math.tan(cam.fov * Math.PI / 360);
    this.aspect.value = cam.aspect;
    this.cover.value.set(0, 0, 0, -1);
    for (const u of this.centers) u.value.elements.fill(0);
    this.mesh.visible = false;
    const ring = this.ripple.value;
    ring.w = 0;
    const first = t < eruption;
    this.time.value = f.marks.game?.x ?? t;
    const age = 2 * (t - (first ? hit : eruption) + 1 / 60);
    const elapsed = first ? age : age + 0.04 * smooth(0.1, 0.207, age);
    if (elapsed >= 1 / 30 && elapsed < 0.45) {
      const center = c.B(0, 0, first ? 2 : 14);
      const z = -center.clone().applyMatrix4(cam.matrixWorldInverse).z;
      if (z > 0.3) {
        const fall = (1 - elapsed / 0.45) ** 2;
        const extent = Math.min(1.6, (first ? 16 : 36) * focal / z);
        center.project(cam);
        ring.set(
          0.5 + 0.5 * center.x,
          0.5 - 0.5 * center.y,
          extent * (1 - fall),
          (first ? 0.087 : 0.1) * fall
        );
        this.width.value = Math.max(extent * 0.16, 0.012);
      }
    }
    if (t < burstTime(16) || t > 7.75) return ring.w > 0;
    let visible = false, n = 0;
    const p = new T4.Vector3(), view = new T4.Vector3(), origin = new T4.Vector3();
    const a = new T4.Vector3(), b = new T4.Vector3(), offset = new T4.Vector3();
    for (let i = 0; i < stations.length; i++) {
      const z = stations[i];
      const age2 = t - Math.ceil(60 * burstTime(z)) / 60;
      const u = age2 / 0.54;
      if (u < 0 || u >= 1) continue;
      const center = c.B(0, 0.55, z);
      const eye = -p.copy(center).applyMatrix4(cam.matrixWorldInverse).z;
      const r = Math.min(21, 6 + 0.054 * z);
      const distance = view.subVectors(cam.position, center).length();
      if (distance < 0.68 || eye < -r) continue;
      view.divideScalar(distance);
      const phase = Math.min(1, 1.16 * u);
      const rise = phase * (2 - phase), power = 7.4 * (1 - phase * phase);
      const span = (0.23 + rise) * r * 1.58;
      if (eye >= 0.65 && power >= 0.08) {
        const radius = Math.min(0.38, span * focal / eye);
        p.copy(center).project(cam);
        const x = (p.x * 0.5 + 0.5) * cam.aspect, y = 0.5 - 0.5 * p.y;
        if (radius >= 4e-3 && x > -radius && x < cam.aspect + radius && y > -radius && y < 1 + radius) {
          const strength = Math.min(0.024, 1.96 * power / 1080, 0.29 * radius) * Math.min(1, (eye - 0.65) / 1.65);
          const j = i % 4 * 4;
          const pos = this.centers[i >> 2].value.elements, params = this.waves[i >> 2].value.elements;
          pos[j] = x;
          pos[j + 1] = y;
          pos[j + 2] = radius;
          pos[j + 3] = strength;
          params[j] = eye - span * 0.72;
          params[j + 1] = age2 * 22 + (i + 1) * 17;
          params[j + 2] = 0.48 + 0.18 * phase;
          visible = true;
        }
      }
      origin.copy(center).addScaledVector(view, Math.min(0.23, distance * 0.016));
      const fade = (1 - u) * (1 - u);
      for (let j = 0; j < 14; j++) {
        const { axis, h, g, b: seed } = vectors[i * 14 + j];
        const extent = r * (0.26 + 0.83 * seed);
        const length = 0.17 * extent * (1 - 0.72 * u);
        a.copy(origin).addScaledVector(axis, extent * u * (1.68 - 0.68 * u));
        a.y -= u * u * 0.41;
        b.copy(a).addScaledVector(axis, length);
        offset.crossVectors(view, axis).normalize().multiplyScalar(0.042 + 0.055 * h);
        const energy = (1.1 + g * 5.3) * fade * 1.15;
        for (let k = 0; k < 4; k++) {
          const p2 = k === 1 || k === 2 ? b : a;
          const sign = k < 2 ? -1 : 1;
          this.pos.setXYZ(n, p2.x + sign * offset.x, p2.y + sign * offset.y, p2.z + sign * offset.z);
          this.fire.setX(n++, energy);
        }
      }
    }
    this.mesh.visible = n > 0;
    this.mesh.geometry.setDrawRange(0, n * 1.5);
    this.pos.needsUpdate = this.fire.needsUpdate = true;
    if (visible) {
      p.copy(f.hero);
      p.y += 0.74;
      const z = -a.copy(p).applyMatrix4(cam.matrixWorldInverse).z;
      p.project(cam);
      if (z > 0.25)
        this.cover.value.set(
          (p.x * 0.5 + 0.5) * cam.aspect,
          0.5 - 0.5 * p.y,
          Math.min(0.226, 0.57 * focal / z),
          z
        );
      else this.cover.value.set(0, 0, 0, 0);
    }
    return visible || ring.w > 0;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
};

// gallery:sheets.ts
var up = new T5.Vector3(0, 1, 0);
function basis(forward, vertical = up) {
  const z = forward.clone().normalize();
  const x = new T5.Vector3().crossVectors(z, vertical);
  if (x.lengthSq() < 1e-9) x.set(1, 0, 0);
  x.normalize();
  const y = new T5.Vector3().crossVectors(x, z).normalize();
  return [x, y, z];
}
function rawMaterial(opaque = false) {
  const m = new T5.NodeMaterial();
  m.side = T5.DoubleSide;
  m.forceSinglePass = true;
  m.depthWrite = opaque;
  m.transparent = !opaque;
  m.fog = false;
  if (!opaque) {
    m.blending = T5.CustomBlending;
    m.blendSrc = T5.OneFactor;
    m.blendDst = T5.OneMinusSrcAlphaFactor;
    m.blendEquation = T5.AddEquation;
  }
  return m;
}
function native(code, params) {
  return wgslFn3(code)(...params);
}
var Sheet = class {
  air;
  mesh;
  ctl = uniform2(new T5.Vector4());
  localEye = uniform2(new T5.Vector3());
  right = uniform2(new T5.Vector3(1, 0, 0));
  up = uniform2(new T5.Vector3(0, 1, 0));
  optics = uniform2(new T5.Vector4());
  aux = uniform2(new T5.Vector3());
  constructor(name, geo, order, mode, vertex, atlas, depth, frame) {
    const opaque = mode === "trench";
    const material = rawMaterial(opaque);
    material.name = "EX " + name;
    this.mesh = new T5.Mesh(geo, material);
    this.mesh.name = material.name;
    this.mesh.renderOrder = order;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    let chart = positionGeometry;
    if (vertex) {
      const deform = wgslFn3(motion[vertex]);
      const args = vertex === "trench" ? [positionGeometry, attribute2("tag", "vec4"), attribute2("pivot", "vec4"), this.ctl] : [attribute2("seed", "vec3"), uv2(), attribute2("aux", "vec4"), this.ctl];
      const extras = vertex === "ash" ? [attribute2("foot", "float"), this.right, this.up] : [];
      material.positionNode = deform(...args, bool(false), ...extras);
      chart = varying(deform(...args, bool(true), ...extras));
    }
    if (mode === "trench") this.mesh.layers.set(2);
    if (mode === "cameraPass" || mode === "ink") {
      this.mesh.layers.set(2);
      material.vertexNode = vec4(uv2().mul(2).sub(1), 0, 1);
      material.depthTest = false;
    }
    if (mode === "cameraPass") {
      this.air = new Air(rawMaterial());
      material.fragmentNode = native(cameraPass, [
        this.air.warp(depth),
        this.ctl,
        this.optics,
        frame,
        frame
      ]);
    } else if (mode === "trench") {
      const rock = texture2(atlas.Rock);
      material.fragmentNode = native(trench2, [
        positionLocal,
        positionWorld2,
        cameraPosition2.sub(positionWorld2),
        chart,
        this.ctl,
        rock,
        rock
      ]);
    } else if (mode === "sword") {
      material.fragmentNode = native(programs.sword, [
        positionGeometry,
        normalGeometry,
        attribute2("inlay", "vec4"),
        this.localEye,
        frontFacing,
        this.ctl
      ]);
    } else {
      const program = programs[mode];
      const args = [uv2(), mode === "ink" ? this.aux : chart, this.ctl];
      if (mode === "debris" || mode === "ash") {
        const range = mode === "ash" ? max(0.55, chart.z.mul(0.52)) : float2(1.352);
        args.push(depth ? smoothstep(0, range, depth.add(positionView.z)) : float2(1));
      } else if (mode === "meridian") {
        material.depthTest = false;
        args.push(depth ?? float2(1e5), float2(1).div(positionView.z.negate()));
      }
      const names = textureNames.filter((k) => program.includes("_" + k + ":"));
      const maps = names.map((k) => texture2(atlas[k]));
      if (maps.length) args.push(...maps, maps[0]);
      material.fragmentNode = native(program, args);
    }
    if (mode !== "ink" && mode !== "cameraPass") material.fragmentNode = radiance(material.fragmentNode);
  }
  set(at, axes, scaleX, scaleY, scaleZ, mode, t, alpha, pulse = 1) {
    const mesh2 = this.mesh;
    mesh2.visible = alpha > 1e-3;
    if (!mesh2.visible) return;
    mesh2.matrix.makeBasis(...axes).scale(new T5.Vector3(scaleX, scaleY, scaleZ)).setPosition(at);
    mesh2.matrixWorldNeedsUpdate = true;
    this.ctl.value.set(mode, t, alpha, pulse);
  }
};
function stage(root, atlas, useDepth) {
  const all = [];
  const geometries = /* @__PURE__ */ new Set();
  const frame = new T5.ViewportTextureNode(screenUV2);
  const depthBuffer = new T5.ViewportDepthTextureNode(screenUV2, null, new T5.DepthTexture(1, 1));
  const targets = /* @__PURE__ */ new Set();
  for (const node of [frame, depthBuffer]) {
    const get = node.getTextureForReference.bind(node);
    targets.add(get());
    node.getTextureForReference = (reference) => {
      const buffer = get(reference);
      targets.add(buffer);
      return buffer;
    };
  }
  const readDepth = useDepth ? perspectiveDepthToViewZ(
    projectionDepth(depthBuffer, cameraNear, cameraFar),
    cameraNear,
    cameraFar
  ).negate() : null;
  function add(name, geo, order, mode, vertex) {
    const obj = new Sheet(name, geo, order, mode, vertex, atlas, readDepth, frame);
    root.add(obj.mesh);
    if (obj.air) root.add(obj.air.mesh);
    all.push(obj);
    geometries.add(geo);
    return obj;
  }
  return {
    add,
    depth: readDepth,
    hide() {
      for (const obj of all) obj.mesh.visible = false;
    },
    dispose() {
      for (const obj of all) {
        obj.air?.dispose();
        obj.mesh.removeFromParent();
        obj.mesh.material.dispose();
      }
      for (const geo of geometries) geo.dispose();
      for (const buffer of targets) buffer.dispose();
      targets.clear();
    }
  };
}

// gallery:accents.ts
import * as T6 from "three/webgpu";
var sparks = [22, 46, 80, 128, 196, 300];
var sparkTime = (i) => 191 / 30 + 0.049 * i;
function screen(p, camera) {
  const q = p.clone().project(camera);
  return q.set(0.5 + 0.5 * q.x, 0.5 - 0.5 * q.y, q.z);
}
function accents(t, f, c, face, cam, fov, ink2, points, filter, inkFlash) {
  const camera = f.camera;
  const s = (a, b) => smooth(a, b, t);
  const flash = 0.97 * s(24.5 / 30, 26.4 / 30) * (1 - s(31.05 / 30, 32.6 / 30)) + 0.84 * bell(t, 81.2 / 30, 0.067) + 0.48 * bell(t, 168.9 / 30, 0.048) + 0.47 * bell(t, hit - 7e-3, 0.032) + 0.78 * bell(t, 202.6 / 30, 0.057);
  if (flash > 1e-3) {
    const delta = grip(f).clone().sub(cam);
    const span = 2 * Math.max(0.01, delta.dot(face[2])) * Math.tan(fov * Math.PI / 360);
    const uv5 = ink2.aux.value;
    const artAspect = 4 / 3;
    if (f.source) uv5.set(0.5 + delta.dot(face[0]) / (span * artAspect), 0.5 + delta.dot(face[1]) / span, 0);
    else {
      uv5.copy(screen(grip(f), camera));
      uv5.y = 1 - uv5.y;
    }
    ink2.set(cam, face, 1, 1, 1, 10, t * 30, flash * inkFlash, artAspect);
  }
  const glint = new T6.Vector3();
  let total = 0;
  for (let i = 0; i < sparks.length; i++) {
    const z = sparks[i], dt = t - sparkTime(i);
    const intensity = smooth(-0.02, 0.013, dt) * (1 - smooth(0.073, 0.218, dt));
    if (intensity <= 0) continue;
    const d = (z + 12) * (0.36 + 0.165 * smooth(-0.01, 0.09, dt));
    const p = c.B((i % 2 === 0 ? 1 : -1) * (0.011 + 0.036 * i) * z, 1 + (0.018 + 0.048 * (i % 3)) * z, z);
    points[i].set(p, face, d, d, d, 12, t, intensity, i % 2);
    const weight = intensity / z;
    glint.addScaledVector(p, weight);
    total += weight;
  }
  let exposure = 0, pull = 0;
  const center = new T6.Vector3(0.5, 0.5, 0);
  if (t >= sparkTime(0) - 0.05 && t < eruption) {
    const frame = t * 30;
    const black = 0.86 * bell(frame, 192.55, 1.28) + 1.18 * bell(frame, 200.18, 1.48);
    const paper = 1.09 * bell(frame, 196.67, 1.17);
    const end = 1 - smooth(201.35, 202.94, frame);
    pull = smooth(190.25, 192.65, frame) * (0.45 + 0.22 * smooth(193, 198, frame) + 0.33 * bell(frame, 200.45, 1.91)) * end;
    exposure = clamp(black - paper, -1, 1) * end * inkFlash;
    const at = total > 1e-5 ? glint.multiplyScalar(1 / total) : c.B(0, 0, 60);
    center.copy(screen(at.lerp(c.B(0, 7, 135), 0.36), camera)).clampScalar(0.17, 0.83);
  }
  let strength = 0;
  const optics = filter.optics.value;
  optics.set(0.5, 0.5, 0, 0);
  for (const [when, power, span, z] of [
    [25 / 30, 0.042, 0.084, 0],
    [4.025, 0.036, 0.084, 0],
    [4.2, 0.018 * 0.5 / 0.62, 0.09, 0],
    [hit, 0.053, 0.082, 8],
    [eruption, 0.105, 0.16, 30]
  ]) {
    const dt = 2 * (t - when + 1 / 60);
    if (dt < 1 / 30 || dt > span) continue;
    const pulse = power * (1 - dt / span) ** 2;
    if (pulse <= strength) continue;
    strength = pulse;
    const p = screen(z > 0 ? c.B(0, 0, z) : grip(c.sample(when - 1 / 60)), camera).clampScalar(-0.5, 1.5);
    optics.set(p.x, p.y, strength, 0);
  }
  const air = filter.air?.update(t, f, c);
  if (air || Math.abs(exposure) + pull + strength > 1e-4) {
    filter.set(cam, face, 1, 1, 1, 0, 0, 1);
    filter.ctl.value.set(center.x, center.y, exposure, pull);
  }
}

// gallery:floor.ts
import * as T7 from "three/webgpu";
function cutFloor(h, c) {
  const floor = h.scene.children.find(
    (o) => o instanceof T7.Mesh && (o.userData.exFloor === true || o.material.name === "ArenaFloor" || o.geometry.attributes.position?.count === 179 * 179)
  );
  if (!floor) return { update(_open, _reach) {
  }, dispose() {
  } };
  const whole = floor.geometry;
  whole.computeBoundingBox();
  const b = whole.boundingBox;
  const outer = [
    new T7.Vector2(b.min.x, -b.max.z),
    new T7.Vector2(b.max.x, -b.max.z),
    new T7.Vector2(b.max.x, -b.min.z),
    new T7.Vector2(b.min.x, -b.min.z)
  ];
  const split = new T7.BufferGeometry();
  const p = new T7.BufferAttribute(new Float32Array(30), 3).setUsage(T7.DynamicDrawUsage);
  const uv5 = new T7.BufferAttribute(new Float32Array(20), 2).setUsage(T7.DynamicDrawUsage);
  const idx = new T7.BufferAttribute(new Uint16Array(30), 1).setUsage(T7.DynamicDrawUsage);
  split.setAttribute("position", p);
  split.setAttribute("uv", uv5);
  split.setAttribute("normal", new T7.Float32BufferAttribute(Array(10).fill([0, 1, 0]).flat(), 3));
  split.setAttribute("tangent", new T7.Float32BufferAttribute(Array(10).fill([1, 0, 0, 1]).flat(), 4));
  split.setIndex(idx);
  split.boundingBox = b.clone();
  split.boundingSphere = b.getBoundingSphere(new T7.Sphere());
  let lastOpen = 0, lastReach = 0;
  function restore() {
    if (floor.geometry === split) floor.geometry = whole;
  }
  function update(open, reach) {
    if (reach <= 0 || open <= 0) {
      restore();
      return;
    }
    if (open === lastOpen && reach === lastReach) {
      floor.geometry = split;
      return;
    }
    lastOpen = open;
    lastReach = reach;
    const hole = [];
    const tail = c.length - 45;
    for (const [z, sign] of [
      [0, 0],
      [7, -1],
      [tail, -1],
      [c.length, 0],
      [tail, 1],
      [7, 1]
    ]) {
      const pt = c.start.clone().addScaledVector(c.side, sign * open * halfWidth(c.length, z)).addScaledVector(c.front, reach * z / c.length);
      floor.worldToLocal(pt);
      hole.push(new T7.Vector2(pt.x, -pt.z));
    }
    const tau = 2 * Math.PI;
    const angle = (point) => {
      const dx = point.x - c.start.x, dz = -point.y - c.start.z;
      const x = c.side.x * dx + c.side.z * dz;
      const z = (c.front.x * dx + c.front.z * dz) * c.length / reach;
      return Math.atan2(z - c.length * 0.5, x);
    };
    const base = angle(outer[0]);
    const relative = (q) => (angle(q) - base + tau) % tau;
    const byAngle = (a, b2) => relative(a) - relative(b2);
    const ring = outer.slice().sort(byAngle);
    hole.sort(byAngle);
    const verts = ring.concat(hole);
    for (let k = 0; k < verts.length; k++) {
      const q = verts[k];
      p.setXYZ(k, q.x, b.max.y, -q.y);
      uv5.setXY(k, (q.x - b.min.x) / (b.max.x - b.min.x), (q.y + b.max.z) / (b.max.z - b.min.z));
    }
    let count = 0;
    function face(i2, j2, k) {
      const a = verts[i2], b2 = verts[j2], c2 = verts[k];
      const y = (b2.x - a.x) * (c2.y - a.y) - (b2.y - a.y) * (c2.x - a.x);
      if (Math.abs(y) < 1e-5) return;
      idx.setXYZ(count, i2, y > 0 ? j2 : k, y > 0 ? k : j2);
      count += 3;
    }
    let i = 0, j = 0;
    while (i < 4 || j < 6) {
      const a = i + 1 < 4 ? relative(ring[i + 1]) : tau + (i === 3 ? 0 : 1);
      const b2 = j + 1 < 6 ? relative(hole[j + 1]) : tau + (j === 5 ? relative(hole[0]) : 9);
      if (i < 4 && (j >= 6 || a <= b2)) {
        face(i % 4, (i + 1) % 4, 4 + j % 6);
        i++;
      } else {
        face(i % 4, 4 + (j + 1) % 6, 4 + j % 6);
        j++;
      }
    }
    p.needsUpdate = uv5.needsUpdate = idx.needsUpdate = true;
    split.setDrawRange(0, count);
    floor.geometry = split;
  }
  return {
    update,
    dispose() {
      restore();
      split.dispose();
    }
  };
}

// gallery:cleave.ts
import * as T9 from "three/webgpu";
import {
  attribute as attribute3,
  cameraPosition as cameraPosition3,
  normalWorld as normalWorld2,
  positionWorld as positionWorld3,
  texture as texture3,
  uniform as uniform3,
  vec3 as vec32,
  wgslFn as wgslFn4
} from "three/tsl";

// gallery:stage/stone.ts
import * as T8 from "three/webgpu";
function prepareStone(geo, pieces) {
  if (geo.hasAttribute("stoneEdgeA")) return;
  const positions = geo.getAttribute("cutLocal").array;
  const normals = geo.getAttribute("cutNormal").array;
  const index = geo.getIndex().array;
  const data = new Float32Array(positions.length / 3 * 14);
  data.fill(1e3);
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 14) {
    for (let k = 0; k < 3; k++) {
      data[j + k] = positions[i + k];
      data[j + k + 3] = normals[i + k];
    }
  }
  const a = new T8.Vector3(), b = new T8.Vector3(), temp = new T8.Vector3();
  const origins = Array.from({ length: 8 }, () => new T8.Vector3());
  const axes = origins.map(() => new T8.Vector3());
  let lines = 0;
  function addLine(i, j) {
    if (lines === 8) return;
    const origin = origins[lines].fromArray(positions, i * 3);
    const axis = axes[lines].fromArray(positions, j * 3).sub(origin);
    if (axis.lengthSq() < 1e-6) return;
    axis.normalize();
    for (let k = 0; k < lines; k++) {
      if (temp.crossVectors(axis, axes[k]).lengthSq() < 4e-6 && temp.subVectors(origin, origins[k]).cross(axes[k]).lengthSq() < 1e-4)
        return;
    }
    lines++;
  }
  function write(i) {
    a.fromArray(positions, i * 3);
    for (let k = 0; k < lines; k++)
      data[i * 14 + 6 + k] = temp.subVectors(a, origins[k]).cross(axes[k]).length();
  }
  const points = /* @__PURE__ */ new Map();
  const borders = /* @__PURE__ */ new Map();
  const cut = geo.getAttribute("cutEdge");
  function point(i) {
    const h = positions[i * 3] + positions[i * 3 + 1] * Math.PI + positions[i * 3 + 2] * Math.SQRT2;
    const known = points.get(h);
    if (known !== void 0) return known;
    points.set(h, i);
    return i;
  }
  function altitude(offset) {
    const k = offset % 3;
    const t = offset - k;
    const i = index[offset], j = index[t + (k + 1) % 3], u = index[t + (k + 2) % 3];
    lines = 0;
    addLine(j, u);
    if (!lines) return;
    data[i * 14 + 6 + k] = temp.fromArray(positions, i * 3).sub(origins[0]).cross(axes[0]).length();
    data[j * 14 + 6 + k] = 0;
    data[u * 14 + 6 + k] = 0;
  }
  function border(offset, i, j) {
    const key = Math.min(i, j) * positions.length + Math.max(i, j);
    const other = borders.get(key);
    if (other === void 0) {
      borders.set(key, offset);
    } else {
      if (a.fromArray(normals, index[offset] * 3).dot(b.fromArray(normals, index[other] * 3)) < 0.886) {
        altitude(offset);
        altitude(other);
      }
      borders.delete(key);
    }
  }
  let piece = 1;
  for (let i = 0; i < index.length; ) {
    const first = index[i];
    if (pieces && piece < pieces.length && first >= pieces[piece].first || !pieces && first === index[i + 3] && points.size) {
      points.clear();
      borders.clear();
      piece++;
    }
    if (first === index[i + 3]) {
      const start = i;
      lines = 0;
      addLine(first, index[i + 2]);
      do {
        addLine(index[i + 2], index[i + 1]);
        i += 3;
      } while (index[i] === first);
      addLine(index[i - 2], first);
      write(first);
      write(index[start + 2]);
      for (let j = start; j < i; j += 3) write(index[j + 1]);
    } else {
      if (!cut || cut.getX(first) < 0) {
        const u = point(first), v = point(index[i + 1]), z = point(index[i + 2]);
        border(i, v, z);
        border(i + 1, z, u);
        border(i + 2, u, v);
      }
      i += 3;
    }
  }
  const buffer = new T8.InterleavedBuffer(data, 14);
  geo.setAttribute("cutLocal", new T8.InterleavedBufferAttribute(buffer, 3, 0));
  geo.setAttribute("cutNormal", new T8.InterleavedBufferAttribute(buffer, 3, 3));
  geo.setAttribute("stoneEdgeA", new T8.InterleavedBufferAttribute(buffer, 4, 6));
  geo.setAttribute("stoneEdgeB", new T8.InterleavedBufferAttribute(buffer, 4, 10));
}

// gallery:stone.ts
var molten = `fn exStone(skin:vec3f,point:vec3f,src:vec3f,n:vec3f,marks:vec4f,life:vec4f,t:f32,
        turn:vec4f,face:vec3f,view:vec3f,stone:texture_2d<f32>,relief:texture_2d<f32>,samp:sampler)->vec4f {
    let age=max(0.,t-marks.z);
    let live=step(marks.z,t);
    let fade=life.z;
    let glint=life.w;
    let unit=src;
    let w=pow(abs(n),vec3f(4.));
    let q=unit*.16;
    let weight=w/max(.001,dot(w,vec3f(1.)));
    let rock=textureSampleBias(stone,samp,q.zy,1.)*weight.x
        +textureSampleBias(stone,samp,q.xz,1.)*weight.y+textureSampleBias(stone,samp,q.xy,1.)*weight.z;
    let grain=rock.a;
    let tx=textureSampleBias(relief,samp,q.zy,1.).xyz;
    let ty=textureSampleBias(relief,samp,q.xz,1.).xyz;
    let tz=textureSampleBias(relief,samp,q.xy,1.).xyz;
    let confine=smoothstep(.2,.7,dot(weight,vec3f(tx.z,ty.z,tz.z)));
    let nx=(tx.xy*2.-1.)*.35;
    let ny=(ty.xy*2.-1.)*.35;
    let nz=(tz.xy*2.-1.)*.35;
    let detail=vec3f(0.,nx.y,nx.x)*weight.x+vec3f(ny.x,0.,ny.y)*weight.y+vec3f(nz,0.)*weight.z;
    let tangent=detail+2.*cross(turn.xyz,cross(turn.xyz,detail)+turn.w*detail);
    let bent=normalize(face+tangent*vec3f(1.,1.,-1.));
    let uv=q.zy*weight.x+q.xz*weight.y+q.xy*weight.z;
    let blotch=textureSampleBias(stone,samp,uv*.31+.17,2.).a;
    let fine=textureSample(stone,samp,uv*1.9+.31).a;
    let bed=textureSampleBias(stone,samp,vec2f(.013*src.x+.009*src.z,src.y*.11),2.).a;
    let variation=saturate((blotch*.55+grain*.25+fine*.2-.25)*1.9);
    let rim=saturate(1.-marks.x/(.3+.4*grain));
    let heat=saturate(glint);
    let flash=saturate(glint-1.);
    let h=saturate(heat*1.35-variation*(1.15-.35*heat)+rim*.15+flash*.6);
    let energy=vec3f(1.,marks.w,.1);
    let ember=mix(energy,vec3f(1.,.16,.03),.6)*.3;
    let hot=mix(energy,vec3f(1.),.55)*2.1;
    var molten=mix(ember,energy*1.15,smoothstep(.1,.5,h));
    molten=mix(molten,hot,smoothstep(.62,1.,h));
    molten*=smoothstep(0.,.14,h)*mix(.35,1.1,fine)*(.6+.4*confine);
    let liveEdge=saturate(glint*1.5);
    let hard=mix(energy,hot,liveEdge)*smoothstep(.75,.97,rim)*1.75*liveEdge;
    let intensity=live*max(0.,1.-pow(age/2.6,1.6));
    let scorch=max(smoothstep(0.,.9,rim)*.7,smoothstep(0.,.3,h)*.8);
    let ao=.8+.2*confine;
    let albedo=.22*mix(vec3f(1.),rock.rgb*3.2,.5)*vec3f(.5,.51,.53)*ao
        *mix(.6,1.15,bed)*mix(.82,1.08,blotch)*(1.-.7*scorch);
    let cut=exCliff(albedo,bent,face,normalize(view),ao)+molten+hard;
    let band=exp2(-marks.x*(15.+7.*fine));
    let glow=mix(energy,hot,saturate(glint*1.3))*intensity*band*(.65+1.4*grain+flash);
    var color=select(skin+glow,cut,marks.y>0.);
    if(fade>0.){
        let pos=point*vec3f(1.,1.,-1.)/life.x;
        let noise=exNoise3(pos+life.y)*.65+exNoise3(pos*2.7+life.y)*.35;
        let d=noise-fade*1.15+.05;
        if(d<0.){discard;}
        let edge=1.-smoothstep(0.,.09,d);
        color=color*(1.-.65*fade)+vec3f(.70,.93,1.)*(2.6*1.4*edge*edge);
    }
    return vec4f(color,1.);
}
// ArenaStoneLit, using the live stage's key light and ambient field.
fn exCliff(base:vec3f,n:vec3f,face:vec3f,eye:vec3f,ao:f32)->vec3f {
    let light=vec3f(.089136,.235573,-.96776);
    let sun=vec3f(1.88,2.38,2.8);
    let grazing=pow(1.-saturate(dot(n,eye)),5.);
    let fresnel=.04+.07*grazing;
    let power=exp2(1.+.22*9.);
    let gloss=fresnel*(power+8.)*.0398*pow(saturate(dot(n,normalize(light+eye))),power);
    let against=saturate(dot(-eye,light));
    let soft=normalize(mix(face,n,.3));
    let glint=pow(1.-saturate(dot(soft,eye)),3.)*against*against*saturate(dot(soft,light)*3.+.25);
    let direct=saturate(dot(n,light))*(base+gloss)+glint*.075*(.4+.6*ao);
    let toward=.5+.5*dot(n,normalize(vec3f(0.,185.,-834.4)));
    let ambient=base*vec3f(.14,.20,.26)*mix(.6,1.5,toward*toward);
    let sky=mix(vec3f(.010,.019,.028),vec3f(.10,.17,.23),saturate(.5+.5*reflect(-eye,n).y));
    return sun*direct*.59+(ambient+sky*(fresnel+.25*grazing))*ao;
}
fn exHash3(pos:vec3f)->f32 {
    let p=fract(pos*.3183099+.1)*17.;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn exNoise3(pos:vec3f)->f32 {
    let i=floor(pos);
    var f=fract(pos);
    f=f*f*(3.-2.*f);
    let a=mix(exHash3(i),exHash3(i+vec3f(1,0,0)),f.x);
    let b=mix(exHash3(i+vec3f(0,1,0)),exHash3(i+vec3f(1,1,0)),f.x);
    let c=mix(exHash3(i+vec3f(0,0,1)),exHash3(i+vec3f(1,0,1)),f.x);
    let d=mix(exHash3(i+vec3f(0,1,1)),exHash3(i+vec3f(1,1,1)),f.x);
    return mix(mix(a,b,f.y),mix(c,d,f.y),f.z);
}`;

// gallery:cleave.ts
var reflection = new T9.Matrix4().makeScale(1, 1, -1);
function unpack(values) {
  let i = 0;
  function read() {
    return values[i++];
  }
  const sources = [];
  const n = read();
  for (let j = 0; j < n; j++) {
    const first = read(), count = read(), frame = read();
    const home = new T9.Matrix4().fromArray(values, i);
    i += 16;
    const tracks = [];
    const m = read();
    for (let k = 0; k < m; k++) {
      const start = read(), end = read(), numPlanes = read();
      const planes = Array.from(
        { length: numPlanes },
        () => new T9.Plane().setComponents(read(), read(), read(), read())
      );
      const scale = new T9.Vector3(read(), read(), read());
      const cell = read(), seed = read(), energy = read(), seam = read() !== 0;
      const keys = values.subarray(i, i + 9 * (end - start));
      i += keys.length;
      tracks.push({ start, end, planes, scale, cell, seed, energy, seam, keys });
    }
    sources.push({ first, count, frame, home: home.premultiply(reflection), tracks, indices: [] });
  }
  return sources;
}
function trim(triangles, plane) {
  const output = [], ring = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const polygon = [];
    let a = triangles[i + 2], d = plane.distanceToPoint(a.p);
    for (let j = 0; j < 3; j++) {
      const b = triangles[i + j], e = plane.distanceToPoint(b.p);
      if (d <= 0 !== e <= 0) {
        const u = d / (d - e);
        const p = a.p.clone().lerp(b.p, u);
        const n2 = a.n.clone().lerp(b.n, u).normalize();
        const edge2 = a.edge + (b.edge - a.edge) * u;
        ring.push(p);
        polygon.push({ p, n: n2, edge: edge2, cap: a.cap });
      }
      if (e <= 0) polygon.push(b);
      a = b;
      d = e;
    }
    for (let j = 2; j < polygon.length; j++) output.push(polygon[0], polygon[j - 1], polygon[j]);
  }
  if (ring.length < 3) return output;
  const mid = ring.reduce((s, p) => s.add(p), new T9.Vector3()).divideScalar(ring.length);
  const n = plane.normal;
  const x = n.clone().cross(Math.abs(n.y) < 0.9 ? new T9.Vector3(0, 1, 0) : new T9.Vector3(1, 0, 0)).normalize();
  const y = n.clone().cross(x);
  const angle = (p) => Math.atan2(p.dot(y) - mid.dot(y), p.dot(x) - mid.dot(x));
  ring.sort((a, b) => angle(a) - angle(b));
  const segments = [];
  let edge = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (a.distanceToSquared(b) < 1e-8) continue;
    segments.push([a, b]);
    const axis = b.clone().sub(a).normalize();
    edge = Math.min(edge, mid.clone().sub(a).cross(axis).length());
  }
  const center = { p: mid, n, edge, cap: true };
  for (const [a, b] of segments) {
    output.push(center, { p: b, n, edge: 0, cap: true }, { p: a, n, edge: 0, cap: true });
  }
  return output;
}
function sourceTriangles(source, mesh2) {
  const pos = mesh2.geometry.getAttribute("position"), nor = mesh2.geometry.getAttribute("normal");
  const local = source.home.clone().invert().multiply(mesh2.matrixWorld);
  const norm = new T9.Matrix3().getNormalMatrix(local);
  const result = [];
  for (const i of source.indices) {
    const p = new T9.Vector3().fromBufferAttribute(pos, i).applyMatrix4(local);
    const n = new T9.Vector3().fromBufferAttribute(nor, i).applyNormalMatrix(norm);
    result.push({ p, n, edge: 0, cap: false });
  }
  return result;
}
function batch() {
  const points = [], normals = [], labels = [];
  const spans = [];
  function append(source, triangles, track) {
    const offset = points.length / 3;
    const planes = track?.planes ?? [];
    const trimmed = planes.reduce(trim, triangles);
    const seam = track?.seam ? track.start / 30 : 99;
    for (const v of trimmed) {
      const distance = v.cap ? v.edge : track?.seam ? Math.abs(planes[0].distanceToPoint(v.p)) : 99;
      points.push(v.p.x, v.p.y, v.p.z);
      normals.push(v.n.x, v.n.y, v.n.z);
      labels.push(distance, v.cap ? 1 : 0, seam, track?.energy ?? 0);
    }
    spans.push({
      offset,
      end: points.length / 3,
      home: source.home,
      from: track?.start ?? 0,
      until: track?.end ?? source.frame,
      track
    });
  }
  function add(source, mesh2) {
    mesh2.updateWorldMatrix(true, false);
    const triangles = sourceTriangles(source, mesh2);
    append(source, triangles);
    for (const track of source.tracks) append(source, triangles, track);
  }
  function build() {
    const geo = new T9.BufferGeometry();
    const count = points.length / 3;
    const pos = new T9.BufferAttribute(new Float32Array(points.length), 3).setUsage(T9.DynamicDrawUsage);
    const nor = new T9.BufferAttribute(new Float32Array(normals.length), 3).setUsage(T9.DynamicDrawUsage);
    const turn = new T9.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T9.DynamicDrawUsage);
    const life = new T9.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T9.DynamicDrawUsage);
    const idx = new T9.BufferAttribute(new Uint16Array(count), 1).setUsage(T9.DynamicDrawUsage);
    geo.setAttribute("position", pos);
    geo.setAttribute("normal", nor);
    const local = new T9.Float32BufferAttribute(points, 3);
    const slope = new T9.Float32BufferAttribute(normals, 3);
    const cut = new T9.BufferAttribute(new Float32Array(count), 1);
    for (let i = 0; i < count; i++) {
      local.setZ(i, -local.getZ(i));
      slope.setZ(i, -slope.getZ(i));
      cut.setX(i, labels[4 * i + 1] ? labels[4 * i] : -1);
      idx.setX(i, i);
    }
    geo.setAttribute("cutLocal", local);
    geo.setAttribute("cutNormal", slope);
    geo.setAttribute("cutEdge", cut);
    geo.setAttribute("marks", new T9.Float32BufferAttribute(labels, 4));
    geo.setAttribute("life", life);
    geo.setAttribute("turn", turn);
    geo.setIndex(idx);
    prepareStone(
      geo,
      spans.map(({ offset }) => ({ first: offset }))
    );
    geo.deleteAttribute("cutEdge");
    const v = new T9.Vector3(), p = new T9.Vector3(), p1 = new T9.Vector3();
    const q = new T9.Quaternion(), q1 = new T9.Quaternion();
    const m = new T9.Matrix4(), normal = new T9.Matrix3();
    function update(frame) {
      let drawn = 0;
      for (const span of spans) {
        if (frame < span.from || frame >= span.until) continue;
        const tr = span.track;
        let fade = 0, glow = 0;
        if (tr) {
          const a = Math.floor(frame), b = Math.min(tr.end - 1, a + 1), u = frame - a;
          const i = (a - tr.start) * 9, j = (b - tr.start) * 9;
          const k = tr.keys;
          p.fromArray(k, i).lerp(p1.fromArray(k, j), u);
          q.fromArray(k, i + 3).slerp(q1.fromArray(k, j + 3), u);
          m.compose(p, q, tr.scale).premultiply(reflection);
          fade = T9.MathUtils.lerp(k[i + 7], k[j + 7], u);
          glow = T9.MathUtils.lerp(k[i + 8], k[j + 8], u);
        } else m.copy(span.home);
        normal.getNormalMatrix(m);
        for (let i = span.offset; i < span.end; i++) {
          v.fromArray(points, i * 3).applyMatrix4(m).toArray(pos.array, i * 3);
          v.fromArray(normals, i * 3).applyNormalMatrix(normal).toArray(nor.array, i * 3);
          if (tr) q.toArray(turn.array, i * 4);
          life.setXYZW(i, tr?.cell ?? 1, tr?.seed ?? 0, fade, glow);
          idx.setX(drawn++, i);
        }
      }
      geo.setDrawRange(0, drawn);
      pos.needsUpdate = nor.needsUpdate = life.needsUpdate = turn.needsUpdate = idx.needsUpdate = true;
    }
    return { geo, update };
  }
  return { add, build };
}
function cleave(h, atlas, animation) {
  const targets = h.scene.children.filter(
    (o) => o instanceof T9.Mesh && o.material.name === "ArenaStone"
  );
  const combined = targets.find((o) => o.geometry.attributes.position?.count === 213570);
  if (!combined?.geometry.index) return { update(_t) {
  }, dispose() {
  } };
  const whole = combined.geometry;
  const others = targets.filter((o) => o !== combined);
  const sources = unpack(animation);
  const start = Math.min(...sources.map((s) => s.frame));
  const elements = whole.index.array;
  const keep = [];
  const statics = sources.filter((s) => s.first >= 0);
  for (let i = 0; i < elements.length; i += 3) {
    const k = elements[i];
    const source = statics.find((s) => k >= s.first && k < s.first + s.count);
    const indices = source?.indices ?? keep;
    indices.push(k, elements[i + 1], elements[i + 2]);
  }
  const grid = batch();
  const hidden = [];
  for (const source of sources) {
    let mesh2 = combined;
    if (source.first < 0) {
      mesh2 = others[-1 - source.first];
      if (!mesh2?.geometry.index) continue;
      source.indices = Array.from(mesh2.geometry.index.array);
      hidden.push({ mesh: mesh2, visible: mesh2.visible });
    }
    grid.add(source, mesh2);
  }
  const remaining = whole.clone();
  remaining.setIndex(keep);
  const all = grid.build();
  const time = uniform3(0);
  const material = rawMaterial(true);
  material.name = "EX magma and stone";
  material.side = T9.FrontSide;
  const rock = texture3(atlas.Rock);
  const skin = combined.material.colorNode ?? vec32(0.025, 0.032, 0.046);
  const flipZ = vec32(1, 1, -1);
  material.fragmentNode = wgslFn4(molten)(
    skin,
    positionWorld3,
    attribute3("cutLocal", "vec3").mul(flipZ),
    attribute3("cutNormal", "vec3").mul(flipZ),
    attribute3("marks", "vec4"),
    attribute3("life", "vec4"),
    time,
    attribute3("turn", "vec4"),
    normalWorld2,
    cameraPosition3.sub(positionWorld3),
    rock,
    texture3(atlas.Relief),
    rock
  );
  const shed = new T9.Mesh(all.geo, material);
  shed.name = "EX broken columns";
  shed.frustumCulled = false;
  shed.visible = false;
  h.root.add(shed);
  function restore() {
    if (combined.geometry === remaining) combined.geometry = whole;
    for (const { mesh: mesh2, visible } of hidden) mesh2.visible = visible;
  }
  function update(t) {
    const frame = t * 30 + 1e-5;
    shed.visible = frame >= start;
    if (!shed.visible) {
      restore();
      return;
    }
    combined.geometry = remaining;
    for (const { mesh: mesh2 } of hidden) mesh2.visible = false;
    all.update(frame);
    time.value = t;
  }
  return {
    update,
    dispose() {
      restore();
      remaining.dispose();
      shed.removeFromParent();
      all.geo.dispose();
      material.dispose();
    }
  };
}

// gallery:sparks.ts
import * as T10 from "three/webgpu";
import { attribute as attribute4, cameraWorldMatrix, positionGeometry as positionGeometry2, texture as texture4, uniform as uniform4, uv as uv3, vec4 as vec42, wgslFn as wgslFn5 } from "three/tsl";
var move = `fn exDrift(p:vec3f,birth:vec4f,speed:vec4f,radius:vec3f,t:f32,view:mat4x4f)->vec3f {
    let age=t-birth.w;
    if(age<0. || age>=speed.w){return birth.xyz;}
    let k=saturate(age/speed.w);
    var center=birth.xyz+speed.xyz*age;
    let right=view[0].xyz;
    let up=view[1].xyz;
    let size=radius.x;
    if(radius.y==1.){
        let span=size*(1.-.7*k);
        let axis=vec2f(dot(right,speed.xyz),dot(up,speed.xyz));
        let n=axis/max(length(axis),.0001);
        let x=right*n.x+up*n.y;
        let y=right*(-n.y)+up*n.x;
        return center+x*((p.x-.5)*(1.4*span+.04*length(speed.xyz)))+y*(p.y*span);
    }
    var scale=.5+.5*smoothstep(0.,.2,k)-smoothstep(.2,1.,k);
    if(radius.y==2.){
        scale=.6+.4*smoothstep(0.,.1,k)-smoothstep(.1,1.,k);
        let drag=(1.-exp(-.9*age))/.9;
        let noise=sin(vec3f(4.7,7.6,6.4)*age+radius.z*vec3f(.4,1.,2.));
        center=birth.xyz+speed.xyz*drag+vec3f(0.,.1962*age*age,0.)+noise*(1.2*age);
    }
    return center+(right*p.x+up*p.y)*(size*scale);
}`;
var tint = `fn exSpark(tc:vec2f,birth:vec4f,speed:vec4f,radius:vec3f,color:vec3f,t:f32,
    glow:texture_2d<f32>,spark:texture_2d<f32>,rep:sampler)->vec4f {
    let k=saturate((t-birth.w)/speed.w);
    let mask=textureSample(glow,rep,tc).r;
    let streak=textureSample(spark,rep,tc).r;
    var emit=mask*mix(vec3f(.5,.75,1.),vec3f(1.),smoothstep(.25,.8,mask))*3.4;
    var fade=saturate(k/.15)-.10*saturate((k-.15)/.55)-.90*saturate((k-.7)/.3);
    if(radius.y>0.){
        fade=1.-.10*saturate(k/.60)-.90*saturate((k-.6)/.4);
        emit=select(vec3f(3.2*streak),mask*mix(vec3f(1.,.55,.16),vec3f(1.),smoothstep(.3,.8,mask))*3.6,radius.y>1.);
    }
    return vec4f(emit*color*fade,0.);
}`;
function drift(root, c, atlas) {
  let seed = 7493;
  function rnd() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return (seed >>> 8) / 16777216;
  }
  const birth = [], speed = [], radius = [], tintRGB = [];
  const chips = [];
  function emit(pos, v, t, life, size2, type, g, b) {
    birth.push(pos.x, pos.y, pos.z, t);
    speed.push(v.x, v.y, v.z, life);
    radius.push(size2, type, birth.length * 0.777);
    tintRGB.push(1, g, b);
  }
  for (let tick = 1; tick <= 443; tick++) {
    const now = tick / 60;
    const small = now < 1.6, hot = now > 6.76;
    let count = now < 0.18 ? 0 : small ? 1 : now < 3.53 ? 2 : now < 4.6 ? 3 : now < 4.88 ? 6 : hot ? 6 : 0;
    if (tick === 104 || tick === 170 || tick === 232) count += 22;
    if (!count) continue;
    const hand = grip(c.sample(now));
    for (let j = 0; j < count; j++) {
      const streak2 = rnd() < (hot ? 0.64 : 0.31);
      const side = rnd() < 0.5 ? -1 : 1, u = rnd(), v = rnd();
      const r = small ? 1.12 : now < 3.85 ? 9 : 4.7;
      const off = c.V(side * (0.16 + 0.84 * u), v * 0.8 - 0.16, -0.16 - 0.4 * rnd());
      const pos = hand.clone().addScaledVector(off, r);
      const velocity = off.clone().multiplyScalar(1.32).addScaledVector(up, 1.44 - 0.82 * u).multiplyScalar(r * (0.62 + rnd()));
      if (small) velocity.copy(off).multiplyScalar(-2.2).addScaledVector(up, 0.26);
      else if (now > 3.56 && now < 4.63)
        velocity.copy(up).multiplyScalar(8 + 14 * v).addScaledVector(c.side, -side * 2.4);
      else if (now > 4.63) {
        pos.copy(c.B(side * (1 + 7 * u), 1.2 + 4 * v, 6 + 33 * rnd()));
        velocity.copy(c.V(side * (6 + 12 * u), 3 + 8 * v, hot ? -21 : 27));
      }
      const size2 = (small ? 0.036 : hot ? 0.207 : 0.148) * (0.26 + rnd());
      const b = hot ? 0.035 : 0.075 + 0.26 * rnd();
      const life = (small ? 0.19 : 0.18) + rnd() * (hot ? 0.57 : 0.29);
      emit(pos, velocity, now, life, size2, streak2 ? 1 : 0, hot ? 0.28 : 0.019, b);
    }
  }
  const random = seeded(877), rotation = seeded(906);
  for (const z of stations) {
    const p2 = c.B(0, 0.35, z), t = burstTime(z), h = (78 + 0.42 * z) * 0.13;
    for (let j = 0; j < 21; j++) {
      const sign = j % 2 === 0 ? 1 : -1;
      const v = c.V(sign * (0.32 + 0.63 * random()), 0.45 + 1.2 * random(), -0.18 + 0.54 * random()).multiplyScalar(h);
      const life = 1.05 + 0.92 * random();
      if (j < 6) {
        const spin = new T10.Euler(6.28 * rotation(), 6.28 * rotation(), 6.28 * rotation());
        chips.push({ p: p2, v, t, size: h * 0.062, life, spin, w: (rotation() - 0.5) * 8.378 });
      } else if (j < 19)
        emit(p2, v, t, life, h * 0.017, 2, j % 3 === 0 ? 0.012 : 0.27, j % 3 === 0 ? 0.15 : 0.065);
    }
  }
  const clock = uniform4(0);
  const geo = instancedQuad(birth.length / 4);
  const data = (name, values, stride) => {
    geo.setAttribute(name, new T10.InstancedBufferAttribute(new Float32Array(values), stride));
    return stride === 4 ? attribute4(name, "vec4") : attribute4(name, "vec3");
  };
  const born = data("startTime", birth, 4), vel = data("speedLife", speed, 4), size = data("size", radius, 3);
  const color = data("tint", tintRGB, 3);
  const glow = texture4(atlas.Glow), spark = texture4(atlas.Spark);
  const material = rawMaterial();
  material.name = "EX rising sparks";
  material.positionNode = wgslFn5(move)(positionGeometry2, born, vel, size, clock, cameraWorldMatrix);
  material.fragmentNode = wgslFn5(tint)(uv3(), born, vel, size, color, clock, glow, spark, glow);
  const points = new T10.Mesh(geo, material);
  points.frustumCulled = false;
  const debris3 = rawMaterial();
  debris3.name = "EX ejected chips";
  debris3.fragmentNode = vec42(8e-3, 33e-4, 75e-4, 1);
  const block = new T10.BoxGeometry();
  const boxes = new T10.InstancedMesh(block, debris3, chips.length);
  boxes.frustumCulled = false;
  root.add(points, boxes);
  const matrix = new T10.Matrix4(), p = new T10.Vector3(), q = new T10.Quaternion(), scale = new T10.Vector3(), euler = new T10.Euler();
  function update(t) {
    clock.value = t;
    points.visible = t >= 0.18 && t < 9.2 && (t < 5.39 || t > 6.76);
    boxes.visible = t > chips[0].t && t < 9.2;
    if (!boxes.visible) return;
    let n = 0;
    for (const b of chips) {
      const age = t - b.t;
      if (age <= 0 || age > b.life) continue;
      p.copy(b.p).addScaledVector(b.v, age);
      p.y -= 7.3575 * age * age;
      euler.copy(b.spin);
      euler.z += age * b.w;
      q.setFromEuler(euler);
      scale.setScalar(b.size * (1 - smooth(0.85, 1, age / b.life)));
      boxes.setMatrixAt(n++, matrix.compose(p, q, scale));
    }
    boxes.instanceMatrix.needsUpdate = true;
    boxes.count = n;
  }
  return {
    update,
    dispose() {
      boxes.removeFromParent();
      points.removeFromParent();
      boxes.dispose();
      geo.dispose();
      block.dispose();
      debris3.dispose();
      material.dispose();
    }
  };
}

// gallery:talus.ts
import * as T11 from "three/webgpu";
import {
  attribute as attribute5,
  cameraWorldMatrix as cameraWorldMatrix2,
  float as float3,
  normalWorld as normalWorld3,
  positionGeometry as positionGeometry3,
  positionView as positionView2,
  texture as texture5,
  uniform as uniform5,
  uv as uv4,
  wgslFn as wgslFn6
} from "three/tsl";
var noise = `
fn exTalusHash(v:vec2f)->f32 {
    let p=fract(vec3f(v,7.3)*.3183099+.1)*17.;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn exTalusNoise(p:vec2f)->f32 {
    let i=floor(p);
    let v=fract(p);
    let f=v*v*(3.-2.*v);
    let a=mix(exTalusHash(i),exTalusHash(i+vec2f(1,0)),f.x);
    let b=mix(exTalusHash(i+vec2f(0,1)),exTalusHash(i+vec2f(1,1)),f.x);
    return mix(a,b,f.y);
}`;
var shard = `fn exTalusChip(v:vec3f,n:vec3f,fade:f32,stone:texture_2d<f32>,tex:sampler)->vec4f {
    let tc=v.xy+v.z*vec2f(.527,.33);
    let r=textureSample(stone,tex,tc);
    let a=.64*r.a+.36*exTalusNoise(tc*8.);
    if(a+.15<fade*1.31){discard;}
    let l=.23+.81*saturate(dot(n,vec3f(.58,.69,-.43)))+.11*n.y;
    return vec4f(vec3f(.12,.14,.17)*l*(.39+.94*r.b+.17*a),1.);
}` + noise;
var drift2 = `fn exTalusDrift(tc:vec2f,birth:vec4f,velocity:vec4f,shape:vec4f,t:f32,view:mat4x4f)->vec3f{
    let age=t-birth.w;
    if(age<=0. || age>=velocity.w){return birth.xyz;}
    let u=age/velocity.w;
    let right=view[0].xyz;
    let up=view[1].xyz;
    let size=shape.x;
    let q=2.*tc-1.;
    if(shape.z==0.){
        let center=birth.xyz+velocity.xyz*(1.-exp(-3.*u))+vec3f(1.1,.59,-.23)*age;
        let r=size*(.27+.86*sqrt(u));
        return center+(q.x*right+q.y*up*.86)*r;
    }
    if(shape.z==1.){
        let radius=size*(.4+.6*smoothstep(0.,.30,u)-.3*smoothstep(.30,1.,u));
        return birth.xyz+(q.x*right+q.y*up)*(.5*radius);
    }
    if(shape.z==2.){
        let k=(1.-exp(-2.*age))*.5;
        let center=birth.xyz+velocity.xyz*k-vec3f(0.,2.943*age*age,0.);
        let pv=vec2f(dot(right,velocity.xyz),dot(up,velocity.xyz));
        let n=pv/max(.0001,length(pv));
        let x=n.x*right+n.y*up;
        let y=n.x*up-n.y*right;
        return center+x*((tc.x-.52)*(size*2.6+.12*length(velocity.xyz)))+y*(q.y*size*.7);
    }
    let k=(1.-exp(-age*shape.w))/shape.w;
    let center=birth.xyz+velocity.xyz*k;
    let angle=shape.y+.32*age;
    let v=vec2f(q.x*cos(angle)-q.y*sin(angle),q.x*sin(angle)+q.y*cos(angle));
    let grow=.45+.55*smoothstep(0.,.3,u)+.6*smoothstep(.3,1.,u);
    return center+(right*v.x+up*v.y)*(.5*size*grow);
}`;
var cloud = `fn exTalusCloud(tc:vec2f,birth:vec4f,velocity:vec4f,shape:vec4f,t:f32,depth:f32,eye:f32,
    pale:texture_2d<f32>,spark:texture_2d<f32>,smoke:texture_2d<f32>,field:texture_2d<f32>,tex:sampler)->vec4f{
    let u=saturate((t-birth.w)/velocity.w);
    let q=tc*2.-1.;
    let edge=saturate((depth-eye)*1.45)*smoothstep(.65,3.1,eye);
    let tile=vec2f(floor(fract(shape.y)*2.),floor(fract(shape.y*3.)*2.));
    let st=(tc+tile)*.5;
    let dust=textureSample(smoke,tex,st).r;
    let mask=textureSample(field,tex,st*1.2+(t+1.253)*vec2f(.04,.08)).r;
    let glow=textureSample(pale,tex,tc).r;
    let line=textureSample(spark,tex,tc).r;
    if(shape.z==0.){
        let p=q*2.79+shape.y+vec2f(.21,-.39)*u;
        let n=exTalusNoise(p);
        let k=vec2f(p.x*.81-p.y*.59,p.x*.59+p.y*.81);
        let m=exTalusNoise(k*2.18+n+u*.73);
        let h=exTalusNoise(p*5.1+m-.37*u);
        let f=.53*n+.32*m+.15*h;
        let w=saturate(1.-dot(q,q));
        var a=smoothstep(.01,.29,w)*smoothstep(.01,.11,u)*(1.-smoothstep(.21,.98,u));
        a*=smoothstep(.16,.76,f+w*.41-.22*u)*w*edge*.57;
        let c=vec3f(.139,.151,.17)*(.52+.67*f+.31*q.y);
        return vec4f(c*a,a);
    }
    if(shape.z==1.){
        let c=mix(vec3f(.48,.74,.97),vec3f(.91,.98,1.),smoothstep(0.,1.,glow));
        return vec4f(c*(1.1*glow*.8*(1.-u)),0.);
    }
    if(shape.z==2.){
        let c=mix(vec3f(.30,.72,1.),vec3f(.86,.96,1.),smoothstep(.2,.8,line));
        return vec4f(c*(3.8*line*saturate(2.-2.*u)),0.);
    }
    let alpha=.55*saturate(u/.08)-.25*saturate((u-.08)/.42)-.3*saturate((u-.5)/.5);
    let threshold=1.30-1.6*alpha;
    let opacity=saturate(dust*1.2)*smoothstep(threshold-.3,threshold+.3,mask)*saturate((depth-eye)/1.2);
    let c=mix(vec3f(.05,.055,.065),vec3f(.22,.24,.27),smoothstep(0.,1.,dust));
    return vec4f(c*opacity,opacity);
}` + noise;
function stoneShape() {
  const points = [];
  const ring = [
    [-0.61, 0.04, -0.17],
    [-0.21, -0.035, -0.51],
    [0.46, -0.08, -0.32],
    [0.53, 0.01, 0.24],
    [-0.15, 0.12, 0.47]
  ];
  for (let i = 0; i < ring.length; i++)
    for (const top of [
      [-0.18, 0.38, 0.02],
      [0.18, -0.27, 0.05]
    ]) {
      const a = ring[i], b = ring[(i + 1) % 5];
      const test = new T11.Vector3().fromArray(a);
      const n = new T11.Vector3().fromArray(b).sub(test).cross(new T11.Vector3().fromArray(top).sub(test));
      if (n.dot(test) < 0) points.push(...a, ...top, ...b);
      else points.push(...a, ...b, ...top);
    }
  const geo = new T11.BufferGeometry();
  geo.setAttribute("position", new T11.Float32BufferAttribute(points, 3));
  geo.computeVertexNormals();
  return geo;
}
function talus(root, c, art, depth) {
  const contacts = [
    [205, -4.1, 1.35, 18.1, 1.05, 0],
    [206, 4.4, 2.05, 26.4, 1.34, 0],
    [206.66, -14.1, 7.66, 39.18, 5, 1],
    [207, 0, 2.4, 56.3, 1.35, 0],
    [225.3, -11.82, 11.56, 44.21, 4.9, 1],
    [247.1, -1.84, 6.91, 40.03, 4.4, 1],
    [252.4, -11.55, 9.5, 44.22, 4.6, 1]
  ];
  const r = seeded(12277);
  function sphere() {
    const axis2 = new T11.Vector3();
    do {
      axis2.set(2 * r() - 1, 2 * r() - 1, 2 * r() - 1);
    } while (axis2.lengthSq() > 1);
    return axis2;
  }
  const pos = [], vel = [], attr = [];
  const chips = [];
  function emit(p2, v, t, life, size2, kind, drag = 0) {
    pos.push(p2.x, p2.y, p2.z, t);
    vel.push(v.x, v.y, v.z, life);
    attr.push(size2, r() * 27, kind, drag);
  }
  for (const [frame, x, y, z, size2, heavy] of contacts) {
    const time = frame / 30, p2 = c.B(x, y, z), radius = Math.sqrt(size2);
    const n = heavy ? up : c.V(0.1, 0.72, 0.6).normalize();
    for (let i = 0; i < (heavy ? 16 : 10) && chips.length < 80; i++) {
      const s = sphere();
      const dir = s.clone().multiplyScalar(1.15).addScaledVector(n, 0.88).addScaledVector(up, 0.45).normalize();
      const scale = radius * (0.075 + 0.215 * r()) * (i < 2 ? 1.42 : 1);
      const start = p2.clone().addScaledVector(n, 0.32 + scale).addScaledVector(s, radius * 0.45);
      const v = dir.multiplyScalar(2.2 + 4.6 * r()).addScaledVector(up, 1.1 + 2.3 * r());
      const q2 = new T11.Quaternion().setFromAxisAngle(sphere().normalize(), r() * Math.PI * 2);
      const stretch = new T11.Vector3(1, 0.42 + 0.68 * r(), 0.48 + 0.6 * r()).multiplyScalar(scale);
      const land = (v.y + Math.sqrt(v.y * v.y + 19.62 * Math.max(0, start.y - scale * 0.31))) / 9.81;
      chips.push({ p: start, v, scale: stretch, spin: sphere().multiplyScalar(8), q: q2, t: time, land });
    }
    for (let i = 0; i < (heavy ? 11 : 7); i++) {
      const s = sphere();
      s.y *= 0.56;
      const start = p2.clone().addScaledVector(n, 0.42).addScaledVector(s, radius * 0.52);
      const v = s.multiplyScalar(1.6).addScaledVector(n, 0.61).addScaledVector(up, 0.49).multiplyScalar(radius);
      const life = (1.07 + 1.23 * r()) * (heavy ? 1.32 : 1);
      emit(start, v, time + 0.019 * i, life, radius * (0.85 + 0.97 * r()) * (heavy ? 1.43 : 1), 0);
    }
    if (!heavy) continue;
    const glint = p2.clone().addScaledVector(up, 0.31);
    const from = c.sample(time).marks.view;
    if (from) glint.addScaledVector(from.clone().sub(glint).normalize(), 0.52 * size2);
    emit(glint, new T11.Vector3(), time, 0.18, 2.65 * size2, 1);
    for (let i = 0; i < 9; i++) {
      const dir = sphere().multiplyScalar(0.62).addScaledVector(n, 1).normalize();
      const start = p2.clone().addScaledVector(sphere(), 0.5 * size2).addScaledVector(up, 0.65);
      emit(
        start,
        dir.multiplyScalar(1.5 + 4.5 * r()),
        time,
        1.1 + 0.9 * r(),
        size2 * (1.6 + 1.6 * r()),
        3,
        2.2
      );
    }
    for (let i = 0; i < 5; i++) {
      const dir = sphere();
      const start = p2.clone().addScaledVector(dir, size2 * 0.6);
      emit(
        start,
        dir.normalize().multiplyScalar(0.5 + 2 * r()),
        time,
        0.8 + 0.6 * r(),
        size2 * (1.2 + r()),
        3,
        1.5
      );
    }
    for (let i = 0; i < 12; i++) {
      const dir = sphere().multiplyScalar(0.78).addScaledVector(n, 1).normalize();
      emit(
        glint.clone().addScaledVector(dir, size2 * 0.3),
        dir.multiplyScalar(6 + 10 * r()),
        time,
        0.2 + 0.3 * r(),
        size2 * (0.054 + 0.066 * r()),
        2
      );
    }
  }
  const clock = uniform5(0);
  const cloudMesh = instancedQuad(pos.length / 4);
  const stream = (name, values) => {
    cloudMesh.setAttribute(name, new T11.InstancedBufferAttribute(new Float32Array(values), 4));
    return attribute5(name, "vec4");
  };
  const birth = stream("birth", pos), velocity = stream("speed", vel), size = stream("shape", attr);
  const material = rawMaterial();
  material.name = "EX pulverized stone";
  const pale = texture5(art.Pale);
  material.positionNode = wgslFn6(drift2)(uv4(), birth, velocity, size, clock, cameraWorldMatrix2);
  material.fragmentNode = wgslFn6(cloud)(
    uv4(),
    birth,
    velocity,
    size,
    clock,
    depth ?? float3(1e5),
    positionView2.z.negate(),
    pale,
    texture5(art.Spark),
    texture5(art.Smoke),
    texture5(art.Cloud),
    pale
  );
  const clouds = new T11.Mesh(cloudMesh, material);
  clouds.renderOrder = -6;
  clouds.frustumCulled = false;
  clouds.layers.set(2);
  const shape = stoneShape();
  const grit = texture5(art.Grit);
  const states = new T11.InstancedBufferAttribute(new Float32Array(chips.length), 1);
  shape.setAttribute("spent", states);
  const crust = rawMaterial(true);
  crust.name = "EX quarry fragments";
  crust.side = T11.FrontSide;
  crust.fragmentNode = wgslFn6(shard)(
    positionGeometry3,
    normalWorld3,
    attribute5("spent", "float"),
    grit,
    grit
  );
  const pieces = new T11.InstancedMesh(shape, crust, chips.length);
  pieces.frustumCulled = false;
  root.add(clouds, pieces);
  const m = new T11.Matrix4(), p = new T11.Vector3(), axis = new T11.Vector3(), q = new T11.Quaternion();
  function update(t) {
    clouds.visible = pieces.visible = t > contacts[0][0] / 30;
    if (!clouds.visible) return;
    clock.value = t;
    let n = 0;
    for (const b of chips) {
      const age = t - b.t, contact = Math.min(b.land, age);
      const spend = clamp(Math.max((age - 3.65) / 0.65, (age - Math.max(0.75, b.land + 0.48)) / 0.82), 0, 1);
      if (age < 0 || spend >= 1) continue;
      p.copy(b.p).addScaledVector(b.v, contact);
      p.y -= 4.905 * contact * contact;
      if (age > contact) {
        const dt = age - contact;
        const drag = 0.11 * (1 - Math.exp(-dt * 5));
        p.x += drag * b.v.x;
        p.z += drag * b.v.z;
        p.y += Math.max(0, 1.7 * dt - 4.905 * dt * dt);
      }
      q.setFromAxisAngle(axis.copy(b.spin).normalize(), b.spin.length() * contact).multiply(b.q);
      pieces.setMatrixAt(n, m.compose(p, q, b.scale));
      states.setX(n++, spend);
    }
    pieces.count = n;
    pieces.instanceMatrix.needsUpdate = states.needsUpdate = true;
  }
  return {
    update,
    dispose() {
      clouds.removeFromParent();
      pieces.removeFromParent();
      pieces.dispose();
      crust.dispose();
      material.dispose();
      shape.dispose();
      cloudMesh.dispose();
    }
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "bladeScale",
    label: "Sword size",
    min: 0.7,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 0.75
  },
  {
    id: "sailSpan",
    label: "Flame fan width",
    min: 0.4,
    max: 1.6,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.2
  },
  {
    id: "pillarHeight",
    label: "Charge pillar height",
    min: 0.45,
    max: 1.6,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.15
  },
  {
    id: "wakeSpan",
    label: "Shockwave width",
    min: 0.45,
    max: 1.7,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.95
  },
  {
    id: "riftWidth",
    label: "Ground fissure width",
    min: 0.55,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 7.5
  },
  {
    id: "eruptionHeight",
    label: "Eruption height",
    min: 0.4,
    max: 1.7,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 7.05
  },
  {
    id: "inkFlash",
    label: "Ink flashes",
    min: 0,
    max: 1,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 6.55
  },
  ...castControls
];
async function create(h) {
  const bladeScale = h.params.bladeScale ?? 1;
  const sailSpan = h.params.sailSpan ?? 1;
  const pillarHeight = h.params.pillarHeight ?? 1;
  const wakeSpan = h.params.wakeSpan ?? 1;
  const riftWidth = h.params.riftWidth ?? 1;
  const eruptionHeight = h.params.eruptionHeight ?? 1;
  const inkFlash = h.params.inkFlash ?? 1;
  const art = await loadArt(h.scene);
  const cast = castBasis(h);
  const { front: front2, side, base, start, B, frame, length } = cast;
  const flat = basis(up, front2);
  const sheets = stage(h.root, art.atlas, h.renderer.samples <= 1);
  const add = sheets.add;
  const quad = new T12.PlaneGeometry(1, 1);
  const sail = foldedSail(), shards = cards("debris");
  const ash3 = add("Rolling ash", cards("ash"), 14, "ash", "ash");
  const incision = add("Incandescent cut", fissure(), 19, "fissure");
  const plow2 = add("Travelling spall", shards, 25, "debris", "plow");
  const forge3 = add("Molten flakes", shards, 22, "forge", "forge");
  const infall = add("Returning sparks", shards, 21, "forge", "forge");
  const recall2 = add("Recapture", quad, 16, "recall");
  const strike = add("Ground strike", shards, 26, "debris", "debris");
  const recoil = add("Rift recoil", shards, 27, "debris", "debris");
  const wake2 = add("Flanking shock", bowWaves(), 13, "wake");
  const shroud2 = add("Rose eclipse", quad, 2, "shroud");
  const tower = add("Compressed pillar", quad, 8, "pillar");
  const chips = add("Spall", cards("shale"), 14, "shale", "shale");
  const surge = add("Shock mantle", quad, 12, "score");
  const sword2 = add("Manifest", art.mesh, 17, "sword");
  const ground = add("Pool", quad, 3, "pool");
  const undertow = add("Indigo undertow", sail, 6, "fan");
  const banks = add("Carmine sails", sail, 7, "fan");
  const diffuse = add("Caustic", quad, 11, "gather");
  const tip = add("Rising light", quad, 15, "flare");
  const flare2 = add("Spine", quad, 16, "flare");
  const edge = add("Forward edge", quad, 15, "front");
  const keel = add("Travelling filament", quad, 3020, "meridian");
  const breach = add("Pressure wake", quad, 8, "front");
  const cut = add("Strike axis", quad, 9, "score");
  const detonation = add("Afterburn", quad, 12, "eruption");
  const drawing = add("Impact drawing", quad, 3010, "ink");
  const print = add("Lens and ink", quad, 3030, "cameraPass");
  const points = sparks.map((_, i) => add("Breaklight " + i, quad, 18, "cross"));
  const trench3 = add("Trench", trenchMesh(length), 1, "trench", "trench");
  const restoreLight = illuminate(h);
  const floor = cutFloor(h, cast);
  const stones = cleave(h, art.atlas, art.animation);
  const particles = drift(h.root, cast, art.atlas);
  const quarry = talus(h.root, cast, art.atlas, sheets.depth);
  const colors = h.state.colors.value.elements, lamps = h.state.lamps.value.elements;
  const originalColors = colors.slice(), originalLamps = lamps.slice();
  function lamp(i, p, r, power, g, b) {
    p.toArray(lamps, 4 * i);
    lamps[4 * i + 3] = 1 / (r * r);
    colors[4 * i] = power;
    colors[4 * i + 1] = power * g;
    colors[4 * i + 2] = power * b;
    colors[4 * i + 3] = 0;
  }
  function draw(f) {
    sheets.hide();
    const t = cast.clock(f);
    const s = (a, b) => smooth(a, b, t);
    const pulse = (c, w) => bell(t, c, w);
    const g = grip(f);
    const { pos: cam, view, face, size, fov } = shot(t, f, cast);
    const blade = swordBasis(t, cast), dir = blade[1];
    const chest = f.marks.chest ?? f.bones.Hips ?? f.hero;
    const age = t - hit, ae = t - eruption;
    const advance = clamp(age / 0.684, 0, 1), sweep = s(swing - 0.026, hit);
    const z = 6 * sweep + advance * (49 + advance * 97);
    const y = (1 - sweep) * Math.max(0, g.y - base.y) + Math.max(0, g.y - base.y - 5) * (1 - smooth(0, 0.56, age));
    const shear = smooth(0.29, 0.77, age);
    const attack = s(swing + 0.067, hit - 0.012) * (1 - s(5.3, 5.565));
    const fall = collectedLength(f, t);
    const open = clamp(
      f.marks.cut?.x ?? (ae < 0.419 ? -110 * Math.log(1 - Math.max(0, ae) / 0.42) : 1e5),
      1,
      390
    );
    const rupture = smooth(-0.04, 0.18, ae);
    const spread = lerp(0.285 + 0.024 * advance, 1, rupture) * riftWidth;
    accents(t, f, cast, face, cam, fov, drawing, points, print, inkFlash);
    const reveal = 1.5 * 1.12 * s(0.14, 0.79) * (1 - s(8.23, 8.94));
    const grow = s(1.68, 1.856), gather2 = 1 - s(3.52, 3.745);
    const lift = grow * gather2, swell = pulse(1.89, 0.22) + pulse(2.88, 0.18);
    const collect = s(3.38, 3.64) * (1 - s(3.87, 4.065));
    const ignite = pulse(3.868, 0.095) + pulse(4.105, 0.083);
    const pressure = s(3.93, 4.09) * (1 - s(4.49, 4.68));
    const charge = s(0.14, 0.85) * (1 - s(hit, hit + 0.27));
    const hot = 0.24 * s(0.45, 1.13) + 0.74 * s(1.1, 1.5) * (1 - s(hit, hit + 1.1));
    sword2.set(g, blade, 1.36 * bladeScale, bladeScale, bladeScale, 0, t, reveal, hot);
    sword2.localEye.value.copy(f.camera.position).applyMatrix4(sword2.mesh.matrix.clone().invert());
    lamp(
      0,
      shifted(g, dir, 0.47 * bladeScale).addScaledVector(front2, 0.23),
      14,
      charge * (1.29 + lift * 24 + 19 * pulse(hit, 0.14) + 24 * collect + 39 * ignite + 27 * pressure),
      0.085,
      0.23
    );
    lamp(
      1,
      shifted(chest, cam.clone().sub(chest).normalize(), 1.37).addScaledVector(up, 0.37),
      6,
      2.2 * charge + lift * 3.8 + 3.1 * collect + 6.7 * pressure,
      0.32,
      0.55
    );
    lamp(
      2,
      B(0, 3.6, z),
      Math.min(52, 22 + z * 0.22),
      attack * (1 - shear) * Math.min(313, 97 + z * 2.15),
      0.112,
      0.164
    );
    lamp(
      3,
      B(0, 1.62, 6 + 8 * advance),
      12,
      smooth(-0.06, 0.1, age) * (1 - smooth(0.72, 1.64, ae)) * (9 + 17 * bell(age, 0.19, 0.16) + 21 * bell(ae, 0.12, 0.2)),
      0.074,
      0.15
    );
    const width = (0.73 + 0.27 * grow) * (0.24 + 0.76 * gather2) * sailSpan;
    undertow.set(
      shifted(g, view, 0.26),
      face,
      size * width * 1.08,
      size * 0.77,
      size,
      0,
      t,
      lift,
      0.8 + swell
    );
    banks.set(g, face, size * width, size, size * 0.82, 1, t, lift, 1 + swell);
    const wind = s(3.892, 4.035) * (1 - s(swing, hit - 0.023));
    const lance = s(0.99, 1.13) * (1 - grow) + wind + 0.84 * lift;
    const bladeH = size * 1.47 * pillarHeight;
    const normal = g.clone().sub(cam).projectOnPlane(dir);
    if (normal.lengthSq() < 1e-4) normal.crossVectors(dir, side);
    const rake = basis(normal, dir);
    forge3.set(g, rake, bladeScale, bladeScale, bladeScale, 14, t, s(0.13, 0.18) * (1 - s(0.99, 1.38)));
    infall.set(g, face, size, size, size, 15, t, s(3.37, 3.47) * (1 - s(3.95, 4.16)));
    recall2.set(
      shifted(g, dir, 0.69 * bladeScale).addScaledVector(view, -0.08),
      face,
      size * 1.34,
      size * 1.34,
      size * 1.34,
      16,
      t,
      collect
    );
    tower.set(
      shifted(g, dir, 0.5 * bladeH),
      rake,
      size * (0.54 + 0.53 * wind + 0.68 * lift + 0.17 * ignite),
      bladeH,
      1,
      7,
      t,
      lance
    );
    const chipClock = Math.max(0, (t - 1.5) * 0.33) + 0.17 * s(2.73, 3.2) + 0.56 * s(3.37, 4.19);
    chips.set(g, face, size, size, size, 8, t, s(1.81, 2.24) * (1 - s(3.97, 4.31)), chipClock);
    const flash = pulse(0.789, 0.054) + pulse(1.11, 0.07) + pulse(1.647, 0.059) + pulse(1.79, 0.083) + pulse(2.76, 0.087) + pulse(hit, 0.05) + pulse(eruption, 0.073);
    const pre = s(0.027, 0.21) * (1 - s(1.42, 1.76));
    shroud2.set(
      shifted(g, view, 0.6),
      face,
      3.2 * size,
      2.62 * size,
      1,
      6,
      t,
      Math.max(0.97 * pre, charge * (0.74 + 0.26 * lift)),
      flash
    );
    const pool2 = 10 + lift * 24;
    ground.set(
      shifted(base, up, 0.22),
      flat,
      pool2,
      pool2,
      pool2,
      4,
      t,
      0.56 * charge + lift * 0.52,
      0.14 + 0.6 * swell
    );
    const air = charge * (0.64 + 0.09 * lift + 0.81 * flash + 0.43 * collect + 0.27 * wind) * (1 - 0.9 * s(4.54, 4.69));
    const intake = 0.92 * s(0, 0.085) * (1 - s(0.75, 0.91));
    diffuse.set(
      shifted(g, view, -0.064),
      face,
      1.46 * size,
      1.11 * size,
      size,
      5,
      t,
      Math.max(air, intake),
      0.46 + flash
    );
    const tipFlash = s(0.23, 0.51) * (1 - s(0.9, 1.22));
    tip.set(
      shifted(g, dir, Math.min(1.5, reveal) * bladeScale).addScaledVector(view, -0.045),
      face,
      0.67 + 3.8 * collect,
      0.42 + 2.9 * collect,
      1,
      0,
      t,
      tipFlash * 0.6 + 0.23 * collect + 0.36 * ignite
    );
    flare2.set(
      shifted(g, view, -0.082),
      face,
      0.77 + lift * 15 + size * (0.66 * collect + 0.54 * pressure),
      0.5 + lift * 3 + size * 0.17 * (pressure + collect),
      1,
      0,
      t,
      charge * (0.08 + 0.11 * lift) + 0.31 * ignite + 0.12 * pressure + (0.65 - 0.54 * s(4.55, 4.69)) * flash
    );
    if (t >= swing + 0.054 && t < 10.01) {
      const localAge = Math.max(0, Math.min(age, 9.36 - hit));
      const mark = Math.min(length, z + Math.max(0, localAge - 0.684) * 93);
      const rush = s(eruption - 0.045, eruption + 0.86);
      const reach = lerp(mark, length, rush);
      const distance = Math.min(length, age >= 0 ? Math.min(reach, Math.max(z, fall)) : reach);
      const foot = B(0, y - 0.08, distance);
      const depth = Math.max(12, foot.clone().sub(cam).dot(front2));
      const hold = 1 - s(7.2, 9.32);
      const slender = 0.016 + 0.65 * Math.exp(-2.31 * localAge) + 0.334 * Math.exp(-0.65 * localAge);
      const height2 = Math.max(19, depth * (0.51 + 0.27 * hold + 0.54 * slender), cast.height * 1.27 * rush);
      keel.set(
        shifted(foot, up, height2 * 0.5),
        frame,
        depth * 0.365,
        height2,
        1,
        0,
        t,
        s(swing + 0.054, hit - 0.018),
        t < 9.36 ? slender : 0.031
      );
    }
    strike.set(
      B(0, 0, 3.1),
      frame,
      1,
      1,
      1,
      13,
      age,
      smooth(-0.027, 0.022, age) * (1 - smooth(0.98, 1.31, age)),
      0
    );
    recoil.set(
      B(0, 0, 4.8),
      frame,
      1.36,
      1.36,
      1.36,
      13,
      ae,
      smooth(-0.016, 0.03, ae) * (1 - smooth(1.14, 1.48, ae)),
      1
    );
    ash3.set(base, frame, 1, 1, 1, 19, t, smooth(0, 0.06, ae) * (1 - s(8.76, 9.24)));
    if (ash3.mesh.visible) {
      const cameraAxis = new T12.Vector3();
      cameraAxis.setFromMatrixColumn(f.camera.matrixWorld, 0);
      ash3.right.value.set(cameraAxis.dot(side), cameraAxis.y, cameraAxis.dot(front2));
      cameraAxis.setFromMatrixColumn(f.camera.matrixWorld, 1);
      ash3.up.value.set(cameraAxis.dot(side), cameraAxis.y, cameraAxis.dot(front2));
    }
    const height = (9 + 14 * sweep + 68 * advance) * (1 + 0.18 * bell(ae, 0.11, 0.083));
    edge.set(
      B(0, y + 0.423 * height, z),
      frame,
      height * 1.94,
      height,
      1,
      2,
      t,
      attack,
      0.22 + 0.71 * bell(age, 0.07, 0.14)
    );
    const swellWake = 1 + bell(age, 0.116, 0.13) * 0.36;
    wake2.set(
      B(0, 0, 1.15),
      frame,
      (8 + advance * 19) * swellWake * wakeSpan,
      (9 + advance * 17) * swellWake * (1 - 0.87 * shear),
      Math.max(1, z + 8),
      9,
      t,
      t < 5.47 ? 0.68 * smooth(-0.047, 0.034, age) : 0
    );
    const quiet = smooth(0.31, 0.77, age);
    const linePower = 0.83 - 0.42 * quiet + 0.38 * s(5.6, 5.66) + 0.25 * s(6.28, 6.64);
    const len = age < 0 ? Math.max(1, z + 8) : Math.max(1, fall);
    incision.set(
      start,
      frame,
      riftWidth,
      1,
      1,
      17,
      t,
      smooth(-0.022, 0.045, age) * (1 - smooth(0.22, 1.48, ae)),
      len
    );
    plow2.set(start, frame, 1, 1, 1, 18, age, smooth(-0.021, 0.019, age) * (1 - smooth(1.25, 1.81, age)), len);
    cut.set(
      B(0, 0.062, 0.5 * len + 1.2),
      flat,
      (5.95 + advance * 2.67) * riftWidth,
      len,
      1,
      3,
      t,
      t < 7.99 ? smooth(-0.046, 0.076, age) * linePower : 0
    );
    const crest = 21 + open * 0.51;
    breach.set(
      B(0, 0.423 * crest * eruptionHeight, open),
      frame,
      2.43 * crest,
      crest * eruptionHeight,
      1,
      2,
      t,
      smooth(0, 0.055, ae) * (1 - smooth(0.27, 0.69, ae)) * 0.78,
      1.41
    );
    surge.set(
      B(0, 0.46, open * 0.5 + 1),
      flat,
      22 + open * 0.039,
      open,
      1,
      3,
      t,
      smooth(0, 0.12, ae) * (1 - smooth(0.18, 1.29, ae)) * 0.67,
      1
    );
    const travel = 32 + 62 * smooth(0, 0.66, ae), rise = (28 + 43 * smooth(0, 0.43, ae)) * eruptionHeight;
    detonation.set(
      B(0, 0.4 * rise, travel),
      frame,
      travel * 3.63,
      rise,
      1,
      11,
      ae,
      smooth(-0.025, 0.05, ae) * (1 - smooth(0.69, 1.44, ae))
    );
    quarry.update(f.t);
    particles.update(t);
    stones.update(f.t);
    floor.update(spread, age >= 0 ? fall : 0);
    trench3.set(
      start,
      frame,
      spread,
      lerp(0.112, 1, rupture),
      fall / length,
      base.y,
      age,
      age >= 0 ? fall / length : 0,
      eruption - hit
    );
  }
  function collectedLength(f, t) {
    if (f.marks.extent?.z > 0) return f.marks.extent.z;
    const age = Math.max(0, t - hit), p = clamp(age / 0.684, 0, 1);
    return lerp(
      Math.min(length, 5 + p * (49 + p * 97) + Math.max(0, age - 0.684) * 93),
      length,
      smooth(-0.04, 0.18, t - eruption)
    );
  }
  const off = () => {
    floor.update(0, 0);
    stones.update(0);
  };
  h.root.userData.off = off;
  const previous = h.scene.onBeforeRender;
  const before = function(...args) {
    if (!h.root.visible) off();
    previous.apply(this, args);
  };
  h.scene.onBeforeRender = before;
  function dispose() {
    if (h.root.userData.off === off) delete h.root.userData.off;
    if (h.scene.onBeforeRender === before) h.scene.onBeforeRender = previous;
    restoreLight();
    quarry.dispose();
    particles.dispose();
    stones.dispose();
    floor.dispose();
    sheets.dispose();
    art.dispose();
    for (let i = 0; i < 16; i++) {
      colors[i] = originalColors[i];
      lamps[i] = originalLamps[i];
    }
  }
  return { draw, dispose };
}
export {
  create,
  parameters
};
