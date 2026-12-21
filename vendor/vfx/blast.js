// ThreeRT VFX · Detonation · https://vfx.threert.dev/detonation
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
import * as T14 from "three/webgpu";

// gallery:core.ts
import { fetchAsset as fetch, PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "blast/" + name;

// gallery:core.ts
import * as T from "three/webgpu";
import { perspectiveDepthToViewZ, cameraNear, cameraFar, viewportDepthTexture } from "three/tsl";
var RAD = Math.PI / 180;
var TAU = Math.PI * 2;
var sat = (x) => Math.min(1, Math.max(0, x));
function smooth(a, b, x) {
  const k = sat((x - a) / (b - a));
  return k * k * (3 - 2 * k);
}
function hermite(a, b, da, db, k) {
  return a + k * (da + k * (3 * (b - a) - 2 * da - db + k * (2 * (a - b) + da + db)));
}
function curve(...pairs) {
  const last = pairs.length - 2;
  const slope = (a) => (pairs[a + 3] - pairs[a + 1]) / (pairs[a + 2] - pairs[a]);
  const tangent = (a) => a === 0 ? slope(0) : a === last ? slope(a - 2) : (slope(a - 2) + slope(a)) * 0.5;
  const keys = [];
  for (let i = 0; i < last; i += 2) {
    const span = pairs[i + 2] - pairs[i];
    keys.push({
      a: pairs[i],
      v: pairs[i + 1],
      b: pairs[i + 2],
      w: pairs[i + 3],
      m: tangent(i) * span,
      n: tangent(i + 2) * span
    });
  }
  return (t) => {
    for (const { a, b, v, w, m, n } of keys) {
      if (t <= b) return hermite(v, w, m, n, sat((t - a) / (b - a)));
    }
    return pairs[last + 1];
  };
}
function random(seed) {
  const ring = new Int32Array(56), max = 2147483647;
  let v = 161803398 - Math.abs(seed), w = 1;
  ring[55] = v;
  for (let i = 1; i < 55; i++) {
    const j = 21 * i % 55;
    ring[j] = w;
    w = v - w;
    if (w < 0) w += max;
    v = ring[j];
  }
  for (let pass = 0; pass < 4; pass++)
    for (let i = 1; i < 56; i++) {
      ring[i] -= ring[1 + (i + 30) % 55];
      if (ring[i] < 0) ring[i] += max;
    }
  let a = 0, b = 21;
  return () => {
    a = a % 55 + 1;
    b = b % 55 + 1;
    let n = ring[a] - ring[b];
    if (n === max) n--;
    if (n < 0) n += max;
    ring[a] = n;
    return n / max;
  };
}
function surface(fragmentNode, side = T.DoubleSide) {
  const m = new T.MeshBasicNodeMaterial();
  m.fragmentNode = fragmentNode;
  m.side = side;
  m.forceSinglePass = true;
  m.transparent = true;
  m.depthWrite = false;
  m.fog = false;
  m.blending = T.CustomBlending;
  m.blendEquation = T.AddEquation;
  m.blendSrc = T.OneFactor;
  m.blendDst = T.OneMinusSrcAlphaFactor;
  return m;
}
function mesh(parent, name, order, geo, mat) {
  const obj = new T.Mesh(geo, mat);
  obj.name = "Explosion / " + name;
  obj.renderOrder = order;
  parent.add(obj);
  return obj;
}
var files = [
  "ExplosionRune",
  "ExplosionScar",
  "GroundScar",
  "ExplosionLine",
  "ExplosionBars",
  "Spark",
  "Glow",
  "Smoke",
  "SkyStar",
  "noise0045",
  "noise0086",
  "noise00159",
  "NoiseCloud",
  "NoiseCell",
  "NoiseRidge",
  "GlowSoft",
  "ShockRing",
  "Flare"
];
async function loadMaps() {
  const loader = new PackLoader();
  const path = assetUrl("fx/blast/tex/");
  const [raw, entries] = await Promise.all([
    fetch(path + "OrbitPressure.bin").then((r) => {
      if (!r.ok) throw new Error("OrbitPressure " + r.status);
      return r.arrayBuffer();
    }),
    Promise.all(
      files.map(async (name) => {
        const map = await loader.loadAsync(path + name + ".png");
        const noise = name.startsWith("noise");
        if (name === "ExplosionBars" || name === "GroundScar" || noise || name.startsWith("Noise"))
          map.wrapS = map.wrapT = T.RepeatWrapping;
        map.name = "Explosion / " + name;
        map.colorSpace = noise ? T.SRGBColorSpace : T.NoColorSpace;
        map.generateMipmaps = !noise;
        map.minFilter = noise ? T.LinearFilter : T.LinearMipmapNearestFilter;
        if (name === "ExplosionScar") {
          map.minFilter = T.LinearMipmapLinearFilter;
          map.anisotropy = 4;
        }
        return [name, map];
      })
    )
  ]);
  if (raw.byteLength !== 96 ** 3) throw new Error("Bad OrbitPressure field");
  const pressure2 = new T.Data3DTexture(new Uint8Array(raw), 96, 96, 96);
  pressure2.name = "Pyroclast / OrbitPressure";
  pressure2.wrapS = pressure2.wrapT = pressure2.wrapR = T.RepeatWrapping;
  pressure2.format = T.RedFormat;
  pressure2.minFilter = pressure2.magFilter = T.LinearFilter;
  pressure2.needsUpdate = true;
  return { ...Object.fromEntries(entries), pressure: pressure2 };
}
var sceneDepth = perspectiveDepthToViewZ(viewportDepthTexture(), cameraNear, cameraFar).negate();
function timeline(h) {
  const first = (phase, def) => h.samples.find((s) => s.marks.phase?.x === phase)?.t ?? def;
  const confirm = first(2, h.release);
  const guide = first(3, confirm + 1.7);
  const fall = first(4, guide + 0.32);
  const land = first(5, fall + 0.26);
  const blast = first(6, land + 0.22);
  const plume = first(7, blast + 0.95);
  const release = h.at(confirm);
  const target = (h.at(guide).marks.point ?? release.marks.point ?? release.aim).clone();
  const yaw = (name, fallback) => {
    const v = h.samples.find((s) => s.marks[name]?.lengthSq() > 0.9)?.marks[name];
    return v ? -Math.atan2(v.x, -v.z) : fallback;
  };
  const rotations = { tower: yaw("tower", 0.721), dome: yaw("dome", 1.035), plume: yaw("plume", -1.462) };
  const startGame = h.samples[0]?.marks.game?.x ?? 0;
  const gameAt = (t) => h.at(t).marks.game?.x ?? startGame + t;
  const gCast = gameAt(confirm), gGuide = gameAt(guide), gFall = gameAt(fall);
  const gLand = gameAt(land), gPlume = gameAt(plume);
  const view = h.at(land).marks.view;
  const strike = h.samples.find(
    (s) => s.marks.phase?.x === 5 && s.t >= land + 0.06 && (view && s.marks.view ? view.distanceToSquared(s.marks.view) > 1e-8 : s.marks.phase.y >= 0.12)
  )?.t ?? land + 0.12;
  const warmFlash = h.at(land + (strike - land) * 0.07 / (0.07 + 0.05)).t;
  const kills = [];
  for (let i = 1; i < h.samples.length; i++) {
    const row = h.samples[i], prev = h.samples[i - 1];
    if (row.t < land || row.t > plume + 0.12) continue;
    for (const key of Object.keys(prev.marks)) {
      if (!key.startsWith("drone") || key in row.marks) continue;
      const pos = prev.marks[key];
      if (pos.distanceToSquared(target) > 32 ** 2) continue;
      const body = key === "drone39" ? 3.464269835 / 2.750041 : 1.35;
      const distance = (row.marks.view ?? row.hero).distanceTo(pos);
      kills.push({
        time: row.t,
        point: pos.clone().sub(target),
        scale: body * Math.min(3, Math.max(1, 0.035 * distance))
      });
    }
  }
  const gStrike = gameAt(strike);
  function clock(f) {
    const t = f.t;
    const mark = f.marks.game;
    const row = mark && h.samples[Math.round(mark.z)];
    const offset = row ? (t - row.t) * mark.y : 0;
    const game = mark ? mark.x + (Math.abs(offset) > 1e-6 ? offset : 0) : startGame + t;
    const age = (start, zero) => t + 1e-6 < start ? t - start : Math.max(0, game - zero);
    return {
      t,
      game,
      cast: age(confirm, gCast),
      guide: age(guide, gGuide),
      fall: age(fall, gFall),
      land: t - land,
      fire: age(land, gLand),
      jet: age(plume, gPlume),
      pit: age(strike, gStrike)
    };
  }
  const art = {
    sealSpan: h.params.sealSpan ?? 1,
    sealSpin: h.params.sealSpin ?? 1,
    fireball: h.params.fireball ?? 1,
    plumeWidth: h.params.plumeWidth ?? 1,
    debrisSize: h.params.debrisSize ?? 1,
    smokeOpacity: h.params.smokeOpacity ?? 1,
    ventHeight: h.params.ventHeight ?? 1
  };
  return { confirm, guide, fall, land, blast, plume, strike, warmFlash, target, rotations, kills, clock, art };
}

// gallery:pressure.ts
import * as T2 from "three/webgpu";
import {
  cameraPosition,
  frontFacing,
  modelWorldMatrixInverse,
  positionLocal,
  positionView,
  screenCoordinate,
  texture,
  texture3D,
  uniform,
  vec4,
  wgslFn
} from "three/tsl";
var common = `
fn furnace(h: f32) -> vec3f {
  let h2 = h*h;
  let h4 = h2*h2;
  return vec3f(.013,.004,.003) + vec3f(1.19,.051,.006)*h2
      + vec3f(1.73,.38,.038)*h4 + vec3f(1.1,1.11,.36)*h4*h4;
}
fn swivel(v: vec2f, a: f32) -> vec2f {
  let c=cos(a); let s=sin(a);
  return vec2f(v.x*c-v.y*s,v.x*s+v.y*c);
}
fn field3(field: texture_3d<f32>, sam: sampler, p: vec3f) -> f32 {
  return textureSampleLevel(field,sam,p,0.).r-.51;
}
`;
var domeProgram = wgslFn(`
fn explosionDome(
  origin: vec3f, local: vec3f, pixel: vec2f, eyeDepth: f32, wallDepth: f32, front: bool, controls: vec3f,
  field: texture_3d<f32>, sam: sampler, convection: texture_2d<f32>, tile: sampler,
  pocketsMap: texture_2d<f32>, curlsMap: texture_2d<f32>
) -> vec4f {
  let eye=origin*vec3f(1.,1.,-1.);
  let delta=local*vec3f(1.,1.,-1.)-eye;
  // The captured dome occludes at its entrance. The updraft below uses
  // opaque depth throughout. For free flight, switch to the exit face
  // once the eye has crossed the shell and clip the interior ray there.
  let distanceOS=length(eye);
  var inside=distanceOS<.94 && eye.y>-.12;
  if (distanceOS>=.94 && distanceOS<1.06 && eye.y>-.13) {
    let a=atan2(eye.z,eye.x+.000001);
    let el=asin(clamp(eye.y/distanceOS,-1.,1.));
    let v=(el+.12)/1.69079633;
    let r=1.+.05*(1.-v*v)*(.5*sin(3.*a+1.)*cos(2.*el)
           +.35*sin(5.*a+2.3)*sin(3.*el+.7)+.3*sin(2.*a+4.));
    inside=distanceOS<r && eye.y>-.12*r;
  }
  if (front==inside || (front && eyeDepth>wallDepth)) {return vec4f(0.);}
  let ray=normalize(delta);
  let wall=wallDepth*length(delta)/max(eyeDepth,1e-4);
  let jitter=fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let t=controls.x;
  let mid = -dot(ray,eye);
  let nearest=eye+ray*mid;
  let b2=dot(nearest,nearest);
  let span=sqrt(max(0.,.92*.92-b2));
  let lo=max(0.,mid-span);
  let hi=select(mid+span,min(wall,mid+span),inside);
  if (hi<=lo || t>=1.3) {return vec4f(0.);}
  let rise=smoothstep(.06,1.18,t);
  let tear=smoothstep(.94,1.28,t);
  let endFade=1.-smoothstep(1.135,1.292,t);
  let centre=sqrt(saturate(1.-b2/.522));
  let x=.51-b2;
  let n=normalize(nearest-ray*sqrt(.5*(x+sqrt(x*x+.0036))));
  let adv=vec2f(atan2(n.z,n.x+.000001)*.63661977,asin(clamp(n.y,-1.,1.))*.805)+vec2f(.057,-.265)*t;
  let cloud=sqrt(textureSampleLevel(convection,tile,adv,0.).r);
  let st=adv*vec2f(1.5,1.41)+vec2f(.094,.16)*(cloud-.5)+vec2f(.034,-.18)*t;
  let pockets=sqrt(textureSampleLevel(pocketsMap,tile,st,0.).rg);
  let curls=sqrt(textureSampleLevel(curlsMap,tile,st*2.+pockets*.128-vec2f(.12,.17)*t,0.).r);
  let facets=(.71*(cloud-.52)+.62*(pockets.x-.44)+.38*(curls-.26))*(1.-smoothstep(.76,.975,n.y));
  let ignition=.145*(1.-smoothstep(.025,.23,t))+.13*saturate(controls.y-1.);
  var light=vec3f(0.);
  var tr=1.;
  for(var j=0; j<28; j++) {
    let u=(f32(j)+jitter)/28.;
    let ds=(hi-lo)*(.51+.98*u)/28.;
    let p=eye+ray*(lo+(hi-lo)*u*(.51+.49*u));
    let q=p-vec3f(0.,.024*rise+.082*tear,0.);
    let rad=length(q);
    let coord=q*.65-vec3f(.023,.235,-.041)*t;
    let a=field3(field,sam,coord+vec3f(.26,.04,.41));
    let b=field3(field,sam,coord*2.09+vec3f(.208*a,.138*t,.118*a));
    let c=field3(field,sam,coord*4.69+vec3f(.123*b,-.153*t,.216*a));
    let d=field3(field,sam,coord*9.12+vec3f(.116*b,-.175*t,.263*c));
    let billow=.67*a+.37*b+.22*c+.11*d;
    let shell=.691-rad+(.125+.16*tear)*billow+.027*facets;
    let holes=tear*(.34+.42*billow+.39*max(0.,q.y))+.05*controls.z;
    let fill=smoothstep(-.048,.043,shell-holes);
    let ash=smoothstep(-.098,.027,shell-.85*holes)*saturate(.45+billow);
    let toe=1.-smoothstep(.026,.185,p.y-.147*billow);
    let skirt=toe*smoothstep(.47,.69,rad)*(1.-smoothstep(.759,.913,rad-.063*billow))
             *saturate(.42+2.42*billow+.67*c)*(1.-smoothstep(.51,1.08,t));
    let mass=fill+.24*ash+.56*skirt;
    let depth=mass*smoothstep(-.043,.009,p.y)*(1.-smoothstep(.859,.919,rad));
    let soot=saturate(.38+.83*a+.57*billow+.26*rise+.27*q.y-.56*facets-.196*centre);
    let roll=saturate(.62+1.23*facets+.73*b+.42*c-.62*soot);
    let ripple=rad-.59+.065*billow+.023*sin(p.y*18.-t*15.);
    let wave=exp2(-49.*ripple*ripple);
    let molten=saturate(.28+.72*roll+.46*shell+.21*centre-.28*soot);
    let hot=saturate(.536+.217*centre+.63*shell+.45*b+.31*c+.19*d+.76*facets
             +ignition-.322*soot-.048*rise-.31*tear-.095*controls.z-.22*skirt)*(.79+.21*smoothstep(0.,.47,centre));
    var gas=furnace(hot)*vec3f(1.41,1.15,.82)+vec3f(.061,.013,.006)*(.52+billow)*soot;
    let live=(1.-.85*tear)*(1.-.36*rise);
    gas+=vec3f(3.14,.42,.021)*molten*molten*(.52+.84*wave)*live;
    gas+=vec3f(2.37,.49,.035)*toe*live*(.19+.81*roll)+vec3f(.237,.064,.008)*skirt;
    gas+=vec3f(3.8,2.21,.51)*smoothstep(.79,1.,hot)*(.37+.63*roll)*live;
    gas*=1.-.54*smoothstep(.48,.92,soot)*smoothstep(.23,.67,q.y);
    let absorb=1.-exp2(-depth*ds*(16.+7.*soot));
    light+=tr*absorb*gas;
    tr*=1.-absorb;
    if(tr<.011){break;}
  }
  // Match the warmer highlight shoulder of the original display transform
  // before the stage grade. Preserve blackbody extinction and dark soot.
  let scatter=(1.-smoothstep(.12,.55,t))*vec3f(.14,.082,.04);
  return vec4f(light*vec3f(1.045,1.09,1.46)+(1.-tr)*scatter,1.-tr)*endFade;
}
${common}`);
var columnProgram = wgslFn(`
fn explosionColumn(
  origin: vec3f, local: vec3f, pixel: vec2f, eyeDepth: f32, wallDepth: f32, t: f32,
  field: texture_3d<f32>, sam: sampler
) -> vec4f {
  let axes=vec3f(1.,240./14.,-1.);
  let eye=origin*axes;
  let delta=local*axes-eye;
  let ray=normalize(delta);
  let wall=wallDepth*length(delta)/max(eyeDepth,1e-4);
  let jitter=fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let k=max(.00001,dot(ray.xz,ray.xz));
  let mid=-dot(eye.xz,ray.xz)/k;
  let off=eye.xz+mid*ray.xz;
  let span=sqrt(max(0.,.965*.965-dot(off,off))/k);
  let lo=max(0.,mid-span);
  let hi=min(wall,mid+span);
  let head=min(axes.y,.2+max(0.,t)*127.);
  let feed=10.7*t+.108*sin(t*16.)+.06*sin(t*29.);
  let jet=1.-smoothstep(1.24,1.84,t);
  let across=ray.xz*inverseSqrt(k);
  let lift=smoothstep(1.31,2.02,t);
  let pulse=exp2(-52.*(t-.17)*(t-.17));
  if(hi<=lo || t>=2.03 || max(eye.y+lo*ray.y,eye.y+hi*ray.y)<0. || min(eye.y+lo*ray.y,eye.y+hi*ray.y)>head) {
    return vec4f(0.);
  }
  let ds=(hi-lo)/38.;
  var tr=1.;
  var light=vec3f(0.);
  for(var j=0; j<38; j++) {
    let p=eye+ray*(lo+(f32(j)+.5+(jitter-.5)*.57)*ds);
    let y=p.y;
    let heightGate=smoothstep(-.01,.074,y)*(1.-smoothstep(.68*head,head,y));
    let rim=1.-smoothstep(.78,.955,length(p.xz));
    if(heightGate*rim<.001){continue;}
    let travel=y-feed;
    let drift=vec2f(sin(y*1.48-6.8*t),sin(y*1.14-4.83*t+2.1));
    let u=p.xz-drift*(.05+.017*sin(y*2.6-7.2*t))*saturate(y);
    let r=length(u);
    let turn=.49*y-3.41*t+.18*sin(1.83*y-6.8*t);
    let vortex=swivel(u,-turn);
    let adv=vec3f(vortex.x,.233*(travel+3.25*t),vortex.y);
    let a=field3(field,sam,adv*.51+vec3f(.77,.37,.21));
    let b=field3(field,sam,adv*1.08+vec3f(.21*a,.13*t,-.22*a));
    let c=field3(field,sam,adv*2.37+vec3f(.19*b,-.32*t,.14*a));
    let d=field3(field,sam,adv*4.9+vec3f(.10*c,.16*t,.14*b));
    let cloud=.69*a+.41*b+.22*c+.105*d;
    let curl=1.-smoothstep(.006,.19,abs(vortex.y+.31*a+.18*b));
    let stream=curl*smoothstep(.13,.61,r)*(1.+.42*vortex.x);
    let gulp=sin(travel*3.14+1.7*a+.74*sin(1.43*travel));
    let width=.403+.276*exp2(-2.45*y)+.077*pulse+.041*gulp;
    let edge=width+.46*cloud+.196*stream-r;
    let breakUp=lift*(.61+.35*cloud+.09*sin(y*3.3-4.1*t))*(1.-.23*saturate(y*.23));
    let filled=smoothstep(-.115,.13,edge-breakUp);
    let vapor=smoothstep(-.24,.04,edge-.72*breakUp);
    let soot=saturate(.54+1.22*a+.48*b-.79*stream-.47*filled);
    let mass=filled*(.61+.33*soot)+vapor*.128;
    let depth=mass*rim*heightGate*(1.-smoothstep(1.68,2.025,t));
    let hot=saturate(.54+.39*(1.-smoothstep(.04,.385,r))+.24*stream+.15*pulse
       +.53*b+.32*c+.25*d-.44*soot-.22*lift-.07*saturate(y*.14));
    let thermal=smoothstep(.34,.9,hot+.17*stream-.21*soot);
    var gas=furnace(hot)*mix(vec3f(.84,.67,.67),vec3f(1.18,1.23,1.32),thermal);
    gas+=vec3f(.061,.029,.023)*soot+vec3f(.39,.093,.011)*thermal*thermal;
    let ribbon=field3(field,sam,vec3f(vortex.x*1.46+.26*a,.113*travel,vortex.y*1.46+.29*b));
    let lance=1.-smoothstep(.038,.154,r-.063*a-.047*gulp-.031*stream-.035*pulse);
    let splinter=smoothstep(.002,.31,ribbon+.18*b+.13*c+.058*gulp);
    let flame=saturate(.54+1.24*ribbon+.38*b+.18*c+.22*gulp);
    let wake=smoothstep(.14,.29,r)*(1.-smoothstep(.34,.53,r-.095*cloud))*splinter;
    let st=vortex/max(.003,r);
    let dbl=vec2f(st.x*st.x-st.y*st.y,2.*st.x*st.y);
    let az3=dot(dbl,vec2f(st.x,-st.y));
    let az4=2.*dbl.x*dbl.y;
    let folds=.53*az3+.41*az4+.39*sin(3.52*travel+.71*y+2.1*st.x)+1.06*ribbon+.54*b;
    let notch=smoothstep(-.52,-.065,-folds+.19*gulp)*smoothstep(.17,.43,r);
    let rib=smoothstep(.25,.75,folds+.4*c)*smoothstep(.10,.29,r)*(1.-smoothstep(.37,.57,r-.085*a));
    let tongue=jet*(lance*(.64+.58*flame)+wake*.26+rib*.54);
    let dark=notch*smoothstep(-.19,.15,edge+.11-breakUp);
    let absorb=1.-exp2(-ds*(depth*5.45+dark*6.25*rim*heightGate*jet));
    gas*=vec3f(1.32,.79,.49);
    gas+=vec3f(.68,.064,.002)*filled*(.21+.79*flame)*jet;
    let source=vec3f(16.8,3.02,.173)*tongue+vec3f(4.7,5.71,1.78)*lance*tongue*tongue;
    let radiance=mix(gas+source,vec3f(.036,.005,.002)+vec3f(.26,.021,.001)*flame,notch*.94);
    let halo=exp2(-9.*r*r)*(.35+.65*flame)*jet*rim*heightGate;
    light+=tr*(absorb*radiance+ds*vec3f(.77,.094,.003)*halo);
    tr*=1.-absorb;
    let curtain=smoothstep(.32,.60,r)*smoothstep(-.17,.12,.69-r+.24*cloud+.083*stream+.074*gulp-.49*lift);
    let ink=curtain*rim*heightGate*smoothstep(-.12,.38,.86*a+.74*b-.38*folds+.26*soot)*jet;
    let haze=1.-exp2(-ds*ink*5.89);
    let lip=smoothstep(-.51,.41,folds+.36*c)*(1.-smoothstep(.43,.82,r))*(.37+.63*flame);
    light+=tr*haze*(vec3f(.016,.009,.011)+vec3f(.413,.036,.001)*lip);
    tr*=1.-haze;
    if(tr<.012){break;}
  }
  if(jet>.001 && mid>0.){
    let y=eye.y+ray.y*mid;
    let core=off-vec2f(sin(y*1.48-6.8*t),sin(y*1.14-4.83*t+2.1))*.05*saturate(y);
    var x=dot(core,vec2f(-across.y,across.x));
    let front=smoothstep(-.24,.015,wall-mid);
    let burn=jet*front*smoothstep(0.,.12,y)*(1.-smoothstep(head*.64,head,y));
    let u=y-feed;
    let fray=field3(field,sam,vec3f(2.1*x,.295*u,.22*t));
    x+=.047*fray;
    let bend=.042*sin(u*2.67+.6*sin(.73*y))+.021*sin(5.73*u+1.74*t);
    let w=.044+.027*smoothstep(-.83,.78,sin(u*3.26-.23));
    let dx=(x-bend)/w;
    let fil=exp2(-dx*dx);
    let lobe=x+.146+.087*sin(u*1.6+y*.314);
    var lip=exp2(-lobe*lobe*882.)*smoothstep(-.46,.78,sin(2.88*u+.51*y)+fray*1.6);
    let crack=x-.19+.083*sin(u*.94+.55*y);
    lip+=exp2(-crack*crack*1630.)*smoothstep(-.12,.78,cos(2.22*u+y));
    let heat=field3(field,sam,vec3f(.9*x,.15*u,t*.24));
    let under=exp2(-39.*x*x)*(.46+.42*sin(3.15*u+.37*y)+.38*heat);
    let seams=vec3f(4.8,1.08,.059)*fil*(.73+.56*heat)+vec3f(3.63,.59,.03)*lip
             +vec3f(1.81,.17,.005)*max(.05,under)*exp2(-9.*x*x);
    light+=seams*burn*(1.-smoothstep(.32,.53,length(off)))*(.61+.39*saturate(light.r));
  }
  return vec4f(light*vec3f(1.,.94,1.32),1.-tr);
}
${common}`);
function pressureDome() {
  const sides = 48, rings = 16;
  const points = [], triangles = [];
  for (let j = 0; j <= rings; j++) {
    const v = j / rings, el = -0.12 + (Math.PI * 0.5 + 0.12) * v;
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2;
      const r = 1 + 0.05 * (1 - v * v) * (0.5 * Math.sin(3 * a + 1) * Math.cos(2 * el) + 0.35 * Math.sin(5 * a + 2.3) * Math.sin(3 * el + 0.7) + 0.3 * Math.sin(2 * a + 4));
      points.push(r * Math.cos(el) * Math.cos(a), r * Math.sin(el), -r * Math.cos(el) * Math.sin(a));
      if (i < sides && j < rings) {
        const p = j * (sides + 1) + i, q = p + sides + 1;
        triangles.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  }
  const centre = points.length / 3;
  points.push(0, -0.12, 0);
  for (let i = 0; i < sides; i++) triangles.push(centre, i + 1, i);
  const g = new T2.BufferGeometry();
  g.setAttribute("position", new T2.Float32BufferAttribute(points, 3));
  g.setIndex(triangles);
  return g;
}
function pressure(root, tex, timeline2) {
  const field = texture3D(tex.pressure);
  const conv = texture(tex.noise0045);
  const controls = uniform(new T2.Vector3());
  const time = uniform(0);
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const args = [eye, positionLocal, screenCoordinate, positionView.z.negate(), sceneDepth];
  const fireMat = surface(
    domeProgram(
      ...args,
      frontFacing,
      controls,
      field,
      field,
      conv,
      conv,
      texture(tex.noise0086),
      texture(tex.noise00159)
    ),
    T2.DoubleSide
  );
  const columnMat = surface(columnProgram(...args, time, field, field), T2.BackSide);
  fireMat.depthTest = columnMat.depthTest = false;
  const dome = mesh(root, "Pyroclast", 3e3, pressureDome(), fireMat);
  const column = mesh(
    root,
    "Updraft",
    3001,
    new T2.CylinderGeometry(1, 1, 1, 48).translate(0, 0.5, 0),
    columnMat
  );
  column.rotation.y = timeline2.rotations.plume;
  const width = 14 * timeline2.art.plumeWidth;
  column.scale.set(width, 240, width);
  const heat = curve(0, 1.7, 0.035, 1.3, 0.08, 1.06, 0.7, 1, 1, 0.9);
  const erode = curve(0, 0, 0.72, 0, 0.88, 0.5, 1, 1.7);
  return (_, clock) => {
    const { fire, jet } = clock;
    dome.visible = fire >= 0 && fire < 1.3;
    if (dome.visible) {
      const k = sat(fire / 1.3);
      const r = 0.13 + 0.475 * (1 - Math.exp(-22 * k)) + 0.45 * k ** 0.735;
      const a = r + 0.082 * smooth(0, 1, k);
      dome.scale.set(r, a, r).multiplyScalar(24 * 1.43 * timeline2.art.fireball);
      dome.rotation.y = timeline2.rotations.dome - 3 * RAD * fire;
      controls.value.set(fire, heat(k), erode(k));
    }
    column.visible = jet >= 0 && jet < 2.03;
    time.value = jet;
  };
}

// gallery:runes.ts
import * as T4 from "three/webgpu";
import { attribute, texture as texture3, uniform as uniform3, uv as uv2, wgslFn as wgslFn3 } from "three/tsl";

// gallery:links.ts
import * as T3 from "three/webgpu";
import { texture as texture2, uv, uniform as uniform2, wgslFn as wgslFn2 } from "three/tsl";
var linkProgram = wgslFn2(`
fn explosionLink(coord:vec2f, art:texture_2d<f32>, sam:sampler, shade:vec4f, lit:vec4f,
                 size:vec4f, fade:vec4f) -> vec4f {
  let p=coord*vec2f(1.,size.x)+vec2f(0.,size.y);
  let v=textureSample(art,sam,p).r;
  let value=smoothstep(size.z,.9,v);
  let mask=saturate(coord.x/max(fade.x,.00001))*saturate((1.-coord.x)/max(fade.x,.00001))
          *saturate(coord.y/max(fade.y,.00001))*saturate((1.-coord.y)/max(fade.z,.00001));
  let alpha=saturate(v*mask*fade.w);
  return vec4f(mix(shade.rgb,lit.rgb,value)*lit.w*alpha,0.);
}`);
function crossPlane() {
  const g = new T3.BufferGeometry();
  g.setAttribute(
    "position",
    new T3.Float32BufferAttribute(
      [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0, 0.5, 0, 0, -0.5, 0, 1, -0.5, 0, 1, 0.5],
      3
    )
  );
  g.setAttribute("uv", new T3.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}
function cylinder(lower, upper, n) {
  const p = [], uvList = [], indices = [];
  for (let j = 0; j < 2; j++)
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, r = j === 0 ? lower : upper;
      p.push(Math.cos(a) * r, j, -Math.sin(a) * r);
      uvList.push(j, i / n);
      if (i < n && j === 0) indices.push(i, i + 1, i + n + 1, i + n + 1, i + 1, i + n + 2);
    }
  const geo = new T3.BufferGeometry();
  geo.setAttribute("position", new T3.Float32BufferAttribute(p, 3));
  geo.setAttribute("uv", new T3.Float32BufferAttribute(uvList, 2));
  geo.setIndex(indices);
  return geo;
}
var colours = {
  // dark, bright, gain, U fade, V repeat, V scroll
  line: [1.2, 0.36, 0.048, 1.6, 1.44, 1.12, 2.2, 0, 1, 0],
  guide: [1.5, 0.45, 0.06, 2, 1.8, 1.4, 3, 0, 1, 0],
  tail: [1.4, 0.42, 0.056, 1.6, 1.44, 1.12, 2.6, 0, 1, 0],
  wall: [1, 0.3, 0.04, 1.2, 0.72, 0.144, 0.8, 0.2, 4, 0.04],
  cage: [1, 0.3, 0.04, 1.2, 0.72, 0.144, 0.5, 0.12, 1, 0.05]
};
function part(parent, geo, tex, kind) {
  const c = colours[kind];
  const fixed = kind === "wall" || kind === "cage";
  const mask = texture2(fixed ? tex.ExplosionBars : tex.ExplosionLine);
  const fade = uniform2(new T3.Vector4(c[7], 0, 0, 1));
  const size = uniform2(new T3.Vector4(c[8], 0, fixed ? 0.2 : 0.3, 0));
  const shade = uniform2(new T3.Vector4(c[0], c[1], c[2], 1));
  const lit = uniform2(new T3.Vector4(c[3], c[4], c[5], c[6]));
  const material = surface(linkProgram(uv(), mask, mask, shade, lit, size, fade));
  const obj = mesh(parent, kind, 3100, geo, material);
  function update(alpha, t, from, to) {
    fade.value.set(c[7], from, to, alpha);
    size.value.y = t * c[9];
  }
  return { obj, update, fixed };
}
function links(tower, orbit, tex, levels2, radii2, delays2) {
  const cross = crossPlane();
  const round = cylinder(1, 1, 32);
  const rows = [];
  function row(parent, geo, kind, radius, height, delay, grow, spine = false) {
    const link = part(parent, geo, tex, kind);
    rows.push({ link, spine, radius, height, delay, grow });
    return link.obj;
  }
  const axis = row(tower, cross, "line", 6, 56, 0.6, 0.7, true);
  axis.position.y = 80;
  axis.rotation.x = Math.PI;
  row(tower, round, "wall", 24.48, 10, 0.5, 0.3).position.y = 57;
  const order = [2, 1, 0, 3, 4, 5, 6];
  for (let i = 0; i < 6; i++) {
    const a = order[i + 1], b = order[i];
    const geo = cylinder(radii2[a] * 0.93, radii2[b] * 0.93, 24);
    row(
      tower,
      geo,
      "cage",
      1,
      levels2[b] - levels2[a],
      Math.max(delays2[a], delays2[b]) + 0.12,
      0.22
    ).position.y = levels2[a];
  }
  const direction = (i) => new T3.Vector3(Math.sin(i * TAU / 5), 0, -Math.cos(i * TAU / 5));
  const up = new T3.Vector3(0, 1, 0);
  for (let i = 0; i < 5; i++) {
    const dir = direction(i), delay = 0.5 + 0.07 * i;
    const wall = row(orbit, round, "wall", 12.24, 6, delay + 0.3, 0.2);
    wall.position.copy(dir).multiplyScalar(41).y = -3;
    const spoke = row(orbit, cross, "line", 3, 29, delay + 0.1, 0.2);
    spoke.quaternion.setFromUnitVectors(up, dir);
    const chord = direction(i + 1).sub(dir).multiplyScalar(41);
    const tie = row(orbit, cross, "line", 2.6, chord.length() - 24, delay + 0.4, 0.18);
    chord.normalize();
    tie.position.copy(dir).multiplyScalar(41).addScaledVector(chord, 12);
    tie.quaternion.setFromUnitVectors(up, chord);
  }
  return (cast, t, elapsed, fall, engage) => {
    const handoff = smooth(0.06, 0.2, elapsed);
    const fade = 1 - sat(fall / 0.26);
    for (const { link, spine, radius, height, delay, grow } of rows) {
      const { obj, fixed } = link;
      const k = 1 - (1 - sat((cast - delay) / grow)) ** 2;
      obj.visible = k > 1e-3 && fade > 0.01;
      if (!obj.visible) continue;
      const w = spine ? 1 - 0.42 * handoff : 1 + 0.25 * engage;
      const extent = radius * (fixed ? 1 : fade * w);
      obj.scale.set(extent, height * k, extent);
      const power = (fixed ? 0.54 : 0.68) * (spine ? 1 - 0.86 * handoff : 1);
      link.update(
        power * fade * smooth(0, 1, k * 3),
        t,
        fixed ? 0 : spine ? 0.13 : 0.08,
        fixed ? 0 : spine ? 0.31 : 0.14
      );
    }
  };
}
function guideBeam(root, tex) {
  const cross = crossPlane();
  const guide = part(root, cross, tex, "guide");
  const tail = part(root, cross, tex, "tail");
  guide.obj.position.y = 84;
  guide.obj.rotation.x = Math.PI;
  return ({ guide: age, fall, land }) => {
    const k = sat(fall / 0.26);
    guide.obj.visible = age >= 0 && land < 0;
    tail.obj.visible = fall >= 0 && land < 0;
    if (guide.obj.visible) {
      const u = sat(age / 0.3);
      const strike = sat(u / 0.3);
      const length = hermite(0.05, 1, 0.3 * 3.17, 0, strike);
      const radius = u < 0.3 ? hermite(0.48, 0.34, 0, -0.32 * 0.3, strike) : hermite(0.34, 0.21, -0.32 * 0.7, 0, (u - 0.3) / 0.7);
      guide.obj.scale.set(radius * 14, 84 * length, radius * 14);
      const alpha = 0.76 * smooth(0, 0.075, age) - 0.5 * smooth(0, 1, k);
      guide.update(alpha, age, 0.12, 0.22 - 0.212 * smooth(0, 0.096, age));
    }
    if (tail.obj.visible) {
      const height = Math.min(30 * 1.6, 78 * k * k);
      const radius = (3.8 + 3.1 * k) * 1.6;
      tail.obj.position.y = 78 * (1 - k * k);
      tail.obj.scale.set(radius, Math.max(1e-3, height), radius);
      tail.update(0.71 * smooth(0, 0.32, k), age, 0.043, 0.94);
    }
  };
}

// gallery:runes.ts
var runeProgram = wgslFn3(`
fn explosionRune(
  coord: vec2f, lineArt: texture_2d<f32>, sam: sampler,
  angles: vec4f, layers:vec4f, tint:vec4f, knobs:vec4f, etch:vec4f, timer:vec2f, cliff:f32
) -> vec4f {
  let c=coord*2.-vec2f(1.);
  let r=length(c);
  let t=timer.x;
  let reveal=knobs.x;
  let charge=knobs.y;
  let glyphs=vec3f(
      textureSampleBias(lineArt,sam,turn(c,angles.x),tint.w).r,
      textureSampleBias(lineArt,sam,turn(c,angles.y),tint.w).g,
      textureSampleBias(lineArt,sam,turn(c,angles.z),tint.w).b
  )*layers.xyz;
  let sky=abs(etch.x)>.5;
  let az=atan2(c.y,c.x+1e-6);
  let phase=az*etch.x+angles.w+2.7*r;
  let sector=acos(clamp(cos(phase),-1.,1.))*.31830989;
  let path=vec3f(.48,.60,.39)*sector+vec3f(.27*r,.20,.46*(1.-r));
  let delta=vec3f(etch.y)-path;
  let mask=select(vec3f(1.),smoothstep(vec3f(-.05),vec3f(.09),delta),sky && etch.y<1.);
  let nib=vec3f(1.)-smoothstep(vec3f(0.),vec3f(.105),abs(delta-vec3f(.04)));
  let pen=select(0.,max(nib.x*glyphs.x,max(nib.y*glyphs.y,nib.z*glyphs.z)),sky && etch.y<1.);
  let stroke=glyphs*mask;
  var lines=max(stroke.x,max(stroke.y,stroke.z));
  if(layers.w>.5) {
    let g=textureSampleBias(lineArt,sam,turn(c/.7,-angles.y*1.3+1.),tint.w).g*step(r,.7)*layers.y;
    let a=textureSampleBias(lineArt,sam,turn(c/.45,-angles.x*1.6+2.),tint.w).r*step(r,.45)*layers.x;
    lines=max(lines,max(g*mask.y,a*mask.x)*.9);
  }
  let aperture=saturate((reveal*1.16-r)/.1);
  let rim=aperture*(1.-saturate((reveal*1.16-r-.1)/.12))*step(reveal,.995);
  let breathe=1.+.25*sin(t*2.4-r*5.);
  let glow=smoothstep(.04,.55,lines);
  let core=smoothstep(.55,.92,lines);
  let hot=vec3f(3.2,2.6,1.5);
  let deep=vec3f(.9,.07,.02);
  var col=mix(deep,vec3f(2.2,.62,.08),smoothstep(.2,.62,lines))*glow;
  col=mix(col,hot,core*saturate(.3+.7*charge));
  let arc=atan2(c.y,c.x);
  let eddy=cos(arc*3.+t*1.45+r*14.);
  let engraving=sin(arc*67.+r*97.+eddy*3.8);
  let gleam=pow(saturate(.5+.5*eddy),12.);
  let detail=1.-smoothstep(.012,.06,fwidth(arc));
  col*=breathe*(1.+.91*charge)*(.82+detail*(.082*engraving+.32*gleam));
  col+=hot*core*gleam*.24;
  if(sky) {
    let inward=1.-smoothstep(.015,.195,abs(r-etch.z));
    col*=1.-.33*etch.w*r;
    col+=hot*glow*(.86*pen+.68*inward);
  }
  let pulse=(1.-smoothstep(0.,.14,abs(r-knobs.z)))*step(knobs.z,1.3);
  col+=hot*pulse*(.12+glow*1.6)+hot*rim*(.1+glow);
  let fill=tint.y*(.18+.82*r*r*r)*(1.+.8*charge);
  col+=deep*fill;
  let lum=dot(col,vec3f(.4,.4,.2));
  let blink=.55+.45*step(.5,fract(t*2.5));
  col=mix(col,vec3f(.85,.05,.04)*lum*blink,timer.y);
  let alpha=aperture*knobs.w*step(r,1.)*cliff;
  let under=tint.x*(1.-smoothstep(.94,1.,r))*(.55+.45*glow)*alpha;
  let paper=select(vec3f(1.,1.04,1.5),vec3f(.88,.96,1.4),sky);
  return vec4f(col*paper*(tint.z*alpha),under);
}
fn turn(p:vec2f,a:f32)->vec2f {
  let c=cos(a); let s=sin(a);
  return vec2f(p.x*c-p.y*s,p.x*s+p.y*c)*.5+vec2f(.5);
}
`);
var styles = {
  // layers (RGB, extra), angular velocity, ink, fill, gain, queue
  ground: [1, 0.95, 0.85, 1, 0.1, -0.16, 0.06, 0.55, 0.3, 1.15, 2960],
  main: [1, 0.95, 0.9, 1, 0, -0.35, 0.2, 0.36, 0.1, 1.6, 3005],
  side: [1, 0.9, 0.9, 0, 0, 0.5, -0.3, 0.3, 0.1, 1.6, 3006],
  small: [1, 0.9, 0, 0, 0, 0.6, 0, 0.26, 0.08, 1.6, 3006],
  halo: [1, 0.85, 0, 0, 0, -0.15, 0, 0, 0, 1.4, 3004]
};
function glyph(parent, map, plane, kind, i) {
  const s = styles[kind];
  const mask = texture3(map);
  const layers = uniform3(new T4.Vector4(s[0], s[1], s[2], s[3]));
  const tint = uniform3(new T4.Vector4(s[7], s[8], s[9], kind === "ground" ? -1.5 : -0.15));
  const knobs = uniform3(new T4.Vector4(1, 0, 2, 1));
  const angles = uniform3(new T4.Vector4());
  const etch = uniform3(new T4.Vector4());
  const timer = uniform3(new T4.Vector2());
  const cliff = kind === "ground" ? attribute("cliff", "float") : uniform3(1);
  const mat = surface(runeProgram(uv2(), mask, mask, angles, layers, tint, knobs, etch, timer, cliff));
  const obj = mesh(parent, kind + " " + i, s[10], plane, mat);
  obj.rotation.x = -Math.PI / 2;
  const phase = i * 1.7;
  function update(t, spin, warn = 0) {
    const angle = t * spin;
    angles.value.set(s[4] * angle + phase, s[5] * angle + phase, s[6] * angle + phase, phase);
    timer.value.set(t, warn);
  }
  return { obj, knobs: knobs.value, etch: etch.value, update };
}
function springSpin(k) {
  const a = 0.23;
  const x = sat(k);
  const u = Math.min(x, a);
  const ramp = 2 * (u ** 3 / (a * a) - (3 / (a * a) + 2 / a ** 3) * u ** 4 / 4 + 2 * u ** 5 / (5 * a ** 3));
  return ramp + (x > a ? 2 * x - x * x - 2 * a + a * a : 0);
}
function spinTime(t, elapsed) {
  const k = sat(elapsed / 0.09);
  return t + 1.6 * (0.09 * k * k * k * (1 - 0.5 * k) + Math.max(0, elapsed - 0.09));
}
var levels = [62, 71, 78, 52, 43, 35, 28];
var radii = [24, 13.5, 7.5, 16.5, 11.5, 7.5, 4.5];
var delays = [0.12, 0.7, 0.82, 0.94, 1.04, 1.14, 1.24];
var spins = [20, -40, 64, -32, 48, -68, 96];
function runes(root, ground, tex, timeline2, terrain2) {
  const quad = new T4.PlaneGeometry(1, 1);
  const indicator = glyph(ground, tex.ExplosionRune, terrain2.aim.geo, "ground", 0);
  indicator.obj.position.set(timeline2.target.x, 0.09, timeline2.target.z);
  const tower = new T4.Object3D();
  tower.name = "Explosion / Circles";
  const { sealSpan, sealSpin } = timeline2.art;
  tower.scale.set(sealSpan, 1, sealSpan);
  tower.rotation.y = timeline2.rotations.tower;
  root.add(tower);
  const orbit = new T4.Object3D();
  orbit.name = "Explosion / Orbit";
  orbit.position.y = 62;
  tower.add(orbit);
  const seals = [];
  function add(kind, y, diameter, delay, pop, spin, order, satellite = -1) {
    const art = glyph(
      kind === "halo" || kind === "side" ? orbit : tower,
      tex.ExplosionRune,
      quad,
      kind,
      seals.length
    );
    art.obj.position.y = y;
    if (satellite >= 0) {
      const a = satellite * TAU / 5;
      art.obj.position.set(41 * Math.sin(a), 0, -41 * Math.cos(a));
    }
    seals.push({ art, diameter, delay, pop, spin, order, kind });
  }
  add("small", 62, 7, 0, 0.16, -200, 0.3);
  for (let i = 0; i < 7; i++)
    add(
      i === 0 ? "main" : "small",
      levels[i],
      2 * radii[i],
      delays[i],
      i === 0 ? 0.55 : 0.3,
      spins[i],
      1 - (levels[i] - 28) / 50
    );
  add("halo", 0, 91.6, 0.42, 0.5, -14, 0.2);
  for (let i = 0; i < 5; i++) add("side", 0, 24, 0.5 + 0.07 * i, 0.34, i % 2 === 0 ? 70 : -70, 0.25, i);
  const lattice = links(tower, orbit, tex, levels, radii, delays);
  const beam = guideBeam(root, tex);
  return (f, clock) => {
    const { cast, fall, land, fire } = clock;
    const t = f.t;
    const elapsed = Math.max(0, clock.guide);
    const indicatorAge = t - Math.max(0, land) + Math.max(0, fire);
    indicator.obj.visible = t >= 0 && fire < 0.25;
    if (indicator.obj.visible) {
      const centre = cast < 0 ? f.marks.point ?? f.aim : timeline2.target;
      terrain2.aim.sample(centre);
      const outOfRange = Math.abs(f.marks.phase?.z ?? 0);
      const warn = outOfRange * sat(indicatorAge * 8) * sat(1 - Math.max(0, cast) * 8);
      const charge2 = cast >= 0 ? 1.5 - 0.7 * sat(cast / 0.4) + 0.15 * Math.sin(cast * 9) : 0;
      indicator.knobs.set(
        1 - (1 - sat(indicatorAge / 0.28)) ** 2,
        charge2,
        cast >= 0 ? cast / 0.32 * 1.3 : 2,
        1 - sat(fire / 0.25)
      );
      indicator.update(clock.game, sealSpin, warn);
    }
    beam(clock);
    tower.visible = cast >= 0 && land < 0;
    if (!tower.visible) return;
    const engage = smooth(0, 0.09, elapsed);
    const charge = engage * (1.6 - 0.85 * sat(elapsed / 0.35));
    const spin = spinTime(cast, elapsed);
    orbit.rotation.y = -9 * RAD * spin * sealSpin;
    orbit.scale.setScalar(1 - 0.64 * smooth(0, 0.74 * 0.26, fall));
    for (const row of seals) {
      const { art, diameter, delay, pop, order, kind } = row;
      const k = (cast - delay) / pop;
      const halo = kind === "halo", main = kind === "main";
      const birth = smooth(0, 0.23, k);
      const x = (main ? smooth(0, 1, k) : sat(k)) - 1;
      let scale = halo ? 1.17 - 0.17 * smooth(0, 1, k) : 1 + 3.4 * x * x * x + 2.4 * x * x;
      const wave = smooth(0, 0.22, elapsed - 0.08 * order);
      const pull = 4 * wave * (1 - wave);
      scale *= 1 - (halo ? 0.055 : 0.11) * pull;
      const fold = smooth(0, 0.26 * 0.25 + 0.08, fall - order * 0.26 * 0.75);
      scale *= 1 - 0.95 * fold;
      const c = charge * (main ? 0.74 : 0.43) + 0.58 * pull + 0.57 * sat(1 - k) + 3.4 * fold * (1 - fold);
      const alpha = birth * (main ? 0.92 : halo ? 0.81 : kind === "side" ? 0.73 : 0.59) * (1 - fold * fold);
      art.obj.visible = scale > 1e-3 && alpha > 0.01;
      if (!art.obj.visible) continue;
      art.obj.scale.setScalar(scale * diameter);
      art.obj.rotation.z = RAD * row.spin * (spin + pop * springSpin(k)) * sealSpin;
      art.etch.set((row.spin < 0 ? -1 : 1) * (halo ? 5 : main ? 3 : 2), sat(k), 1.28 - 1.56 * wave, fold);
      art.knobs.set(1, c * 0.72, 2, alpha / (1 + 0.23 * c));
      art.update(clock.game, sealSpin);
    }
    lattice(cast, clock.game, elapsed, fall, engage);
  };
}

// gallery:coals.ts
import * as T5 from "three/webgpu";
import {
  attribute as attribute2,
  cameraPosition as cameraPosition2,
  positionWorld,
  positionView as positionView2,
  screenCoordinate as screenCoordinate2,
  texture as texture4,
  texture3D as texture3D2,
  uniform as uniform4,
  uv as uv3,
  wgslFn as wgslFn4
} from "three/tsl";
var warp = `
fn fracture(sc:vec2f) -> vec2f {
  return vec2f(sin(dot(sc,vec2f(61.,93.))+2.*sin(sc.y*48.)),cos(dot(sc,vec2f(-73.,55.))+.71*sin(sc.x*97.)));
}`;
var scarProgram = wgslFn4(`
fn explosionScar(sc:vec2f, art:texture_2d<f32>, sam:sampler, age:vec2f, cliff:f32)->vec4f {
  let c=sc*2.-vec2f(1.);
  let flow=fracture(sc);
  let t=textureSample(art,sam,sc+flow*.0085).rgb;
  let fleck=textureSample(art,sam,fract(sc*6.31+.071*flow)).rgb;
  let heat=age.x;
  let alpha=age.y*step(length(c),1.)*cliff;
  let coal=1.-smoothstep(.47,.94,length(c)+.08*(fleck.g-.5));
  let soot=t.g*.9*alpha*(.32+.38*fleck.g+coal*(.15+.13*(1.-saturate(heat))));
  let live=smoothstep(0.,.3,heat+t.b*.85-.85);
  let lit=saturate(t.r*.94)*live*(.24+.54*fleck.g+.22*fleck.r);
  let temp=lit*saturate(.35+heat*.8);
  let dark=vec3f(.6,.05,.02);
  var col=mix(dark,vec3f(2.,.55,.05),smoothstep(.2,.6,temp));
  col=mix(col,vec3f(2.6,1.9,.7),smoothstep(.75,1.,temp));
  var rgb=col*lit*alpha*vec3f(.74,.39,.21);
  let thread=smoothstep(.25,.84,t.r)*smoothstep(.16,.76,fleck.g+.48*fleck.r);
  let ember=smoothstep(.025,.34,heat+.57*t.b-.68)*(1.-smoothstep(.9,1.12,heat));
  rgb+=vec3f(.88,.108,.006)*thread*ember*alpha;
  rgb+=dark*t.b*saturate(heat-.45)*.8*soot;
  rgb+=vec3f(.021,.014,.009)*coal*soot*fleck.g*(1.-saturate(heat));
  // Preserve the cooler filaments across the stage's HDR grade.
  let light=rgb*vec3f(1.22,1.42,1.28)+rgb.r*vec3f(0.,.042,.059);
  return vec4f(light,soot);
}
${warp}`);
var coalProgram = wgslFn4(`
fn coalFront(
  ws:vec3f, eye:vec3f, pixel:vec2f, eyeDepth:f32, wallDepth:f32, anchor:vec3f,
  offset:vec3f, shape:vec4f, tilt:vec2f, age:f32, field:texture_3d<f32>, sam:sampler, art:texture_2d<f32>, ink:sampler
) -> vec4f {
  let flip=vec3f(1.,1.,-1.);
  let foot=anchor+offset;
  let delta=(ws-eye)*flip;
  var dir=normalize(delta);
  var cam=eye*flip-foot;
  // Undo the shear of the proxy without changing the length of a ray step.
  dir.y-=dot(dir.xz,tilt);
  cam.y-=dot(cam.xz,tilt);
  let life=smoothstep(.79,1.68,age-.47*shape.z)*(1.-smoothstep(3.73,7.21,age-2.61*shape.w));
  let scale=vec2f(.74+.26*life,.33+.67*life);
  let extent=shape.xyx*scale.xyx;
  let inv=vec3f(1.)/(dir+vec3f(1.e-7));
  let nearB=(vec3f(-extent.x,0.,-extent.z)-cam)*inv;
  let farB=(extent-cam)*inv;
  let a=min(nearB,farB);
  let b=max(nearB,farB);
  let entry=max(.08,max(a.x,max(a.y,a.z)));
  let low=1.-smoothstep(.52,.76,shape.y/max(shape.x,.001));
  let opaque=wallDepth*length(delta)/max(.0001,eyeDepth);
  let slope=delta.y/length(delta);
  let grazing=(1.-smoothstep(.18,.32,abs(slope)))*smoothstep(24.,33.6,distance(eye.xz*flip.xz,anchor.xz));
  let clear=smoothstep(7.,12.,opaque)*(1.-smoothstep(2.9,4.5,eye.y+slope*opaque-.6*shape.y));
  let outside=clear*grazing*step(0.,eye.y);
  let lip=min(min(b.x,min(b.y,b.z)),(eye.y+.96)/max(.001,-slope));
  let wall=mix(opaque,max(opaque,lip),outside);
  let leave=min(min(b.x,min(b.y,b.z)),wall);
  let steps=select(21,12,low>.5);
  if(leave<=entry){return vec4f(0.);}
  let ds=(leave-entry)/f32(steps);
  let jitter=.36+.28*fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let seed=shape.zww*vec3f(.76,.49,.87);
  let t=age*(.86+.33*shape.w)+9.*shape.z;
  let gust=.61+.23*sin(4.61*t)+.15*sin(8.7*t+seed.y*13.);
  let wind=vec2f(.47+.158*sin(3.2*age+foot.z*.17),.08+.21*cos(2.4*age+foot.x*.23));
  let fuel=.63+.32*shape.z+.18*gust;
  let power=.51+.49*shape.w;
  var tr=1.;
  var light=vec3f(0.);
  for(var j=0;j<steps;j++){
    let d=entry+(f32(j)+jitter)*ds;
    let p=(cam+dir*d)/extent;
    let h=saturate(p.y);
    let rad=length(p.xz);
    let fade=(1.-smoothstep(.74,.98,rad))*(1.-smoothstep(.72,.986,h))*smoothstep(0.,.047,h)
             *smoothstep(0.,.135,wall-d)*smoothstep(.15,.89,d);
    if(fade<.001){continue;}
    let u=p.xz-wind*h*h*mix(1.,.32,low);
    let sc=(offset.xz+u*extent.x)*(.5/33.6)+vec2f(.5);
    let scar=textureSampleLevel(art,ink,sc+fracture(sc)*.0085,1.4).rgb;
    let seam=smoothstep(.07,.76,scar.r);
    let wick=mix(mix(.18+.82*seam,1.,smoothstep(.02,.52,h)),seam*(.54+.46*scar.b),low);
    if(wick<.015){continue;}
    let v=vec3f(u.x,.42*h-.336*t,u.y)*mix(vec3f(.74,1.,.74),vec3f(1.53,1.,1.53),low)+seed;
    let f=textureSampleLevel(field,sam,v*.81,0.).r-.51;
    let g=textureSampleLevel(field,sam,v*1.69+vec3f(f*.26,-.17*t,.23*f),0.).r-.51;
    let curl=textureSampleLevel(field,sam,v*3.29+vec3f(.21*g,.115*t,.21*f),0.).r-.51;
    let bend=u+vec2f(f,g)*(.28+.58*h)+vec2f(.089*sin(h*11.-t*7.9),.046*cos(h*8.-t*4.2))*h;
    let r=length(bend);
    let mixing=.51*f+.35*g+.19*curl;
    var flame=.443*fuel-r*.72-h*(.76-.203*gust)+mixing*.92;
    flame+=mix(.12*(seam-.58)*(1.-h),r*.54+.24*(seam-.65)-.18*h,low);
    let burn=smoothstep(-.15,.083,flame);
    let vapor=smoothstep(-.21,.03,flame+.19*h);
    let heart=smoothstep(.096,.397,flame-.085*h+.21*g);
    let base=exp2(-h*10.-rad*rad*mix(3.25,1.1,low))*seam;
    var lit=vec3f(.033,.025,.021)*vapor+vec3f(1.53,.104,.006)*burn*burn;
    lit+=vec3f(4.78,1.29,.069)*heart+vec3f(2.43,1.89,.43)*heart*heart*heart;
    lit+=vec3f(1.73,.234,.011)*base;
    lit*=power*(.38+.62*smoothstep(-.27,.24,mixing+.35*burn));
    lit=mix(lit,vec3f(1.7,.142,.008)*burn+vec3f(2.3,.59,.032)*heart+vec3f(1.4,.109,.004)*base,low);
    let density=(burn*.84+vapor*.42+.23*base)*fade*(.42+.58*life)*wick;
    let absorb=1.-exp2(-ds*density*mix(4.6/extent.x,2.7/extent.y,low));
    light+=lit*tr*absorb;
    tr*=1.-absorb;
    if(tr<.025){break;}
  }
  let radiance=light*vec3f(1.15,1.37,1.65)+light.r*vec3f(0.,.044,.058);
  return vec4f(radiance*life,(1.-tr)*life);
}
${warp}`);
var seams = [
  [161.5, 285.5],
  [146.5, 255.5],
  [128.5, 221.5],
  [149.5, 334.5],
  [194.5, 319.5],
  [204.5, 291.5],
  [219.5, 263.5],
  [253.5, 276.5],
  [282.5, 288.5],
  [303.5, 309.5],
  [280.5, 363.5],
  [328.5, 374.5],
  [332.5, 317.5],
  [358.5, 286.5],
  [333.5, 270.5],
  [372.5, 249.5],
  [376.5, 197.5],
  [332.5, 236.5],
  [285.5, 218.5],
  [264.5, 248.5],
  [242.5, 222.5],
  [262.5, 178.5],
  [216.5, 170.5],
  [177.5, 192.5],
  [294.5, 167.5],
  [319.5, 145.5],
  [350.5, 180.5],
  [314.5, 199.5],
  [149.5, 182.5],
  [213.5, 357.5],
  [192.5, 394.5],
  [122.5, 305.5],
  [168.5, 223.5],
  [270.5, 315.5]
];
function coals(root, tex, timing, terrain2) {
  const art = texture4(tex.ExplosionScar);
  const field = texture3D2(tex.pressure);
  const heat = uniform4(new T5.Vector2());
  const age = uniform4(0);
  const cool = curve(0, 1.3, 0.1, 1, 0.5, 0.5, 1, 0.08);
  const carbon = surface(scarProgram(uv3(), art, art, heat, attribute2("cliff", "float")));
  carbon.polygonOffset = true;
  carbon.polygonOffsetFactor = carbon.polygonOffsetUnits = -1;
  const scar = mesh(root, "Scar", 2950, terrain2.pit.geo, carbon);
  scar.rotation.x = -Math.PI / 2;
  const origin = timing.target;
  scar.position.y = 0.06 - origin.y;
  const anchor = uniform4(new T5.Vector3(origin.x, 0, -origin.z));
  const mat = surface(
    coalProgram(
      positionWorld,
      cameraPosition2,
      screenCoordinate2,
      positionView2.z.negate(),
      sceneDepth,
      anchor,
      attribute2("ventOrigin", "vec3"),
      attribute2("ventShape", "vec4"),
      attribute2("ventSlope", "vec2"),
      age,
      field,
      field,
      art,
      art
    ),
    T5.BackSide
  );
  mat.depthTest = false;
  const proxy = new T5.BoxGeometry(2, 1, 2).translate(0, 0.5, 0);
  const offsets = new T5.InstancedBufferAttribute(new Float32Array(seams.length * 3), 3);
  const tilts = new T5.InstancedBufferAttribute(new Float32Array(seams.length * 2), 2);
  const shapes = new T5.InstancedBufferAttribute(new Float32Array(seams.length * 4), 4);
  const rng = random(53577);
  const vents = seams.map(([x, z], i) => {
    const bias = rng(), spread = rng(), rise = rng(), width = rng();
    const tall = i % 12 === 0;
    const mid = [1, 6, 10, 16, 22, 26].includes(i);
    const height = (tall ? 6.4 + rise * 3.6 : mid ? 2.1 + rise * 1.9 : 0.64 + rise * 0.84) * (0.91 + 0.18 * bias) * timing.art.ventHeight;
    const reach = (tall ? 2.65 + width : mid ? 1.65 + width * 0.73 : 3.32 + width * 0.95) * (0.92 + 0.16 * spread);
    const u = rng(), v = rng();
    const dx = (x / 512 - 0.5) * 67.2, dz = (z / 512 - 0.5) * 67.2, dy = terrain2.pit.height(dx, dz) - (tall ? 0.28 : 0.085);
    const tilt = terrain2.pit.tilt(dx, dz);
    tilts.setXY(i, tilt.x, tilt.z);
    offsets.setXYZ(i, dx, dy, dz);
    shapes.setXYZW(i, reach, height, u, v);
    return { dx, dy, dz, reach, height, u, v, tilt };
  });
  proxy.setAttribute("ventOrigin", offsets);
  proxy.setAttribute("ventShape", shapes);
  proxy.setAttribute("ventSlope", tilts);
  const bed = new T5.InstancedMesh(proxy, mat, vents.length);
  bed.position.y = -origin.y;
  bed.name = "Explosion / Burning seams";
  bed.frustumCulled = false;
  bed.renderOrder = 3004;
  bed.instanceMatrix.setUsage(T5.DynamicDrawUsage);
  root.add(bed);
  const matrix = new T5.Matrix4();
  return (_, clock) => {
    const t = clock.pit;
    scar.visible = t >= 0 && t < 11;
    if (scar.visible) heat.value.set(cool(t / 11), sat((11 - t) / 2));
    bed.visible = t >= 0.79 && t < 9.95;
    if (!bed.visible) return;
    age.value = t;
    for (let i = 0; i < vents.length; i++) {
      const { dx, dy, dz, reach, height, u, v, tilt } = vents[i];
      const life = smooth(0.79, 1.68, t - 0.47 * u) * (1 - smooth(3.73, 7.21, t - 2.61 * v));
      const radius = life < 2e-3 ? 0 : reach * (0.74 + 0.26 * life);
      matrix.makeScale(radius, height * (0.33 + 0.67 * life), radius);
      matrix.elements[1] = radius * tilt.x;
      matrix.elements[9] = -radius * tilt.z;
      matrix.setPosition(dx, dy, -dz);
      bed.setMatrixAt(i, matrix);
    }
    bed.instanceMatrix.needsUpdate = true;
  };
}

// gallery:particles.ts
import * as T6 from "three/webgpu";
import { attribute as attribute3, texture as texture5, uniform as uniform5, uv as uv4, wgslFn as wgslFn5 } from "three/tsl";
var coronaProgram = wgslFn5(`
fn solarLimb(coord:vec2f,cinder:vec3f)->vec4f {
  var p=coord*2.-vec2f(1.);
  let radius=length(p);
  let age=cinder.y;
  p.y/=1.+cinder.z*smoothstep(0.,.52,p.y);
  let d=length(p);
  let a=atan2(p.y,p.x+1e-6);
  let roll=a+d*3.8-age*4.6;
  let flame=sin(roll*3.+.78*sin(a*2.+age*6.));
  let braid=sin(roll*5.+age*12.+1.2*flame);
  let lobe=.42+.084*flame+.05*braid;
  let aa=max(.018,fwidth(d));
  let edge=1.-smoothstep(.006,.031+aa,abs(d-lobe));
  let arc=1.-smoothstep(.003,.021+aa,abs(d-.57+.09*braid));
  let body=1.-smoothstep(.19,.36+.043*flame,d);
  var rgb=vec3f(2.3,.82,.13)*body+vec3f(.51,.046,.004)*exp2(-5.*d);
  rgb+=vec3f(2.6,.57,.038)*edge*(.56+.42*braid);
  rgb+=vec3f(1.6,.24,.016)*arc*saturate(flame);
  return vec4f(rgb*cinder.x*(1.-smoothstep(.70,.98,radius)),0.);
}`);
var spriteProgram = wgslFn5(`
fn explosionSprite(coord:vec2f,art:texture_2d<f32>,sam:sampler,low:vec4f,high:vec4f,tint:vec4f,smoke:f32)->vec4f {
  var v=pow(max(0.,textureSample(art,sam,coord).r),1.+.2*smoke);
  if(low.w<.1 && smoke<.5) {
    // The core can span the whole view on impact. Continue the soft tail
    // below one 8-bit mask step while retaining the texture's four rays.
    let c=abs(coord-vec2f(.5));
    let d=length(c);
    let radial=exp(select(-31.2*d*d,-17.4*d,low.w>.025))*(1.-smoothstep(.44,.5,d));
    let tail=(1.-smoothstep(.009,.025,v))*(1.-smoothstep(.003,.009,abs(radial-v)));
    v=mix(v,radial,tail);
  }
  let alpha=saturate(v*(1.+smoke*.6))*tint.w;
  let rgb=mix(low.rgb,high.rgb,smoothstep(low.w,high.w,v))*tint.rgb;
  return vec4f(rgb*alpha,alpha*smoke);
}`);
function cards(parent, name, count, order, material, seeds = false) {
  const geo = new T6.PlaneGeometry(1, 1);
  const tint = new T6.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T6.DynamicDrawUsage);
  const phase = new T6.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T6.DynamicDrawUsage);
  geo.setAttribute("particleTint", tint);
  if (seeds) geo.setAttribute("particlePhase", phase);
  const batch = new T6.InstancedMesh(geo, material, count);
  batch.name = "Explosion / " + name;
  batch.frustumCulled = false;
  batch.renderOrder = order;
  batch.instanceMatrix.setUsage(T6.DynamicDrawUsage);
  parent.add(batch);
  const right = new T6.Vector3(), up = new T6.Vector3(), z = new T6.Vector3();
  const x = new T6.Vector3(), y = new T6.Vector3(), matrix = new T6.Matrix4();
  let used = 0;
  function reset(camera) {
    used = 0;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    z.setFromMatrixColumn(camera.matrixWorld, 2);
  }
  function push(p, w, h, a, alpha, r = 1, g = 1, b = 1, seed = 0) {
    if (alpha <= 1e-4 || used >= count) return;
    const c = Math.cos(a), s = Math.sin(a);
    x.copy(right).multiplyScalar(c * w).addScaledVector(up, s * w);
    y.copy(up).multiplyScalar(c * h).addScaledVector(right, -s * h);
    matrix.makeBasis(x, y, z).setPosition(p);
    batch.setMatrixAt(used, matrix);
    tint.setXYZW(used, r, g, b, alpha);
    if (seeds) phase.setX(used, seed);
    used++;
  }
  function finish() {
    batch.visible = used > 0;
    batch.count = used;
    if (!used) return;
    batch.instanceMatrix.needsUpdate = true;
    tint.needsUpdate = true;
    if (seeds) phase.needsUpdate = true;
  }
  return { right, up, reset, push, finish, batch };
}
function sprites(parent, tex, kind, count) {
  const art = texture5(tex[kind]);
  const smoke = kind === "Smoke";
  const low = kind === "Glow" ? new T6.Vector4(1, 1, 1, 0) : smoke ? new T6.Vector4(0.03, 8e-3, 8e-3, 0) : new T6.Vector4(1, 0.3, 0.04, kind === "SkyStar" ? 0.05 : 0.2);
  const high = kind === "Glow" ? new T6.Vector4(1, 1, 1, 1) : smoke ? new T6.Vector4(0.16, 0.03, 0.02, 1) : kind === "SkyStar" ? new T6.Vector4(1.3, 1.17, 0.91, 0.6) : new T6.Vector4(1.2, 1.08, 0.84, 0.8);
  const m = surface(
    spriteProgram(
      uv4(),
      art,
      art,
      uniform5(low),
      uniform5(high),
      attribute3("particleTint", "vec4"),
      uniform5(smoke ? 1 : 0)
    )
  );
  return cards(parent, kind, count, smoke ? 2994 : 3100, m);
}
function emissionTime(index, rate, duration, end) {
  const n = (index + 1) / (rate * duration), span = end - 0.34;
  if (n <= 0.34) return n * duration;
  if (n > 0.34 + 0.5 * span) return Infinity;
  let lo = 0, hi = 1;
  for (let i = 0; i < 16; i++) {
    const u = 0.5 * (lo + hi);
    if (0.34 + span * (u - u ** 3 + 0.5 * u ** 4) < n) lo = u;
    else hi = u;
  }
  return duration * (0.34 + span * (lo + hi) * 0.5);
}
function scatter(timing) {
  const rnd = random(17341);
  const range = (lo, hi) => lo + (hi - lo) * rnd();
  const bank = [];
  function emit(src, clock, count, start, rate, minLife, maxLife, minSize, maxSize) {
    for (let i = 0; i < count; i++) {
      let disc = function(radius, thick, y, speed, lift) {
        const r = radius * Math.sqrt(range((1 - thick) ** 2, 1));
        p.set(Math.cos(a) * r, y, Math.sin(a) * r);
        v.set(Math.cos(a) * speed, lift, Math.sin(a) * speed);
      }, sphere = function(radius, thick, y, speed) {
        const z = range(-1, 1), r = Math.sqrt(1 - z * z);
        v.set(Math.cos(a) * r, z, Math.sin(a) * r);
        p.copy(v).multiplyScalar(radius * Math.cbrt(range((1 - thick) ** 3, 1)));
        p.y += y;
        v.multiplyScalar(speed);
      };
      const born = start + (src === "float" ? emissionTime(i, rate, 8, 0.79) : src === "haze" ? emissionTime(i, rate, 7, 0.64) : rate > 0 ? (i + 0.5) / rate : 0);
      if (!Number.isFinite(born)) break;
      const life = range(minLife, maxLife), size = range(minSize, maxSize);
      const p = new T6.Vector3(), v = new T6.Vector3();
      const a = rnd() * TAU;
      let angle = 0, spin = 0, stretch = 0;
      switch (src) {
        case "gather":
          sphere(0.9, 0.1, 0, range(-2.6, -1.6));
          stretch = 0.06;
          break;
        case "motes":
          disc(24, 0.2, 62, 0, 6);
          break;
        case "orb":
          sphere(1.2 * 1.6, 1, 78 * (1 - sat(born / 0.26) ** 2), range(2, 7) * 1.6);
          break;
        case "rays":
        case "tear": {
          const fire = src === "rays";
          const r = Math.sqrt(rnd()), speed = fire ? range(130, 240) : range(110, 200);
          const slope = Math.atan(Math.tan((fire ? 82 : 75) * RAD) * r);
          p.set(3 * r * Math.cos(a), fire ? 1 : 2, 3 * r * Math.sin(a));
          v.set(Math.sin(slope) * Math.cos(a), Math.cos(slope), Math.sin(slope) * Math.sin(a)).multiplyScalar(
            speed
          );
          stretch = 0.12;
          break;
        }
        case "embers":
          sphere(14.4, 1, 3, range(14, 40));
          stretch = 0.04;
          break;
        case "smoke":
        case "columnSmoke":
          sphere(14.4, 1, src === "smoke" ? 8 : 2, range(2, 5));
          v.y += 6;
          angle = rnd() * TAU;
          spin = range(-20, 20) * RAD;
          break;
        case "flow":
          disc(10.3, 0.8, 1, range(5, 27), 134);
          stretch = 0.015;
          break;
        case "after":
          p.set(range(-4.55, 4.55), range(0, 100), range(-4.55, 4.55));
          v.y = 9;
          break;
        case "float":
          disc(19.2, 1, 0.4, 0, 4);
          break;
        case "haze":
          disc(14.4, 1, 2, 0, 3.5);
          angle = rnd() * TAU;
          spin = range(-12, 12) * RAD;
          break;
        case "cinder": {
          const r = Math.sqrt(rnd()), slope = 38 * RAD * r, speed = 4 * range(4, 11);
          p.set(1.4 * r * Math.cos(a), 0.08 - timing.target.y, 1.4 * r * Math.sin(a));
          v.set(Math.cos(a) * Math.sin(slope), Math.cos(slope), Math.sin(a) * Math.sin(slope)).multiplyScalar(
            speed
          );
          stretch = 0.04;
          break;
        }
      }
      const spread = src === "motes" ? timing.art.sealSpan : src === "columnSmoke" || src === "flow" || src === "after" ? timing.art.plumeWidth : src === "smoke" || src === "embers" ? timing.art.fireball : 1;
      p.x *= spread;
      p.z *= spread;
      v.x *= spread;
      v.z *= spread;
      const yaw = clock === "fire" ? timing.rotations.dome : clock === "jet" ? timing.rotations.plume : 0;
      if (yaw) {
        p.applyAxisAngle(T6.Object3D.DEFAULT_UP, yaw);
        v.applyAxisAngle(T6.Object3D.DEFAULT_UP, yaw);
      }
      bank.push({ src, clock, born, life, size, p, v, angle, spin, stretch, seed: rnd() * TAU });
    }
  }
  const active = timing.land - timing.confirm;
  emit("gather", "cast", Math.floor(active * 34), 0, 34, 0.3, 0.45, 0.03, 0.06);
  emit("motes", "cast", Math.floor(active * 40), 0, 40, 0.9, 1.6, 0.3, 0.7);
  emit("orb", "fall", Math.floor(0.26 * 260), 0, 260, 0.2, 0.4, 0.48, 1.12);
  emit("rays", "fire", 50, 0, 0, 0.18, 0.32, 0.7, 1.5);
  emit("embers", "fire", 70, 0.05, 0, 0.8, 1.7, 0.25, 0.6);
  emit("smoke", "fire", 7, 0.8, 0, 1.4, 2.2, 16, 26);
  emit("smoke", "fire", 6, 1.05, 0, 1.4, 2.2, 16, 26);
  emit("tear", "jet", 44, 0, 0, 0.18, 0.3, 0.7, 1.4);
  emit("flow", "jet", 358, 0, 239, 0.36, 0.94, 0.095, 0.29);
  emit("columnSmoke", "jet", 9, 0.06, 0, 1.4, 2.2, 17.28, 28.08);
  emit("columnSmoke", "jet", 5, 0.5, 0, 1.4, 2.2, 17.28, 28.08);
  emit("after", "jet", 70, 1.681, 0, 1.4, 2.8, 0.3, 0.7);
  emit("after", "jet", 60, 1.881, 0, 1.4, 2.8, 0.3, 0.7);
  emit("float", "pit", 352, 1, 44, 1.8, 3.2, 0.044, 0.158);
  emit("haze", "pit", 18, 1.6, 2.5, 3, 4.5, 9, 16);
  emit("cinder", "pit", 9, 0, 0, 0.25, 0.6, 0.16, 0.36);
  return bank;
}
function palmEnergy({ cast, fall }) {
  return smooth(0, 0.2, cast) * (1 + 0.31 * smooth(1.44, 1.72, cast) + 0.07 * Math.sin(cast * 13)) * (1 - smooth(0, 0.26, fall));
}
function particles(root, tex, timing) {
  const cinderHand = uniform5(new T6.Vector3());
  const cinderDrop = uniform5(new T6.Vector3());
  const quad = new T6.PlaneGeometry(1, 1);
  const hand = mesh(root, "Solar limb", 3005, quad, surface(coronaProgram(uv4(), cinderHand)));
  const drop = mesh(root, "Falling corona", 3005, quad, surface(coronaProgram(uv4(), cinderDrop)));
  const spark = sprites(root, tex, "Spark", 512);
  const smoke = sprites(root, tex, "Smoke", 48);
  const glow = sprites(root, tex, "Glow", 24);
  const star = sprites(root, tex, "SkyStar", 12);
  const bank = scatter(timing);
  const batches = [spark, smoke, glow, star];
  const p = new T6.Vector3(), v = new T6.Vector3(), up = new T6.Vector3(0, 1, 0);
  const handPos = new T6.Vector3(), orbPos = new T6.Vector3();
  function core(p2, amount, size) {
    glow.push(p2, size, size, 0, amount, 3.6, 3.24, 2.52);
  }
  function red(p2, amount, size) {
    glow.push(p2, size, size, 0, amount, 1.584, 0.14784, 0.04224);
  }
  function flash(p2, amount, size, roll, gain) {
    star.push(p2, size, size, roll, amount, gain, gain, gain);
  }
  return (f, time) => {
    const { cast, fall, land, fire, jet } = time;
    for (const batch of batches) batch.reset(f.camera);
    handPos.copy(f.bones.RightHand ?? f.hero).sub(timing.target);
    handPos.y += 0.12;
    hand.visible = cast >= 0 && land < 0;
    if (hand.visible) {
      const energy = palmEnergy(time);
      hand.position.copy(handPos);
      hand.quaternion.copy(f.camera.quaternion);
      hand.scale.setScalar(0.35 + 0.39 * energy);
      cinderHand.value.set(energy, cast, 0.14);
    }
    if (cast >= 0 && fire < 0.1) {
      const age = cast * 30;
      for (let i = 0; i < 3; i++) {
        const serial = Math.floor(age) - i;
        if (serial <= 0 || fire >= 0 && (timing.land - timing.confirm) * 30 < serial) continue;
        const s = 0.65 + 0.1 * Math.sin(serial * 3.78);
        glow.push(handPos, s, s, 0, 0.49, 2.52, 0.756, 0.1008);
        if (age - serial < 2.4) core(handPos, 0.79, 0.2 + 0.04 * Math.sin(serial * 6.07));
      }
    }
    drop.visible = fall >= 0 && land < 0;
    if (drop.visible) {
      const k = sat(fall / 0.26);
      const travel = smooth(0, 0.32, k);
      orbPos.set(0, 78 * (1 - k * k), 0);
      drop.position.copy(orbPos);
      drop.quaternion.copy(f.camera.quaternion);
      drop.scale.setScalar((9.4 + 3.4 * travel) * 1.6);
      cinderDrop.value.set(0.74 + 0.48 * travel, k * 0.26, k * 0.65);
      const age = fall * 40;
      for (let i = 0; i < 4; i++) {
        const serial = Math.floor(age) - i;
        if (serial <= 0 || age - serial >= 3.2) continue;
        const wave = Math.sin(7.83 * serial);
        red(orbPos, 0.58, (16 + wave) * 1.6);
        core(orbPos, 0.46, (4.6 + 0.4 * wave) * 1.6);
        flash(orbPos, 0.2, (22 + 2 * wave) * 1.6, 0, 6);
        flash(orbPos, 0.29, (10 + wave) * 1.6, 0.25 * Math.PI, 6);
      }
    }
    if (fire >= 0 && fire < 0.16) {
      p.set(0, 1.5, 0);
      flash(p, 1 - fire / 0.07, 96, 0, 7);
      red(p, 1 - fire / 0.16, 57.6);
    }
    if (jet >= 0 && jet < 0.09) flash(p.set(0, 6, 0), 1 - jet / 0.09, 62.4, 0, 7);
    for (const row of bank) {
      const { src, clock, born, life, size, stretch, seed } = row;
      const age = time[clock] - born;
      if (age < 0 || age >= life) continue;
      if (src === "motes" && fire >= 0.35 || src === "gather" && fire >= 0.3 || src === "orb" && land >= 0)
        continue;
      const u = age / life;
      p.copy(row.p);
      v.copy(row.v);
      let alpha = 1 - sat((u - 0.6) / 0.4);
      if (src === "cinder") {
        const drag = Math.exp(-1.5 * age), travel = (1 - drag) / 1.5, gravity = 1.3 * 9.81 / 1.5;
        p.addScaledVector(v, travel).y -= gravity * (age - travel);
        v.multiplyScalar(drag).y -= gravity * (1 - drag);
        alpha = sat(2 - 2 * u);
      } else if (src === "embers") {
        const drag = Math.exp(-1.2 * age);
        p.addScaledVector(v, (1 - drag) / 1.2);
        p.y -= 2.45 * age * age;
        v.multiplyScalar(drag).y -= 4.9 * age;
      } else p.addScaledVector(v, age);
      if (src === "gather") {
        p.add(handPos);
        alpha = sat(u / 0.3) * sat((1 - u) / 0.7);
      } else if (src === "motes") {
        p.applyAxisAngle(up, timing.rotations.tower);
        alpha = sat(u / 0.2) * sat((1 - u) / 0.8);
      } else if (src === "orb") alpha = 1 - u;
      else if (src === "flow") {
        p.applyAxisAngle(up, age * 1.7);
        v.applyAxisAngle(up, age * 1.7);
        v.x += p.z * 1.7;
        v.z -= p.x * 1.7;
        p.x += Math.sin(age * 12 + seed) * 1.34;
        p.z += Math.cos(age * 8.6 + seed) * 1.64;
        alpha = sat((1 - u) / 0.3);
      } else if (src === "after" || src === "float") {
        const after = src === "after";
        p.x += Math.sin(age * 3.6 + seed) * 1.18 + Math.cos(age * 1.8 + seed) * 0.8;
        p.z += Math.cos(age * 2.2 + seed) * 1.5;
        p.y += Math.sin(age * 5.9 + seed) * 0.55;
        alpha = after ? sat(u / 0.1) * (1 - 0.2 * sat((u - 0.1) / 0.5)) * sat((1 - u) / 0.4) : sat(u / 0.15) * (1 - 0.3 * sat((u - 0.15) / 0.55)) * sat((1 - u) / 0.3);
      } else if (src === "smoke" || src === "columnSmoke" || src === "haze") {
        const haze = src === "haze";
        const w = size * (haze ? 0.5 + 0.9 * u : 0.6 + 0.7 * u);
        alpha = haze ? sat(u / 0.2) * (0.5 - 0.15 * sat((u - 0.2) / 0.4)) * sat((1 - u) / 0.4) : sat(u / 0.15) * (0.8 - 0.2 * sat((u - 0.15) / 0.45)) * sat((1 - u) / 0.4);
        smoke.push(
          p,
          w,
          w,
          row.angle + row.spin * age,
          alpha * timing.art.smokeOpacity,
          haze ? 0.74 : 1,
          0.97,
          1
        );
        continue;
      }
      let angle = 0, length = size;
      if (stretch > 0) {
        const vx = v.dot(spark.right), vy = v.dot(spark.up);
        angle = Math.atan2(vy, vx);
        length = Math.max(
          size * 0.2,
          Math.hypot(vx, vy) * stretch + (src === "gather" ? size * 0.2 : src === "cinder" ? size * 2.2 : 0)
        );
        p.addScaledVector(spark.right, -0.33 * length * Math.cos(angle)).addScaledVector(
          spark.up,
          -0.33 * length * Math.sin(angle)
        );
      }
      const ray = src === "rays" || src === "tear";
      if (src === "cinder") spark.push(p, length, size, angle, alpha, 1.568, 0.8576, 0.8072);
      else spark.push(p, length, size * (ray ? 0.81 : 1), angle, alpha * (ray ? 0.86 : 1), 4.5, 4.5, 4.5);
    }
    for (const batch of batches) batch.finish();
  };
}

// gallery:impact.ts
import * as T7 from "three/webgpu";
import { attribute as attribute4, positionView as positionView3, uniform as uniform6, uv as uv5, vec4 as vec42, wgslFn as wgslFn6 } from "three/tsl";
var dustProgram = wgslFn6(`
fn strikeFront(coord:vec2f,tint:vec4f,t:f32,eyeDepth:f32,wallDepth:f32)->vec4f {
  let p=coord*2.-vec2f(1.);
  let r=dot(p,p);
  let st=p*1.97+vec2f(t);
  let n=shiftNoise(st);
  let w=shiftNoise(st*2.3+vec2f(n-t*.32));
  let field=.56*n+.31*w+.13*shiftNoise(st*6.8-vec2f(w));
  let a=saturate(1.-r)*smoothstep(.04,.61,field-.35*r)*tint.a
        *saturate((wallDepth-eyeDepth)*1.1)*smoothstep(.7,3.,eyeDepth);
  return vec4f(tint.rgb*(.49+field+.37*p.y)*a,a);
}
fn shiftHash(i:vec2f)->f32 {
  let p=fract(vec3f(i,7.3)*.3183099+vec3f(.1))*17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn shiftNoise(p:vec2f)->f32 {
  let i=floor(p); let x=fract(p);
  let f=x*x*(vec2f(3.)-2.*x);
  return mix(mix(shiftHash(i),shiftHash(i+vec2f(1.,0.)),f.x),
             mix(shiftHash(i+vec2f(0.,1.)),shiftHash(i+vec2f(1.)),f.x),f.y);
}`);
var strikeProgram = wgslFn6(`
fn strikeFlash(coord:vec2f,tint:vec4f,kind:f32)->vec4f {
  let p=coord*2.-vec2f(1.);
  let r=dot(p,p);
  let v=select((exp2(-r*9.)+exp2(-r*69.)*3.4)*saturate(1.-r),
                exp2(-p.y*p.y*9.)*saturate(1.-p.x*p.x),kind>.5);
  return vec4f(tint.rgb*v*tint.a,0.);
}`);
function hash(i) {
  let n = Math.imul(i, 747796405) + 2891336453 >>> 0;
  n = Math.imul(n ^ n >>> 16, 2246822519);
  return (n & 65535) / 65536;
}
function dust(root, timing, bed) {
  const plume = surface(
    dustProgram(
      uv5(),
      attribute4("particleTint", "vec4"),
      attribute4("particlePhase", "float"),
      positionView3.z.negate(),
      sceneDepth
    )
  );
  const ash = cards(root, "Impact dust", 38, 3007, plume, true);
  const ray = cards(
    root,
    "Strike front",
    15,
    3008,
    surface(strikeProgram(uv5(), attribute4("particleTint", "vec4"), attribute4("particlePhase", "float"))),
    true
  );
  ash.batch.layers.set(2);
  ray.batch.layers.set(2);
  const p = new T7.Vector3(), dir = new T7.Vector3();
  return (f, { pit }) => {
    ash.reset(f.camera);
    ray.reset(f.camera);
    if (pit >= 0 && pit < 1.57) {
      const u = pit / 1.57, v = 1 - Math.exp(-u * 4.7);
      const alpha = 0.79 * (1 - u * u) * sat(u * 20), blend = 0.56 * (1 - v);
      const flash = Math.exp(-u * 8.4);
      const size = 6.4 * (0.51 + 0.49 * flash);
      ray.push(p.set(0, 0, 0), size, size, 0, flash * (1 - u) * 3.7, 1, 0.6656, 0.5798, 0);
      for (let i = 0; i < 38; i++) {
        const seed = 17 + i * 13, g = hash(seed), h = hash(seed + 5);
        const theta = (i + h * 0.63) * TAU / 38;
        const r = 24 * (0.15 + v * (0.76 + 0.32 * h));
        const s = 24 * (0.08 + 0.19 * v) * (0.73 + 0.56 * g);
        p.set(r * Math.cos(theta), s * (0.24 + u * g) - timing.target.y, -r * Math.sin(theta));
        p.y += bed.height(p.x, -p.z);
        ash.push(
          p,
          s * 2.84,
          s * 3.34,
          0,
          alpha,
          0.23 + 0.77 * blend,
          0.247 - 7e-3 * blend,
          0.285 - 0.24 * blend,
          seed % 31 + pit * 0.85
        );
      }
      for (let j = 0; j < 14; j++) {
        const seed = 17 + j * 37, h = hash(seed), g = hash(seed + 1), b = hash(seed + 2);
        const a = j * 2.4 + g * 0.71;
        dir.set(Math.cos(a), g * 1.3, -Math.sin(a)).normalize();
        const r = 24 * (0.26 + 0.83 * b), length = r * 0.03 * (1 - 0.72 * u);
        p.copy(dir).multiplyScalar(r * u * (1.68 - 0.68 * u) + 0.5 * length);
        p.y -= u * u * 3;
        const vx = dir.dot(ray.right), vy = dir.dot(ray.up);
        ray.push(
          p,
          length * Math.hypot(vx, vy),
          2 * (0.042 + 0.055 * h),
          Math.atan2(vy, vx),
          (1.1 + g * 5.3) * (1 - u) ** 2 * 1.15,
          1,
          0.24,
          0.045,
          1
        );
      }
    }
    ash.finish();
    ray.finish();
  };
}
function rockGeometry(seed) {
  const rng = random(seed);
  const pts = [];
  for (let i = 0; i < 11; i++) {
    const y = rng() * 2 - 1, a = rng() * 6.2832, s = Math.sqrt(1 - y * y);
    pts.push(
      new T7.Vector3(s * Math.cos(a), y * 0.68, -s * Math.sin(a) * 0.85).multiplyScalar(0.34 + 0.16 * rng())
    );
  }
  const positions = [];
  const n = new T7.Vector3(), temp = new T7.Vector3();
  for (let a = 0; a < 11; a++)
    for (let b = a + 1; b < 11; b++)
      for (let c = b + 1; c < 11; c++) {
        n.subVectors(pts[b], pts[a]).cross(temp.subVectors(pts[c], pts[a]));
        if (n.lengthSq() < 1e-8) continue;
        n.normalize();
        let front = false, back = false;
        for (let i = 0; i < 11; i++) {
          if (i === a || i === b || i === c) continue;
          const d = n.dot(temp.subVectors(pts[i], pts[a]));
          if (d > 1e-5) front = true;
          if (d < -1e-5) back = true;
        }
        if (front && back) continue;
        positions.push(...pts[a].toArray(), ...pts[front ? c : b].toArray(), ...pts[front ? b : c].toArray());
      }
  const geo = new T7.BufferGeometry();
  geo.setAttribute("position", new T7.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
function stones(root, timing) {
  const material = surface(vec42(0.1, 0.035, 0.02, 1), T7.FrontSide);
  const batches = [1, 2].map((i) => {
    const batch = new T7.InstancedMesh(rockGeometry(i), material, 32);
    batch.name = "Explosion / Debris " + i;
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(T7.DynamicDrawUsage);
    batch.renderOrder = 3003;
    root.add(batch);
    return batch;
  });
  const rng = random(271991);
  const spin = () => new T7.Vector3(rng(), rng(), rng());
  const bank = Array.from({ length: 36 }, (_, i) => {
    const lift = i >= 16, big = i < 8;
    const born = lift ? Math.max(0, i - 21) / 10 : big ? 0.02 : 0.04;
    const life = lift ? 1.1 + 0.8 * rng() : big ? 1.3 + 0.9 * rng() : 1.2 + 0.8 * rng();
    const size = lift ? 1 + 1.8 * rng() : big ? 2.2 + 2.8 * rng() : 1.4 + 2 * rng();
    const a = rng() * TAU, u = Math.sqrt(rng());
    const r = lift ? 15.4 * Math.sqrt(0.16 + 0.84 * u * u) : (big ? 12 : 14.4) * u;
    const angle = Math.atan(u * Math.tan((big ? 50 : 62) * RAD));
    const speed = big ? 26 + 26 * rng() : 22 + 24 * rng();
    const vr = lift ? 2 * rng() : speed * Math.sin(angle);
    const vz = lift ? 22 : speed * Math.cos(angle);
    return {
      born,
      life,
      size,
      a,
      r,
      vr,
      vz,
      lift,
      batch: batches[!lift && !big ? 1 : 0],
      angular: spin().multiplyScalar(6).addScalar(-3),
      rotation: spin().multiplyScalar(TAU)
    };
  });
  const obj = new T7.Object3D();
  const shrink = curve(0, 1, 0.85, 1, 1, 0);
  const rising = curve(0, 0.2, 0.2, 1, 0.8, 1, 1, 0);
  return (_, { fire, jet }) => {
    for (const batch of batches) batch.count = 0;
    if (timing.art.debrisSize <= 0) {
      for (const batch of batches) batch.visible = false;
      return;
    }
    for (const row of bank) {
      const { lift, born, life, a, r, vr, vz, angular, rotation, size, batch } = row;
      const t = (lift ? jet : fire) - born;
      if (t < 0 || t >= life) continue;
      const theta = a + (lift ? 1.2 * t - timing.rotations.plume : -timing.rotations.dome);
      const dist = r + vr * t;
      obj.position.set(
        Math.sin(theta) * dist,
        (lift ? 0.6 : 1) + vz * t - (lift ? 0 : 14.715 * t * t),
        -Math.cos(theta) * dist
      );
      obj.rotation.set(rotation.x + t * angular.x, rotation.y + t * angular.y, rotation.z + t * angular.z);
      obj.scale.setScalar(size * (lift ? rising(t / life) : shrink(t / life)) * timing.art.debrisSize);
      obj.updateMatrix();
      batch.setMatrixAt(batch.count++, obj.matrix);
    }
    for (const batch of batches) {
      batch.visible = batch.count > 0;
      if (batch.visible) batch.instanceMatrix.needsUpdate = true;
    }
  };
}
var washProgram = wgslFn6(`
fn chromaWash(coord:vec2f,settings:vec2f)->vec4f {
  let p=coord*2.-vec2f(1.);
  let t=2.5*settings.x;
  let r=length(p);
  let drift=vec2f(.13,-.21)*t;
  let n=grain(p*4.6+drift)*.66+grain(p*12.5-drift)*.34-.5;
  let phase=atan2(p.y,p.x+.00001)*6.+r*4.+t;
  let lobe=.5+.5*cos(phase+n*1.4);
  let d=r*(1.13-.23*lobe)+.04*abs(sin(phase*1.5))-n*.24;
  let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
  let pool=1.-smoothstep(.34,.75,d);
  let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
  let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
  let haze=max(0.,mix(r,d,.27));
  let falloff=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
  let mask=falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n);
  let c=mix(vec3f(.086,.005,.012),vec3f(.38,.025,.003),saturate(.24+.21*lip+.12*vein+.13*n));
  return vec4f(c,1.)*(mask*settings.y*.385);
}
fn grainHash(p:vec2f)->f32 {
  var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
  a+=vec3f(dot(a,a.yzx+vec3f(19.19)));
  return fract((a.x+a.y)*a.z);
}
fn grain(p:vec2f)->f32 {
  let i=floor(p);let x=fract(p);
  let f=x*x*(vec2f(3.)-2.*x);
  return mix(mix(grainHash(i),grainHash(i+vec2f(1.,0.)),f.x),
             mix(grainHash(i+vec2f(0.,1.)),grainHash(i+vec2f(1.)),f.x),f.y);
}`);
function wash(root, timing) {
  const quad = new T7.PlaneGeometry(2, 2);
  const floorControl = uniform6(new T7.Vector2()), airControl = uniform6(new T7.Vector2());
  const ground = mesh(root, "Magma wash", 2905, quad, surface(washProgram(uv5(), floorControl)));
  const air = mesh(root, "Heat haze", 2905, quad, surface(washProgram(uv5(), airControl)));
  ground.layers.set(2);
  air.layers.set(2);
  ground.rotation.x = -Math.PI / 2;
  const forward = new T7.Vector3(), p = new T7.Vector3();
  return (f, { t, cast, jet }) => {
    const open = smooth(0, 1.7, cast), tail = 1 - smooth(0.594, 1.35, jet);
    const enter = smooth(0, 0.19, t);
    ground.visible = enter * tail > 5e-3;
    air.visible = open * tail > 5e-3;
    if (ground.visible) {
      const point = cast < 0 ? f.marks.point ?? f.aim : timing.target;
      ground.position.copy(point).sub(timing.target).y += 0.1;
      ground.scale.setScalar(24 * (1.43 + 0.26 * open));
      floorControl.value.set(t, enter * tail * (0.69 + 0.21 * open));
    }
    if (air.visible) {
      const camera = f.camera;
      camera.getWorldDirection(forward);
      p.copy(timing.target).sub(camera.position).y += 12;
      const d = p.dot(forward);
      const k = sat(d * Math.tan(camera.fov * RAD * 0.5) * 1.16 / (24 * 1.36 * 0.99));
      air.position.set(0, 12, 0).addScaledVector(forward, 0.08 * 24 * 1.36 * 0.99 * k);
      air.quaternion.copy(camera.quaternion);
      air.scale.set(24 * 1.47 * 1.12 * k, 24 * 1.36 * 0.99 * k, 1);
      airControl.value.set(t, 0.83 * open * tail * smooth(0.09, 0.48, k));
      air.visible = k > 0.09;
    }
  };
}
function impact(root, timing, bed) {
  const debris = stones(root, timing), front = dust(root, timing, bed), tint = wash(root, timing);
  return (f, time) => {
    tint(f, time);
    front(f, time);
    debris(f, time);
  };
}

// gallery:optics.ts
import * as T8 from "three/webgpu";
import { positionLocal as positionLocal2, screenCoordinate as screenCoordinate3, screenUV, uniform as uniform7, vec4 as vec43, viewportTexture, wgslFn as wgslFn7 } from "three/tsl";
var lensProgram = wgslFn7(`
fn explosionLens(
  screen:vec2f, pixel:vec2f, frame:texture_2d<f32>, bilinear:sampler, wall:f32,
  params:vec4f, blur:vec3f, ripple:vec4f, hole:vec3f, phase:vec3f,
  ends:mat4x4f, shapes:mat4x4f, depths:mat4x4f, shelter:vec4f
)->vec4f {
  let aspect=vec2f(params.x,1.);
  let p=screen*aspect;
  var coord=screen;
  var offset=vec2f(0.);
  if(ripple.w>0.){
    let d=(screen-ripple.xy)*aspect;
    let r=length(d)+1e-5;
    let x=(r-ripple.z)/max(params.y,1.e-4);
    coord-=d/r/aspect*(x*exp(-x*x)*2.33*ripple.w);
    let ratio=r/max(.0001,ripple.z);
    if(ripple.w>.004 && ripple.z>.02 && ratio<1.1 && ratio>.21){
      let n=d/r;
      let cycle=17.*params.z;
      let curl=sin(n.x*12.+cycle)*sin(n.y*16.-.72*cycle);
      let edge=(ratio-.78+.057*curl)*6.;
      let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
      offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
    }
  }
  for(var i=0; i<i32(params.w); i++) {
    let ab=ends[i];
    let s=shapes[i];
    let axis=ab.zw-ab.xy;
    let u=saturate(dot(p-ab.xy,axis)/max(1.e-7,dot(axis,axis)));
    let v=(p-ab.xy-axis*u)/max(.002,mix(s.x,s.y,u));
    let rr=dot(v,v);
    if(rr>=1.){continue;}
    let d=depths[i];
    let front=1./mix(1./d.x,1./d.y,u)-d.z*.72;
    let exposed=smoothstep(front-.54,front+.23,wall);
    let radial=sqrt(max(1.e-7,rr));
    let n=v/radial;
    let clock=s.w;
    let swirl=sin(6.4*v.x+3.6*v.y+u*11.+clock*1.3)*cos(5.8*v.y-2.2*v.x+clock*.87);
    let wave=radial-d.w+.082*swirl;
    let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*(wave-.225)*(wave-.225));
    let heat=sin(17.*v.y+u*31.+clock*1.84+swirl*2.)*.38+.62*swirl;
    let gate=smoothstep(.083,d.w*.71,radial)*(1.-smoothstep(.78,1.,radial));
    offset+=(n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*s.z*(1.-.28*u);
  }
  let edgeDist=min(screen,vec2f(1.)-screen)*aspect;
  var gain=smoothstep(.001,.036,min(edgeDist.x,edgeDist.y));
  if(shelter.w>0.){
    let scale=vec2f(1.,.49)/max(.005,shelter.z);
    let nearActor=(p-shelter.xy)*scale;
    gain*=smoothstep(.61,1.26,min(length(nearActor),length(nearActor+offset*scale)));
  }
  coord+=(offset/aspect)*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
  var c=vec3f(0.);
  if(blur.z>.00001) {
    let delta=coord-blur.xy;
    let s=blur.z*saturate(length(delta)/.4);
    let noise=fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
    let dither=noise*s*.1;
    let a=coord+delta*(dither-.2*s);
    let b=coord+delta*(dither-.08*s);
    let fringe=(coord-vec2f(.5))*(s*.05);
    for(var i=0;i<3;i++) {
      let j=f32(i)*fringe;
      c[i]=(textureSampleLevel(frame,bilinear,a+j,0.)[i]+3.*textureSampleLevel(frame,bilinear,b+j,0.)[i])*.25;
    }
  }else {
    c=textureSampleLevel(frame,bilinear,coord,0.).rgb;
  }
  if(phase.x+phase.y+phase.z>.001){
    let r=length((screen-hole.xy)*aspect)/clamp(hole.z,.062,.67);
    let halo=exp2(-1.8*r*r);
    let centre=exp2(-9.4*r);
    let iris=phase.x*(.31-.23*halo);
    let pulse=.18*phase.x+.72*phase.y+phase.z;
    c*=1.-iris+.39*pulse*halo;
    c+=vec3f(1.,.52,.159)*pulse*(.042+.74*halo+1.45*centre)+vec3f(1.,.9,.79)*centre*phase.z;
  }
  return vec4f(c,1.);
}`);
function optics(root, timing) {
  const lens = viewportTexture();
  const params = uniform7(new T8.Vector4());
  const blur = uniform7(new T8.Vector3());
  const ripple = uniform7(new T8.Vector4());
  const hole = uniform7(new T8.Vector3());
  const phase = uniform7(new T8.Vector3());
  const ends = uniform7(new T8.Matrix4()), shapes = uniform7(new T8.Matrix4()), depths = uniform7(new T8.Matrix4());
  const actor = uniform7(new T8.Vector4());
  const m = surface(
    lensProgram(
      screenUV,
      screenCoordinate3,
      lens,
      lens,
      sceneDepth,
      params,
      blur,
      ripple,
      hole,
      phase,
      ends,
      shapes,
      depths,
      actor
    )
  );
  m.vertexNode = vec43(positionLocal2.xy, 0, 1);
  m.depthTest = false;
  const plane = mesh(root, "Heat and impact lens", 12e3, new T8.PlaneGeometry(2, 2), m);
  plane.layers.set(2);
  plane.frustumCulled = false;
  const targets = /* @__PURE__ */ new Set();
  plane.onBeforeRender = (renderer) => {
    const gpu = renderer;
    targets.add(lens.getTextureForReference(gpu.getRenderTarget() ?? gpu.getCanvasTarget()));
  };
  m.addEventListener("dispose", () => {
    for (const target of targets) target.dispose();
    targets.clear();
  });
  const p = new T8.Vector3(), q = new T8.Vector3(), a = new T8.Vector3(), b = new T8.Vector3();
  return (f, time) => {
    const { t, game, cast, guide, land, pit, jet, fire } = time;
    plane.visible = false;
    if (cast < 0 || jet >= 2.74) return;
    const cam = f.camera;
    const aspect = cam.aspect;
    const focal = 0.5 / Math.tan(cam.fov * RAD * 0.5);
    const at = timing.target;
    function project(out, point, y) {
      q.copy(point);
      q.y += y;
      q.applyMatrix4(cam.matrixWorldInverse);
      const z = -q.z;
      q.applyMatrix4(cam.projectionMatrix);
      out.set(0.5 + 0.5 * q.x, 0.5 - 0.5 * q.y, z);
      return z;
    }
    function pulse(y, strength, age, duration) {
      if (age < 0 || age >= duration || project(p, at, y) < 0.3) return;
      blur.value.set(
        Math.max(-0.5, Math.min(1.5, p.x)),
        Math.max(-0.5, Math.min(1.5, p.y)),
        strength * (1 - age / duration) ** 2
      );
    }
    let width = 0;
    function ring(radius, strength, age, duration) {
      if (age < 0 || age >= duration || project(p, at, 0) < 0.3) return;
      const rr = Math.min(1.6, radius * focal / p.z);
      const f2 = (1 - age / duration) ** 2;
      ripple.value.set(p.x, p.y, rr * (1 - f2), strength * f2);
      width = Math.max(0.012, 0.16 * rr);
    }
    let count = 0;
    function wake(head, tail, radius, power, clock, throat) {
      if (count >= 4 || power < 0.08 || radius <= 0 || project(a, at, head) < 0.65 || project(b, at, tail) < 0.45)
        return;
      const ra = Math.min(0.38, radius * focal / a.z), rb = Math.min(0.38, radius * focal / b.z);
      const r = Math.max(ra, rb);
      if (r < 4e-3) return;
      const strength = Math.min(0.024, 1.96 * power / 1080, 0.29 * r) * sat((a.z - 0.65) / 1.65);
      ends.value.elements.splice(count * 4, 4, a.x * aspect, a.y, b.x * aspect, b.y);
      shapes.value.elements.splice(count * 4, 4, ra, rb, strength, clock);
      depths.value.elements.splice(count * 4, 4, a.z, b.z, radius, throat);
      count++;
    }
    blur.value.set(0, 0, 0);
    ripple.value.set(0, 0, 0, 0);
    phase.value.set(0, 0, 0);
    const advance = 1 / 60;
    if (cast < 0.4) ring(28.8, 0.03, cast + advance, 0.4);
    if (guide >= 0 && guide < 0.3) pulse(78 * 0.76, 0.3, guide + advance, 0.3);
    if (land >= 0 && t < timing.blast) {
      const age = pit < 0 ? land * 0.12 / (timing.strike - timing.land) : 0.12 + pit * 0.1 / (timing.blast - timing.strike);
      const black = t + 1e-6 < timing.warmFlash;
      const invert = !black && age < 0.12;
      if (project(p, at, invert ? 8.7 : 1.5) > 0.3) {
        const radius = (black ? 13.2 : invert ? 20.4 : 24) * focal / p.z;
        hole.value.set(p.x, p.y, radius);
        phase.value.set(black ? 1 : 0, invert ? 1 : 0, age >= 0.12 ? 0.85 * sat((0.22 - age) / 0.1) ** 2 : 0);
      }
    }
    if (fire >= 0 && fire < 1.61) {
      const expand = 1 - Math.exp(-fire * 8.2);
      wake(
        3 + 8 * expand,
        3,
        19.44 * timing.art.fireball * (0.34 + 0.66 * expand),
        10.6 * (1 - smooth(0.44, 1.61, fire)),
        fire * 15,
        0.72
      );
    }
    if (pit >= 0 && pit < 1.57) {
      const unscaled = pit + advance + Math.min(0.115, pit * 5);
      ring(43.2, 0.12, unscaled, 0.45);
      pulse(2, 0.704, unscaled, 0.49);
      const u = pit / 1.57;
      const k = sat(u * 1.85);
      wake(0, 0, 24 * 1.58 * (0.23 + k * (2 - k)), 13.2 * (1 - k * k), pit * 22 + 17, 0.48 + 0.18 * k);
      if (u < 0.81) wake(0, 24 * 0.79, 24 * 0.69, 6 * (1 - u), pit * 13, 0.42);
    }
    if (jet >= 0) {
      const unscaled = jet + advance + Math.min(0.067, Math.max(0, jet - advance) * 1.5);
      ring(24, 0.06, unscaled, 0.45);
      pulse(6, 0.605, unscaled, 0.3);
      const expand = 1 - Math.exp(-jet * 5.8);
      wake(
        4.2 + 60 * expand,
        4.2,
        12 * timing.art.plumeWidth * (0.34 + 0.66 * expand),
        7.4 * (1 - smooth(1.18, 2.74, jet)),
        15 * jet,
        0.67
      );
    }
    actor.value.set(0, 0, 0, 0);
    if (count > 0 && project(p, f.hero, 0.74) > 0.25)
      actor.value.set(p.x * aspect, p.y, Math.min(0.226, 0.57 * focal / p.z), p.z);
    params.value.set(aspect, width, game, count);
    plane.visible = count > 0 || ripple.value.w > 1e-5 || blur.value.z > 1e-5 || phase.value.lengthSq() > 1e-6;
  };
}

// gallery:lighting.ts
import * as T9 from "three/webgpu";
import {
  cameraPosition as cameraPosition3,
  positionWorld as positionWorld2,
  positionView as positionView4,
  screenCoordinate as screenCoordinate4,
  texture as texture6,
  uniform as uniform8,
  wgslFn as wgslFn8
} from "three/tsl";
var fogProgram = wgslFn8(`
fn combustionFog(
  ws:vec3f, eye:vec3f, pixel:vec2f, eyeDepth:f32, wallDepth:f32, win:vec4f, slice:f32,
  cloud:texture_2d<f32>, distant:texture_2d<f32>, rep:sampler, lamps:mat4x4f, colors:mat4x4f, lift:vec4f, wave:vec3f
) -> vec4f {
  let ray=ws-eye;
  let dir=normalize(ray);
  let dist=wallDepth*length(ray)/max(eyeDepth,1.e-4);
  if(eye.y<0. || abs(dir.y)<1.e-4){return vec4f(0.);}
  let a=-eye.y/dir.y;
  let b=(1.4+2.12*lift.w-eye.y)/dir.y;
  let lo=max(min(a,b),0.);
  let hi=min(min(max(a,b),dist),320.);
  if(hi<=lo){return vec4f(0.);}
  let jitter=fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let span=(hi-lo)/64.;
  let across=length(dir.xz)/max(win.w,.001);
  var density=0.;
  var still=0.;
  var sun=0.;
  var bank=0.;
  var center=0.;
  var pressure=0.;
  for(var k=0;k<8;k++) {
    let stepLength=span*(2.*f32(k)+1.);
    let t=lo+span*(f32(k)+jitter)*(f32(k)+jitter);
    let p=eye+dir*t;
    let uv=(vec2f(p.x,-p.z)-win.xy)*win.z;
    let gradient=min(log2(max(stepLength*across,1.)),3.);
    let coord=clamp(uv,vec2f(.019),vec2f(.981));
    let tile=vec2f(5.,2.);
    let i=floor(slice);
    let j=min(i+1.,9.);
    let s=textureSampleLevel(cloud,rep,(coord+vec2f(i%5.,floor(i/5.)))/tile,gradient);
    let e=textureSampleLevel(cloud,rep,(coord+vec2f(j%5.,floor(j/5.)))/tile,gradient);
    let local=mix(s,e,fract(slice));
    let farUV=(vec2f(p.x,-p.z)+vec2f(192.,195.2))*.00244140625;
    let remote=textureSampleLevel(distant,rep,clamp(farUV,vec2f(.005),vec2f(.995)),0.);
    let w=local.b*saturate((.5-max(abs(uv.x-.5),abs(uv.y-.5)))*12.);
    // Strike and Erupt each clear fog for .18 s. Reconstruct the radial
    // outflow, then let density return at ArenaGroundFog's .2/s rate.
    let r=length(p.xz-lift.xy);
    let undisturbed=mix(remote.r*remote.b,local.r,w);
    let oldH=.15+1.25*undisturbed;
    still+=undisturbed*saturate((oldH-p.y)/(.4*oldH))*stepLength;
    let impulse=wave.x*exp(-r*r/(36.*36.))+wave.y*exp(-r*r/(22.5*22.5));
    let d=undisturbed*exp(-impulse);
    let h=.15+1.25*d;
    let rho=d*saturate((h-p.y)/(.4*h))*stepLength;
    density+=rho;
    sun+=rho*mix(remote.g,local.g,w)*(.55+.45*saturate(p.y/h));
    // Mist carried to the edge of the 36 m gust collects just above the
    // water. Only trace through the shallow bank in front of opaque hits.
    let rim=(r-31.)*.112;
    bank+=exp2(-rim*rim)*(.25+.75*d)*saturate((.64+.52*d-p.y)*2.5)*stepLength;
    center+=rho*t;
    let front=(r-31.-4.*lift.z)*.15;
    let high=(p.y-2.45-.31*d+.1*sin(p.x*.43+p.z*.18+lift.z*6.2))*3.25;
    pressure+=exp2(-high*high-front*front)*stepLength*(.52+.48*d);
  }
  let cover=min(.75,1.-exp(-density*.7));
  let point=eye+dir*(center/max(density,.0001));
  var glow=vec3f(0.);
  for(var i=0;i<4;i++) {
    let delta=lamps[i].xyz-point;
    let d=dot(delta,delta);
    let fall=saturate(1.-d*lamps[i].w);
    glow+=colors[i].rgb*(fall*fall/(1.+d)*.35);
  }
  let facing=saturate(dot(dir,normalize(vec3f(lift.x,2.5,lift.y)-eye)));
  let steam=(1.-exp2(-pressure*.31))*pow(facing,23.);
  // The shared stage has already shaded the undisturbed bank. Add only
  // the extra cover of the low mist above the wet reflective floor.
  let hit=eye+dir*dist;
  let radius=length(hit.xz-lift.xy);
  let water=(1.-smoothstep(.01,.16,abs(hit.y)))*smoothstep(17.,24.,radius)*(1.-smoothstep(34.,52.,radius));
  let base=min(.75,1.-exp(-still*saturate(abs(dir.y)*6.+.12)*.7));
  let veil=1.-exp(-.19*bank);
  let alpha=min(.58,saturate((cover-base)/(1.-base))+veil)*water*wave.z;
  let f=saturate(dot(normalize(vec3f(dir.x,.001,dir.z)),normalize(vec3f(0.,185.,-834.4))));
  let haze=vec3f(.0134,.0196,.0245)*2.8+vec3f(.470,.594,.684)*(.14+.4*f*f*f)*sun/max(.0001,density);
  return vec4f(glow*mix(cover,.75,alpha)+vec3f(.82,.192,.071)*steam*lift.w+haze*alpha,alpha);
}`);
function fogVolume(root, h, timing) {
  const maps = {};
  h.scene.traverse((obj) => {
    if (!(obj instanceof T9.Mesh) || obj.material?.name !== "ArenaFloor") return;
    const node = obj.material.colorNode;
    node?.traverse((n) => {
      if ("value" in n && n.value instanceof T9.Texture && ["fog", "fogFar"].includes(n.value.name))
        maps[n.value.name] = n.value;
    });
  });
  if (!maps.fog || !maps.fogFar) return;
  const far = texture6(maps.fogFar), cloud = texture6(maps.fog);
  const { window, slice, lamps, colors } = h.state;
  const lift = uniform8(new T9.Vector4(timing.target.x, timing.target.z, 0, 0));
  const wave = uniform8(new T9.Vector3());
  const mat = surface(
    fogProgram(
      positionWorld2,
      cameraPosition3,
      screenCoordinate4,
      positionView4.z.negate(),
      sceneDepth,
      window,
      slice,
      cloud,
      far,
      cloud,
      lamps,
      colors,
      lift,
      wave
    ),
    T9.BackSide
  );
  mat.depthTest = false;
  const fog = mesh(root, "Ember light in ground fog", 3092, new T9.BoxGeometry(180, 3.6, 180), mat);
  fog.layers.set(2);
  fog.position.set(timing.target.x, 1.8, timing.target.z);
  return { fog, lift, wave };
}
function lighting(root, h, timing, bed) {
  const fog = fogVolume(root, h, timing);
  const flicker = curve(0, 0.8, 0.5, 1, 1, 0.8);
  const fireCurve = curve(0, 0.6, 0.06, 1, 0.5, 0.8, 0.8, 0.6, 1, 0);
  const jetCurve = curve(0, 0.3, 0.08, 1, 0.7, 0.75, 1, 0);
  const pitCurve = curve(0, 0, 0.15, 1, 1, 0);
  const orange = new T9.Color(1, 0.3, 0.04).convertSRGBToLinear();
  const dome = new T9.Color(1, 0.434, 0.112).convertSRGBToLinear();
  const jetColour = new T9.Color(1, 0.55, 0.19).convertSRGBToLinear();
  const ash = new T9.Color(1, 0.39, 0.093).convertSRGBToLinear();
  const reactor = new T9.Color(1, 0.8, 0.6).convertSRGBToLinear();
  const arc = curve(0, 0.3, 0.08, 1, 1, 0);
  const vent = new T9.Color(1, 0.388, 0.072).convertSRGBToLinear();
  const p = timing.target;
  const pos = new T9.Vector3();
  const rng = random(53577);
  const mouths = seams.map(([x, z], i) => {
    rng();
    rng();
    rng();
    rng();
    const u = rng(), v = rng();
    const dx = (x / 512 - 0.5) * 67.2, dz = (z / 512 - 0.5) * 67.2;
    return { i, u, v, at: new T9.Vector3(p.x + dx, 1.29 + bed.height(dx, dz), p.z - dz) };
  }).filter((b) => b.i % 12 === 0);
  const lamps = h.state.lamps.value.elements;
  const colors = h.state.colors.value.elements;
  let channel = 0;
  function add(point, radius, color, power) {
    if (power < 1e-3 || channel >= 16) return;
    point.toArray(lamps, channel);
    lamps[channel + 3] = 1 / (radius * radius);
    colors[channel] = color.r * power;
    colors[channel + 1] = color.g * power;
    colors[channel + 2] = color.b * power;
    channel += 4;
  }
  function bounce(rising, age) {
    const len = rising ? 2.05 : 1.6;
    if (age < 0 || age >= len) return;
    const k = age / len;
    const swell = smooth(0, rising ? 0.44 : 0.86, age);
    const amp = rising ? 1.9 : 1.1;
    const y = rising ? 4.8 + 6.4 * swell : 4.1 + 5.5 * swell;
    const x = amp * Math.sin(age * 5.3), z = -amp * Math.cos(age * 4.6);
    const yaw = rising ? timing.rotations.plume : timing.rotations.dome;
    pos.set(x, y, z).applyAxisAngle(T9.Object3D.DEFAULT_UP, yaw).add(p);
    const power = (rising ? 508 * jetCurve(k) : 435 * fireCurve(k)) * (1 + 0.146 * Math.sin(17.4 * age) + 0.082 * Math.sin(26.1 * age));
    add(pos, rising ? 74 : 88, rising ? jetColour : dome, power);
  }
  return (f, time) => {
    channel = 0;
    const { cast, fire, jet, pit } = time;
    if (cast >= 0 && fire < 0.25) {
      pos.copy(f.bones.RightHand ?? f.hero).y += 0.12;
      add(pos, 5, orange, (1.8 + 4.35 * palmEnergy(time)) * flicker(cast % 1) * sat(1 - fire / 0.25));
    }
    bounce(false, fire);
    bounce(true, jet);
    for (const hit of timing.kills) {
      const u = (time.t - hit.time) / 0.45;
      if (u >= 0 && u < 1) add(pos.copy(p).add(hit.point), 26, reactor, 30 * arc(u));
    }
    if (pit >= 0 && pit < 9) {
      add(pos.copy(p).setY(p.y + 3), 36, ash, 79 * pitCurve(pit / 9));
      for (const { at, u, v } of mouths) {
        const heat = smooth(0.79, 1.68, pit - 0.47 * u) * (1 - smooth(3.73, 7.21, pit - 2.61 * v));
        add(
          at,
          8.6,
          vent,
          heat * (10.3 + 3.6 * Math.sin(pit * 12.1 + v * 31) + 2.2 * Math.sin(pit * 17.37 + u * 12))
        );
      }
    }
    h.state.charge.value = channel > 0 ? 1e-4 : 0;
    if (fog) {
      const residual = smooth(0.4, 1.6, jet) * (1 - smooth(7.2, 9.1, pit));
      fog.fog.visible = channel > 0 && fire >= 0 || residual > 1e-3;
      fog.lift.value.z = sat(fire / 1.35);
      fog.lift.value.w = smooth(0.035, 0.116, fire) * (1 - smooth(0.62, 1.52, fire));
      const impulse = (age) => Math.min(0.18, Math.max(0, age)) * 1.6 * Math.exp(-0.2 * Math.max(0, age - 0.18));
      fog.wave.value.set(0.5 * impulse(pit), 0.48 * impulse(jet), residual);
    }
  };
}

// gallery:terrain.ts
import * as T11 from "three/webgpu";

// gallery:crust.ts
import * as T10 from "three/webgpu";
import {
  attribute as attribute5,
  cameraFar as cameraFar2,
  cameraNear as cameraNear2,
  cameraPosition as cameraPosition4,
  float,
  perspectiveDepthToViewZ as perspectiveDepthToViewZ2,
  positionView as positionView5,
  positionWorld as positionWorld3,
  screenCoordinate as screenCoordinate5,
  texture as texture7,
  viewportDepthTexture as viewportDepthTexture2,
  wgslFn as wgslFn9
} from "three/tsl";
function chip(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), u = x - ix, v = z - iz;
  function corner(i, j) {
    const h = Math.sin((ix + i) * 127.1 + (iz + j) * 311.7) * 43758.5453;
    const a2 = (h - Math.floor(h)) * Math.PI * 2;
    return (u - i) * Math.cos(a2) + (v - j) * Math.sin(a2);
  }
  const fade = (x2) => x2 * x2 * x2 * (x2 * (6 * x2 - 15) + 10);
  const a = fade(u), b = fade(v);
  return 0.67 * ((1 - b) * ((1 - a) * corner(0, 0) + a * corner(1, 0)) + b * ((1 - a) * corner(0, 1) + a * corner(1, 1)));
}
function stamp(at) {
  const elevation = Math.max(0, Math.abs(at.y + 1) - 1.1);
  const radius = Math.max(1.65, 0.87 * Math.sqrt(Math.max(0, 24 * 24 - elevation * elevation)));
  const strength = sat(0.128 + 0.022 * 22 + 0.015 * radius);
  const half = Math.ceil(1.19 * radius) + 2;
  const side = 2 * half + 1, x0 = Math.floor(at.x) - half, z0 = Math.floor(-at.z) - half;
  const map = new Uint8Array(side * side);
  const geo = new T10.BufferGeometry(), idx = [];
  const position = new T10.BufferAttribute(new Float32Array(side * side * 3), 3);
  const soil = new T10.BufferAttribute(new Float32Array(side * side * 4), 4);
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const x = x0 + i, z = z0 + j, k = j * side + i;
      const f = Math.hypot(x - at.x, z + at.z) / radius;
      const d = chip((768 + x) * 0.38, (768 + z) * 0.38);
      map[k] = Math.round(
        255 * sat(strength * smooth(0, 1, (1.02 - f + 0.31 * d) * 1.82) * (1 - 0.21 * f + 0.21 * d))
      );
      position.setXYZ(k, x, -4e-3 - map[k] * (1.48 / 255), -z);
      if (i + 1 < side && j + 1 < side) idx.push(k, k + 1, k + side, k + 1, k + side + 1, k + side);
    }
  function height(dx, dz) {
    const x = dx + at.x - x0, z = dz - at.z - z0;
    const i = Math.floor(x), j = Math.floor(z);
    if (i < 0 || j < 0 || i + 1 >= side || j + 1 >= side) return 0;
    const a = i + j * side, b = a + side, u = x - i, v = z - j;
    const q = u + v <= 1 ? map[a] * (1 - u - v) + map[a + 1] * u + map[b] * v : map[b + 1] * (u + v - 1) + map[a + 1] * (1 - v) + map[b] * (1 - u);
    return -1.48 / 255 * q;
  }
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const k = j * side + i;
      const gx = i > 0 && i + 1 < side ? (map[k + 1] - map[k - 1]) * (1.48 * 0.72 / 255) : 0;
      const gz = j > 0 && j + 1 < side ? (map[k + side] - map[k - side]) * (1.48 * 0.72 / 255) : 0;
      const lit = sat((gx * 0.089136 + 1.44 * 0.235573 + gz * 0.96776) / Math.hypot(gx, 1.44, gz));
      soil.setXYZW(k, x0 + i, z0 + j, 0.74 + 0.61 * lit, map[k] / 255);
    }
  geo.setIndex(idx);
  geo.setAttribute("position", position);
  geo.setAttribute("earth", soil);
  return { geo, half, x: x0 + half, z: -(z0 + half), height };
}
var clearFloor = wgslFn9(`
fn blastFloorMask(sampled:f32, ground:f32)->vec4f {
  if(sampled+.005+.000075*ground<ground){discard;}
  return vec4f(0.);
}`);
var soilProgram = wgslFn9(`
fn blastSoil(prm:vec4f, rawStone:texture_2d<f32>, rep:sampler, eye:vec3f, p:vec3f, screen:vec2f,
             win:vec4f, slice:f32, cloud:texture_2d<f32>, distant:texture_2d<f32>, fog:sampler)->vec4f {
  let xz=prm.xy;
  let depth=prm.w;
  let d=depth*1.35;
  let uv=vec2f(dot(xz,vec2f(.813,.582)),dot(xz,vec2f(-.582,.813)));
  let strata=blastDirt(uv*.83+vec2f(.43,2.13));
  let grit=blastDirt(uv*4.23+strata*2.4);
  let dust=blastDirt(xz*13.47+grit*.53);
  let crack=1.56*(strata-.5)+1.17*(grit-.5)+.67*(dust-.5);
  let lip=(1.-smoothstep(.013,.108,abs(d-.144+.082*crack)))*smoothstep(-.43,.57,crack);
  let wall=vec3f(.009,.012,.022)*(.73+.28*crack)*(.66+.34*saturate(1.-d));
  let exposed=smoothstep(.012,.091,depth);
  let alpha=.89*smoothstep(.012,.32,d)*exposed;
  let raw=textureSample(rawStone,rep,xz*.188-vec2f(.054,-.09)*(.004+depth*1.48)).rgb;
  var c=(wall*alpha+vec3f(.165,.039,.014)*lip*exposed)*prm.z*(.51+raw*vec3f(1.95,2.75,4.61));
  c+=raw*vec3f(.21,.07,.026)*smoothstep(.018,.19,depth)*(.53+.52*grit)*exposed;
  if(exposed<.00001){return vec4f(0.);}
  // The ambient fog in the original floor lies above both exposed rock and
  // water. Integrate just the rock contribution through its local density.
  let ray=p-eye;
  let dist=length(ray);
  let dir=ray/max(.0001,dist);
  let lo=max(0.,(eye.y-1.4)/max(.0001,-dir.y));
  let hi=min(dist,eye.y/max(.0001,-dir.y));
  let stepSize=max(hi-lo,0.)*.25;
  let jitter=fract(52.9829189*fract(dot(screen,vec2f(.06711056,.00583715))));
  let tile=vec2f(5.,2.);
  let i=floor(slice);
  let j=min(i+1.,9.);
  let lod=min(3.,log2(max(1.,stepSize*length(dir.xz)/max(.001,win.w))));
  var density=0.;
  for(var k=0;k<4;k++){
    let q=eye+dir*(lo+stepSize*(f32(k)+jitter));
    let at=vec2f(q.x,-q.z);
    let st=(at-win.xy)*win.z;
    let coords=clamp(st,vec2f(.019),vec2f(.981));
    let s=textureSampleLevel(cloud,fog,(coords+vec2f(i%5.,floor(i/5.)))/tile,lod);
    let e=textureSampleLevel(cloud,fog,(coords+vec2f(j%5.,floor(j/5.)))/tile,lod);
    let local=mix(s,e,fract(slice));
    let remote=textureSampleLevel(distant,fog,clamp((at+vec2f(192.,195.2))/409.6,vec2f(.005),vec2f(.995)),0.);
    let w=local.b*saturate((.5-max(abs(st.x-.5),abs(st.y-.5)))*12.);
    let d=mix(remote.r*remote.b,local.r,w);
    let h=.15+1.25*d;
    density+=stepSize*d*saturate((h-q.y)/(.4*h));
  }
  let cover=min(.75,1.-exp(-density*saturate(abs(dir.y)*6.+.12)*.7));
  let f=saturate(dot(normalize(vec3f(dir.x,.001,dir.z)),normalize(vec3f(0.,185.,-834.4))));
  let sky=vec3f(.0134,.0196,.0245);
  let horizon=sky+vec3f(.470,.594,.684)*(.04+.10*pow(f,3.)+.18*pow(f,14.));
  let amount=.55*(1.-exp(-(.009*exp(-.035*eye.y)*dist+.0032*.0032*dist*dist)));
  c=mix(mix(c,sky*2.8*alpha,cover),horizon*alpha,amount);
  return vec4f(c,alpha);
}
fn blastGrain(st:vec2f)->f32 {
  let p=fract(vec3f(st,7.3)*.3183099+.1)*17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn blastDirt(p:vec2f)->f32 {
  let i=floor(p);
  let k=fract(p);
  let f=k*k*(3.-2.*k);
  return mix(mix(blastGrain(i),blastGrain(i+vec2f(1.,0.)),f.x),
             mix(blastGrain(i+vec2f(0.,1.)),blastGrain(i+1.),f.x),f.y);
}`);
function crust(root, h, bed, maps) {
  const env = {};
  h.scene.traverse((obj) => {
    if (!(obj instanceof T10.Mesh) || obj.material?.name !== "ArenaFloor") return;
    const node = obj.material.colorNode;
    node?.traverse((n) => {
      if ("value" in n && n.value instanceof T10.Texture) env[n.value.name] = n.value;
    });
  });
  const before = viewportDepthTexture2();
  const sampled = perspectiveDepthToViewZ2(before, cameraNear2, cameraFar2).negate();
  const open = surface(clearFloor(sampled, positionView5.z.negate()), T10.FrontSide);
  open.depthWrite = true;
  open.depthFunc = T10.AlwaysDepth;
  open.depthNode = float(1);
  open.colorWrite = false;
  const size = 2 * (bed.half - 1);
  const cut = mesh(root, "Crust opening", 1800, new T10.PlaneGeometry(size, size), open);
  cut.rotation.x = -Math.PI / 2;
  cut.position.set(bed.x, 1e-3, bed.z);
  cut.layers.set(2);
  const targets = /* @__PURE__ */ new Set();
  cut.onBeforeRender = (renderer) => {
    const gpu = renderer;
    targets.add(before.getTextureForReference(gpu.getRenderTarget() ?? gpu.getCanvasTarget()));
  };
  open.addEventListener("dispose", () => {
    for (const target of targets) target.dispose();
    targets.clear();
  });
  const rock = texture7(env.T_RawStone ?? maps.NoiseRidge);
  const fog = texture7(env.fog ?? maps.NoiseRidge), far = texture7(env.fogFar ?? maps.NoiseRidge);
  const mat = surface(
    soilProgram(
      attribute5("earth", "vec4"),
      rock,
      rock,
      cameraPosition4,
      positionWorld3,
      screenCoordinate5,
      h.state.window,
      h.state.slice,
      fog,
      far,
      fog
    ),
    T10.FrontSide
  );
  mat.depthWrite = true;
  const floor = mesh(root, "ImpactCrust", 1801, bed.geo, mat);
  floor.layers.set(2);
  return (f, { pit }) => {
    floor.visible = cut.visible = pit >= 0 && pit < 16 && f.camera.position.y > 1e-3;
  };
}

// gallery:terrain.ts
function nearby(scene, centre) {
  const faces = [];
  const limit = centre.y + 5;
  const matrix = new T11.Matrix4(), world = new T11.Matrix4(), local = new T11.Matrix4();
  const a = new T11.Vector3(), b = new T11.Vector3(), c = new T11.Vector3();
  function collect(geo) {
    const pos = geo.getAttribute("position"), ix = geo.index;
    if (!pos) return;
    const moving = pos instanceof T11.BufferAttribute && pos.usage === T11.DynamicDrawUsage;
    const count = ix ? ix.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(matrix);
      b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(matrix);
      c.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(matrix);
      if (Math.min(a.y, b.y, c.y) > limit || Math.max(a.y, b.y, c.y) < -1.48) continue;
      const loX = Math.min(a.x, b.x, c.x), hiX = Math.max(a.x, b.x, c.x);
      const loZ = -Math.max(a.z, b.z, c.z), hiZ = -Math.min(a.z, b.z, c.z);
      if (loX > centre.x + 38 || hiX < centre.x - 38 || loZ > 38 - centre.z || hiZ < -38 - centre.z) continue;
      const ux = b.x - a.x, uz = a.z - b.z, vx = c.x - a.x, vz = a.z - c.z;
      const determinant = ux * vz - uz * vx;
      if (determinant <= 1e-6) continue;
      faces.push({
        moving,
        x: a.x,
        z: -a.z,
        y: a.y,
        ux,
        uz,
        uy: b.y - a.y,
        vx,
        vz,
        vy: c.y - a.y,
        loX,
        hiX,
        loZ,
        hiZ,
        determinant
      });
    }
  }
  scene.traverseVisible((obj) => {
    if (!(obj instanceof T11.Mesh) || !["ArenaStone", "ArenaRock", "Geology"].includes(obj.material?.name))
      return;
    world.identity();
    for (let node = obj; node; node = node.parent) {
      if (node.matrixAutoUpdate) local.compose(node.position, node.quaternion, node.scale);
      else local.copy(node.matrix);
      world.premultiply(local);
    }
    if (obj instanceof T11.InstancedMesh) {
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, matrix);
        matrix.premultiply(world);
        collect(obj.geometry);
      }
    } else {
      matrix.copy(world);
      collect(obj.geometry);
    }
  });
  return faces;
}
function grid(faces, target, pit) {
  const cells = pit ? 40 : 44, radius = pit ? 33.6 : 24, side = cells + 1;
  const step = radius * 2.06 / cells, inv = 0.5 / radius;
  const count = side * side;
  const maxStep = pit ? 2.4 : 1.2;
  const geo = new T11.BufferGeometry();
  const positions = new T11.BufferAttribute(new Float32Array(count * 3), 3);
  const uv8 = new T11.BufferAttribute(new Float32Array(count * 2), 2);
  const edge = new T11.BufferAttribute(new Float32Array(count), 1);
  const heights = new Float32Array(count);
  geo.setAttribute("position", positions);
  geo.setAttribute("uv", uv8);
  geo.setAttribute("cliff", edge);
  const indices = [];
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const n = j * side + i;
      indices.push(n, n + 1, n + side, n + 1, n + side + 1, n + side);
    }
  geo.setIndex(indices);
  let ox = NaN, oz = NaN, cx = NaN, cz = NaN;
  function sample(centre) {
    if (centre.x === cx && centre.z === cz) return;
    cx = centre.x;
    cz = centre.z;
    const x0 = Math.round(cx / step) - cells / 2;
    const z0 = Math.round(-cz / step) - cells / 2;
    if (ox !== x0 || oz !== z0) {
      ox = x0;
      oz = z0;
      heights.fill(0);
      if (pit)
        for (let j = 0; j < side; j++)
          for (let i = 0; i < side; i++)
            heights[j * side + i] = pit.height((ox + i) * step - target.x, (oz + j) * step + target.z);
      for (const face of faces) {
        const x1 = Math.max(0, Math.ceil(face.loX / step) - ox), x2 = Math.min(cells, Math.floor(face.hiX / step) - ox);
        const z1 = Math.max(0, Math.ceil(face.loZ / step) - oz), z2 = Math.min(cells, Math.floor(face.hiZ / step) - oz);
        for (let j = z1; j <= z2; j++)
          for (let i = x1; i <= x2; i++) {
            const x = (i + ox) * step, z = (j + oz) * step;
            const dx = x - face.x, dz = z - face.z;
            const u = (dx * face.vz - dz * face.vx) / face.determinant;
            const v = (dz * face.ux - dx * face.uz) / face.determinant;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y = face.y + u * face.uy + v * face.vy;
            if (y <= target.y + 5 && y > heights[j * side + i]) heights[j * side + i] = y;
          }
      }
      for (let j = 0; j < side; j++)
        for (let i = 0; i < side; i++) {
          const k = j * side + i, h = heights[k];
          const cliff = i > 0 && Math.abs(h - heights[k - 1]) > maxStep || i < cells && Math.abs(h - heights[k + 1]) > maxStep || j > 0 && Math.abs(h - heights[k - side]) > maxStep || j < cells && Math.abs(h - heights[k + side]) > maxStep;
          positions.setXYZ(k, (ox + i) * step - target.x, (oz + j) * step + target.z, h);
          edge.setX(k, cliff ? 0 : 1);
        }
      positions.needsUpdate = true;
      edge.needsUpdate = true;
      geo.computeBoundingSphere();
    }
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++)
        uv8.setXY(j * side + i, ((ox + i) * step - cx) * inv + 0.5, ((oz + j) * step + cz) * inv + 0.5);
    uv8.needsUpdate = true;
  }
  sample(target);
  function height(dx, dz) {
    const x = target.x + dx, z = dz - target.z, floor = pit?.height(dx, dz) ?? 0;
    let h = floor;
    for (const face of faces) {
      if (x < face.loX || x > face.hiX || z < face.loZ || z > face.hiZ) continue;
      const a = x - face.x, b = z - face.z;
      const u = (a * face.vz - b * face.vx) / face.determinant, v = (b * face.ux - a * face.uz) / face.determinant;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = face.y + u * face.uy + v * face.vy;
      if (y <= target.y + 8 && y > h) h = y;
    }
    return h > floor + 1.7 && target.y < floor + 1.7 ? floor : h;
  }
  function tilt(dx, dz) {
    const cell = (p, origin) => Math.max(1, Math.min(cells - 1, Math.round(p / step - origin)));
    const k = cell(target.x + dx, ox) + side * cell(-target.z + dz, oz);
    const x = (heights[k + 1] - heights[k - 1]) / (2 * step), z = (heights[k + side] - heights[k - side]) / (2 * step);
    return x * x + z * z < 0.49 ? { x, z } : { x: 0, z: 0 };
  }
  return { geo, sample, tilt, height };
}
function terrain(scene, target) {
  const faces = nearby(scene, target);
  const bed = stamp(target);
  return {
    bed,
    aim: grid(faces, target),
    pit: grid(
      faces.filter((face) => !face.moving),
      target,
      bed
    )
  };
}

// gallery:gashes.ts
import * as T12 from "three/webgpu";
import { attribute as attribute6, cameraPosition as cameraPosition5, positionWorld as positionWorld4, texture as texture8, uniform as uniform9, uv as uv6, wgslFn as wgslFn10 } from "three/tsl";
var scarProgram2 = wgslFn10(`
fn blastGashes(sc:vec2f, age:vec2f, mark:vec3f, distance:f32, atlas:texture_2d<f32>, rep:sampler)->vec4f {
  let line=mark.x<.5;
  let seed=mark.z;
  let a=saturate(age.x/mark.y);
  let t=textureSample(atlas,rep,sc);
  let nuv=sc*1.7+seed*vec2f(3.71,1.93);
  let n=textureSample(atlas,rep,nuv).a;
  let n2=textureSample(atlas,rep,nuv*2.3+.37).a;
  let r=length(sc-.5)*2.;
  let along=select(r,sc.x,line);
  let depth=select(t.g,t.r,line)*smoothstep(0.,.2,age.x/.09*1.2-along);
  let flash=exp(-age.x*9.);
  let shrink=smoothstep(.3,.95,a);
  let th=mix(.2,.3,saturate(age.x/.25))+.56*shrink;
  let e=smoothstep(th,th+.1,depth+(n-.5)*(.1+.5*shrink))*(1.-smoothstep(.86,.97,a));
  let core=smoothstep(th+.16,th+.34,depth)*.85*mix(1.,.35,shrink);
  let flicker=1.-.3*(.5+.5*sin(age.y*(7.+5.*seed)+40.*seed+n2*9.))*saturate(age.x*3.);
  let ash=vec3f(.32,.024,.003);
  let energy=mix(ash,vec3f(.32*1.15),core);
  var light=energy*e*(3.2*1.7*mix(1.,.6,shrink)+5.*flash)*flicker;
  let warm=depth*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*3.;
  light+=ash*warm*.5*(1.+3.*flash);
  let glow=select(saturate(1.-r),saturate(1.-abs(sc.y-.5)*2.6)*sin(saturate(sc.x)*3.14159),line);
  light+=ash*glow*glow*flash*.9;
  let gone=smoothstep(.8,1.,a)*1.05;
  let eat=n*.72+depth*.28;
  let left=smoothstep(gone-.06,gone+.02,eat)*step(.0001,1.05-gone);
  let dark=smoothstep(.03,.22,depth+(n2-.5)*.10)*.86*left;
  let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,depth);
  light+=ash*ember*.7*(1.-smoothstep(.9,1.,a));
  return vec4f(vec3f(.012,.012,.016)*dark+light*left,dark)*saturate((1.-distance/320.)*4.);
}`);
function gashes(focus, timing, maps, bed) {
  const pos = [], coords = [], marks = [], indices = [];
  const rng = random(6013);
  function patch(kind, r, w, angle, offset, life) {
    const seed = rng(), start = pos.length / 3;
    const cells = (n) => 2 * Math.min(9, Math.max(1, Math.ceil(n / 1.2)));
    const nx = cells(r), nz = cells(w), side = nx + 1;
    const x = Math.cos(angle), z = Math.sin(angle);
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx, v = j / nz, a = offset + r * (2 * u - 1), b = w * (2 * v - 1);
        const dx = x * a - z * b, dz = z * a + x * b;
        pos.push(dx, 0.03 + bed.height(dx, dz) - timing.target.y, -dz);
        coords.push(u, v);
        marks.push(kind, life, seed);
        const k = start + i + j * side;
        if (i < nx && j < nz) indices.push(k, k + 1, k + side, k + 1, k + side + 1, k + side);
      }
  }
  patch(1, 0.95 * 24, 0.95 * 24, TAU * rng(), 0, 6.2);
  const spin = rng() * TAU;
  for (let i = 0; i < 7; i++) {
    const angle = spin + i * TAU / 7 + (rng() - 0.5) * 28 * RAD;
    const length = 24 * (0.7 + 0.45 * rng());
    patch(0, length * 0.31, (0.38 + 0.39 * rng()) * 0.5, angle, 24 * 0.35 + 0.5 * length, 2.4 + 2 * rng());
  }
  const geo = new T12.BufferGeometry();
  geo.setAttribute("position", new T12.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new T12.Float32BufferAttribute(coords, 2));
  geo.setAttribute("mark", new T12.Float32BufferAttribute(marks, 3));
  geo.setIndex(indices);
  const age = uniform9(new T12.Vector2());
  const atlas = texture8(maps.GroundScar);
  const mat = surface(
    scarProgram2(
      uv6(),
      age,
      attribute6("mark", "vec3"),
      cameraPosition5.sub(positionWorld4).length(),
      atlas,
      atlas
    )
  );
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = mat.polygonOffsetUnits = -1;
  const scars = mesh(focus, "GroundScar", 2910, geo, mat);
  scars.layers.set(2);
  const power = uniform9(0);
  const pulse = curve(0, 0.4, 0.3, 1, 1, 1.2);
  const tint = wgslFn10(`
fn blastHeat(w:f32)->vec4f {
  return vec4f(vec3f(.49,.268,.25225)*w,0.);
}`);
  const heat = mesh(
    focus,
    "ScarSpark heat",
    3002,
    new T12.PlaneGeometry(12.8, 12.8),
    surface(tint(texture8(maps.GlowSoft).r.mul(power)))
  );
  heat.rotation.x = -Math.PI / 2;
  heat.position.y = 0.08 - timing.target.y;
  return (_, { pit, game }) => {
    scars.visible = pit >= 0 && pit < 6.2;
    age.value.set(pit, game);
    heat.visible = pit >= 0 && pit < 0.2;
    if (heat.visible) {
      power.value = 0.825 * (1 - pit / 0.2);
      heat.scale.setScalar(pulse(pit / 0.2));
    }
  };
}

// gallery:drone.ts
import * as T13 from "three/webgpu";
import { attribute as attribute7, texture as texture9, uniform as uniform10, uv as uv7, wgslFn as wgslFn11 } from "three/tsl";
var programme = wgslFn11(`
fn reactor(
  coord:vec2f,data:vec4f,layer:f32,clock:f32,
  spark:texture_2d<f32>,star:texture_2d<f32>,glow:texture_2d<f32>,ring:texture_2d<f32>,
  cloud:texture_2d<f32>,ridge:texture_2d<f32>,soft:texture_2d<f32>,smoke:texture_2d<f32>,
  cell:texture_2d<f32>,sam:sampler,rep:sampler
)->vec4f {
  let hot=vec3f(1.,.93,.8);
  let orange=vec3f(1.,.42,.08);
  let cyan=vec3f(.3,.72,1.);
  let ice=vec3f(.86,.96,1.);
  let life=data.x;
  var gain=data.y;
  var ink=orange;
  var core=hot;
  var ramp=vec2f(.2,.8);
  var alpha=0.;
  var mask=1.;
  var v=0.;
  var edge=vec3f(0.);
  switch i32(layer+.5) {
    case 0: {
      v=textureSampleLevel(spark,sam,coord,0.).r;
    }
    case 1: {
      v=textureSampleLevel(star,sam,coord,0.).r;
      ramp=vec2f(.05,.6);
    }
    case 2: {
      v=textureSampleLevel(glow,sam,coord,0.).r;
      ink=hot;
    }
    case 3: {
      v=pow(textureSampleLevel(cloud,rep,coord*.7-vec2f(0.,.5*clock),0.).r,1.8)*1.6;
      let burn=textureSampleLevel(cell,rep,coord*1.2-vec2f(0.,.4*clock),0.).r;
      let cut=burn-life;
      mask=textureSampleLevel(soft,sam,coord,0.).r*smoothstep(-.12,.12,cut);
      edge=orange*(2.-2.*smoothstep(.0,.1,cut));
      ramp=vec2f(.3,.9);
    }
    case 4: {
      v=pow(textureSampleLevel(ridge,rep,coord,0.).r,1.6)*2.2;
      mask=textureSampleLevel(soft,sam,coord,0.).r;
      ink=cyan; core=ice; ramp=vec2f(.35,.95);
    }
    case 5: {
      let sheet=min(3.,floor(life*4.));
      let sc=(coord+vec2f(sheet%2.,floor(sheet/2.)))*.5;
      v=pow(textureSampleLevel(smoke,sam,sc,0.).r,1.4);
      let fog=textureSampleLevel(cloud,rep,1.3*sc+clock*vec2f(.05,.1),0.).r;
      mask=smoothstep(-.25,.25,fog-life);
      ink=vec3f(.02,.02,.03); core=vec3f(.10,.11,.13); ramp=vec2f(0.,1.);
      alpha=1.;
    }
    default: {
      v=textureSampleLevel(ring,sam,coord,0.).r;
      let cut=textureSampleLevel(cloud,rep,2.*coord,0.).r-data.z;
      mask=smoothstep(-.15,.15,cut);
      ink=cyan; core=ice; ramp=vec2f(.1,.7);
      edge=cyan*(2.-2.*smoothstep(0.,.1,cut));
    }
  }
  let colour=mix(ink,core,smoothstep(ramp.x,ramp.y,v))*gain+edge;
  let opacity=mask*saturate(v)*data.w;
  return vec4f(colour*opacity,alpha*opacity);
}`);
var ringSize = curve(0, 0.1, 0.35, 0.75, 1, 1);
var dissolve = curve(0, 0, 0.4, 0.1, 1, 0.95);
var crossSize = curve(0, 0.35, 0.25, 1, 1, 1.15);
var starSize = curve(0, 0.3, 0.2, 1, 1, 0.4);
var flashSize = curve(0, 0.3, 0.25, 1, 1, 0.6);
function drones(root, maps, timing) {
  const hits = timing.kills;
  if (!hits.length) return () => {
  };
  const clock = uniform10(0);
  const spark = texture9(maps.Spark), cloud = texture9(maps.NoiseCloud);
  const shader = programme(
    uv7(),
    attribute7("particleTint", "vec4"),
    attribute7("particlePhase", "float"),
    clock,
    spark,
    texture9(maps.Flare),
    texture9(maps.Glow),
    texture9(maps.ShockRing),
    cloud,
    texture9(maps.NoiseRidge),
    texture9(maps.GlowSoft),
    texture9(maps.Smoke),
    texture9(maps.NoiseCell),
    spark,
    cloud
  );
  const burst = cards(root, "Reactor fragments", 100 * hits.length, 3104, surface(shader), true);
  const ink = surface(shader);
  ink.depthTest = false;
  const kill = cards(root, "Kill cross", 5 * hits.length, 3310, ink, true);
  const plates = new T13.InstancedMesh(
    new T13.BoxGeometry(0.5, 0.12, 0.35),
    new T13.MeshBasicMaterial({ color: new T13.Color(0.025, 0.033, 0.044) }),
    16 * hits.length
  );
  plates.name = "Explosion / Drone plates";
  plates.frustumCulled = false;
  plates.instanceMatrix.setUsage(T13.DynamicDrawUsage);
  root.add(plates);
  const rnd = random(10478);
  const range = (a, b) => a + rnd() * (b - a);
  const parts = hits.map((hit) => {
    function cloud2(count, kind, start, l0, l1, w0, w1, speed0, speed1, radius, drag, gravity, spin) {
      return Array.from({ length: count }, () => {
        const angle = rnd() * TAU, y = rnd() * 2 - 1, r = Math.sqrt(1 - y * y);
        const v2 = new T13.Vector3(r * Math.sin(angle), y, r * Math.cos(angle));
        const p2 = v2.clone().multiplyScalar(radius * Math.cbrt(rnd()) * hit.scale).add(hit.point);
        v2.multiplyScalar(range(speed0, speed1) * hit.scale);
        return {
          kind,
          start,
          drag,
          p: p2,
          v: v2,
          fall: 9.8 * gravity,
          life: range(l0, l1),
          w: hit.scale * range(w0, w1),
          angle: TAU * rnd(),
          spin: range(-spin, spin) * Math.PI / 180
        };
      });
    }
    return [
      ...cloud2(8, 5, 0, 1, 1.8, 2.2, 3.6, 0.8, 3, 0.8, 1.5, 0, 25),
      ...cloud2(7, 3, 0, 0.3, 0.55, 1.6, 2.8, 0.5, 3, 0.5, 0, 0, 0),
      ...cloud2(3, 4, 0, 0.07, 0.13, 2.2, 3.4, 0, 0, 0, 0, 0, 0),
      ...cloud2(3, 4, 0.08, 0.07, 0.13, 2.2, 3.4, 0, 0, 0, 0, 0, 0),
      ...cloud2(40, 0, 0, 0.3, 0.8, 0.05, 0.12, 8, 22, 0.3, 2, 0.8, 0),
      ...cloud2(34, 0, 0, 0.25, 0.5, 0.07, 0.16, 22, 46, 0.3, 3, 0, 0),
      ...cloud2(16, -1, 0, 1, 1.9, 1, 1, 5, 15, 0.6, 0.3, 1.3, 420)
    ];
  });
  const p = new T13.Vector3(), v = new T13.Vector3(), m = new T13.Matrix4();
  const rot = new T13.Quaternion(), euler = new T13.Euler(), size = new T13.Vector3();
  return (f, t) => {
    burst.reset(f.camera);
    kill.reset(f.camera);
    clock.value = t.game;
    let used = 0;
    for (let i = 0; i < hits.length; i++) {
      const { point, scale, time } = hits[i];
      const age = t.t - time;
      if (age < 0 || age >= 1.91) continue;
      for (const part2 of parts[i]) {
        const { kind, life, w, drag, fall } = part2;
        const dt = age - part2.start;
        if (dt < 0 || dt >= life) continue;
        const u = dt / life;
        const vel = Math.exp(-drag * dt);
        const a = part2.angle + part2.spin * dt;
        p.copy(part2.p).addScaledVector(part2.v, drag > 0 ? (1 - vel) / drag : dt);
        p.y -= 0.5 * fall * dt * dt;
        if (kind === -1) {
          rot.setFromEuler(euler.set(0.415 * a, a, part2.angle));
          m.compose(p, rot, size.setScalar(w * sat((1 - u) * 4)));
          plates.setMatrixAt(used++, m);
        } else if (kind === 0) {
          v.copy(part2.v).multiplyScalar(vel);
          v.y -= fall * dt;
          const vx = v.dot(burst.right), vy = v.dot(burst.up);
          const length = drag === 2 ? w * 2.5 + 0.05 * Math.hypot(vx, vy) : w * 5 + 0.06 * Math.hypot(vx, vy);
          burst.push(p, length, w, Math.atan2(vy, vx), sat((1 - u) / 0.4), u, 4, 0, kind);
        } else {
          const s = w * (kind === 3 ? 0.5 + 0.8 * u : kind === 5 ? 0.5 + 1.1 * u : 1);
          const alpha = kind === 3 ? (1 - 0.1 * sat(u / 0.2)) * sat((1 - u) / 0.8) : kind === 5 ? 0.6 * sat(u / 0.1) * sat((1 - u) / 0.9) : sat((1 - u) / 0.3);
          burst.push(p, s, s, a, alpha, u, kind === 3 ? 2.6 : kind === 4 ? 3 : 1, 0, kind);
        }
      }
      if (age < 0.4) {
        const u = age / 0.4, w = 8 * scale * ringSize(u);
        burst.push(point, w, w, 0, (1 - 0.2 * sat(u / 0.6)) * sat((1 - u) / 0.4), u, 3, dissolve(u), 6);
      }
      if (age < 0.14) {
        const u = age / 0.14, w = scale * 4.5 * flashSize(u);
        burst.push(point, w, w, 0, (1 - 0.2 * sat(u / 0.4)) * sat((1 - u) / 0.6), u, 2.6, 0, 2);
        if (age < 0.09) burst.push(point, scale * 7, scale * 7, 0, 1 - age / 0.09, u, 2.6, 0, 2);
      }
      if (age < 0.2) {
        const u = age / 0.2;
        const width = 0.5 * scale * (1 - 0.95 * u), length = 13 * scale * crossSize(u);
        for (const tilt of [-0.82, -0.75, 0.746, 0.81])
          kill.push(point, width, length, tilt, sat(2 - 2 * u), u, 6, 0, 0);
      }
      if (age < 0.22) {
        const u = age / 0.22, w = scale * 9 * starSize(u);
        kill.push(point, w, w, 0, (1 - 0.2 * sat(u / 0.4)) * sat((1 - u) / 0.6), u, 4.5, 0, 1);
      }
    }
    burst.finish();
    kill.finish();
    plates.visible = used > 0;
    plates.count = used;
    if (used) plates.instanceMatrix.needsUpdate = true;
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "sealSpan",
    label: "Sky seal diameter",
    min: 0.6,
    max: 1.35,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "sealSpin",
    label: "Rune rotation",
    min: -1.5,
    max: 2,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "fireball",
    label: "Fireball radius",
    min: 0.6,
    max: 1.45,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.5
  },
  {
    id: "plumeWidth",
    label: "Plume width",
    min: 0.5,
    max: 1.75,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.7
  },
  {
    id: "debrisSize",
    label: "Rock size",
    min: 0,
    max: 1.75,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.7
  },
  {
    id: "smokeOpacity",
    label: "Smoke opacity",
    min: 0,
    max: 1.25,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 5.1
  },
  {
    id: "ventHeight",
    label: "Crater flame height",
    min: 0.35,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 7.05
  },
  ...castControls
];
async function create(h) {
  const maps = await loadMaps();
  const timing = timeline(h);
  const ground = terrain(h.scene, timing.target);
  const scope = new T14.Object3D();
  const focus = new T14.Object3D();
  scope.name = "SkillExplosion";
  focus.name = "Explosion / Target";
  focus.position.copy(timing.target);
  scope.add(focus);
  h.root.add(scope);
  const layers = [
    crust(scope, h, ground.bed, maps),
    gashes(focus, timing, maps, ground.bed),
    runes(focus, scope, maps, timing, ground),
    pressure(focus, maps, timing),
    coals(focus, maps, timing, ground),
    particles(focus, maps, timing),
    impact(focus, timing, ground.bed),
    drones(focus, maps, timing),
    optics(scope, timing),
    lighting(scope, h, timing, ground.pit)
  ];
  return {
    draw(f) {
      const time = timing.clock(f);
      for (const draw of layers) draw(f, time);
    },
    dispose() {
      scope.removeFromParent();
      const resources = new Set(Object.values(maps));
      scope.traverse((obj) => {
        if (obj instanceof T14.InstancedMesh) resources.add(obj);
        if (obj instanceof T14.Mesh) {
          resources.add(obj.geometry);
          if (Array.isArray(obj.material)) obj.material.forEach((mat) => resources.add(mat));
          else resources.add(obj.material);
        }
        if (obj instanceof T14.Light) resources.add(obj);
      });
      for (const resource of resources) resource.dispose();
      scope.clear();
    }
  };
}
export {
  create,
  parameters
};
