// ThreeRT VFX · Celestial Downpour · https://vfx.threert.dev/celestial-downpour
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:index.ts
import { fetchAsset as fetch4 } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "field/" + name;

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
var mapUV = (n, width) => new T.Float32BufferAttribute(n, width);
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
  draw(f) {
    const local = { ...f, t: tick(f.t - this.offset) };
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

// gallery:field.ts
import * as T11 from "three/webgpu";
import {
  attribute as attribute4,
  cameraPosition as cameraPosition7,
  cameraWorldMatrix as cameraWorldMatrix4,
  modelWorldMatrixInverse,
  normalMap,
  normalWorld as normalWorld2,
  positionGeometry as positionGeometry6,
  positionLocal,
  positionView as positionView4,
  positionWorld as positionWorld4,
  sampler as sampler5,
  screenCoordinate as screenCoordinate3,
  texture as texture4,
  texture3D as texture3D2,
  uniform as uniform6,
  vec2 as vec23,
  vec3 as vec34,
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

// gallery:stage/frontier/geometry.ts
import { fetchAsset as fetch2, PackLoader as PackLoader2 } from "../../src/fx/media.ts";
import * as T2 from "three/webgpu";
async function loadStone(folder, native) {
  const loader = new PackLoader2();
  const [r, base, relief] = await Promise.all([
    fetch2(folder + "stone." + (native ? "bin" : "pack")),
    loader.loadAsync(folder + "Basalt.png"),
    loader.loadAsync(folder + "Bump.png")
  ]);
  if (!r.ok) throw Error("Missing stone mesh");
  const data = await r.arrayBuffer();
  const [n, count] = new Uint32Array(data, 0, 2);
  if (8 + n * 48 + count * 2 !== data.byteLength) throw Error("Invalid stone layout");
  const geometry = new T2.BufferGeometry();
  const v = new Float32Array(data, 8, n * 12);
  for (const [name, k, len] of [
    ["position", 0, 3],
    ["normal", 3, 3],
    ["tangent", 6, 4],
    ["uv", 10, 2]
  ]) {
    const row = new Float32Array(n * len);
    for (let i = 0; i < n; i++) for (let j = 0; j < len; j++) row[i * len + j] = v[i * 12 + k + j];
    geometry.setAttribute(name, new T2.BufferAttribute(row, len));
  }
  geometry.setIndex(new T2.BufferAttribute(new Uint16Array(data, 8 + n * 48, count), 1));
  base.colorSpace = T2.SRGBColorSpace;
  return { geometry, base, relief };
}

// gallery:plasma.ts
var crust = code(`
fn bolideCrust(rgb:vec3f,n:vec3f,N:vec3f,v:vec3f,local:vec3f,localView:vec3f,axis:vec3f,time:vec4f,gain:f32)->vec3f{
  let z=local.z/1.62; let forward=saturate(-dot(N,axis));
  var rim:f32=pow(1.-saturate(dot(n,v)),3.4);
  var pulse:f32=1.+.082*sin(time.x*29.+time.y*5.);

  var heat:f32=saturate(.5-.5*z);
  var falloff:f32=heat*heat*(3.-2.*heat);
  var pressure:f32=smoothstep(.60,1.055,-z+.095*(forward-.46));
  var shoulder:f32=falloff*falloff;
  var reliefLight:f32=saturate(dot(N,normalize(vec3f(.46,.74,.51))));
  var stone:vec3f=rgb*(.52+.68*forward+.91*reliefLight+.36*rim)*(1.08+.81*falloff);
  var radiance:vec3f=rgb*rgb*vec3f(6.46,7.05,7.55)*(1.04+1.16*falloff)*pulse;
  var spill:vec3f=mix(vec3f(.004,.009,.019),vec3f(.106,.304,.57),shoulder*heat);
  stone+=spill*(.42+.62*forward+.31*reliefLight+.51*rim);
  var bounce:f32=saturate(dot(N,axis))*smoothstep(-.29,.84,z);
  stone+=vec3f(.044,.106,.18)*bounce*(.34+.66*reliefLight);
  var shellN:vec3f=normalize(vec3f(local.x,local.y,local.z*.425));
  var grazing:f32=pow(saturate(1.-abs(dot(shellN,localView))),2.25);
  var glancing:vec3f=vec3f(.093,.38,.83)*rim*(.59+1.51*falloff+.39*saturate(z));
  glancing+=vec3f(.19,.59,1.19)*grazing*(.58+.57*falloff)*(.73+.35*reliefLight);
  var sear:vec3f=vec3f(.074,.41,.95)*pressure*(.46+.68*forward)+vec3f(2.57,3.26,3.88)*pow(pressure,4.1)*(.57+.67*forward);
  return (stone+radiance*gain+glancing*gain+sear*pulse*gain)*vec3f(1.48,1.11,1.);
}
`);
var wind = code(`
fn bolideWind(q:vec4f,n:vec3f,v:vec3f,fade:f32,_FallTime:vec4f,gain:f32,jet:texture_2d<f32>,smp:sampler)->vec4f{
    var z:f32=q.y;var t:f32=_FallTime.x;var seed:f32=_FallTime.y;
    var a:f32=q.x+.067*seed;
    var swell:vec4f=scroll(jet,smp,vec2f(z*.034-t*1.69+seed,a));
    var ribbon:vec4f=scroll(jet,smp,vec2f(z*.047-t*3.13+seed*.86,a+.021*swell.b));
    var sparks:vec4f=scroll(jet,smp,vec2f(z*.065-t*3.81+seed*3.4,2.*a+.012*ribbon.r));
    var flow:f32=.52*ribbon.g+.30*swell.r+.18*sparks.b;
    var hot:f32=smoothstep(.17,.91,flow);
    var threads:f32=smoothstep(.67,.97,ribbon.a)*(.34+.66*sparks.g);
    var facing:f32=abs(dot(normalize(n),v));
    var rim:f32=pow(saturate(1.-facing),2.35);
    var ice:vec3f=vec3f(.073,.51,1.48);var white:vec3f=vec3f(.94,1.32,1.77);
    var col:vec3f;
    if(q.z>2.5){

        var dist:f32=z+1.91;
        var travel:f32=dist+.79*(1.-exp2(-3.4*dist));
        var slip:vec4f=scroll(jet,smp,vec2f(.049*travel-1.46*t+seed,2.*a+.018*swell.r));
        var wind:vec4f=scroll(jet,smp,vec2f(.106*travel-2.7*t+seed*2.16,4.*a+.031*slip.r));
        var streaks:f32=smoothstep(.44,.85,.54*slip.g+.34*wind.r+.12*ribbon.a);
        var dissolve:f32=1.-smoothstep(.26,4.82,z+2.91*(.52-slip.b)+1.6*(.5-wind.r));
        var edge:f32=pow(saturate(1.-facing),2.38)*smoothstep(.005,.17,facing);
        var crest:f32=exp2(-14.*abs(fract(.46*travel-2.56*t+.18*slip.r+seed)-.5));
        var opening:f32=smoothstep(.02,.24,dist);
        var arcLight:f32=(.17+.36*hot+.53*streaks)*(.54+.46*exp2(-1.26*dist));
        var skirt:vec3f=vec3f(.18,.68,1.59)*edge*arcLight;
        var striae:vec3f=vec3f(.38,.84,1.52)*(streaks*streaks+.14*threads)*(.032+.54*edge);
        var crestLight:vec3f=vec3f(.27,.66,1.25)*crest*(.021+.32*edge)*(.29+.71*hot);
        col=(skirt+striae+crestLight)*dissolve*opening*smoothstep(.035,.17,t);
    }else if(q.z<.5){
        var nose:f32=1.-smoothstep(-1.54,-.44,z);
        var sheath:f32=1.-smoothstep(.18,3.28,z+1.26*(.54-swell.r));
        var seam:f32=(.16+.84*hot)*rim*smoothstep(.0,.11,facing);
        var wave:f32=exp2(-11.*abs(z-1.29+.51*ribbon.b));
        var plasmaLip:f32=(1.-smoothstep(-1.66,-1.39,z))*(.36+.43*swell.b);
        col=sheath*(ice*(seam*(.075+.67*nose)+.054*threads+.035*wave)+white*(.054*seam+.36*seam*nose));
        col+=vec3f(1.16,2.19,3.07)*plasmaLip*(.19+1.03*rim);
        var wrap:f32=smoothstep(-1.64,-1.01,z)*(1.-smoothstep(.6,3.21,z+1.39*(.5-swell.b)));
        var stream:f32=smoothstep(.32,.81,.55*ribbon.g+.45*swell.r);
        col+=wrap*rim*vec3f(.37,.85,1.61)*(.22+.86*stream+.61*threads);
    }else if(q.z<1.5){
        var lengthGate:f32=1.-smoothstep(3.35,10.8,z+3.8*(.52-swell.b)+1.32*(.5-ribbon.r));
        var feed:f32=smoothstep(.35,1.16,z)*lengthGate*exp2(-.245*max(0.,z-1.48));
        var river:f32=smoothstep(.28,.8,.60*swell.b+.40*ribbon.r);
        var plasma:f32=.086+.73*hot*hot+1.17*river*river+.68*threads;
        var racing:f32=smoothstep(.38,.82,ribbon.r*.48+.52*swell.g);
        col=feed*(ice*(.098+.21*hot)+white*plasma)*(.11+.78*facing)*(.19+.98*racing);
        col+=feed*pow(facing,6.)*vec3f(.74,1.12,1.69)*(.25+1.63*hot*hot);
        var rush:f32=fract(1.84*t-.032*z+seed);
        var streak:f32=exp2(-12.*abs(rush-.5));
        col=col*(.72+.49*streak)+feed*vec3f(.42,.72,1.16)*(.18+.46*streak);
        col*=smoothstep(.056,.59+.29*swell.r,facing)*(1.-.31*rim);
        col*=mix(vec3f(.96,1.02,1.07),vec3f(.32,.61,1.02),smoothstep(1.6,6.,z));
    }else{
        var envelope:f32=smoothstep(-.56,1.18,z)*(1.-smoothstep(2.15,9.6,z+4.9*(.5-swell.g)));
        var tear:f32=smoothstep(.27+.34*q.w,.82,flow);
        col=envelope*(ice*(.085*tear+.39*threads)+white*(.24*tear*hot+.032*sparks.a))*(1.-.76*rim)*smoothstep(.21,.61,swell.b);
        col+=vec3f(.24,.49,.86)*envelope*(.028+.83*tear)*smoothstep(.06,.73,facing);
        col*=.48+.71*smoothstep(.27,.71,ribbon.g);
        var ember:f32=smoothstep(.94,.995,sparks.g)*smoothstep(.73,.96,ribbon.b);
        col+=envelope*ember*vec3f(.96,.39,.11);
    }
    var touch:f32=_FallTime.w;
    var gate:f32=select(smoothstep(-1.1,.8,z+.66-17.*touch)*exp(-5.*touch),1.,touch<0.);
  return vec4f(col*gate*_FallTime.z*fade*vec3f(1.4,1.08,.98)*gain,0.);
}
fn scroll(jet:texture_2d<f32>,smp:sampler,p:vec2f)->vec4f{return textureSampleBias(jet,smp,p,.36);}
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

// gallery:wake.ts
import { positionView, sampler, uv } from "three/tsl";

// gallery:shared/cosmic/quads.ts
import * as T3 from "three/webgpu";
import { attribute, cameraPosition, cameraWorldMatrix, positionGeometry } from "three/tsl";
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
    m.positionNode = pose(positionGeometry, p, axis, size, cameraPosition, cameraWorldMatrix);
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

// gallery:wake.ts
var ashes = code(`
fn starfallWake(p:vec2f,param:vec4f,extra:vec4f,depth:f32,
  grain:texture_3d<f32>,sg:sampler,jet:texture_2d<f32>,sj:sampler)->vec4f{
  let kind=param.x;
  let t=param.y;
  let fade=param.z*saturate(depth*select(3.1,.53,kind<.5));
  let s=param.w;
  let k=extra.x;
  let shape=saturate(1.-dot(p,p));
  var c:vec3f;var alpha=0.;
  if(kind<.5){
    let q=vec3f(p*.105,s+.19*t);
    let g=textureSampleLevel(grain,sg,q,0.);
    let h=textureSampleLevel(grain,sg,q*2.64+g.ggr*.14+t*.043,0.);
    let n=.64*g.r+.36*h.g;
    let mass=smoothstep(.03,.82,shape+1.29*(n-.53))*smoothstep(0.,.36,shape);
    let warm=exp(-4.17*t)*(.69+.52*n);
    let sil=smoothstep(.39,.88,1.-shape)*smoothstep(.32,.88,g.g);
    alpha=mass*(.32+.19*k)*mix(1.,.55,smoothstep(.41,1.19,t));
    let vapor=mix(vec3f(.009,.014,.026),vec3f(.092,.134,.191),n*n);
    c=alpha*(vapor+vec3f(.047,.081,.143)*sil+vec3f(.14,.31,.62)*warm*(.38+h.g)*(.36+shape));
  }else if(kind<1.5){
    let g=textureSampleLevel(jet,sj,p.yx*.083+vec2f(s-t*.46,k),1.);
    let ember=smoothstep(.39,.87,g.r*.45+g.g*.55)*shape*shape;
    alpha=.77*shape*smoothstep(.23,.76,g.r);
    c=alpha*vec3f(.005,.013,.031)+ember*mix(vec3f(.19,.58,1.52),vec3f(1.96,.49,.065),step(.83,k));
  }else if(kind<2.5){
    let hot=mix(vec3f(1.93,3.44,5.17),vec3f(6.07,2.13,.27),step(.74,k));
    c=hot*shape*shape*(.49+1.61*extra.y)*(.33+.67*saturate(1.-abs(p.x)*2.));
  }else{
    let g=textureSampleLevel(jet,sj,p.yx*vec2f(.13,.123)+vec2f(s-t*.43,k),1.);
    let flame=smoothstep(.14,.86,shape*.68+.84*g.r+.37*g.g-.44-.18*p.y)*shape;
    c=flame*mix(vec3f(.025,.306,.86),vec3f(1.19,.295,.018),step(.78,k))*(.34+g.g);
    c+=vec3f(.39,.64,.89)*pow(flame,3.);alpha=.12*flame;
  }
  return vec4f(c,alpha)*fade;
}
`);
var chips = code(`
fn starfallSpall(p:vec2f,info:vec4f,col:vec4f)->vec4f{
  let chip=info.x;
  let edge=abs(p.x+.17*p.y)+abs(p.y)*.58+chip*(.21*sin(p.y*6.7+p.x*3.2)+.25*p.y);
  let alpha=1.-smoothstep(.69,.95,edge);
  let rock=col.rgb+vec3f(.19,.76,1.54)*smoothstep(.43,.86,edge)*saturate(p.x+.4)*col.a;
  let energy=saturate(1.-abs(p.x))*(1.-p.y*p.y);
  return vec4f(mix(col.rgb*energy,rock*alpha,chip),alpha*chip*col.a);
}
`);
var fract = (x) => x - Math.floor(x);
var arc = (t) => (0.77 + 0.23 * t) * t;
var rand = dotNet(4249);
var randSpray = dotNet(9307);
var wake = Array.from({ length: 852 }, (_, i) => {
  const x = rand(), y = rand(), z2 = rand();
  const kind = i < 62 ? 0 : i < 169 ? 1 : 2;
  const cycle = kind === 0 ? 1 - (i + z2) / 62 : kind === 1 ? (i - 62 + z2) / 107 : (i - 169 + z2) / 683;
  return { x, y, z: z2, kind, cycle };
});
var spray = Array.from({ length: 356 }, () => ({ x: randSpray(), y: randSpray(), z: randSpray() }));
function debris(cast, grain, jet) {
  const p2 = uv().mul(2).sub(1);
  const ejectaSpeed = cast.host.params.ejectaSpeed ?? 1;
  const mist2 = cast.material(
    "Starfall | smoke, spall and vents",
    ashes(p2, info, tint, cast.eye.add(positionView.z), grain, sampler(grain), jet, sampler(jet))
  );
  const plumes = new Quads(cast, 15500, mist2, 43);
  const shards = new Quads(cast, 5600, cast.material("Starfall | spray", chips(p2, info, tint)), 198);
  const pos = v3(), dir2 = v3(), out = v3(), drift = v3(), speed = v3();
  function trail(base, axis2, q, r, age, duration, seed, since) {
    const end = clamp(age / duration);
    for (const h of wake) {
      const { kind, cycle } = h;
      const a = h.x * TAU + seed * 13.76;
      let k = fract(h.y * 23.28 + seed);
      const dt = age + since - cycle * duration;
      const life = kind === 0 ? 1.05 + 0.49 * h.y : kind === 1 ? 0.27 + 0.19 * h.z : 0.133 + 0.42 * h.y;
      const u = clamp(dt / life);
      const gap = (arc(end) - arc(cycle)) * (48 / r + 8);
      const z2 = gap - (kind === 0 ? 1.05 : kind === 1 ? 5.5 : 9.3) * u * (1 - 0.54 * u);
      const offset = kind === 0 ? 0.21 + u * 0.46 : 0.87 + (0.75 + 1.76 * h.z) * u;
      let fade = cycle > end ? 0 : smooth(0, 0.034, dt) * (1 - smooth(0.35, 1, u)) * smooth(0.01, 0.14, cycle);
      if (fade <= 1e-4 && !(kind === 2 && (h.y < 0.19 || h.y > 0.52 && dt < 1.02 && cycle < end)))
        continue;
      out.set(-Math.cos(a), Math.sin(a), 0).applyQuaternion(q);
      drift.set(0.36 * u, u * u * (kind === 0 ? 1.73 : -0.82), -0.54 * u);
      pos.copy(base).addScaledVector(axis2, r * z2).addScaledVector(out, r * offset * (0.41 + 0.87 * k)).addScaledVector(drift, r);
      dir2.copy(axis2).addScaledVector(out, -0.027 - 0.21 * h.z);
      dir2.y += u * 0.12;
      let w, len;
      if (kind === 0) {
        const pocket = 0.5 + 0.5 * Math.sin(74 * cycle + seed + 1.63 * Math.sin(cycle * 31 + seed * 4.1));
        const growth = smooth(0.015, 0.55, u);
        pos.addScaledVector(out, r * (0.08 + 0.62 * growth) * (0.25 + 0.75 * h.z));
        fade *= smooth(1.88, 6.05, gap) * (0.58 + 0.58 * pocket);
        w = (0.58 + 0.48 * h.z + 0.34 * pocket + 1.12 * growth) * (0.87 + 0.21 * k);
        len = w * (1.14 + 0.34 * k);
      } else if (kind === 1) {
        w = 0.044 + 0.107 * h.y;
        len = 0.174 + 0.47 * k;
        fade *= smooth(0.01, 0.09, dt);
      } else if (h.y > 0.52) {
        const l = clamp(dt / (0.48 + 0.54 * k)), behind = gap - 1.93 * l * (1 - 0.51 * l);
        const radius = (0.23 + 0.76 * h.z) * (0.61 + 1.12 * l);
        drift.set(0.22 * l, l * (0.58 - 0.86 * h.z), -0.13 * l);
        pos.copy(base).addScaledVector(axis2, r * behind).addScaledVector(out, r * radius).addScaledVector(drift, r);
        dir2.copy(axis2).addScaledVector(out, -0.08);
        fade = cycle > end ? 0 : smooth(0.025, 0.14, cycle) * smooth(2.9, 6.66, gap) * (1 - smooth(0.39, 1, l));
        fade *= 0.66 + 0.34 * Math.sin(25 * dt + seed + 37 * h.z);
        w = (0.014 + 0.026 * k) * (0.8 + 0.48 * h.z);
        len = w * (1.19 + 1.37 * h.z);
        k = fract(k + 0.18);
      } else if (h.y < 0.19) {
        const t = fract(cycle + age * (5.6 + 1.2 * k)), spread = 0.22 + 0.39 * k + t * (0.84 + 1.49 * h.z);
        const depth = -1.53 + 0.24 * k + t * (t * 1.14 - 0.74 * h.z);
        pos.copy(base).addScaledVector(axis2, r * depth).addScaledVector(out, r * spread);
        dir2.copy(out).addScaledVector(axis2, 1.89 * t - 0.64 * h.z);
        w = 8e-3 + 0.013 * h.z;
        len = 0.014 + 0.105 * k * k;
        fade = smooth(0.045, 0.24, age) * smooth(0, 0.16, t) * (1 - smooth(0.35, 0.99, t)) * (1 - smooth(0, 0.074, since));
        k *= 0.71;
      } else {
        w = 8e-3 + 0.018 * h.z * h.z;
        len = (0.022 + 0.23 * k ** 6) * (1 - 0.44 * u);
      }
      if (fade > 1e-4) plumes.put(pos, dir2, w * r, len * r, 0, kind, dt, fade, h.x + seed, k, h.z, 0, 0);
    }
  }
  function bed(base, r, t, seed) {
    for (const h of wake) {
      const k = fract(h.y * 23.28 + seed);
      if (h.kind > 0 && k < 0.82) continue;
      const a = h.x * TAU + seed * 13.76;
      const u = fract(h.cycle + t * (1.37 + 1.27 * k));
      const pocket = clamp(0.48 + 0.42 * Math.sin(3 * a + seed) + 0.24 * Math.sin(7 * a + 1.8 * seed));
      const gap = 0.24 + 0.96 * h.z + 0.12 * u;
      const y = 0.055 + 0.088 * gap + u * (0.12 + 0.51 * h.y) * (0.39 + 0.83 * pocket);
      out.set(Math.cos(a), 0, -Math.sin(a));
      pos.copy(base).addScaledVector(out, r * gap);
      pos.y += r * y + 0.06;
      dir2.set(0.17 * Math.sin(a * 3 + t * 3), 1, 0).addScaledVector(out, 0.38 * k - 0.12);
      let fade = smooth(0, 0.1, u) * (1 - smooth(0.51, 1, u)) * smooth(0, 0.19, t) * (1 - smooth(0.76, 1.72, t));
      let w, len, kind;
      if (h.kind === 0) {
        w = 0.17 + 0.23 * k;
        len = 0.25 + 0.48 * h.y * (0.26 + pocket);
        kind = 3;
        fade *= 0.26 + 0.72 * pocket;
      } else {
        w = 4e-3 + 7e-3 * k;
        len = 9e-3 + 0.043 * h.y;
        pos.y += u * r * (0.36 + h.z);
        kind = 2;
      }
      if (fade > 1e-4) plumes.put(pos, dir2, r * w, r * len, 0, kind, u, fade, h.x + seed, k, h.z, 0, 0);
    }
  }
  function burst(base, r, t, seed, ground, last) {
    const kick = ground ? last ? 1 : 0.65 : 0;
    for (const h of spray) {
      const a = TAU * h.x + seed * 5;
      const chip = fract(673.38 * h.y + 184.1 * h.z) >= 0.864;
      const life = lerp(0.17, 0.74, h.z) + (chip ? 0.45 : 0);
      const age = t - 0.056 * h.z;
      if (age < 0 || age >= life) continue;
      const x = age / life;
      out.set(Math.cos(a), 0.22 + 1.54 * h.y * h.y, -Math.sin(a)).normalize();
      speed.copy(out).multiplyScalar((3.8 + 9.3 * fract(133.7 * h.x)) * (chip ? 0.68 : 1) * ejectaSpeed);
      speed.x *= 1 + 0.29 * kick;
      speed.y *= 1 + 0.47 * kick;
      speed.z *= 1 + 0.29 * kick;
      pos.copy(out).multiplyScalar(0.28 + 0.67 * h.z).addScaledVector(speed, age * (1 - 0.3 * x));
      pos.y -= 5.8 * age * age;
      const fade = (1 - smooth(0.38, 1, x)) * smooth(-0.12, 0.1, pos.y) * (last ? 1 : 0.68);
      if (fade < 1e-4) continue;
      pos.multiplyScalar(r).add(base);
      dir2.copy(speed).multiplyScalar(1 - 0.6 * x);
      dir2.y -= 11.6 * age;
      const w = chip ? 0.015 + 0.06 * h.z : 3e-3 + 0.012 * h.z;
      const len = chip ? w * 1.66 : 0.046 + 0.346 * h.y ** 4 * (1 - x);
      const light = fract(h.z * 21), amber = fract(h.x * 27.54) >= 0.81;
      const rr = chip ? 9e-3 : amber ? 3.4 : lerp(0.12, 1.84, light);
      const gg = chip ? 0.023 : amber ? 1.08 : lerp(0.86, 3.28, light);
      const bb = chip ? 0.054 : amber ? 0.15 : lerp(2.43, 4.76, light);
      shards.put(
        pos,
        dir2,
        w * r * (1 + kick * (chip ? 0.85 : 0.45)),
        len * r * (1 + kick * (chip ? 0.65 : 0.84)),
        chip ? a + age * 13.8 : 0,
        +chip,
        0,
        0,
        0,
        rr * fade,
        gg * fade,
        bb * fade,
        fade
      );
    }
  }
  return {
    trail,
    bed,
    burst,
    flush() {
      plumes.flush();
      shards.flush();
    }
  };
}

// gallery:shared/cosmic/lens.ts
import * as T4 from "three/webgpu";
import {
  cameraPosition as cameraPosition2,
  positionGeometry as positionGeometry2,
  sampler as sampler2,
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
  const lens = uniform(new T4.Vector4()), wave = uniform(new T4.Vector4()), eff = uniform(new T4.Vector4());
  const protect = uniform(new T4.Vector4()), clock2 = uniform(new T4.Vector4());
  const target = new T4.Vector4(), look = new T4.Vector2();
  const hdr = viewportTexture();
  const focus = uniform(new T4.Vector2()), air = uniform(new T4.Vector4()), hero = uniform(new T4.Vector4());
  const centres = uniform(new T4.Matrix4()), params = uniform(new T4.Matrix4()), extra = uniform(new T4.Matrix4());
  const material = cast.material(
    "Tidal distortion",
    warp(
      screenUV,
      screenCoordinate,
      cameraPosition2,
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
      sampler2(hdr)
    ),
    "post"
  );
  material.vertexNode = vec4(positionGeometry2.xy, 0, 1);
  material.depthTest = false;
  const quad = cast.mesh(new T4.PlaneGeometry(2, 2), material, 31500);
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
  return (f, p2, radius, strength, twist, soft, sink, origin, age, range, level, life, pulse = 0, blurLife = 1) => {
    const cam = f.camera;
    const seconds = f.t + cast.offset, index = Math.floor(seconds * 30 + 1e-4);
    const row = frames?.[index];
    if (f.source && row && Math.abs(row.warp[0] - cam.aspect) < 0.01) {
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
    project(cam, f.hero, 1.13, protect.value);
    protect.value.z = Math.min(0.265, protect.value.z);
    const blur = age >= 0 && waveZ > 0.02 ? pulse * (1 - clamp(age / blurLife)) ** 2 : 0;
    clock2.value.set(soft, cast.host.state.time.value, sink, blur);
    tuneLens();
    quad.visible = lens.value.w > 1e-4 && lens.value.z > 1e-4 || wave.value.w > 3e-5 || blur > 3e-5;
  };
}

// gallery:basin.ts
import { PackLoader as PackLoader3 } from "../../src/fx/media.ts";
import * as T5 from "three/webgpu";
import {
  attribute as attribute2,
  cameraPosition as cameraPosition3,
  positionGeometry as positionGeometry3,
  positionWorld,
  sampler as sampler3,
  texture,
  uniform as uniform2,
  vec3
} from "three/tsl";

// gallery:basalt.ts
var slab = code(`
fn craterSlabs(p:vec3f,cam:vec3f,shape:vec4f,t:f32,mineral:texture_2d<f32>,smp:sampler)->vec4f{
      var n:vec3f= normalize(cross(dpdy(p), dpdx(p)));
      var viewDir:vec3f= normalize(cam - p);
      n *= select(1.,-1.,dot(n,viewDir)<0.);
      var stoneUV:vec2f= (p.xz + p.y * vec2f(.69,-.87)) * .43;
      var stone:f32= Mineral(mineral,smp,stoneUV);
      var grit:f32= Mineral(mineral,smp,stoneUV.yx * 3.1 + .32);
      var height:f32= saturate(shape.z);var id:f32= shape.y;
      var key:f32= saturate(dot(n, normalize(vec3f(.089136,.235573,.96776) + vec3f(.15,.2,-.12))));
      var sky:f32= saturate(n.y * .6 + .4);
      var skim:f32= 1. - saturate(dot(viewDir,n));
      var planes:f32= (.35 + .56*sky + .85*key) * (.38 + .62*height);
      var strata:f32= (.42 + .7*stone + .44*grit) * (.66 + id * .66);
      var carbon:vec3f= vec3f(.054,.061,.073) * planes * strata;
      carbon += vec3f(.054,.064,.072) * skim * skim * (.23 + stone) * sky;
      var heat:f32= (1.-smoothstep(.06,.71,t)) * (1.-smoothstep(.73,1.04,shape.w));
      var glaze:f32= (.32 + .68 * grit) * (.19 + .81 * (1.-height));
      carbon += vec3f(.019,.16,.31) * heat * glaze;
      carbon += vec3f(.68,.14,.014) * heat * smoothstep(.88,.98,id) * glaze;
      return vec4f(carbon, 1.);
}
fn Mineral(mineral:texture_2d<f32>,smp:sampler,p:vec2f)->f32{
  return saturate(dot(textureSample(mineral,smp,p).rgb,vec3f(.92,1.56,.51)));
}

`);
var scorch = code(`
fn craterScorch(p:vec3f,shape:vec4f,t:f32,seed:f32,age:f32,mineral:texture_2d<f32>,smp:sampler,veinsMap:texture_2d<f32>,sv:sampler)->vec4f{
      var q:vec2f= shape.xy;
      var radius:f32= length(q);
      var domain:vec2f= q + seed * vec2f(23.3,-17.9);
      var strata:f32= Grain(domain * 4.6);
      var chips:f32= Grain(domain.yx * 13.7 + strata * .72);
      var stone:f32= Mineral(mineral,smp,p.xz * .34 + p.y * vec2f(.12,-.08));
      var grit:f32= Mineral(mineral,smp,p.zx * 1.43 + .56);
      var broken:f32= radius + (strata-.5)*.27 + (chips-.5)*.153 + (grit-.45)*.066;
      var edge:f32= 1. - smoothstep(.63, 1.01, broken);
      var outward:f32= 1. - smoothstep(.12 + 6.9*age, .32 + 6.9*age, broken);
      var dissolve:f32= t + .13*(chips-.5) + .096*(strata-.5) + .11*radius;
      var keep:f32= (1.-smoothstep(.78,1.06,dissolve)) * (1.-smoothstep(.91,1.,t));
      var exposure:f32= edge * outward * keep * (1.-smoothstep(1.01,1.115,radius));

      var warp:vec2f= vec2f(strata-.5,chips-.5) * vec2f(.086,.058) + (grit-.45)*.019;
      var veins:vec4f= textureSample(veinsMap,sv,.5 + (q+warp)*.498);
      var fissure:vec2f= select(veins.zw,veins.xy,seed<.5);
      var minor:vec2f= select(veins.xy,veins.zw,seed<.5);
      fissure = max(fissure, minor * smoothstep(.52,.84,strata) * .41);
      var ash:f32= (.52 + stone*.79 + grit*.47) * (.52 + chips*.48);
      var charred:vec3f= mix(vec3f(.009,.012,.019), vec3f(.045,.043,.046), smoothstep(.21,.86,broken)) * ash;
      charred *= 1. - fissure.y * .68;
      var alpha:f32= saturate(.92 + .12*strata - .19*smoothstep(.67,1.,broken));

      var spent:f32= .88*t + radius*.35 + (chips-.5)*.23 + (strata-.5)*.24;
      var liveHeat:f32= (1. - smoothstep(.49,.91,spent)) * (1. - smoothstep(.68,.94,t));
      var pulse:f32= .86 + .14*sin(age*5.4 + strata*13. + seed*45.);
      var heat:f32= liveHeat * pulse * (.69 + .46*chips) * (1. + .53*exp2(-age*4.7));
      var amber:f32= smoothstep(.74,.87,strata*.72 + chips*.28);
      var spark:f32= smoothstep(.78,.94,chips) * smoothstep(.56,.9,grit) * (1.-smoothstep(.65,.95,radius));
      var core:vec3f= mix(vec3f(.14,1.69,3.78), vec3f(2.9,.63,.055), amber);
      var local:vec3f= mix(vec3f(.006,.155,.47),vec3f(.48,.076,.009),amber);
      var seam:f32= smoothstep(.54,.77,chips*.63 + strata*.37)*(.58+.42*grit);
      var emission:vec3f= heat * (core*fissure.x*(.44+.87*chips) + local*(fissure.y+.63*seam) + vec3f(2.36,.43,.027)*spark + vec3f(.32,.062,.004)*seam);
      return vec4f((charred*alpha + emission)*exposure, alpha*exposure);
}
fn Mineral(mineral:texture_2d<f32>,smp:sampler,p:vec2f)->f32{
  return saturate(dot(textureSample(mineral,smp,p).rgb,vec3f(.92,1.56,.51)));
}

fn Hash(p:vec2f)->f32{
  var q=fract(p.xyx*vec3f(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
fn Grain(p:vec2f)->f32{
  let cell=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(Hash(cell),Hash(cell+vec2f(1.,0.)),f.x),
             mix(Hash(cell+vec2f(0.,1.)),Hash(cell+1.),f.x),f.y);
}

`);

// gallery:basin.ts
var crown = code(`
fn craterLip(p:vec3f,q:vec4f,age:f32,t:f32)->vec3f{
  let rise=smoothstep(0.,.085+.11*q.y,age);
  let keep=1.-smoothstep(.66+q.y*.12,.91+.08*q.y,t);
  let outer=smoothstep(.59,.77,q.w)*(1.-smoothstep(.94,1.08,q.w));
  let lift=1.+outer*(.51+.36*q.y);
  let h=min(q.x,0.)+max(q.x,0.)*lift*rise*keep-(1.-rise*keep)*.14;
  return p+vec3f(0.,h,0.);
}
`);
var pair = (x, y) => new T5.Vector2(x, y);
var dir = (a, r = 1) => pair(Math.cos(a) * r, Math.sin(a) * r);
function veinMap() {
  const n = 320, bytes2 = new Uint8Array(n * n * 4);
  for (let tree = 0; tree < 2; tree++) {
    let segment = function(a, b, w) {
      const v = b.clone().sub(a);
      const inv = 1 / Math.max(0.01, v.lengthSq()), glow = 2.5 + 3.2 * w;
      const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - glow)), x1 = Math.min(n - 1, Math.ceil(Math.max(a.x, b.x) + glow));
      const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - glow)), y1 = Math.min(n - 1, Math.ceil(Math.max(a.y, b.y) + glow));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = x - a.x, z2 = y - a.y, s = clamp((u * v.x + z2 * v.y) * inv);
          const d = Math.hypot(u - v.x * s, z2 - v.y * s), index = (y * n + x) * 4 + 2 * tree;
          const hot = clamp(0.5 + (w - d) / 1.45), haze = clamp(1 - d / glow);
          bytes2[index] = Math.max(bytes2[index], Math.floor(hot * 255));
          bytes2[index + 1] = Math.max(bytes2[index + 1], Math.floor(haze * haze * 255));
        }
    }, fork = function(p2, a, len, width, level) {
      const count = level === 2 ? 11 : level === 1 ? 5 : 3;
      let drift = 0;
      for (let i = 0; i < count; i++) {
        drift = drift * 0.37 + rand2(-0.65, 0.65);
        const next = p2.clone().add(dir(a + drift, len / count * rand2(0.67, 1.44)));
        const w = width * (1 - 0.71 * i / count) * rand2(0.73, 1.21);
        segment(p2, next, w);
        if (level > 0 && (i === 2 || i === 6 && rand2() > 0.18)) {
          const branch = a + (rand2() < 0.5 ? -1 : 1) * rand2(0.61, 1.38);
          fork(next, branch, len * rand2(0.27, 0.51), w * 0.65, level - 1);
        }
        p2 = next;
      }
    };
    const rand2 = dice(133 + 797 * tree);
    for (let i = 0; i < 8; i++)
      fork(pair(166, 156), (i + rand2(-0.34, 0.34)) * 0.785398, rand2(106, 155), rand2(1.55, 3.35), 2);
  }
  const tex = new T5.DataTexture(bytes2, n, n, T5.RGBAFormat);
  tex.name = "Starfall | fracture beds";
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.minFilter = T5.LinearMipmapLinearFilter;
  tex.magFilter = T5.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
async function basins(cast, paths) {
  const craterSize = cast.host.params.craterSize ?? 1;
  const raw = cast.hold(await new PackLoader3().loadAsync(assets + "RawStone.jpg"));
  raw.wrapS = raw.wrapT = T5.RepeatWrapping;
  raw.colorSpace = T5.SRGBColorSpace;
  const veins = texture(cast.hold(veinMap())), mineral = texture(raw);
  const positions = [], shape = [], stamps = [], rocks = [], bed = [];
  const stops = [];
  const ground = paths.filter((p2) => p2.hit.surface === "ground").sort((a, b) => a.hit.at - b.hit.at);
  for (const [i, p2] of ground.entries()) {
    let corner = function(q2, height, grain, bevel) {
      const p3 = center.clone().addScaledVector(q2, r);
      positions.push(p3.x, 0, -p3.y);
      shape.push(height * r, grain, bevel, q2.length());
      stamps.push(at, life, seed, r);
    }, tooth = function(c, a, rx, rz, height) {
      const first = positions.length / 3, x = dir(a), z2 = pair(-x.y, x.x);
      const grain = rnd(), lean = rnd(-0.25, 0.25);
      for (let j = 0; j < 6; j++) {
        const d = dir(j * 1.047198 + rnd(-0.23, 0.23), rnd(0.78, 1.14));
        const edge = x.clone().multiplyScalar(rx * d.x).addScaledVector(z2, rz * d.y);
        const h = height * (0.77 - 0.36 * d.x + lean * d.y + rnd(-0.13, 0.13));
        corner(c.clone().addScaledVector(edge, 1.08), -height * 0.55 - 0.046, grain, 0);
        corner(c.clone().add(edge), h * rnd(0.45, 0.83), grain, 0.55);
        corner(c.clone().addScaledVector(edge, rnd(0.63, 0.88)), h, grain, 1);
      }
      const peak = positions.length / 3;
      corner(c.clone().addScaledVector(x, -rx * 0.25), height * rnd(0.94, 1.16), grain, 1);
      for (let j = 0; j < 6; j++) {
        const m = first + 3 * j, n = first + 3 * ((j + 1) % 6);
        rocks.push(m, n, m + 1, n, n + 1, m + 1, m + 1, n + 1, m + 2, n + 1, n + 2, m + 2, peak, m + 2, n + 2);
      }
    };
    const key = i + 1, last = p2.number === 15, rand2 = dice(key);
    const seed = rand2(), r = p2.radius * (last ? 1.84 : rand2(1.72, 1.83)) * craterSize, life = last ? 6.8 : rand2(4.75, 5.65);
    const { point, at } = p2.hit;
    const center = pair(point.x, -point.z), spin = dir(seed * 17.63);
    const reach = r * 1.13, x0 = Math.floor(center.x - reach), z0 = Math.floor(center.y - reach);
    const nx = Math.ceil(center.x + reach - x0) + 1, nz = Math.ceil(center.y + reach - z0) + 1;
    for (let j = 0; j < nz; j++)
      for (let k = 0; k < nx; k++) {
        const d = positions.length / 3, b = d - nx;
        const x = x0 + k, z2 = z0 + j;
        const q2 = pair(x, z2).sub(center).divideScalar(r);
        positions.push(x, 0.035, -z2);
        shape.push(q2.dot(spin), q2.y * spin.x - q2.x * spin.y, 0, 0);
        stamps.push(at, life, seed, r);
        if (j && k) bed.push(b - 1, b, d - 1, b, d, d - 1);
      }
    const rnd = dice(key + 921);
    const az = rnd(0, 6.28);
    let span = 0;
    while (span < 6.22) {
      const arc2 = rnd(0.16, 0.42), t = az + span + arc2 * 0.5;
      span += arc2;
      if (rnd() < 0.14) continue;
      const crest = 0.82 + 0.058 * Math.sin(t * 3 + az) + rnd(-0.047, 0.047);
      let h = rnd(0.063, 0.176);
      if (rnd() < 0.23) h *= 0.46;
      tooth(dir(t, crest), t + rnd(-0.36, 0.36), rnd(0.086, 0.166), arc2 * rnd(0.32, 0.52), h);
    }
    for (let j = 0; j < 34; j++) {
      const t = rnd(0, 6.283), s = rnd(0.017, 0.066), radial = j < 11 ? rnd(0.44, 0.75) : rnd(0.84, 1.11);
      tooth(dir(t, radial), t + rnd(-1.52, 1.52), s * 1.22, s * rnd(0.49, 1.11), s * rnd(0.55, 1.4));
    }
    stops.push({ at, rock: rocks.length, floor: bed.length });
  }
  const coords = mapUV(positions, 3), q = mapUV(shape, 4), data = mapUV(stamps, 4);
  function patch(indices) {
    const g = new T5.BufferGeometry();
    g.setAttribute("position", coords);
    g.setAttribute("bedShape", q);
    g.setAttribute("bedEvent", data);
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  }
  const time = uniform2(0), state = attribute2("bedEvent", "vec4"), form = attribute2("bedShape", "vec4");
  const age = time.sub(state.x).max(0), u = age.div(state.y).saturate();
  const world = positionWorld.mul(vec3(1, 1, -1));
  const lip = cast.material(
    "Starfall | broken basalt",
    slab(world, cameraPosition3.mul(vec3(1, 1, -1)), form, u, mineral, sampler3(mineral))
  );
  lip.transparent = false;
  lip.depthWrite = true;
  lip.side = T5.FrontSide;
  lip.blending = T5.NoBlending;
  lip.positionNode = crown(positionGeometry3, form, age, u);
  const heat = cast.material(
    "Starfall | bed fissures",
    scorch(world, form, u, state.z, age, mineral, sampler3(mineral), veins, sampler3(veins))
  );
  heat.side = T5.FrontSide;
  const wall = cast.mesh(patch(rocks), lip), floor = cast.mesh(patch(bed), heat, -160);
  cast.layers.push(({ t }) => {
    time.value = t;
    let count = 0, tiles = 0;
    for (const row of stops) {
      if (row.at > t) break;
      count = row.rock;
      tiles = row.floor;
    }
    wall.visible = floor.visible = !!count;
    wall.geometry.setDrawRange(0, count);
    floor.geometry.setDrawRange(0, tiles);
  });
}

// gallery:mist.ts
import * as T7 from "three/webgpu";
import {
  cameraPosition as cameraPosition4,
  positionView as positionView2,
  positionWorld as positionWorld2,
  sampler as sampler4,
  screenCoordinate as screenCoordinate2,
  texture3D,
  uniform as uniform3,
  vec3 as vec32
} from "three/tsl";

// gallery:flow.ts
import * as T6 from "three/webgpu";
var solver = `
@group(0) @binding(0) var<uniform> clock:vec4f;
@group(0) @binding(1) var fluid:texture_3d<f32>;
@group(0) @binding(2) var field:texture_storage_3d<rgba16float,write>;
@group(0) @binding(3) var grain:texture_3d<f32>;
@group(0) @binding(4) var edge:sampler;
@group(0) @binding(5) var looped:sampler;
@group(0) @binding(6) var<storage,read_write> flow:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> pressure:array<f32>;
@group(0) @binding(8) var<storage,read_write> solution:array<f32>;
@group(0) @binding(9) var<storage,read_write> divergence:array<f32>;

const grid=vec3f(56.,28.,56.);
const span=grid*.16;
const X=vec3i(1,0,0);
const Y=vec3i(0,1,0);
const Z=vec3i(0,0,1);
fn indexOfCell(i:vec3i)->u32{
  let c=clamp(i,vec3i(0),vec3i(55,27,55));
  return u32(c.x+56*(c.y+28*c.z));
}
fn sq(x:f32)->f32{return x*x;}
fn P(c:vec3i)->f32{return pressure[indexOfCell(c)];}
@compute @workgroup_size(8,4,8)
fn resetField(@builtin(global_invocation_id) uid:vec3u){
  let i=vec3i(uid);
  textureStore(field,i,vec4f(0.));
  pressure[indexOfCell(i)]=0.;
}
@compute @workgroup_size(8,4,8)
fn transport(@builtin(global_invocation_id) uid:vec3u){
  let i=vec3i(uid);
  let dt=clock.y;let seed=clock.z;
  let t=clock.x/(1.+.14*clock.w);
  let uv=(vec3f(i)+.5)/grid;
  let p=(uv-vec3f(.5,0.,.5))*span+vec3f(0.,-.22,0.);
  let back=uv-dt*textureLoad(fluid,i,0).xyz/span;
  let advected=textureSampleLevel(fluid,edge,back,0.);
  var v=advected.xyz*exp2(-1.82*dt);
  var density=advected.w*exp2(-(.66+.58*smoothstep(1.8,3.2,t))*dt);
  let r=length(p.xz);
  let axis=p.xz/max(.06,r);
  let side=vec2f(-axis.y,axis.x);
  let tile=seed*vec3f(1.,1.37,2.31);
  let eddy=textureSampleLevel(grain,looped,tile+(p-vec3f(.17,.48,-.13)*t)*.048,0.)-.5;
  let bed=textureSampleLevel(grain,looped,tile+vec3f(p.x,0.,p.z)*.039,0.);
  let lobes=smoothstep(.21,.79,bed.x*.74+bed.w*.26);
  let pulse=1.-smoothstep(.07,.36,t);
  let front=1.01+1.23*(1.-exp2(-6.2*t))+.48*(bed.z-.5);
  let dx=r-front;
  let dy=p.y-.48-.24*(bed.y-.5);
  let ring=exp2(-sq(dx*1.96)-sq(dy*2.24));
  let shock=pulse*ring*(.41+1.16*lobes);
  let vent=exp2(-sq((r-1.14-.56*(bed.y-.5))*2.43)-sq((p.y-.19)*2.62))
          *smoothstep(.24,.77,bed.w)*(1.-smoothstep(.56,1.83,t));
  density+=dt*(shock*12.6+vent*(1.12+1.85*lobes));
  let outForce=shock*(15.-92.*dy);
  let upForce=shock*(8.+69.*dx)+vent*(2.6+5.*lobes);
  let wind=vec2f(.44+.25*seed,-.21+.38*seed);
  let across=axis*outForce+side*((bed.y-.5)*22.*shock+eddy.w*3.*vent)+wind*smoothstep(.03,.91,p.y);
  v+=dt*vec3f(across.x,upForce+min(1.6,density)*1.42,across.y);
  v+=dt*eddy.xyz*(1.23+6.6*saturate(density)+9.*shock);
  let rim=min(uv,1.-uv);
  let sponge=saturate(min(min(rim.x,rim.z),1.-uv.y)*24.);
  if(i.y==0){v.y=max(0.,v.y);}
  flow[indexOfCell(i)]=vec4f(clamp(v,vec3f(-7.),vec3f(7.)),clamp(density,0.,2.55))*sponge;
}
@compute @workgroup_size(8,4,8)
fn diverge(@builtin(global_invocation_id) uid:vec3u){
  let i=vec3i(uid);let key=indexOfCell(i);
  let v=flow[key].xyz;
  var prev=vec3f(flow[indexOfCell(i-X)].x,flow[indexOfCell(i-Y)].y,flow[indexOfCell(i-Z)].z);
  if(i.y==0){prev.y=0.;}
  divergence[key]=dot(v-prev,vec3f(1.));
}
@compute @workgroup_size(8,4,8)
fn jacobi(@builtin(global_invocation_id) uid:vec3u){
  let i=vec3i(uid);let key=indexOfCell(i);
  let near=P(i-X)+P(i+X)+P(i-Y)+P(i+Y)+P(i-Z)+P(i+Z);
  solution[key]=(near-divergence[key])/6.;
}
@compute @workgroup_size(8,4,8)
fn project(@builtin(global_invocation_id) uid:vec3u){
  let i=vec3i(uid);let key=indexOfCell(i);
  let grad=vec3f(P(i+X),P(i+Y),P(i+Z))-pressure[key];
  let a=flow[key];
  textureStore(field,i,vec4f(a.xyz-grad,a.w));
}
`;
function noise(cast) {
  const a = new Uint16Array(32 ** 3 * 4);
  const offsets = [1, 1619, 67003, 357239];
  for (let i = 0; i < a.length; i++) {
    let k = (i >>> 2) + offsets[i % 4];
    k = Math.imul(k ^ k >>> 16, 2146121005);
    k = Math.imul(k ^ k >>> 15, 2221713035);
    a[i] = T6.DataUtils.toHalfFloat(((k ^ k >>> 16) & 65535) / 65535);
  }
  const tile = cast.hold(new T6.Data3DTexture(a, 32, 32, 32));
  tile.type = T6.HalfFloatType;
  tile.format = T6.RGBAFormat;
  tile.needsUpdate = true;
  tile.wrapS = tile.wrapT = tile.wrapR = T6.RepeatWrapping;
  tile.minFilter = tile.magFilter = T6.LinearFilter;
  return tile;
}
async function fluid(cast, events) {
  const r = cast.host.renderer, backend = r.backend, device = backend.device;
  const bind = (t) => {
    r.initTexture(t);
    return backend.get(t).texture.createView();
  };
  function alloc(size2, usage) {
    const b = device.createBuffer({ size: size2, usage });
    cast.hold({
      dispose() {
        b.destroy();
      }
    });
    return b;
  }
  const module = device.createShaderModule({ code: solver, label: "StarfallMistFlow" });
  const steps = ["resetField", "transport", "diverge", "jacobi", "project"];
  const kernels = await Promise.all(
    steps.map(
      (entryPoint) => device.createComputePipelineAsync({
        layout: "auto",
        compute: { module, entryPoint },
        label: "Starfall | " + entryPoint
      })
    )
  );
  const stride = Math.max(16, device.limits.minUniformBufferOffsetAlignment);
  const table = new Float32Array(stride / 4 * events.length * 136);
  for (let e = 0; e < events.length; e++)
    for (let j = 0; j < 136; j++) {
      table.set([j / 30, 1 / 30, events[e].seed, +events[e].last], (e * 136 + j) * stride / 4);
    }
  const clocks = alloc(table.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
  device.queue.writeBuffer(clocks, 0, table);
  const noiseMap = noise(cast), tile = bind(noiseMap);
  const filtering = { magFilter: "linear", minFilter: "linear" };
  const edge = device.createSampler(filtering), loop = device.createSampler({
    ...filtering,
    addressModeU: "repeat",
    addressModeV: "repeat",
    addressModeW: "repeat"
  });
  const store = (n = 1) => ({ buffer: alloc(56 * 28 * 56 * 4 * n, GPUBufferUsage.STORAGE) });
  const conveyor = store(4), tmp = store(), div = store();
  function job(kernel, resources) {
    const pipeline = kernels[kernel];
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: Object.entries(resources).map(([key, resource]) => ({ binding: Number(key), resource }))
    });
    return (pass) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(7, 7, 7);
    };
  }
  const divergence = job(2, { 6: conveyor, 9: div });
  const slots = Array.from({ length: 3 }, () => {
    const volume = cast.hold(new T6.Storage3DTexture(56, 28, 56));
    volume.name = "Starfall | pressure projected mist";
    volume.type = T6.HalfFloatType;
    volume.format = T6.RGBAFormat;
    volume.generateMipmaps = false;
    const field = bind(volume), pressure = store();
    const reset = job(0, { 2: field, 7: pressure });
    const jacobiA = job(3, { 7: pressure, 8: tmp, 9: div }), jacobiB = job(3, { 7: tmp, 8: pressure, 9: div });
    const project = job(4, { 2: field, 6: conveyor, 7: pressure });
    const transport = /* @__PURE__ */ new Map();
    let event = -1, count = 0;
    function simulate(encoder, id, total) {
      if (event === id && count === total) return;
      const pass = encoder.beginComputePass();
      if (event !== id || count > total) {
        reset(pass);
        event = id;
        count = 0;
      }
      while (count < total) {
        const step = id * 136 + count;
        let advect = transport.get(step);
        if (!advect) {
          advect = job(1, {
            0: { buffer: clocks, offset: step * stride, size: 16 },
            1: field,
            3: tile,
            4: edge,
            5: loop,
            6: conveyor
          });
          transport.set(step, advect);
        }
        advect(pass);
        divergence(pass);
        jacobiA(pass);
        jacobiB(pass);
        jacobiA(pass);
        jacobiB(pass);
        project(pass);
        count++;
      }
      pass.end();
    }
    return { volume, simulate };
  });
  return { device, slots, noiseMap };
}

// gallery:mist.ts
var lift = code(`
fn liftedAsh(ro:vec3f,rd:vec3f,wall:f32,pixel:vec2f,stage:vec4f,
             air:texture_3d<f32>,sa:sampler,noise:texture_3d<f32>,sn:sampler)->vec4f{
  let size=vec3f(8.96,4.48,8.96);
  let base=vec3f(-4.48,-.22,-4.48);
  let inv=(step(vec3f(0.),rd)*2.-1.)/max(abs(rd),vec3f(1e-6));
  let a=(base-ro)*inv;
  let b=(base+size-ro)*inv;
  let lo=min(a,b);
  let hi=max(a,b);
  let start=max(.01,max(lo.x,max(lo.y,lo.z)));
  let stop=min(wall,min(hi.x,min(hi.y,hi.z)));
  if(stop<=start){discard;}
  let t=stage.x;let seed=stage.y;
  let tile=seed*vec3f(1.,1.37,2.31);
  let drift=vec3f(.23+.14*seed,.52,-.12+.21*seed)*t;
  let blast=1.-exp2(-4.*t);
  let cooling=exp2(-.87*t);
  let bed=ro+rd*wall;
  let basin=(1.-smoothstep(.51,1.43,length(bed.xz)))*(1.-smoothstep(.04,.48,bed.y));
  let opacity=stage.z*smoothstep(.025,.24,t)*(.67+.33*smoothstep(.43,1.27,t))*(1.-.64*basin);
  let lightStep=vec3f(-.19,.31,.15)/size;
  let ds=max(.17,(stop-start)/32.);
  let jitter=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
  var sum=vec3f(0.);
  var tr=1.;
  for(var k=0;k<32;k++){
    let dist=start+(f32(k)+jitter)*ds;
    if(dist>=stop||tr<=.055){break;}
    let p=ro+rd*dist;
    if(p.y< -.21 || p.y>4.17 || dot(p.xz,p.xz)>19.0969){continue;}
    let uvw=(p-base)/size;
    let cell=textureSampleLevel(air,sa,uvw,0.);
    if(cell.w<.009){continue;}
    let r=length(p.xz);
    var mask=smoothstep(-.21,.045,p.y)*(1.-smoothstep(2.9,4.17,p.y));
    mask*=(1.-smoothstep(3.28,4.37,r))*(.07+.93*smoothstep(.62,1.54,r));
    mask*=smoothstep(0.,.16,wall-dist)*smoothstep(.04,.58,dist);
    if(mask<.004){continue;}
    let q=p-drift-vec3f(p.x,0.,p.z)*(.56*blast/max(1.,r));
    let billow=textureSampleLevel(noise,sn,q*.081+tile,0.)-.5;
    let flake=textureSampleLevel(noise,sn,q.yzx*.19+tile.zxy+billow.xyz*.039,0.)-.5;
    let offset=(billow.xyz*.26+flake.zxy*.105-cell.xyz*stage.w)/size;
    let mass=textureSampleLevel(air,sa,uvw+offset,0.).w;
    let density=max(0.,mass*(1.+1.03*billow.w+.77*flake.x)-.022-.018*(1.-stage.z));
    let occlusion=textureSampleLevel(air,sa,uvw+offset+lightStep,0.).w;
    let sky=exp2(-2.58*occlusion);
    let ash=mix(vec3f(.008,.014,.026),vec3f(.052,.083,.128),sky)*(.82+.34*saturate(p.y*.72)+.34*billow.g);
    let inward=exp2(-1.36*max(0.,r-1.21)-1.24*max(0.,p.y));
    let fire=inward*(.28+1.17*cooling)*(.66+.77*sky+.59*billow.r);
    let ember=smoothstep(.296,.448,flake.w)*smoothstep(.05,.36,billow.y);
    let colour=ash*1.13+vec3f(.082,.19,.37)*fire+vec3f(1.48,.26,.022)*ember*fire;
    let alpha=1.-exp2(-1.68*density*mask*opacity*ds);
    sum+=tr*alpha*colour;
    tr*=1.-alpha;
  }
  let alpha=1.-tr;
  return vec4f(sum,alpha)*(1.-.31*alpha*alpha);
}
`);
function schedule(paths) {
  const events = [];
  const slots = [void 0, void 0, void 0];
  let serial = 0;
  const byTime = paths.filter((p2) => p2.hit.surface === "ground").sort((a, b) => a.hit.at - b.hit.at);
  for (const p2 of byTime) {
    const t = p2.hit.at, r = p2.radius, last = p2.number === 15;
    if (!last && r < 1.5 && slots.some((x) => x && x.end > t)) continue;
    const seed = ++serial * 0.618034 % 1;
    const life = last ? 4.35 : Math.max(2.4, Math.min(3.65, 1.18 + r));
    let slot = slots.findIndex((x) => !x || x.end <= t), start = t;
    if (slot < 0) {
      const rank = slots.map(
        (x) => x.last ? 10 : x.radius * (1.1 - 0.75 * smooth(0, x.life, t - x.start))
      );
      const lowest = Math.min(...rank);
      if (!last && r <= lowest) continue;
      slot = rank.indexOf(lowest);
      const victim = slots[slot];
      start = Math.min(victim.end, t + 10 / 60);
      victim.retire = t;
      victim.end = start;
    }
    const event = {
      id: events.length,
      last,
      slot,
      seed,
      start,
      end: start + life,
      retire: Infinity,
      life,
      center: p2.hit.point.clone().setY(0),
      radius: r
    };
    slots[slot] = event;
    events.push(event);
  }
  return events;
}
async function mist(cast, paths) {
  const density = cast.host.params.ashDensity ?? 1;
  if (!density) return;
  const events = schedule(paths);
  const { device, slots, noiseMap } = await fluid(cast, events);
  const unit = new T7.BoxGeometry(8.96, 4.48, 8.96).translate(0, 2.02, 0);
  const ray = positionWorld2.sub(cameraPosition4);
  const flip = vec32(1, 1, -1);
  const noise2 = texture3D(noiseMap);
  const volumes = slots.map(({ volume, simulate }) => {
    const stage = uniform3(new T7.Vector4()), origin = uniform3(new T7.Vector4());
    const air = texture3D(volume);
    const ro = cameraPosition4.sub(origin.xyz).mul(origin.w).mul(flip);
    const wall = cast.eye.mul(ray.length()).div(positionView2.z.negate().max(1e-3)).mul(origin.w);
    const mat = cast.material(
      "Starfall | lifted ash",
      lift(
        ro,
        ray.normalize().mul(flip),
        wall,
        screenCoordinate2,
        stage,
        air,
        sampler4(air),
        noise2,
        sampler4(noise2)
      )
    );
    mat.depthTest = false;
    mat.side = T7.BackSide;
    const mesh = cast.mesh(unit, mat, 38);
    mesh.frustumCulled = true;
    return { mesh, stage, origin, simulate };
  });
  cast.layers.push(({ t }) => {
    for (const v of volumes) v.mesh.visible = false;
    let encoder;
    for (const p2 of events) {
      if (t < p2.start || t >= p2.end) continue;
      const age = t - p2.start, tick2 = Math.floor((age + 1e-5) * 30);
      if (!tick2) continue;
      const { mesh, stage, origin, simulate } = volumes[p2.slot];
      encoder ??= device.createCommandEncoder();
      simulate(encoder, p2.id, tick2);
      const fade = smooth(0, 1.15, p2.life - age) * smooth(0, 0.16, p2.retire + 0.16 - t);
      stage.value.set(age, p2.seed, fade * density, Math.max(0, age - tick2 / 30));
      origin.value.set(p2.center.x, p2.center.y, p2.center.z, 1 / p2.radius);
      mesh.position.copy(p2.center);
      mesh.scale.setScalar(p2.radius);
      mesh.visible = fade > 0;
    }
    if (encoder) device.queue.submit([encoder.finish()]);
  });
}

// gallery:shared/cosmic/particles.ts
import * as T9 from "three/webgpu";
import {
  cameraPosition as cameraPosition5,
  mix,
  normalWorld,
  positionView as positionView3,
  positionWorld as positionWorld3,
  smoothstep,
  texture as texture3,
  uniform as uniform5,
  uv as uv2,
  vec2,
  vec3 as vec33,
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

// gallery:shared/cosmic/stardust.ts
import * as T8 from "three/webgpu";
import { attribute as attribute3, cameraWorldMatrix as cameraWorldMatrix2, positionGeometry as positionGeometry4, texture as texture2, uniform as uniform4, varying, vec4 as vec42 } from "three/tsl";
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

// gallery:shared/cosmic/particles.ts
var color = (v) => vec33(v[0], v[1], v[2]);
function universal(cast, images, key, paint) {
  const { maps, high, low, warp: warp2, power, boost, ramp, intensity, dissolve, width, soft } = paint;
  const coord = (m) => uv2().mul(vec2(m.scale[0], m.scale[1])).add(vec2(m.scroll[0], m.scroll[1]).mul(cast.host.state.time));
  const fetch5 = (m, q) => texture3(images.get(m.name), q).r;
  let bend = vec2(0);
  if (maps.Distort) {
    const q = coord(maps.Distort);
    bend = vec2(fetch5(maps.Distort, q), fetch5(maps.Distort, q.yx.add(0.37))).sub(0.5).mul(warp2);
  }
  const v = fetch5(maps.Main, coord(maps.Main).add(bend)).max(0).pow(power);
  let rgb = mix(color(low), color(high), smoothstep(ramp[0], ramp[1], v)).mul(intensity).mul(tint.rgb);
  let a = v.mul(boost).saturate().mul(paint.alpha * high[3]);
  if (maps.Mask) a = a.mul(fetch5(maps.Mask, coord(maps.Mask).add(bend.mul(0.5))));
  if (maps.Dissolve) {
    const amount = info.x.add(paint.fade).add(tint.w.oneMinus().mul(dissolve)).saturate();
    const d = fetch5(maps.Dissolve, coord(maps.Dissolve).add(bend));
    const lo = amount.mul(1 + 2 * width).sub(2 * width), hi = lo.add(2 * width);
    const keep = smoothstep(lo, hi, d);
    const band = keep.mul(smoothstep(hi, hi.add(0.08), d).oneMinus()).mul(amount.step(2e-3));
    rgb = rgb.add(color(paint.edge).mul(intensity).mul(band));
    a = a.mul(keep).mul(mix(tint.w, 1, dissolve));
  } else a = a.mul(tint.w);
  if (key === "BH_Shell" || key === "BH_AimRim" || key === "BH_AimBody") {
    const dot = normalWorld.dot(cameraPosition5.sub(positionWorld3).normalize()).abs().saturate();
    if (key === "BH_AimBody") a = a.mul(dot.sqrt().mul(0.6).add(0.4));
    else {
      const shell = key === "BH_Shell";
      const facing = dot.oneMinus().pow(shell ? 3.2 : 3.5);
      a = a.mul(facing);
      rgb = rgb.add((shell ? vec33(0.3, 0.168, 0.6) : vec33(0.24, 0.135, 1.17)).mul(facing));
    }
  }
  if (soft) a = a.mul(cast.eye.add(positionView3.z).div(soft).saturate());
  if (key === "BH_Swoosh" || key.startsWith("World_") || key === "BH_Rays" || key === "BH_Shell")
    rgb = rgb.mul(mix(0.19, 1, smoothstep(-0.1, 0.02, cameraPosition5.y)));
  const mat = cast.material(
    "SC | " + key,
    vec43(rgb.mul(a.saturate()), a.saturate()),
    paint.blend === 1 ? "add" : "over"
  );
  if (["BH_Rays", "BH_SoftWhite", "World_KillCross", "World_KillStar"].includes(key)) mat.depthTest = false;
  if (key === "BH_Shell") mat.side = T9.FrontSide;
  return mat;
}
var z = v3(0, 0, 1);
function source(e, origin, rot, scale, begin, end, kill, gain) {
  const [x, y, z2, w] = e.quat;
  const frame = rot.clone().multiply(new T9.Quaternion(-x, -y, z2, w)).normalize();
  return { e, origin, scale, frame, begin: begin + e.delay, end, kill, gain };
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
function schedule2(groups) {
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
      const arc2 = orbitArcs[e.label]?.[i];
      if (arc2) {
        p2.size = arc2[0];
        p2.life = arc2[1];
        p2.angle = arc2[2];
        p2.spin = arc2[3];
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
  const state = new T9.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const tone = new T9.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  if (key !== "BH_Rock") {
    geo.setAttribute("particleState", state);
    geo.setAttribute("particleLight", tone);
  }
  const mesh = cast.hold(new T9.InstancedMesh(cast.hold(geo), mat, n));
  mesh.name = "SC | " + key;
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  cast.root.add(mesh);
  const o = new T9.Object3D(), q = new T9.Quaternion();
  let i = 0;
  return {
    put(pos, axis2, group, size2, angle, alpha, boost) {
      o.position.copy(pos);
      if (key === "BH_Rock") o.quaternion.setFromAxisAngle(axis2, angle);
      else o.quaternion.copy(group.frame).multiply(q.setFromAxisAngle(z, angle));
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
  const items = schedule2(groups);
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
      const eye = positionWorld3.sub(cameraPosition5);
      const ray = uniform5(path.goal).sub(cameraPosition5).normalize();
      const scatter2 = ray.dot(eye.normalize()).saturate().pow(49).mul(smoothstep(0.97, 4.95, eye.length()));
      const base = normalWorld.y.add(1).mul(68e-4).mul(vec33(0.73, 0.69, 1));
      const stone = cast.material(
        "BlackHole | expelled basalt",
        base.add(scatter2.mul(vec33(0.235, 0.103, 0.54))),
        "solid"
      );
      stones.forEach((geo, i) => solid.set(k + i, pieces(cast, k, count, geo, stone, 0)));
      continue;
    }
    if (k === "World_Plate") {
      const plate = cast.material(
        "Drone | broken armour",
        normalWorld.y.mul(0.38).add(0.48).mul(vec33(0.1, 0.11, 0.13)),
        "solid"
      );
      const captured = uniform5(0), captureRadius = 4.73 * (cast.host.params.horizonSize ?? 1);
      if (ph)
        cast.layers.push(({ t }) => {
          const squeeze = clamp((t - ph.collapse) / 0.45);
          captured.value = t < ph.silent ? captureRadius * (1 - squeeze * squeeze) : 0;
        });
      plate.maskNode = positionWorld3.distance(uniform5(path.goal)).greaterThan(captured);
      solid.set(k, pieces(cast, k, count, new T9.BoxGeometry(), plate, 0));
      continue;
    }
    const paint = materials[k], mat = universal(cast, images, k, paint);
    if (parts[0].group.e.mode === 4) {
      const geo = k === "BH_Shell" || k === "BH_AimBody" || k === "BH_AimRim" ? new T9.SphereGeometry(1, 32, 20) : new T9.PlaneGeometry();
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
      const scale = g.scale * (e.prefab === "Core" ? shrink : 1);
      const smoke = e.mat === "BH_Smoke";
      const alpha = curve(e.fades, u) * (smoke ? 0.47 : 1), size2 = p2.size * curve(e.sizeKeys, u) * scale * (smoke ? 0.79 : e.label === "CoreFlash" ? 1.28 : 1);
      if (alpha <= 1e-3 || size2 < 1e-5) continue;
      const ang = p2.angle + p2.spin * age;
      const dist = e.drag > 0 ? (1 - Math.exp(-e.drag * age)) / e.drag : age;
      const a = p2.a + e.orbit * age, c = Math.cos(a), s = Math.sin(a), r = Math.sqrt(1 - p2.h * p2.h);
      const velocity = e.local && e.mat !== "BH_Rock" ? p2.speed / scale : p2.speed;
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
      pos.applyQuaternion(frame).multiplyScalar(scale);
      if (e.prefab === "Seed" && path) {
        if (e.local) pos.add(cast.at(start).marks.center ?? locate(path, start, anchor));
        else pos.add(aim?.seed ?? locate(path, t, anchor));
      } else pos.add(origin);
      vel.applyQuaternion(frame).multiplyScalar(scale);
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
        length = scale * 13 * (u <= 0.25 ? lerp(0.35, 1, u * 4) : 1 + (u - 0.25) * 0.2);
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
function impacts(cast, paths) {
  const groups = [], identity = new T9.Quaternion();
  for (const path of paths) {
    const { at, point, surface } = path.hit;
    const scale = path.number === 15 ? 1.32 : 0.44 + 0.135 * path.radius;
    for (const e of emitters) {
      if (e.prefab !== "Impact" || e.label === "Ring" && surface !== "ground") continue;
      const gain = e.label === "Sparks" || e.label === "Embers" ? 1.24 : 0.37;
      groups.push(source(e, point, identity, scale, at, at, Infinity, gain));
    }
  }
  return collect(cast, groups, /* @__PURE__ */ new Map());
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

// gallery:veil.ts
import * as T10 from "three/webgpu";
import {
  cameraPosition as cameraPosition6,
  cameraProjectionMatrixInverse,
  cameraWorldMatrix as cameraWorldMatrix3,
  positionGeometry as positionGeometry5,
  screenUV as screenUV2,
  vec2 as vec22,
  vec4 as vec44
} from "three/tsl";
var scatter = code(`
fn bolideHaze(eye:vec3f,view:vec3f,wall:f32,pos:mat4x4f,col:mat4x4f)->vec4f{
  if(eye.y<0.){discard;}
  let ray=normalize(view);
  let stop=wall*length(view);
  let dy=min(-.0001,ray.y);
  let a=max(0.,(1.4-eye.y)/dy);
  let b=min(-eye.y/dy,stop);
  var sum=vec3f(0.);
  for(var j=0;j<4;j++){
    if(pos[j].w<=0.){continue;}
    let lamp=pos[j].xyz;
    let offset=lamp-eye;
    let along=dot(offset,ray);
    if(along<0.){continue;}
    let R=max(1.,inverseSqrt(pos[j].w));
    let power=col[j].b;
    let radius=max(.58,(R-3.)/6.);
    let heat=saturate(power/radius*.065);
    let impact=step(1.,col[j].w);
    let age=max(0.,col[j].w-1.);
    let energy=col[j].rgb*vec3f(1.63,1.14,1.);
    let release=1.-impact*.39*(1.-smoothstep(.02,.24,age));
    if(b>a && ray.y<0.){
      let x=clamp(along,a,b);
      let delta=offset-ray*x;
      let rr=dot(delta,delta);
      let fog=pow(saturate(1.-rr*pos[j].w),2.);
      let cover=(1.-exp(-.33*(b-a)))*smoothstep(.12,.75,eye.y+ray.y*x);
      let gain=mix(.048,.34+.43*smoothstep(.15,.38,age),impact)*release;
      sum+=energy*(falloff(rr,R)*fog*cover*gain);
    }
    let reach=radius*mix(1.02+.48*heat,1.69+.96*heat,impact);
    let gate=smoothstep(along-reach*.51,along-.15*radius,stop);
    let miss=length(offset-ray*along)/reach;
    let halo=exp2(-4.8*miss*miss)+.034*exp2(-.83*miss*miss);
    sum+=energy*(halo*gate*mix(.0036,.0082,impact)*heat*release);
    // Specular feet of the shock spread over wet stone. Restrict them to
    // plane intersections so they never paint the foreground character.
    let floorY=eye.y+stop*ray.y;
    if(abs(floorY)<.12){
      let mirrored=lamp*vec3f(1.,-1.,1.)-eye;
      let spread=radius*(.93+impact*(.47+age*3.1));
      let d=length(mirrored-ray*dot(mirrored,ray))/spread;
      let glint=exp2(-3.87*d*d)+.09*exp2(-.88*d*d);
      let gain=mix(.0032,.018+.041*exp(-5.1*age),impact)*release;
      sum+=energy*(glint*gain*(1.-smoothstep(.05,.12,abs(floorY))));
    }
  }
  return vec4f(sum,0.);
}
fn falloff(x:f32,r:f32)->f32{return 1./(1.+x+.007*r*r);}
`);
function gauze(cast) {
  const { lamps, colors } = cast.host.state;
  const ndc = screenUV2.mul(vec22(2, -2)).add(vec22(-1, 1));
  const view = cameraProjectionMatrixInverse.mul(vec44(ndc, 1, 1)).xyz;
  const ray = cameraWorldMatrix3.mul(vec44(view.div(view.z.negate()), 0)).xyz;
  const mat = cast.material(
    "Starfall | ground fog illumination",
    scatter(cameraPosition6, ray, cast.eye, lamps, colors),
    "add"
  );
  mat.vertexNode = vec44(positionGeometry5.xy, 0, 1);
  mat.depthTest = false;
  const quad = cast.mesh(new T10.PlaneGeometry(2, 2), mat, 48);
  quad.userData.threeRTComposite = true;
  quad.layers.set(29);
  return () => {
    quad.visible = lamps.value.elements[3] > 0;
  };
}

// gallery:field.ts
var airSkin = code(`
fn bolideMantle(q:vec4f,st:vec4f,tailScale:f32,jet:texture_2d<f32>,smp:sampler)->vec3f{
  let z=q.y;
  let a=q.x*6.2831853;
  let rad=vec2f(-cos(a),sin(a));
  let w=smoothstep(-.6,3.,z);
  let n=textureSampleLevel(jet,smp,vec2f(.040*z-1.89*st.x+st.y,q.x+.14*st.y),3.);
  let throat=exp2(-.213*max(0.,z-.58));
  var flow=select(.22+.82*throat,.085+.94*throat,q.z<1.5);
  flow=select(flow,1.,q.z<.5);
  let wobble=select(select(.44,.13,q.z<1.5),.07,q.z<.5);
  var r=q.w*flow+(n.b-.5)*w*wobble*sqrt(flow);
  if(q.z>2.5){
    r=q.w+(.026+.13*smoothstep(.2,4.1,z))*(n.b-.5)*smoothstep(0.,.76,z+1.91);
  }
  return vec3f(rad*r,z+max(0.,z-1.6)*(tailScale-1.));
}
`);
function mantle(tailScale) {
  const verts = [], index = [], data = [], normal = [], age = [];
  function shell(layer, sides, steps, start, end) {
    for (let j = 0; j <= steps; j++) {
      const u = j / steps;
      const z2 = start + (end - start) * (layer === 0 || layer === 3 ? u * u : u);
      let r;
      if (layer === 0) r = 1.075 * Math.sqrt(1 - Math.exp(-2.03 * (z2 - start))) + 0.056 * Math.max(0, z2 + 0.2);
      else if (layer === 1) r = 0.91 * Math.sqrt(1 - Math.exp(-2.8 * (z2 - start))) * (1 - 0.69 * u ** 1.35);
      else if (layer === 2) r = (1.06 + 0.33 * Math.sin(u * 3.1)) * (1 - 0.31 * u);
      else r = 1.31 * Math.sqrt(1 - Math.exp(-1.48 * (z2 - start))) + 0.094 * Math.max(0, z2 + 1.06);
      const slope = layer === 0 ? 0.056 + 1.17 * Math.exp(-2.03 * (z2 + 1.66)) / Math.max(0.035, r) : layer === 3 ? 1.27 * Math.exp(-1.48 * (z2 + 1.91)) / Math.max(0.013, r) + 0.094 * +(z2 >= -1.06) : 0.06;
      for (let i = 0; i <= sides; i++) {
        const a = TAU * i / sides, k = verts.length / 3;
        const x = -Math.cos(a), y = Math.sin(a);
        verts.push(r * x, r * y, z2 + Math.max(0, z2 - 1.6) * (tailScale - 1));
        data.push(i / sides, z2, layer, r);
        age.push(u);
        const weight = 1 / Math.hypot(1, slope);
        normal.push(weight * x, weight * y, -slope * weight);
        if (i && j) index.push(k - sides - 2, k, k - sides - 1, k - sides - 2, k - 1, k);
      }
    }
  }
  shell(0, 64, 68, -1.66, 6.15);
  shell(1, 32, 78, 0.16, 17.8);
  shell(2, 48, 88, -0.56, 14.36);
  shell(3, 64, 56, -1.91, 5.45);
  const geo = new T11.BufferGeometry();
  geo.setAttribute("position", mapUV(verts, 3));
  geo.setAttribute("normal", mapUV(normal, 3));
  geo.setAttribute("mantle", mapUV(data, 4));
  geo.setAttribute("axialAge", mapUV(age, 1));
  geo.setIndex(index);
  return geo;
}
var orient = (axis2) => {
  const x = v3().crossVectors(up, axis2).normalize();
  const y = v3().crossVectors(axis2, x);
  return new T11.Quaternion().setFromRotationMatrix(new T11.Matrix4().makeBasis(x, y, axis2));
};
async function starfall(cast, take) {
  const { params } = cast.host;
  const heat = params.meteorHeat ?? 1, tailScale = params.wakeLength ?? 1, glow = params.wakeGlow ?? 1;
  const plumeSize = params.plumeSize ?? 1, craterSize = params.craterSize ?? 1;
  const heatNode = uniform6(heat), tailNode = uniform6(tailScale), glowNode = uniform6(glow);
  const paths = buildPaths("field", "recorded", take).paths;
  for (const path of paths) path.hit.at = tick(path.hit.at);
  const [stone, noise2, plasma, hitFx] = await Promise.all([
    loadStone(assetUrl("frontier/"), false),
    cast.noise3D("StarfallGrain"),
    bytes("StarfallJet.bin"),
    impacts(cast, paths),
    basins(cast, paths),
    mist(cast, paths)
  ]);
  const jetMap = cast.hold(new T11.DataTexture(plasma, 2048, 512, T11.RGBAFormat));
  jetMap.wrapS = jetMap.wrapT = T11.RepeatWrapping;
  jetMap.magFilter = T11.LinearFilter;
  jetMap.minFilter = T11.LinearMipmapLinearFilter;
  jetMap.anisotropy = 4;
  jetMap.generateMipmaps = true;
  jetMap.needsUpdate = true;
  const base = cast.hold(stone.base), bump = cast.hold(stone.relief);
  base.wrapS = base.wrapT = bump.wrapS = bump.wrapT = T11.RepeatWrapping;
  const grain = texture3D2(noise2), jet = texture4(jetMap);
  const chips2 = debris(cast, grain, jet);
  const airGeometry = mantle(tailScale);
  const extension = (11.8 - 1.6) * (tailScale - 1);
  const slip = new T11.BoxGeometry(4.86, 4.86, 13.9 + extension).translate(0, 0, 4.85 + extension * 0.5);
  const flare = new T11.BoxGeometry(8.72, 7.72, 8.72).translate(0, 1.51, 0);
  const geom = attribute4("mantle", "vec4");
  const windUV = vec45(geom.xyz, attribute4("axialAge", "float"));
  const inv = modelWorldMatrixInverse;
  const cam = inv.mul(vec45(cameraPosition7, 1)).xyz;
  const dir2 = cameraPosition7.sub(positionWorld4).normalize();
  const localDir = inv.mul(vec45(dir2, 0)).xyz.normalize();
  const closest = cast.eye.add(positionView4.z);
  const relief = normalMap(texture4(bump), vec23(0.68)).transformDirection(cameraWorldMatrix4);
  const rgb = texture4(base).rgb;
  const hero = uniform6(v3()), casterZ = cameraPosition7.sub(hero).length();
  cast.layers.push((f) => {
    hero.value.copy(f.hero);
  });
  const opticsPass = optics(cast), haze = gauze(cast);
  const lights = lighting(cast), lamp = v3(), ice = v3(0.19, 0.6, 1), wash = v3(0.29, 0.65, 1);
  for (const path of paths) {
    let volume = function(impact) {
      const volumeRadius = impact ? r * plumeSize : r;
      const span = distance.div(volumeRadius);
      const clock2 = uniform6(new T11.Vector4());
      const hit2 = uniform6(new T11.Vector4(tailScale, glow, +ground, 0));
      const sign = impact ? vec34(1, 1, -1) : vec34(-1, 1, 1);
      const wall = span.mul(far.mul(impact && last ? 0.155 : 1.56).add(1));
      const mat = cast.material(
        impact ? "Starfall | blast plume" : "Starfall | plasma",
        gas(
          cam.mul(sign),
          positionLocal.sub(cam).mul(sign),
          wall,
          screenCoordinate3,
          clock2,
          hit2,
          grain,
          sampler5(grain)
        )
      );
      mat.side = T11.BackSide;
      mat.depthTest = false;
      const mesh = cast.mesh(impact ? flare : slip, mat, 46);
      mesh.scale.setScalar(volumeRadius);
      mesh.frustumCulled = true;
      if (impact) mesh.position.copy(target);
      else mesh.quaternion.copy(face);
      return { mesh, clock: clock2 };
    };
    const index = path.number - 1, last = index === 14, seed = index * 0.357;
    const { axis: axis2, radius: r, hit, start, duration } = path;
    const target = hit.point, ground = hit.surface === "ground";
    const end2 = hit.at;
    const bed = target.clone().setY(0);
    const face = orient(axis2), frame = uniform6(new T11.Vector4()), roll = uniform6(new T11.Vector4()), axisNode = uniform6(axis2);
    const rock = cast.material(
      "Starfall | BolideV5",
      crust(rgb, normalWorld2, relief, dir2, positionGeometry6, localDir, axisNode, frame, heatNode),
      "solid"
    );
    rock.map = base;
    const body = cast.mesh(stone.geometry, rock);
    body.frustumCulled = true;
    const mantleMat = cast.material(
      "Starfall | bow shock",
      wind(windUV, normalWorld2, dir2, closest.mul(5).saturate(), roll, glowNode, jet, sampler5(jet)),
      "add"
    );
    mantleMat.positionNode = airSkin(geom, roll, tailNode, jet, sampler5(jet));
    const jetShell = cast.mesh(airGeometry, mantleMat, 47);
    jetShell.quaternion.copy(face);
    jetShell.frustumCulled = true;
    const distance = cast.eye.mul(positionWorld4.sub(cameraPosition7).length()).div(positionView4.z.negate().max(1e-3));
    const far = distance.sub(casterZ).sub(1.45).div(6.5).saturate();
    const tail = volume(false), plume = volume(true);
    const center = v3(), rollQuat = new T11.Quaternion(), z2 = v3(0, 0, 1);
    cast.layers.push(({ t }) => {
      const since = t - end2, active = t >= start && t < end2;
      const time = clamp((Math.min(t, end2) - start) / duration) * duration;
      body.visible = active;
      jetShell.visible = t >= start && since < 0.48;
      tail.mesh.visible = t >= start && since < 0.37;
      plume.mesh.visible = since >= 0 && since < 1.68;
      if (t < start || since > 1.74) return;
      locate(path, Math.min(t, end2), center);
      const appear = 0.015 + 0.985 * smooth(0, 0.19, time);
      if (active) {
        lights.add(
          lamp.copy(center).addScaledVector(axis2, -1.37 * r),
          ice,
          appear * (12 + 21 * (time / duration) ** 2) * r * heat,
          6 * r + 3
        );
        const spin = (index % 2 === 0 ? 1 : -1) * (88 + 13 * (index % 5));
        const angle = 308 + (index - 14) * 137.51 + (time - duration) * spin;
        body.quaternion.copy(face).multiply(rollQuat.setFromAxisAngle(z2, -angle * deg));
        body.position.copy(center);
        body.scale.setScalar(r * appear);
        frame.value.set(time, seed, appear, -1);
      }
      jetShell.position.copy(center);
      jetShell.scale.setScalar(r * appear);
      tail.mesh.position.copy(center);
      if (active) {
        roll.value.copy(frame.value);
        tail.clock.value.copy(frame.value);
      } else {
        roll.value.set(time + since * 0.29, seed, Math.exp(-6.1 * since), since);
        tail.clock.value.set(time + since * 0.48, seed, Math.exp(-10 * since), -2);
        plume.clock.value.set(since, seed, 1, +last);
        if (since < 1.35) {
          const power = (last ? 74 : 28) * Math.exp(-4.16 * since) + (ground ? (last ? 117 : 32) * Math.exp(-10.2 * since) : 0);
          lights.add(
            lamp.copy(target).addScaledVector(up, 0.7 * r),
            ice,
            power,
            6 * r + 3,
            ground ? 1 + since : 0
          );
        }
        if (since < 1.25) chips2.burst(target, r, since + 1 / 120, seed, ground, last);
        if (ground) chips2.bed(bed, r * craterSize, since, seed);
      }
      if (since < 1.61) chips2.trail(center, axis2, face, r, time, duration, seed, Math.max(0, since));
    });
  }
  const end = paths[14].hit;
  cast.layers.push((f) => {
    chips2.flush();
    hitFx(f.t);
    const { RightHand, LeftHand } = f.bones;
    if (RightHand && LeftHand) {
      lamp.lerpVectors(RightHand, LeftHand, 0.5).addScaledVector(f.forward, 0.11).addScaledVector(up, 0.28);
      lights.add(lamp, wash, 3.8 * clamp(f.t * 4) * clamp((1.64 - f.t) * 2), 5);
    }
    lights.shade(true);
    haze();
    const since = f.t - end.at;
    const age = since < 0 ? since : since + 1 / 60;
    opticsPass(f, end.point, 0, 0, 0, 1, 0, end.point, age, 20, 0.043, 0.45, 0.19, 0.27);
  });
}

// gallery:index.ts
var parameters = [
  {
    id: "meteorHeat",
    label: "Meteor heat",
    min: 0.25,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.91
  },
  {
    id: "wakeLength",
    label: "Plasma tail length",
    min: 0.5,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.91
  },
  {
    id: "wakeGlow",
    label: "Plasma glow",
    min: 0.2,
    max: 1.9,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.91
  },
  {
    id: "plumeSize",
    label: "Impact plume radius",
    min: 0.65,
    max: 1.45,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.57
  },
  {
    id: "ejectaSpeed",
    label: "Debris launch speed",
    min: 0.5,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.57
  },
  {
    id: "craterSize",
    label: "Crater radius",
    min: 0.75,
    max: 1.35,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.57
  },
  {
    id: "ashDensity",
    label: "Suspended ash density",
    min: 0,
    max: 1.65,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 5.57
  },
  ...castControls
];
async function create(h) {
  const cast = new Cast(h);
  try {
    const r = await fetch4(assetUrl("frontier/") + h.id + ".json");
    if (!r.ok) throw Error("Missing source take " + h.id);
    const take = await r.json();
    cast.offset = Number(take.offset ?? take.Offset ?? 0);
    if (!Number.isFinite(cast.offset)) throw Error("Invalid source time offset");
    await starfall(cast, take);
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
