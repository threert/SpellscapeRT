// ThreeRT VFX · Singularity · https://vfx.threert.dev/singularity
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:index.ts
import { fetchAsset as fetch2 } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "hole/" + name;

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

// gallery:shared/cosmic/common.ts
import { fetchAsset as fetch, PackLoader } from "../../src/fx/media.ts";
import * as T from "three/webgpu";
import { cameraFar, cameraNear, perspectiveDepthToViewZ, viewportDepthTexture, wgslFn } from "three/tsl";
var assets = assetUrl("fx/cosmic/assets/");
var TAU = 2 * Math.PI;
var deg = TAU / 360;
var clamp = (t) => Math.min(1, Math.max(t, 0));
var smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var lerp = (a, b, t) => a + (b - a) * t;
var tick = (t) => {
  const exact = Math.round(60 * t) / 60;
  return Math.abs(t - exact) < 1e-5 ? exact : t;
};
var v3 = (x = 0, y = 0, z2 = 0) => new T.Vector3(x, y, z2);
var up = v3(0, 1, 0);
function dice(key) {
  let s = Math.imul(key, 2654435761) + 69069 | 1;
  return (lo = 0, hi = 1) => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return lo + (hi - lo) * (s & 16777215) / 16777216;
  };
}
function dotNet(seed) {
  const a = new Int32Array(56), M = 2147483647;
  let mj = 161803398 - Math.abs(seed), mk = 1;
  a[55] = mj;
  for (let i2 = 1; i2 < 55; i2++) {
    const j2 = i2 * 21 % 55;
    a[j2] = mk;
    mk = mj - mk;
    if (mk < 0) mk += M;
    mj = a[j2];
  }
  for (let k = 0; k < 4; k++)
    for (let j2 = 1; j2 < 56; j2++) {
      a[j2] -= a[1 + (j2 + 30) % 55];
      if (a[j2] < 0) a[j2] += M;
    }
  let i = 0, j = 21;
  return () => {
    if (++i === 56) i = 1;
    if (++j === 56) j = 1;
    let v = a[i] - a[j];
    if (v === M) v--;
    if (v < 0) v += M;
    a[i] = v;
    return Math.fround(v / M);
  };
}
async function bytes(name) {
  const data = await fetch(assets + name);
  if (!data.ok) throw Error("Missing " + name);
  return new Uint8Array(await data.arrayBuffer());
}
var code = (source2) => wgslFn(source2);
var Cast = class {
  root = new T.Group();
  layers = [];
  held = /* @__PURE__ */ new Set();
  disposed = false;
  host;
  // The recording begins before the throw. Frontier paths use release age.
  offset = 0;
  at(age) {
    return this.host.at(this.offset + age);
  }
  // A single copy each for the mirror and main views, made after opaque geometry.
  depth = viewportDepthTexture();
  eye = perspectiveDepthToViewZ(this.depth.r, cameraNear, cameraFar).negate();
  constructor(host) {
    this.host = host;
    host.root.add(this.root);
    this.root.name = host.id === "field" ? "Celestial Downpour" : "Singularity";
  }
  hold(item) {
    if (this.disposed) {
      item.dispose();
      throw Error("The cosmic effect has been released");
    }
    this.held.add(item);
    return item;
  }
  async texture(name) {
    const t = this.hold(await new PackLoader().loadAsync(assets + name + ".png"));
    t.name = name;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  async noise3D(name, rg = false) {
    const array = await bytes(name + ".bin");
    if (array.byteLength !== 112 ** 3 * (rg ? 2 : 4)) throw Error("Bad volume " + name);
    const tex = this.hold(new T.Data3DTexture(array, 112, 112, 112));
    tex.name = name;
    tex.format = rg ? T.RGFormat : T.RGBAFormat;
    tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  material(name, fragment, blend = "over") {
    const m = this.hold(new T.MeshBasicNodeMaterial());
    m.name = name;
    m.toneMapped = false;
    m.fog = false;
    if (blend === "solid") m.colorNode = fragment;
    else {
      m.fragmentNode = fragment;
      m.transparent = true;
      m.depthWrite = false;
      m.side = T.DoubleSide;
      m.forceSinglePass = true;
      m.blending = T.CustomBlending;
      m.blendSrc = T.OneFactor;
      m.blendDst = blend === "add" ? T.OneFactor : blend === "post" ? T.ZeroFactor : T.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = T.ZeroFactor;
      m.blendDstAlpha = T.OneFactor;
    }
    return m;
  }
  mesh(geo, m, order = 0, parent = this.root) {
    const mesh = new T.Mesh(this.hold(geo), m);
    mesh.name = m.name;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }
  draw(f2) {
    const local = { ...f2, t: tick(f2.t - this.offset) };
    for (const layer of this.layers) layer(local);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.layers.length = 0;
    for (const item of this.held) item.dispose();
    this.held.clear();
    if (this.depth.value !== this.depth.defaultFramebuffer) this.depth.value.dispose();
    this.root.clear();
  }
};

// gallery:hole.ts
import * as T8 from "three/webgpu";
import {
  cameraPosition as cameraPosition5,
  cameraViewMatrix,
  cameraWorldMatrix as cameraWorldMatrix4,
  modelWorldMatrixInverse,
  normalWorld as normalWorld2,
  positionGeometry as positionGeometry5,
  positionWorld as positionWorld3,
  positionView as positionView3,
  sampler as sampler4,
  screenCoordinate as screenCoordinate2,
  texture as texture5,
  texture3D,
  uniform as uniform6,
  uv as uv3,
  vec3 as vec32,
  vec4 as vec45
} from "three/tsl";

// gallery:stage/frontier/paths.ts
import { Vector3 as Vector32 } from "three/webgpu";
var times = {
  recover: 0.45,
  open: 0.7,
  hold: 1.05,
  surge: 2.75,
  collapse: 4.05,
  quiet: 4.5,
  flash: 4.9,
  clear: 2.3
};
var us = (t) => Math.round(t * 1e6);
var sec = (u) => u / 1e6;
var clock = (t) => sec(us(t));
var worldUp = new Vector32(0, 1, 0);
var chord = [
  [-20, 15, 1.31, 1.46],
  [-4, 32, 1.52, 1.65],
  [13, 20, 1.26, 1.84],
  [-13, -5, 2.14, 2.07],
  [6, 10, 1.07, 2.16],
  [18, 1, 1.66, 2.37],
  [-24, 5, 1.94, 2.58],
  [-6, 7, 1.36, 2.79],
  [1, -1, 2.28, 3.01],
  [-10, -12, 1.82, 3.22],
  [9, 21, 1.56, 3.35],
  [-16, 19, 1.42, 3.57],
  [13, -6, 1.68, 3.81],
  [-3, 15, 1.22, 3.93],
  [5, -14, 3.12, 4.38]
];
function fieldPaths() {
  const yaw = 49.73 * Math.PI / 180;
  const forward = new Vector32(Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new Vector32().crossVectors(forward, worldUp);
  return chord.map(([x, z2, radius, due], i) => {
    const duration = i === 14 ? 1.55 : 1.06 + 0.22 * (i * 0.437 % 1);
    const goal = forward.clone().multiplyScalar(32 + z2).addScaledVector(right, x);
    const axis2 = right.clone().multiplyScalar(0.8 + 0.17 * Math.sin(i * 4.761)).add(worldUp).addScaledVector(forward, 0.31 + 0.18 * Math.cos(i * 3.4)).normalize();
    return { number: i + 1, due, start: clock(due - duration), duration: clock(duration), radius, goal, axis: axis2 };
  });
}
function locate(path, at, result = new Vector32()) {
  const u = Math.min(1, Math.max(0, (at - path.start) / path.duration));
  if (path.from) return result.lerpVectors(path.from, path.goal, 1 - (1 - u) ** 2.4);
  return result.copy(path.goal).addScaledVector(worldUp, path.radius * 0.55).addScaledVector(path.axis, (1 - u) * (48 + 8 * path.radius) * (1 + 0.23 * u));
}
function panel(path, at) {
  const normal = path.axis.clone().setY(0).normalize();
  return {
    center: locate(path, at),
    normal,
    across: new Vector32().crossVectors(worldUp, normal),
    width: 8,
    height: 9
  };
}
function intersect(path, wall) {
  const tmp = new Vector32();
  const d = (t) => locate(path, t, tmp).sub(wall.center).dot(wall.normal);
  let lo = path.start, hi = path.due;
  const head = d(lo);
  if (head * d(hi) > 0 || Math.abs(path.axis.dot(wall.normal)) < 1e-8) return;
  for (let i = 0; i < 42; i++) {
    const mid = (lo + hi) / 2;
    if (d(mid) * head > 0) lo = mid;
    else hi = mid;
  }
  const point = locate(path, hi);
  tmp.copy(point).sub(wall.center);
  if (Math.abs(tmp.y) > wall.height / 2 || Math.abs(tmp.dot(wall.across)) > wall.width / 2) return;
  return {
    at: clock(hi),
    point,
    normal: wall.normal.clone().multiplyScalar(head < 0 ? -1 : 1),
    surface: "wall"
  };
}
function buildPaths(scene, run, capture, obstacle) {
  if (scene === "hole") {
    const find = (key) => capture?.stages.find((s) => s.stage === key)?.center;
    const from = new Vector32(...find("Fly") ?? [0.64, 3.5, -0.32]);
    const goal = new Vector32(...find("Hold") ?? [14.79, 7.33, -14.44]);
    const at = run === "delayed" ? 5.65 : times.flash;
    const hit = run === "silent" ? void 0 : { at, point: goal.clone(), normal: worldUp.clone(), surface: "air" };
    const path = {
      number: 1,
      start: 0,
      from,
      goal,
      axis: from.clone().sub(goal).normalize(),
      duration: times.open,
      due: times.flash,
      radius: 1,
      hit
    };
    return { paths: [path], wall: void 0 };
  }
  const flights = fieldPaths();
  const wall = run === "wall" ? obstacle ?? panel(flights[14], 3.5) : void 0;
  if (run === "recorded" && capture?.hits.length !== flights.length)
    throw Error("15 recorded contacts required");
  const paths = flights.map((p2) => {
    if (run === "recorded") {
      const row = capture.hits.find((h) => h.number === p2.number);
      if (!row || row.when < row.start || !Number.isFinite(row.when))
        throw Error("Invalid contact " + p2.number);
      const axis2 = new Vector32(...row.axis).normalize();
      return {
        ...p2,
        start: clock(row.start),
        duration: clock(row.duration),
        radius: row.radius,
        goal: new Vector32(...row.goal),
        axis: axis2,
        hit: {
          at: clock(row.when),
          point: new Vector32(...row.point),
          normal: row.above ? axis2.clone() : worldUp.clone(),
          surface: row.above ? "air" : "ground"
        }
      };
    }
    const hit = wall && intersect(p2, wall);
    return {
      ...p2,
      hit: hit ?? { at: p2.due, point: p2.goal.clone(), normal: worldUp.clone(), surface: "ground" }
    };
  });
  return { paths, wall };
}

// gallery:orbits.ts
var f = Math.fround;
var sat = (v) => Math.min(1, Math.max(0, v));
function integrate(o, p2, delay = 0) {
  let theta = p2.theta, tumble = 0;
  const k = sat((p2.orbit - o.min) / (o.max - o.min));
  const deg2 = Math.PI / 180;
  return o.steps.map((s, i) => {
    if (!i) return { theta: theta * deg2, r: 0, size: 0, tumble: 0 };
    const age = s[1], dt = s[2];
    const [, , , spin, c] = o.steps[i - delay];
    const a = sat((age - p2.delay) / o.arrive);
    const pull = sat(1.6 * c - 0.6 * k);
    const keep = 1 - pull * pull;
    const r = (p2.start + (p2.orbit - p2.start) * (1 - (1 - a) ** 3)) * keep;
    theta = f(theta + f(o.speed / Math.max(0.6, r) ** 1.15 * spin * (1 + 4 * pull) * dt));
    tumble += deg2 * o.tumble * (0.5 + p2.size) * dt * (1 + 3 * pull);
    return { theta: theta * deg2, r, size: p2.size * sat(4 * a) * keep, tumble };
  });
}
function locateOrbit(o, t) {
  const s = o.steps;
  let i = 0, end = s.length - 1;
  while (i + 1 < end) {
    const mid = i + end >> 1;
    if (s[mid][0] <= t) i = mid;
    else end = mid;
  }
  return { i, u: sat((t - s[i][0]) / (s[i + 1][0] - s[i][0])) };
}

// gallery:quasar.ts
var core = code(`
fn quasarCore(coord:vec2f, axis:vec3f, eye:vec3f, _BH:vec4f, contraction:f32, exposedWater:f32, Streak:texture_2d<f32>, Vein:texture_2d<f32>, smp:sampler) -> vec4f {
  let _BandFreq=26.;
  let _Bands=0.6;
  let _GlowFall=4.;
  let _GlowGain=0.3;
  let _HaloFall=3.6;
  let _HaloGain=1.;
  let _HaloSize=0.42;
  let _Horizon=0.2;
  let _InnerArc=1.3;
  let _InnerSwirl=0.4;
  let _Lopsided=0.35;
  let _RingGain=3.2;
  let _RingWidth=0.013;
  let _Speed=0.35;
  let _Twist=0.55;
  let _VeinGain=0.1;
  let _WarmSide=0.75;
  let _Color=vec3f(2.,2.4,3.);
  let _ColorDark=vec3f(0.12,0.08,0.7);
  let _ColorMid=vec3f(0.75,0.42,2.4);
  let _ColorWarm=vec3f(2.6,0.95,0.7);
  let _InnerColor=vec3f(0.04,0.07,0.2);
  let _InnerRim=vec3f(0.3,0.6,1.5);
  var open:f32= _BH.x;var energy:f32= _BH.y;var t:f32= _BH.w;
  var p:vec2f= coord;
  var r:f32= length(p);
  var R:f32= _Horizon * open * max(1.,_BH.z);
  var aa:f32= max(length(vec2f(dpdx(r),dpdy(r))) * .73, 1e-4);
  var hole:f32= 1. - smoothstep(R - aa, R + aa, r);
  var x:f32= max(r - R, 0.);
  var ang:f32= atan2(p.y, p.x) / 6.2831853;
  var lr:f32= log(max(r, 1e-3));
  var s1:f32= textureSample(Streak,smp,vec2f(ang * 2. + lr * _Twist + t * _Speed, lr * 0.9 - t * _Speed * 0.3)).r;
  var s2:f32= textureSample(Streak,smp,vec2f(ang * 3. - lr * _Twist * 0.5 + t * _Speed * 1.7 + 0.37, lr * 1.7 + t * _Speed * 0.2)).r;
  var streak:f32= s1 * 0.65 + s2 * 0.55;
  var lop:f32= 1. - _Lopsided * (0.5 + 0.5 * cos((ang - 0.08) * 6.2831853));
  var rd:f32= (r - R - _RingWidth*.39) / max(_RingWidth * (.237 + .026 * energy), aa);
  var ring:f32= .75 * exp2(-rd*rd*1.33) + .027 * exp(-x / max(_RingWidth * 1.21, 1e-4));
  var band:f32= saturate(x / max(_HaloSize, 1e-3));
  var halo:f32= pow(1. - band, _HaloFall) * (0.22 + 1.6 * streak * streak) * lop;
  var glow:f32= exp(-x * _GlowFall);
  var hot:f32= ring * _RingGain * (0.7 + 0.3 * lop);
  var bands:f32= 1. + _Bands * (pow(0.5 + 0.5 * sin(log(x + 0.015) * _BandFreq - t * 0.5), 3.) * 1.6 - 0.5);
  var caustic:f32= textureSample(Streak,smp,vec2f(ang * 7. + lr * _Twist * 1.8 + t * _Speed * 1.55, lr * 4. + s2 * .25)).r;
  var mid:f32= halo * _HaloGain * bands * (.25 + .77 * smoothstep(.16,.83,caustic));
  var outer:f32= glow * _GlowGain;
  var sideW:f32= 0.5 + 0.5 * cos((ang - 0.08) * 6.2831853);
  var ramp:vec3f= mix(_ColorWarm, _ColorMid, smoothstep(0.18, 0.62, band));
  ramp = mix(ramp, _ColorDark * 3., smoothstep(0.55, 1., band));
  ramp *= mix(vec3f(1., 1., 1.), mix(vec3f(0.7, 0.95, 1.4), vec3f(1.35, 0.85, 0.7), sideW), _WarmSide);
  var violet:vec3f=mix(vec3f(.75,.3,1.27),vec3f(.31,.066,.72),smoothstep(.04,.65,band));
  var col:vec3f= _Color * hot * vec3f(1.15,.91,1.12) + (ramp*.11+violet*.54)*mid + _ColorDark*outer*.29;
  var lace:f32=exp2(-abs(x-.029-.002*caustic)*245.)*(.075+.32*streak);
  col+=vec3f(.75,.47,1.42)*lace+violet*exp2(-x*33.)*(.135+.21*streak);

  var sky:vec2f=vec2f(dot(p,vec2f(axis.y,-axis.x)),dot(p,axis.xy))/max(.015,R);
  var wing:f32=abs(sky.x);

  var crown:f32=length(sky)-1.194;
  var plane:f32=abs(sky.y)-(.161+.039*wing);
  var merger:f32=saturate(.5+.5*(plane-crown)/.67);
  var bend:f32=mix(plane,crown,merger)-.67*merger*(1.-merger);
  var uvx:f32=atan2(sky.x,abs(sky.y)+.001)*.159155;
  var grain:f32=textureSample(Streak,smp,vec2f(uvx*4.-.48*t,bend*2.7+.029*sin(t*2.4+sky.x*4.))).r;
  var arcGate:f32=axis.z*smoothstep(.042,.21,abs(sky.y))*(1.-smoothstep(1.09,1.92,wing));
  var lower:f32=smoothstep(-.35,.18,sky.y);
  var flare:f32=.45+.55*lower;
  var stepR:f32=clamp(length(vec2f(dpdx(bend),dpdy(bend))),.001,.08);
  var v:f32=(bend+.009*(grain-.5)+.004*cos(8.*sky.x+t*2.6))/(1.+.74*smoothstep(.3,1.16,wing));
  var widths:vec4f=vec4f(.013,.006,.008,.0045);
  var offsets:vec4f=v-vec4f(-.019,-.066,.032,.089);
  var invw:vec4f=inverseSqrt(widths*widths+.29*stepR*stepR);
  var fils:vec4f=exp2(-offsets*offsets*invw*invw)*widths*invw;
  var pin:f32=fract(v*30.+.14*grain+.056*sin(uvx*31.-t*2.31))-.5;
  var feather:f32=exp2(-pin*pin*39.)*(1.-smoothstep(.012,.03,stepR));
  var mist:f32=exp2(-v*v*157.);
  var echo:vec3f=vec3f(1.27,.96,.88)*(fils.x*2.22+fils.y*.94+mist*(.31+.78*feather));
  echo+=vec3f(.94,.61,1.41)*(fils.z+fils.w*.73+exp2(-v*v*45.)*(.14+.26*feather));
  col*=1.-.49*exp2(-abs(bend+.097)*54.)*arcGate;
  col+=echo*flare*(.54+.72*grain)*arcGate*(1.-smoothstep(.2,.82,contraction));
  col *= sqrt(max(energy,0.)) * open * (1. - hole) * (1. - smoothstep(0.72, 1., r));

  var q:f32= saturate(r / max(R, 1e-3));
  var n:vec2f= p / max(r, 1e-4);
  var inner:vec3f= _InnerColor * (0.3 + 1.4 * q * q) * (0.75 + 0.45 * n.y * q);
  inner += _InnerRim * pow(q, 6.) * (0.45 + 0.55 * (1. - sideW));
  var sIn:f32= textureSample(Streak,smp,vec2f(ang * 2. + q * 0.9 - t * _Speed * 0.5, q * 0.6 + t * 0.03)).r;
  inner += mix(_ColorMid, _InnerRim, sIn) * sIn * sIn * q * q * _InnerSwirl;
  var arcMask:f32=pow(saturate(dot(n,vec2f(.507,-.862))),5.5);
  var bow:f32=(q-.866-.034*n.x)/max(.0023+.0041*arcMask,aa*.83/max(R,.001));
  var arc:f32=exp2(-bow*bow)*arcMask;
  var vuv:vec2f= p / max(R, 1e-3) * 0.5;
  var cs:f32= cos(t * 0.25);var sn:f32= sin(t * 0.25);
  vuv = vec2f(vuv.x * cs - vuv.y * sn, vuv.x * sn + vuv.y * cs) * 0.5 + 0.5;
  var vein:f32= textureSample(Vein,smp,vuv).r;
  inner += _ColorMid * vein * _VeinGain * smoothstep(0.2, 1., q);
  var umbra:vec3f=inner*vec3f(.12,.065,.088)*(.12+.46*q*q*q);
  umbra+=vec3f(.032,.016,.076)*pow(q,13.);
  umbra+=_ColorWarm*vec3f(.31,.53,1.06)*arc*_InnerArc;
  col += umbra * hole * .09 * saturate(energy) * saturate(open * 2.);
  let wet=mix(mix(.24,1.,exposedWater),1.,smoothstep(-.1,.01,eye.y));
  return vec4f(col * vec3f(1.42,1.34,1.27)*wet, hole * saturate(open * 4.));
}
`);
var disc = code(`
fn quasarDisc(coord:vec2f, world:vec3f, eye:vec3f, _BH:vec4f, _BHSphere:vec4f, exposedWater:f32, gain:f32, Streak:texture_2d<f32>, Dot:texture_2d<f32>, smp:sampler) -> vec4f {
  let _ArmSharp=2.2;
  let _ArmTwist=0.55;
  let _Arms=0.75;
  let _Doppler=0.8;
  let _DopplerAngle=0.25;
  let _DotGain=1.2;
  let _EdgeGain=4.5;
  let _Falloff=2.4;
  let _Gain=0.7;
  let _Inner=0.135;
  let _RingFreq=46.;
  let _RingGain=1.5;
  let _SaucerGain=3.6;
  let _SaucerR=0.3;
  let _Speed=0.5;
  let _Twist=0.9;
  let _Color=vec3f(2.2,2.,2.8);
  let _ColorCool=vec3f(0.25,0.7,1.6);
  let _ColorDark=vec3f(0.1,0.07,0.75);
  let _ColorMid=vec3f(0.6,0.32,1.7);
  let _ColorWarm=vec3f(2.4,0.85,0.65);
  let _Tiling=vec3f(2.,1.1,0.);
  var open:f32= _BH.x;var energy:f32= _BH.y;var t:f32= _BH.w;
  var r:f32= length(coord);
  var radius:f32=max(.003,min(1.08,open));
  var inner:f32= _Inner*1.245*radius;
  var ang:f32= atan2(coord.y, coord.x) / 6.2831853;
  var lr:f32= log(max(r/radius, 1e-3));

  var reach:f32= min(.994,radius*.795);
  var span:f32= saturate((reach - r) / max(reach - inner, 1e-3));
  var body:f32= pow(span, _Falloff) * smoothstep(inner * 0.92, inner * 1.2, r);
  var u:f32= ang * _Tiling.x + lr * _Twist - t * _Speed;
  var s1:f32= textureSample(Streak,smp,vec2f(u, lr * _Tiling.y)).r;
  var s2:f32= textureSample(Streak,smp,vec2f(ang * (_Tiling.x + 1.) + lr * _Twist * 1.4 - t * _Speed * 1.8 + 0.31, lr * _Tiling.y * 1.9 + 0.5)).r;
  var shear:f32= ang * 5. + lr * (_Twist * 2.2) - t * _Speed * 1.73 + span*.62*sin(t*2.63);
  var filament:f32= textureSample(Streak,smp,vec2f(shear + s2*.13, lr * _Tiling.y * 3.7 + s1*.31)).r;
  var stream:f32= smoothstep(.22,.81,filament*.69+s2*.31);
  var streak:f32= (0.15 + 1.25 * s1 * (0.45 + s2)) * (.63 + .86 * stream);

  var armPhase:f32= ang * 2. + lr * _ArmTwist - t * _Speed * 0.6;
  var arm:f32= pow(max(.000001,0.5 + 0.5 * cos(armPhase * 6.2831853)), _ArmSharp);
  var arms:f32= mix(1., arm * 1.7, _Arms * smoothstep(inner * 1.6, inner * 4., r));
  var dots:f32= textureSample(Dot,smp,vec2f(u * 2., lr * 3.1)).r;
  dots = smoothstep(0.55, 0.95, dots) * _DotGain * sqrt(span) * (0.35 + arm);
  var I:f32= (body * streak * arms + dots * smoothstep(inner, inner * 2., r)) * _Gain * energy;
  var heat:f32= pow(span, 3.);
  var dop:f32= cos((ang - _DopplerAngle) * 6.2831853);
  var tint:vec3f= mix(vec3f(1., 1., 1.), mix(vec3f(1.4, 0.8, 0.65), vec3f(0.7, 0.95, 1.45), 0.5 + 0.5 * dop), _Doppler);
  var dopI:f32= 1. + 0.35 * _Doppler * dop;
  var grade:vec3f= mix(_ColorDark, _ColorMid, saturate(span * 2.2));
  grade = mix(grade, _ColorWarm, smoothstep(0.35, 0.75, span));
  var col:vec3f= mix(grade, _Color, heat) * tint * I * dopI;

  var rr:f32=r/radius;var seed:f32=ang*6.2831853;
  var px:f32=clamp(length(vec2f(dpdx(rr),dpdy(rr))),.0003,.16);
  var phase:f32=seed*3.-t*1.94+lr*8.3;
  var wave:f32=sin(phase)+.46*sin(seed*7.+lr*11.-t*3.17);
  var rip:f32=rr+.0027*wave+.002*(s1-.5);
  var veil:f32=.23+.48*s1+.22*s2+.31*stream;
  var sr:f32=_SaucerR*1.93;
  var belt:f32=Yarn(rip-.293,.065,px);
  var peach:f32=Yarn(rip-.361,.043,px);
  var selvedge:f32=Yarn(rip-.454,.061,px);
  var comb:f32=fract(rip*33.+.065*wave+.164*s1)-.5;
  var silk:f32=Yarn(comb/33.,.0031,px);
  var satin:f32=Yarn((fract(rip*53.1+.18*s2-.09*sin(phase))-.5)/53.1,.0015,px);
  var breakUp:f32=.60+.25*cos(phase+rr*69.)+.22*stream;
  var warp:f32=sin(seed*2.-t*1.31+rr*24.)*.0045;
  var hot:f32=Yarn(rip-.252,.0052,px)+.49*Yarn(rip-.279+warp,.0029,px);
  var cool:f32=Yarn(rip-.314-warp,.0029,px)+.72*Yarn(rip-.332,.0041,px);
  var pearl:vec3f=vec3f(1.45,1.12,1.02);var lilac:vec3f=vec3f(.74,.47,1.24);
  var colour:vec3f=mix(pearl,lilac,smoothstep(.277,.43,rip));
  var field:f32=(.151*belt+.052*peach+.034*selvedge)*(.41+.84*veil);
  var drift:f32=.5+.5*sin(seed*4.-t*2.56+lr*21.+filament*4.);
  var fil:f32=(.79*belt+.29*peach+.19*selvedge)*(silk*.75+satin*(.46+drift))*breakUp;
  var spun:vec3f=colour*((field+fil)*_SaucerGain)+_EdgeGain*(pearl*hot*.83+lilac*cool*.49)*(.48+.48*veil);
  var radial:f32=rip+smoothstep(.33,.64,rip)*(.0053*wave+.0067*(s2-.5));
  var shell:f32=.5+.5*cos(seed*2.-t*.85+radial*41.+s1*5.);
  var wisp:f32=.18+.65*shell*shell+.47*drift;
  var edge:f32=Yarn(radial-sr*.953,.00179,px)+.77*Yarn(radial-.476+warp,.00195,px)+.49*Yarn(rip-.408,.00193,px);
  var fade:f32=1.-smoothstep(.55,.768,rr);

  var winding:f32=(radial-.4)*(1.68-radial)*_RingFreq;
  var hf:f32=Yarn((fract(winding+.17*wave+.26*filament)-.5)/max(10.,(2.08-2.*radial)*_RingFreq),.00136,px);
  var twin:f32=Yarn((fract(radial*68.+.51*s1+.14*cos(phase))-.5)/68.,.00097,px);
  var fringe:f32=Yarn(radial-.624+warp,.00194,px)+.58*Yarn(radial-.692,.00117,px);
  var dust:f32=smoothstep(.357,.54,rr)*fade*(.036+(.47*hf+.38*twin+.88*fringe)*wisp);
  var mote:f32=pow(saturate(dots*.81),2.)*smoothstep(.36,.45,rr)*fade;
  spun+=vec3f(1.15,.95,1.62)*mote*(.37+drift);
  var outer:vec3f=mix(lilac,_ColorCool,smoothstep(.56,.9,rip)*.51);
  spun+=outer*(dust+.74*wisp*edge)*_RingGain*(.18+.87*veil)*(.72+.35*cos(phase+rr*23.));
  col=col*.19+spun*mix(vec3f(1.,1.,1.),tint,.23)*(.95+.09*dop)*sqrt(energy);

  var ro:vec3f= eye;var to:vec3f= world - ro;
  var dist:f32= length(to);
  var rd:vec3f= to / max(dist, 1e-4);
  var oc:vec3f= _BHSphere.xyz - ro;
  var along:f32= dot(oc, rd);
  var miss:f32= sqrt(max(dot(oc, oc) - along * along, 0.));
  var behind:f32= step(along, dist);
  col *= mix(1., smoothstep(_BHSphere.w * 0.97, _BHSphere.w * 1.08, miss), behind);

  var inFront:f32=(1.-behind)*(1.-smoothstep(.77,1.23,miss/max(_BHSphere.w,.0001)));
  col*=1.-inFront*smoothstep(.265,.395,rr)*.972;
  var peak:f32= max(col.x,max(col.y,col.z));
  col *= (.79 + .19 * stream)/(1. + .148 * peak);
  var gate:f32=smoothstep(.24,2.7,dist)*(1.-smoothstep(.693,.806,rr));
  let wet=mix(mix(.42,1.,exposedWater),1.,smoothstep(-.1,.01,eye.y));
  return vec4f(col * gate * saturate(open * 3.) * vec3f(1.48,1.40,1.28)*wet*gain, 1.);
}
fn Yarn(offset:f32,width:f32,px:f32)->f32{
  var w2:f32=width*width+.26*px*px;
  return exp2(-offset*offset/w2)*width*inverseSqrt(w2);
}
`);

// gallery:shared/cosmic/volume.ts
var gas = code(`
fn bolideGas(eye:vec3f,ray:vec3f,wall:f32,pixel:vec2f,_FallTime:vec4f,_FallAxis:vec4f,grain:texture_3d<f32>,smp:sampler)->vec4f {
  let hit=_FallTime.w>=0.;
  let dir=normalize(ray);
  let addedHalfLength=5.1*(_FallAxis.x-1.);
  let b=select(vec3f(2.43,2.43,6.95+addedHalfLength),vec3f(4.36,3.86,4.36),hit);
  let c=select(vec3f(0.,0.,4.85+addedHalfLength),vec3f(0.,1.51,0.),hit);
  let inv=1./(dir+1e-7);
  let a=(c-eye)*inv;
  let k=b*abs(inv);
  let lo=a-k; let hi=a+k;
  let begin=max(0.,max(lo.x,max(lo.y,lo.z)));
  let end=min(wall,min(hi.x,min(hi.y,hi.z)));
  if(end<=begin){discard;}
  let count=select(24,32,hit);
  let ds=(end-begin)/f32(count);
  let jitter=fract(52.982*fract(dot(pixel,vec2f(.06711,.005838))));
  var s=vec4f(0.);
  for(var j=0;j<count;j++){
    let p=eye+dir*(begin+(f32(j)+jitter)*ds);
    var d:vec4f;
    if(hit){
      // Outside the analytical plume trim the contribution is exactly zero.
      if(p.y< -2.28 || p.y>5.28 || dot(p.xz,p.xz)>18.6624){continue;}
      d=surge(p,_FallTime,_FallAxis,grain,smp);
    }else {
      // Invert the mantle stretch before sampling the authored density.
      let originalZ=p.z+max(0.,p.z-1.6)*(1./_FallAxis.x-1.);
      d=plasma(vec3f(p.xy,originalZ),dir,_FallTime,grain,smp);
    }
    s+=d*ds*(1.-s.a);
    if(s.a>.9995){break;}
  }
  let balance=select(vec3f(1.22,1.024,.954)*_FallAxis.y,vec3f(1.47,1.08,.899),hit);
  return vec4f(min(s.rgb*balance,vec3f(10.)),saturate(s.a))*_FallTime.z;
}
fn field(grain:texture_3d<f32>,smp:sampler,p:vec3f)->vec4f{return textureSampleLevel(grain,smp,p,0.);}
fn plasma(p:vec3f,ray:vec3f,_FallTime:vec4f,grain:texture_3d<f32>,smp:sampler)->vec4f{  var t:f32=_FallTime.x;var seed:f32=_FallTime.y;
  var z:f32=p.z;var rad:f32=length(p.xy);var len:f32=length(p*vec3f(1.,1.,.63));
  var q:vec3f=vec3f(p.xy*.15,z*.041-t*2.12)+seed;
  var a:vec4f=field(grain,smp,q);var b:vec4f=field(grain,smp,q*2.35+a.yxy*.24+vec3f(.23,.45,t*.75));
  var m:f32=.58*a.r+.26*b.g+.16*b.r;
  var h:f32=saturate((z-.2)*.09);
  var throat:f32=1.-.58*smoothstep(.18,7.2,z);
  var fill:f32=saturate(1.11-rad/(1.21*throat)+2.05*(m-.52))*(1.-smoothstep(1.23,2.12,rad/throat));
  var tail:f32=smoothstep(.03,1.29,z)*(1.-smoothstep(1.6,9.5,z+.98*(.5-m)));
  var body:f32=exp2(-12.*abs(len-1.026))*(1.-smoothstep(-1.54,-.91,z));
  var hot:f32=step(-1.5,_FallTime.w)*body*(.68+.92*m)*saturate((z+2.08)*4.5);
  var fire:f32=tail*fill*fill*(.125+.48*m)*exp2(-3.55*h);
  var vapor:f32=tail*fill*(.16+.26*m);
  var fleck:f32=smoothstep(.937,.996,b.g)*smoothstep(.55,1.48,rad)*(1.-smoothstep(1.48,2.28,rad))*tail;
  var col:vec3f=vec3f(.11,.56,1.21)*hot+vec3f(.29,.46,.81)*fire+vec3f(.137,.228,.385)*vapor;
  col+=vec3f(1.26,1.64,1.95)*max(0.,hot-.54)+vec3f(1.25,1.39,1.52)*max(0.,fire-.29);
  var haze:f32=exp2(-4.7*length(vec3f(p.xy,z+1.51)))*smoothstep(-2.12,-1.85,z)*step(-1.5,_FallTime.w);
  col+=vec3f(.23,.59,1.32)*haze;
  var dome:vec3f=vec3f(p.xy,min(z+.12,0.)*.685);
  var sleeve:f32=length(dome)-1.063+.133*(m-.49)+.14*smoothstep(.05,1.86,z);
  var path:f32=1.-smoothstep(.045,.56,abs(dot(vec3f(dome.xy,.685*dome.z),ray)));
  var flare:f32=smoothstep(-1.92,-1.21,z)*(1.-smoothstep(.92,3.57,z+1.5*(.53-m)))*step(-1.5,_FallTime.w);
  var lift:f32=smoothstep(-.85,1.15,z);
  var filaments:f32=smoothstep(.32,.76,m+.17*(b.r-.45));
  var hotRim:f32=exp2(-abs(sleeve)*(14.-4.*lift))*(.49+.75*filaments);
  var outer:f32=exp2(-abs(sleeve-.075)*5.7)*(.27+filaments);
  var lightWrap:vec3f=vec3f(.69,1.38,2.08)*hotRim+vec3f(.088,.37,.94)*outer;
  col+=lightWrap*(.009+1.17*path)*flare*(1.06-.29*lift)*smoothstep(.09,.19,t);
  col+=mix(vec3f(.45,1.46,2.7),vec3f(4.76,1.6,.27),step(.62,a.g))*fleck*.41;
  var coal:f32=smoothstep(.51,1.03,rad/throat)*(1.-smoothstep(1.03,2.06,rad/throat))*smoothstep(.0,1.4,z)*(1.-smoothstep(2.9,8.4,z))*smoothstep(.18,.81,m);
  col+=vec3f(.004,.013,.031)*coal;
  return vec4f(col,.33*vapor+.17*hot+.29*fire+.46*coal);
}
fn surge(p:vec3f,_FallTime:vec4f,_FallAxis:vec4f,grain:texture_3d<f32>,smp:sampler)->vec4f{   var t:f32=_FallTime.x/(1.+.13*_FallTime.w);var seed:f32=_FallTime.y;
  var r:f32=length(p.xz);var h:f32=p.y;var spread:f32=1.-exp(-8.2*t);var cool:f32=smoothstep(.18,.91,t);
  var strike:f32=_FallAxis.z*(.7+.30*_FallTime.w);
  var edge:f32=3.88*(1.-exp(-(5.2+4.1*strike)*t));
  var q:vec3f=(p-vec3f(0.,t*1.79,0.))*(.107-.028*spread)+seed;
  var f:vec4f=field(grain,smp,q);var g:vec4f=field(grain,smp,q*2.55+f.yxy*.16+vec3f(0.,-.19*t,0.));
  var k:vec4f=field(grain,smp,q*5.24+g.xyx*.18+vec3f(0.,-t*.64,0.));
  var n:f32=.44*f.r+.21*g.g+.19*g.r+.16*k.r;
  var radius:f32=.38+1.33*spread+.42*t+strike*(.16+.37*spread)*(1.-smoothstep(.34,.88,t));
  var b:vec3f=vec3f(p.xz,.87*(h-.36-t*1.46-.66*strike*spread*(1.-smoothstep(.34,.88,t))));
  var mass:f32=1.-length(b)/radius+(n-.486)*2.23+(k.g-.52)*.32;
  var baseFog:f32=1.-smoothstep(.31,1.24,t);
  var d:f32=smoothstep(.08,.32,mass)*baseFog;
  var fresh:f32=(1.-smoothstep(.21+.19*n,.79+.19*n,t));
  var flame:f32=smoothstep(.17,.81,mass+.46*(g.r-.4))*fresh*smoothstep(.16,.73,k.r+.3*f.r);
  var folds:f32=exp2(-8.4*abs(mass-.31))*smoothstep(.39,.64,n)*fresh;
  var shock:f32=exp2(-7.4*abs(r-edge+.63*(f.g-.5))-3.5*abs(h-.19))*exp(-3.83*t);
  var dust:f32=saturate(1.21-abs(r-edge*.74)/1.6-abs(h-.34-.41*t)/(.4+.51*t)+1.7*(n-.5))*smoothstep(.01,.18,t)*baseFog;
  var blast:f32=exp2(-2.9*length(p*vec3f(1.,.69,1.)))*exp(-10.*t);
  var smoke:vec3f=mix(vec3f(.022,.052,.091),vec3f(.009,.014,.026),cool)*(.44+1.04*f.g);
  var col:vec3f=smoke*(dust+d)+vec3f(.086,.39,.92)*(.78*flame+.85*folds)+vec3f(1.29,1.67,1.92)*flame*flame*flame*(.24+.8*g.g);
  col+=vec3f(.29,1.08,1.87)*shock+vec3f(1.63,2.96,4.51)*blast;
  col+=vec3f(1.93,.65,.096)*smoothstep(.62,.93,g.r)*folds;
   var train:f32=r-edge+.44*(f.g-.5)+.24*(g.g-.5);
  var rim:f32=exp2(-9.7*abs(train)-4.6*abs(h-.34-.56*(n-.5)));
  var curtain:f32=exp2(-5.1*abs(train+.39+h*.56)-1.63*abs(h-.51))*smoothstep(.34,.69,n);
  var skirt:f32=(rim*(.37+1.69*k.r)+curtain*2.32)*exp2(-4.2*t)*smoothstep(.0,.064,t);
  var core:f32=exp2(-1.79*length(vec3f(p.xz,(h-.61)*.84))-10.6*t)*(.39+1.18*g.g);
  col+=strike*(vec3f(.16,1.13,2.41)*skirt+vec3f(1.66,2.21,3.02)*core*exp2(-5.8*t)+vec3f(.15,.45,.9)*folds*exp2(-2.5*t));
  var trim:f32=(1.-smoothstep(3.56,4.32,r))*(1.-smoothstep(3.95,5.28,h))*smoothstep(-2.28,-1.31,h);
  var opacity:f32=.91*d+.41*dust+.31*flame;
  return vec4f(col,opacity)*trim;
}
`);
var cloud = code(`
fn quasarAsh(ray:vec3f,center:vec3f,radius:f32,t:f32,scene:f32,pixel:vec2f,grainMap:texture_3d<f32>,smp:sampler)->vec4f{
  let projected=dot(center,ray);
  let h2=radius*radius-dot(center,center)+projected*projected;
  if(h2<0.){discard;}
  let h=sqrt(max(0.,h2));
  let entry=max(.09,projected-h);
  let near=scene/max(.1,projected);
  // Close fragments remain in front. Light scatters through the interior
  // as the fireball engulfs distant rubble and leaves suspended dust.
  let through=smoothstep(.37,.77,near)*(.88-.55*smoothstep(.24,.76,t)-.205*smoothstep(.77,1.12,t));
  let end=mix(min(projected+h,scene),projected+h,through);
  if(end<=entry+.001){discard;}
  let stepSize=(end-entry)/32.;
  let jitter=fract(52.982*fract(dot(floor(pixel),vec2f(.06711056,.00583715))));
  var p=(ray*(entry+jitter*stepSize)-center)/radius;
  let dp=ray*(stepSize/radius);
  var rgb=vec3f(0.);var trans=1.;
  let start=smoothstep(0.,.062,t);
  let dissolve=smoothstep(.29,1.52,t);
  let fuel=exp2(-t*6.85);
  let drift=t*.178;
  for(var s=0;s<32;s++){
    let r=length(p);
      var q:vec3f=p*(.735+.094*t)+vec3f(.29,.43-drift,.21);
      var n:vec2f=gas(grainMap,smp,q);
      var whorl:vec3f=vec3f(n.y,-n.x,n.x-n.y)-vec3f(.5,-.5,0.);
      var flake:vec2f=gas(grainMap,smp,q*2.17+whorl*.38+vec3f(-drift,.08,drift));
      var grain:vec2f=gas(grainMap,smp,q*4.91+vec3f(flake.y,flake.x,n.y)*.37-drift);
      var turbulence:f32=dot(n-.5,vec2f(.51,.265))+dot(flake-.5,vec2f(.233,.186))+.11*(grain.x-.5);
      var shell:f32=.705-r+turbulence;
      var eaten:f32=dissolve*(.41+.41*(1.-n.y)+.29*(1.-flake.x));
      var density:f32=smoothstep(-.119,.173,shell-eaten)*(1.-smoothstep(.79,.999,r));
      density*=smoothstep(0.,.095,(end-entry-(f32(s)+jitter)*stepSize)/radius);
      var opacity:f32=1.-exp2(-density*stepSize/radius*(5.5+4.5*n.y));
      var core:f32=saturate(.94-r+.56*turbulence+.31*(flake.y-.5));
      var fire:f32=smoothstep(.08,.64,core+.29*fuel-.39*dissolve);
      var seam:f32=exp2(-abs(shell-eaten-.04)*13.)*(.26+.89*grain.y);
      var smoke:vec3f=mix(vec3f(.014,.003,.042),vec3f(.23,.053,.57),saturate(.06+.73*flake.x+.23*p.y));
      var ember:vec3f=mix(vec3f(.69,.20,1.32),vec3f(3.8,2.55,5.1),fire);
      var lit:vec3f=smoke*(.26+.69*n.y)+ember*(.085+2.63*fuel)*(fire+.41*seam)*(1.-dissolve);
      rgb+=lit*opacity*trans;
      trans*=1.-opacity;
      if(trans<.018){break;}
      p+=dp;
  }
  var fade:f32=start*(1.-smoothstep(.83,1.64,t));
  let cooling=smoothstep(.31,.92,t);
  let ashHeat=vec3f(.89,.97,.79)*cooling*(1.-smoothstep(1.,1.63,t));
  let fire=vec3f(1.21,1.08,.97)*(1.-cooling);
  let matter=rgb*(fire+cooling+ashHeat)*(1.-.29*smoothstep(.54,1.1,t));
  let depth=.21+.53*smoothstep(.4,.81,t);
  let h2Norm=h2/(radius*radius);
  let rim=smoothstep(.0,.93,h2Norm)*saturate((end-entry)*.5/radius);
  // A suspended core of scattering dust remains after the hot eddies fade.
  let afterglow=smoothstep(.74,1.26,t);
  let offset=(projected*ray-center)/radius;
  let wisps=gas(grainMap,smp,offset*.73+vec3f(.29,.43-drift,.21));
  let weight=1.+afterglow*(.24*(wisps.x-.5)-.28*offset.y);
  let haze=mix(vec3f(.070,.020,.189),vec3f(.52,.345,.96),afterglow*afterglow)*rim*depth*cooling*weight;
  let scatter=through*smoothstep(.03,.63,h2Norm)*afterglow*(1.-smoothstep(1.285,1.64,t));
  let mistCore=.135*afterglow*pow(rim,6.)*vec3f(1.,.82,1.);
  let residue=1.-.31*smoothstep(.63,1.12,t);
  return vec4f((matter+(haze+mistCore)*residue)*fade,max((1.-trans)*fade,.997*scatter));
}
fn gas(tex:texture_3d<f32>,smp:sampler,p:vec3f)->vec2f{return textureSampleLevel(tex,smp,p,0.).rg;}

`);

// gallery:shared/cosmic/lens.ts
import * as T2 from "three/webgpu";
import {
  cameraPosition,
  positionGeometry,
  sampler,
  screenCoordinate,
  screenUV,
  uniform,
  vec4,
  viewportTexture
} from "three/tsl";
var warp = code(`
fn quasarWarp(pos:vec2f,pixel:vec2f,view:vec3f,eye:f32,lens:vec4f,wave:vec4f,eff:vec4f,
              protect:vec4f,clock:vec4f,focus:vec2f,
              air:vec4f,hero:vec4f,centres:mat4x4f,params:mat4x4f,extra:mat4x4f,scene:texture_2d<f32>,smp:sampler)->vec4f{
  if(view.y<-.001){discard;}
  let asp=vec2f(eff.x,1.);
  var uv=pos;
  let gate=select(1.,smoothstep(.82*eff.z,max(.95*eff.z,.00001),eye),eff.z>0.);
  if(lens.w>0. && gate>.0001){
    let d=(pos-lens.xy)*asp;
    let r=length(d)+1e-5;
    let R=max(.0001,lens.z);
    let fall=saturate(1.-r/(R*8.));
    let soft=clock.x*R;
    var k=min(lens.w*gate*R*R/(r*r+soft*soft)*fall*fall,.985);
    var twist=eff.w*min(R/r,1.6)*fall*fall*gate;
    twist+=sin(clock.y*2.6-r/R*5.)*.09*min(R/r,1.)*fall*saturate(eff.w*4.);
    if(clock.z>0.){
      let h=r/R;
      let focus=exp2(-.53*h*h);
      let border=min(min(pos.x,1.-pos.x)*asp.x,min(pos.y,1.-pos.y));
      let sink=clock.z*smoothstep(.004,.175,border)*gate;
      twist+=sink*(.32*focus+1.49*exp2(-1.72*h*h));
      k=mix(k,-.83*focus,sink);
    }
    let p=d*(1.-k);
    let cs=cos(twist);
    let sn=sin(twist);
    uv=lens.xy+vec2f(p.x*cs-p.y*sn,p.x*sn+p.y*cs)/asp;
    if(protect.w>0.){
      let m=asp*vec2f(.84,1.)/max(.001,protect.z);
      let a=length((pos-protect.xy)*m);
      let b=length((uv-protect.xy)*m);
      let shelter=1.-smoothstep(1.02,1.74,min(a,b));
      uv=mix(uv,pos,shelter*smoothstep(0.,.08,clock.z));
    }
  }
  // AirWake. All events in this recording are spherical pulses. Each pair
  // packs centre, radius, front depth, amplitude, phase and wave position.
  var wake=vec2f(0.);
  for(var i=0;i<i32(air.x);i++){
    var b=extra[0];
    var s=extra[1];
    if(i<4){ b=centres[i]; s=params[i]; }
    let offset=(pos*asp-b.xy)/max(.002,b.z);
    let rr=dot(offset,offset);
    if(rr>=1.){continue;}
    let d=sqrt(max(1e-7,rr));
    let n=offset/d;
    let seen=smoothstep(b.w-.54,b.w+.23,select(1e5,eye,air.z>.5));
    let swirl=sin(6.4*offset.x+3.6*offset.y+s.y*1.3)*cos(5.8*offset.y-2.2*offset.x+s.y*.87);
    let x=d-s.z+.082*swirl;
    let compression=exp2(-36.*x*x)-.72*exp2(-52.*(x-.225)*(x-.225));
    let heat=sin(17.*offset.y+s.y*1.84+swirl*2.)*.38+.62*swirl;
    let hit=smoothstep(.083,s.z*.71,d)*(1.-smoothstep(.78,1.,d));
    wake+=(n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*hit*seen*s.x;
  }
  if(wave.w>0.){
    let d=(pos-wave.xy)*asp;
    let r=length(d)+1e-5;
    let x=(r-wave.z)/max(eff.y,1e-4);
    uv-=d/r/asp*(x*exp(-x*x)*2.33*wave.w);
    // Secondary refraction on the inside of the expanding AirWake front.
    if(wave.w>.004 && wave.z>.02){
      let rate=r/wave.z;
      if(rate>.21 && rate<1.1){
        let n=d/r;
        let phase=17.*clock.y;
        let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
        let edge=(rate-.78+.057*curl)*6.;
        let fade=smoothstep(.004,.039,wave.w)*smoothstep(.026,.135,wave.z);
        wake+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
      }
    }
  }
  let border=min(pos,1.-pos)*asp;
  var cover=smoothstep(.001,.036,min(border.x,border.y))*air.y;
  if(hero.w>0.){
    let metric=vec2f(1.,.49)/max(.005,hero.z);
    let a=(pos*asp-hero.xy)*metric;
    cover*=smoothstep(.61,1.26,min(length(a),length(a+wake*metric)));
  }
  uv+=wake/asp*(cover*inverseSqrt(1.+dot(wake,wake)*2150.));
  let v=uv-focus;
  let s=clock.w*saturate(length(v)/.4);
  if(s<.00001){return vec4f(textureSampleLevel(scene,smp,uv,0.).rgb,1.);}
  let jitter=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let fringe=(uv-.5)*s*.05;
  let a=uv+v*((-.20+.10*jitter)*s);
  let b=a+v*(.12*s);
  var c:vec3f;
  c.r=.25*textureSampleLevel(scene,smp,a,0.).r+.75*textureSampleLevel(scene,smp,b,0.).r;
  c.g=.25*textureSampleLevel(scene,smp,a+fringe,0.).g+.75*textureSampleLevel(scene,smp,b+fringe,0.).g;
  c.b=.25*textureSampleLevel(scene,smp,a+2.*fringe,0.).b+.75*textureSampleLevel(scene,smp,b+2.*fringe,0.).b;
  return vec4f(c,1.);
}
`);
var compositeChannel = 29;
var cameraUsers = /* @__PURE__ */ new WeakMap();
function useComposite(camera) {
  const usage = cameraUsers.get(camera) ?? { active: 0, restore: camera.layers.isEnabled(compositeChannel) };
  cameraUsers.set(camera, usage);
  usage.active++;
  camera.layers.enable(compositeChannel);
  return () => {
    if (--usage.active) return;
    if (!usage.restore) camera.layers.disable(compositeChannel);
    cameraUsers.delete(camera);
  };
}
function optics(cast, frames) {
  const lens = uniform(new T2.Vector4()), wave = uniform(new T2.Vector4()), eff = uniform(new T2.Vector4());
  const protect = uniform(new T2.Vector4()), clock2 = uniform(new T2.Vector4());
  const target = new T2.Vector4(), look = new T2.Vector2();
  const hdr = viewportTexture();
  const focus = uniform(new T2.Vector2()), air = uniform(new T2.Vector4()), hero = uniform(new T2.Vector4());
  const centres = uniform(new T2.Matrix4()), params = uniform(new T2.Matrix4()), extra = uniform(new T2.Matrix4());
  const material = cast.material(
    "Tidal distortion",
    warp(
      screenUV,
      screenCoordinate,
      cameraPosition,
      cast.eye,
      lens,
      wave,
      eff,
      protect,
      clock2,
      focus,
      air,
      hero,
      centres,
      params,
      extra,
      hdr,
      sampler(hdr)
    ),
    "post"
  );
  material.vertexNode = vec4(positionGeometry.xy, 0, 1);
  material.depthTest = false;
  const quad = cast.mesh(new T2.PlaneGeometry(2, 2), material, 31500);
  const release = useComposite(cast.host.camera);
  quad.layers.set(compositeChannel);
  quad.userData.threeRTComposite = true;
  cast.hold({
    dispose() {
      release();
      hdr.value.dispose();
    }
  });
  const deflection = cast.host.params.deflection ?? 1;
  function tuneLens() {
    if (deflection === 1) return;
    lens.value.w *= deflection;
    eff.value.w *= deflection;
    clock2.value.z = clamp(clock2.value.z * deflection);
  }
  const point = v3();
  function project(cam, p2, rad, v) {
    point.copy(p2).applyMatrix4(cam.matrixWorldInverse);
    const z2 = -point.z;
    if (z2 < 0.02) {
      v.set(0, 0, 0, 0);
      return z2;
    }
    point.applyMatrix4(cam.projectionMatrix);
    v.set(0.5 + 0.5 * point.x, 0.5 - 0.5 * point.y, 0.5 * cam.projectionMatrix.elements[5] * rad / z2, 1);
    return z2;
  }
  return (f2, p2, radius, strength, twist, soft, sink, origin, age, range, level, life, pulse = 0, blurLife = 1) => {
    const cam = f2.camera;
    const seconds = f2.t + cast.offset, index = Math.floor(seconds * 30 + 1e-4);
    const row = frames?.[index];
    if (f2.source && row && Math.abs(row.warp[0] - cam.aspect) < 0.01) {
      const next = frames?.[index + 1] ?? row;
      const u2 = Math.abs(seconds - row.t) < 1e-5 ? 0 : clamp((seconds - row.t) / Math.max(1e-5, next.t - row.t));
      lens.value.fromArray(row.lens);
      wave.value.fromArray(row.ripple);
      eff.value.fromArray(row.warp);
      protect.value.fromArray(row.shelter);
      focus.value.fromArray(row.blur);
      clock2.value.set(row.soft, row.air[3], row.sink, row.strength);
      air.value.fromArray(row.air);
      hero.value.fromArray(row.actor);
      if (u2 > 0) {
        const bothLens = row.lens[3] > 0 && next.lens[3] > 0;
        const bothWave = row.ripple[3] > 0 && next.ripple[3] > 0 && next.ripple[2] >= row.ripple[2];
        if (bothLens) {
          lens.value.lerp(target.fromArray(next.lens), u2);
          eff.value.z += (next.warp[2] - row.warp[2]) * u2;
          eff.value.w += (next.warp[3] - row.warp[3]) * u2;
          clock2.value.x += (next.soft - row.soft) * u2;
          clock2.value.z += (next.sink - row.sink) * u2;
          if (row.shelter[3] && next.shelter[3]) protect.value.lerp(target.fromArray(next.shelter), u2);
        }
        if (bothWave) {
          wave.value.lerp(target.fromArray(next.ripple), u2);
          eff.value.y += (next.warp[1] - row.warp[1]) * u2;
        }
        if (row.strength > 0) {
          if (next.strength > 0) focus.value.lerp(look.fromArray(next.blur), u2);
          clock2.value.w += (next.strength - row.strength) * u2;
        }
        clock2.value.y += (next.air[3] - row.air[3]) * u2;
      }
      for (let i = 0; i < row.air[0]; i++) {
        const a = row.ends[i], s = row.shapes[i], d = row.depths[i];
        const c = i < 4 ? centres.value.elements : extra.value.elements;
        const m = i < 4 ? params.value.elements : extra.value.elements;
        const j = i < 4 ? 4 * i : 0, k = i < 4 ? 4 * i : 4;
        c[j] = a[0];
        c[j + 1] = a[1];
        c[j + 2] = s[0];
        c[j + 3] = d[0] - 0.72 * d[2];
        m[k] = s[2];
        m[k + 1] = s[3];
        m[k + 2] = d[3];
        m[k + 3] = 0;
      }
      tuneLens();
      quad.visible = !!(lens.value.w || row.ripple[3] || row.strength || row.air[0]);
      return;
    }
    air.value.set(0, 1, 1, cast.host.state.time.value);
    hero.value.set(0, 0, 0, 0);
    const lensZ = project(cam, p2, radius, lens.value);
    lens.value.z = Math.min(lens.value.z, 0.6);
    lens.value.w *= strength;
    const waveZ = project(cam, origin, range, wave.value);
    const u = clamp(age / life), rr = Math.min(wave.value.z, 1.6);
    focus.value.set(wave.value.x, wave.value.y);
    wave.value.z = rr * (1 - (1 - u) ** 2);
    wave.value.w *= age < 0 ? 0 : level * (1 - u) ** 2;
    eff.value.set(cam.aspect, Math.max(0.012, rr * 0.16), Math.max(0.5, lensZ - radius), twist);
    project(cam, f2.hero, 1.13, protect.value);
    protect.value.z = Math.min(0.265, protect.value.z);
    const blur = age >= 0 && waveZ > 0.02 ? pulse * (1 - clamp(age / blurLife)) ** 2 : 0;
    clock2.value.set(soft, cast.host.state.time.value, sink, blur);
    tuneLens();
    quad.visible = lens.value.w > 1e-4 && lens.value.z > 1e-4 || wave.value.w > 3e-5 || blur > 3e-5;
  };
}

// gallery:shared/cosmic/particles.ts
import * as T5 from "three/webgpu";
import {
  cameraPosition as cameraPosition3,
  mix,
  normalWorld,
  positionView,
  positionWorld,
  smoothstep,
  texture as texture2,
  uniform as uniform3,
  uv,
  vec2,
  vec3,
  vec4 as vec43
} from "three/tsl";

// gallery:shared/cosmic/presets.ts
var materials = {
  BH_ArcSmall: {
    maps: {
      Main: { name: "NoiseRidge", scale: [0.6, 0.6], scroll: [0, 0] },
      Mask: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 3,
    boost: 1.6,
    alpha: 1,
    power: 2.4,
    ramp: [0.4, 0.95],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_AimRim: {
    maps: { Main: { name: "NoiseCloud", scale: [1.5, 1.5], scroll: [0.6, 0.2] } },
    high: [0.72, 0.58, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 2.6,
    boost: 1,
    alpha: 1,
    power: 0.6,
    ramp: [0, 0.8],
    blend: 1,
    order: 60,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Spark: {
    maps: { Main: { name: "Spark", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 4,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.2, 0.8],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_GlowViolet: {
    maps: { Main: { name: "Glow", scale: [1, 1], scroll: [0, 0] } },
    high: [0.5, 0.28, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 1.32,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_AimBody: {
    maps: { Main: { name: "NoiseCell", scale: [2, 1.5], scroll: [0.25, 0.1] } },
    high: [0.05, 0.02, 0.12, 1],
    low: [4e-3, 2e-3, 0.012, 1],
    intensity: 1,
    boost: 6,
    alpha: 1,
    power: 0.35,
    ramp: [0, 1],
    blend: 10,
    order: 0,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_AimRing: {
    maps: { Main: { name: "Ring", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 3,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_GlowWhite: {
    maps: { Main: { name: "Glow", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.93, 0.9, 1, 1],
    intensity: 1.92,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_SoftDeep: {
    maps: { Main: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] } },
    high: [0.5, 0.28, 1, 1],
    low: [0.16, 0.09, 0.78, 1],
    intensity: 0.9,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_SoftViolet: {
    maps: { Main: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] } },
    high: [0.5, 0.28, 1, 1],
    low: [0.16, 0.09, 0.78, 1],
    intensity: 1.6,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_StreakH: {
    maps: { Main: { name: "BHStreak", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 3.2,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.1, 0.7],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Ring: {
    maps: { Main: { name: "Ring", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 2.4,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.1, 0.8],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_VeinsCore: {
    maps: {
      Dissolve: { name: "NoiseCloud", scale: [1.5, 1.5], scroll: [0.1, 0.05] },
      Main: { name: "BHVeins", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 1.4,
    boost: 1,
    alpha: 1,
    power: 1.7,
    ramp: [0.3, 0.95],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [1.44, 1.16, 2, 2],
    direction: 0,
    width: 0.2,
    fade: 0
  },
  BH_NebulaBack: {
    maps: {
      Distort: { name: "NoiseCloud", scale: [0.6, 0.6], scroll: [-0.04, 0.03] },
      Main: { name: "NoiseCloud", scale: [0.8, 0.8], scroll: [0.03, 0.02] },
      Mask: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.5, 0.28, 1, 1],
    low: [0.035, 0.02, 0.2, 1],
    intensity: 0.5,
    boost: 1.2,
    alpha: 1,
    power: 1.5,
    ramp: [0.2, 0.95],
    blend: 1,
    order: 40,
    warp: 0.12,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Flare: {
    maps: { Main: { name: "Flare", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.72, 0.58, 1, 1],
    intensity: 2.6,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_SoftBack: {
    maps: { Main: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] } },
    high: [0.5, 0.28, 1, 1],
    low: [0.16, 0.09, 0.78, 1],
    intensity: 0.45,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 40,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_ShockRing: {
    maps: { Main: { name: "ShockRing", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 1.4,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.1, 0.7],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_GlowLilac: {
    maps: { Main: { name: "Glow", scale: [1, 1], scroll: [0, 0] } },
    high: [0.72, 0.58, 1, 1],
    low: [0.72, 0.58, 1, 1],
    intensity: 1.56,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_SoftWhite: {
    maps: { Main: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 2.2,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Smoke: {
    maps: {
      Dissolve: { name: "NoiseCloud", scale: [1.3, 1.3], scroll: [0.04, 0.06] },
      Main: { name: "Smoke", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.5, 0.42, 0.95, 1],
    low: [0.1, 0.07, 0.34, 1],
    intensity: 1.15,
    boost: 1.3,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 10,
    order: 0,
    warp: 0,
    dissolve: 1,
    soft: 1.5,
    edge: [0, 0, 0, 1],
    direction: 0,
    width: 0.28,
    fade: 0
  },
  BH_Shell: {
    maps: { Main: { name: "NoiseCloud", scale: [2, 1], scroll: [0.1, 0] } },
    high: [0.72, 0.58, 1, 1],
    low: [0.16, 0.09, 0.78, 1],
    intensity: 1.3,
    boost: 1,
    alpha: 1,
    power: 1.4,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Rays: {
    maps: { Main: { name: "BHRays", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.72, 0.58, 1, 1],
    intensity: 3.4,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Wisp: {
    maps: {
      Dissolve: { name: "NoiseCloud", scale: [1.2, 1.2], scroll: [0, 0] },
      Main: { name: "NoiseRidge", scale: [0.5, 0.5], scroll: [0.2, 0.1] },
      Mask: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 2.6,
    boost: 1.6,
    alpha: 1,
    power: 2,
    ramp: [0.3, 0.95],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 1,
    soft: 0,
    edge: [1.44, 1.16, 2, 2],
    direction: 0,
    width: 0.2,
    fade: 0
  },
  BH_NebulaBurst: {
    maps: {
      Distort: { name: "NoiseCloud", scale: [0.6, 0.6], scroll: [-0.04, 0.03] },
      Main: { name: "NoiseCloud", scale: [0.8, 0.8], scroll: [0.03, 0.02] },
      Mask: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.72, 0.58, 1, 1],
    low: [0.16, 0.09, 0.78, 1],
    intensity: 1.5,
    boost: 1.2,
    alpha: 1,
    power: 1.5,
    ramp: [0.2, 0.95],
    blend: 1,
    order: 40,
    warp: 0.12,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Veins: {
    maps: {
      Dissolve: { name: "NoiseCloud", scale: [1.5, 1.5], scroll: [0.1, 0.05] },
      Main: { name: "BHVeins", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 1.2,
    boost: 1,
    alpha: 1,
    power: 1.7,
    ramp: [0.3, 0.95],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [1.44, 1.16, 2, 2],
    direction: 0,
    width: 0.2,
    fade: 0
  },
  BH_Grit: {
    maps: { Main: { name: "SquareSolid", scale: [1, 1], scroll: [0, 0] } },
    high: [0.5, 0.42, 0.8, 1],
    low: [0.08, 0.06, 0.2, 1],
    intensity: 1,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 10,
    order: 0,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  BH_Swoosh: {
    maps: { Main: { name: "BHSwoosh", scale: [1, 1], scroll: [0, 0] } },
    high: [0.93, 0.9, 1, 1],
    low: [0.5, 0.28, 1, 1],
    intensity: 1.5,
    boost: 1.5,
    alpha: 1,
    power: 1,
    ramp: [0.1, 0.75],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_KillCross: {
    maps: { Main: { name: "Spark", scale: [1, 1], scroll: [0, 0] } },
    high: [1, 0.93, 0.8, 1],
    low: [1, 0.42, 0.08, 1],
    intensity: 6,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.25, 0.75],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_Plate: {
    maps: {},
    high: [0.1, 0.11, 0.13, 1],
    low: [0.03, 0.03, 0.04, 1],
    intensity: 1,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 10,
    order: 0,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_Smoke: {
    maps: {
      Dissolve: { name: "NoiseCloud", scale: [1.3, 1.3], scroll: [0.05, 0.1] },
      Main: { name: "Smoke", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.1, 0.11, 0.13, 1],
    low: [0.02, 0.02, 0.03, 1],
    intensity: 1,
    boost: 1.4,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 10,
    order: 0,
    warp: 0,
    dissolve: 1,
    soft: 1,
    edge: [0, 0, 0, 1],
    direction: 0,
    width: 0.25,
    fade: 0
  },
  World_GlowHot: {
    maps: { Main: { name: "Glow", scale: [1, 1], scroll: [0, 0] } },
    high: [1, 0.93, 0.8, 1],
    low: [1, 0.93, 0.8, 1],
    intensity: 2.6,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_SparkHot: {
    maps: { Main: { name: "Spark", scale: [1, 1], scroll: [0, 0] } },
    high: [1, 0.93, 0.8, 1],
    low: [1, 0.42, 0.08, 1],
    intensity: 4,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.2, 0.8],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_ShockRing: {
    maps: {
      Dissolve: { name: "NoiseCloud", scale: [2, 2], scroll: [0, 0] },
      Main: { name: "ShockRing", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.86, 0.96, 1, 1],
    low: [0.3, 0.72, 1, 1],
    intensity: 3,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.1, 0.7],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0.6, 1.44, 2, 2],
    direction: 0,
    width: 0.15,
    fade: 0
  },
  World_Arc: {
    maps: {
      Main: { name: "NoiseRidge", scale: [1, 1], scroll: [0, 0] },
      Mask: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] }
    },
    high: [0.86, 0.96, 1, 1],
    low: [0.3, 0.72, 1, 1],
    intensity: 3,
    boost: 1.6,
    alpha: 1,
    power: 2.2,
    ramp: [0.35, 0.95],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_KillStar: {
    maps: { Main: { name: "Flare", scale: [1, 1], scroll: [0, 0] } },
    high: [1, 0.93, 0.8, 1],
    low: [1, 0.42, 0.08, 1],
    intensity: 4.5,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.05, 0.6],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  World_Fire: {
    maps: {
      Dissolve: { name: "NoiseCell", scale: [1.2, 1.2], scroll: [0, -0.4] },
      Main: { name: "NoiseCloud", scale: [0.7, 0.7], scroll: [0, -0.5] },
      Mask: { name: "GlowSoft", scale: [1, 1], scroll: [0, 0] }
    },
    high: [1, 0.93, 0.8, 1],
    low: [1, 0.42, 0.08, 1],
    intensity: 2.6,
    boost: 1.8,
    alpha: 1,
    power: 1.6,
    ramp: [0.3, 0.9],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 1,
    soft: 0,
    edge: [2, 0.84, 0.16, 2],
    direction: 0,
    width: 0.12,
    fade: 0
  },
  Sky_ShockRing: {
    maps: { Main: { name: "ShockRing", scale: [1, 1], scroll: [0, 0] } },
    high: [0.92, 0.97, 1, 1],
    low: [0.2, 0.5, 1, 1],
    intensity: 1.5,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.15, 0.8],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  Sky_Spark: {
    maps: { Main: { name: "Spark", scale: [1, 1], scroll: [0, 0] } },
    high: [0.92, 0.97, 1, 1],
    low: [0.2, 0.5, 1, 1],
    intensity: 4,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0.2, 0.8],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  Sky_Dust: {
    maps: { Main: { name: "Smoke", scale: [1, 1], scroll: [0, 0] } },
    high: [0.3, 0.42, 0.62, 1],
    low: [0.03, 0.05, 0.11, 1],
    intensity: 1.1,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 10,
    order: 0,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  },
  Sky_GlowIce: {
    maps: { Main: { name: "Glow", scale: [1, 1], scroll: [0, 0] } },
    high: [0.55, 0.85, 1, 1],
    low: [0.55, 0.85, 1, 1],
    intensity: 1.2,
    boost: 1,
    alpha: 1,
    power: 1,
    ramp: [0, 1],
    blend: 1,
    order: 100,
    warp: 0,
    dissolve: 0,
    soft: 0,
    edge: [0, 0, 0, 0],
    direction: 0,
    width: 0.08,
    fade: 0
  }
};
var emitters = [
  {
    prefab: "Aim",
    label: "Arcs",
    mat: "BH_ArcSmall",
    delay: 0,
    life: [0.06, 0.1],
    speed: [0, 0],
    size: [0.35, 0.6],
    rate: 9,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.7, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Aim",
    label: "BodyRim",
    mat: "BH_AimRim",
    delay: 0,
    life: [1.3, 1.3],
    speed: [0, 0],
    size: [0.155, 0.155],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.9, 0.3, 0.3],
      [0.5, 1.05, 0, 0],
      [1, 0.9, -0.3, -0.3]
    ],
    fades: [
      [0, 0],
      [0.1, 1],
      [0.8, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Aim",
    label: "Gather",
    mat: "BH_Spark",
    delay: 0,
    life: [0.3, 0.5],
    speed: [0, 0],
    size: [0.02, 0.045],
    rate: 26,
    burst: 0,
    radius: 0.55,
    shape: 0,
    thickness: 0.3,
    mode: 1,
    stretched: [1.5, 0.06],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 1],
      [1, 0.6]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 2.5,
    radial: -1.5,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Aim",
    label: "Glow",
    mat: "BH_GlowViolet",
    delay: 0,
    life: [0.3, 0.45],
    speed: [0, 0],
    size: [0.7, 0.85],
    rate: 6,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.6, 0.8, 0.8],
      [0.5, 1, 0.1, 0.1],
      [1, 0.7, -0.6, -0.6]
    ],
    fades: [
      [0, 0],
      [0.3, 0.3],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Aim",
    label: "Body",
    mat: "BH_AimBody",
    delay: 0,
    life: [1.3, 1.3],
    speed: [0, 0],
    size: [0.13, 0.13],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.9, 0.3, 0.3],
      [0.5, 1.05, 0, 0],
      [1, 0.9, -0.3, -0.3]
    ],
    fades: [
      [0, 0],
      [0.1, 1],
      [0.8, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Aim",
    label: "RingB",
    mat: "BH_AimRing",
    delay: 0,
    life: [0.8, 0.8],
    speed: [0, 0],
    size: [0.36, 0.36],
    rate: 1.8,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.25, 0.6],
      [0.75, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [7.330383, 9.773844],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0.756635, -0.183058, 0.238566, 0.580586]
  },
  {
    prefab: "Aim",
    label: "Ring",
    mat: "BH_AimRing",
    delay: 0,
    life: [0.8, 0.8],
    speed: [0, 0],
    size: [0.5, 0.5],
    rate: 2.5,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.25, 0.9],
      [0.75, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-8.726646, -6.632251],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0.578855, 0.140484, -0.102068, 0.796726]
  },
  {
    prefab: "Collapse",
    label: "Point",
    mat: "BH_GlowWhite",
    delay: 0.36,
    life: [0.42, 0.42],
    speed: [0, 0],
    size: [1.6, 1.6],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -1.3, -1.3],
      [0.5, 0.35, -1, -1],
      [1, 0, -0.7, -0.7]
    ],
    fades: [
      [0, 1],
      [0.8, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "Ember",
    mat: "BH_SoftDeep",
    delay: 0.45,
    life: [0.5, 0.5],
    speed: [0, 0],
    size: [3.5, 3.5],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 0.4],
      [1, 0.15]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "GlowIn",
    mat: "BH_SoftViolet",
    delay: 0,
    life: [0.45, 0.45],
    speed: [0, 0],
    size: [13, 13],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -0.95, -0.95],
      [1, 0.05, -0.95, -0.95]
    ],
    fades: [
      [0, 0.5],
      [0.7, 1],
      [1, 0.6]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "Streak",
    mat: "BH_StreakH",
    delay: 0.3,
    life: [0.3, 0.3],
    speed: [0, 0],
    size: [20, 20],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.3, 2.333333, 2.333333],
      [0.3, 1, 0.52381, 0.52381],
      [1, 0.1, -1.285714, -1.285714]
    ],
    fades: [
      [0, 0],
      [0.25, 1],
      [1, 0.7]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "RingIn",
    mat: "BH_Ring",
    delay: 0,
    life: [0.34, 0.34],
    speed: [0, 0],
    size: [15, 15],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -1.071428, -1.071428],
      [0.7, 0.25, -0.952381, -0.952381],
      [1, 0, -0.833333, -0.833333]
    ],
    fades: [
      [0, 0],
      [0.3, 0.9],
      [1, 1]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "RingIn",
    mat: "BH_Ring",
    delay: 0.14,
    life: [0.34, 0.34],
    speed: [0, 0],
    size: [15, 15],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -1.071428, -1.071428],
      [0.7, 0.25, -0.952381, -0.952381],
      [1, 0, -0.833333, -0.833333]
    ],
    fades: [
      [0, 0],
      [0.3, 0.9],
      [1, 1]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "Inrush",
    mat: "BH_Spark",
    delay: 0,
    life: [0.28, 0.42],
    speed: [0, 0],
    size: [0.07, 0.14],
    rate: 0,
    burst: 70,
    radius: 8,
    shape: 0,
    thickness: 0.4,
    mode: 1,
    stretched: [3.5, 0.05],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 1],
      [1, 1]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: -24,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Collapse",
    label: "Inrush",
    mat: "BH_Spark",
    delay: 0.12,
    life: [0.28, 0.42],
    speed: [0, 0],
    size: [0.07, 0.14],
    rate: 0,
    burst: 60,
    radius: 8,
    shape: 0,
    thickness: 0.4,
    mode: 1,
    stretched: [3.5, 0.05],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 1],
      [1, 1]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: -24,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Core",
    label: "Veins",
    mat: "BH_VeinsCore",
    delay: 0,
    life: [0.22, 0.4],
    speed: [0, 0],
    size: [4.5, 7],
    rate: 2.6,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.7, 0.4, 0.4],
      [1, 1.1, 0.4, 0.4]
    ],
    fades: [
      [0, 0],
      [0.2, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Core",
    label: "NebulaBack",
    mat: "BH_NebulaBack",
    delay: 0,
    life: [2.2, 3.2],
    speed: [0, 0],
    size: [11, 16],
    rate: 3.2,
    burst: 0,
    radius: 1.6,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.8, 0.3, 0.3],
      [1, 1.1, 0.3, 0.3]
    ],
    fades: [
      [0, 0],
      [0.25, 0.55],
      [0.7, 0.55],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-0.244346, 0.244346],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Core",
    label: "Glints",
    mat: "BH_Flare",
    delay: 0,
    life: [0.15, 0.35],
    speed: [0, 0],
    size: [0.5, 1.3],
    rate: 7,
    burst: 0,
    radius: 5,
    shape: 10,
    thickness: 0.75,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.4, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Core",
    label: "GlowBack",
    mat: "BH_SoftBack",
    delay: 0,
    life: [1.6, 2],
    speed: [0, 0],
    size: [15, 18],
    rate: 1.5,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 0.6],
      [0.7, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Core",
    label: "Infall",
    mat: "BH_Spark",
    delay: 0,
    life: [0.7, 1.1],
    speed: [0, 0],
    size: [0.05, 0.1],
    rate: 36,
    burst: 0,
    radius: 6.5,
    shape: 10,
    thickness: 0.4,
    mode: 1,
    stretched: [1.6, 0.03],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 1],
      [0.9, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 3.2,
    radial: -6.5,
    quat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Explode",
    label: "Ring",
    mat: "BH_ShockRing",
    delay: 0.04,
    life: [0.55, 0.55],
    speed: [0, 0],
    size: [46, 46],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.08, 1.914286, 1.914286],
      [0.35, 0.75, 1.14945, 1.14945],
      [1, 1, 0.384615, 0.384615]
    ],
    fades: [
      [0, 1],
      [0.6, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Motes",
    mat: "BH_GlowLilac",
    delay: 0.2,
    life: [1.8, 3.4],
    speed: [1, 9],
    size: [0.06, 0.18],
    rate: 0,
    burst: 90,
    radius: 3,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -0.285714, -0.285714],
      [0.7, 0.8, -1.47619, -1.47619],
      [1, 0, -2.666666, -2.666666]
    ],
    fades: [
      [0, 0],
      [0.08, 1],
      [0.6, 0.6],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 1.8,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "CoreFlash",
    mat: "BH_GlowWhite",
    delay: 0.03,
    life: [0.16, 0.16],
    speed: [0, 0],
    size: [16, 16],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.3, 3.5, 3.5],
      [0.2, 1, 1.5625, 1.5625],
      [1, 0.7, -0.375, -0.375]
    ],
    fades: [
      [0, 1],
      [0.4, 0.7],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Whiteout",
    mat: "BH_SoftWhite",
    delay: 0,
    life: [0.45, 0.45],
    speed: [0, 0],
    size: [80, 80],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 2.5, 2.5],
      [0.2, 1, 1.0625, 1.0625],
      [1, 0.7, -0.375, -0.375]
    ],
    fades: [
      [0, 1],
      [0.35, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Sparks",
    mat: "BH_Spark",
    delay: 0.04,
    life: [0.45, 1.2],
    speed: [16, 46],
    size: [0.1, 0.24],
    rate: 0,
    burst: 150,
    radius: 1.2,
    shape: 0,
    thickness: 1,
    mode: 1,
    stretched: [2.6, 0.045],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.6, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 2.4,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Sparks",
    mat: "BH_Spark",
    delay: 0.14,
    life: [0.45, 1.2],
    speed: [16, 46],
    size: [0.1, 0.24],
    rate: 0,
    burst: 60,
    radius: 1.2,
    shape: 0,
    thickness: 1,
    mode: 1,
    stretched: [2.6, 0.045],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.6, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 2.4,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Smoke",
    mat: "BH_Smoke",
    delay: 0.15,
    life: [1.4, 2.6],
    speed: [1.5, 7],
    size: [8, 13],
    rate: 0,
    burst: 14,
    radius: 2.5,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.55, 1.5, 1.5],
      [0.3, 1, 1.107143, 1.107143],
      [1, 1.5, 0.714286, 0.714286]
    ],
    fades: [
      [0, 0],
      [0.12, 0.7],
      [0.5, 0.45],
      [1, 0]
    ],
    local: 1,
    angle: [0, 6.283186],
    spin: [-0.314159, 0.314159],
    gravity: 0,
    drag: 2,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Smoke",
    mat: "BH_Smoke",
    delay: 0.35,
    life: [1.4, 2.6],
    speed: [1.5, 7],
    size: [8, 13],
    rate: 0,
    burst: 8,
    radius: 2.5,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.55, 1.5, 1.5],
      [0.3, 1, 1.107143, 1.107143],
      [1, 1.5, 0.714286, 0.714286]
    ],
    fades: [
      [0, 0],
      [0.12, 0.7],
      [0.5, 0.45],
      [1, 0]
    ],
    local: 1,
    angle: [0, 6.283186],
    spin: [-0.314159, 0.314159],
    gravity: 0,
    drag: 2,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Shell",
    mat: "BH_Shell",
    delay: 0.05,
    life: [0.6, 0.6],
    speed: [0, 0],
    size: [44, 44],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.1, 2, 2],
      [0.3, 0.7, 1.214286, 1.214286],
      [1, 1, 0.428571, 0.428571]
    ],
    fades: [
      [0, 0.5],
      [0.5, 0.25],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Haze",
    mat: "BH_SoftDeep",
    delay: 0.2,
    life: [2.4, 3],
    speed: [0, 0],
    size: [26, 34],
    rate: 0,
    burst: 2,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.7, 0.5, 0.5],
      [1, 1.2, 0.5, 0.5]
    ],
    fades: [
      [0, 0],
      [0.15, 0.75],
      [0.5, 0.4],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Rays",
    mat: "BH_Rays",
    delay: 0,
    life: [0.2, 0.2],
    speed: [0, 0],
    size: [44, 56],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.4, 2, 2],
      [0.3, 1, 0.857143, 0.857143],
      [1, 0.8, -0.285714, -0.285714]
    ],
    fades: [
      [0, 1],
      [0.5, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Rays",
    mat: "BH_Rays",
    delay: 0.04,
    life: [0.2, 0.2],
    speed: [0, 0],
    size: [44, 56],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.4, 2, 2],
      [0.3, 1, 0.857143, 0.857143],
      [1, 0.8, -0.285714, -0.285714]
    ],
    fades: [
      [0, 1],
      [0.5, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Explode",
    label: "Debris",
    mat: "BH_Rock",
    delay: 0.05,
    life: [1.6, 2.8],
    speed: [9, 26],
    size: [0.15, 0.5],
    rate: 0,
    burst: 30,
    radius: 1.5,
    shape: 0,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, 0, 0],
      [0.8, 1, -2.5, -2.5],
      [1, 0, -5, -5]
    ],
    fades: [
      [0, 1],
      [1, 1]
    ],
    local: 1,
    angle: [0, 6.283186],
    spin: [-5.235988, 5.235988],
    gravity: 0.9,
    drag: 0.5,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Muzzle",
    label: "Halo",
    mat: "BH_SoftViolet",
    delay: 0,
    life: [0.3, 0.3],
    speed: [0, 0],
    size: [3.4, 3.4],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 0.7, 0.7],
      [1, 1.2, 0.7, 0.7]
    ],
    fades: [
      [0, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Muzzle",
    label: "Streak",
    mat: "BH_StreakH",
    delay: 0,
    life: [0.16, 0.16],
    speed: [0, 0],
    size: [5, 5],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.3, 2.333333, 2.333333],
      [0.3, 1, 1.023809, 1.023809],
      [1, 0.8, -0.285714, -0.285714]
    ],
    fades: [
      [0, 1],
      [0.5, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Muzzle",
    label: "Ring",
    mat: "BH_Ring",
    delay: 0,
    life: [0.22, 0.22],
    speed: [0, 0],
    size: [1.8, 1.8],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.2, 0.8, 0.8],
      [1, 1, 0.8, 0.8]
    ],
    fades: [
      [0, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Muzzle",
    label: "Flash",
    mat: "BH_GlowWhite",
    delay: 0,
    life: [0.12, 0.12],
    speed: [0, 0],
    size: [2.2, 2.2],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.4, 2, 2],
      [0.3, 1, 0.642857, 0.642857],
      [1, 0.5, -0.714286, -0.714286]
    ],
    fades: [
      [0, 1],
      [0.4, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Muzzle",
    label: "Wisps",
    mat: "BH_Wisp",
    delay: 0,
    life: [0.2, 0.34],
    speed: [0.5, 2.5],
    size: [0.9, 1.6],
    rate: 0,
    burst: 6,
    radius: 0.25,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 0.9, 0.9],
      [1, 1.4, 0.9, 0.9]
    ],
    fades: [
      [0, 1],
      [0.3, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Muzzle",
    label: "Sparks",
    mat: "BH_Spark",
    delay: 0,
    life: [0.2, 0.45],
    speed: [4, 13],
    size: [0.03, 0.07],
    rate: 0,
    burst: 22,
    radius: 0.1,
    shape: 4,
    thickness: 1,
    mode: 1,
    stretched: [2, 0.04],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.5, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 2.5,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Nebula",
    mat: "BH_NebulaBurst",
    delay: 0.06,
    life: [1, 1.6],
    speed: [0.5, 2.5],
    size: [8, 13],
    rate: 0,
    burst: 7,
    radius: 1.5,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 1.666667, 1.666667],
      [0.3, 1, 1.047619, 1.047619],
      [1, 1.3, 0.428571, 0.428571]
    ],
    fades: [
      [0, 0],
      [0.1, 0.8],
      [0.5, 0.5],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-0.349066, 0.349066],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Ring",
    mat: "BH_ShockRing",
    delay: 0.04,
    life: [0.5, 0.5],
    speed: [0, 0],
    size: [24, 24],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.1, 1.857143, 1.857143],
      [0.35, 0.75, 1.120879, 1.120879],
      [1, 1, 0.384615, 0.384615]
    ],
    fades: [
      [0, 1],
      [0.6, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Whiteout",
    mat: "BH_SoftWhite",
    delay: 0,
    life: [0.3, 0.3],
    speed: [0, 0],
    size: [46, 46],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 2, 2],
      [0.25, 1, 0.733333, 0.733333],
      [1, 0.6, -0.533333, -0.533333]
    ],
    fades: [
      [0, 1],
      [0.3, 0.85],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Sparks",
    mat: "BH_Spark",
    delay: 0.05,
    life: [0.3, 0.7],
    speed: [8, 22],
    size: [0.05, 0.11],
    rate: 0,
    burst: 50,
    radius: 0.6,
    shape: 0,
    thickness: 1,
    mode: 1,
    stretched: [2.2, 0.04],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.6, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 3,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Shell",
    mat: "BH_Shell",
    delay: 0.05,
    life: [0.7, 0.7],
    speed: [0, 0],
    size: [26, 26],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.15, 1.833333, 1.833333],
      [0.3, 0.7, 1.130952, 1.130952],
      [1, 1, 0.428571, 0.428571]
    ],
    fades: [
      [0, 0.45],
      [0.5, 0.25],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Flash",
    mat: "BH_GlowWhite",
    delay: 0,
    life: [0.2, 0.2],
    speed: [0, 0],
    size: [11, 11],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.3, 2.333333, 2.333333],
      [0.3, 1, 0.809524, 0.809524],
      [1, 0.5, -0.714286, -0.714286]
    ],
    fades: [
      [0, 1],
      [0.5, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Streak",
    mat: "BH_StreakH",
    delay: 0,
    life: [0.38, 0.38],
    speed: [0, 0],
    size: [64, 64],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.2, 3.2, 3.2],
      [0.25, 1, 1.266667, 1.266667],
      [1, 0.5, -0.666667, -0.666667]
    ],
    fades: [
      [0, 1],
      [0.5, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Veins",
    mat: "BH_Veins",
    delay: 0.08,
    life: [0.5, 0.75],
    speed: [0, 0],
    size: [12, 16],
    rate: 0,
    burst: 2,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.45, 1.666667, 1.666667],
      [0.3, 0.95, 0.97619, 0.97619],
      [1, 1.15, 0.285714, 0.285714]
    ],
    fades: [
      [0, 1],
      [0.5, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-0.436332, 0.436332],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Open",
    label: "Veins",
    mat: "BH_Veins",
    delay: 0.3,
    life: [0.5, 0.75],
    speed: [0, 0],
    size: [12, 16],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.45, 1.666667, 1.666667],
      [0.3, 0.95, 0.97619, 0.97619],
      [1, 1.15, 0.285714, 0.285714]
    ],
    fades: [
      [0, 1],
      [0.5, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-0.436332, 0.436332],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Rocks",
    label: "Grit",
    mat: "BH_Grit",
    delay: 0,
    life: [1.2, 2.2],
    speed: [0, 0],
    size: [0.03, 0.09],
    rate: 40,
    burst: 0,
    radius: 6,
    shape: 10,
    thickness: 0.7,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.2, 1],
      [0.8, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-3.490658, 3.490658],
    gravity: 0,
    drag: 0,
    orbit: 1.6,
    radial: -1.2,
    quat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Seed",
    label: "Halo",
    mat: "BH_SoftViolet",
    delay: 0,
    life: [0.2, 0.3],
    speed: [0, 0],
    size: [1.3, 1.7],
    rate: 14,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 0.7],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Seed",
    label: "TailCore",
    mat: "BH_GlowWhite",
    delay: 0,
    life: [0.08, 0.16],
    speed: [0, 0],
    size: [0.1, 0.16],
    rate: 110,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -1, -1],
      [1, 0, -1, -1]
    ],
    fades: [
      [0, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Seed",
    label: "Tail",
    mat: "BH_GlowViolet",
    delay: 0,
    life: [0.16, 0.3],
    speed: [0, 0],
    size: [0.22, 0.36],
    rate: 130,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -1, -1],
      [1, 0, -1, -1]
    ],
    fades: [
      [0, 0.8],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Seed",
    label: "Streak",
    mat: "BH_StreakH",
    delay: 0,
    life: [0.12, 0.2],
    speed: [0, 0],
    size: [2.2, 2.2],
    rate: 12,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Seed",
    label: "Specks",
    mat: "BH_GlowLilac",
    delay: 0,
    life: [0.7, 1.4],
    speed: [0.1, 0.6],
    size: [0.03, 0.08],
    rate: 60,
    burst: 0,
    radius: 0.25,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -0.333333, -0.333333],
      [0.6, 0.8, -1.166667, -1.166667],
      [1, 0, -2, -2]
    ],
    fades: [
      [0, 0],
      [0.1, 1],
      [0.7, 0.7],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Seed",
    label: "Head",
    mat: "BH_GlowWhite",
    delay: 0,
    life: [0.12, 0.18],
    speed: [0, 0],
    size: [0.42, 0.55],
    rate: 20,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0.6],
      [0.4, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Surge",
    label: "Veins",
    mat: "BH_VeinsCore",
    delay: 0,
    life: [0.18, 0.3],
    speed: [0, 0],
    size: [6, 10],
    rate: 7,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.2, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Surge",
    label: "Pulse",
    mat: "BH_SoftViolet",
    delay: 0,
    life: [0.4, 0.4],
    speed: [0, 0],
    size: [10, 13],
    rate: 3.5,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1.2, -0.6, -0.6],
      [1, 0.6, -0.6, -0.6]
    ],
    fades: [
      [0, 0],
      [0.4, 0.3],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Surge",
    label: "Arc_0",
    mat: "BH_Swoosh",
    delay: 0,
    life: [0.55, 0.8],
    speed: [0, 0],
    size: [13, 19],
    rate: 1.5,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.75, 0.35, 0.35],
      [1, 1.1, 0.35, 0.35]
    ],
    fades: [
      [0, 0],
      [0.25, 0.8],
      [0.7, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-9.075712, -6.632251],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Surge",
    label: "Orbit",
    mat: "BH_Spark",
    delay: 0,
    life: [0.4, 0.8],
    speed: [0, 0],
    size: [0.06, 0.12],
    rate: 120,
    burst: 0,
    radius: 7.5,
    shape: 10,
    thickness: 0.5,
    mode: 1,
    stretched: [3, 0.05],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.3, 1],
      [1, 0.5]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 6,
    radial: -8,
    quat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Surge",
    label: "Glints",
    mat: "BH_Flare",
    delay: 0,
    life: [0.12, 0.3],
    speed: [0, 0],
    size: [0.8, 2.2],
    rate: 26,
    burst: 0,
    radius: 5.5,
    shape: 10,
    thickness: 0.8,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 0],
      [0.4, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Surge",
    label: "Arc_3",
    mat: "BH_Swoosh",
    delay: 0.36,
    life: [0.55, 0.8],
    speed: [0, 0],
    size: [22, 28],
    rate: 2.7,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.75, 0.35, 0.35],
      [1, 1.1, 0.35, 0.35]
    ],
    fades: [
      [0, 0],
      [0.25, 0.8],
      [0.7, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-9.075712, -6.632251],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [-0.304998, 0.649656, -0.570428, -0.399418]
  },
  {
    prefab: "Surge",
    label: "Arc_1",
    mat: "BH_Swoosh",
    delay: 0.12,
    life: [0.55, 0.8],
    speed: [0, 0],
    size: [16, 22],
    rate: 1.9,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.75, 0.35, 0.35],
      [1, 1.1, 0.35, 0.35]
    ],
    fades: [
      [0, 0],
      [0.25, 0.8],
      [0.7, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-9.075712, -6.632251],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0.525469, 0.283548, -0.191255, 0.779041]
  },
  {
    prefab: "Surge",
    label: "Arc_2",
    mat: "BH_Swoosh",
    delay: 0.24,
    life: [0.55, 0.8],
    speed: [0, 0],
    size: [19, 25],
    rate: 2.3,
    burst: 0,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.75, 0.35, 0.35],
      [1, 1.1, 0.35, 0.35]
    ],
    fades: [
      [0, 0],
      [0.25, 0.8],
      [0.7, 0.6],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-9.075712, -6.632251],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0.214571, 0.540139, -0.800789, 0.14473]
  },
  {
    prefab: "Break",
    label: "KillCross",
    mat: "World_KillCross",
    delay: 0,
    life: [0.2, 0.2],
    speed: [0, 0],
    size: [0.5, 0.5],
    rate: 0,
    burst: 2,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -0.95, -0.95],
      [1, 0.05, -0.95, -0.95]
    ],
    fades: [
      [0, 1],
      [0.5, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0.698132, 0.872665],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Shards",
    mat: "World_Plate",
    delay: 0,
    life: [1, 1.9],
    speed: [5, 15],
    size: [0.5, 0.5],
    rate: 0,
    burst: 16,
    radius: 0.6,
    shape: 0,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, 0, 0],
      [0.75, 1, -2, -2],
      [1, 0, -4, -4]
    ],
    fades: [
      [0, 1],
      [1, 1]
    ],
    local: 1,
    angle: [0, 0],
    spin: [-7.330383, 7.330383],
    gravity: 1.3,
    drag: 0.3,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Smoke",
    mat: "World_Smoke",
    delay: 0,
    life: [1, 1.8],
    speed: [0.8, 3],
    size: [2.2, 3.6],
    rate: 0,
    burst: 8,
    radius: 0.8,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 1.1, 1.1],
      [1, 1.6, 1.1, 1.1]
    ],
    fades: [
      [0, 0],
      [0.1, 0.6],
      [1, 0]
    ],
    local: 1,
    angle: [0, 6.283186],
    spin: [-0.436332, 0.436332],
    gravity: 0,
    drag: 1.5,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Flash",
    mat: "World_GlowHot",
    delay: 0,
    life: [0.14, 0.14],
    speed: [0, 0],
    size: [4.5, 4.5],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.3, 2.8, 2.8],
      [0.25, 1, 1.133333, 1.133333],
      [1, 0.6, -0.533333, -0.533333]
    ],
    fades: [
      [0, 1],
      [0.4, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Sparks",
    mat: "World_SparkHot",
    delay: 0,
    life: [0.3, 0.8],
    speed: [8, 22],
    size: [0.05, 0.12],
    rate: 0,
    burst: 40,
    radius: 0.3,
    shape: 0,
    thickness: 1,
    mode: 1,
    stretched: [2.5, 0.05],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.6, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0.8,
    drag: 2,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Ring",
    mat: "World_ShockRing",
    delay: 0,
    life: [0.4, 0.4],
    speed: [0, 0],
    size: [8, 8],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.1, 1.857143, 1.857143],
      [0.35, 0.75, 1.120879, 1.120879],
      [1, 1, 0.384615, 0.384615]
    ],
    fades: [
      [0, 1],
      [0.6, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Arcs",
    mat: "World_Arc",
    delay: 0,
    life: [0.07, 0.13],
    speed: [0, 0],
    size: [2.2, 3.4],
    rate: 0,
    burst: 3,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.7, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Arcs",
    mat: "World_Arc",
    delay: 0.08,
    life: [0.07, 0.13],
    speed: [0, 0],
    size: [2.2, 3.4],
    rate: 0,
    burst: 3,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.7, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "KillCore",
    mat: "World_GlowHot",
    delay: 0,
    life: [0.09, 0.09],
    speed: [0, 0],
    size: [7, 7],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [],
    fades: [
      [0, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "SparksLong",
    mat: "World_SparkHot",
    delay: 0,
    life: [0.25, 0.5],
    speed: [22, 46],
    size: [0.07, 0.16],
    rate: 0,
    burst: 34,
    radius: 0.3,
    shape: 0,
    thickness: 1,
    mode: 1,
    stretched: [5, 0.06],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.6, 1],
      [1, 0]
    ],
    local: 1,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 3,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "KillStar",
    mat: "World_KillStar",
    delay: 0,
    life: [0.22, 0.22],
    speed: [0, 0],
    size: [9, 9],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.3, 3.5, 3.5],
      [0.2, 1, 1.375, 1.375],
      [1, 0.4, -0.75, -0.75]
    ],
    fades: [
      [0, 1],
      [0.4, 0.8],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "Fire",
    mat: "World_Fire",
    delay: 0,
    life: [0.3, 0.55],
    speed: [0.5, 3],
    size: [1.6, 2.8],
    rate: 0,
    burst: 7,
    radius: 0.5,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 0.8, 0.8],
      [1, 1.3, 0.8, 0.8]
    ],
    fades: [
      [0, 1],
      [0.2, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Break",
    label: "KillCrossB",
    mat: "World_KillCross",
    delay: 0,
    life: [0.2, 0.2],
    speed: [0, 0],
    size: [0.5, 0.5],
    rate: 0,
    burst: 2,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -0.95, -0.95],
      [1, 0.05, -0.95, -0.95]
    ],
    fades: [
      [0, 1],
      [0.5, 1],
      [1, 0]
    ],
    local: 0,
    angle: [-0.872665, -0.698132],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Impact",
    label: "Ring",
    mat: "Sky_ShockRing",
    delay: 0,
    life: [0.36, 0.36],
    speed: [0, 0],
    size: [7, 7],
    rate: 0,
    burst: 1,
    radius: 0,
    shape: -1,
    thickness: 1,
    mode: 4,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.15, 0.85, 0.85],
      [1, 1, 0.85, 0.85]
    ],
    fades: [
      [0, 1],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Impact",
    label: "Sparks",
    mat: "Sky_Spark",
    delay: 0,
    life: [0.4, 0.9],
    speed: [6, 15],
    size: [0.05, 0.12],
    rate: 0,
    burst: 26,
    radius: 0.3,
    shape: 4,
    thickness: 1,
    mode: 1,
    stretched: [1.5, 0.05],
    sizeKeys: [],
    fades: [
      [0, 1],
      [0.6, 0.9],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 1.8,
    drag: 0.6,
    orbit: 0,
    radial: 0,
    quat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]
  },
  {
    prefab: "Impact",
    label: "Dust",
    mat: "Sky_Dust",
    delay: 0,
    life: [0.8, 1.5],
    speed: [1, 3.2],
    size: [2.2, 3.6],
    rate: 0,
    burst: 7,
    radius: 0.8,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 0.5, 1.333333, 1.333333],
      [0.3, 0.9, 0.952381, 0.952381],
      [1, 1.3, 0.571429, 0.571429]
    ],
    fades: [
      [0, 0],
      [0.12, 0.5],
      [0.5, 0.3],
      [1, 0]
    ],
    local: 0,
    angle: [0, 6.283186],
    spin: [-0.523599, 0.523599],
    gravity: 0,
    drag: 1.5,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  },
  {
    prefab: "Impact",
    label: "Embers",
    mat: "Sky_GlowIce",
    delay: 0,
    life: [0.7, 1.6],
    speed: [0.5, 3],
    size: [0.04, 0.1],
    rate: 0,
    burst: 14,
    radius: 1.2,
    shape: 0,
    thickness: 1,
    mode: 0,
    stretched: [2, 0],
    sizeKeys: [
      [0, 1, -1, -1],
      [1, 0, -1, -1]
    ],
    fades: [
      [0, 1],
      [0.6, 0.7],
      [1, 0]
    ],
    local: 0,
    angle: [0, 0],
    spin: [0, 0],
    gravity: 0,
    drag: 0,
    orbit: 0,
    radial: 0,
    quat: [0, 0, 0, 1]
  }
];

// gallery:shared/cosmic/quads.ts
import * as T3 from "three/webgpu";
import { attribute, cameraPosition as cameraPosition2, cameraWorldMatrix, positionGeometry as positionGeometry2 } from "three/tsl";
var pose = code(`
fn luminousQuad(vertex:vec3f,center:vec3f,axis:vec3f,size:vec4f,cam:vec3f,frame:mat4x4f)->vec3f{
  let v=normalize(cam-center+1e-7);
  var u=frame[0].xyz;
  var w=frame[1].xyz;
  if(dot(axis,axis)>1e-7){
    u=normalize(cross(axis,v)+1e-6);
    w=cross(v,u);
  }
  return center+(u*size.z+w*size.w)*vertex.x*size.x+(w*size.z-u*size.w)*vertex.y*size.y;
}
`);
var info = attribute("particleState", "vec4");
var tint = attribute("particleLight", "vec4");
var p = attribute("particlePosition", "vec3");
var axis = attribute("particleAxis", "vec3");
var size = attribute("particleSize", "vec4");
var Quads = class {
  geometry = new T3.InstancedBufferGeometry();
  mesh;
  buf;
  used = 0;
  constructor(cast, n, m, order) {
    const g = this.geometry;
    g.setAttribute("position", new T3.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setAttribute("uv", new T3.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    this.buf = new T3.InstancedInterleavedBuffer(new Float32Array(n * 18), 18);
    this.buf.setUsage(T3.DynamicDrawUsage);
    for (const [key, count, start] of [
      ["Position", 3, 0],
      ["Axis", 3, 3],
      ["Size", 4, 6],
      ["State", 4, 10],
      ["Light", 4, 14]
    ])
      g.setAttribute("particle" + key, new T3.InterleavedBufferAttribute(this.buf, count, start));
    m.positionNode = pose(positionGeometry2, p, axis, size, cameraPosition2, cameraWorldMatrix);
    this.mesh = cast.mesh(g, m, order);
    g.instanceCount = 0;
  }
  put(origin, direction, width, length, rotation, a, b, c, d, r, g, blue, alpha) {
    const i = this.used++ * 18, data = this.buf.array;
    origin.toArray(data, i);
    data[i + 3] = direction?.x ?? 0;
    data[i + 4] = direction?.y ?? 0;
    data[i + 5] = direction?.z ?? 0;
    data[i + 6] = width;
    data[i + 7] = length;
    data[i + 8] = Math.cos(rotation);
    data[i + 9] = Math.sin(rotation);
    data[i + 10] = a;
    data[i + 11] = b;
    data[i + 12] = c;
    data[i + 13] = d;
    data[i + 14] = r;
    data[i + 15] = g;
    data[i + 16] = blue;
    data[i + 17] = alpha;
  }
  flush() {
    if (this.used > this.buf.count) throw Error(this.mesh.name + " particle capacity exceeded");
    this.mesh.visible = this.used > 0;
    this.geometry.instanceCount = this.used;
    if (this.used) {
      this.buf.clearUpdateRanges();
      this.buf.addUpdateRange(0, this.used * 18);
      this.buf.needsUpdate = true;
    }
    this.used = 0;
  }
};

// gallery:shared/cosmic/stardust.ts
import * as T4 from "three/webgpu";
import { attribute as attribute2, cameraWorldMatrix as cameraWorldMatrix2, positionGeometry as positionGeometry3, texture, uniform as uniform2, varying, vec4 as vec42 } from "three/tsl";
var move = code(`
fn singularDust(seed:vec4f,corner:vec3f,clock:vec4f,flight:vec3f,goal:vec3f,rot:mat3x3f,
    drive:vec4f,frame:mat4x4f)->vec4f{
  let kind=drive.x;
  let gather=kind<-.5;
  let burst=kind>1.5 && kind<2.5;
  let trail=kind>2.5;
  let t=clock.x;
  let life=mix(select(select(select(1.,.35,gather),.9,burst),.5,trail),
               select(select(select(2.2,.7,gather),2.6,burst),1.1,trail),seed.w);
  let age=select(fract(clock.y/life+seed.z*7.+seed.x),(t-clock.z-seed.z*.04)/life,burst);
  let born=t-age*life;
  if(age<0. || age>=1. || born<clock.z-.00001 || born>clock.w){return vec4f(goal,-1.);}
  let attract=select(mix(3.5,16.,seed.z),mix(.25,.8,seed.z),gather);
  let rad=select(select(attract,mix(.5,2.5,seed.z),burst),.3*seed.z,trail);
  let h=2.*seed.x-1.;
  let a=6.28318530718*seed.y;
  let m=sqrt(saturate(1.-h*h));
  let dir=vec3f(m*cos(a),h,-m*sin(a));
  var head:vec3f;
  var prev:vec3f;
  for(var i=0;i<2;i++){
    let u=max(0.,age-f32(i)*.03);
    let dt=u*life;
    var p:vec3f;
    if(trail){
      let hist=min(30.999,dt*30.);
      let time=t-floor(hist)/30.;
      let a0=pow(1.-saturate(time/drive.w),2.4);
      let a1=pow(1.-saturate((time-1./30.)/drive.w),2.4);
      p=mix(goal,flight,mix(a0,a1,fract(hist)))+dir*(rad*(.25+.75*u)+.5*dt);
    }else if(burst){
      p=dir*(rad+24.*(.35+.65*seed.w)*(1.-exp(-2.2*dt))/2.2);
    }else{
      let ang=a-select(1.4,.8,gather)*6.2831853*u*u*(seed.w*.8+.6);
      p=vec3f(m*cos(ang),h,-m*sin(ang))*rad*pow(1.-u,select(2.6,2.2,gather));
    }
    let phase=dt*(vec3f(3.1,2.3,2.7)+seed.xzy*4.)+seed.ywx*40.;
    p+=sin(phase)*vec3f(1.,1.,-1.)*drive.y*u;
    if(!trail){p=goal+(rot*p)*drive.z;}
    if(i==0){head=p;}else{prev=p;}
  }
  let right=frame[0].xyz;
  let up=frame[1].xyz;
  let motion=head-prev;
  let vel=vec2f(dot(motion,right),dot(motion,up));
  let speed=length(vel);
  let along=select(right,(right*vel.x+up*vel.y)/max(.00001,speed),speed>1e-5);
  let across=cross(along,frame[2].xyz);
  let stretch=select(select(select(1.6,1.5,gather),1.4,burst),.5,trail);
  let width=mix(select(select(select(.012,.008,gather),.02,burst),.01,trail),
                select(select(select(.035,.02,gather),.07,burst),.03,trail),fract(seed.y*7.31+seed.z));
  let size=width*saturate(age/.1)*saturate((1.-age)/.4);
  let q=head+along*(corner.x*(size+stretch*speed))+across*(corner.y*size);
  return vec4f(q,age);
}
`);
function stardust(cast, path, ph, tilt, glow, anchor) {
  const flight = uniform2(path.from), pose2 = new T4.Matrix4();
  for (const [name, count, kind, start, stop, turb, fade, gain] of [
    ["GatherGpu", 260, -1, -cast.offset, 0, 0.03, 0.4, 3],
    ["TrailGpu", 700, 3, 0, ph.open, 0.15, 0.4, 3],
    ["DustGpu", 3200, 0, ph.open, ph.silent, 0.2, 0.4, 1.4],
    ["EmbersGpu", 5e3, 2, ph.blast, ph.blast + 0.04, 0.6, 0.6, 3]
  ]) {
    if (kind === -1 && cast.offset <= 0) continue;
    const goal = uniform2(kind === -1 ? anchor.position : path.goal);
    const rng = dotNet(12345);
    const geo = new T4.InstancedBufferGeometry();
    geo.setAttribute(
      "position",
      new T4.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)
    );
    geo.setAttribute("uv", new T4.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    geo.setIndex([0, 1, 2, 1, 3, 2]);
    geo.setAttribute(
      "dustSeed",
      new T4.InstancedBufferAttribute(Float32Array.from({ length: 4 * count }, rng), 4)
    );
    geo.instanceCount = count;
    const phase = uniform2(new T4.Vector4(0, 0, start, stop)), drive2 = uniform2(new T4.Vector4(kind, turb, 1.9, ph.open));
    const orientation = new T4.Matrix3();
    if (kind === 0) orientation.setFromMatrix4(new T4.Matrix4().makeRotationFromQuaternion(tilt));
    const seed = attribute2("dustSeed", "vec4");
    const pos = move(
      seed,
      positionGeometry3,
      phase,
      flight,
      goal,
      uniform2(orientation),
      drive2,
      cameraWorldMatrix2
    );
    const u = pos.w;
    const a = u.div(0.15).saturate().mul(u.oneMinus().div(fade).saturate());
    const flicker = phase.y.mul(seed.x.mul(30).add(20)).add(seed.y.mul(50)).sin().mul(-0.15).add(0.85).mul(gain);
    const rgb = vec42(seed.x.mul(-0.43).add(0.93), seed.x.mul(-0.62).add(0.9), 1, 1);
    const col = varying(vec42(rgb.xyz.mul(flicker).mul(a), a));
    const mat = cast.material("BlackHole | " + name, col.mul(texture(glow).r), "add");
    mat.positionNode = pos.xyz;
    const mesh = cast.mesh(geo, mat, 108);
    cast.layers.push(({ t }) => {
      mesh.visible = t >= start && t < stop + (kind === 3 ? 1.1 : kind === 2 ? 2.6 : kind === -1 ? 0.25 : 0);
      if (!mesh.visible) return;
      phase.value.x = t;
      phase.value.y = cast.host.state.time.value;
      if (kind === 0) drive2.value.z = 1.9 * (1 - 0.7 * clamp((t - ph.collapse) / 0.45) ** 2);
      if (kind === -1) {
        drive2.value.z = 1;
        orientation.setFromMatrix4(pose2.makeRotationFromQuaternion(anchor.rotation));
      }
    });
  }
}

// gallery:shared/cosmic/particles.ts
var color = (v) => vec3(v[0], v[1], v[2]);
function universal(cast, images, key, paint) {
  const { maps, high, low, warp: warp2, power, boost, ramp: ramp2, intensity, dissolve, width, soft } = paint;
  const coord = (m) => uv().mul(vec2(m.scale[0], m.scale[1])).add(vec2(m.scroll[0], m.scroll[1]).mul(cast.host.state.time));
  const fetch3 = (m, q) => texture2(images.get(m.name), q).r;
  let bend = vec2(0);
  if (maps.Distort) {
    const q = coord(maps.Distort);
    bend = vec2(fetch3(maps.Distort, q), fetch3(maps.Distort, q.yx.add(0.37))).sub(0.5).mul(warp2);
  }
  const v = fetch3(maps.Main, coord(maps.Main).add(bend)).max(0).pow(power);
  let rgb = mix(color(low), color(high), smoothstep(ramp2[0], ramp2[1], v)).mul(intensity).mul(tint.rgb);
  let a = v.mul(boost).saturate().mul(paint.alpha * high[3]);
  if (maps.Mask) a = a.mul(fetch3(maps.Mask, coord(maps.Mask).add(bend.mul(0.5))));
  if (maps.Dissolve) {
    const amount = info.x.add(paint.fade).add(tint.w.oneMinus().mul(dissolve)).saturate();
    const d = fetch3(maps.Dissolve, coord(maps.Dissolve).add(bend));
    const lo = amount.mul(1 + 2 * width).sub(2 * width), hi = lo.add(2 * width);
    const keep = smoothstep(lo, hi, d);
    const band = keep.mul(smoothstep(hi, hi.add(0.08), d).oneMinus()).mul(amount.step(2e-3));
    rgb = rgb.add(color(paint.edge).mul(intensity).mul(band));
    a = a.mul(keep).mul(mix(tint.w, 1, dissolve));
  } else a = a.mul(tint.w);
  if (key === "BH_Shell" || key === "BH_AimRim" || key === "BH_AimBody") {
    const dot = normalWorld.dot(cameraPosition3.sub(positionWorld).normalize()).abs().saturate();
    if (key === "BH_AimBody") a = a.mul(dot.sqrt().mul(0.6).add(0.4));
    else {
      const shell = key === "BH_Shell";
      const facing = dot.oneMinus().pow(shell ? 3.2 : 3.5);
      a = a.mul(facing);
      rgb = rgb.add((shell ? vec3(0.3, 0.168, 0.6) : vec3(0.24, 0.135, 1.17)).mul(facing));
    }
  }
  if (soft) a = a.mul(cast.eye.add(positionView.z).div(soft).saturate());
  if (key === "BH_Swoosh" || key.startsWith("World_") || key === "BH_Rays" || key === "BH_Shell")
    rgb = rgb.mul(mix(0.19, 1, smoothstep(-0.1, 0.02, cameraPosition3.y)));
  const mat = cast.material(
    "SC | " + key,
    vec43(rgb.mul(a.saturate()), a.saturate()),
    paint.blend === 1 ? "add" : "over"
  );
  if (["BH_Rays", "BH_SoftWhite", "World_KillCross", "World_KillStar"].includes(key)) mat.depthTest = false;
  if (key === "BH_Shell") mat.side = T5.FrontSide;
  return mat;
}
var z = v3(0, 0, 1);
function source(e, origin, rot, scale2, begin, end, kill, gain) {
  const [x, y, z2, w] = e.quat;
  const frame = rot.clone().multiply(new T5.Quaternion(-x, -y, z2, w)).normalize();
  return { e, origin, scale: scale2, frame, begin: begin + e.delay, end, kill, gain };
}
var orbitArcs = {
  Arc_0: [[17.1, 0.702, 1.55, -7.35, 0.44]],
  Arc_1: [
    [17.36, 0.666, 2.263, -8.31, 0.35],
    [19.6, 0.687, 2.38, -7.41, 0.624]
  ],
  Arc_2: [
    [20.75, 0.719, 0.643, -7.59, 0.586],
    [19.62, 0.633, 2.4, -7.23, 0.49]
  ],
  Arc_3: [
    [22.14, 0.716, 2.472, -8.45, 1.16],
    [24.75, 0.793, 1.746, -8.88, 0.957]
  ]
};
var ringBurn = [
  [0, 0, 0.25, 0.25],
  [0.4, 0.1, 0.833333, 0.833333],
  [1, 0.95, 1.416667, 1.416667]
];
function schedule(groups) {
  const particles = [];
  const rng = dice(92133);
  const range = (a) => rng(a[0], a[1]);
  for (const group of groups) {
    const { e, begin, end } = group;
    const n = e.burst + Math.max(0, Math.floor((end - begin) * e.rate + 1e-6));
    for (let i = 0; i < n; i++) {
      const start = begin + (i < e.burst ? 0 : (i - e.burst + 1) / e.rate);
      const a = rng(0, TAU);
      const h = e.shape === 4 ? Math.cos((e.prefab === "Muzzle" ? 28 : 42) * deg * Math.sqrt(rng())) : rng(-1, 1);
      const r = e.radius * (1 - e.thickness + e.thickness * rng()) ** (e.shape === 0 ? 1 / 3 : 0.5);
      const p2 = {
        group,
        start,
        life: range(e.life),
        size: range(e.size),
        angle: range(e.angle),
        spin: range(e.spin),
        a,
        h,
        rad: r,
        speed: range(e.speed),
        id: i
      };
      if (e.label === "Rays") p2.size = e.delay === 0 ? 45.6 : 49.2;
      if (e.label === "RingIn") p2.size *= 0.975;
      const arc = orbitArcs[e.label]?.[i];
      if (arc) {
        p2.size = arc[0];
        p2.life = arc[1];
        p2.angle = arc[2];
        p2.spin = arc[3];
      }
      particles.push(p2);
    }
  }
  return particles;
}
var curve = (keys, u) => {
  if (!keys.length) return 1;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (u <= b[0]) {
      const dt = Math.max(1e-6, b[0] - a[0]), t = (u - a[0]) / dt;
      if (a.length === 2) return lerp(a[1], b[1], t);
      return lerp(a[1], b[1], t * t * (3 - 2 * t)) + dt * t * (1 - t) * ((1 - t) * a[3] - t * b[2]);
    }
  }
  return keys[keys.length - 1][1];
};
function pieces(cast, key, n, geo, mat, order) {
  const state = new T5.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const tone = new T5.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  if (key !== "BH_Rock") {
    geo.setAttribute("particleState", state);
    geo.setAttribute("particleLight", tone);
  }
  const mesh = cast.hold(new T5.InstancedMesh(cast.hold(geo), mat, n));
  mesh.name = "SC | " + key;
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  cast.root.add(mesh);
  const o = new T5.Object3D(), q = new T5.Quaternion();
  let i = 0;
  return {
    put(pos, axis2, group, size2, angle2, alpha, boost) {
      o.position.copy(pos);
      if (key === "BH_Rock") o.quaternion.setFromAxisAngle(axis2, angle2);
      else o.quaternion.copy(group.frame).multiply(q.setFromAxisAngle(z, angle2));
      if (key === "World_Plate") o.scale.set(size2, size2 * 0.24, size2 * 0.7);
      else o.scale.setScalar(size2);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      const g = group.gain * boost;
      tone.setXYZW(i, g, g, g, alpha);
      i++;
    },
    flush() {
      mesh.visible = i > 0;
      mesh.count = i;
      if (i) {
        mesh.instanceMatrix.needsUpdate = true;
        tone.needsUpdate = true;
      }
      i = 0;
    }
  };
}
async function collect(cast, groups, images, path, ph, stones = [], aim) {
  const items = schedule(groups);
  const keys = [...new Set(items.map((p2) => p2.group.e.mat))];
  const files = new Set(keys.flatMap((k) => Object.values(materials[k]?.maps ?? {}).map((m) => m.name)));
  await Promise.all(
    [...files].map(async (name) => {
      if (!images.has(name)) images.set(name, await cast.texture(name));
    })
  );
  const batches = /* @__PURE__ */ new Map(), solid = /* @__PURE__ */ new Map();
  for (const k of keys) {
    const parts = items.filter((p2) => p2.group.e.mat === k);
    const count = parts.length;
    if (k === "BH_Rock") {
      const eye = positionWorld.sub(cameraPosition3);
      const ray = uniform3(path.goal).sub(cameraPosition3).normalize();
      const scatter = ray.dot(eye.normalize()).saturate().pow(49).mul(smoothstep(0.97, 4.95, eye.length()));
      const base = normalWorld.y.add(1).mul(68e-4).mul(vec3(0.73, 0.69, 1));
      const stone = cast.material(
        "BlackHole | expelled basalt",
        base.add(scatter.mul(vec3(0.235, 0.103, 0.54))),
        "solid"
      );
      stones.forEach((geo, i) => solid.set(k + i, pieces(cast, k, count, geo, stone, 0)));
      continue;
    }
    if (k === "World_Plate") {
      const plate = cast.material(
        "Drone | broken armour",
        normalWorld.y.mul(0.38).add(0.48).mul(vec3(0.1, 0.11, 0.13)),
        "solid"
      );
      const captured = uniform3(0), captureRadius = 4.73 * (cast.host.params.horizonSize ?? 1);
      if (ph)
        cast.layers.push(({ t }) => {
          const squeeze = clamp((t - ph.collapse) / 0.45);
          captured.value = t < ph.silent ? captureRadius * (1 - squeeze * squeeze) : 0;
        });
      plate.maskNode = positionWorld.distance(uniform3(path.goal)).greaterThan(captured);
      solid.set(k, pieces(cast, k, count, new T5.BoxGeometry(), plate, 0));
      continue;
    }
    const paint = materials[k], mat = universal(cast, images, k, paint);
    if (parts[0].group.e.mode === 4) {
      const geo = k === "BH_Shell" || k === "BH_AimBody" || k === "BH_AimRim" ? new T5.SphereGeometry(1, 32, 20) : new T5.PlaneGeometry();
      solid.set(k, pieces(cast, k, count, geo, mat, paint.order));
    } else batches.set(k, new Quads(cast, count, mat, paint.order));
  }
  const pos = v3(), axis2 = v3(), vel = v3(), anchor = v3();
  return (t) => {
    const shrink = ph ? 1 - 0.7 * clamp((t - ph.collapse) / 0.45) ** 2 : 1;
    for (const p2 of items) {
      const { group: g, life, start } = p2;
      const born = g.begin - g.e.delay;
      const immediate = g.e.prefab === "Open" || g.e.prefab === "Explode" || g.e.prefab === "Break" || g.e.prefab === "Muzzle";
      const age = t - start + (immediate ? 1 / 60 : 0);
      if (t < born - 1e-6 || age < 0 || age >= life || t >= g.kill) continue;
      const { e, frame, origin, gain } = g, u = age / life;
      const scale2 = g.scale * (e.prefab === "Core" ? shrink : 1);
      const smoke = e.mat === "BH_Smoke";
      const alpha = curve(e.fades, u) * (smoke ? 0.47 : 1), size2 = p2.size * curve(e.sizeKeys, u) * scale2 * (smoke ? 0.79 : e.label === "CoreFlash" ? 1.28 : 1);
      if (alpha <= 1e-3 || size2 < 1e-5) continue;
      const ang = p2.angle + p2.spin * age;
      const dist = e.drag > 0 ? (1 - Math.exp(-e.drag * age)) / e.drag : age;
      const a = p2.a + e.orbit * age, c = Math.cos(a), s = Math.sin(a), r = Math.sqrt(1 - p2.h * p2.h);
      const velocity = e.local && e.mat !== "BH_Rock" ? p2.speed / scale2 : p2.speed;
      const speed = velocity * Math.exp(-e.drag * age) + e.radial;
      const radial = p2.rad + velocity * dist + e.radial * age;
      if (e.shape === 10) {
        axis2.set(c, s, 0);
        pos.copy(axis2).multiplyScalar(radial);
        vel.set(c * speed - s * radial * e.orbit, s * speed + c * radial * e.orbit, 0);
      } else if (e.shape === 4) {
        axis2.set(c * r, s * r, -p2.h);
        pos.set(c * p2.rad, s * p2.rad, 0).addScaledVector(axis2, velocity * dist);
        vel.copy(axis2).multiplyScalar(speed);
      } else {
        axis2.set(c * r, p2.h, -s * r);
        pos.copy(axis2).multiplyScalar(radial);
        vel.copy(axis2).multiplyScalar(speed);
      }
      pos.applyQuaternion(frame).multiplyScalar(scale2);
      if (e.prefab === "Seed" && path) {
        if (e.local) pos.add(cast.at(start).marks.center ?? locate(path, start, anchor));
        else pos.add(aim?.seed ?? locate(path, t, anchor));
      } else pos.add(origin);
      vel.applyQuaternion(frame).multiplyScalar(scale2);
      pos.y -= e.gravity * 4.905 * age * age;
      vel.y -= e.gravity * 9.81 * age;
      if (e.mode === 4) {
        const exposure = e.mat === "BH_Swoosh" ? orbitArcs[e.label]?.[p2.id]?.[4] ?? 1 : 1;
        solid.get(e.mat === "BH_Rock" ? e.mat + p2.id % stones.length : e.mat).put(pos, axis2, g, size2, ang, alpha, exposure);
        continue;
      }
      const stretch = e.mode === 1;
      let length = stretch ? size2 * e.stretched[0] + vel.length() * e.stretched[1] : size2;
      if (e.mat === "BH_StreakH")
        length *= e.prefab === "Open" ? 9 / 64 : e.prefab === "Collapse" ? 3 / 20 : e.prefab === "Seed" ? 0.5 / 2.2 : 1.2 / 5;
      if (e.mat === "World_KillCross")
        length = scale2 * 13 * (u <= 0.25 ? lerp(0.35, 1, u * 4) : 1 + (u - 0.25) * 0.2);
      const dissolve = e.label === "Veins" ? u : e.mat === "World_ShockRing" ? curve(ringBurn, u) : 0;
      batches.get(e.mat).put(
        pos,
        stretch ? vel : null,
        size2 * 0.5,
        length * 0.5,
        ang,
        dissolve,
        0,
        0,
        0,
        gain,
        gain,
        gain,
        alpha
      );
    }
    for (const b of batches.values()) b.flush();
    for (const b of solid.values()) b.flush();
  };
}
async function holeParticles(cast, path, ph, rot, stones, veins, anchor, capturedScales) {
  const gain = {
    Aim: { Ring: 0.092, RingB: 0.115, Glow: 0.22, BodyRim: 0.52, Arcs: 0.7 },
    Open: { Nebula: 0.19, Whiteout: 0.34, Veins: 0.55, Flash: 0.89 },
    Collapse: { RingIn: 1.53 },
    Explode: { Whiteout: 0.145, Rays: 0.42, CoreFlash: 1.56, Smoke: 0.33, Haze: 0.53 }
  };
  const begin = {
    Muzzle: 0,
    Seed: 0,
    Open: ph.open,
    Core: ph.open,
    Rocks: ph.open,
    Surge: ph.surge,
    Collapse: ph.collapse,
    Explode: ph.blast
  };
  const groups = [], identity = new T5.Quaternion();
  const yaw = new T5.Quaternion().setFromAxisAngle(v3(0, 1, 0), -Math.atan2(-path.axis.x, path.axis.z));
  for (const e of emitters) {
    const k = e.prefab;
    if (k === "Impact" || k === "Aim" || k === "Break") continue;
    const muzzle = k === "Muzzle", core2 = k === "Core" || k === "Rocks";
    const dir = muzzle || k === "Seed" ? yaw : core2 || k === "Surge" ? rot : identity;
    groups.push(
      source(
        e,
        muzzle ? path.from : path.goal,
        dir,
        muzzle ? 1 : 1.9,
        begin[k],
        k === "Seed" ? ph.open : k === "Surge" ? ph.collapse : core2 ? ph.silent : begin[k],
        core2 ? ph.silent : k === "Surge" ? ph.collapse + 0.35 : Infinity,
        gain[k]?.[e.label] ?? 1
      )
    );
  }
  const held = cast.offset > 0 ? emitters.filter((e) => e.prefab === "Aim").map((e) => {
    const g = source(e, anchor.position, identity, 1, -cast.offset, 0, 0.25, gain.Aim[e.label] ?? 1);
    groups.push(g);
    return { g, rotation: g.frame.clone() };
  }) : [];
  const scaleByID = capturedScales ?? {
    drone53: 1.266261,
    drone34: 1.376509,
    drone52: 1.283354,
    drone43: 1.292125,
    drone44: 1.280734,
    drone31: 1.433447,
    drone35: 1.267123,
    drone36: 1.42532,
    drone41: 1.267309,
    drone45: 1.465338
  };
  const kills = emitters.filter((e) => e.prefab === "Break");
  const samples = cast.host.samples;
  for (let i = 1; i < samples.length; i++)
    for (const [name, width] of Object.entries(scaleByID)) {
      const at = samples[i], p2 = samples[i - 1].marks[name];
      if (!p2 || at.marks[name]) continue;
      const start = tick(at.t - cast.offset);
      const scale2 = width * Math.max(1, Math.min(3, p2.distanceTo(at.marks.view ?? at.hero) * 0.035));
      const axis2 = path.goal.clone().sub(p2).normalize();
      if (start >= ph.blast) axis2.negate();
      const rot2 = new T5.Quaternion().setFromUnitVectors(v3(0, 0, -1), axis2);
      for (const e of kills) {
        const glow = start < ph.blast && (e.mat === "World_KillCross" || e.mat === "World_KillStar") ? 0.61 : 1;
        groups.push(source(e, p2, rot2, scale2, start, start, Infinity, glow));
      }
    }
  const maps = /* @__PURE__ */ new Map([["BHVeins", veins]]);
  const draw = await collect(cast, groups, maps, path, ph, stones, anchor);
  stardust(cast, path, ph, rot, maps.get("Glow"), anchor);
  cast.layers.push(({ t }) => {
    if (t < 0.25) for (const { g, rotation } of held) g.frame.multiplyQuaternions(anchor.rotation, rotation);
    draw(t);
  });
}

// gallery:shared/cosmic/light.ts
function lighting(cast) {
  const lights = [], { state } = cast.host;
  let seen = 0;
  const add = (pos, color2, power, range, impact = 0) => {
    if (power < 1e-4) return;
    const b = lights[seen] ??= { p: v3(), color: color2, power, range, weight: 0, impact };
    b.p.copy(pos);
    b.color = color2;
    b.power = power;
    b.range = range;
    b.impact = impact;
    b.weight = power / (1 + Math.max(0, pos.y - 4) ** 2 * 0.035);
    seen++;
  };
  function shade(cold) {
    const points = state.lamps.value.elements, colors = state.colors.value.elements;
    points.fill(0);
    colors.fill(0);
    lights.length = seen;
    lights.sort((a, b) => b.weight - a.weight);
    for (let i = 0; i < Math.min(4, seen); i++) {
      const { p: p2, color: color2, power, range, impact } = lights[i];
      colors[4 * i + 3] = impact;
      p2.toArray(points, i * 4);
      points[4 * i + 3] = 1 / (range * range);
      for (let k = 0; k < 3; k++) colors[4 * i + k] = power * color2.getComponent(k);
    }
    if (seen) {
      const { p: p2, weight } = lights[0];
      state.target.value.copy(p2);
      state.charge.value = Math.min(2.8, Math.sqrt(weight) * 0.23);
      if (cold) state.lightColor.value.set(1.36, 1.23, 1);
      else state.lightColor.value.set(2.15, 0.93, 1.2);
    } else state.charge.value = 0;
    seen = 0;
  }
  return { add, shade };
}
function ramp(t, duration, ...keys) {
  if (t < 0 || t >= duration) return 0;
  for (let i = 2; i < keys.length; i += 2) {
    const u = t / duration;
    if (u <= keys[i]) return lerp(keys[i - 1], keys[i + 1], (u - keys[i - 2]) / (keys[i] - keys[i - 2]));
  }
  return 0;
}
function quasarLights(cast, ph, from, center) {
  const { add, shade } = lighting(cast);
  const flash = v3(0.7, 0.55, 1), seed = v3(0.65, 0.45, 1), horizon = v3(0.6, 0.42, 1), nova = v3(0.75, 0.65, 1);
  const palm2 = v3(0.6, 0.4, 1);
  return (t, pos, hand) => {
    const a = t - ph.open;
    if (cast.offset > 0 && t < 0.25) {
      const age = t + cast.offset;
      add(hand, palm2, 2.2 * ramp(age % 0.5, 0.5, 0, 0.7, 0.5, 1, 1, 0.7) * (1 - clamp(t / 0.25)), 4);
    }
    add(from, flash, 7 * ramp(t, 0.3, 0, 0.4, 0.15, 1, 1, 0), 8);
    if (t >= 0 && a < 0.25)
      add(pos, seed, 5 * ramp(t % 0.4, 0.4, 0, 0.8, 0.5, 1, 1, 0.8) * (1 - clamp(a / 0.25)), 9);
    add(center, flash, 30 * ramp(a, 0.7, 0, 0.3, 0.12, 1, 0.4, 0.4, 1, 0), 40);
    if (a >= 0 && t < ph.silent) add(center, horizon, 16 * ramp(a % 0.8, 0.8, 0, 0.85, 0.5, 1, 1, 0.85), 34);
    add(center, flash, 18 * ramp(t - ph.collapse, 0.8, 0, 0.6, 0.45, 1, 0.6, 0.2, 1, 0), 30);
    add(center, nova, 70 * ramp(t - ph.blast, 1.6, 0, 0.4, 0.05, 1, 0.3, 0.45, 1, 0), 80);
    shade(false);
  };
}

// gallery:shared/cosmic/palm.ts
import * as T6 from "three/webgpu";
import { cameraWorldMatrix as cameraWorldMatrix3, positionGeometry as positionGeometry4, sampler as sampler2, texture as texture3, uniform as uniform4, vec4 as vec44 } from "three/tsl";
var tide = code(`
fn quasarPalm(p:vec2f,t:f32,streak:texture_2d<f32>,veins:texture_2d<f32>,smp:sampler)->vec4f{
  let r=length(p);
  let a=atan2(p.y,p.x+1e-6);
  let s=log(max(.047,r));
  let phase=a-1.84*s+3.56*t;
  let u=phase*.159155;
  let warp=.11*sin(phase*3.+.85*t)+.048*cos(phase*7.+3.3*t);
  let m=textureSampleBias(streak,smp,vec2f(2.*u+.21*t,.52*s+warp+t*.82),.3).r;
  let n=textureSampleBias(streak,smp,vec2f(3.*u-.29*t,1.1*s+warp*.41+t*1.32),.58).r;
  let noise=textureSample(veins,smp,vec2f(cos(phase),sin(phase))*r*.47+.5).r;
  let fold=.5+.5*cos(3.*phase+.74*m+.5*sin(3.*t+2.*a));
  let stream=fold*fold*(.21+.88*m+.81*n*n);
  let wind=(1.-smoothstep(.34,.97,r))*(.42+.58*smoothstep(.082,.23,r));
  let trace=tideLobe(14.*sin(phase*2.+warp+.36*m));
  let wisps=(stream*.75+trace*(.09+.36*n)+.21*m*m+.08*noise)*wind;
  let well=1.-smoothstep(.22,.72+.12*fold+.08*m,r);
  let density=saturate((.978+.047*m)*well+.16*wind);
  let breakUp=smoothstep(.06,.69,fold*.7+.46*n);
  let violet=smoothstep(.128,.23,r)*(.73+.26*m+.24*fold);
  let shade=vec3f(.0042,.0008,.015)+vec3f(.029,.005,.058)*violet;
  var rgb=shade*density+vec3f(.201,.035,.421)*wisps*breakUp*smoothstep(.105,.31,r);
  rgb+=vec3f(.16,.043,.36)*trace*wind*breakUp*smoothstep(.19,.33,r);
  let kernel=r-.112-.004*sin(phase*3.+.87*t);
  let shell=tideLobe(kernel*133.)*(.44+.71*n)+.22*tideLobe(kernel*36.);
  let curl=tideLobe(18.*sin(phase*1.5+.26*m))*(1.-smoothstep(.11,.36,r));
  rgb+=vec3f(1.77,1.13,2.57)*shell+vec3f(.47,.19,1.08)*curl*(.15+m);
  rgb+=vec3f(.086,.017,.18)*tideLobe(r*8.1)*(.26+noise*.61+m*n);
  let gain=smoothstep(.014,.21,t)*(1.-smoothstep(.87,1.,r));
  return vec4f(rgb*gain,density*gain);
}
fn tideLobe(v:f32)->f32{return exp2(-v*v);}
`);
var underpaint = code(`
fn quasarWash(p:vec2f,drive:vec2f)->vec4f{
  let r=length(p);
  let t=-2.5*drive.x;
  let drift=vec2f(.13,-.21)*t;
  let n=dyeGrain(p*4.6+drift)*.66+dyeGrain(p*12.5-drift)*.34-.5;
  let phase=atan2(p.y,p.x+.00001)*2.-r*12.+t;
  let lobe=.5+.5*cos(phase+n*1.4);
  let d=r*(1.10-.30*lobe)+.045*sin(phase*2.+r*6.+n*3.)-n*.24;
  let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
  let pool=1.-smoothstep(.34,.75,d);
  let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
  let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
  let haze=max(0.,mix(r,d,.27));
  let fall=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
  let a=fall*(.84+.10*pool+.045*wisp+.057*lobe+.08*n)*drive.y*.385;
  let c=mix(vec3f(.022,.002,.055),vec3f(.15,.009,.22),saturate(.24+.21*lip+.12*vein+.13*n));
  return vec4f(c*a,a);
}
fn dyeHash(p:vec2f)->f32{
  var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
fn dyeGrain(p:vec2f)->f32{
  let cell=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(dyeHash(cell),dyeHash(cell+vec2f(1.,0.)),f.x),
             mix(dyeHash(cell+vec2f(0.,1.)),dyeHash(cell+1.),f.x),f.y);
}
`);
function palm(cast, path, ph, flow, veins) {
  const anchor = { position: path.from.clone(), rotation: new T6.Quaternion(), seed: path.from.clone() };
  const { position, rotation, seed } = anchor;
  const clock2 = uniform4(0), streak = texture3(flow);
  const mat = cast.material(
    "Quasar | palm",
    tide(positionGeometry4.xy.mul(2), clock2, streak, texture3(veins), sampler2(streak))
  );
  mat.positionNode = cameraWorldMatrix3.mul(vec44(positionGeometry4.xy, 0, 0)).xyz;
  const unit = new T6.PlaneGeometry();
  const whirl = cast.mesh(unit, mat, 49);
  const airState = uniform4(new T6.Vector2()), floorState = uniform4(new T6.Vector2());
  const wash = cast.mesh(
    unit,
    cast.material("Quasar | transmitted violet", underpaint(positionGeometry4.xy.mul(2), airState)),
    -195
  );
  const floor = cast.mesh(
    unit,
    cast.material("Quasar | ground wash", underpaint(positionGeometry4.xy.mul(2), floorState)),
    -197
  );
  wash.layers.set(29);
  floor.layers.set(29);
  floor.rotation.x = -Math.PI / 2;
  const forward = v3(), vertical = v3(), axis2 = v3(), view = v3(), matrix = new T6.Matrix4();
  const bearing = (a, d) => {
    if (d.lengthSq() > 2.2) a.subVectors(d, position);
    else a.copy(d);
    return a.normalize();
  };
  cast.layers.push((f2) => {
    const { t, marks, camera } = f2;
    const held = t < 0;
    const age = held ? t + cast.offset : t;
    const point = marks.holdPoint;
    if (point && point.lengthSq() > 0.01) position.copy(point);
    else if (f2.bones.RightHand) position.copy(f2.bones.RightHand).addScaledVector(f2.forward, 0.22);
    else position.copy(path.from);
    bearing(forward, marks.holdF ?? f2.forward);
    bearing(vertical, marks.holdU ?? up);
    axis2.crossVectors(forward, vertical).normalize();
    vertical.crossVectors(axis2, forward).normalize();
    if (axis2.lengthSq() > 0.01)
      rotation.setFromRotationMatrix(matrix.makeBasis(axis2, vertical, forward.negate()));
    else rotation.identity();
    if (t >= 0 && t < ph.open && marks.center?.lengthSq() > 0.01) seed.copy(marks.center);
    else locate(path, t, seed);
    whirl.visible = held && age >= 0;
    if (whirl.visible) {
      whirl.position.copy(position);
      whirl.scale.setScalar(2.22 * (0.45 + 0.55 * smooth(0, 0.49, age)));
      clock2.value = age;
    }
    wash.visible = t < ph.silent;
    floor.visible = t > ph.open && t < ph.silent;
    if (!wash.visible) return;
    const open = smooth(ph.open, ph.open + 0.35, t), close = smooth(ph.collapse, ph.silent, t);
    const r = 1.9 * (0.86 + 4.9 * open) * (1 - 0.77 * close);
    const origin = held ? position : seed;
    const z2 = -view.copy(origin).applyMatrix4(camera.matrixWorldInverse).z;
    if (z2 <= camera.near) {
      wash.visible = false;
      return;
    }
    const w = (held ? 0.38 * 2.6 : r * 1.29) * 1.12, h = (held ? 0.38 * 1.87 : r * 0.88) * 0.99;
    const limit = z2 * Math.tan(camera.fov * Math.PI / 360);
    const k = Math.min(1, limit * 1.16 / Math.max(1e-3, w * 0.62, h));
    const strength = held ? 0.86 * smooth(0, 0.19, age) : 0.88 * (1 - close);
    airState.value.set(age, strength * smooth(0.09, 0.48, k));
    wash.position.copy(origin).addScaledVector(camera.getWorldDirection(view), 0.08 * h * k);
    wash.quaternion.copy(camera.quaternion);
    wash.scale.set(2 * w * k, 2 * h * k, 1);
    if (floor.visible) {
      const radius = r * 1.7;
      floor.position.copy(origin).setY(Math.min(0.1, 0.045 * radius));
      floor.scale.set(2 * radius, 1.46 * radius, 1);
      floorState.value.set(age, 0.66 * open * (1 - close));
    }
  });
  return anchor;
}

// gallery:scar.ts
import * as T7 from "three/webgpu";
import { cameraPosition as cameraPosition4, positionView as positionView2, positionWorld as positionWorld2, sampler as sampler3, texture as texture4, uniform as uniform5, uv as uv2 } from "three/tsl";
function patch(m, heights) {
  const { swirlCenter: c, swirlRight: r, swirlForward: f2 } = m;
  const side = Math.sqrt(heights.length);
  const positions = [], coords = [], faces = [];
  const world = v3();
  for (let z2 = 0, i = 0; z2 < side; z2++)
    for (let x = 0; x < side; x++, i++) {
      const u = x / (side - 1), v = z2 / (side - 1);
      world.copy(c).addScaledVector(r, u * 2 - 1).addScaledVector(f2, v * 2 - 1);
      positions.push(world.x, heights[i], world.z);
      coords.push(u, v);
      if (!x || !z2) continue;
      const a = i - side - 1;
      faces.push(a, a + 1, i, a, i, i - 1);
    }
  const geo = new T7.BufferGeometry();
  geo.setAttribute("position", new T7.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new T7.Float32BufferAttribute(coords, 2));
  geo.setIndex(faces);
  return geo;
}
function initialCut(size2) {
  const h = new Float32Array(size2 * size2);
  for (let i = 0; i < h.length; i++) {
    const u = 2 * (i % size2) / (size2 - 1) - 1, v = 2 * Math.floor(i / size2) / (size2 - 1) - 1;
    const r = Math.hypot(u, v);
    const phase = 3 * Math.atan2(v, u) + 10.3 * r;
    const cut = Math.max((1 - Math.cos(phase)) * 1.14 * Math.min(1, r * 3.2), (r - 0.72) * 3.6);
    h[i] = 0.03 - 1.48 * 0.72 * smooth(0, 1, 1 - cut);
  }
  return h;
}
function remap(h, size2, scale2) {
  const n = Math.sqrt(h.length);
  const out = new Float32Array(size2 * size2);
  for (let i = 0; i < out.length; i++) {
    const x = (i % size2 / (size2 - 1) - 0.5) * scale2 + 0.5;
    const z2 = (Math.floor(i / size2) / (size2 - 1) - 0.5) * scale2 + 0.5;
    if (x < 0 || x > 1 || z2 < 0 || z2 > 1) {
      out[i] = 0.03;
      continue;
    }
    const ix = Math.min(n - 2, Math.floor(x * (n - 1))), iz = Math.min(n - 2, Math.floor(z2 * (n - 1)));
    const u = x * (n - 1) - ix, v = z2 * (n - 1) - iz, k = iz * n + ix;
    out[i] = lerp(lerp(h[k], h[k + 1], u), lerp(h[k + n], h[k + n + 1], u), v);
  }
  return out;
}
var ground = code(`
fn quasarFloor(q:vec2f,cam:vec3f,stage:vec4f,noise:texture_2d<f32>,smp:sampler)->vec4f{
  if(cam.y<0.){discard;}
  let r=length(q);
  let a=textureSampleLevel(noise,smp,q*.96,0.).a;
  let b=textureSampleLevel(noise,smp,q*3.7+a*.23,0.).a;
  let c=textureSampleLevel(noise,smp,q*16.+b*.14,0.).a;
  let crack=1.56*(a-.5)+1.17*(b-.5)+.67*(c-.5);
  let rough=r+.12*crack;
  let onset=mix(.95+.05*smoothstep(0.,.36,stage.x),1.,stage.w);
  let alpha=(1.-smoothstep(.54,1.,rough))*min(.995,.923+.094*b)*onset*(1.-smoothstep(.74,1.,stage.x/stage.z));
  let lip=smoothstep(.33,1.,rough)*smoothstep(-.12,.58,crack);
  let ash=vec3f(.035,.010,.009)*(.88+.67*crack)+vec3f(.101,.031,.012)*lip;
  // The cracked substrate picks up the disk, then the ash cloud overhead.
  let pool=exp2(-10.*r*r)*(.85+.23*b);
  let flare=exp2(-stage.x*5.3);
  let albedo=mix(vec3f(.019,.017,.044),vec3f(.019,.026,.065)+vec3f(.19,.14,.23)*flare,stage.w);
  return vec4f((ash+pool*albedo)*alpha,alpha);
}
`);
var etch = code(`
fn quasarChannel(q:vec2f,world:vec3f,cam:vec3f,depth:f32,dist:f32,stage:vec4f,seed:f32,pigment:vec4f,clock:f32,
    noise:texture_2d<f32>,smp:sampler)->vec4f{
  // This scar is carved below the stage's undisturbed water plane. Keep it
  // behind all opaque objects, including the actor and the flying fragments.
  let obstacle=cam+(world-cam)*(depth/max(.001,dist));
  if(cam.y<0. || (depth<dist-.025 && obstacle.y>.087)){discard;}
  let age=stage.x;
  let grow=stage.y;
  let t=saturate((age-grow)/max(.05,stage.z-grow));
  // Independent grains in world space avoid periodic stripes at shallow angles.
  let cell=vec2u(vec2i(floor(world.xz*87.)));
  var key=cell.x*1664525u+cell.y*1013904223u;
  key=(key^(key>>16u))*2246822519u;
  key=(key^(key>>13u))*3266489917u;
  let salt=f32(key^(key>>16u))*2.3283064e-10;
  let coverRatio=mix(.42,.327,stage.w);
  let feather=.32*smoothstep(.5,1.7,length(fwidth(world.xz))*31.)*stage.w;
  var softCut=vec4f(0.);
  if(salt<coverRatio+feather){
    let plate=textureSampleLevel(noise,smp,q*.5+.5,0.).b;
    let nuv=(q*.5+.5)*1.7+seed*vec2f(3.71,1.93);
    let n=textureSampleLevel(noise,smp,nuv,0.).a;
    let n2=textureSampleLevel(noise,smp,nuv*2.3+.37,0.).a;
    let deep=mix(.3,1.,smoothstep(0.,1.,saturate(age/grow)));
    let cut=deep*plate;
    let shrink=smoothstep(.3,.95,t);
    let th=mix(.2,.3,saturate(age/.25))+shrink*.56;
    let e=smoothstep(th,th+.1,cut+(n-.5)*(.10+.5*shrink))*(1.-smoothstep(.86,.97,t));
    let white=smoothstep(th+.16,th+.34,cut)*.85*mix(1.,.35,shrink);
    let breathe=1.-.3*(.5+.5*sin(clock*(7.+seed*5.)+seed*40.+n2*9.))*saturate(age*3.);
    let energy=mix(pigment.rgb,vec3f(max(max(pigment.x,pigment.y),pigment.z)*1.15),white);
    var glow=energy*e*3.2*1.7*mix(1.,.6,shrink)*breathe;
    let warm=cut*(1.-smoothstep(.35,.92,t))*(.5+.5*n)*3.;
    glow+=pigment.rgb*warm*.5;
    let gone=smoothstep(.8,1.,t)*1.05;
    let eat=n*.72+cut*.28;
    let left=smoothstep(gone-.06,gone+.02,eat)*step(1e-4,1.05-gone);
    let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,cut);
    glow+=pigment.rgb*ember*.7*(1.-smoothstep(.9,1.,t));
    let dark=smoothstep(.03,.22,cut+(n2-.5)*.1)*.86*left*pigment.w;
    let bed=vec3f(.012,.012,.016)*dark;
    let balance=mix(vec3f(.93,1.,.94),vec3f(.72,.84,.58),stage.w);
    let heat=glow*left*pigment.w*(.33+.43*e)*balance;
    softCut=vec4f(bed+heat,dark);
    if(salt<coverRatio-feather){return softCut;}
  }
  let d=q*1.73+seed*vec2f(4.7,9.2);
  let n=textureSampleLevel(noise,smp,d,0.).a;
  let grit=textureSampleLevel(noise,smp,d*3.71+.37,0.).a;
  let rough=(n-.5)*.14+(grit-.5)*.061;
  let r=length(q);
  let phase=3.*atan2(q.y,q.x+1e-6)+10.3*r;
  let arm=1.-cos(phase+rough*3.);
  let rim=1.-smoothstep(.74,.98,r+rough*.68);
  let heart=1.-smoothstep(.04,.28,r);
  let cover=max(heart,1.-smoothstep(.27,1.24,arm))*rim;
  let core=max(heart*.32,(1.-smoothstep(.002,.054,arm))*(.45+.46*n))*rim;
  let edge=(1.-smoothstep(.03,.28,abs(arm-.54)))*rim*grit;
  let motion=.54+.46*sin(23.*r+age*7.8+n*2.);
  let gate=smoothstep(0.,.16,age)*mix(.39,1.,saturate(age/grow));
  let keep=(1.-smoothstep(.68,1.,t+.27*(.5-n)+.13*(.5-grit)))*(1.-smoothstep(.92,1.,t));
  let cool=1.-smoothstep(.14,.86,t+.23*(.5-grit));
  let visibility=gate*keep;
  let opacity=saturate(cover*.86*(.82+.21*grit)+edge*.26);
  let pulse=exp2(-age*6.7);
  let energy=pigment.rgb*pigment.w;
  let glint=mix(energy,vec3f(1.,.95,.87),.26*pulse);
  var emission=glint*core*(.36+.58*motion+.43*pulse)*3.2+energy*edge*(.39+.61*motion);
  emission+=energy*cover*.5*(.16+.36*pulse)*n;
  let bed=vec3f(.012,.012,.016)*opacity+vec3f(.061,.044,.036)*edge*(1.-cool);
  emission*=mix(vec3f(.85,.95,.91),vec3f(.60,.70,.56),stage.w);
  let scored=vec4f((bed+emission*cool)*visibility,opacity*visibility);
  let halo=smoothstep(coverRatio-feather-.00001,coverRatio+feather+.00001,salt);
  return mix(softCut,scored,halo);
}
`);
function imprint(cast, ph, noise, scale2, raw) {
  const scarGlow = cast.host.params.scarGlow ?? 1;
  const stages = [cast.at(ph.open + 0.7).marks, cast.at(ph.blast + 0.33).marks];
  const [a, b] = stages;
  const bed = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const count = a.swirlPatch.x;
  const span = count + b.swirlPatch.x;
  if (bed.length !== span && bed.length !== 2 * span) throw Error("Invalid vortex height data");
  const age = uniform5(new T7.Vector4()), map = texture4(noise), coords = uv2().mul(2).sub(1);
  const seed = uniform5(0), pigment = uniform5(new T7.Vector4());
  const floor = cast.material(
    "Quasar | excavated floor",
    ground(coords, cameraPosition4, age, map, sampler3(map))
  );
  const soil = cast.mesh(new T7.PlaneGeometry(1, 1), floor, -161);
  soil.position.copy(a.swirlCenter).setY(0.028);
  soil.rotation.x = -Math.PI / 2;
  const channels = cast.material(
    "Quasar | scored spiral",
    etch(
      coords,
      positionWorld2,
      cameraPosition4,
      cast.eye,
      positionView2.z.negate(),
      age,
      seed,
      pigment,
      cast.host.state.time,
      map,
      sampler3(map)
    )
  );
  channels.depthTest = false;
  const hold = bed.subarray(0, count), blast = bed.subarray(count);
  const ratio = b.swirlRight.length() / a.swirlRight.length();
  const cuts = bed.length === 2 * span ? [
    bed.subarray(0, count),
    bed.subarray(count, 2 * count),
    bed.subarray(2 * count, count + span),
    bed.subarray(count + span)
  ] : [initialCut(Math.sqrt(count)), hold, remap(hold, Math.sqrt(blast.length), ratio), blast];
  const exposedWater = uniform5(0);
  const marks = cuts.map((h, i) => cast.mesh(patch(stages[i >> 1], h), channels, -160));
  cast.layers.push(({ t }) => {
    const burst = t - ph.blast;
    const sample = cast.at(t);
    const index = burst < 0 ? 0 : 1;
    const m = sample.marks.swirlPatch?.x === stages[index].swirlPatch.x ? sample.marks : stages[index];
    const final = m.swirlPatch.equals(stages[index].swirlPatch);
    const show = t >= ph.open && burst < stages[1].swirlTime.y;
    exposedWater.value = show && !final && !index ? 1 : 0;
    soil.visible = show;
    for (let i = 0; i < marks.length; i++) marks[i].visible = show && i === index * 2 + Number(final);
    if (!show) return;
    const radius = !index && !final ? m.swirlRight.length() : scale2 * lerp(13.96, 20, smooth(0, 0.23, burst));
    soil.scale.setScalar(2 * radius);
    const elapsed = m === sample.marks ? m.swirlTime.x + (t + cast.offset - sample.t) : t - (index ? ph.blast : ph.open) + 1 / 60;
    age.value.set(elapsed, m.swirlInfo.z, m.swirlTime.y, index);
    seed.value = m.swirlTime.z;
    const tint2 = m.swirlEnergy;
    pigment.value.set(tint2.x * scarGlow, tint2.y * scarGlow, tint2.z * scarGlow, m.swirlScale.x);
  });
  return exposedWater;
}

// gallery:hole.ts
var scale = 1.9;
var angle = code(`
fn quasarAxis(pole:vec3f)->vec3f{
  return vec3f(pole.xy*inverseSqrt(max(1e-6,dot(pole.xy,pole.xy))),1.-smoothstep(.33,.84,abs(pole.z)));
}
`);
var tiltGas = code(`
fn quasarTilt(p:vec3f,view:vec3f)->vec3f{
  let ex=vec3f(.9945,0.,-.1045);
  let ey=vec3f(-.0207,.9803,-.1966);
  let normal=normalize(cross(ex,ey));
  let signZ=vec3f(1.,1.,-1.);
  let eye=normalize(view*signZ+1e-6);
  let tilt=dot(normal,eye);
  let radial=normalize(eye-normal*tilt+1e-6);
  let bias=max(0.,tilt+.122)*(1.-smoothstep(.045,.39,tilt));
  let gas=(ex*p.x+ey*p.y)*1.16;
  return signZ*(gas+normal*(bias*dot(radial,gas)));
}
`);
var rockShade = code(`
fn quasarFragment(world:vec3f,surf:vec3f,cam:vec3f,center:vec3f,state:vec4f)->vec3f{
  let faceted=normalize(cross(dpdy(world),dpdx(world)));
  let sn=normalize(surf);
  let n=normalize(mix(sn,select(faceted,-faceted,dot(sn,faceted)<0.),.85));
  let v=normalize(cam-world);
  let d=length(center-world);
  let l=(center-world)/max(d,1e-3);
  let lit=smoothstep(-.08,.45,dot(n,l));
  let spec=pow(saturate(dot(n,normalize(l+v))),24.)*lit;
  let rim=pow(1.-saturate(dot(sn,v)),3.)*saturate(dot(sn,l)*.5+.6);
  let light=vec3f(.62,.42,1.6)*saturate(state.x)*state.y/(1.+.03*d*d);
  let up=n.y*.5+.5;
  let sky=mix(vec3f(.015,.018,.03),vec3f(.34,.42,.55),up*up)*.75;
  let front=saturate(dot(n,v))*.10;
  let base=vec3f(.033105,.033105,.050876);
  return base*(sky+front+light*lit*19.2)+light*(rim*1.6+spec*2.5);
}
`);
function drive(t, ph) {
  const a = Math.max(0, t - ph.open);
  const s = clamp((t - ph.surge) / 1.3), c = clamp((t - ph.collapse) / 0.45);
  const e = s * s, o = clamp(a / 0.35);
  const open = t >= ph.collapse ? 1 - c * c : t >= ph.surge ? 1 + 0.06 * e : 1 + 0.22 * Math.sin(o * Math.PI) - (1 - o) ** 3;
  const energy = t >= ph.collapse ? 1 + 1.1 * (1 + 0.6 * c) : t >= ph.surge ? 1 + 1.1 * e + 0.08 * Math.sin((t - ph.surge) * 14) * s : 1 + 0.9 * (1 - o) + 0.05 * Math.sin(a * 5.3);
  const spin = t >= ph.collapse ? 1 + 2.2 * (1 + 2 * c) : 1 + 2.2 * e;
  return { open, energy, spin, c, shrink: 1 - 0.7 * c * c };
}
function rubble(cast, source2, center, rot, ph, state, orbits) {
  const rockScale = cast.host.params.rockScale ?? 1;
  const mat = cast.material(
    "BlackHole | tidal rock",
    rockShade(positionWorld3, normalWorld2, cameraPosition5, uniform6(center), state),
    "solid"
  );
  const meshes = source2.map((raw) => {
    const geo = cast.hold(new T8.BufferGeometry());
    const data = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
    const stream = new T8.InterleavedBuffer(data, 6);
    geo.setAttribute("position", new T8.InterleavedBufferAttribute(stream, 3, 0));
    geo.setAttribute("normal", new T8.InterleavedBufferAttribute(stream, 3, 3));
    const tris = [];
    for (let i = 0; i < stream.count; i += 3) tris.push(i + 1, i, i + 2);
    geo.setIndex(tris);
    geo.scale(1, 1, -1);
    const chunks = cast.hold(new T8.InstancedMesh(geo, mat, 60));
    chunks.count = 0;
    chunks.name = "BlackHole | orbital basalt";
    chunks.position.copy(center);
    chunks.quaternion.copy(rot);
    chunks.scale.setScalar(scale);
    if (orbits) {
      chunks.position.fromArray(orbits.origin);
      chunks.quaternion.fromArray(orbits.tilt).normalize();
      chunks.scale.fromArray(orbits.size);
      chunks.scale.z *= -1;
    }
    chunks.frustumCulled = false;
    cast.root.add(chunks);
    return chunks;
  });
  const rng = dice(8715);
  const axis2 = () => {
    const y = rng(-1, 1), a = rng(0, TAU), r = Math.sqrt(1 - y * y);
    return v3(r * Math.cos(a), y, -r * Math.sin(a));
  };
  const parts = orbits ? orbits.first.map((p2) => {
    const mesh = meshes[p2.mesh];
    const ax = v3().fromArray(p2.axis).normalize();
    const start = new T8.Quaternion().fromArray(p2.orientation).normalize();
    const samples = integrate(orbits, p2, orbits.delay);
    return { mesh, index: mesh.count++, ax, start, h: p2.height, samples };
  }) : Array.from({ length: 56 }, () => {
    const mesh = meshes[Math.floor(rng(0, 3))];
    const k = Math.sqrt(rng()), orb = lerp(2.4, 7, k), from = rng(13, 22);
    let theta = rng(0, TAU), tumble = 0;
    const h = rng(-0.22, 0.22), delay = rng(0, 0.55), size2 = lerp(0.3, 1.3, rng() ** 2.2);
    const ax = axis2(), start = new T8.Quaternion().setFromAxisAngle(axis2(), rng(0, TAU));
    const samples = Array.from({ length: Math.ceil((ph.silent - ph.open) * 60) + 2 }, (_, i) => {
      const t = i / 60, a = clamp((t - delay) / 0.75);
      const { spin, c } = drive(ph.open + t, ph);
      const pull = clamp(1.6 * c - 0.6 * k), keep = 1 - pull * pull;
      const r = lerp(from, orb, 1 - (1 - a) ** 3) * keep;
      theta += deg * 150 * spin * (1 + pull * 4) / Math.max(r, 0.6) ** 1.15 / 60;
      tumble += deg * 70 * (0.5 + size2) * (1 + pull * 3) / 60;
      return { r, theta, tumble, size: size2 * clamp(a * 4) * keep };
    });
    return { mesh, index: mesh.count++, ax, start, h, samples };
  });
  const obj = new T8.Object3D();
  cast.layers.push(({ t }) => {
    const active = t >= ph.open && t < ph.silent;
    for (const mesh of meshes) mesh.visible = active;
    if (!active) return;
    const f2 = (t - ph.open) * 60;
    const { i, u } = orbits ? locateOrbit(orbits, t + cast.offset) : { i: Math.floor(f2), u: f2 - Math.floor(f2) };
    for (const piece of parts) {
      const a = piece.samples[i], b = piece.samples[i + 1];
      const r = lerp(a.r, b.r, u), theta = lerp(a.theta, b.theta, u);
      obj.position.set(Math.cos(theta) * r, piece.h * r, -Math.sin(theta) * r);
      obj.quaternion.setFromAxisAngle(piece.ax, lerp(a.tumble, b.tumble, u)).multiply(piece.start);
      obj.scale.setScalar(Math.max(1e-5, lerp(a.size, b.size, u) * rockScale));
      obj.updateMatrix();
      piece.mesh.setMatrixAt(piece.index, obj.matrix);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  });
  return meshes.map((o) => o.geometry);
}
async function singularity(cast, take) {
  const { params } = cast.host;
  const horizonRadius = 2.06 * (params.horizonSize ?? 1);
  const diskGlow = uniform6(params.diskGlow ?? 1), diskSpeed = params.diskSpeed ?? 1;
  const novaSize = params.novaSize ?? 1;
  const path = buildPaths("hole", "standard", take).paths[0];
  const phase = (name) => Math.round(take.stages.find((s) => s.stage === name).age * 60) / 60;
  const ph = {
    open: phase("Hold"),
    surge: phase("Surge"),
    collapse: phase("Collapse"),
    silent: phase("Silence"),
    blast: phase("Done")
  };
  const [lines, streak, veins, scar, smoke, stones, bed] = await Promise.all([
    cast.texture("FlowLines"),
    cast.texture("FlowStreak"),
    cast.texture("BHVeins"),
    cast.texture("GroundScar"),
    cast.noise3D("VesperNoise", true),
    Promise.all(["A", "B", "C"].map((k) => bytes("BHRock_" + k + ".bin"))),
    bytes("SwirlBed.bin")
  ]);
  const center = path.goal, from = path.from, dir = center.clone().sub(from);
  const rot = new T8.Quaternion().setFromEuler(
    new T8.Euler(-4 * deg, -Math.atan2(dir.x, -dir.z), 12 * deg, "YXZ")
  );
  const gasFrame = rot.clone().multiply(new T8.Quaternion().setFromAxisAngle(v3(1), -Math.PI / 2));
  const pole = uniform6(v3(-0.1024, -0.1977, 0.975).applyQuaternion(gasFrame));
  const state = uniform6(new T8.Vector4()), sphere = uniform6(new T8.Vector4(center.x, center.y, center.z, 0));
  const contraction = uniform6(0), coords = uv3().mul(2).sub(1);
  const axis2 = angle(cameraViewMatrix.mul(vec45(pole, 0)).xyz);
  const flow = texture5(streak);
  const exposedWater = imprint(cast, ph, scar, scale, bed);
  const horizon = cast.material(
    "Quasar | event horizon",
    core(coords, axis2, cameraPosition5, state, contraction, exposedWater, flow, texture5(veins), sampler4(flow))
  );
  horizon.positionNode = cameraWorldMatrix4.mul(vec45(positionGeometry5.xy, 0, 0)).xyz;
  const shape = new T8.PlaneGeometry(1, 1);
  const pupil = cast.mesh(shape, horizon, 250);
  pupil.position.copy(center);
  const gas2 = cast.material(
    "Quasar | photosphere",
    disc(
      coords,
      positionWorld3,
      cameraPosition5,
      state,
      sphere,
      exposedWater,
      diskGlow,
      flow,
      texture5(lines),
      sampler4(flow)
    ),
    "add"
  );
  gas2.positionNode = tiltGas(
    positionGeometry5,
    modelWorldMatrixInverse.mul(vec45(cameraPosition5, 1)).xyz
  );
  const ring = cast.mesh(shape, gas2, 260);
  ring.position.copy(center);
  ring.quaternion.copy(gasFrame);
  const anchor = palm(cast, path, ph, streak, veins);
  const rockShapes = rubble(cast, stones, center, rot, ph, state, take.orbits);
  const ashAge = uniform6(0), radius = uniform6(1), ashCenter = uniform6(center.clone()), mist = texture3D(smoke);
  const ray = positionWorld3.sub(cameraPosition5);
  const flip = vec32(1, 1, -1);
  const distance = cast.eye.mul(ray.length()).div(positionView3.z.negate().max(1e-3));
  const ash = cast.material(
    "Quasar | ash",
    cloud(
      ray.normalize().mul(flip),
      ashCenter.sub(cameraPosition5).mul(flip),
      radius,
      ashAge,
      distance,
      screenCoordinate2,
      mist,
      sampler4(mist)
    )
  );
  ash.depthTest = false;
  ash.side = T8.BackSide;
  const nova = cast.mesh(new T8.BoxGeometry(2, 2, 2), ash, 30);
  const opticsPass = optics(cast, take.optics), pos = v3(), lights = quasarLights(cast, ph, from, center);
  const clock2 = [0];
  for (let i = 1; i <= 300; i++) clock2.push(clock2[i - 1] + drive(ph.open + i / 60, ph).spin / 60);
  const pulse = 1 - clamp((cast.at(ph.open).hero.distanceTo(center) - 15) / 75);
  const blastFall = 1 - clamp((cast.at(ph.blast).hero.distanceTo(center) - 20) / 90);
  const settings = cast.host.root.userData;
  const initialBloom = settings.bloom;
  cast.hold({
    dispose() {
      if (initialBloom === void 0) delete settings.bloom;
      else settings.bloom = initialBloom;
    }
  });
  cast.layers.push((f2) => {
    const t = f2.t, b = t - ph.blast, phaseTime = t - ph.open;
    const { open, energy, c, shrink } = drive(t, ph);
    const sustained = smooth(0.105, 0.29, phaseTime) * (1 - smooth(0.15, 0.72, c));
    settings.bloom = 0.107 - 0.074 * sustained;
    const idx = clamp(phaseTime / 4.95) * 297, n = Math.floor(idx);
    state.value.set(open, energy, horizonRadius, 8.75 + diskSpeed * lerp(clock2[n], clock2[n + 1], idx - n));
    contraction.value = c;
    const hidden = t < ph.open || t >= ph.silent || open <= 1e-3;
    pupil.visible = ring.visible = !hidden;
    pupil.scale.setScalar(11 * scale * shrink);
    ring.scale.setScalar(22 * scale * shrink);
    const h = 1.1 * scale * shrink * open;
    sphere.value.w = h * horizonRadius;
    nova.visible = b >= 0 && b < 1.68;
    if (nova.visible) {
      const age = b + 1 / 60;
      ashAge.value = age;
      radius.value = scale * 29 * (0.044 + 0.184 * (1 - 2 ** (-6.7 * age)) + 0.026 * age) * novaSize;
      nova.scale.setScalar(radius.value);
      nova.position.copy(center);
      nova.position.y += scale * 29 * 0.037 * b * b;
      ashCenter.value.copy(nova.position);
    }
    lights(t, anchor.seed, anchor.position);
    if (t < 0) {
      const held = t + cast.offset;
      const size2 = 0.38 * lerp(0.4, 1.18, clamp(held / 0.5));
      opticsPass(f2, anchor.position, size2, 0.38, 0.38 * 1.35, 1, 0, anchor.position, -1, 0, 0, 1);
    } else if (t < ph.open) {
      const prior = cast.at(Math.max(0, t - 1 / 60)).marks?.center;
      if (prior && prior.lengthSq() > 0.01) pos.copy(prior);
      else locate(path, Math.max(0, t - 1 / 60), pos);
      const first = t < 1 / 60;
      opticsPass(
        f2,
        pos,
        first ? 0.38 * 1.18 : 0.5 * scale,
        first ? 0.38 : 0.38 * 1.3,
        0.38 * (first ? 1.35 : 1.6),
        1,
        0,
        from,
        0.016667 + t + 0.036 * smooth(0, 0.045, t),
        8,
        0.08,
        0.4
      );
    } else if (b < 0) {
      const ramp2 = smooth(0, 0.74, c), tail = 1 - smooth(0.73, 1, c), peak = clamp(energy - 1);
      const reach = lerp(h, 1.1 * scale * 1.06 * (1.66 - 0.56 * ramp2) * tail, ramp2) * 1.8 * 1.37;
      opticsPass(
        f2,
        center,
        reach,
        hidden ? 0 : clamp(open * 1.5) * lerp(0.69, 0.81, peak),
        0.55 * clamp(open) * lerp(0.135, 0.215, peak),
        1.43,
        ramp2,
        center,
        phaseTime + 1 / 60 + 0.135 * smooth(0, 0.035, phaseTime),
        scale * 12,
        0.09,
        0.7,
        0.45 * pulse,
        0.45
      );
    } else
      opticsPass(
        f2,
        center,
        0,
        0,
        0,
        1,
        0,
        center,
        b + 1 / 60 + 0.222 * smooth(0, 0.05, b),
        16 * scale * 1.4,
        0.14,
        0.8,
        0.8 * blastFall,
        0.7
      );
  });
  await holeParticles(cast, path, ph, rot, rockShapes, veins, anchor, take.scales);
}

// gallery:index.ts
var parameters = [
  {
    id: "horizonSize",
    label: "Event horizon radius",
    min: 0.75,
    max: 1.15,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.9
  },
  {
    id: "diskGlow",
    label: "Accretion disk glow",
    min: 0.2,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.9
  },
  {
    id: "diskSpeed",
    label: "Accretion disk spin",
    min: 0.15,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.9
  },
  {
    id: "rockScale",
    label: "Orbiting rock size",
    min: 0.25,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.9
  },
  {
    id: "deflection",
    label: "Gravitational lensing",
    min: 0,
    max: 1.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.9
  },
  {
    id: "novaSize",
    label: "Collapse cloud radius",
    min: 0.65,
    max: 1.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 5.98
  },
  {
    id: "scarGlow",
    label: "Spiral scar glow",
    min: 0,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 5.98
  },
  ...castControls
];
async function create(h) {
  const cast = new Cast(h);
  try {
    const r = await fetch2(assetUrl("frontier/") + h.id + ".json");
    if (!r.ok) throw Error("Missing source take " + h.id);
    const take = await r.json();
    cast.offset = Number(take.offset ?? take.Offset ?? 0);
    if (!Number.isFinite(cast.offset)) throw Error("Invalid source time offset");
    await singularity(cast, take);
    return cast;
  } catch (error) {
    cast.dispose();
    throw error;
  }
}
export {
  create,
  parameters
};
