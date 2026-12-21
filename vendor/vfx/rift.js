// ThreeRT VFX · Sky Rift · https://vfx.threert.dev/sky-rift
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:index.ts
import { PackLoader as PackLoader2 } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "rift/" + name;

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

// gallery:shared.ts
import { fetchAsset as fetch } from "../../src/fx/media.ts";
import * as T from "three/webgpu";
import * as N from "three/tsl";
function shade(code, ...args) {
  return N.wgslFn(code)(...args);
}
var Layer = class {
  root = new T.Group();
  geometry = /* @__PURE__ */ new Set();
  materials = /* @__PURE__ */ new Set();
  textures = /* @__PURE__ */ new Set();
  cleanups = [];
  mesh(name, geo, order, fragment, blending = T.AdditiveBlending) {
    const mat = new T.NodeMaterial();
    mat.name = "Sky | " + name;
    mat.transparent = true;
    mat.side = T.DoubleSide;
    mat.forceSinglePass = true;
    mat.blending = blending;
    mat.fragmentNode = fragment;
    mat.depthWrite = false;
    mat.fog = false;
    const mesh = new T.Mesh(geo, mat);
    mesh.name = mat.name;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.root.add(mesh);
    this.geometry.add(geo);
    this.materials.add(mat);
    return mesh;
  }
  dispose() {
    this.root.removeFromParent();
    this.root.clear();
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.geometry.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometry.clear();
    this.materials.clear();
    this.textures.clear();
  }
};
async function streams() {
  const response = await fetch(assetUrl("fx/rift/sky.bin"));
  if (!response.ok) throw new Error("Rift mesh " + response.status);
  const payload = await response.arrayBuffer();
  const bytes = payload;
  let offset = 0;
  const geometry = (channels) => {
    const header = new Uint32Array(bytes, offset, 2);
    const count = header[0], indices = header[1];
    const geo = new T.BufferGeometry();
    offset += 8;
    for (const [name, n] of Object.entries(channels)) {
      const data = new Float32Array(bytes, offset, n * count);
      offset += data.byteLength;
      if (name.startsWith("_")) continue;
      const attr = new Float32Array(n * count);
      for (let i = 0; i < n; i++) for (let j = 0; j < count; j++) attr[j * n + i] = data[i * count + j];
      geo.setAttribute(name, new T.BufferAttribute(attr, n));
    }
    if (indices) {
      geo.setIndex(new T.BufferAttribute(new Uint32Array(bytes.slice(offset, offset + indices * 4)), 1));
      offset += indices * 4;
    }
    return geo;
  };
  const shards = geometry({ position: 3, face: 3, metal: 4, center: 4, spins: 4 });
  const cracks = geometry({ position: 3, _axis: 3, ribbon: 2, branch: 4 });
  if (offset !== bytes.byteLength) throw new Error("Unexpected rift vertex layout");
  return { shards, cracks };
}
function quads(count, reverse = false) {
  const index = count > 16383 ? new Uint32Array(count * 6) : new Uint16Array(count * 6);
  const order = reverse ? [0, 1, 2, 2, 1, 3] : [0, 1, 2, 0, 2, 3];
  for (let j = 0; j < count; j++) for (let i = 0; i < 6; i++) index[j * 6 + i] = j * 4 + order[i];
  return new T.BufferAttribute(index, 1);
}

// gallery:timeline.ts
import * as T2 from "three/webgpu";
var V = T2.Vector3;
var up = new V(0, 1, 0);
var clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(v, max));
var smooth = (a, b, v) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
var Stage = {
  Aim: -2,
  Launch: -1,
  Crack: 0,
  Black: 1,
  Invert: 2,
  Reveal: 3,
  Rain: 4,
  Close: 5,
  Done: 6
};
function random(seed) {
  return () => {
    seed = seed + 1831565813 | 0;
    let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
function point(m, k, out) {
  if (!m.via) return out.lerpVectors(m.from, m.to, k);
  const u = 1 - k;
  return out.copy(m.from).multiplyScalar(u * u).addScaledVector(m.via, 2 * u * k).addScaledVector(m.to, k * k);
}
var travel = (k) => k * (0.62 + 0.38 * k);
var gameTime = (s) => s.marks.clock?.x ?? s.marks.game?.x ?? (s.marks.phase ? Math.abs(s.marks.phase.z) : s.t + 1.25);
var realTime = (s) => s.marks.game ? Math.abs(s.marks.game.z) / 60 : s.t;
var hasPoint = (p) => !!p && p.lengthSq() > 1e-4;
var fallbackDir = (s) => s.forward.clone().setY(0).normalize().multiplyScalar(Math.cos(46 * Math.PI / 180)).setY(Math.sin(46 * Math.PI / 180));
function hand(s, target) {
  const p = s.bones.RightHand ?? s.hero.clone().addScaledVector(up, 1.52);
  return hasPoint(s.marks.anchor) ? s.marks.anchor.clone() : p.clone().addScaledVector(target.clone().sub(p).normalize(), 0.2);
}
var Trace = class {
  phases = [];
  starts = [];
  launch;
  meteors = [];
  target;
  ground;
  outward;
  right;
  top;
  epoch;
  fired;
  firedWall;
  unscaled = [];
  shotReal;
  step;
  samples;
  baseY;
  scopeSize;
  riftRadius;
  impactSize;
  aimPoint = new V();
  palm = new V();
  constructor(h) {
    this.scopeSize = h.params.scopeSize ?? 1;
    this.riftRadius = 150 * (h.params.riftSize ?? 1);
    this.impactSize = h.params.impactSize ?? 1;
    const samples = h.samples;
    this.samples = samples;
    const base = samples[0] ?? h.at(0);
    this.epoch = gameTime(base) - base.t;
    this.step = samples.length > 1 ? Math.max(1 / 240, samples[1].t - base.t) : 1 / 60;
    const shot = samples.find((s) => (s.marks.state?.x ?? 0) > 0.5) ?? h.at(Math.max(h.release, 0.45));
    this.fired = gameTime(shot);
    this.firedWall = shot.t;
    this.shotReal = realTime(shot);
    const arrival = samples.find((s) => (s.marks.state?.y ?? 0) > 0.5 || s.marks.phase);
    this.target = hasPoint(shot.marks.target) ? shot.marks.target.clone() : shot.hero.clone().addScaledVector(fallbackDir(shot), 260);
    this.outward = this.target.clone().sub((arrival ?? shot).hero).normalize();
    this.right = this.outward.clone().cross(up).normalize();
    this.top = this.right.clone().cross(this.outward).normalize();
    const from = hasPoint(shot.marks.from) ? shot.marks.from.clone() : hand(shot, this.target);
    const via = hasPoint(shot.marks.via) ? shot.marks.via.clone() : from.clone().lerp(this.target, 0.3).addScaledVector(
      this.right.clone().multiplyScalar(0.8).addScaledVector(up, 0.45).normalize(),
      from.distanceTo(this.target) * 0.2
    );
    this.launch = {
      from,
      via,
      to: this.target,
      fly: 0.9,
      start: this.fired,
      width: 0.011,
      head: 0.1,
      bright: 1.25,
      // The initial throw has its own SkyMeteors instance. The head's
      // observed 31 rad/s twinkle gives the phase modulo one revolution.
      kind: 3,
      seed: 2.02,
      landed: arrival ? realTime(arrival) : shot.t + 0.9,
      landClock: arrival ? gameTime(arrival) : this.fired + 0.9
    };
    const durations = [0.9, 0.85, 0.066, 0.066, 1.55, 4.55, 1.6];
    for (let i = 0; i < durations.length; i++) {
      const s = samples.find((s2) => s2.marks.phase && Math.round(s2.marks.phase.x) === i);
      const prevT = i ? this.phases[i - 1] : shot.t;
      const prevClock = i ? this.starts[i - 1] : this.fired;
      this.phases[i] = s?.t ?? prevT + durations[i];
      this.unscaled[i] = s ? realTime(s) : this.phases[i];
      this.starts[i] = s ? gameTime(s) - s.marks.phase.y : prevClock + durations[i];
    }
    const startRain = h.at(Math.min(this.phases[Stage.Rain], h.duration));
    const center = startRain.hero.clone().addScaledVector(this.outward.clone().setY(0).normalize(), 30);
    const byId = /* @__PURE__ */ new Map();
    for (const s of samples) {
      for (const key in s.marks) {
        if (!key.startsWith("m") || !key.endsWith("Info")) continue;
        const id = key.slice(0, -4), info = s.marks[key], seed = s.marks[id + "Seed"], shape2 = s.marks[id + "Shape"];
        const a = s.marks[id + "From"], b = s.marks[id + "To"];
        if (!a || !b || !info || info.y <= 0) continue;
        let m = byId.get(id);
        if (m) {
          if (info.x >= info.y && m.landed < 0) {
            m.landed = realTime(s);
            m.landClock = gameTime(s);
          }
          continue;
        }
        const kind = Math.round(Math.abs(info.z)), scale = kind === 2 ? 3.6 : kind === 1 ? 2 : 1;
        m = {
          sourceId: id,
          from: a.clone(),
          to: b.clone(),
          start: gameTime(s) - info.x,
          fly: info.y,
          kind,
          seed: seed?.x ?? byId.size * 13.83,
          width: seed?.y ?? 0.9 * scale,
          head: Math.abs(seed?.z ?? 5 * scale),
          bright: shape2?.x ?? (kind === 0 ? 0.85 : 1.2),
          via: (shape2?.y ?? 0) > 0.5 ? s.marks[id + "Via"]?.clone() : void 0,
          landed: -1
        };
        byId.set(id, m);
      }
    }
    this.meteors.push(...byId.values());
    this.meteors.sort((a, b) => a.start - b.start);
    const groundHits = this.meteors.map((m) => m.to.y).filter((y) => y < 1.2).sort((a, b) => a - b);
    this.baseY = groundHits[groundHits.length >> 1] ?? 0;
    this.ground = center.setY(this.baseY);
    if (!this.meteors.length) this.fallback(startRain.hero);
    const density = (h.params.meteorDensity ?? 100) / 100;
    if (density < 1) {
      const rng = random(24076);
      const minor = this.meteors.filter((m) => m.kind === 0).map((m) => ({ m, rank: rng() }));
      minor.sort((a, b) => a.rank - b.rank);
      const keep = new Set(minor.slice(0, Math.round(minor.length * density)).map((entry) => entry.m));
      this.meteors = this.meteors.filter((m) => m.kind !== 0 || keep.has(m));
    }
    const size = h.params.meteorSize ?? 1;
    for (const m of this.meteors) {
      m.width *= size;
      m.head *= size;
    }
    for (const m of this.meteors)
      if (m.landed < 0) m.landed = this.unscaled[4] + m.start + m.fly - this.starts[4];
  }
  // Used for an uncaptured, free-camera invocation. Recorded takes use actual
  // launch, collision and arrival points, including moving drone intersections.
  fallback(hero) {
    const rng = random(24075);
    for (let i = 0; i <= 56; i++) {
      const kind = i === 56 ? 2 : i % 9 === 4 && i < 54 ? 1 : 0, scale = kind === 2 ? 3.6 : kind === 1 ? 2 : 1;
      const a = rng() * Math.PI * 2, r = i === 56 ? 0 : Math.sqrt(rng()) * 27;
      const to = this.ground.clone().add(new V(Math.cos(a) * r, 0, -Math.sin(a) * r));
      const away = to.clone().sub(hero).setY(0);
      if (away.length() < 5) to.copy(hero).addScaledVector(away.normalize(), 5).setY(this.baseY);
      const b = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 16.5;
      const from = this.target.clone().addScaledVector(this.outward, 45).addScaledVector(this.right, d * Math.cos(b)).addScaledVector(this.top, d * Math.sin(b));
      const start = this.starts[4] + (i === 56 ? 3.55 : (i + rng() * 0.7) / 56 * 3.2);
      this.meteors.push({
        from,
        to,
        start,
        fly: i === 56 ? 1 : 0.85 + rng() * 0.3,
        width: 0.9 * scale,
        head: 5 * scale,
        bright: kind ? 1.2 : 0.85,
        seed: rng() * 50,
        kind,
        landed: -1
      });
    }
  }
  trace(f) {
    let stage = f.t + 1e-5 < this.firedWall ? -2 : -1;
    for (let i = 0; i < this.phases.length; i++) if (f.t + 1e-5 >= this.phases[i]) stage = i;
    let lo = 0, hi = this.samples.length - 1;
    while (hi - lo > 1) {
      const mid = hi + lo >>> 1;
      if (this.samples[mid].t <= f.t) lo = mid;
      else hi = mid;
    }
    const a = this.samples[lo] ?? f, b = this.samples[hi] ?? f;
    const k = clamp((f.t - a.t) / Math.max(1e-6, b.t - a.t));
    const lerp = (x, y) => x + (y - x) * k;
    const clock = lerp(gameTime(a), gameTime(b));
    const real = lerp(realTime(a), realTime(b));
    const age = stage < 0 ? clock - (stage === -2 ? this.epoch : this.fired) : Math.max(0, stage === 1 || stage === 2 ? real - this.unscaled[stage] : clock - this.starts[stage]);
    const t = Math.max(0, clock - this.epoch);
    const aiming = stage === Stage.Aim;
    const target = aiming && hasPoint(a.marks.target) && hasPoint(b.marks.target) ? this.aimPoint.lerpVectors(a.marks.target, b.marks.target, k) : this.target;
    const anchor = !aiming ? this.launch.from : hasPoint(a.marks.anchor) && hasPoint(b.marks.anchor) ? this.palm.lerpVectors(a.marks.anchor, b.marks.anchor, k) : hand(f, target);
    const held = Math.min(this.fired - this.epoch, t + this.step);
    const charge = aiming ? clamp(lerp(a.marks.clock?.y ?? held, b.marks.clock?.y ?? held) / 0.9) : 1;
    const phase = 0.08 * held + 0.25 * (Math.min(held, 0.9) ** 2 / 1.8 + Math.max(0, held - 0.9));
    const spin = Math.abs(lerp(a.marks.state?.z ?? phase, b.marks.state?.z ?? phase));
    return { f, t, clock, real, stage, age, target, anchor, charge, spin };
  }
};

// gallery:portal.ts
import * as T3 from "three/webgpu";
import * as N2 from "three/tsl";

// gallery:space.ts
var arenaSky = `
fn arenaSky(dir: vec3f, lod: f32, sun: vec3f, clock: f32, sky: texture_2d<f32>, smp: sampler) -> vec3f {
  let elevation=asin(clamp(dir.y,-1.,1.))*.63661977;
  let uv=vec2f(atan2(dir.x,dir.z)*.15915494+.5+clock*.0006,clamp(elevation,.004,.996));
  let cloud=pow(max(textureSampleLevel(sky,smp,uv,lod).rgb,vec3f(.0001)),vec3f(1.7))*vec3f(.787412,.911408,1.)*.42;
  let f=saturate(dot(dir,sun));
  let back=vec3f(.673860,.848089,.977402)*.7;
  let shade=cloud*(1.-.6*saturate(elevation*1.4))*(1.+.9*f*f*f*f)+back*(.108*pow(f,35.));
  let haze=vec3f(.013412,.019607,.024515)+back*(.04+.1*f*f*f+.18*pow(f,14.));
  return mix(shade,haze,exp(-max(elevation,0.)*11.));
}
`;
var noise = `
fn hash(p:vec2f)->f32 {
  let xy=fract(p*vec2f(123.34,456.21));
  let mid=xy*(xy+vec2f(45.32));
  let v=xy+vec2f(mid.x+mid.y);
  return fract(v.x*v.y);
}
fn hash2(p:vec2f)->vec2f {
  let n=hash(p);
  return vec2f(n,hash(p+vec2f(n*17.1)));
}
fn noise(p:vec2f)->f32 {
  let i=floor(p); let q=fract(p);
  let f=q*q*(vec2f(3.)-2.*q);
  return mix(mix(hash(i),hash(i+vec2f(1,0)),f.x),mix(hash(i+vec2f(0,1)),hash(i+vec2f(1)),f.x),f.y);
}
fn fbm(arg:vec2f)->f32 {
  var p=arg; var a=.5; var s=0.;
  for(var k=0;k<4;k++){s+=a*noise(p); p=p*2.03+vec2f(7.1); a*=.5;}
  return s;
}
fn faultNoise(u:f32,key:f32)->f32 {
  let n=floor(u);
  return mix(hash(vec2f(n,key)),hash(vec2f(n+1.,key)),fract(u))-.5;
}
fn faultAxis(x:f32,id:f32)->f32 {
  let u=x*(7.5+3.1*hash(vec2f(id,7.2)));
  return min(x*.41,.126)*(faultNoise(u,id+2.7)+.42*faultNoise(u*2.69,id+31.8)+.105*faultNoise(u*7.27,id+51.2));
}
fn aperture(x:f32,id:f32,seed:f32,taper:f32)->f32 {
  return (.031+.067*seed)*(.50+1.17*abs(faultNoise(x*9.7,id+8.)))*taper;
}
`;
var shaftVertex = `
fn shaftVertex(v:vec3f, phase:f32)->vec3f {
  let id=floor(v.z*.5); let wing=fract(v.z*.5)*4.-1.;
  let seed=hash(vec2f(id,13.12));
  let a=(id+(seed-.5)*.57)*.6981317+.081;
  let axis=vec2f(cos(a),sin(a));
  let extent=.62+.57*hash(vec2f(id,5.72));
  let u=v.x; let x=u*extent; let d=v.y;
  let remain=phase*extent-x;
  let taper=(1.-u)*smoothstep(0.,.16,remain);
  let gap=aperture(x,id,seed,taper);
  let root=vec2f(x,faultAxis(x,id)+wing*gap*.69);
  let spread=select(.096,.168,wing>0.)*(.76+.66*seed);
  let shaft=root+d*vec2f(.016+.063*u,spread*wing);
  return vec3f(shaft.x*axis+shaft.y*vec2f(-axis.y,axis.x),-.002-.114*d);
}
${noise}`;
var shaftFragment = `
fn shaftFragment(v:vec3f,phase:f32,clock:f32)->vec4f {
  let u=v.x; let d=v.y;
  let id=floor(round(v.z)*.5); let wing=fract(round(v.z)*.5)*4.-1.;
  let seed=hash(vec2f(id,13.12));
  let remain=(phase-u)*(.62+.57*hash(vec2f(id,5.72)));
  let gate=smoothstep(.115,.29,u)*(1.-smoothstep(.71,.992,u))*smoothstep(.004,.112,remain);
  let key=seed*16.17+wing*.68;
  let scroll=.057*clock+key;
  let crossUV=u+(.028+.021*seed)*d;
  let bands=noise(vec2f(crossUV*16.4+key,scroll));
  let fibre=noise(vec2f(crossUV*75.3+key,scroll*1.3));
  let streaks=smoothstep(.42,.89,.6*bands+.4*fibre);
  let shafts=(.052+.43*streaks+.14*pow(fibre,6.))*pow(saturate(1.-d),2.24)*(.51+.49*bands);
  let halo=exp2(-10.*d)*(.084+.28*bands);
  let scatter=vec3f(.21,.51,1.04)*shafts+vec3f(.42,.71,1.06)*halo;
  return vec4f(scatter*vec3f(1.32,1.04,.95),smoothstep(0.,.035,d)*gate*select(.48,1.24,wing>0.));
}
${noise}`;
var fracture = `
fn fracture(pos:vec3f,ro:vec3f,basis:mat3x3f,sun:vec3f,clock:f32,phase:f32,sky:texture_2d<f32>,smp:sampler)->vec4f {
  let rd=normalize(pos-ro);
  let m=(ro+rd*(-ro.z/max(rd.z,.001))).xy;
  let r0=length(m); let ang=atan2(m.y,m.x);
  let cloud=fbm(m*3.7+vec2f(.012,-.014)*clock);
  let pixel=max(.0006,fwidth(r0)*.67);
  let sector=floor(ang*1.43239449+.5);
  var cuts=vec3f(0); var shade=0.;
  var bend=vec2f(0); var sideMask=0.; var foil=0.;
  for(var j=-1;j<=1;j++){
    let id=round((sector+f32(j)+9.)%9.);
    let seed=hash(vec2f(id,13.12));
    let a=(id+(seed-.5)*.57)*.6981317+.081;
    let si=sin(a); let co=cos(a);
    let x=dot(m,vec2f(co,si)); let y=dot(m,vec2f(-si,co));
    let extent=.62+.57*hash(vec2f(id,5.72));
    let remain=phase*extent-x;
    let front=smoothstep(-.005,.055,remain)*smoothstep(.0,.026,x);
    let side=y-faultAxis(x,id);
    let origin=.145+.33*hash(vec2f(id,1.44));
    let u=x-origin;
    let signDir=select(-1.,1.,seed>.5);
    let fork=y-faultAxis(origin,id)-signDir*(u*(.44+.5*seed)+min(.066,max(0.,u)*.69)*faultNoise(u*22.,id+7.));
    let reach=.125+.19*hash(vec2f(23.,id));
    let twig=smoothstep(-.002,.012,u)*(1.-smoothstep(reach*.65,reach,u));
    let taper=saturate(1.-x/extent)*smoothstep(.0,.16,remain);
    let width=aperture(x,id,seed,taper);
    let lip=abs(side)-width;
    let fine=abs(fork)-width*.28*twig+(1.-twig)*.18;
    let gap=min(lip,fine);
    let facing=step(0.,select(fork,side,lip<fine));
    let t=max(gap,0.);
    let split=1.-smoothstep(-pixel,pixel,gap);
    let facet=(1.-smoothstep(-pixel,pixel,t-.014*taper))*facing;
    let rimLight=1.-smoothstep(.0006,.0017+pixel,abs(gap));
    let frontLight=front*(.37+.76*taper)*(.8+.32*cloud);
    let depth=saturate(.5+.5*select(fork,side,lip<fine)/max(width*select(.28,1.,lip<fine),.001));
    let lightPath=smoothstep(.24,.74,cloud*.65+.46*seed+.27*faultNoise(x*14.,id)-.06*x);
    let hot=pow(depth,5.)*(.15+1.56*lightPath);
    var illumination=mix(vec3f(.0006,.0017,.016),vec3f(.094,.36,1.03),depth*depth*.29)*split;
    illumination+=vec3f(.58,1.19,1.98)*hot*split;
    illumination+=vec3f(.37,.81,1.32)*rimLight*(.24+.82*facing)*(.28+lightPath);
    illumination+=vec3f(.08,.29,.64)*facet*(1.-split)*(.16+.78*lightPath);
    illumination+=vec3f(.034,.129,.26)*exp(-t*17.)*step(.0,side)*(.19+lightPath)*(.35+cloud);
    let shaftSeed=noise(vec2f(x*31.+id,3.17));
    let jewel=smoothstep(.57,.91,shaftSeed)*smoothstep(.12,.31,x);
    let seamLight=(.17+.48*jewel)*(.36+.64*lightPath);
    let lineDepth=saturate(1.-abs(depth-.49)*1.74);
    illumination+=split*vec3f(.23,.65,1.48)*lineDepth*seamLight;
    illumination+=vec3f(.045,.119,.256)*exp(-abs(gap)*36.)*(.48+.76*jewel);
    illumination+=rimLight*vec3f(.56,.92,1.21)*(.23+2.11*jewel);
    illumination+=vec3f(.085,.34,.91)*exp(-45.*t)*seamLight;
    cuts=max(cuts,illumination*frontLight);
    sideMask=max(sideMask,split*front);
    let lens=front*exp(-t*7.4)*(1.-split);
    foil=max(foil,lens);
    bend+=vec2f(-si,co)*lens*(facing-.44)*(.084+.24*seed);
    shade=max(shade,front*(1.-facing)*exp(-t*7.));
  }
  let centre=exp(-r0*12.)*(.36+phase*1.12);
  let refracted=arenaSky(basis*normalize(rd+vec3f(bend,0)),0.,sun,clock,sky,smp);
  let backing=(refracted*(1.+.96*foil)+vec3f(.015,.04,.066)*foil)*(1.-.76*shade)*(1.-.95*sideMask);
  let rays=pow(saturate(.48+.52*faultNoise(ang*15.6,8.2)*2.),3.);
  let cold=backing+cuts+centre*vec3f(.38,.87,1.49)*(1.+1.66*rays)+vec3f(1.67,2.45,3.66)*exp(-r0*37.);
  let cover=(1.-smoothstep(.87,1.32,r0))*smoothstep(.0,.13,phase)*saturate((foil+sideMask+centre)*4.);
  let ice=mix(vec3f(1.03,1.03,.97),vec3f(1.36,1.06,.94),smoothstep(.09,.62,cold.b));
  return vec4f(cold*ice,cover);
}
${noise}
${arenaSky}`;
var celestial = `
const planet=vec4f(.40,.17,1.25,.44);
struct SphereLight {
  rgb:vec3f,
  hit:f32,
  halo:f32
}
fn ball(ro:vec3f,rd:vec3f,c:vec3f,rad:f32,L:vec3f)->SphereLight {
  let oc=ro-c; let b=dot(oc,rd);
  let disc=b*b-(dot(oc,oc)-rad*rad);
  let nearest=oc-rd*b;
  let miss=length(nearest);
  let halo=exp(-max(miss-rad,0.)/rad*7.)*saturate(dot(nearest/max(miss,.0001),L)*.8+.35);
  if(disc<0.||b>0.) {return SphereLight(vec3f(0),0.,halo);}
  let n=(oc-rd*(b+sqrt(disc)))/rad;
  let day=saturate(dot(n,L));
  let air=pow(1.-saturate(dot(n,-rd)),4.5);
  let surf=fbm(n.xy*4.+vec2f(n.z*2.));
  let gulf=fbm(n.xy*vec2f(9,18)+vec2f(surf*3.,n.z*3.));
  var col=vec3f(.0012,.0032,.009)*(.57+.52*surf+.74*gulf);
  col+=vec3f(.002,.009,.036)*smoothstep(-.46,.06,dot(n,L))*(.37+gulf*gulf);
  col+=vec3f(1.3,1.9,3.2)*pow(day,2.26)*(.35+.41*surf+.35*gulf);
  col+=vec3f(.094,.365,1.35)*air*(.016+1.58*saturate(dot(n,L)+.145));
  return SphereLight(col,1.,halo);
}
fn shepherd(col:vec3f,ro:vec3f,rd:vec3f,L:vec3f,hit:f32,clock:f32)->vec3f {
  let c=planet.xyz;
  let N=normalize(vec3f(-.39,.91,.31));
  let f=dot(rd,N);
  if(abs(f)<.004){return col;}
  let t=dot(c-ro,N)/f;
  let q=(ro+rd*t-c)/planet.w;
  let r=length(q);
  if(t<0.||r<1.10||r>2.32||(hit>.5&&dot(q,rd)>0.)){return col;}
  let angle=atan2(q.z,q.x);
  let width=smoothstep(1.14,1.39,r)*(1.-smoothstep(1.83,2.22,r));
  let body=exp2(-32.*(r-1.52)*(r-1.52))+.34*exp2(-96.*(r-1.905)*(r-1.905));
  let division=1.-.94*exp2(-2300.*(r-1.711)*(r-1.711));
  let grain=noise(vec2f(r*226.,2.41))*.71+noise(vec2f(r*65.,1.55))*.52;
  let bands=body*division*width*(.13+grain*grain);
  let lineA=exp2(-264.*abs(r-1.81))+.51*exp2(-197.*abs(r-1.276));
  let lineB=exp2(-142.*abs(r-2.094));
  let occlusion=select(1.,smoothstep(.84,1.18,length(q-L*dot(L,q))),dot(q,L)<0.);
  let flare=pow(saturate(.55+.45*sin(angle*2.-.43*clock)),8.);
  let light=mix(vec3f(.056,.168,.51),vec3f(.36,.69,1.16),smoothstep(1.23,1.99,r)+.12*flare);
  let debris=pow(saturate(noise(vec2f(angle*97.-clock*4.,r*83.))),7.)*width;
  let shine=light*(bands*(.22+.62*flare)+.69*lineA+.35*lineB+2.81*debris)*(.095+.905*occlusion);
  return col*(1.-saturate(.64*bands))+shine;
}
fn prismStars(space:vec2f,density:f32,salt:f32,magnitude:f32,rays:f32,clock:f32)->vec3f {
  let p=space*density;
  let cell=floor(p); let h=hash2(cell+vec2f(salt));
  let v=fract(p)-(vec2f(.21)+.58*h);
  let b=hash(cell+vec2f(salt+14.3));
  let px=clamp(max(length(dpdx(p)),length(dpdy(p))),.003,.31);
  let size=max(px*.84,.009+.012*b);
  let r=length(v); let glow=exp2(-r*r/(size*size));
  let tw=.5+.5*sin(clock*(2.4+h.y*4.3)+h.x*42.+space.y*4.8);
  let crest=pow(tw,9.);
  let hit=smoothstep(.46,.99,b)*(.51+.76*tw+2.8*crest);
  let s=abs(vec2f(.967*v.x-.255*v.y,.255*v.x+.967*v.y));
  let glint=exp2(-min(s.x,s.y)*1.65/size-19.*max(s.x,s.y));
  let spark=rays*smoothstep(.76,.96,b)*(.29+2.28*crest);
  let amp=(glow+.119*exp2(-r*23.))*hit+spark*(glint*2.12+.47*exp2(-r*12.));
  var tint=mix(vec3f(.16,.43,1.28),vec3f(.77,.92,1.12),h.y);
  tint=mix(tint,vec3f(.29,.61,1.14),smoothstep(.81,.97,h.x));
  return tint*amp*magnitude*(1.-smoothstep(.157,.21,r));
}
`;
var cosmos = `
fn cosmos(pos:vec3f,ro:vec3f,basis:mat3x3f,sunDir:vec3f,clock:f32,opening:vec3f,skyTex:texture_2d<f32>,smp:sampler)->vec4f {
  let rd=normalize(pos-ro);
  let m=(ro+rd*(-ro.z/max(rd.z,.001))).xy;
  let r0=length(m); let ang=atan2(m.y,m.x);
  let hole=opening.x;
  let jag=1.+.07*(noise(vec2f(ang*3.,1.3))-.5)+.05*(noise(vec2f(ang*11.,5.1))-.5)+.03*(noise(vec2f(ang*37.,9.7))-.5);
  let edge=hole*jag;
  let boundary=fbm(m*4.8+vec2f(2.54,1.93));
  let normR=r0/max(.001,edge);
  let mask=1.-smoothstep(.71,1.28,normR+.18*(boundary-.5));
  let aa=max(.0009,fwidth(r0)*.74);
  if(mask<=.001){discard;}
  let L=normalize(vec3f(-.55,.62,.56));
  let n1=(ro+rd*((4.-ro.z)/max(rd.z,.001))).xy;
  let n2=(ro+rd*((7.-ro.z)/max(rd.z,.001))).xy;
  let f1=fbm(n1*.9+vec2f(3.)); let f2=fbm(n2*.55-vec2f(5.));
  var col=vec3f(.0006,.0015,.0055);
  let ridge=fbm(n2*1.59+vec2f(f2,f1)*1.86);
  let cloudSheet=fbm(n1*3.68+vec2f(ridge,f1)*2.37);
  let wisps=pow(saturate(f1*.41+ridge*.42+cloudSheet*.36),3.87);
  col+=vec3f(.02,.09,.42)*(wisps*.58+.037*f2*f2);
  let mag=smoothstep(.42,.75,f2)*(1.-smoothstep(.2,1.6,length(n2-vec2f(-1.6,1.7))));
  col+=vec3f(.075,.115,.43)*mag*(.12+.72*cloudSheet)*.29;
  let radial=saturate(normR);
  let mist=fbm(m*vec2f(3.1,4.5)+vec2f(f1,f2)*1.82+vec2f(clock*.014,0));
  let aurora=smoothstep(.29,.94,radial)*pow(saturate(.6*mist+.47*ridge+.27*boundary),3.3);
  col+=mix(vec3f(.049,.028,.204),vec3f(.028,.19,.48),smoothstep(.39,.83,radial+.26*(f1-.5)))*aurora;
  col+=vec3f(.017,.068,.19)*exp(-abs(radial-.81)*6.)*mist*(.34+ridge);
  let sky=mix(m,n1*.224,.47);
  let wave=vec2f(.835*sky.x+.55*sky.y,.835*sky.y-.55*sky.x);
  let warp=fbm(wave*vec2f(3.11,5.4)+vec2f(-.009*clock,2.25));
  let knot=wave.y-.198+.136*sin(wave.x*3.+.76)+.325*(warp-.47)+.146*(cloudSheet-.46);
  let veinUV=vec2f(wave.x*4.8-.039*clock,knot*13.7);
  let veil=fbm(veinUV+vec2f(ridge,warp)*2.9);
  let micro=fbm(veinUV*3.73+vec2f(veil*2.7));
  let dust=knot+.124*(veil-.54)+.047*(micro-.5);
  let arm=exp2(-24.*dust*dust);
  let gap=exp2(-248.*dust*dust);
  let ribbon=exp2(-275.*(dust-.101)*(dust-.101))+.54*exp2(-362.*(dust+.073)*(dust+.073));
  let clumps=pow(saturate(.69*veil+.56*micro+.44*warp-.21),3.62);
  let hue=mix(vec3f(.017,.125,.49),vec3f(.046,.121,.48),smoothstep(-.52,.24,wave.x+.42*warp));
  col=col*(.66-.39*gap)+hue*arm*(.115+1.02*clumps)*(1.-gap*.96);
  col+=mix(vec3f(.096,.36,.91),vec3f(.15,.42,.92),smoothstep(-.72,-.18,wave.x+.39*veil))*ribbon*clumps*.68;
  col+=vec3f(.36,.49,.92)*prismStars(n2,17.4,20.7,.29,0.,clock)*(.28+1.38*arm);
  col+=prismStars(n1,8.27,8.1,.91,.13,clock)*(.42+arm*.51)*1.4;
  col+=prismStars(sky,8.64,1.11,1.09,.82,clock)*1.4;
  let drift=wave+vec2f(-.071*clock,-.014*clock);
  col+=prismStars(drift,36.2,4.03,1.07,.19,clock)*(.16+1.44*ribbon)*vec3f(.36,.68,1.12);
  let globe=ball(ro,rd,planet.xyz,planet.w,L);
  col=mix(col,globe.rgb,globe.hit);
  col+=vec3f(.067,.26,1.21)*globe.halo*(1.-globe.hit)*.37;
  let ray=normalize(planet.xyz-ro);
  let lw=normalize(L-ray*dot(ray,L));
  let s=planet.w/length(planet.xyz-ro);
  let sun=ray*sqrt(saturate(1.-s*s))+s*lw;
  let delta=(rd-sun).xy;
  let d=length(rd-sun);
  let bead=exp(-d*246.)*5.6+exp(-d*61.)*.38+exp(-abs(delta.y)*841.-abs(delta.x)*24.)*.19;
  col+=vec3f(1.39,1.77,2.08)*bead+vec3f(.065,.21,.76)*exp(-d*25.);
  col=shepherd(col,ro,rd,L,globe.hit,clock);
  let moon1=ball(ro,rd,planet.xyz+vec3f(-.78,.33,-.25),planet.w*.16,L);
  col=mix(col,moon1.rgb,moon1.hit)+vec3f(.08,.3,1.2)*moon1.halo*(1.-moon1.hit)*.25;
  let moon2=ball(ro,rd,planet.xyz+vec3f(-.50,-.16,-.45),planet.w*.075,L);
  col=mix(col,moon2.rgb,moon2.hit);
  let moon3=ball(ro,rd,planet.xyz+vec3f(-.95,-.05,.3),planet.w*.1,L);
  col=mix(col,moon3.rgb,moon3.hit);
  let rim=exp(-max(edge-r0,0.)/max(.26*saturate(hole),.001));
  col+=vec3f(.10,.42,1.8)*rim*rim*(.016+.044*boundary);
  let lens=m/max(.001,hole);
  var seam=4.; var faceID=0.; var localU=0.;
  let cell=floor(ang*2.546479+.5);
  for(var j=-1;j<=1;j++){
    let id=(cell+f32(j)+16.)%16.;
    let h=hash2(vec2f(id,5.21));
    let phi=(id+.19*(h.y-.5))*.39269908;
    let sn=sin(phi); let cs=cos(phi);
    let e=vec2f(dot(lens,vec2f(cs,sn)),dot(lens,vec2f(-sn,cs)));
    let u=e.y+(h.x-.5)*.31*(e.x-.89);
    let endFace=e.x-(.708+.263*h.x+(.82*h.y-.46)*u+.062*faultNoise(u*12.7,2.7+id)+.021*faultNoise(u*39.2,17.5+id));
    let lateral=.188*e.x+.068*h.y-abs(u)+.036*faultNoise(13.*e.x,id+3.1);
    let cut=min(min(endFace,lateral),.69*endFace+.51*lateral-.037);
    if(-cut<seam){seam=-cut; faceID=id; localU=u;}
  }
  let h=hash2(vec2f(faceID,3.6));
  let pane=1.-smoothstep(-aa,aa,seam);
  let seamGlow=1.-smoothstep(.00058,.00154+aa,abs(seam));
  let bevel=exp(-abs(seam+.004)*134.);
  let flare=smoothstep(.37,.91,noise(lens*9.76)+.31*boundary);
  let skyDir=basis*normalize(rd+vec3f((h-vec2f(.5))*.29+vec2f(localU,.67*localU)*.37,0));
  let mirrored=arenaSky(skyDir,.12,sunDir,clock,skyTex,smp);
  let filigree=pow(saturate(cloudSheet*.67+boundary*.5+mist*.37),3.5);
  var sheet=mirrored*(1.06+3.64*h.y)+vec3f(.028,.088,.174)*filigree;
  let silverCloud=pow(saturate(.83*cloudSheet+.54*boundary+.24*ridge),5.1);
  sheet+=vec3f(.15,.263,.4)*silverCloud*(.37+.81*h.x);
  sheet+=vec3f(.049,.124,.241)*exp(-abs(seam)*11.)*(.09+flare);
  sheet+=vec3f(.19,.44,.71)*bevel*(.24+.71*flare);
  col=mix(col,sheet,pane*(.65+.28*h.x));
  col+=vec3f(.59,.97,1.41)*seamGlow*(.21+1.5*flare)*(.64+.88*h.y);
  col+=vec3f(.061,.137,.255)*exp(-abs(seam)*55.)*(.32+flare);
  let iris=abs(vec2f(localU-.072*(h.y-.46),seam));
  let sparkle=exp(-length(iris)*227.)+exp(-iris.x*645.-iris.y*36.);
  col+=vec3f(1.85,2.04,2.5)*sparkle*pow(saturate(h.y+.28),5.);
  col=col*opening.y+vec3f(.5,.95,2.6)*opening.z*smoothstep(edge-.03,edge,r0);
  return vec4f(col,mask);
}
${noise}
${arenaSky}
${celestial}`;

// gallery:glass.ts
var shape = `
fn shardVertex(v:vec3f,n0:vec3f,rgba:vec4f,pivot:vec4f,rnd:vec4f,clock:f32,opening:f32)->mat4x4f {
  let piv=pivot.xyz; let chip=rgba.g; let core=pivot.w;
  let r=max(length(piv.xy),.0001);
  let dirR=piv.xy/r;
  let inner=max(saturate((1.4-r)/.7),chip);
  let mid=saturate((1.7-r)/.5)*(1.-inner);
  let o1=saturate(opening*1.35-(1.-inner)*.25-rnd.z*.1);
  let e=1.-pow(1.-o1,3.);
  let bump=sin(o1*3.14159)*(1.-o1);
  let lift=inner*inner*.42+chip*(rnd.w-.3)*.22;
  var finalPiv=vec3f(piv.xy*(1.+.05*inner*(rnd.x-.5)),piv.z+lift);
  let startPiv=vec3f(piv.xy*mix(1.,.35,chip),0.);
  finalPiv=mix(finalPiv,vec3f(piv.xy*(1.5+.9*rnd.x)+dirR*.2,.5+.35*rnd.y),core);
  let a=atan2(piv.y,piv.x+.00001);
  let bank=saturate(.48+.29*sin(3.*a-1.28)+.24*cos(5.*a+.64)+.18*sin(9.*a));
  let band=inner*(1.-core);
  finalPiv+=vec3f(dirR*band*(.172-.17*bank+.137*(rnd.z-.42)),-.105*band);
  var p=mix(startPiv,finalPiv,e);
  p+=vec3f(dirR*bump*(.10+.55*inner),-bump*.30*inner+(rnd.x-.5)*.16*mid*e);
  let tangent=vec3f(-dirR.y,dirR.x,0.);
  let lean=(-inner*.9*e*(.6+.8*rnd.y)+(rnd.y-.5)*.9*mid*e)*.73;
  let axis=normalize(rnd.xyz-vec3f(.499));
  let spin=((rnd.w-.5)*(inner*inner*2.2+chip*5.)*e+
            clock*.22*(rnd.x-.5)*2.*(.15+inner+2.*chip)*e+
            bump*(rnd.y-.5)*5.*inner+
            (rnd.w-.5)*1.5*mid*e+
            (rnd.z-.5)*9.*core*e)*.86;
  var off=(v-piv)*mix(1.,e,chip)*mix(1.,pow(saturate(1.-e),.6),core);
  let thin=mix(1.,.112+.083*rnd.x,e);
  var n=normalize(vec3f(n0.xy,n0.z/thin)+vec3f(.000001));
  let size=mix(.12,1.39,smoothstep(.23,.95,rnd.y*.68+bank*.55));
  let scale=mix(1.,size,e*band)*mix(1.,.62+.58*rnd.z,e*mid);
  off*=vec3f(scale,scale,thin);
  off=rot(rot(off,axis,spin),tangent,lean);
  n=rot(rot(n,axis,spin),tangent,lean);
  p+=vec3f(sin(clock*.6+rnd.x*40.),cos(clock*.5+rnd.y*40.),sin(clock*.4+rnd.z*40.))*.012*(inner+chip)*e;
  return mat4x4f(vec4f(p+off,e),vec4f(n,saturate((1.6-r)/.8)),vec4f(inner*e,rgba.r,rgba.b,chip),vec4f(bank,r,rnd.y,0.));
}
fn rot(v:vec3f,axis:vec3f,ang:f32)->vec3f {
  let c=cos(ang);
  return v*c+cross(axis,v)*sin(ang)+axis*dot(axis,v)*(1.-c);
}`;
var crystal = `
fn shardFragment(p:vec4f,n:vec4f,data:vec4f,optics:vec4f,eye:vec3f,basis:mat3x3f,sun:vec3f,clock:f32,seam:f32,skyTex:texture_2d<f32>,smp:sampler)->vec4f {
  let V=normalize(basis*(eye-p.xyz));
  var N=normalize(basis*n.xyz);
  N=select(N,-N,dot(N,V)<0.);
  let inner=data.x; let edge=data.y; let rnd=data.z; let fragm=data.w;
  let sky=arenaSky(-V,0.,sun,clock,skyTex,smp);
  let toCore=normalize(basis*(vec3f(0.,0.,.55)-p.xyz));
  let lit=saturate(dot(N,toCore)*.5+.5);
  let facet=lit*lit;
  let R=reflect(-V,N);
  let spec=pow(saturate(dot(R,toCore)),18.)+.6*pow(saturate(dot(R,normalize(vec3f(.3,-.5,-.4)))),30.);
  let fres=pow(1.-saturate(dot(N,V)),3.);
  let tipped=saturate((1.-abs(dot(N,basis[2])))*7.);
  let prox=n.w;
  let k=saturate(.71*inner+.29*prox);
  let bank=optics.x;
  let density=saturate(.31*prox+.57*inner+.19*tipped+.21*fragm);
  let through=normalize(mix(-V,refract(-V,N,.681),.64+.18*inner));
  let pane=arenaSky(through,.14,sun,clock,skyTex,smp);
  let reflection=arenaSky(normalize(vec3f(R.x,abs(R.y)+.024,R.z)),.36,sun,clock,skyTex,smp);
  var col=mix(pane,reflection,.16+.56*fres)*1.57;
  col*=mix(vec3f(.83,.95,1.08),vec3f(.51,.86,1.36),k)*(.63+.58*rnd);
  col+=vec3f(.034,.16,.445)*(.29+bank)*density*(.24+.71*facet);
  col+=vec3f(.14,.5,2.1)*pow(facet,2.)*(.052+.26*rnd)*k;
  let edgeLine=smoothstep(.936-min(fwidth(edge)*.41,.12),.998,edge);
  let glow=pow(saturate(edge),7.)*density;
  let reflectance=pow(saturate(dot(R,normalize(vec3f(.52,.65,.33)))),86.);
  let spark=pow(saturate(dot(R,toCore)),115.);
  let glint=(reflectance+.73*spec+.67*spark)*(.24+.82*rnd);
  let silver=vec3f(.76,1.13,1.49);
  col+=silver*(.119*glow+edgeLine*(.062+.93*facet*facet+.32*fres)*(.22+1.23*density)*(.28+.76*rnd));
  col+=vec3f(2.2,2.6,3.2)*glint*(.23+1.21*density);
  let twinkle=pow(saturate(.5+.5*sin(clock*3.6+rnd*37.4+N.x*9.)),7.);
  col+=vec3f(.34,.67,1.15)*(.18+1.42*twinkle)*density*edgeLine*(.39+.61*facet);
  col+=vec3f(.092,.29,.62)*smoothstep(.56,.94,rnd)*facet*(.41+.49*density)*k;
  let edgeTint=vec3f(.35,.75,2.2);
  col+=edgeTint*(fres*(.073+.14*edgeLine)+.036*edgeLine)*density;
  col=mix(sky,col,saturate(.12+1.43*density+.48*tipped)*(1.-smoothstep(1.23,1.78,optics.y)));
  let reveal=saturate(p.w*4.);
  col=mix(sky,col,reveal);
  col+=edgeTint*(edgeLine*seam*(1.-reveal)*prox);
  let transmission=saturate(.21+.31*rnd+.19*fres+.33*edgeLine+.23*glint+.22*facet);
  let alpha=mix(1.,transmission*(.19+.81*density),p.w);
  return vec4f(col,alpha);
}
${arenaSky}`;
var glitter = `
fn glintVertex(v:vec3f,rgba:vec4f,pivot:vec4f,rnd:vec4f,corner:vec2f,clock:f32,opening:f32,eye:vec3f,right:vec3f,up:vec3f)->vec3f {
  let p=shardVertex(v,vec3f(0.,0.,-1.),rgba,pivot,rnd,clock,opening)[0].xyz;
  let flash=pow(saturate(.5+.5*cos(clock*(3.65+2.65*rnd.y)+37.*rnd.x+11.*rnd.w)),9.);
  let bold=smoothstep(.59,.92,rnd.w);
  let scale=(.022+.078*bold+.009*rnd.y)*(.40+.60*flash);
  return p-.009*normalize(p-eye)+(right*corner.x+up*corner.y)*scale;
}
${shape}`;
var stars = `
fn glintFragment(q:vec2f,rnd:vec4f,clock:f32,opening:f32,rainDim:f32)->vec4f {
  let flash=pow(saturate(.5+.5*cos(clock*(3.65+2.65*rnd.y)+37.*rnd.x+11.*rnd.w)),9.);
  let g=(.07+.93*flash)*smoothstep(.215,.66,opening)*(1.-.57*rainDim);
  let big=smoothstep(.59,.92,rnd.w);
  let a=(rnd.x-.5)*.91+.13*sin(clock*1.3+18.*rnd.y);
  let sn=sin(a); let cs=cos(a);
  let ray=abs(vec2f(cs*q.x-sn*q.y,sn*q.x+cs*q.y));
  let d=length(q);
  let beam=exp2(-3.13*ray.x-69.*ray.y)+exp2(-4.25*ray.y-84.*ray.x);
  let glow=exp2(-7.3*d);
  let centre=exp2(-23.*d);
  let fire=mix(vec3f(.37,.59,1.02),vec3f(.96,.98,1.),rnd.w);
  let flare=fire*(8.1*centre+beam*(.78+1.85*big))+vec3f(.14,.4,1.07)*glow;
  return vec4f(flare,g*(1.-smoothstep(.65,1.,d)));
}`;
var crack = `
fn crackFragment(uv:vec2f,data:vec4f,clock:f32,params:vec3f)->vec4f {
  let grow=params.x; let gain=params.y; let hole=params.z;
  let y=abs(uv.y);
  let reach=grow-uv.x;
  let a=smoothstep(0.,.03,reach);
  let tip=exp(-max(reach,0.)*22.)*a;
  let ridge=uv.x*89.+data.x*1.73;
  let shear=mix(crackHash(floor(ridge)),crackHash(floor(ridge)+1.),smoothstep(.0,1.,fract(ridge)));
  let span=.215+.15*shear;
  let feather=clamp(fwidth(y),.06,.21);
  let core=1.-smoothstep(span-feather,span+feather,y);
  let glow=pow(saturate(1.-y),1.72)+.37*exp(-abs(y-span*1.48)*17.)*shear;
  let level=data.y;
  let flick=1.-.45*crackHash(floor(clock*30.)+level*7.+floor(data.x*4.));
  let fade=(1.-.25*saturate(uv.x))*mix(1.,.55,saturate(level*.5));
  var col=(vec3f(1.5,2.3,3.8)*core*(1.+1.5*tip)+vec3f(.10,.42,2.2)*glow*(.55+tip))*(a*flick*fade*gain);
  col*=mix(mix(.12,.79,saturate(level*.5)),1.,smoothstep(.11,.36,gain));
  col*=smoothstep(hole*.96,hole*1.12+.0001,data.z);
  let peak=mix(vec3f(1.17,1.,.9),vec3f(.88,.76,.61),smoothstep(2.,4.5,gain));
  return vec4f(col*peak,1.);
}
fn crackHash(n:f32)->f32 { return fract(sin(n*12.9898)*43758.5453); }`;

// gallery:portal.ts
function glints(src) {
  const ids = [];
  const piv = src.getAttribute("center"), rnd = src.getAttribute("spins");
  for (let i = 0; i < piv.count; i++) {
    if (piv.getW(i) > 0.5 || i > 0 && piv.getX(i) === piv.getX(i - 1) && piv.getY(i) === piv.getY(i - 1))
      continue;
    const x = piv.getX(i), y = piv.getY(i), r = Math.hypot(x, y);
    if (r < 0.5 || r > 1.12) continue;
    const w = (y < -0.25 || x > 0.48 || x < -0.43 ? 0.23 : 0.094) * (r > 0.94 ? 0.41 : 1);
    if (rnd.getZ(i) <= w) ids.push(i);
  }
  const geo = new T3.BufferGeometry();
  for (const name of ["position", "metal", "center", "spins"]) {
    const a = src.getAttribute(name), n = a.itemSize;
    const v = new Float32Array(ids.length * 4 * n);
    ids.forEach((id, j) => {
      for (let k = 0; k < 4; k++) v.set(a.array.subarray(id * n, id * n + n), (j * 4 + k) * n);
    });
    geo.setAttribute(name, new T3.BufferAttribute(v, n));
  }
  const corners = new Float32Array(ids.length * 8);
  ids.forEach((_, i) => corners.set([-1, -1, 1, -1, -1, 1, 1, 1], i * 8));
  geo.setAttribute("corner", new T3.BufferAttribute(corners, 2));
  geo.setIndex(quads(ids.length, true));
  return geo;
}
function curtains() {
  const steps = 160;
  const vertices = new Float32Array(18 * (steps + 1) * 6);
  const indices = new Uint16Array(18 * steps * 6);
  let k = 0, l = 0;
  for (let s = 0; s < 18; s++)
    for (let j = 0; j <= steps; j++) {
      const x = j / steps;
      vertices.set([x, 0, s, x, 1, s], k * 3);
      k += 2;
      if (j) {
        indices.set([k - 4, k - 3, k - 2, k - 3, k - 1, k - 2], l);
        l += 6;
      }
    }
  const geo = new T3.BufferGeometry();
  geo.setAttribute("position", new T3.BufferAttribute(vertices, 3));
  geo.setIndex(new T3.BufferAttribute(indices, 1));
  return geo;
}
function portal(layer, trace, assets, sky) {
  sky.colorSpace = T3.SRGBColorSpace;
  sky.wrapS = sky.wrapT = T3.RepeatWrapping;
  const { target, right: x, top: y, outward: z, riftRadius } = trace;
  const basis = N2.uniform(new T3.Matrix3().set(x.x, y.x, z.x, x.y, y.y, z.y, -x.z, -y.z, -z.z));
  const inv = N2.uniform(new T3.Matrix3().set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z));
  const eye = inv.mul(N2.cameraPosition.sub(N2.uniform(target))).mul(1 / riftRadius);
  const camX = inv.mul(N2.cameraWorldMatrix.mul(N2.vec4(1, 0, 0, 0)).xyz);
  const camY = inv.mul(N2.cameraWorldMatrix.mul(N2.vec4(0, 1, 0, 0)).xyz);
  const sun = N2.vec3(0, 185, 834.4).sub(N2.cameraPosition.mul(N2.vec3(1, 1, -1))).normalize();
  const clock = N2.uniform(0), phase = N2.uniform(0), opening = N2.uniform(new V()), spread = N2.uniform(0);
  const rainDim = N2.uniform(0), seam = N2.uniform(0), crackParams = N2.uniform(new V());
  const pos = N2.positionGeometry, noise3 = N2.attribute("spins", "vec4"), pivot = N2.attribute("center", "vec4");
  const metal = N2.attribute("metal", "vec4"), normal = N2.attribute("face", "vec3"), corner = N2.attribute("corner", "vec2");
  const cloud = N2.texture(sky), smp = N2.sampler(cloud);
  const plane = new T3.PlaneGeometry(6.8, 6.8).translate(0, 0, 0.52);
  const split = layer.mesh(
    "Faults",
    plane,
    80,
    shade(fracture, pos, eye, basis, sun, clock, phase, cloud, smp),
    T3.NormalBlending
  );
  const space = layer.mesh(
    "Distant space",
    plane,
    80,
    shade(cosmos, pos, eye, basis, sun, clock, opening, cloud, smp),
    T3.NormalBlending
  );
  const light2 = layer.mesh("Fault curtains", curtains(), 108, shade(shaftFragment, pos, phase, clock));
  light2.material.positionNode = shade(shaftVertex, pos, phase);
  const motion = shade(shape, pos, normal, metal, pivot, noise3, clock, spread).toVar();
  const moved = motion.mul(N2.vec4(1, 0, 0, 0));
  const plates = layer.mesh(
    "Folding glass",
    assets.shards,
    90,
    shade(
      crystal,
      N2.varying(moved),
      N2.varying(motion.mul(N2.vec4(0, 1, 0, 0))),
      N2.varying(motion.mul(N2.vec4(0, 0, 1, 0))),
      N2.varying(motion.mul(N2.vec4(0, 0, 0, 1))),
      eye,
      basis,
      sun,
      clock,
      seam,
      cloud,
      smp
    ),
    T3.NormalBlending
  );
  plates.material.positionNode = moved.xyz;
  plates.material.depthWrite = true;
  const q = N2.screenUV.sub(0.5).mul(N2.vec2(1.08, 1));
  const rolloff = N2.float(1.037).sub(q.dot(q).mul(1.2)).max(0.72);
  const silver = N2.vec3(1.278, 1.131, 1).mul(rolloff);
  for (const panel of [space, plates]) {
    const lit = panel.material.fragmentNode.toVar();
    panel.material.fragmentNode = N2.vec4(lit.rgb.mul(silver), lit.w);
  }
  const diamonds = layer.mesh(
    "Diamond light",
    glints(assets.shards),
    108,
    shade(stars, corner, noise3, clock, spread, rainDim)
  );
  diamonds.material.positionNode = shade(
    glitter,
    pos,
    metal,
    pivot,
    noise3,
    corner,
    clock,
    spread,
    eye,
    camX,
    camY
  );
  const lines = layer.mesh(
    "Crystal seams",
    assets.cracks,
    110,
    shade(crack, N2.attribute("ribbon", "vec2"), N2.attribute("branch", "vec4"), clock, crackParams),
    T3.CustomBlending
  );
  Object.assign(lines.material, {
    blendEquation: T3.MaxEquation,
    blendSrc: T3.OneFactor,
    blendDst: T3.OneFactor
  });
  const matrix = new T3.Matrix4().makeBasis(x, y, z).scale(new V().setScalar(riftRadius)).setPosition(target);
  const all = [split, space, light2, plates, diamonds, lines];
  for (const mesh of all) {
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(matrix);
    mesh.matrixWorldNeedsUpdate = true;
  }
  return (m) => {
    const { stage, age } = m;
    if (stage < 0 || stage >= Stage.Done) {
      for (const mesh of all) mesh.visible = false;
      return;
    }
    clock.value = m.clock;
    const pre = stage < Stage.Reveal;
    split.visible = pre;
    space.visible = plates.visible = !pre;
    light2.visible = stage === Stage.Crack;
    lines.visible = true;
    rainDim.value = stage === Stage.Close ? 1 : stage === Stage.Rain ? clamp(age * 2) : 0;
    seam.value = 0;
    if (pre) {
      const k = stage === Stage.Crack ? clamp(age / 0.85) : 1, grow = k ** 0.7 * 1.02;
      phase.value = clamp(grow * 1.7 / 1.58);
      spread.value = 0;
      if (stage === Stage.Crack) crackParams.value.set(grow, 0.026 + 0.075 * k, 0);
      else crackParams.value.set(1.05, 4.5, 0);
    } else if (stage === Stage.Close) {
      const c = clamp(age / 1.6), a = clamp(c / 0.7), b = clamp((c - 0.7) / 0.3);
      spread.value = 1 - smooth(0, 1, a);
      opening.value.set(1.12 * (1 - b * b), 1 + 0.5 * a, b * (1 - b) * 2);
      seam.value = a * a * (1 - b) * 0.8;
      crackParams.value.set(1.05, (0.4 + 0.9 * a * a) * (1 - b), 0);
    } else {
      const o = stage === Stage.Rain ? 1 : clamp(age);
      spread.value = 0.12 + 0.88 * o;
      opening.value.set(
        1.12,
        stage === Stage.Rain ? 1 + 0.06 * Math.sin(clock.value * 2.1) : 1.5 - 0.5 * o,
        0
      );
      if (stage === Stage.Reveal && age < trace.step * 0.5) crackParams.value.set(1.05, 4.5, 0);
      else crackParams.value.set(1.05, 1.6 - 1.2 * o, 1.25);
    }
    diamonds.visible = spread.value >= 0.21;
  };
}

// gallery:meteors.ts
import * as T4 from "three/webgpu";
import * as N3 from "three/tsl";
var flight = `
fn flight(v:vec3f,a:vec3f,via:vec3f,b:vec3f,path:vec4f,light:vec4f,arrival:f32,clock:f32,cam:mat4x4f)->vec4f {
  let age=clock-path.x;
  let fly=path.y;
  let angular=light.z>.5;
  let bent=light.w>.5;
  let fadeTime=select(.8,.5,angular);
  if(age<=0.||age>=fly+fadeTime||(clock>=arrival&&v.z>.5)){return vec4f(0.);}
  let eye=cam[3].xyz;
  let k=saturate(age/fly);
  let s=k*(.62+.38*k);
  let after=saturate((age-fly)/fadeTime);
  let tail=mix(max(0.,s-select(.8,.55,angular)),1.,after*after);
  let fade=(1.-after)*saturate(age/.08)*light.x;
  if(v.z<.5){
    let u=v.x; let sj=mix(tail,s,u);
    let p=pathPoint(a,via,b,sj,bent);
    let dir=normalize(pathPoint(a,via,b,sj+.01,bent)-pathPoint(a,via,b,sj-.01,bent));
    let d=distance(eye,p);
    let kd=select(clamp(d/90.,.3,2.4),d,angular);
    // Reversing the cross-product accounts for the source Z reflection.
    let side=normalize(cross(eye-p,dir))*(path.z*kd*mix(.35,1.,u));
    return vec4f(p+side*v.y,fade);
  }
  let p=pathPoint(a,via,b,s,bent);
  let d=distance(eye,p);
  let kh=select(clamp(d/90.,.3,2.4),d,angular);
  let size=path.w*kh*(1.+.25*sin(clock*31.+light.y))*mix(.5,1.,saturate(age/.15));
  let q=v.xy*2.-vec2f(1.);
  return vec4f(p+(cam[0].xyz*q.x+cam[1].xyz*q.y)*size,fade);
}
fn pathPoint(a:vec3f,via:vec3f,b:vec3f,s:f32,bent:bool)->vec3f {
  let u=1.-s;
  return select(mix(a,b,s),a*(u*u)+via*(2.*u*s)+b*(s*s),bent);
}`;
var light = `
fn meteorLight(v:vec3f,fade:f32)->vec4f {
  let coreColor=vec3f(3.,3.3,3.8);
  let bodyColor=vec3f(.16,.55,2.4);
  let fringeA=vec3f(.05,.9,1.4);
  let fringeB=vec3f(.7,.2,1.6);
  var col:vec3f;
  if(v.z<.5){
    let y=v.y; let ay=abs(y);
    let along=pow(saturate(v.x),1.6);
    let core=exp(-ay*ay*60.)*along*along;
    let body=exp(-ay*ay*7.)*along;
    let side=smoothstep(.25,.8,ay)*(1.-ay)*along;
    col=coreColor*core+bodyColor*body+mix(fringeB,fringeA,step(0.,y))*side*.8;
    col*=smoothstep(0.,.04,v.x)*(1.-smoothstep(.985,1.,v.x));
  }else{
    let d=v.xy*2.-vec2f(1.);
    let r=length(d); let a=abs(d);
    let spikes=exp(-a.y*46.)*exp(-a.x*3.2)+exp(-a.x*46.)*exp(-a.y*3.2);
    let q=abs(vec2f(d.x+d.y,d.x-d.y))*.7071;
    let diag=(exp(-q.y*60.)*exp(-q.x*7.)+exp(-q.x*60.)*exp(-q.y*7.))*.35;
    let heart=exp(-r*r*90.);
    let halo=exp(-r*5.)*.30;
    let edge=saturate(1.-r);
    col=(coreColor*(heart*1.6+spikes+diag)+bodyColor*(halo+spikes*.6))*edge;
    col+=mix(fringeB,fringeA,step(0.,d.x))*spikes*smoothstep(.25,.7,r)*.5*edge;
  }
  return vec4f(col*fade*vec3f(1.10,1.02,.88),1.);
}`;
function swarm(meteors2, steps) {
  const geo = new T4.InstancedBufferGeometry();
  const v = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    v.push(u, -1, 0, u, 1, 0);
    const q = i * 2;
    if (i) indices.push(q - 2, q - 1, q + 1, q - 2, q + 1, q);
  }
  const j = v.length / 3;
  v.push(0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1);
  indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
  geo.setAttribute("position", new T4.Float32BufferAttribute(v, 3));
  geo.setIndex(indices);
  const add = (name, n, data) => {
    geo.setAttribute(name, new T4.InstancedBufferAttribute(new Float32Array(meteors2.flatMap(data)), n));
  };
  add("launchPoint", 3, (m) => m.from.toArray());
  add("bendPoint", 3, (m) => (m.via ?? m.from).toArray());
  add("impactPoint", 3, (m) => m.to.toArray());
  add("params", 4, (m) => [m.start, m.fly, m.width, m.head]);
  add("power", 4, (m) => [m.bright, m.seed, Number(m.kind === 3), Number(!!m.via)]);
  add("arrival", 1, (m) => [m.landClock ?? m.start + m.fly]);
  geo.instanceCount = meteors2.length;
  return geo;
}
function meteors(layer, trace) {
  const clock = N3.uniform(0);
  const motion = shade(
    flight,
    N3.positionGeometry,
    N3.attribute("launchPoint", "vec3"),
    N3.attribute("bendPoint", "vec3"),
    N3.attribute("impactPoint", "vec3"),
    N3.attribute("params", "vec4"),
    N3.attribute("power", "vec4"),
    N3.attribute("arrival", "float"),
    clock,
    N3.cameraWorldMatrix
  ).toVar();
  const groups = [{ name: "Skyward", list: [trace.launch], steps: 10, fade: 0.5 }];
  if (trace.meteors.length)
    groups.push({
      name: "Meteor rain",
      list: trace.meteors,
      steps: trace.meteors.some((m) => m.via) ? 10 : 1,
      fade: 0.8
    });
  const batches = groups.map(({ name, list, steps, fade }) => {
    const mesh = layer.mesh(
      name,
      swarm(list, steps),
      120,
      shade(light, N3.positionGeometry, N3.varying(motion.w))
    );
    mesh.material.positionNode = motion.xyz;
    return {
      mesh,
      start: Math.min(...list.map((m) => m.start)),
      end: Math.max(...list.map((m) => m.start + m.fly + fade))
    };
  });
  return (m) => {
    clock.value = m.clock;
    for (const b of batches) b.mesh.visible = m.clock >= b.start && m.clock < b.end;
  };
}

// gallery:particles.ts
import * as T7 from "three/webgpu";
import * as N6 from "three/tsl";

// gallery:batch.ts
import * as T5 from "three/webgpu";
import * as N4 from "three/tsl";
var cardVertex = `
fn skyCard(v:vec3f,p:vec4f,x:vec3f,y:vec3f,cam:mat4x4f)->vec3f {
  if(p.w<.5){
    let c=cos(x.z); let s=sin(x.z);
    let q=v.xy*x.xy;
    return p.xyz+cam[0].xyz*(q.x*c-q.y*s)+cam[1].xyz*(q.y*c+q.x*s);
  }
  if(p.w<1.5){
    let across=normalize(cross(cam[3].xyz-p.xyz,x));
    return p.xyz+x*v.x+across*(v.y*y.x);
  }
  return p.xyz+x*v.x+y*v.y;
}`;
var Cards = class {
  mesh;
  center;
  x;
  y;
  profile;
  count = 0;
  constructor(layer, capacity, name, order, shader, blend, ...uniforms) {
    const geo = new T5.InstancedBufferGeometry();
    geo.setAttribute("position", new T5.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex(quads(1));
    const channel = (key, n) => {
      const attrib = new T5.InstancedBufferAttribute(new Float32Array(capacity * n), n);
      attrib.setUsage(T5.DynamicDrawUsage);
      geo.setAttribute(key, attrib);
      return attrib;
    };
    this.center = channel("sourcePoint", 4);
    this.x = channel("widthAxis", 3);
    this.y = channel("heightAxis", 3);
    this.profile = channel("spriteStyle", 4);
    const frag = shade(shader, N4.positionGeometry.xy, N4.attribute("spriteStyle", "vec4"), ...uniforms);
    const obj = layer.mesh(name, geo, order, frag, blend);
    obj.material.positionNode = shade(
      cardVertex,
      N4.positionGeometry,
      N4.attribute("sourcePoint", "vec4"),
      N4.attribute("widthAxis", "vec3"),
      N4.attribute("heightAxis", "vec3"),
      N4.cameraWorldMatrix
    );
    geo.instanceCount = 0;
    obj.visible = false;
    this.mesh = obj;
  }
  billboard(p, w, h, angle, style, gain, s = 0, k = 0) {
    if (gain <= 5e-4 || w <= 0 || h <= 0) return;
    const i = this.count++;
    this.center.setXYZW(i, p.x, p.y, p.z, 0);
    this.x.setXYZ(i, w * 0.5, h * 0.5, angle);
    this.profile.setXYZW(i, style, gain, s, k);
  }
  line(p, axis, length, width, style, gain, offset = 0) {
    if (gain <= 5e-4 || length <= 0 || width <= 0) return;
    const i = this.count++, d = offset * length;
    this.center.setXYZW(i, p.x + axis.x * d, p.y + axis.y * d, p.z + axis.z * d, 1);
    this.x.setXYZ(i, axis.x * length * 0.5, axis.y * length * 0.5, axis.z * length * 0.5);
    this.y.setXYZ(i, width * 0.5, 0, 0);
    this.profile.setXYZW(i, style, gain, 0, 0);
  }
  plane(p, a, b, w, h, angle, style, gain, s = 0, k = 0) {
    if (gain <= 5e-4 || w <= 0 || h <= 0) return;
    const i = this.count++, c = Math.cos(angle), d = Math.sin(angle);
    this.center.setXYZW(i, p.x, p.y, p.z, 2);
    this.x.setXYZ(
      i,
      (a.x * c + b.x * d) * w * 0.5,
      (a.y * c + b.y * d) * w * 0.5,
      (a.z * c + b.z * d) * w * 0.5
    );
    this.y.setXYZ(
      i,
      (b.x * c - a.x * d) * h * 0.5,
      (b.y * c - a.y * d) * h * 0.5,
      (b.z * c - a.z * d) * h * 0.5
    );
    this.profile.setXYZW(i, style, gain, s, k);
  }
  commit() {
    if (this.count > this.center.count) throw new Error(this.mesh.name + " exceeded capacity");
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count)
      for (const a of [this.center, this.x, this.y, this.profile]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.count * a.itemSize);
        a.needsUpdate = true;
      }
    this.count = 0;
  }
};

// gallery:dust.ts
var particles = `
fn particleLight(q:vec2f,style:vec4f,atlas:texture_2d<f32>,smp:sampler)->vec4f {
  let i=i32(round(style.x));
  let tiles=array<i32,10>(0,1,1,2,3,4,5,2,6,3);
  let id=tiles[i];
  let tile=vec2f(f32(id%3),f32(id/3));
  let uv=(tile+clamp(q*.5+vec2f(.5),vec2f(.001),vec2f(.999)))/3.;
  let value=textureSampleBias(atlas,smp,uv,select(0.,-.76,i==4||i==9)).r;
  let v=select(value,value*(.75+.25*value),i==5);
  let white=vec3f(.92,.97,1.);
  let ice=vec3f(.55,.85,1.);
  let blue=vec3f(.20,.50,1.);
  var rgb:vec3f;
  switch i {
    case 0: { rgb=mix(blue,white,smoothstep(.05,.75,v))*style.z; }
    case 1: { rgb=ice*1.32; }
    case 2: { rgb=white*1.92; }
    case 3: { rgb=mix(vec3f(.05,.16,.70),blue,smoothstep(0.,1.,v))*1.5; }
    case 4: { rgb=mix(blue,white,smoothstep(.11,.67,v))*5.1; }
    case 5: { rgb=mix(blue,white,smoothstep(.15,.8,v))*1.8; }
    case 6: { rgb=mix(blue,white,smoothstep(.15,.8,v))*1.5; }
    case 7: { rgb=mix(blue,white,smoothstep(.0,1.,v))*2.4; }
    case 8: { rgb=mix(vec3f(.036,.056,.096),vec3f(.30,.42,.52),smoothstep(0.,1.,v))*1.1; }
    default: { rgb=mix(vec3f(.04,.20,.74),vec3f(.51,.8125,1.45),smoothstep(.2,.8,v))*3.; }
  }
  return vec4f(rgb*vec3f(1.17,1.05,.96),saturate(v*style.y));
}`;
var noise2 = `
fn grainHash(p:vec2f)->f32 {
  var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
  a+=vec3f(dot(a,a.yzx+vec3f(19.19)));
  return fract((a.x+a.y)*a.z);
}
fn grain(p:vec2f)->f32 {
  let i=floor(p); let f0=fract(p); let f=f0*f0*(vec2f(3.)-2.*f0);
  return mix(mix(grainHash(i),grainHash(i+vec2f(1,0)),f.x),
             mix(grainHash(i+vec2f(0,1)),grainHash(i+vec2f(1.)),f.x),f.y);
}
`;
var chroma = `
fn astral(p:vec2f,style:vec4f)->vec4f {
  let r=length(p); let t=style.z*1.2;
  let drift=vec2f(.13,-.21)*t;
  let n=grain(p*4.6+drift)*.66+grain(p*12.5-drift)*.34-.5;
  let phi=atan2(p.y,p.x+.00001);
  let phase=phi*7.+r*2.+t;
  let lobe=.5+.5*cos(phase+n*1.4);
  let d=r*(1.19-.39*lobe*lobe)+.032*sin(phase*2.-r*8.)-n*.24;
  let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
  let pool=1.-smoothstep(.34,.75,d);
  let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
  let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
  let haze=max(0.,mix(r,d,.27));
  let falloff=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
  let mask=falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n);
  let c=mix(vec3f(.009,.014,.084),vec3f(.083,.056,.26),saturate(.24+.21*lip+.12*vein+.13*n));
  return vec4f(c,mask*saturate(style.y)*.385);
}
${noise2}`;
var strike = `
fn strikeFront(q:vec2f,style:vec4f)->vec4f {
  let r=dot(q,q);
  let base=vec3f(1.,.31,.06);
  let color=select(mix(base,vec3f(1.),.56),base,style.x>.5);
  let v=select((exp2(-r*9.)+exp2(-r*69.)*3.4)*saturate(1.-r),exp2(-q.y*q.y*9.)*saturate(1.-q.x*q.x),style.x>.5);
  return vec4f(color*v*style.y,1.);
}`;
var crater = `
fn crater(p:vec2f,style:vec4f,atlas:texture_2d<f32>,smp:sampler,clock:f32,eye:vec3f)->vec4f {
  let uv=p*.5+vec2f(.5);
  let r=length(p);
  let age=style.x; let life=style.y; let seed=style.z;
  let a=saturate(age/life);
  let nuv=uv*1.7+seed*vec2f(3.71,1.93);
  let n=textureSampleLevel(atlas,smp,(vec2f(2,2)+fract(nuv))/3.,0.).r;
  let n2=textureSampleLevel(atlas,smp,(vec2f(2,2)+fract(nuv*2.3+vec2f(.37)))/3.,0.).r;
  let line=textureSample(atlas,smp,(vec2f(1,2)+uv)/3.).r;
  let open=smoothstep(0.,.2,age/.09*1.2-r);
  let depth=line*open;
  let flash=exp(-age*9.);
  let shrink=smoothstep(.3,.95,a);
  let th=mix(.2,.3,saturate(age/.25))+shrink*.56;
  let e=smoothstep(th,th+.10,depth+(n-.5)*(.10+.5*shrink))*(1.-smoothstep(.86,.97,a));
  let core=smoothstep(th+.16,th+.34,depth)*.85*mix(1.,.35,shrink);
  let breathe=1.-.3*(.5+.5*sin(clock*(7.+seed*5.)+seed*40.+n2*9.))*saturate(age*3.);
  let blue=vec3f(.35,.75,1.6);
  let energy=mix(blue,vec3f(1.6*1.15),core);
  var light=energy*e*(3.2*1.7*mix(1.,.6,shrink)+5.*flash)*breathe;
  let warm=depth*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*3.;
  light+=blue*warm*.5*(1.+3.*flash);
  let bloom=saturate(1.-r);
  light+=blue*bloom*bloom*flash*.9;
  let gone=smoothstep(.8,1.,a)*1.05;
  let eat=n*.72+depth*.28;
  let left=smoothstep(gone-.06,gone+.02,eat)*step(.0001,1.05-gone);
  let dark=smoothstep(.03,.22,depth+(n2-.5)*.10)*.86*left;
  let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,depth);
  light+=blue*ember*.7*(1.-smoothstep(.9,1.,a));
  let fade=step(.0,eye.y)*mix(.017,1.,exp(-15.*age));
  return vec4f((vec3f(.012,.012,.016)*dark+light*left)*fade,dark*fade);
}`;

// gallery:crust.ts
import * as T6 from "three/webgpu";
import * as N5 from "three/tsl";
var elevation = `
fn skyBed(p:vec3f,field:texture_2d<f32>,smp:sampler,grid:vec4f,on:f32)->vec3f {
  let uv=(vec2f(p.x,-p.z)-grid.xy+vec2f(.5))*grid.zw;
  let amount=textureSampleLevel(field,smp,uv,0.).r;
  return p-vec3f(0.,(1.48*amount+.004*step(.011,amount))*on,0.);
}`;
var crustColor = `
fn skyBedLight(base:vec3f,p:vec3f,field:texture_2d<f32>,smp:sampler,grid:vec4f,on:f32,rock:texture_2d<f32>,rep:sampler)->vec3f {
  let xz=vec2f(p.x,-p.z);
  let m=(xz-grid.xy+vec2f(.5))*grid.zw;
  let depth=textureSampleLevel(field,smp,m,0.).r*on;
  let rockUV=xz*.188+vec2f(.054,-.09)*p.y;
  let dx=dpdx(rockUV); let dy=dpdy(rockUV);
  if(depth<=.011){return base;}
  let d=depth*1.35;
  let uv=vec2f(dot(xz,vec2f(.813,.582)),dot(xz,vec2f(-.582,.813)));
  let strata=erosionNoise(uv*.83+vec2f(.43,2.13));
  let grit=erosionNoise(uv*4.23+vec2f(strata*2.4));
  let dust=erosionNoise(xz*13.47+vec2f(grit*.53));
  let chip=1.56*(strata-.5)+1.17*(grit-.5)+.67*(dust-.5);
  let lip=(1.-smoothstep(.013,.108,abs(d-.144+.082*chip)))*smoothstep(-.43,.57,chip);
  let wall=vec3f(.009,.012,.022)*(.73+.28*chip)*(.66+.34*saturate(1.-d));
  let ground=mix(base,wall,smoothstep(.012,.32,d)*.89)+vec3f(.165,.039,.014)*lip;
  let sx=vec2f(.72*grid.z,0.); let sz=vec2f(0.,.72*grid.w);
  let gx=textureSampleLevel(field,smp,m+sx,0.).r-textureSampleLevel(field,smp,m-sx,0.).r;
  let gz=textureSampleLevel(field,smp,m+sz,0.).r-textureSampleLevel(field,smp,m-sz,0.).r;
  let scarNormal=normalize(vec3f(gx*1.48,1.44,gz*1.48));
  let light=.74+.61*saturate(dot(scarNormal,vec3f(.089136,.235573,.96776)));
  let raw=textureSampleGrad(rock,rep,rockUV,dx,dy).rgb;
  var eroded=ground*light*(vec3f(.51)+raw*vec3f(1.95,2.75,4.61));
  eroded+=raw*vec3f(.21,.07,.026)*smoothstep(.018,.19,depth)*.92;
  return mix(base,eroded*vec3f(.75,.83,.86),smoothstep(.012,.091,depth));
}
fn erosionHash(p:vec2f)->f32 {
  let v=fract(vec3f(p,7.3)*.3183099+vec3f(.1))*17.;
  return fract(v.x*v.y*v.z*(v.x+v.y+v.z));
}
fn erosionNoise(p:vec2f)->f32 {
  let i=floor(p); let f0=fract(p); let f=f0*f0*(vec2f(3.)-2.*f0);
  return mix(mix(erosionHash(i),erosionHash(i+vec2f(1,0)),f.x),
             mix(erosionHash(i+vec2f(0,1)),erosionHash(i+vec2f(1.)),f.x),f.y);
}`;
function surface(x0, z0, width, height) {
  const nx = width + 2, nz = height + 2;
  const geo = new T6.PlaneGeometry(2, 2, nx - 1, nz - 1);
  const pos = geo.getAttribute("position"), uv = geo.getAttribute("uv");
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = i === 0 ? -2500 : i === nx - 1 ? 2500 : x0 + i - 1;
      const z = j === 0 ? 2500 : j === nz - 1 ? -2500 : z0 + height - j;
      const k = i + j * nx;
      pos.setXYZ(k, x, 0, -z);
      uv.setXY(k, 0.5 + x / 5e3, 0.5 + z / 5e3);
    }
  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}
function grain(x, z) {
  const u = Math.floor(x), v = Math.floor(z), a = x - u, b = z - v;
  function gradient(i, j) {
    const phi = random(Math.imul(i, 747796405) ^ Math.imul(j, 2246822519))() * Math.PI * 2;
    return Math.cos(phi) * (x - i) + Math.sin(phi) * (z - j);
  }
  const fade = (x2) => x2 * x2 * x2 * (10 + x2 * (-15 + x2 * 6));
  const mix = (a2, b2, x2) => a2 + (b2 - a2) * x2;
  return mix(
    mix(gradient(u, v), gradient(u + 1, v), fade(a)),
    mix(gradient(u, v + 1), gradient(u + 1, v + 1), fade(a)),
    fade(b)
  ) * 0.71;
}
function strikes(hits) {
  const list = [];
  for (const hit of hits) {
    const y = Math.max(0, Math.abs(hit.point.y) - 1.1);
    for (const scale of hit.big ? [1, 1.2] : [1]) {
      const r0 = hit.radius * scale;
      if (y >= r0) continue;
      const r = clamp(Math.sqrt(r0 * r0 - y * y) * 0.87, 1.65, 34);
      const power = clamp(0.128 + 0.022 * (hit.big ? 14.4 : 9) + 0.015 * r, 0.2, 1);
      list.push({ x: hit.point.x, z: -hit.point.z, at: hit.time, r, power });
    }
  }
  return list;
}
function crust(layer, h, scars, hits) {
  const stamps = strikes(hits);
  const empty = () => {
  };
  if (!stamps.length) return empty;
  const floor = h.scene.children.find((o) => o instanceof T6.Mesh && o.material?.name === "ArenaFloor");
  if (!(floor instanceof T6.Mesh) || !(floor.material instanceof T6.MeshBasicNodeMaterial) || !floor.material.colorNode)
    return empty;
  const original = floor.geometry, previous = floor.material;
  let raw;
  floor.material.colorNode.traverse((n) => {
    const map = n.value;
    if (map instanceof T6.Texture && map.name === "T_RawStone") raw = map;
  });
  if (!raw) return empty;
  const x0 = Math.floor(Math.min(...stamps.map((q) => q.x - q.r * 1.19))) - 2;
  const z0 = Math.floor(Math.min(...stamps.map((q) => q.z - q.r * 1.19))) - 2;
  const width = Math.ceil(Math.max(...stamps.map((q) => q.x + q.r * 1.19))) - x0 + 3;
  const height = Math.ceil(Math.max(...stamps.map((q) => q.z + q.r * 1.19))) - z0 + 3;
  const bytes = new Uint8Array(width * height);
  const chips = Float32Array.from(
    bytes,
    (_, i) => grain((768 + x0 + i % width) * 0.38, (768 + z0 + Math.floor(i / width)) * 0.38)
  );
  const field = new T6.DataTexture(bytes, width, height, T6.RedFormat);
  field.name = "Sky | ImpactCrust";
  field.unpackAlignment = 1;
  field.minFilter = field.magFilter = T6.LinearFilter;
  field.needsUpdate = true;
  layer.textures.add(field);
  const grid = N5.uniform(new T6.Vector4(x0, z0, 1 / width, 1 / height));
  const on = N5.uniform(0).onRenderUpdate(() => h.root.visible && layer.root.visible ? 1 : 0);
  const depth = N5.texture(field), rock = N5.texture(raw);
  const args = [depth, N5.sampler(depth), grid, on];
  const mat = previous.clone();
  mat.positionNode = shade(elevation, N5.positionGeometry, ...args);
  mat.colorNode = shade(
    crustColor,
    previous.colorNode,
    N5.positionWorld,
    ...args,
    rock,
    N5.sampler(rock)
  );
  const geo = surface(x0, z0, width, height);
  layer.materials.add(mat);
  layer.geometry.add(geo);
  floor.geometry = geo;
  floor.material = mat;
  layer.cleanups.push(() => {
    if (floor.geometry === geo) floor.geometry = original;
    if (floor.material === mat) floor.material = previous;
  });
  const patch = new T6.PlaneGeometry(2, 2, 12, 12);
  scars.mesh.geometry.setAttribute("position", patch.getAttribute("position"));
  scars.mesh.geometry.setIndex(patch.getIndex());
  const decal = scars.mesh.material;
  decal.positionNode = shade(elevation, decal.positionNode, ...args);
  const prints = [];
  let cached = 0;
  return (now) => {
    let count = 0;
    while (count < stamps.length && stamps[count].at <= now + 1e-5) count++;
    if (count === cached && now < stamps[0].at + 14) return;
    cached = count;
    prints.length = 0;
    for (let i = 0; i < count; i++) {
      const hit = stamps[i];
      if (now - hit.at >= 16) continue;
      const prior = prints.find((q) => (q.x - hit.x) ** 2 + (q.z - hit.z) ** 2 <= q.r * q.r * 0.13);
      if (!prior) prints.push({ ...hit });
      else if (hit.at - prior.at >= 0.45 || hit.power > prior.power + 0.01 || hit.r > prior.r + 0.14) {
        prior.at = hit.at;
        prior.r = Math.max(prior.r, hit.r);
        prior.power = Math.max(prior.power, hit.power);
      }
    }
    bytes.fill(0);
    for (const q of prints) {
      const strength = q.power * (1 - smooth(14, 16, now - q.at));
      const reach = q.r * 1.19;
      for (let z = Math.floor(q.z - reach); z <= Math.ceil(q.z + reach); z++) {
        for (let x = Math.floor(q.x - reach); x <= Math.ceil(q.x + reach); x++) {
          const i = x - x0 + (z - z0) * width;
          const f = Math.hypot(x - q.x, z - q.z) / q.r;
          const chip = chips[i];
          const shape2 = strength * smooth(0, 1, (1.02 - f + chip * 0.31) * 1.82) * (1 - 0.21 * f + 0.21 * chip);
          bytes[i] = Math.max(bytes[i], Math.round(clamp(shape2) * 255));
        }
      }
    }
    field.needsUpdate = true;
  };
}

// gallery:motion.ts
var Kind = {
  Star: 0,
  Ice: 1,
  Heart: 2,
  Soft: 3,
  Spark: 4,
  Ring: 5,
  Shock: 6,
  Column: 7,
  Dust: 8,
  ScarSpark: 9
};
var groundRight = new V(1, 0, 0);
var groundUp = new V(0, 0, -1);
var tau = Math.PI * 2;
var airDrag = (age, damping) => (1 - Math.exp(-damping * age)) / damping;
function sphere(v, u, a) {
  const h = 2 * u - 1, r = Math.sqrt(1 - h * h);
  return v.set(r * Math.cos(a), h, -r * Math.sin(a));
}
function cubic(t, a, b, da, db) {
  return a + (b - a) * t * t * (3 - 2 * t) + t * (1 - t) * (da * (1 - t) - db * t);
}
function curve(t, a, k, b, c) {
  const m = ((b - a) / k + (c - b) / (1 - k)) * 0.5;
  return t < k ? cubic(t / k, a, b, b - a, k * m) : cubic((t - k) / (1 - k), b, c, (1 - k) * m, c - b);
}
function alpha(t, a, k, b, c) {
  return t < k ? a + (b - a) * (t / k) : b + (c - b) * ((t - k) / (1 - k));
}
function lightState(h) {
  const lamps = h.state?.lamps.value.elements, colors = h.state?.colors.value.elements;
  const scores = new Float32Array(4);
  return {
    clear() {
      scores.fill(0);
      lamps?.fill(0);
      colors?.fill(0);
    },
    lamp(p, range, power) {
      if (!lamps || !colors || power <= 0) return;
      let slot = 0;
      for (let i = 1; i < 4; i++) if (scores[i] < scores[slot]) slot = i;
      if (scores[slot] >= power) return;
      scores[slot] = power;
      const j = slot * 4;
      lamps[j] = p.x;
      lamps[j + 1] = p.y;
      lamps[j + 2] = p.z;
      lamps[j + 3] = 1 / (range * range);
      colors[j] = 0.55 * power;
      colors[j + 1] = 0.8 * power;
      colors[j + 2] = power;
    }
  };
}

// gallery:ground.ts
function hash(k) {
  const n = Math.imul(k, 747796405) + 2891336453 >>> 0;
  return (Math.imul(n ^ n >>> 16, 2246822519) & 65535) / 65536;
}
function impacts(meteors2, baseY, impactSize) {
  const events = meteors2.map((m, i) => {
    const big = m.kind > 0, scale = impactSize * (m.kind === 2 ? 1.8 : 1), size = scale * (big ? 2 : 1);
    return {
      point: m.to,
      time: m.landClock ?? m.start + m.fly,
      size,
      scale,
      radius: size * 3.2,
      big,
      seed: m.seed,
      index: i,
      floor: m.to.y - baseY < 1.2,
      scar: false,
      spark: false
    };
  });
  events.sort((a, b) => a.time - b.time || b.index - a.index);
  let lastSpark = -1, serial = 0;
  for (const hit of events) {
    if (!hit.floor) continue;
    meteors2[hit.index].strikeId = ++serial;
    hit.index = serial;
    hit.scar = !events.some(
      (e) => e.scar && hit.time - e.time < 0.35 && e.point.distanceTo(hit.point) < hit.size * 1.9 * 0.4
    );
    if (hit.scar && hit.time - lastSpark >= 0.06) {
      lastSpark = hit.time;
      hit.spark = true;
    }
  }
  return events;
}
function landings(layer, h, trace, added, smoke, impact, scars, lighting) {
  const events = impacts(trace.meteors, trace.baseY, trace.impactSize);
  const p = new V(), v = new V(), axis = new V(), center = new V(), toward = new V(), source = new V();
  const bed = crust(layer, h, scars, events);
  function hot(e, age) {
    const { point: point2, size, scale, big } = e;
    const u = age / (big ? 0.16 : 0.12);
    if (u < 1) {
      const w = 5.5 * size * curve(u, 0.4, 0.25, 1, 0.3);
      added.billboard(
        p.copy(point2).addScaledVector(up, 0.4 * scale),
        w,
        w,
        0,
        Kind.Star,
        clamp(2 - 2 * u),
        3.4
      );
    }
    const g = age / (big ? 0.4 : 0.2);
    if (g < 1) {
      added.billboard(
        p.copy(point2).addScaledVector(up, 0.3 * scale),
        3.6 * size,
        3.6 * size,
        0,
        Kind.Ice,
        0.8 * (1 - g)
      );
      added.billboard(
        p.copy(point2).addScaledVector(up, 4 * size),
        0.7 * size * (1 - 0.9 * g),
        9 * size * curve(g, 0.5, 0.3, 1, 1.2),
        0,
        Kind.Column,
        1 - g
      );
    }
    const r = age / (big ? 0.72 : 0.36);
    if (r < 1) {
      const w = 7 * size * (0.15 + 0.85 * r);
      added.plane(
        p.copy(point2).addScaledVector(up, 0.08 * scale),
        groundRight,
        groundUp,
        w,
        w,
        0,
        Kind.Shock,
        1 - r
      );
    }
    if (big && age > 0.06 && age < 0.66) {
      const q = (age - 0.06) / 0.6, w = 20 * scale * (0.2 + 0.8 * q);
      added.plane(
        p.copy(point2).addScaledVector(up, 0.1 * scale),
        groundRight,
        groundUp,
        w,
        w,
        0,
        Kind.Shock,
        0.7 * (1 - q)
      );
    }
    const flash = age / (big ? 0.45 : 0.28);
    if (flash < 1) lighting.lamp(point2, big ? 22 : 11, (big ? 20 : 9) * curve(flash, 1, 0.3, 0.5, 0));
  }
  function jet(e, age, scar = false) {
    const size = scar ? clamp(e.size * 1.9 * 0.45, 0.6, 4) : e.size;
    const rng = random((e.seed * 1e5 | 0) + (scar ? 533 : 0));
    const total = scar ? 9 : e.big ? 70 : 26;
    const drag = scar ? 1.5 : 0.6, gravity = scar ? 12.753 : 17.658;
    const reach = airDrag(age, drag), drop = (age - reach) * gravity / drag;
    if (scar) source.copy(e.point).setY(0.08);
    else source.copy(e.point).addScaledVector(up, 0.1 * e.scale);
    for (let j = 0; j < total; j++) {
      const u = age / (scar ? 0.25 + 0.35 * rng() : 0.4 + 0.5 * rng());
      const w = size * (scar ? 0.04 + 0.05 * rng() : 0.05 + 0.07 * rng());
      const speed = size * (scar ? 4 + 7 * rng() : 6 + 9 * rng());
      const a = rng() * tau, r = Math.sqrt(rng()), sin = Math.sin(a), cos = Math.cos(a);
      if (u >= 1) continue;
      const tilt = r * (scar ? 0.781286 : 0.900404);
      axis.set(cos * tilt, 1, sin * tilt).normalize();
      const radius = r * size * (scar ? 0.35 : 0.3);
      p.set(radius * cos, -drop * e.scale, radius * sin).add(source).addScaledVector(axis, speed * reach);
      v.copy(axis).multiplyScalar(speed * Math.exp(-age * drag)).addScaledVector(up, -gravity * reach * e.scale);
      const length = (scar ? 2.2 : 1.5) * w + (scar ? 0.04 : 0.05) * v.length();
      added.line(
        p,
        v.normalize(),
        length,
        w,
        scar ? Kind.ScarSpark : Kind.Spark,
        scar ? clamp(2 - 2 * u) : alpha(u, 1, 0.6, 0.9, 0),
        -0.35
      );
    }
    if (scar && age < 0.2) {
      const q = age / 0.2, w = 3.2 * size * curve(q, 0.4, 0.3, 1, 1.2);
      added.plane(source, groundRight, groundUp, w, w, 0, Kind.Ice, 0.55 * (1 - q));
    }
  }
  function haze(e, age) {
    const rng = random((e.seed * 1e5 | 0) + 7933);
    const reach = airDrag(age, 1.5);
    for (let j = 0; j < (e.big ? 14 : 7); j++) {
      const u = age / (0.8 + 0.7 * rng()), w = (2.2 + 1.4 * rng()) * e.size;
      sphere(axis, rng(), tau * rng());
      const radius = e.size * (0.8 * Math.cbrt(rng()) + (1 + 2.2 * rng()) * reach);
      const angle = tau * rng() + (rng() - 0.5) * Math.PI / 3 * age;
      if (u >= 1) continue;
      p.copy(e.point).addScaledVector(up, 0.5 * e.size).addScaledVector(axis, radius);
      const d = w * curve(u, 0.5, 0.3, 0.9, 1.3);
      const a = u < 0.12 ? 0.5 * u / 0.12 : u < 0.5 ? 0.5 - 0.2 * (u - 0.12) / 0.38 : 0.6 * (1 - u);
      smoke.billboard(p, d, d, angle, Kind.Dust, a);
    }
    for (let j = 0; j < (e.big ? 40 : 14); j++) {
      const u = age / (0.7 + 0.9 * rng()), w = (0.04 + 0.06 * rng()) * e.scale;
      sphere(axis, rng(), tau * rng());
      const radius = e.size * 1.2 * Math.cbrt(rng()) + (0.5 + (3 * e.size - 0.5) * rng()) * age;
      const phase = rng() * tau;
      if (u >= 1) continue;
      p.copy(e.point).addScaledVector(axis, radius).addScaledVector(up, 0.8 * age);
      p.x += Math.sin(phase + age * 4.4) * 0.6 * age;
      p.z += Math.cos(phase + age * 3.1) * 0.6 * age;
      added.billboard(p, w * (1 - u), w * (1 - u), 0, Kind.Ice, alpha(u, 1, 0.6, 0.7, 0));
    }
  }
  function forward(e, age, eye, serial) {
    const r = e.radius, u = age / 0.54, fade = 1 - u, flash = Math.exp(-8.4 * u);
    const size = Math.min(r * 0.56, 3.2) * (0.51 + 0.49 * flash);
    center.copy(e.point).setY(trace.baseY);
    const dist = toward.copy(eye).sub(center).length();
    center.addScaledVector(toward.normalize(), Math.min(0.23, dist * 0.016));
    impact.billboard(center, 2 * size, 2 * size, 0, 0, flash * fade * 3.7);
    for (let j = 0; j < 14; j++) {
      const id = serial * 17 % 971 + j * 37, h2 = hash(id), g = hash(id + 1), b = hash(id + 2);
      const a = j * 2.4 + g * 0.71;
      axis.set(Math.cos(a), 1.25 + g * 2, -Math.sin(a)).normalize();
      const extent = r * (0.26 + 0.83 * b);
      const length = extent * 0.17 * (1 - 0.72 * u);
      p.copy(center).addScaledVector(axis, extent * u * (1.68 - 0.68 * u)).addScaledVector(up, -0.41 * u * u);
      impact.line(p, axis, length, 0.084 + 0.11 * h2, 1, 1.15 * (1.1 + g * 5.3) * fade * fade, 0.5);
    }
  }
  return (m) => {
    bed(m.clock);
    if (m.stage < Stage.Rain) return;
    for (const e of events) {
      const time = m.clock - e.time;
      if (time < -1e-5) continue;
      const age = Math.max(0, time) + trace.step;
      if (age < 0.75) hot(e, age);
      if (age < 0.9) jet(e, age);
      if (age < 1.6) haze(e, age);
      if (!e.floor) continue;
      if (time < 0.54) forward(e, Math.max(0, time), m.f.camera.position, e.index);
      if (e.scar) {
        if (e.spark && age < 0.6) jet(e, age, true);
        const life = e.big ? 6.3 : 4.5;
        if (age <= life) {
          const w = 3.8 * e.size;
          p.copy(e.point).setY(0.03);
          scars.plane(p, groundRight, groundUp, w, w, e.seed * tau, age, life, e.seed % 1);
        }
      }
    }
  };
}

// gallery:particles.ts
function stream(seed, age, end, rate, minLife, maxLife, emit) {
  const first = Math.max(1, Math.floor((age - maxLife) * rate) + 1);
  const last = Math.floor(Math.min(age, end) * rate + 1e-5);
  for (let j = first; j <= last; j++) {
    const rand = random(seed + 239 * j);
    const birth = j / rate, time = Math.max(0, age - birth), life = minLife + (maxLife - minLife) * rand();
    if (time < life) emit(time / life, rand, time, birth);
  }
}
function emitters(layer, h, trace, atlas) {
  const texture4 = N6.texture(atlas), smp = N6.sampler(texture4), clock = N6.uniform(0);
  const added = new Cards(layer, 4096, "Ice and starlight", 200, particles, T7.AdditiveBlending, texture4, smp);
  const smoke = new Cards(layer, 640, "Blue ash", 100, particles, T7.NormalBlending, texture4, smp);
  const wash = new Cards(layer, 4, "Astral underpaint", 5, chroma, T7.NormalBlending);
  const impact = new Cards(layer, 512, "Pressure sparks", 107, strike, T7.AdditiveBlending);
  const scars = new Cards(
    layer,
    80,
    "Eroding channels",
    10,
    crater,
    T7.CustomBlending,
    texture4,
    smp,
    clock,
    N6.cameraPosition
  );
  Object.assign(scars.mesh.material, { blendSrc: T7.OneFactor, blendDst: T7.OneMinusSrcAlphaFactor });
  const lighting = lightState(h);
  const land = landings(layer, h, trace, added, smoke, impact, scars, lighting);
  const { top, right, outward, launch, scopeSize, riftRadius } = trace;
  const sparkScale = h.params.riftSparks ?? 1;
  const p = new V(), d = new V(), vel = new V(), star = new V(), origin = new V(), dir = new V();
  const core = trace.target.clone().addScaledVector(outward, -6);
  const shotLength = trace.fired - trace.epoch;
  const arrive = trace.starts[Stage.Crack] - trace.epoch;
  const reveal = trace.starts[Stage.Reveal] - trace.epoch;
  function air(m, a, w, height, strength, time) {
    const cam = m.f.camera;
    dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const depth = origin.copy(a).sub(cam.position).dot(dir);
    if (depth < cam.near) return;
    w *= 1.12;
    height *= 0.99;
    const k = Math.min(
      1,
      depth * Math.tan(cam.fov * Math.PI / 360) * 1.16 / Math.max(1e-3, w * 0.62, height)
    );
    origin.copy(a).addScaledVector(dir, 0.08 * height * k);
    wash.billboard(origin, 2 * w * k, 2 * height * k, 0, 0, strength * smooth(0.09, 0.48, k), time);
  }
  function paint(m) {
    const { t, age, target, anchor, stage } = m;
    if (stage < Stage.Crack) {
      const size = 34 * scopeSize * (1.65 - 0.38 * smooth(0, 0.9, t));
      const enter = smooth(0, 0.19, t + trace.step);
      air(m, target, size, size, enter * 0.72, t);
      if (stage === Stage.Aim) air(m, anchor, 0.82, 0.76, enter * 0.77, t);
    } else if (stage < Stage.Rain) {
      const q = t - arrive, grow = smooth(0, 0.85, q);
      if (q < 1.38)
        air(
          m,
          target,
          riftRadius * (0.31 + 0.59 * grow),
          riftRadius * (0.31 + 0.42 * grow),
          0.72 * (1 - smooth(0.85, 1.38, q)),
          q
        );
    } else if (stage < Stage.Done) {
      const amount = stage === Stage.Close ? 1 - smooth(0, 1.6, age) : smooth(0.14, 1, age);
      p.copy(trace.ground).addScaledVector(up, 0.1);
      wash.plane(p, groundRight, groundUp, 73.44, 73.44 * 0.84, 0, 0, 0.68 * amount, t - arrive);
    }
  }
  function aim(m) {
    const { anchor, target, charge, t } = m;
    const r = t + trace.step;
    if (t < shotLength + 0.3) {
      stream(109, r, shotLength, 10, 0.22, 0.34, (u, rand) => {
        const size = (0.42 + 0.2 * rand()) * curve(u, 0.5, 0.4, 1, 0.6);
        added.billboard(anchor, size, size, 0, Kind.Star, alpha(u, 0, 0.3, 1, 0), 2.6);
      });
      stream(710, r, shotLength, 7, 0.3, 0.42, (u, rand) => {
        const size = 0.36 + 0.14 * rand();
        added.billboard(anchor, size, size, 0, Kind.Ice, alpha(u, 0, 0.3, 0.5, 0));
      });
      stream(974, r, shotLength, 24, 0.3, 0.5, (u, rand, age) => {
        sphere(d, rand(), rand() * tau).applyAxisAngle(outward, age * 2);
        const radius = 0.35 + 0.15 * rand() - 1.4 * age;
        p.copy(anchor).addScaledVector(d, radius);
        vel.copy(d).multiplyScalar(-1.4).addScaledVector(dir.crossVectors(outward, d), radius * 2);
        const size = 0.02 + 0.02 * rand(), length = size * 1.5 + vel.length() * 0.06;
        added.line(p, vel.normalize(), length, size, Kind.Spark, alpha(u, 0, 0.3, 1, 0.6), -0.35);
      });
      if (t < shotLength) lighting.lamp(anchor, 4, 2.4 * curve(r * 2 % 1, 0.7, 0.5, 1, 0.7));
    }
    if (t > arrive + 0.35) return;
    const scale = 34 * scopeSize * (1.35 - 0.35 * charge);
    stream(119, r, arrive, 7, 0.3, 0.45, (u, rand) => {
      const size = scale * (0.75 + 0.25 * rand()) * curve(u, 0.6, 0.4, 1, 0.7);
      added.billboard(target, size, size, 0, Kind.Star, alpha(u, 0, 0.3, 0.9, 0), 2.2);
    });
    const markTime = (dt) => 0.616 * dt - 0.232 * Math.max(0, dt - shotLength - 0.17);
    const ringAge = markTime(r);
    const last = markTime(arrive);
    for (let i = 0; i < 2; i++) {
      const rate = i ? 2.2 : 1.6, life = i ? 0.8 : 1.1;
      for (let j = 0; j <= Math.floor(Math.min(ringAge, last) * rate); j++) {
        const age = ringAge - j / rate, u = age / life;
        if (u >= 1) continue;
        const size = scale * (i ? 0.55 * (1.5 - 0.7 * u) : 1);
        const opacity = i ? alpha(u, 0, 0.3, 0.6, 0) : 0.75 * clamp(Math.min(u, 1 - u) * 5);
        added.plane(target, right, top, size, size, j * 1.541 + age * (i ? -2 : 0.97), Kind.Ring, opacity);
      }
    }
  }
  function muzzle(age) {
    const at = launch.from;
    if (age < 0.14) {
      const u = age / 0.14, w = 2.6 * curve(u, 0.4, 0.25, 1, 0.3);
      added.billboard(at, w, w, 0, Kind.Star, clamp(2 - 2 * u), 3.4);
    }
    if (age < 0.2) added.billboard(at, 1.78, 1.78, 0, Kind.Ice, 0.9 * (1 - age / 0.2));
    if (age < 0.3) {
      const w = 2.4 * (0.2 + 0.8 * age / 0.3);
      added.plane(at, right, top, w, w, 0, Kind.Shock, 1 - age / 0.3);
    }
    lighting.lamp(at, 8, 7 * (1 - age / 0.25));
    const rng = random(896);
    for (let i = 0; i < 28; i++) {
      const a = rng() * tau, rad = Math.sqrt(rng()), speed = 4 + 7 * rng(), life = 0.25 + 0.25 * rng(), size = 0.03 + 0.04 * rng();
      const u = age / life;
      if (u >= 1) continue;
      d.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(top, Math.sin(a));
      vel.copy(outward).addScaledVector(d, rad * 0.44523).normalize();
      p.copy(at).addScaledVector(d, rad * 0.1).addScaledVector(vel, speed * airDrag(age, 2));
      added.line(
        p,
        vel,
        1.5 * size + 0.05 * speed * Math.exp(-age * 2),
        size,
        Kind.Spark,
        alpha(u, 1, 0.6, 0.8, 0),
        -0.35
      );
    }
  }
  function launchStar(m) {
    const since = m.t - shotLength;
    if (since < 0 || m.t >= arrive + 0.9) return;
    if (since < 0.5) muzzle(since + trace.step);
    const x = travel(clamp(since / 0.9)), scale = 1 + 13 * x;
    point(launch, x, star);
    const r = since, end = arrive - shotLength;
    stream(315, r, end, 26, 0.09, 0.15, (u, rand) => {
      const w = (1.5 + 0.8 * rand()) * scale;
      added.billboard(star, w, w, 0, Kind.Star, alpha(u, 0.7, 0.4, 1, 0), 3.6);
    });
    stream(316, r, end, 20, 0.1, 0.16, (u, rand) => {
      const w = (0.4 + 0.15 * rand()) * scale;
      added.billboard(star, w, w, 0, Kind.Heart, alpha(u, 0.7, 0.4, 1, 0));
    });
    stream(317, r, end, 14, 0.2, 0.3, (u, rand) => {
      const w = (1.6 + 0.5 * rand()) * scale;
      added.billboard(star, w, w, 0, Kind.Soft, alpha(u, 0, 0.3, 0.6, 0));
    });
    stream(318, r, end, 50, 0.6, 1.2, (u, rand, age, birth) => {
      const s = travel(clamp(birth / 0.9)), k = 1 + 13 * s;
      point(launch, s, p);
      sphere(d, rand(), rand() * tau);
      p.addScaledVector(d, k * (0.25 * rand() + (0.1 + 0.5 * rand()) * age));
      p.addScaledVector(top, 0.35 * k * Math.sin(7 * age + rand() * tau) * age);
      const w = (0.03 + 0.05 * rand()) * scale * curve(u, 1, 0.6, 0.8, 0);
      added.billboard(
        p,
        w,
        w,
        0,
        Kind.Ice,
        u < 0.1 ? 10 * u : u < 0.7 ? 1 - 0.5 * (u - 0.1) : 0.7 * (1 - u) / 0.3
      );
    });
    if (since < end) lighting.lamp(star, 9, 5 * curve(since / 0.4 % 1, 0.8, 0.5, 1, 0.8));
  }
  function hit(m) {
    const { stage, target } = m;
    if (stage < Stage.Crack || stage >= Stage.Reveal) return;
    const age = m.t - arrive + trace.step;
    if (age < 0.22) {
      const u = age / 0.22, w = riftRadius * 1.5 * curve(u, 0.3, 0.2, 1, 0.35);
      added.billboard(target, w, w, 0, Kind.Star, clamp(2 - 2 * u), 3.4);
    }
    if (age < 0.4)
      added.billboard(target, 1.3 * riftRadius, 1.3 * riftRadius, 0, Kind.Soft, 0.9 * (1 - age / 0.4));
    const scale = riftRadius * (stage === Stage.Crack ? (0.11 + 0.22 * clamp(m.age / 0.85)) * (1 + 0.2 * Math.sin(m.clock * 47)) : 0.5);
    if (stage === Stage.Black || stage === Stage.Invert)
      added.billboard(core, scale * 0.9, scale * 0.9, 0, Kind.Heart, 0.85);
    stream(225, age, age, 24, 0.08, 0.14, (u, rand) => {
      const w = scale * (0.36 + 0.14 * rand());
      added.billboard(core, w, w, 0, Kind.Heart, alpha(u, 0.7, 0.4, 1, 0));
    });
    stream(226, age, age, 14, 0.2, 0.3, (u, rand) => {
      const w = scale * (1.5 + 0.5 * rand());
      added.billboard(core, w, w, 0, Kind.Soft, alpha(u, 0, 0.3, 0.7, 0));
    });
    stream(227, age, age, 18, 0.08, 0.14, (u, rand) => {
      const w = scale * (1.2 + 0.7 * rand());
      added.billboard(core, w, w, 0, Kind.Star, alpha(u, 0.6, 0.4, 1, 0), 3.6);
    });
  }
  function burst(age) {
    if (age < 0 || age > 3.2) return;
    if (age < 0.4)
      added.billboard(trace.target, 3 * riftRadius, 3 * riftRadius, 0, Kind.Soft, 0.55 * (1 - age / 0.4));
    if (age < 0.8) {
      const rand2 = random(8617);
      for (let i = 0; i < Math.round(160 * sparkScale); i++) {
        const a = rand2() * tau, r = 0.9 * (0.75 + 0.25 * rand2()), speed = 1 + 2.2 * rand2(), u = age / (0.35 + 0.45 * rand2()), size = riftRadius * (0.012 + 0.018 * rand2());
        if (u >= 1) continue;
        d.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(top, Math.sin(a));
        p.copy(trace.target).addScaledVector(d, riftRadius * (r + speed * airDrag(age, 1.6)));
        added.line(
          p,
          d,
          2.5 * size + 0.05 * speed * Math.exp(-age * 1.6) * riftRadius,
          size,
          Kind.Spark,
          alpha(u, 1, 0.5, 0.8, 0),
          -0.35
        );
      }
    }
    const rand = random(4759);
    for (let i = 0; i < Math.round(220 * sparkScale); i++) {
      const a = rand() * tau, r = 0.65 + 0.35 * rand(), speed = 0.03 + 0.22 * rand(), u = age / (1.6 + 1.6 * rand()), size = riftRadius * (6e-3 + 0.01 * rand());
      if (u >= 1) continue;
      d.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(top, Math.sin(a));
      p.copy(trace.target).addScaledVector(d, riftRadius * (r + speed * age)).addScaledVector(outward, 0.05 * riftRadius * Math.sin(a * 67 + age * 1.4));
      const w = size * curve(u, 1, 0.6, 0.8, 0);
      const opacity = u < 0.1 ? u * 10 : u < 0.3 ? 1 - 3.5 * (u - 0.1) : u < 0.5 ? 0.3 + 3.5 * (u - 0.3) : u < 0.7 ? 1 - 3 * (u - 0.5) : 0.4 * (1 - u) / 0.3;
      added.billboard(p, w, w, 0, Kind.Ice, opacity);
    }
  }
  return (m) => {
    clock.value = m.clock;
    lighting.clear();
    paint(m);
    aim(m);
    launchStar(m);
    hit(m);
    if (m.t >= reveal) burst(m.t - reveal + trace.step);
    land(m);
    for (const batch of [added, smoke, wash, impact, scars]) batch.commit();
  };
}

// gallery:optics.ts
import * as T8 from "three/webgpu";
import * as N7 from "three/tsl";

// gallery:lenses.ts
var optics = `
fn astLine(x:f32,w:f32,aa:f32)->f32 {return 1.-smoothstep(max(0.,w-aa*.65),w+aa*.65,abs(x));}
fn astBand(x:f32,a:f32,b:f32,aa:f32)->f32 {return smoothstep(a-aa,a+aa,x)*(1.-smoothstep(b-aa,b+aa,x));}
fn astStar(p:vec2f,s:f32)->f32 {
  let q=abs(p)/s;
  return exp2(-2.1*length(q))+exp2(-min(q.x+23.*q.y,23.*q.x+q.y));
}
fn astDust(p:vec2f,aa:f32,clock:f32)->f32 {
  let cell=floor(p*21.); let uv=fract(p*21.)-vec2f(.5);
  var h=fract(cell.xyx*vec3f(.1031,.1030,.0973));
  h+=vec3f(dot(h,h.yzx+vec3f(33.33)));
  h=fract((h.xxy+h.yzz)*h.zyx);
  let q=(uv-.74*(h.xy-vec2f(.5)))/21.;
  return smoothstep(.72,.99,h.z)*(.67+.33*sin(clock*8.+32.*h.y))*exp2(-1.6*dot(q,q)/(aa*aa));
}
fn scopeOverlay(c:vec3f,uv:vec2f,scope:vec4f,view:vec4f)->vec3f {
  let radius=max(.01,scope.z); let aa=max(.001,1./(radius*view.y));
  let d=(uv-scope.xy)*vec2f(view.x,1.)/radius;
  let r=length(d); let a=atan2(d.y,d.x+1e-7); let turn=a*.159154943;
  let charge=saturate(view.z); let spin=view.w; let locked=smoothstep(.82,1.,charge);
  let inside=1.-smoothstep(.977,.994,r);
  let frost=vec3f(.26,.64,1.14); let pearl=vec3f(.73,.94,1.17); let brass=vec3f(1.49,.78,.24);
  let luma=dot(c,vec3f(.2126,.7152,.0722));
  let outer=mix(c,luma*vec3f(.38,.55,1.03),.47)*(.31-.22*smoothstep(1.,2.15,r));
  var glass=c*vec3f(.94,1.19,1.48)+sqrt(max(luma,0.))*vec3f(.042,.113,.201);
  glass+=vec3f(.002,.008,.026)+vec3f(.006,.03,.073)*pow(saturate(r),3.);
  let tint=mix(vec3f(1.43,1.27,1.14),vec3f(1.1,1.,.96),smoothstep(.14,.39,luma));
  var col=mix(outer,glass*tint,inside);
  let rim=exp2(-abs(r-.978)*18.);
  let sheen=pow(abs(cos(a+.92+spin*.41)),12.);
  col+=rim*(frost*(.034+.19*sheen)+vec3f(.046,.012,.082)*pow(abs(sin(a+.92)),8.));
  col+=astDust(d,aa*1.02,spin)*smoothstep(.21,.52,r)*frost*(.13+.38*inside);
  var tracery=0.;
  for(var j=0;j<2;j++){
    let phase=select(.64,-.38,j==0);
    let u=vec2f(cos(phase),sin(phase));
    let q=vec2f(dot(d,u),dot(d,vec2f(-u.y,u.x)));
    let axes=select(vec2f(1.17,.796),vec2f(1.49,.62),j==0);
    let e=q/axes;
    let theta=select(-1.,1.,j==0)*(spin*1.28+1.08+f32(j)*.96);
    let star=vec2f(cos(theta),sin(theta));
    let proximity=saturate(dot(star,e));
    tracery+=astLine(length(e)-1.,.00094,aa)*(.12+.28*pow(proximity,8.))*(.48+.52*inside);
    col+=select(brass,pearl,j==0)*astStar(q-axes*star,.018)*(.61+.27*locked);
  }
  let oct=abs(fract(turn*8.+.5)-.5); let gate=smoothstep(.027,.061,oct);
  let meter=abs(fract((turn+.021*spin)*144.+.5)-.5)*.043633;
  let major=abs(fract((turn+.021*spin)*24.+.5)-.5)*.2618;
  tracery+=astLine(r-.987,.0021,aa)*(.42+.61*sheen)+astLine(r-.904,.0011,aa)*.42;
  tracery+=gate*(astLine(r-1.014,.0012,aa)*.47+.62*astLine(meter,.0014,aa)*astBand(r,.937,.966,aa));
  tracery+=.79*astLine(major,.0021,aa)*astBand(r,.919,.973,aa);
  let hair=min(abs(d.x),abs(d.y));
  let facet=abs(r-1.017)+hair*.54;
  let gold=astLine(facet-.043,.0023,aa)+.84*astLine(facet,.016,aa);
  let bridge=astBand(abs(d.x),1.07,1.76,aa)*astLine(d.y,.0011,aa);
  tracery+=.38*bridge+astLine(hair,.0013,aa)*astBand(r,.746,.96,aa)*.65;
  tracery+=astLine(abs(r-.763)+hair*.37-.022,.0017,aa);
  let sector=abs(fract(4.*turn+.5)-.5);
  let fill=1.-smoothstep(.44*charge,.44*charge+.009,sector);
  let band=astLine(r-.878,.004,aa);
  col+=band*mix(frost*.092,mix(frost,brass,.82*locked),fill)*smoothstep(.014,.07,sector);
  let focus=mix(.52,.212,charge*(2.-charge));
  let p=r-focus;
  let pointer=astLine(p-hair*.91,.0026,aa)*astBand(hair,0.,.042,aa);
  let diamond=astLine(abs(r-focus-.061)+hair*.62-.022,.002,aa);
  tracery+=astLine(p,.0014,aa)*astBand(sector,.15,.36,.008)*.7;
  tracery+=astLine(hair,.0012,aa)*astBand(p,.096,.165,aa)*.61;
  col+=mix(pearl,brass,locked)*(pointer+diamond)+frost*tracery+brass*gold*.86;
  col+=locked*(.75+.25*sin(spin*8.))*brass*astStar(vec2f(hair,r-.878),.036)*.91;
  return mix(c,col,saturate(scope.w));
}
fn exposurePulse(colour:vec3f,uv:vec2f,aspect:vec2f,origin:vec3f,phase:vec3f)->vec3f {
  let delta=(uv-origin.xy)*aspect;
  let r=length(delta)/clamp(origin.z,.062,.67);
  let halo=exp2(-1.8*r*r);
  let centre=exp2(-9.4*r);
  let iris=phase.x*(.31-.23*halo);
  let pulse=.133*phase.x+.72*phase.y+phase.z;
  let transmitted=colour*(1.-iris+.39*pulse*halo);
  let cool=mix(vec3f(.36,.59,.85),vec3f(.45,.68,1.),saturate(phase.z*2.));
  return transmitted+cool*pulse*(.042+.74*halo+1.45*centre)+vec3f(1.32,1.1,.92)*centre*phase.z;
}
fn blurSample(tex:texture_2d<f32>,smp:sampler,uv:vec2f,dir:vec2f,scales:vec2f)->vec3f {
  return .25*(textureSampleLevel(tex,smp,uv+dir*scales.x,0.).rgb+3.*textureSampleLevel(tex,smp,uv+dir*scales.y,0.).rgb);
}
`;
var opticsFragment = `
fn skyOptics(tex:texture_2d<f32>,smp:sampler,uv:vec2f,dimensions:vec2f,view:vec4f,scope:vec4f,origin:vec3f,phase:vec3f,
             ripple:vec4f,blur:vec4f,air:vec2f,shelter:vec4f,depth:f32,m0:mat4x4f,m1:mat4x4f,m2:mat4x4f,m3:mat4x4f,m4:mat4x4f)->vec4f {
  let aspect=vec2f(view.x,1.);
  var v=uv;
  var offset=vec2f(0.);
  let matrices=array<mat4x4f,5>(m0,m1,m2,m3,m4);
  for(var i=0;i<i32(air.x);i++){
    let m=matrices[i/2];
    let p=m[(i%2)*2];
    let shape=m[(i%2)*2+1];
    let d=(uv*aspect-p.xy)/p.z;
    let rr=dot(d,d);
    if(rr>=1.){continue;}
    let radial=sqrt(max(1e-7,rr)); let n=d/radial;
    let clock=shape.x;
    let swirl=sin(6.4*d.x+3.6*d.y+clock*1.3)*cos(5.8*d.y-2.2*d.x+clock*.87);
    let wave=radial-shape.y+.082*swirl;
    let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*(wave-.225)*(wave-.225));
    let heat=sin(17.*d.y+clock*1.84+swirl*2.)*.38+.62*swirl;
    let gate=smoothstep(.083,shape.y*.71,radial)*(1.-smoothstep(.78,1.,radial));
    let exposed=smoothstep(shape.z-.54,shape.z+.23,depth);
    offset+=(n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*p.w;
  }
  if(ripple.w>0.){
    let delta=(uv-ripple.xy)*aspect;
    let r=length(delta)+.00001;
    let x=(r-ripple.z)/max(blur.w,.0001);
    v-=delta/r/aspect*(x*exp(-x*x)*2.33*ripple.w);
    let ratio=r/max(.0001,ripple.z);
    if(ripple.w>.004&&ripple.z>.02&&ratio<1.1&&ratio>.21){
      let n=delta/r;
      let curl=sin(n.x*12.+17.*air.y)*sin(n.y*16.-12.24*air.y);
      let edge=(ratio-.78+.057*curl)*6.;
      let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
      offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
    }
  }
  let edgeDist=min(uv,vec2f(1.)-uv)*aspect;
  var gain=smoothstep(.001,.036,min(edgeDist.x,edgeDist.y));
  if(shelter.w>0.){
    let scale=vec2f(1.,.49)/max(.005,shelter.z);
    let actor=(uv*aspect-shelter.xy)*scale;
    gain*=smoothstep(.61,1.26,min(length(actor),length(actor+offset*scale)));
  }
  v+=(offset/aspect)*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
  let s=blur.z*saturate(distance(v,blur.xy)/.4);
  let noise=fract(52.9829189*fract(dot(dimensions*uv,vec2f(.06711056,.00583715))));
  let scales=s*(vec2f(-.2,-.08)+vec2f(noise*.1));
  var fringe=(v-vec2f(.5))*(s*.05);
  if(scope.w>.001){
    let sd=v-scope.xy;
    let sr=length(sd*aspect)/max(scope.z,.001);
    let inside=1.-smoothstep(.89,1.,sr);
    let edge=smoothstep(.57,.98,sr)*inside;
    let bend=(.156+.031*view.z)*inside*(1.-.46*sr*sr)+.032*edge;
    v=scope.xy+sd*(1.-scope.w*bend);
    fringe+=sd*(.014*scope.w*edge);
  }
  var col:vec3f;
  if(abs(blur.z)+scope.w<.00001){col=textureSampleLevel(tex,smp,v,0.).rgb;}
  else {
    let center=v-blur.xy;
    col=vec3f(blurSample(tex,smp,v,center,scales).r,blurSample(tex,smp,v+fringe,center,scales).g,
              blurSample(tex,smp,v+fringe*2.,center,scales).b);
  }
  if(scope.w>.001){col=scopeOverlay(col,uv,scope,vec4f(view.x,dimensions.y,view.zw));}
  if(phase.x+phase.y+phase.z>.001){col=exposurePulse(col,uv,aspect,origin,phase);}
  return vec4f(col,1.);
}
${optics}`;

// gallery:optics.ts
var fireClock = [0.014, 1.66, 1.42, 0.0667];
var hitClock = [0.048, 1.54];
var revealClock = [0.03, 1.85, 1.67, 0.117];
var impactClocks = {
  m766350: [0.059, 2.58],
  m1653168: [0.023, 3.15, 4.16, 0.0333],
  m4939162: [0.042, 2.56],
  m4849236: [0.096, 3.6],
  m4868812: [0.044, 6.48, 5.2, 0.0333],
  m3387340: [0.062, 5.16, 3.66, 0.0333],
  m3685425: [0.043, 2.82, 2.12, 0.05]
};
function optics2(layer, trace) {
  const viewport = N7.viewportTexture();
  const depthTexture = N7.viewportTexture(N7.screenUV, null, new T8.DepthTexture(1, 1));
  const eyeDepth = N7.perspectiveDepthToViewZ(depthTexture, N7.cameraNear, N7.cameraFar).negate();
  viewport.value.minFilter = viewport.value.magFilter = T8.LinearFilter;
  layer.cleanups.push(() => {
    viewport.value.dispose();
    depthTexture.value.dispose();
  });
  const vec43 = () => N7.uniform(new T8.Vector4(0, 0, 0, 0));
  const view = vec43(), scope = vec43(), origin = N7.uniform(new V()), phase = N7.uniform(new V());
  const ripple = vec43(), blur = vec43(), air = N7.uniform(new T8.Vector2()), shelter = vec43();
  const fronts = Array.from({ length: 5 }, () => N7.uniform(new T8.Matrix4()));
  const post = layer.mesh(
    "Astrolabe",
    new T8.PlaneGeometry(2, 2),
    1e4,
    shade(
      opticsFragment,
      viewport,
      N7.sampler(viewport),
      N7.screenUV,
      N7.screenSize,
      view,
      scope,
      origin,
      phase,
      ripple,
      blur,
      air,
      shelter,
      eyeDepth,
      ...fronts
    ),
    T8.NoBlending
  );
  post.material.vertexNode = N7.vec4(N7.positionGeometry.xy, 0, 1);
  post.material.depthTest = false;
  post.layers.set(2);
  const screen = new V(), toward = new V(), tmp = new V();
  const timings = trace.meteors.map((m) => m.sourceId ? impactClocks[m.sourceId] : void 0);
  const calibrated = timings.some(Boolean);
  function opticalTime(now, start, profile) {
    const age = now - start;
    if (age < 0) return age;
    if (!profile || !calibrated) return age + trace.step;
    const [onset, rate, tail = rate, split = 0] = profile;
    return onset + age * rate + Math.max(0, age - split) * (tail - rate);
  }
  return (m) => {
    const { f, t, stage, age, real, clock } = m;
    const eye = f.camera, aspect = eye.aspect, focal = 0.5 / Math.tan(eye.fov * Math.PI / 360);
    toward.set(0, 0, -1).applyQuaternion(eye.quaternion);
    function project(p) {
      const depth2 = screen.copy(p).sub(eye.position).dot(toward);
      screen.copy(p).project(eye);
      screen.set(0.5 + 0.5 * screen.x, 0.5 - 0.5 * screen.y, depth2);
      return depth2;
    }
    function pulse(p, strength, duration, elapsed) {
      if (elapsed < 0 || elapsed >= duration || project(p) < 0.3) return;
      blur.value.set(
        clamp(screen.x, -0.5, 1.5),
        clamp(screen.y, -0.5, 1.5),
        strength * (1 - clamp(elapsed / duration)) ** 2,
        blur.value.w
      );
    }
    function ring(p, radius, strength, duration, elapsed) {
      if (elapsed < 0 || elapsed >= duration || project(p) < 0.3) return;
      const fall = (1 - clamp(elapsed / duration)) ** 2;
      if (strength * fall < ripple.value.w * 0.8) return;
      const r = Math.min(1.6, radius * focal / screen.z);
      ripple.value.set(screen.x, screen.y, r * (1 - fall), strength * fall);
      blur.value.w = Math.max(0.012, r * 0.16);
    }
    scope.value.set(0, 0, 0, 0);
    phase.value.setScalar(0);
    ripple.value.set(0, 0, 0, 0);
    blur.value.set(0.5, 0.5, 0, 0.05);
    view.value.set(aspect, 0, m.charge, m.spin);
    shelter.value.setScalar(0);
    const depth = project(m.target);
    if (depth > 0.3) {
      const a = stage === Stage.Aim ? clamp((t + trace.step) / 0.18) : stage === Stage.Launch ? clamp(1 - age / 0.18) : 0;
      if (a > 0)
        scope.value.set(
          screen.x,
          screen.y,
          0.4 * trace.scopeSize * (stage === Stage.Aim ? 1.12 - 0.12 * a : 0.8 + 0.2 * a),
          a
        );
      const dt = real - trace.unscaled[Stage.Reveal];
      if (stage === Stage.Black && age > 1e-4 || stage === Stage.Invert && age < 1e-4) phase.value.x = 1;
      else if (stage === Stage.Invert || stage === Stage.Reveal && dt < 1e-4) phase.value.y = 1;
      else if (stage === Stage.Reveal && age < 0.09) phase.value.z = 0.92 * (1 - clamp(age / 0.09)) ** 3;
      origin.value.set(screen.x, screen.y, trace.riftRadius * (phase.value.y ? 0.95 : 1) * focal / depth);
    }
    const opened = opticalTime(real, trace.unscaled[Stage.Reveal], revealClock);
    ring(trace.launch.from, 6, 0.06, 0.4, opticalTime(real, trace.shotReal, fireClock));
    pulse(m.target, 0.35, 0.3, opticalTime(real, trace.unscaled[Stage.Crack], hitClock));
    pulse(m.target, 1.1, 0.75, opened);
    ring(m.target, 2.2 * trace.riftRadius, 0.08, 0.9, opened);
    let count = 0;
    if (stage >= Stage.Rain && stage < Stage.Done) {
      for (let i = 0; i < trace.meteors.length; i++) {
        const shot = trace.meteors[i], landed = clock - (shot.landClock ?? shot.start + shot.fly);
        if (landed < 0 || landed > 0.54) continue;
        const k = shot.kind, r = trace.impactSize * (k === 2 ? 11.52 : k === 1 ? 6.4 : 3.2);
        const impulse = opticalTime(real, shot.landed, timings[i]);
        if (k > 0) ring(shot.to, r * (k === 2 ? 2.5 : 2), k === 2 ? 0.12 : 0.05, 0.45, impulse);
        if (k === 2) pulse(shot.to, 0.7, 0.5, impulse);
        if (shot.to.y - trace.baseY >= 1.2) continue;
        const u = clamp(landed / 0.54 * 1.16), power = 7.4 * (1 - u * u);
        if (power < 0.08 || project(tmp.copy(shot.to).setY(trace.baseY)) < 0.65) continue;
        const width = (0.23 + u * (2 - u)) * r * 1.58;
        const radius = Math.min(0.38, width * focal / screen.z);
        const x = screen.x * aspect, y = screen.y;
        if (radius < 4e-3 || x < -radius || x > aspect + radius || y < -radius || y > 1 + radius) continue;
        const strength = Math.min(0.024, 1.96 * power / 1080, 0.29 * radius) * clamp((screen.z - 0.65) / 1.65);
        let idx = count;
        if (count === 10) {
          idx = 0;
          const powerOf = (q) => fronts[q >> 1].value.elements[q % 2 * 8 + 3];
          for (let j2 = 1; j2 < 10; j2++) if (powerOf(j2) < powerOf(idx)) idx = j2;
          if (strength <= powerOf(idx)) continue;
        } else count++;
        const data = fronts[idx >> 1].value.elements, j = idx % 2 * 8;
        data[j] = x;
        data[j + 1] = y;
        data[j + 2] = radius;
        data[j + 3] = strength;
        data[j + 4] = landed * 22 + (shot.strikeId ?? i + 1) * 17 % 971;
        data[j + 5] = 0.48 + 0.18 * u;
        data[j + 6] = screen.z - width * 0.72;
      }
      if (count && project(tmp.copy(f.hero).addScaledVector(up, 0.74)) > 0.25)
        shelter.value.set(screen.x * aspect, screen.y, Math.min(0.226, 0.57 * focal / screen.z), screen.z);
    }
    air.value.set(count, clock);
    post.visible = count > 0 || scope.value.w > 1e-3 || blur.value.z > 1e-4 || ripple.value.w > 1e-4 || phase.value.lengthSq() > 1e-6;
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "scopeSize",
    label: "Aiming lens size",
    min: 0.6,
    max: 1.15,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 0.7
  },
  {
    id: "riftSize",
    label: "Rift diameter",
    min: 0.65,
    max: 1.25,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.15
  },
  {
    id: "riftSparks",
    label: "Opening sparks",
    min: 0,
    max: 2,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 3.15
  },
  {
    id: "meteorDensity",
    label: "Small meteors",
    min: 0,
    max: 100,
    step: 5,
    value: 100,
    unit: "%",
    previewAt: 6.4
  },
  {
    id: "meteorSize",
    label: "Meteor size",
    min: 0.4,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 6.4
  },
  {
    id: "impactSize",
    label: "Impact radius",
    min: 0.5,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 6.4
  },
  ...castControls
];
async function create(h) {
  const layer = new Layer();
  layer.root.name = "Sky Rift";
  const loader = new PackLoader2();
  let aborted = false;
  async function map(file) {
    const tex = await loader.loadAsync(assetUrl("fx/rift/") + file);
    tex.name = "Sky | " + file;
    if (aborted) tex.dispose();
    else layer.textures.add(tex);
    return tex;
  }
  try {
    const trace = new Trace(h);
    const [data, sky, atlas] = await Promise.all([streams(), map("sky.png"), map("fx.png")]);
    const drawSky = portal(layer, trace, data, sky);
    const streaks = meteors(layer, trace);
    const sparks = emitters(layer, h, trace, atlas);
    const cameraFX = optics2(layer, trace);
    h.root.add(layer.root);
    return {
      draw(f) {
        const moment = trace.trace(f);
        drawSky(moment);
        streaks(moment);
        sparks(moment);
        cameraFX(moment);
      },
      dispose() {
        layer.dispose();
      }
    };
  } catch (error) {
    aborted = true;
    layer.dispose();
    throw error;
  }
}
export {
  create,
  parameters
};
