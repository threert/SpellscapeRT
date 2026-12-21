// ThreeRT VFX · Thunder Strike · https://vfx.threert.dev/thunder-strike
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:index.ts
import { PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "thunder/" + name;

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
import * as T4 from "three/webgpu";

// gallery:stage/track.ts
import { fetchAsset, binary } from "../../src/fx/media.ts";

// gallery:stage/arena/ground.ts
import * as T from "three/webgpu";
function fitImpact(samples, x, z2, half = 10) {
  const side = half * 2 + 1;
  const y = new Float32Array(side * side);
  const originX = Math.floor(x) - half, originZ = Math.floor(z2) - half;
  const rows = [];
  for (let i = 0; i < samples.length; i += 3) {
    const a = samples[i] - originX, b = -samples[i + 2] - originZ;
    if (a < 1 || b < 1 || a >= side - 2 || b >= side - 2 || samples[i + 1] > 0.05) continue;
    const u = a - Math.floor(a), v = b - Math.floor(b);
    const k = Math.floor(b) * side + Math.floor(a);
    const lower = u + v <= 1;
    const xs = lower ? [k, k + 1, k + side] : [k + side + 1, k + 1, k + side];
    const weights = lower ? [1 - u - v, u, v] : [u + v - 1, 1 - v, 1 - u];
    rows.push({ xs, weights, height: samples[i + 1] - 0.035 });
  }
  for (let step = 0; step < 48; step++) {
    for (const {
      xs: [a, b, c],
      weights: [u, v, w],
      height
    } of rows) {
      const residual = (height - y[a] * u - y[b] * v - y[c] * w) * 0.65;
      y[a] = Math.min(0, y[a] + u * residual);
      y[b] = Math.min(0, y[b] + v * residual);
      y[c] = Math.min(0, y[c] + w * residual);
    }
  }
  return { y, side, originX, originZ };
}
function excavated(original, scar, point) {
  const samples = scar.attributes.position.array;
  const { y, side, originX, originZ } = fitImpact(samples, point[0], -point[2]);
  original.computeBoundingBox();
  const { min, max } = original.boundingBox;
  const positions = [], uv3 = [], triangles = [];
  const n = side + 2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i === 0 ? min.x : i === n - 1 ? max.x : originX + i - 1;
      const z2 = j === 0 ? min.z : j === n - 1 ? max.z : originZ + j - 1;
      const h = i > 0 && j > 0 && i < n - 1 && j < n - 1 ? y[(j - 1) * side + i - 1] : 0;
      positions.push(x, h, -z2);
      uv3.push((x - min.x) / (max.x - min.x), (z2 - min.z) / (max.z - min.z));
      if (i < n - 1 && j < n - 1) {
        const k = j * n + i;
        triangles.push(k, k + 1, k + n, k + n + 1, k + n, k + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv3, 2));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}

// gallery:lightning.ts
import * as T3 from "three/webgpu";
import { attribute as attribute2, sampler, texture, uniform, uv as uv2, wgslFn } from "three/tsl";

// gallery:stage/arena/format.ts
var tileCount = 4;
function unpackRibbons(bytes, [start, count], position, uv3, energy, index, half) {
  const data = new DataView(bytes, start, count * 32);
  let length = 0;
  for (let i = 0; i < count; i++) {
    const offset = 32 * i, j = i * 2;
    for (let c = 0; c < 6; c++) position[i * 6 + c] = data.getFloat32(offset + c * 4, true);
    const x = half(data.getUint16(offset + 24, true));
    const r = half(data.getUint16(offset + 26, true));
    const a = half(data.getUint16(offset + 28, true));
    const kind = data.getUint8(offset + 30);
    for (let k = 0; k < 2; k++) {
      uv3[(j + k) * 2] = x;
      uv3[(j + k) * 2 + 1] = k ? 1 : -1;
      energy[(j + k) * 3] = r;
      energy[(j + k) * 3 + 1] = kind;
      energy[(j + k) * 3 + 2] = a;
    }
    if (data.getUint8(offset + 31)) {
      index[length++] = j;
      index[length++] = j + 1;
      index[length++] = j + 3;
      index[length++] = j;
      index[length++] = j + 3;
      index[length++] = j + 2;
    }
  }
  return length;
}

// gallery:stage/vfx/bolt-materials.ts
import * as T2 from "three/webgpu";
import { attribute, cameraPosition, uv } from "three/tsl";

// gallery:runtime.js
import { wgslFn as pe } from "three/tsl";
import { Matrix4 as rt, Vector3 as nt } from "three/webgpu";
import * as z from "three/webgpu";
import { attribute as mt, uv as yt, vec4 as ht } from "three/tsl";
import * as M from "three/webgpu";
import { attribute as pt, positionLocal as ze, wgslFn as xe } from "three/tsl";
import { cameraProjectionMatrix as st, cameraWorldMatrix as at, wgslFn as ct } from "three/tsl";
import { Group as Mt } from "three/webgpu";
import { BufferGeometry as xt, DynamicDrawUsage as wt } from "three/webgpu";
import { Group as Ke, Matrix4 as kt, Vector3 as Ie, Quaternion as Et } from "three/webgpu";
import * as ee from "three/webgpu";
var Je = pe(`
fn arc(q:vec2f, energy:vec3f, clock:f32, gain:f32, tint:vec3f) -> vec3f {
  let x = q.x;
  let y = q.y;
  let r = abs(y);
  let aa = clamp(.51*fwidth(y),.012,.65);
  let fringe = (1.-r)*(1.-r);
  let pulse = floor(clock*21.);
  let variation = arcTooth(x*3.21+pulse*3.7);
  let heat = .76+variation*.38;
  let core = vec3f(3.162,3.456,4.);
  let ice = vec3f(.1722,.6555,2.214);
  let edge = vec3f(.112,.1392,.869);
  var rgb = vec3f(0.);
  if (energy.y<.5) {
    let main = arcWire(y,.14*heat,max(.04,aa));
    let halo = exp2(-r*r*43.)*heat;
    let spread = exp2(-r*r*5.5)*fringe;
    rgb = core*(main*energy.x*.91) + (ice*(.58*halo+.42*spread)+edge*spread*.48)*gain;
  } else if (energy.y<1.5) {
    let fiber = arcTooth(x*8.9+pulse);
    let main = arcWire(y,.14*(.45+.16*variation+.085*fiber),max(.0276,aa));
    let sheath = exp2(-r*r*77.)*(.83+.28*fiber);
    let scatter = exp2(-r*r*7.2)*(1.-r);
    rgb = core*(main*energy.x) + (ice*(.83*sheath+.22*scatter)+edge*.78*scatter)*gain;
  } else {
    let n = arcTooth(x*.9+7.2*y);
    let threads = arcTooth((x+clock*60.)*.44+y*9.);
    let main = arcWire(y,.26*(1.+.22*(2.*n-1.)),max(.032,aa));
    let fog = exp2(-r*r*(4.1+1.6*n))*fringe;
    let body = exp2(-r*r*18.)*(1.-r);
    rgb = core*(main*energy.x*mix(1.,threads,.6)) + (ice*.48*body+edge*.87*fog)*((.76+.32*threads)*gain);
  }
  return rgb*energy.z*tint;
}
fn arcTooth(x:f32) -> f32 {
  let k = floor(x);
  return mix(fract(sin(k*127.1)*43758.545),fract(sin((k+1.)*127.1)*43758.545),fract(x));
}
fn arcWire(y:f32,radius:f32,pixel:f32) -> f32 {
  return saturate((min(y+pixel,radius)-max(y-pixel,-radius))/(2.*pixel));
}`);
var Ye = pe(`
fn targetMark(p:vec2f, t:f32, focus:f32, alpha:f32, tint:vec3f) -> vec3f {
  let r = length(p);
  let a = atan2(p.y,p.x)*.15915494+.5;
  let q = abs(p);
  let aa = clamp(.5*fwidth(r),.001,.08);
  let seg = fract(a*3.+t*.07);
  let outer = markLine(r-.93,.013,aa)*step(seg,.80)+markLine(r-.93,.035,aa)*step(abs(seg-.80),.012);
  let saw = abs(fract(a*28.-t*.15)*2.-1.);
  let teeth = markLine(r-.8-.055*saw,.01,aa)*step(fract(a*4.-t*.05),.78);
  let inner = markLine(r-.5,.008,aa)*step(fract(a*20.-t*.35),.55);
  let diamond = markLine(q.x+q.y-.13,.011,aa);
  let crosshair = markLine(min(q.x,q.y),.007,aa)*step(.20,r)*step(r,.40);
  let chevron = markLine(max(q.x,q.y)-.64+min(q.x,q.y),.01,aa)*step(min(q.x,q.y),.07)*step(.55,max(q.x,q.y));
  let spin = pow(saturate(sin((a*3.-t*.9)*6.283185)*.5+.5),14.);
  let strokes = saturate(outer*(1.+spin)+teeth*.85+inner*.7+diamond+crosshair*.8+chevron*.9);
  let fill = .11*(1.-smoothstep(.96,1.,r))*(.35+.65*r*r);
  let line = strokes*(.85+.15*sin(t*5.));
  return (vec3f(.35,.8,2.4)*(line+fill)*(1.+1.8*focus)+vec3f(2.2,2.6,3.2)*(line*focus*.8+spin*outer))*alpha*tint;
}
fn markLine(d:f32, r:f32, a:f32) -> f32 {
  return 1.-smoothstep(max(0.,r-a),r+a,abs(d));
}`);
var et = pe(`
fn groundMark(q:vec2f, seed:vec2f, age:f32, clock:f32, tint:vec3f) -> vec4f {
  let heat = saturate(1.-age/5.6);
  let white = saturate(1.-age/.25);
  let flicker = fract(sin(dot(floor(vec2f(q.x*61.,seed.y*23.+clock*8.)),vec2f(31.15,157.18)))*13453.73);
  let along = q.x;
  let edge = abs(q.y);
  let head = step(along,age/.12+.02);
  let heart = (1.-smoothstep(.08,.42,edge))*head;
  let fire = vec3f(2.6,.62,.08);
  var glow = fire*heart*heat*saturate((heat-along*.6)*3.)*(.30+1.2*smoothstep(.4,.8,flicker));
  let pulse = 1.-smoothstep(.024,.115,abs(fract(along*.69-age*1.41+seed.y*.08)-.5));
  glow += vec3f(.30,.90,2.6)*pulse*heat*heart*smoothstep(.16,.88,along)*.74;
  glow += vec3f(3.,3.3,3.8)*heart*white*(1.-along*.5);
  var alpha = head*(1.-smoothstep(.32,.9,edge))*.8;
  if (seed.x>.5) {
    let d = q*2.-1.;
    let r = length(d)+sin(d.x*29.+sin(d.y*37.))*.04;
    let s = 1.-smoothstep(0.,.42,r);
    glow = s*(fire*heat*heat*(.72+.28*sin(clock*17.))+vec3f(3.,3.3,3.8)*white);
    alpha = .95*(1.-smoothstep(.34,.52,r));
  }
  return vec4f(glow*tint+vec3f(.008,.008,.012)*alpha,alpha);
}`);
var Nt = pe(`
fn silkCut(q:vec2f, e:vec3f, p:vec3f, tint:vec3f) -> vec3f {
  let u=q.x;
  let y=q.y;
  let w=max(.006,min(.18,.6*fwidth(y)));
  let k=e.z;
  let flutter=.033*sin(19.*u+2.*k)+.019*cos(44.*u-5.*k);
  let ridge=y-.33+flutter;
  let rim=1.-smoothstep(.016,.042+w,abs(ridge));
  let shell=exp2(-13.*ridge*ridge);
  let wake=pow(max(0.,1.-abs(y+.07)),1.36);
  let strands=.38+.62*pow(.5+.5*sin(17.*y-12.*u+2.4*k+flutter*19.),3.);
  let streak=1.-smoothstep(.001,.017+w,abs(y+.17+.46*cos(6.*u-1.2*k)));
  let threads=pow(.5+.5*sin(y*77.+31.*u+6.*cos(9.*u)+k*7.),12.);
  let cyan=vec3f(.063,.58,1.6);
  let violet=vec3f(.27,.044,1.2);
  let white=vec3f(1.7,2.62,3.1);
  var color=white*(rim*.94+streak*.34)+cyan*(shell*.76+streak*.53)
    +mix(violet,cyan,u)*(strands+threads*.25)*wake*.95+violet*exp2(-7.*(y+.5)*(y+.5))*.2;
  if(e.y>.5) {
    let line=1.-smoothstep(.013,.11+w,abs(y));
    color=(white*(line*.61)+mix(violet,cyan,u)*exp2(-y*y*5.)*.88);
  }
  if(e.y>1.5) {
    color=(white*rim*.83+mix(violet,cyan,u)*(.48*shell+.54*wake*strands))*(.32+u);
  }
  if(e.y>2.5) {
    color=(vec3f(1.8,1.2,2.7)*exp2(-17.*y*y)+vec3f(.54,.23,1.8)*exp2(-3.*y*y));
  }
  let taper=pow(max(0.,sin(clamp(u,0.,1.)*3.141593)),.5);
  return color*(e.x*taper*smoothstep(0.,.095,p.y))*tint;
}`);
var Pe = Object.freeze([0, 0, 0]);
var dt = ct(`
fn particleView(world:vec3f,camera:mat4x4f,projection:mat4x4f)->vec3f{
  let line=camera[3].xyz-world;
  if(projection[3].w!=0.||dot(line,line)<1e-24){return normalize(camera[2].xyz);}
  return normalize(line);
}`);
var ft = xe(`
fn vfxStripEdge(p:vec3f,span:vec4f,view:vec3f)->vec3f {
  let d=span.xyz;
  var side=cross(d,view);
  if(dot(side,side)<1e-10){
    side=cross(d,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(d.y)>.95));
  }
  return p+side*(span.w*inverseSqrt(max(1e-16,dot(side,side))));
}`);
var ut = new M.Vector3();
var ar = xe(`
fn vfxSilk(q:vec2f,tint:vec4f)->vec3f {
  let u=q.x;
  let y=2.*q.y-1.;
  let w=clamp(.6*fwidth(y),.006,.18);
  let phase=1.-u;
  let flutter=.033*sin(19.*u+2.*phase)+.019*cos(44.*u-5.*phase);
  let ridge=y-.33+flutter;
  let rim=1.-smoothstep(.016,.042+w,abs(ridge));
  let shell=exp2(-13.*ridge*ridge);
  let wake=pow(max(0.,1.-abs(y+.07)),1.36);
  let strands=.38+.62*pow(.5+.5*sin(17.*y-12.*u+2.4*phase+flutter*19.),3.);
  let hue=mix(vec3f(.27,.044,1.2),vec3f(.063,.58,1.6),u);
  let glow=vec3f(1.7,2.62,3.1)*rim*.83+hue*(.48*shell+.54*wake*strands);
  let taper=sqrt(max(0.,sin(clamp(u,0.,1.)*3.141593)));
  return glow*(.32+u)*taper*tint.rgb*tint.a;
}`);
var cr = xe(`
fn vfxBeamNormal(span:vec4f,basis:mat4x4f)->vec3f {
  return select(basis[2].xyz,span.xyz,span.w==0.);
}`);
var dr = 1 << 27;
var ve = Object.freeze({ time: 0, delta: 0, seed: 0 });

// gallery:stage/vfx/bolt-materials.ts
function layer(name, node, additive, tint) {
  const m = new T2.MeshBasicNodeMaterial();
  m.name = name;
  m.transparent = true;
  m.depthWrite = false;
  m.forceSinglePass = true;
  m.side = T2.DoubleSide;
  m.blending = additive ? T2.AdditiveBlending : T2.NormalBlending;
  m.colorNode = node;
  m.color.setHex(tint);
  return m;
}
function boltMaterial(clock, gain, lightColor) {
  const energy = attribute("energy", "vec3");
  const cameraTint = lightColor.mul(
    cameraPosition.y.lessThan(0).select(energy.y.lessThan(1.5).select(0.1, 0), 1)
  );
  const direct = Je(uv(), energy, clock, gain, cameraTint);
  const material = layer("ThunderBolts", direct, true, 7510783);
  material.color.multiplyScalar(2.5);
  return material;
}

// gallery:lightning.ts
var atlas = wgslFn(`
fn particleColor(q:vec2f, low:vec4f, high:vec4f, settings:vec4f,
  masks:vec3f, scroll:vec4f, clock:f32, image:texture_2d<f32>, rep:sampler) -> vec4f {
  let size = ${tileCount}.;
  // Tile IDs are integers at each vertex, but perspective interpolation
  // can yield e.g. 7.9999995. Wrap and row selection must see the same cell.
  let index = round(settings.z);
  let tile = vec2f(index%size,floor(index/size));
  let base = clamp(q,vec2f(.003),vec2f(.997));
  let coords = (tile+fract(base+scroll.xy*clock))/size;
  let v = select(pow(max(textureSampleLevel(image,rep,coords,0.).r,0.),settings.w),1.,index<0.);
  let t = smoothstep(settings.x,max(settings.x+.001,settings.y),v);
  var alpha = saturate(v*low.a);
  if(masks.x>=0.) {
    let maskTile = vec2f(round(masks.x)%size,floor(round(masks.x)/size));
    alpha *= textureSampleLevel(image,rep,(maskTile+base)/size,0.).r;
  }
  if(masks.y>=0.) {
    let dissolveTile = vec2f(round(masks.y)%size,floor(round(masks.y)/size));
    let d = textureSampleLevel(image,rep,(dissolveTile+fract(base+scroll.zw*clock))/size,0.).r;
    let cutoff = mix(-masks.z,1.+masks.z,1.-high.a);
    alpha *= smoothstep(cutoff-masks.z,cutoff+masks.z,d);
  } else { alpha *= high.a; }
  return vec4f(mix(low.rgb,high.rgb,t),alpha);
}`);
function dynamic(geo, name, n, dim) {
  const a = new T3.BufferAttribute(new Float32Array(n * dim), dim);
  a.setUsage(T3.DynamicDrawUsage);
  geo.setAttribute(name, a);
  return a.array;
}
function indices(geo, n) {
  const a = new T3.BufferAttribute(new Uint32Array(n), 1);
  a.setUsage(T3.DynamicDrawUsage);
  geo.setIndex(a);
  return a.array;
}
function updateGeometry(geo, count) {
  for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
  geo.index.needsUpdate = true;
  geo.setDrawRange(0, count);
}
function lightning(assets, state, params) {
  const guideScale = (params.indicatorRadius ?? 4.5) / 4.5;
  const width = params.boltWidth ?? 1;
  const branches = params.branchIntensity ?? 1;
  const halo = params.coronaIntensity ?? 1;
  const sparks = params.sparkIntensity ?? 1;
  const dust = params.dustDensity ?? 1;
  const cooling = (5.6 - 0.25) / ((params.scarLife ?? 5.6) - 0.25);
  const { take, data, geometry, floats } = assets;
  const group = new T3.Group();
  group.name = "Thunder";
  const materials = /* @__PURE__ */ new Set();
  const buffers = /* @__PURE__ */ new Set();
  const clock = uniform(0), gain = uniform(0), focus = uniform(0), age = uniform(0), alpha = uniform(1);
  function add(g, m, order) {
    materials.add(m);
    const mesh = new T3.Mesh(g, m);
    mesh.name = m.name;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }
  const ribbons = new T3.BufferGeometry();
  buffers.add(ribbons);
  const n = Math.max(...take.frames.map((f) => f.bolt?.[1] ?? 0)) * 2;
  const pos = dynamic(ribbons, "position", n, 3), uvs = dynamic(ribbons, "uv", n, 2);
  const strength = dynamic(ribbons, "energy", n, 3), index = indices(ribbons, n * 3);
  const material = boltMaterial(clock, gain, state.lightColor);
  const bolts = add(ribbons, material, 10);
  const decals = take.decals.map(geometry);
  const guide = add(
    decals[0],
    layer("Indicator", Ye(uv2(), state.time, focus, alpha, state.lightColor), true, 7838207),
    1
  );
  guide.userData.threeRTComposite = true;
  guide.scale.set(guideScale, 1, guideScale);
  const char = layer(
    "Scar",
    et(uv2(), attribute2("scarData", "vec2"), age, state.time, state.lightColor),
    false,
    16739616
  );
  char.blending = T3.CustomBlending;
  char.blendSrc = T3.OneFactor;
  char.blendDst = T3.OneMinusSrcAlphaFactor;
  char.polygonOffset = true;
  char.polygonOffsetFactor = -1;
  char.polygonOffsetUnits = -1;
  const print = add(decals[1], char, 5);
  print.userData.threeRTComposite = true;
  const styles = take.styles.map((style) => {
    if (!style) return style;
    if (style.name.includes("Spark")) return { ...style, intensity: style.intensity * sparks };
    if (/_(Dust|Smoke)$/.test(style.name)) return { ...style, boost: style.boost * dust };
    return style;
  });
  function batch(additive, depth) {
    const rows = take.frames.map(
      (frame) => frame.sprites.filter((p) => {
        const style = take.styles[p.material];
        return style.blend === 1 === additive && style.depth !== 8 === depth;
      })
    );
    const capacity = Math.max(...rows.map((row) => row.reduce((sum, p) => sum + p.attributes[1] / 9, 0)));
    const count = Math.max(...rows.map((row) => row.reduce((sum, p) => sum + p.index[1], 0)));
    const geo = new T3.BufferGeometry();
    buffers.add(geo);
    const positions = dynamic(geo, "position", capacity, 3);
    const uv0 = dynamic(geo, "uv", capacity, 2);
    const hi = dynamic(geo, "high", capacity, 4), lo = dynamic(geo, "low", capacity, 4);
    const prop = dynamic(geo, "parameters", capacity, 4);
    const channels = dynamic(geo, "masks", capacity, 3), scroll = dynamic(geo, "scroll", capacity, 4);
    const id = indices(geo, count);
    const map = texture(assets.maps.particles);
    const m = layer(
      "ParticleAtlas",
      atlas(
        uv2(),
        attribute2("low", "vec4"),
        attribute2("high", "vec4"),
        attribute2("parameters", "vec4"),
        attribute2("masks", "vec3"),
        attribute2("scroll", "vec4"),
        state.time,
        map,
        sampler(map)
      ),
      additive,
      16760459
    );
    m.depthTest = depth;
    const mesh = add(geo, m, depth ? additive ? 6 : 4 : 12);
    if (!(depth && additive)) mesh.userData.threeRTComposite = true;
    return (frame, black) => {
      let vertex = 0, triangles = 0;
      for (const p of rows[frame]) {
        const style = styles[p.material];
        if (black && !style.name.startsWith("Thunder_")) continue;
        const a = floats(p.attributes), idx = new Uint16Array(data, ...p.index);
        for (let j = 0; j < idx.length; j++) id[triangles++] = vertex + idx[j];
        for (let i = 0; i < a.length; i += 9, vertex++) {
          const v = vertex * 4;
          positions[vertex * 3] = a[i];
          positions[vertex * 3 + 1] = a[i + 1];
          positions[vertex * 3 + 2] = a[i + 2];
          uv0[vertex * 2] = a[i + 3];
          uv0[vertex * 2 + 1] = a[i + 4];
          for (let ch = 0; ch < 3; ch++) {
            hi[v + ch] = style.bright[ch] * style.intensity * a[i + 5 + ch];
            lo[v + ch] = style.dark[ch] * style.intensity * a[i + 5 + ch];
          }
          hi[v + 3] = a[i + 8] * style.alpha;
          lo[v + 3] = style.boost;
          channels[vertex * 3] = style.mask;
          channels[vertex * 3 + 1] = style.dissolve;
          channels[vertex * 3 + 2] = style.softness;
          scroll[v] = style.scroll[0];
          scroll[v + 1] = style.scroll[1];
          scroll[v + 2] = style.drift[0];
          scroll[v + 3] = style.drift[1];
          prop[v] = style.low;
          prop[v + 1] = style.high;
          prop[v + 2] = style.tile;
          prop[v + 3] = style.power;
        }
      }
      mesh.visible = triangles > 0;
      if (mesh.visible) updateGeometry(geo, triangles);
    };
  }
  const batches = [batch(false, true), batch(true, true), batch(true, false)];
  return {
    group,
    update(f, i) {
      guide.visible = f.indicator >= 0 && f.fade > 0 && !f.black;
      if (guide.visible) {
        guide.geometry = decals[f.indicator];
        guide.position.set(f.point[0] * (1 - guideScale), 0, f.point[2] * (1 - guideScale));
      }
      print.visible = f.scar >= 0 && !f.black;
      if (print.visible) print.geometry = decals[f.scar];
      focus.value = f.tight;
      alpha.value = f.fade;
      age.value = f.age <= 0.25 || cooling === 1 ? f.age : 0.25 + (f.age - 0.25) * cooling;
      clock.value = f.clock;
      gain.value = f.glow * halo;
      bolts.visible = !!f.bolt;
      if (f.bolt) {
        const count = unpackRibbons(data, f.bolt, pos, uvs, strength, index, T3.DataUtils.fromHalfFloat);
        if (width !== 1 || branches !== 1)
          for (let j = 0; j < f.bolt[1] * 6; j += 6) {
            if (width !== 1)
              for (let axis = 0; axis < 3; axis++) {
                const a = j + axis, b = a + 3;
                const delta = (pos[b] - pos[a]) * ((width - 1) * 0.5);
                pos[a] -= delta;
                pos[b] += delta;
              }
            if (strength[j + 1] > 0.5) {
              strength[j + 2] *= branches;
              strength[j + 5] *= branches;
            }
          }
        updateGeometry(ribbons, count);
      }
      for (const draw of batches) draw(i, f.black);
    },
    dispose() {
      group.removeFromParent();
      for (const geometry2 of buffers) geometry2.dispose();
      for (const material2 of materials) material2.dispose();
    }
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "indicatorRadius",
    label: "Target ring radius",
    min: 2,
    max: 7,
    step: 0.1,
    value: 4.5,
    unit: "m",
    previewAt: 0.63
  },
  {
    id: "boltWidth",
    label: "Bolt width",
    min: 0.4,
    max: 2.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2
  },
  {
    id: "branchIntensity",
    label: "Branch brightness",
    min: 0,
    max: 2.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2
  },
  {
    id: "coronaIntensity",
    label: "Blue corona",
    min: 0,
    max: 2.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2
  },
  {
    id: "sparkIntensity",
    label: "Spark brightness",
    min: 0,
    max: 3,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 2.21
  },
  {
    id: "dustDensity",
    label: "Dust density",
    min: 0,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.5
  },
  {
    id: "scarLife",
    label: "Crater cooling time",
    min: 1,
    max: 10,
    step: 0.1,
    value: 5.6,
    unit: "s",
    previewAt: 4
  },
  ...castControls
];
async function create(h) {
  const [take, data, particles] = await Promise.all([
    fetchAsset(assetUrl("fx/thunder/storm.json")).then((r) => r.json()),
    binary(assetUrl("fx/thunder/storm.pack")),
    new PackLoader().loadAsync(assetUrl("fx/thunder/particles.png"))
  ]);
  particles.wrapS = particles.wrapT = T4.RepeatWrapping;
  const floats = ([o, n]) => new Float32Array(data, o, n);
  const decals = /* @__PURE__ */ new Set();
  function geometry(g) {
    const geo = new T4.BufferGeometry();
    geo.setAttribute("position", new T4.BufferAttribute(floats(g.position), 3));
    if (g.uv) geo.setAttribute("uv", new T4.BufferAttribute(floats(g.uv), 2));
    if (g.uv1) geo.setAttribute("scarData", new T4.BufferAttribute(floats(g.uv1), 2));
    geo.setIndex(new T4.BufferAttribute(new Uint32Array(data, ...g.index), 1));
    decals.add(geo);
    return geo;
  }
  const { state } = h;
  const previous = {
    lamps: state.lamps.value.clone(),
    colors: state.colors.value.clone(),
    target: state.target.value.clone(),
    charge: state.charge.value,
    black: h.root.userData.black
  };
  let flashing = false, priorBloom;
  function endFlash() {
    if (flashing && h.root.userData.bloom === 0.028) {
      if (priorBloom === void 0) delete h.root.userData.bloom;
      else h.root.userData.bloom = priorBloom;
    }
    flashing = false;
  }
  const fx = lightning({ take, data, floats, geometry, maps: { particles } }, state, h.params);
  h.root.add(fx.group);
  fx.group.traverse((g) => g.layers.enable(6));
  const ordered = take.frames.map((f) => f.lights.toSorted((a, b) => b.intensity - a.intensity).slice(0, 4));
  const frames = take.frames;
  const ground = h.scene.children.find((o) => o instanceof T4.Mesh && o.material.name === "ArenaFloor");
  const flat = ground?.geometry;
  const final = frames.findLast((r) => r.scar >= 0);
  const hollow = flat && excavated(flat, geometry(take.decals[final.scar]), final.point);
  return {
    draw({ t }) {
      let a = 0, b = frames.length - 1;
      while (b - a > 1) {
        const m = a + b >>> 1;
        if (frames[m].time <= t) a = m;
        else b = m;
      }
      const i = Math.abs(t - frames[a].time) <= Math.abs(t - frames[b].time) ? a : b;
      const fr = frames[i];
      state.lamps.value.elements.fill(0);
      state.colors.value.elements.fill(0);
      for (const [j, l] of ordered[i].entries()) {
        for (let k = 0; k < 3; k++) {
          state.lamps.value.elements[4 * j + k] = l.pos[k];
          state.colors.value.elements[4 * j + k] = l.intensity * l.color[k];
        }
        state.lamps.value.elements[4 * j + 3] = 1 / (l.range * l.range);
      }
      state.target.value.fromArray(fr.point);
      state.charge.value = fr.bolt ? fr.glow : 0;
      h.root.userData.black = fr.black;
      if (fr.black) {
        if (!flashing) priorBloom = h.root.userData.bloom;
        h.root.userData.bloom = 0.028;
        flashing = true;
      } else endFlash();
      if (ground && flat && hollow) ground.geometry = fr.scar >= 0 ? hollow : flat;
      fx.update(fr, i);
    },
    dispose() {
      for (const g of decals) g.dispose();
      fx.dispose();
      particles.dispose();
      if (ground && flat && ground.geometry === hollow) ground.geometry = flat;
      hollow?.dispose();
      state.lamps.value.copy(previous.lamps);
      state.colors.value.copy(previous.colors);
      state.target.value.copy(previous.target);
      state.charge.value = previous.charge;
      endFlash();
      if (previous.black === void 0) delete h.root.userData.black;
      else h.root.userData.black = previous.black;
    }
  };
}
export {
  create,
  parameters
};
