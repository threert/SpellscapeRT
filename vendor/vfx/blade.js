// ThreeRT VFX · Cyclone Shuriken · https://vfx.threert.dev/cyclone-shuriken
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
import * as T13 from "three/webgpu";

// gallery:data.ts
import { fetchAsset as fetch } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "blade/" + name;

// gallery:data.ts
import * as T from "three/webgpu";
import { mix as blend, sampler, texture, vec4 } from "three/tsl";
async function load() {
  const response = await fetch(assetUrl("fx/blade/atlas.bin"));
  if (!response.ok) throw new Error("Cannot load blade atlas, HTTP " + response.status);
  const binary = await response.arrayBuffer();
  const data = binary;
  const length = new DataView(data).getUint32(0, true);
  const start = 4 + Math.ceil(length / 4) * 4;
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
  const maps = {};
  const meshes = {};
  for (const [name, m] of Object.entries(info.textures)) {
    const bytes = new Uint8Array(data, start + m.bytes[0], m.bytes[1]);
    const tex = new T.DataTexture(
      bytes,
      m.width,
      m.height,
      m.channels === 1 ? T.RedFormat : m.channels === 2 ? T.RGFormat : T.RGBAFormat
    );
    tex.name = "Blade " + name;
    if (m.repeat) tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = ["Silk", "Spark", "GroundScar"].includes(name) ? T.LinearMipmapLinearFilter : T.LinearMipmapNearestFilter;
    tex.anisotropy = name === "Silk" ? 4 : 1;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    maps[name] = tex;
  }
  for (const [name, m] of Object.entries(info.meshes)) {
    const verts = new Float32Array(data, start + m.vertices[0], m.vertices[1] / 4);
    const index = new Uint16Array(data, start + m.indices[0], m.indices[1] / 2);
    const mesh = new T.BufferGeometry();
    mesh.name = "Blade " + name;
    const copy = (key, n, at) => {
      const out = new Float32Array(n * verts.length / m.stride);
      for (let i = 0, j = 0; i < verts.length; i += m.stride, j += n)
        for (let k = 0; k < n; k++) out[j + k] = verts[i + at + k];
      mesh.setAttribute(key, new T.BufferAttribute(out, n));
    };
    copy("position", 3, 0);
    copy("normal", 3, 3);
    if (m.stride === 12) copy("channel", 4, 6);
    copy("uv", 2, m.stride - 2);
    mesh.setIndex(new T.BufferAttribute(index, 1));
    meshes[name] = mesh;
  }
  meshes.Quad = new T.PlaneGeometry(1, 1);
  return {
    maps,
    meshes,
    starts: info.starts,
    contacts: info.contacts,
    emitters: info.emitters,
    surfaces: info.materials,
    dispose() {
      for (const value of Object.values(maps)) value.dispose();
      for (const value of Object.values(meshes)) value.dispose();
    }
  };
}
function bindings(map) {
  const tex = texture(map);
  return [tex, sampler(tex)];
}
function bladeLight(node, amount = 0.28, gain = 1) {
  const rgb = node.toVar();
  return vec4(blend(rgb.rgb, rgb.ggg, amount).mul(gain), rgb.a);
}
function transparent(name, additive = false) {
  const m = new T.NodeMaterial();
  m.name = "Blade " + name;
  m.transparent = true;
  m.depthWrite = false;
  m.blending = T.CustomBlending;
  m.blendSrc = T.OneFactor;
  m.blendDst = additive ? T.OneFactor : T.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = T.ZeroFactor;
  m.blendDstAlpha = T.OneFactor;
  m.side = T.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  return m;
}
var clamp = (q2) => Math.max(0, Math.min(1, q2));
var mix = (a, b, q2) => a + (b - a) * q2;
var smooth = (a, b, t) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
var TAU = 2 * Math.PI;
var DEG = Math.PI / 180;
function applyFrame(group, p2, q2, r) {
  group.position.copy(p2);
  group.quaternion.copy(q2);
  group.scale.set(r, r, -r);
}

// gallery:feedback.ts
import * as T3 from "three/webgpu";
import { attribute, sampler as sampler2, screenSize, screenUV as screenUV2, uniform, vec4 as vec42, viewportTexture, wgslFn } from "three/tsl";

// gallery:viewport.ts
import * as T2 from "three/webgpu";
import { cameraNear, cameraFar, perspectiveDepthToViewZ, screenUV } from "three/tsl";
function managedMap(map) {
  const copies = /* @__PURE__ */ new Set([map]);
  const clone = map.clone.bind(map);
  map.clone = () => {
    const copy = clone();
    copies.add(copy);
    return copy;
  };
  return {
    map,
    dispose() {
      for (const m of copies) m.dispose();
      copies.clear();
    }
  };
}
function depthTexture() {
  const depth = managedMap(new T2.DepthTexture(1, 1));
  const texture3 = new T2.ViewportDepthTextureNode(screenUV, null, depth.map);
  const distance = perspectiveDepthToViewZ(texture3.r, cameraNear, cameraFar).negate();
  return { distance, dispose: depth.dispose };
}

// gallery:feedback.ts
var optics = wgslFn(`
fn bladeOptics(uv:vec2f,pixels:vec2f,ripple:vec4f,pulse:vec4f,clock:f32,depth:f32,
  air:mat4x4f,waves:mat4x4f,actor:vec4f,scene:texture_2d<f32>,s:sampler)->vec4f{
  let aspect=vec2f(pixels.x/pixels.y,1.);
  let d=(uv-ripple.xy)*aspect;
  let dist=length(d)+1e-5;
  let x=(dist-ripple.z)/max(pulse.w,.0001);
  var warped=uv-d/dist/aspect*(x*exp(-x*x)*2.33*ripple.w);
  var offset=vec2f(0.);
  let point=uv*aspect;
  for(var i=0;i<4;i++){
    let field=air[i];
    if(field.w<.00001){continue;}
    let v=(point-field.xy)/max(.002,field.z);
    let rr=dot(v,v);
    if(rr>=1.){continue;}
    let wave=waves[i];
    let exposed=smoothstep(wave.z-.54,wave.z+.23,depth);
    let radial=sqrt(max(1.e-7,rr));
    let n=v/radial;
    let swirl=sin(6.4*v.x+3.6*v.y+wave.x*1.3)*cos(5.8*v.y-2.2*v.x+wave.x*.87);
    let front=radial-wave.y+.082*swirl;
    let compression=exp2(-front*front*36.)-.72*exp2(-52.*(front-.225)*(front-.225));
    let heat=sin(17.*v.y+wave.x*1.84+swirl*2.)*.38+.62*swirl;
    let gate=smoothstep(.083,wave.y*.71,radial)*(1.-smoothstep(.78,1.,radial));
    offset+=(n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*field.w;
  }
  if(ripple.w>.004 && ripple.z>.02){
    let ratio=dist/ripple.z;
    if(ratio<1.1 && ratio>.21){
      let n=d/dist;
      let phase=17.*clock;
      let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
      let edge=(ratio-.78+.057*curl)*6.;
      let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
      offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
    }
  }
  let edgeDist=min(uv,1.-uv)*aspect;
  var gain=smoothstep(.001,.036,min(edgeDist.x,edgeDist.y));
  if(actor.w>.25){
    let scale=vec2f(1.,.49)/max(.005,actor.z);
    let nearHero=(point-actor.xy)*scale;
    gain*=smoothstep(.61,1.26,min(length(nearHero),length(nearHero+offset*scale)));
  }
  warped+=(offset/aspect)*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
  if(pulse.z<.00001){return textureSampleLevel(scene,s,warped,0.);}
  let delta=warped-pulse.xy;
  let strength=pulse.z*saturate(length(delta)/.4);
  let noise=fract(52.9829189*fract(dot(uv*pixels,vec2f(.06711056,.00583715))));
  let fringe=(warped-.5)*(.05*strength);
  let a=warped+delta*strength*(-.2+.1*noise);
  let b=a+delta*strength*.12;
  let rgb=vec3f(
    textureSampleLevel(scene,s,a,0.).r+3.*textureSampleLevel(scene,s,b,0.).r,
    textureSampleLevel(scene,s,a+fringe,0.).g+3.*textureSampleLevel(scene,s,b+fringe,0.).g,
    textureSampleLevel(scene,s,a+2.*fringe,0.).b+3.*textureSampleLevel(scene,s,b+2.*fringe,0.).b);
  return vec4f(rgb*.25,1.);
}`);
function opticalAge(elapsed, baseRate, hold, recovery, initial = 1 / 60) {
  return initial + elapsed * baseRate + hold * (1 - Math.exp(-elapsed * recovery));
}
function screenPulse(root, m, pulses, depth, pressure) {
  if (pressure <= 0) return { draw() {
  }, dispose() {
  } };
  const mat = new T3.NodeMaterial();
  mat.name = "Blade | pressure and dispersion";
  mat.transparent = true;
  mat.blending = T3.NoBlending;
  mat.depthTest = false;
  mat.depthWrite = false;
  mat.fog = false;
  const live = managedMap(new T3.FramebufferTexture(1, 1));
  const map = live.map;
  map.magFilter = map.minFilter = T3.LinearFilter;
  const scene = viewportTexture(screenUV2, null, map);
  const ripple = uniform(new T3.Vector4()), pulse = uniform(new T3.Vector4()), clock = uniform(0);
  const air = uniform(new T3.Matrix4()), waves = uniform(new T3.Matrix4()), actor = uniform(new T3.Vector4());
  mat.vertexNode = vec42(attribute("position", "vec3"), 1);
  mat.fragmentNode = optics(
    screenUV2,
    screenSize,
    ripple,
    pulse,
    clock,
    depth,
    air,
    waves,
    actor,
    scene,
    sampler2(scene)
  );
  const mesh = new T3.Mesh(new T3.PlaneGeometry(2, 2), mat);
  mesh.name = mat.name;
  mesh.renderOrder = 1e4;
  mesh.frustumCulled = false;
  mesh.layers.set(2);
  root.add(mesh);
  const p2 = new T3.Vector3();
  return {
    draw(f, state) {
      const camera = f.camera;
      const t = f.t;
      const final = t >= m.burst, cut = t >= m.cut, launch = t >= m.launch;
      const begin = final ? m.burst : cut ? m.cut : launch ? m.launch : 0;
      const elapsed = t - begin;
      mesh.layers.set(final ? 0 : 2);
      const dt = final ? opticalAge(elapsed, 1.54, 0.11, 45, 0.02) : cut ? opticalAge(elapsed, 2, 0.1333, 83) : launch ? opticalAge(elapsed, 2, 0.05, 24) : opticalAge(elapsed, 2.5, 0.297, 45);
      const hasWake = pulses.some((s) => t >= s.t && t < s.t + 0.31 / 1.16);
      mesh.visible = t >= 0 && (dt < 0.45 || hasWake);
      if (!mesh.visible) return;
      const world = final || cut ? m.target : launch ? m.source : m.summon.p;
      const radius = final ? m.wave.r * 1.2 : cut ? m.radius * 2.2 : launch ? 14 : 5;
      const strength = final ? 0.13 : cut ? 0.09 : launch ? 0.05 : 0.04;
      const k = (1 - clamp(dt / 0.45)) ** 2;
      p2.copy(world).applyMatrix4(camera.matrixWorldInverse);
      const r = Math.min(1.6, radius * 0.5 * camera.projectionMatrix.elements[5] / Math.max(0.3, -p2.z));
      const valid = p2.z < -0.3;
      p2.applyMatrix4(camera.projectionMatrix);
      ripple.value.set(0.5 + 0.5 * p2.x, 0.5 - 0.5 * p2.y, r * (1 - k), valid ? strength * k * pressure : 0);
      const blur = final ? 0.37 : cut ? 0.45 : launch ? 0.6 : 0;
      const duration = final ? 0.32 : cut ? 0.35 : 0.4;
      p2.copy(m.target).applyMatrix4(camera.matrixWorldInverse);
      const sign = p2.z < 0 ? 1 : -1;
      p2.applyMatrix4(camera.projectionMatrix);
      pulse.value.set(
        Math.max(-0.5, Math.min(1.5, 0.5 + 0.5 * p2.x * sign)),
        Math.max(-0.5, Math.min(1.5, 0.5 - 0.5 * p2.y * sign)),
        blur * (1 - clamp(dt / duration)) ** 2 * pressure,
        Math.max(0.012, 0.16 * r)
      );
      clock.value = state.time;
      air.value.elements.fill(0);
      waves.value.elements.fill(0);
      actor.value.set(0, 0, 0, 0);
      const focal = 0.5 * camera.projectionMatrix.elements[5];
      let kField = 0;
      for (const strike2 of pulses) {
        const age = t - strike2.t;
        const phase = clamp(age * 1.16 / 0.31);
        if (age < 0 || phase >= 1 || kField >= 16) continue;
        p2.copy(strike2.p).applyMatrix4(camera.matrixWorldInverse);
        const z = -p2.z;
        if (z < 0.65) continue;
        const span = (0.23 + phase * (2 - phase)) * strike2.r * 1.58;
        const size = Math.min(0.38, span * focal / z);
        if (size < 4e-3) continue;
        const power = 7.4 * (1 - phase * phase);
        p2.applyMatrix4(camera.projectionMatrix);
        const a = air.value.elements, b = waves.value.elements;
        a[kField] = camera.aspect * (0.5 + 0.5 * p2.x);
        a[kField + 1] = 0.5 - 0.5 * p2.y;
        a[kField + 2] = size;
        a[kField + 3] = Math.min(0.024, 1.96 * power / 1080, 0.29 * size) * clamp((z - 0.65) / 1.65) * pressure;
        b[kField] = age * 22 + strike2.seed;
        b[kField + 1] = 0.48 + 0.18 * phase;
        b[kField + 2] = z - 0.72 * span;
        kField += 4;
      }
      if (kField) {
        p2.copy(f.hero).y += 0.74;
        p2.applyMatrix4(camera.matrixWorldInverse);
        const z = -p2.z;
        if (z > 0.25) {
          p2.applyMatrix4(camera.projectionMatrix);
          actor.value.set(
            camera.aspect * (0.5 + 0.5 * p2.x),
            0.5 - 0.5 * p2.y,
            Math.min(0.226, 0.57 * focal / z),
            z
          );
        }
      }
    },
    dispose() {
      live.dispose();
      mesh.geometry.dispose();
      mat.dispose();
    }
  };
}
function feedback(root, m, h, pulses, depth) {
  const post = screenPulse(root, m, pulses, depth, T3.MathUtils.clamp(h.params.pressure ?? 1, 0, 1.5));
  const violet = new T3.Vector3(0.42, 0.34, 1);
  const cyan = new T3.Vector3(0.22, 0.86, 1);
  const white = new T3.Vector3(0.7, 0.95, 1);
  const point = new T3.Vector3();
  function light(index, p2, color, gain, range) {
    if (!h.state || gain <= 0) return;
    const i = index * 4, l = h.state.lamps.value.elements, c = h.state.colors.value.elements;
    l[i] = p2.x;
    l[i + 1] = p2.y;
    l[i + 2] = p2.z;
    l[i + 3] = 1 / (range * range);
    c[i] = color.x * gain;
    c[i + 1] = color.y * gain;
    c[i + 2] = color.z * gain;
  }
  return {
    draw(f, rotor) {
      post.draw(f, rotor);
      if (!h.state) return;
      const t = f.t, summon = clamp(1 - t / 0.3);
      const flash = t >= m.full ? clamp(1 - (t - m.full) / 0.45) : 0;
      const launch = t >= m.launch ? clamp(1 - (t - m.launch) / 0.4) : 0;
      const final = t >= m.burst ? clamp(1 - (t - m.burst) / 0.5) : 0;
      const shine = Math.max(summon, flash, launch, final);
      const active = t < m.burst && t > 0.175;
      const vortex = t >= m.vortexStart && t < m.burst;
      const cut = t >= m.cut && t < m.burst;
      const power = (active ? 8.575 * (0.9 - 0.1 * Math.cos(TAU * (t - 0.175) / 0.5)) : 0) + (vortex ? 9 * (0.9 - 0.1 * Math.cos(TAU * (t - m.vortexStart) / 0.4)) : 0);
      const extra = cut ? 12 * (0.8 - 0.2 * Math.cos(TAU * (t - m.cut) / 0.15)) : 0;
      light(0, rotor.p, cyan, power + extra, cut ? 20 : vortex ? 22 : 9);
      if (t >= m.groundStart && t < m.launch) {
        point.copy(m.ground).y += 0.5;
        light(1, point, violet, 5 * (0.7 + 0.24 * Math.sin(TAU * (t - m.groundStart) / 0.25)), 8);
      }
      const bright = summon ? m.summon.p : launch ? m.source : final ? m.target : m.flash.p;
      light(
        2,
        bright,
        white,
        30 * summon + 30 * flash + 22 * launch + 70 * final,
        final || flash ? 40 : launch ? 28 : 16
      );
      let latest;
      for (const hit of m.hits) if (hit.t <= t) latest = hit;
      const spark = latest ? clamp(1 - (t - latest.t) / 0.18) : 0;
      if (latest) light(3, latest.p, white, 18 * spark, 12);
      h.state.charge.value = shine * 1.4 + 0.4 * spark + (vortex ? 0.65 : active ? 0.36 : 0);
      h.state.target.value.copy(shine > 0.35 ? bright : rotor.p);
      h.state.lightColor.value.copy(cyan);
    },
    dispose: post.dispose
  };
}

// gallery:ground.ts
import * as T4 from "three/webgpu";
import { attribute as attribute2, cameraPosition, positionWorld, uniform as uniform2, wgslFn as wgslFn2 } from "three/tsl";
var grade = wgslFn2(`
fn bladeScar(uv:vec2f,world:vec3f,eye:vec3f,phase:vec4f,event:vec4f,axis:vec4f,bed:vec4f,
  field:texture_2d<f32>,fs:sampler,map:texture_2d<f32>,ms:sampler)->vec4f{
  let ageUnscaled=phase.x-event.x+1./60.;
  let life=event.y;
  let kind=event.z;
  let seed=event.w;
  let fade=saturate((1.-distance(eye,world)/320.)*4.);
  let outer=vec3f(.62*.083,.95*.18,.29);
  let tint=select(vec3f(.62,.95,1.),outer,kind>.5);
  if(phase.x<event.x){discard;}
  let retired=kind<.5 && phase.x>=phase.w;
  let age=select(ageUnscaled,life*.62+phase.x-phase.w+1./60.,retired);
  if(kind>1.5){
    if(age>life){discard;}
    let d0=textureSampleBias(map,ms,uv,-2.25).r;
    let uvNoise=uv*1.7+seed*vec2f(3.71,1.93);
    let n=textureSample(map,ms,uvNoise).a;
    let n2=textureSample(map,ms,uvNoise*2.3+.37).a;
    let d=d0*smoothstep(0.,.2,age/.09*1.2-uv.x);
    let a=saturate(age/life);
    let flash=exp(-age*9.);
    let shrink=smoothstep(.3,.95,a);
    let th=mix(.2,.3,saturate(age/.25))+shrink*.56;
    let energy=smoothstep(th,th+.1,d+(n-.5)*(.1+.5*shrink))*(1.-smoothstep(.86,.97,a));
    let core=smoothstep(th+.16,th+.34,d)*.85*mix(1.,.35,shrink);
    let breathe=1.-.3*(.5+.5*sin(phase.y*(7.+seed*5.)+seed*40.+n2*9.))*saturate(age*3.);
    let color=mix(tint,vec3f(.29*1.15),core);
    var light=color*energy*(5.44*mix(1.,.6,shrink)+5.*flash)*breathe;
    let warm=d*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*3.;
    light+=tint*warm*.5*(1.+3.*flash);
    let bloom=saturate(1.-abs(uv.y-.5)*2.6)*sin(saturate(uv.x)*3.14159);
    light+=tint*bloom*bloom*flash*.9;
    let gone=smoothstep(.8,1.,a)*1.05;
    let eat=n*.72+d*.28;
    let keep=smoothstep(gone-.06,gone+.02,eat)*step(1e-4,1.05-gone);
    let dark=smoothstep(.03,.22,d+(n2-.5)*.10)*.86*keep;
    let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,d);
    light+=tint*ember*.7*(1.-smoothstep(.9,1.,a));
    return vec4f((vec3f(.012,.012,.016)*dark+light*keep)*fade,dark*fade);
  }
  let f=vec2f(1.,-1.);
  let start=world.xz*f;
  let address=(start-bed.xy)*bed.z;
  let top=textureSampleLevel(field,fs,address,0.).r;
  var hit=start;
  if(top>.012 && eye.y>0.){
    let dir=(start-eye.xz*f)/max(.05,eye.y);
    let shift=dir*1.48*bed.z;
    let inc=min(.0625,.72/max(.01,1.48*length(dir)));
    var delta=top;
    var ray=0.;
    for(var i=0;i<16;i++){
      ray+=inc;
      let h=textureSampleLevel(field,fs,address+shift*ray,0.).r-ray;
      if(h<0.){ray-=inc*(-h)/max(.0001,delta-h);break;}
      delta=h;
    }
    hit+=dir*1.48*ray;
  }
  let coord=(hit-bed.xy)*bed.z;
  let depth=textureSampleLevel(field,fs,coord,0.).r;
  let scorch=smoothstep(.012,.091,depth);
  let off=vec2f(.72*bed.z,0.);
  let dx=textureSampleLevel(field,fs,coord+off,0.).r-textureSampleLevel(field,fs,coord-off,0.).r;
  let dz=textureSampleLevel(field,fs,coord+off.yx,0.).r-textureSampleLevel(field,fs,coord-off.yx,0.).r;
  let normal=normalize(vec3f(dx*1.48,1.44,dz*1.48));
  let c=vec2f(dot(hit,vec2f(.813,.582)),dot(hit,vec2f(-.582,.813)));
  let strata=scarNoise(c*.83+vec2f(.43,2.13));
  let grit=scarNoise(c*4.23+strata*2.4);
  let dust=scarNoise(hit*13.47+grit*.53);
  let crack=1.56*(strata-.5)+1.17*(grit-.5)+.67*(dust-.5);
  let d=depth*1.35;
  let lip=(1.-smoothstep(.013,.108,abs(d-.144+.082*crack)))*smoothstep(-.43,.57,crack);
  let darkStone=vec3f(.009,.012,.022)*(.73+.28*crack)*(.66+.34*saturate(1.-d));
  let blend=smoothstep(.012,.32,d)*.89;
  let shade=.74+.61*saturate(dot(normal,vec3f(-.49,.72,.48)));
  let raw=.10+.31*grit+.16*dust;
  var stone=(darkStone*blend+vec3f(.165,.039,.014)*lip)*shade;
  stone*=.51+raw*vec3f(1.95,2.75,4.61);
  stone+=raw*vec3f(.21,.07,.026)*smoothstep(.018,.19,depth)*(.53+.52*strata);
  let groove=vec4f(stone*select(.63,.31,kind>.5),1.)*scorch*(1.-smoothstep(14.,16.,ageUnscaled));
  if(age>life){return groove;}
  let grow=select(1.8,0.,kind>.5 || retired);
  let t=saturate((age-grow)/(life-grow));
  let v=hit-axis.xy;
  let angle=atan2(dot(v,vec2f(-axis.w,axis.z)),dot(v,axis.zw));
  let radius=select(phase.z,phase.z*4.,kind>.5);
  let halfBand=select(.264,.36,kind>.5)*phase.z;
  let q=(length(v)-radius)/halfBand;
  let u=fract(angle/6.283185);
  let domain=vec2f(cos(angle),sin(angle))*3.*(1.+.18*q)+seed*vec2f(4.7,9.2);
  let n=textureSampleLevel(map,ms,fract(domain),0.).a;
  let grain=textureSampleLevel(map,ms,fract(domain*3.71+.37),0.).a;
  let rough=(n-.5)*.14+(grain-.5)*.061;
  let s=abs(q+rough);
  let cover=1.-smoothstep(.48,.94,s+rough);
  let core=(1.-smoothstep(.026,.128,s))*(.34+.66*n);
  let edge=(1.-smoothstep(.022,.145,abs(s-.51+rough)))*smoothstep(.21,.74,grain);
  let gate=select(smoothstep(0.,.12,age/.21-u),smoothstep(0.,.15,age),kind>.5);
  let motion=pow(saturate(.5+.5*cos(6.283185*(3.*u+min(age,grow)*4.3))),7.);
  let remain=(1.-smoothstep(.68,1.,t+.27*(.5-n)+.13*(.5-grain)))*(1.-smoothstep(.92,1.,t));
  let cool=1.-smoothstep(.14,.86,t+.23*(.5-grain));
  let visible=gate*remain*fade;
  let alpha=saturate(cover*.86*(.82+.21*grain)+edge*.26);
  let pulse=exp2(-age*6.7);
  let glint=mix(tint,vec3f(1.,.95,.87),.26*pulse);
  var emission=glint*core*(.36+.58*motion+.43*pulse)*3.2+tint*edge*(.39+.61*motion);
  emission+=tint*cover*.5*(.16+.36*pulse)*n;
  let soil=vec3f(.003,.002,.003)*alpha+vec3f(.061,.044,.036)*edge*(1.-cool);
  let overlay=vec4f(soil+emission*cool,alpha)*visible;
  return overlay+groove*(1.-overlay.w);
}
fn scarHash(at:vec2f)->f32{
  let p=fract(vec3f(at,7.3)*.3183099+.1)*17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn scarNoise(at:vec2f)->f32{
  let i=floor(at);
  let q=fract(at);
  let f=q*q*(3.-2.*q);
  return mix(mix(scarHash(i),scarHash(i+vec2f(1.,0.)),f.x),
    mix(scarHash(i+vec2f(0.,1.)),scarHash(i+1.),f.x),f.y);
}`);
function ground(root, bank, m) {
  const { target: p2, radius: r } = m;
  const x = p2.x, z = -p2.z;
  const dir = m.direction.clone().setY(0).normalize();
  const axis = uniform2(new T4.Vector4(x, z, dir.x, -dir.z));
  const size = Math.ceil(9 * r + 12);
  const x0 = Math.floor(x - size / 2), z0 = Math.floor(z - size / 2);
  const bed = uniform2(new T4.Vector4(x0 - 0.5, z0 - 0.5, 1 / size, 0));
  const pixels = new Uint8Array(size * size);
  const floor = new T4.DataTexture(pixels, size, size, T4.RedFormat);
  floor.magFilter = floor.minFilter = T4.LinearFilter;
  floor.needsUpdate = true;
  const cycle = (v) => v - Math.floor(v);
  const hash2 = (x2, z2) => cycle(Math.sin(56.953 * x2 + 79.281 * z2) * 12345.678);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = x0 + i, v = z0 + j;
      const k = Math.hypot(u - x, v - z) / r;
      const d = Math.min(Math.abs(k - 1) / 0.264, Math.abs(k - 4) / 0.36);
      const chip = hash2(u, v) - 0.5;
      const depth = 0.45 * smooth(0, 1, 1 - d + chip * 0.16) * (1 + chip * 0.29);
      pixels[j * size + i] = Math.round(depth * 255);
    }
  const position = [], uv = [], data = [], indices = [];
  function point(x2, z2, u, v, start, life, kind, seed) {
    position.push(x2, 0.03, -z2);
    uv.push(u, v);
    data.push(start, life, kind, seed);
  }
  function link() {
    const i = position.length / 3 - 1;
    indices.push(i - 3, i, i - 1, i - 3, i - 2, i);
  }
  for (let kind = 0; kind < 2; kind++) {
    const radius = kind ? r * 4 : r;
    const band = (kind ? 0.36 : 0.264) * r + 1.35;
    const count = Math.min(288, Math.max(48, Math.ceil(TAU * radius / 0.79)));
    for (let j = 0; j <= count; j++) {
      const a = TAU * j / count;
      const dx = dir.x * Math.cos(a) + dir.z * Math.sin(a);
      const dz = -dir.z * Math.cos(a) + dir.x * Math.sin(a);
      for (let side = 0; side < 2; side++) {
        const d = radius + band * (2 * side - 1);
        point(
          x + d * dx,
          z + d * dz,
          j / count,
          side,
          kind ? m.burst : m.cut,
          kind ? 4.5 : 5.8,
          kind,
          cycle(x * 0.149 + z * 0.733)
        );
      }
      if (j > 0) link();
    }
  }
  for (const { dx, dz, length: len, life, seed } of m.gashes) {
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 2; k++) {
        const depth = 4 * r - (k - 0.5) * 0.23 * r;
        const offset = (j - 0.5) * len;
        point(x + depth * dx + offset * dz, z + depth * dz - offset * dx, j, k, m.burst, life, 2, seed);
      }
    link();
  }
  const geo = new T4.BufferGeometry();
  geo.setAttribute("position", new T4.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new T4.Float32BufferAttribute(uv, 2));
  geo.setAttribute("impact", new T4.Float32BufferAttribute(data, 4));
  geo.setIndex(indices);
  const mat = transparent("GroundScar");
  const retireAt = m.hits.filter((hit) => hit.t > m.cut + 5e-3)[6]?.t ?? m.cut + 0.91667;
  const phase = uniform2(new T4.Vector4(0, 0, r, retireAt));
  mat.fragmentNode = grade(
    attribute2("uv", "vec2"),
    positionWorld,
    cameraPosition,
    phase,
    attribute2("impact", "vec4"),
    axis,
    bed,
    ...bindings(floor),
    ...bindings(bank.maps.GroundScar)
  );
  const mesh = new T4.Mesh(geo, mat);
  mesh.name = mat.name;
  mesh.layers.set(2);
  mesh.renderOrder = 2910;
  root.add(mesh);
  return {
    draw(t, clock) {
      mesh.visible = t >= m.cut && t <= m.burst + 16;
      phase.value.x = t;
      phase.value.y = clock;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      floor.dispose();
    }
  };
}

// gallery:gale.ts
import * as T5 from "three/webgpu";
import {
  attribute as attribute3,
  cameraProjectionMatrix,
  Fn,
  modelViewMatrix,
  screenSize as screenSize2,
  uniform as uniform3,
  varyingProperty,
  vec4 as vec43,
  wgslFn as wgslFn3
} from "three/tsl";
function grid(kind, count, nx, ny) {
  const uv = [], ix = [];
  for (let j = 0; j < count; j++) {
    const rows = kind === 1 && j >= 5 || kind === 2 && j === 3 ? 1 : ny;
    for (let x = 0; x <= nx; x++)
      for (let y = 0; y <= rows; y++) {
        const k = uv.length / 4;
        uv.push(x / nx, y / rows, j, kind);
        if (x === nx || y === rows) continue;
        ix.push(k, k + rows + 1, k + 1, k + 1, k + rows + 1, k + rows + 2);
      }
  }
  const geo = new T5.BufferGeometry();
  geo.setAttribute("position", new T5.BufferAttribute(new Float32Array(uv.length / 4 * 3), 3));
  geo.setAttribute("strand", new T5.Float32BufferAttribute(uv, 4));
  geo.setIndex(ix);
  return geo;
}
var vertex = wgslFn3(`
fn bladeFlowVertex(uv0:vec4f,clock:vec4f,mv:mat4x4f,projection:mat4x4f,pixels:vec2f,profile:vec2f)->mat4x4f {
  let u=uv0.x; let v=uv0.y; let j=uv0.z; let kind=uv0.w;
  let t=clock.x; let fly=clock.z; let cut=clock.w;
  let y=v*2.-1.;
  let lens=length(mv[0].xyz);
  var p=vec3f(0.);
  var extra=vec2f(0.);
  if(kind>2.5){
    let eye=select(-1.,1.,dot(-mv[3].xyz,mv[1].xyz)>=0.);
    var view=vec3f(0.);
    if(kind<3.5){
      let core=j<.5;
      let theta=(j-1.)*1.5707963+.03;
      let src=select(polarG(.325,theta,.059*eye),vec3f(0.,.098*eye,0.),core);
      view=(mv*vec4f(src,1.)).xyz;
      let q=(uv0.xy*2.-1.)*vec2f(select(1.,1.45,core),1.);
      let r=select(.084,mix(.164,.121,fly),core);
      view+=vec3f(lens*r*q,0.);
      extra.x=select(.235,1.,core);
    }else{
      let age=saturate((t-.012*fract(j*.39)*7.)/(.26+.20*fract(j*.13)));
      let a=j*2.39996;
      let spread=sin(a*4.3+.2);
      let arc=mix(.53,1.21,fract(j*.42));
      let travel=(1.-age)*age;
      let anchor=polarG(.042+.69*age,a,spread*.008);
      let path=polarG(1.,a-.36,spread*.15);
      let hull=anchor+path*(age*.72+u*(.45+2.*travel))*.39*arc;
      view=(mv*vec4f(hull,1.)).xyz;
      let dir=normalize((mv*vec4f(path,0.)).xyz).xy;
      let tangent=dir*inverseSqrt(max(dot(dir,dir),1e-6));
      let px=2.*abs(view.z)/max(1.,abs(projection[1].y)*pixels.y);
      let radius=clamp(lens*.006*(.78+.31*fract(j*.381)),3.3*px,9.5*px);
      view+=vec3f(vec2f(-tangent.y,tangent.x)*y*radius,0.);
      extra=vec2f(smoothstep(0.,.135,age)*(1.-smoothstep(.5,1.,age)),age);
    }
    return clipG(projection*vec4f(view,1.),extra);
  }
  if(kind<.5){
    let r=.26+.71*u;
    let hw=.17*pow(saturate(1.-u),.6)*(.6+.4*smoothstep(0.,.25,u))+.004;
    let a=j*1.57079633+1.25*pow(abs(u),1.25)+profile.x*u*u;
    let tail=mix(1.03,1.29,fly)*(.72+.28*u)*profile.y;
    let behind=hw/r*.84+v*tail;
    p=polarG(r*(1.+.035*u*u)+v*.018,a+behind,.012*sin(v*4.2+j+u*3.6)*v);
  }else if(kind<1.5){
    if(j>12.5){
      if(cut<=0.){return clipG(vec4f(0.,0.,-1.,1.),extra);}
      let id=j-13.;
      let phase=cut*(2.08+.84*fract(.42*id))+id*.618034;
      let age=fract(phase);
      let seed=fract(.381966*id+floor(phase)*.473+.067);
      let speed=2.01+.93*fract(seed*3.71);
      let pt=curlPath(u,seed,age,speed);
      let next=curlPath(u+.003,seed,age,speed);
      let span=clamp(pixels.y*.0062,4.,10.)*(.76+.36*fract(id*.53));
      return clipG(ribbonClip(pt,next,y,span,pixels,projection*mv),vec2f(age,seed));
    }
    if(j>4.5){
      var p0=(mv*vec4f(crestPath(u,j,t),1.)).xyz;
      let p1=(mv*vec4f(crestPath(u+.002,j,t),1.)).xyz;
      let d=p1.xy-p0.xy;
      let px=2.*abs(p0.z)/max(1.,abs(projection[1].y)*pixels.y);
      let width=clamp(.021*lens,2.75*px,13.*px);
      p0+=vec3f(vec2f(-d.y,d.x)*inverseSqrt(max(1e-9,dot(d,d)))*y*width,0.);
      return clipG(projection*vec4f(p0,1.),extra);
    }
    let arc=2.9+.83*cos(j*3.16)+fly*.46;
    let a=j*2.513-t*(7.6+.48*j+sin(j*4.1))+u*arc;
    let rise=sin(a+j*2.72+t*2.26);
    let fold=sin(u*5.2+j*2.68-t*3.4);
    let span=(.15+.088*sin(j*2.1))*(.37+.63*sin(3.141593*u));
    let roll=1.25*fold+.9*rise+.45*y;
    let r=.946+j*.069+.139*u+.039*fold+y*span*cos(roll);
    let height=(.044+.039*j)*rise+.066*fold+.018*(j-2.)+y*span*sin(roll);
    p=polarG(r,a,height);
    extra=vec2f(fold,rise);
  }else{
    if(j>2.5){
      let age=saturate(t/.765);
      let radius=.04+1.025*(1.-(1.-age)*(1.-age));
      let theta=6.2831853*u-t*3.8;
      let pt=lipPath(theta,radius,t);
      let next=lipPath(theta+.001,radius,t);
      let width=clamp(pixels.y*.029,17.,45.)*smoothstep(.015,.23,age);
      return clipG(ribbonClip(pt,next,y,width,pixels,projection*mv),vec2f(age,theta));
    }
    let k=saturate((t-j*.034)/.765);
    let front=.04+1.025*(1.-(1.-k)*(1.-k));
    let a=6.2831853*u-t*3.8+1.53*j;
    let f=sin(a*3.+4.63*j-t*4.6);
    let lip=.085+.026*f+.032*j;
    let r=front*(1.-lip*v)*(1.-j*.104);
    let h=.013*sin(a*2.+3.*j)*v+.018*j*sin(a+1.8*j)+.018*(.54-v);
    p=polarG(r,a,h*front);
    if(j<.5){p.y+=(.235*p.z+.155*front)*(1.-.24*v);}
    if(j>1.5){
      if(t>=.322){return clipG(vec4f(0.,0.,-1.,1.),extra);}
      let windFront=.04+1.025*(1.-(1.-t/.765)*(1.-t/.765));
      let slip=a+.21*v+.055*f;
      let span=windFront*(.18+1.36*t+.033*f)*(.52+.54*v);
      p=polarG(span,slip,(.024*sin(slip*2.+v*2.)+.018*f)*windFront);
      p.y+=.235*p.z+.063*windFront;
    }
    extra=vec2f(k,f);
  }
  return clipG(projection*mv*vec4f(p,1.),extra);
}
fn clipG(clip:vec4f,extra:vec2f)->mat4x4f{
  return mat4x4f(clip,vec4f(extra,clip.w,0.),vec4f(0.),vec4f(0.));
}
fn ribbonClip(a:vec3f,b:vec3f,y:f32,width:f32,pixels:vec2f,mvp:mat4x4f)->vec4f{
  let p=mvp*vec4f(a,1.);
  let q=mvp*vec4f(b,1.);
  let d=(q.xy*p.w-p.xy*q.w)*pixels;
  let side=vec2f(-d.y,d.x)*inverseSqrt(max(1e-10,dot(d,d)));
  return p+vec4f(side*(2.*y*width*p.w)/pixels,0.,0.);
}
fn polarG(r:f32,a:f32,h:f32)->vec3f{return vec3f(cos(a)*r,h,-sin(a)*r);}
fn crestPath(u:f32,j:f32,t:f32)->vec3f{
  let a=j*2.4-t*(5.9+1.38*sin(j*2.41))+u*(1.67+.43*cos(j));
  let r=1.04+.224*fract(j*.57)+u*.145+.045*sin(3.*u+j+t*3.);
  let h=.194*sin(a+.76*j+t*1.7)+.073*cos(u*5.+j*3.47-t*3.66);
  return polarG(r,a,h);
}
fn curlPath(u:f32,seed:f32,age:f32,speed:f32)->vec3f{
  let h=age-u*(.38+.18*fract(seed*2.95));
  let a=seed*6.2831853-speed*(h-.26*h*h);
  let r=.993+fract(seed*5.34)*.135+.43*h+.105*h*h;
  let z=(.071+.17*fract(seed*2.3))*sin(1.21*a+seed*3.3)+.095*h*sin(9.6*seed);
  return polarG(r,a,z);
}
fn lipPath(a:f32,front:f32,t:f32)->vec3f{
  let f=sin(a*3.-t*4.6);
  let v=.079+.012*f;
  var p=polarG(front*(1.-(.085+.026*f)*v),a,front*(.013*sin(a*2.)*v+.018*(.54-v)));
  p.y+=(.235*p.z+.155*front)*(1.-.24*v);
  return p;
}`);
var fragment = wgslFn3(`
fn bladeFlowFragment(uv0:vec4f,extra:vec4f,clock:vec4f,silk:texture_2d<f32>,s:sampler)->vec4f {
  let u=uv0.x; let v=uv0.y; let j=uv0.z; let kind=uv0.w;
  let t=clock.x; let strength=clock.y; let fly=clock.z; let cut=clock.w;
  let depth=extra.z; let y=v*2.-1.;
  let ice=vec3f(.26,.94,1.62);
  let blue=vec3f(.027,.22,.81);
  let white=vec3f(1.09,1.49,1.63);
  var c=vec3f(0.);
  var a=0.;
  if(kind>2.5){
    if(kind<3.5){
      let q=uv0.xy*2.-1.;
      if(j<.5){
        let z=q*vec2f(1.45,1.);
        let rr=dot(z,z);
        let breath=.91+.09*sin(t*8.8);
        let flare=exp2(-abs(q.x)*5.-abs(q.y)*62.)+.52*exp2(-abs(q.x)*76.-abs(q.y)*7.);
        let lens=exp2(-rr*42.)+.42*bellG((sqrt(rr)-.202)*36.);
        c=(vec3f(5.8,8.2,10.)*lens+ice*(1.46*exp2(-rr*10.)+.38*exp2(-rr*4.5))+white*(3.1*flare))*breath*(1.-.43*fly);
      }else{c=ice*exp2(-dot(q,q)*6.2)*.94;}
      c*=1.-smoothstep(.57,1.,dot(q,q));
    }else{
      let spark=bellG((u-.82)*13.);
      let taper=smoothstep(0.,.69,u)*(1.-smoothstep(.82,1.,u));
      let core=bellG(y*(7.2-2.8*spark));
      c=(white*(1.85+3.8*spark)*core+ice*.89*bellG(y*2.43)+blue*.39*bellG(y*1.67))*taper;
      c*=1.-smoothstep(.73,1.,abs(y));
    }
    return vec4f(c*(extra.x*strength*smoothstep(.28,1.55,depth)),0.);
  }
  if(kind<.5){
    let m=textureSampleBias(silk,s,vec2f(v*.37+.57*t+j*.3,.12+u*.71),.55);
    let edge=smoothstep(.07,.42,u)*(1.-smoothstep(.976,1.,u));
    let fade=(1.-v)*(1.-v)*edge;
    let track=bellG((v-.16)*19.)*.78+bellG((v-.39)*23.)*.44+bellG((v-.69)*18.)*.23;
    let rim=bellG((u-.954)*54.)+.48*bellG((u-.892)*86.);
    let ghost=track*(.54+.68*m.r)*edge;
    let air=fade*(.22+.64*m.b+.4*m.a);
    c=blue*(air*.71+ghost*.67)+ice*(.46*ghost+.17*air)+white*(.72*rim*fade+.31*ghost);
    c*=vec3f(.64,.83,1.03)*(.7+.46*m.a)*(1.-.26*fly);
    a=fade*.38+ghost*.26;
  }else if(kind<1.5){
    if(j>12.5){
      let age=extra.x;let seed=extra.y;
      let alive=smoothstep(.015,.27,age)*(1.-smoothstep(.44,.99,age))*smoothstep(0.,.12,cut);
      let head=bellG((u-.12)*8.2);
      let tail=smoothstep(.001,.107,u)*(1.-smoothstep(.12,.96,u));
      let frost=bellG(y*(4.9+u*5.));
      let veil=bellG(y*2.76);
      let flicker=.66+.34*sin(5.1*age+seed*21.);
      let arc=ice*(.29*veil+.92*frost)+white*frost*(.25+1.74*head);
      return vec4f(arc*alive*tail*flicker*strength*smoothstep(1.,4.,depth),0.);
    }
    if(j>4.5){
      let tip=.16+.064*sin(6.*t+j*3.1);
      let beam=bellG((u-tip)*17.);
      let fade=smoothstep(.006,tip,u)*(1.-smoothstep(tip,1.,u));
      let power=(.64+.36*sin(7.6*t+j*4.11))*(1.-.49*fly);
      let edge=white*bellG(y*(9.-3.5*beam))*(1.23+5.2*beam);
      let spill=ice*(bellG(y*2.63)*(.32+.87*beam)+.8*bellG(y*1.8)*bellG((u-tip)*58.));
      return vec4f((edge+spill)*fade*power*strength*smoothstep(.45,2.,depth),0.);
    }
    let fold=extra.x; let rise=extra.y;
    let q=vec2f(.49*u+t*1.16+j*.231,.52+y*.41-.049*fold+.061*rise);
    let m=textureSampleBias(silk,s,q,.48);
    let g=textureSampleBias(silk,s,q*vec2f(.72,1.2)+vec2f(t*.41,.37*j),.56);
    let head=bellG((u-.155)*6.2);
    let fade=smoothstep(0.,.15,u)*(1.-smoothstep(.29,1.,u));
    let mask=fade*(1.-smoothstep(.45,1.,abs(y)));
    let k=y-.12*fold-.06*rise;
    let crest=bellG(k*18.)+.4*bellG((k-.22)*36.);
    let body=bellG(k*3.1)*(.23+.78*m.b);
    let hairs=m.r*m.r*(.38+.73*g.g)+.46*m.a*m.a+.36*g.r*g.r;
    let bright=.48+.27*rise+.46*head;
    var ink=blue*(.58*body+.34*m.b)+ice*(.42*body+.91*hairs);
    ink+=white*((.38+.75*head)*crest+1.3*hairs*hairs);
    let lace=pow(saturate(m.r*.86+g.g*.4),3.);
    c=(ink*vec3f(.58,.78,.93)+ice*lace*1.4)*mask*bright*(1.-.27*fly);
    let lane=k+.37-.16*sin(u*6.3+j*3.+t*2.9);
    let laneB=k-.32+.22*cos(u*4.7+rise-.8*t);
    let key=.29+.14*sin(j*5.4+t*4.13);
    let headA=bellG((u-key)*22.);
    let headB=bellG((u-.52-.15*fold)*31.);
    let w=clamp(fwidth(lane)*.72,.008,.078);
    let sharp=bellG(lane/w)*(.48+3.9*headA)+bellG(laneB/(w*.68))*(.32+2.7*headB);
    let fringe=bellG(lane*11.)*(.22+1.33*headA)+bellG(laneB*14.)*(.17+.68*headB);
    c+=mask*(sharp*vec3f(1.18,1.53,1.9)+ice*fringe)*(.72+.43*rise);
    a=mask*(.11+.13*body+.08*hairs);
  }else{
    let k=extra.x;
    if(j>2.5){
      let theta=extra.y;
      let wave=.5+.5*cos(5.*theta+41.*t+.7*sin(2.*theta));
      let race=wave*wave*wave*wave;
      let run=.88+.19*sin(3.*theta-16.*t)+.78*race;
      let ignite=smoothstep(.06,.23,k)*(1.-smoothstep(.48,.94,k));
      let closeUp=smoothstep(1.8,9.,depth);
      let thin=bellG(y*19.);
      let skirt=bellG(y*5.1);
      let haze=bellG(y*2.36);
      var plasma=white*thin*(2.68+race*2.5)+vec3f(.20,.74,1.62)*skirt*.94;
      plasma+=vec3f(.048,.26,.95)*haze*(.63+.71*race);
      return vec4f(plasma*run*ignite*closeUp*strength*(1.-smoothstep(.72,1.,abs(y))),0.);
    }
    let m=textureSampleBias(silk,s,vec2f(u*2.+t*1.34+j*.27,v*.83+.09),.45);
    if(j>1.5){
      let drift=6.2831853*u+t*2.9+.34*v;
      let gaps=smoothstep(.06,.83,.69*cos(drift*3.)+.42*sin(drift*5.+.7));
      let feather=bellG((v-.54-.075*extra.y)*4.6)*smoothstep(0.,.18,v)*(1.-smoothstep(.84,1.,v));
      let mist=smoothstep(.073,.134,t)*(1.-smoothstep(.153,.322,t))*gaps*feather;
      let wisp=blue*(.15+.49*m.b)+ice*(.12*m.a+.44*m.r*m.r);
      return vec4f(wisp*mist*strength*smoothstep(.4,3.2,depth),0.);
    }
    var fade=smoothstep(0.,.036,k)*(1.-smoothstep(.42,1.,k));
    let glint=pow(saturate(.5+.5*cos(6.283185*u*5.+j*3.)),16.);
    let f=v-.079-.012*extra.y;
    let w=clamp(fwidth(f)*.43,.018,.14);
    let edge=bellG(f/w);
    let glow=bellG(f*4.9);
    let wisps=(.24*m.b+.84*m.a*m.a+.9*m.r*m.r)*(1.-smoothstep(.12,1.,v));
    let runner=select((.18+.65*glint)*(.9-.28*j),1.,j<.5);
    fade*=runner*smoothstep(0.,.064,v)*smoothstep(.35,3.2,depth);
    let cobalt=vec3f(.012,.118,.62);
    let attenuation=mix(.54,1.,smoothstep(12.,52.,depth));
    c=(white*edge*(2.28+glint*5.1)+ice*(.22*glow+.16*wisps)+cobalt*(1.45*wisps+.44*glow))*fade*attenuation;
    a=(.28*glow+.53*wisps+.23*bellG((v-.34)*3.5))*fade;
  }
  return vec4f(c*strength,saturate(a*strength));
}
fn bellG(x:f32)->f32{return exp2(-x*x);}
`);
function gale(spin, anchor, wave, bank, bend, sweepLength, lift) {
  const profile = uniform3(new T5.Vector2(bend, sweepLength));
  function layer(name, root, geo, order) {
    const clock = uniform3(new T5.Vector4());
    const mat = transparent(name);
    const strand = attribute3("strand", "vec4");
    const info = varyingProperty("vec4");
    mat.vertexNode = Fn(() => {
      const data = vertex(strand, clock, modelViewMatrix, cameraProjectionMatrix, screenSize2, profile).toVar();
      info.assign(data.mul(vec43(0, 1, 0, 0)));
      return data.mul(vec43(1, 0, 0, 0));
    })();
    mat.fragmentNode = bladeLight(
      fragment(strand, info, clock, ...bindings(bank.maps.Silk)),
      order === 3061 ? 0.14 : 0.28,
      order === 3061 ? 0.86 : 1
    );
    const mesh = new T5.Mesh(geo, mat);
    mesh.name = mat.name;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    root.add(mesh);
    return { mesh, clock: clock.value };
  }
  const sweep = layer("sweep", spin, grid(0, 4, 70, 14), 3058);
  const air = layer("slipstream", anchor, grid(1, 19, 176, 16), 3059);
  air.mesh.scale.y = lift;
  const lamps = layer("radiance", spin, grid(3, 5, 18, 2), 3060);
  const horizon = layer("horizon", wave, grid(2, 4, 240, 12), 3061);
  const rays = layer("linear flares", wave, grid(4, 13, 24, 2), 3062);
  const moving = [sweep, air, lamps];
  const all = [...moving, horizon, rays];
  return {
    draw(age, weight, throwAge, cutAge, endAge) {
      const fly = smooth(0, 0.125, throwAge);
      for (const l of moving) {
        l.mesh.visible = weight > 3e-3 && (l !== sweep || sweepLength > 0);
        l.clock.set(age, weight, fly, cutAge);
      }
      horizon.mesh.visible = endAge >= 0 && endAge < 0.86;
      rays.mesh.visible = endAge >= 0 && endAge < 0.52;
      horizon.clock.set(endAge, 1, 0, 0);
      rays.clock.copy(horizon.clock);
    },
    dispose() {
      for (const l of all) {
        l.mesh.geometry.dispose();
        l.mesh.material.dispose();
      }
    }
  };
}

// gallery:impacts.ts
import * as T6 from "three/webgpu";
import { attribute as attribute4, normalWorld, positionLocal, positionView, wgslFn as wgslFn4 } from "three/tsl";
var strike = wgslFn4(`
fn bladeStrike(uv:vec4f,light:vec3f)->vec4f{
  let p=uv.xy;
  let r=dot(p,p);
  var energy=0.;
  if(uv.z<.5){energy=(exp2(-r*9.)+exp2(-r*69.)*3.4)*saturate(1.-r);}
  else if(uv.z<1.5){energy=exp2(-p.y*p.y*9.)*saturate(1.-p.x*p.x);}
  else{energy=saturate(1.-abs(p.y)*2.3)*(.31+.69*exp2(-p.y*p.y*48.));}
  return vec4f(light*energy,0.);
}`);
var silt = wgslFn4(`
fn bladeTalus(uv:vec4f,scene:f32,depth:f32)->vec4f{
  let age=uv.z;
  let q=uv.xy;
  let p=q*2.79+uv.w+vec2f(.21,-.39)*age;
  let n=talusNoise(p);
  let k=vec2f(p.x*.81-p.y*.59,p.x*.59+p.y*.81);
  let m=talusNoise(k*2.18+n+age*.73);
  let h=talusNoise(p*5.1+m-.37*age);
  let field=.53*n+.32*m+.15*h;
  let shape=saturate(1.-dot(q,q));
  var a=smoothstep(.01,.29,shape)*smoothstep(.01,.11,age)*(1.-smoothstep(.21,.98,age));
  a*=smoothstep(.16,.76,field+shape*.41-.22*age)*shape;
  a*=saturate((scene-depth)*1.45)*smoothstep(.65,3.1,depth)*.57;
  let color=vec3f(.139,.151,.17)*(.52+.67*field+.31*q.y);
  return vec4f(color*a,a);
}
fn talusHash(at:vec2f)->f32{
  let p=fract(vec3f(at,7.3)*.3183099+.1)*17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn talusNoise(at:vec2f)->f32{
  let i=floor(at);
  let q=fract(at);
  let f=q*q*(3.-2.*q);
  return mix(mix(talusHash(i),talusHash(i+vec2f(1.,0.)),f.x),
    mix(talusHash(i+vec2f(0.,1.)),talusHash(i+1.),f.x),f.y);
}`);
function quads(root, n, dust, depth) {
  const geo = new T6.BufferGeometry(), indices = [];
  const buffer = new T6.InterleavedBuffer(new Float32Array(n * 4 * 10), 10);
  buffer.setUsage(T6.DynamicDrawUsage);
  geo.setAttribute("position", new T6.InterleavedBufferAttribute(buffer, 3, 0));
  geo.setAttribute("style", new T6.InterleavedBufferAttribute(buffer, 4, 3));
  geo.setAttribute("light", new T6.InterleavedBufferAttribute(buffer, 3, 7));
  for (let i = 0; i < n * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  geo.setIndex(indices);
  const mat = transparent(dust ? "Talus dust" : "Strike front");
  mat.fragmentNode = dust ? silt(attribute4("style", "vec4"), depth, positionView.z.negate()) : strike(attribute4("style", "vec4"), attribute4("light", "vec3"));
  const mesh = new T6.Mesh(geo, mat);
  mesh.name = mat.name;
  mesh.layers.set(2);
  mesh.frustumCulled = false;
  mesh.renderOrder = dust ? 2994 : 3007;
  root.add(mesh);
  const d = buffer.array;
  let count = 0;
  function quad(p2, x, y, mode, seed, c) {
    if (count >= n) return;
    let i = count++ * 40;
    for (let j = 0; j < 4; j++) {
      const a = j === 0 || j === 3 ? -1 : 1, b = j < 2 ? -1 : 1;
      d[i++] = p2.x + a * x.x + b * y.x;
      d[i++] = p2.y + a * x.y + b * y.y;
      d[i++] = p2.z + a * x.z + b * y.z;
      d[i++] = a;
      d[i++] = b;
      d[i++] = mode;
      d[i++] = seed;
      d[i++] = c?.x ?? 0;
      d[i++] = c?.y ?? 0;
      d[i++] = c?.z ?? 0;
    }
  }
  return {
    quad,
    begin() {
      count = 0;
    },
    end() {
      mesh.visible = count > 0;
      if (!count) return;
      geo.setDrawRange(0, count * 6);
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, count * 40);
      buffer.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    }
  };
}
var hash = (k) => {
  let n = Math.imul(k, 747796405) + 2891336453 >>> 0;
  n = Math.imul(n ^ n >>> 16, 2246822519);
  return (n & 65535) / 65536;
};
function strikes(bank, m) {
  return bank.contacts.filter((x) => x.kind === "Strike").map((x, i) => ({
    p: new T6.Vector3().fromArray(x.p),
    axis: new T6.Vector3().fromArray(x.n),
    t: x.t,
    seed: (i + 1) * 17 % 971,
    r: m.radius
  }));
}
function front(root, events, depth) {
  const batch2 = quads(root, 27 * events.length, false, depth);
  const tmp = new T6.Vector3(), width = new T6.Vector3(), mid = new T6.Vector3(), long = new T6.Vector3();
  const p2 = new T6.Vector3(), view = new T6.Vector3(), axis = new T6.Vector3(), right = new T6.Vector3(), up = new T6.Vector3();
  const tangent = new T6.Vector3(), out = new T6.Vector3(), a0 = new T6.Vector3(), a1 = new T6.Vector3();
  const c = new T6.Vector3(0.39, 0.84, 1), white = new T6.Vector3(1, 1, 1), tint = new T6.Vector3();
  function line(a, b, w, color, style) {
    long.subVectors(b, a).multiplyScalar(0.5);
    mid.copy(a).add(long);
    width.crossVectors(long, view).normalize().multiplyScalar(w);
    batch2.quad(mid, long, width, style, 0, color);
  }
  return {
    draw(f) {
      batch2.begin();
      for (const e of events) {
        const u = (f.t - e.t) / 0.31;
        if (u < 0 || u >= 1) continue;
        view.subVectors(f.camera.position, e.p);
        const dist = view.length();
        if (dist < 0.68) continue;
        view.normalize();
        up.setFromMatrixColumn(f.camera.matrixWorld, 1);
        right.crossVectors(up, view).normalize();
        up.crossVectors(view, right);
        const r = e.r, fade = 1 - u, scale2 = T6.MathUtils.clamp(dist * 0.022, 0.83, 2.8);
        const flash = Math.exp(-u * 8.4), size = Math.min(r * 0.56, 3.2) * (0.51 + 0.49 * flash);
        p2.copy(e.p).addScaledVector(view, Math.min(0.23, dist * 0.016));
        tangent.copy(e.axis).setY(0).normalize();
        out.set(tangent.z, 0, -tangent.x);
        a0.copy(p2).addScaledVector(tangent, -0.84 * r).addScaledVector(out, 0.32 * r);
        for (let j = 1; j <= 12; j++) {
          const x = j / 6 - 1;
          a1.copy(p2).addScaledVector(tangent, x * 0.84 * r).addScaledVector(out, x * x * 0.32 * r);
          line(a0, a1, 0.118 * scale2, tint.copy(c).multiplyScalar(4.7 * fade * (1 - x * x)), 4);
          a0.copy(a1);
        }
        batch2.quad(
          p2,
          tmp.copy(right).multiplyScalar(size),
          axis.copy(up).multiplyScalar(size),
          0,
          0,
          tint.copy(c).lerp(white, 0.56).multiplyScalar(flash * fade * 3.7)
        );
        batch2.quad(
          p2,
          tmp.copy(right).multiplyScalar(size * 4.1),
          axis.copy(up).multiplyScalar(size * 0.074),
          1,
          0,
          tint.copy(c).multiplyScalar(7 * flash * fade)
        );
        for (let j = 0; j < 14; j++) {
          const id = e.seed + j * 37, h = hash(id), g = hash(id + 1), b = hash(id + 2);
          const a = j * 2.4 + g * 0.71;
          axis.copy(e.axis).multiplyScalar(j % 2 === 0 ? 1 : -1).addScaledVector(right, 0.2 * Math.cos(a)).addScaledVector(up, 0.2 * Math.sin(a)).normalize();
          const extent = r * (0.26 + 0.83 * b);
          a0.copy(p2).addScaledVector(axis, extent * u * (1.68 - 0.68 * u));
          a1.copy(a0).addScaledVector(axis, extent * 0.28 * (1 - 0.72 * u));
          line(
            a0,
            a1,
            0.042 + 0.055 * h,
            tint.copy(c).multiplyScalar((1.1 + g * 5.3) * fade * fade * 1.15),
            1
          );
        }
      }
      batch2.end();
    },
    dispose: batch2.dispose
  };
}
var chipColor = wgslFn4(`
fn bladeChip(p:vec3f,n:vec3f,age:f32,grit:texture_2d<f32>,gs:sampler)->vec4f{
  let uv=p.xy+p.z*vec2f(.527,.33);
  let grain=textureSample(grit,gs,uv).rg;
  let a=.64*grain.y+.36*fract(sin(dot(floor(uv*8.),vec2f(13.19,11.89)))*4120.278);
  if(a+.15<age*1.31){discard;}
  let light=.23+.81*saturate(dot(n,vec3f(.58,.69,-.43)))+.11*n.y;
  return vec4f(vec3f(.12,.14,.17)*light*(.39+.94*grain.x+.17*a),1.);
}`);
function splinter(root, bank) {
  const ring = [
    [-0.61, 0.04, 0.17],
    [-0.21, -0.035, 0.51],
    [0.46, -0.08, 0.32],
    [0.53, 0.01, -0.24],
    [-0.15, 0.12, -0.47]
  ];
  const positions = [];
  const a = new T6.Vector3(), b = new T6.Vector3(), c = new T6.Vector3();
  for (let j = 0; j < 5; j++)
    for (const tip of [
      [-0.18, 0.38, -0.02],
      [0.18, -0.27, -0.05]
    ]) {
      const l = ring[j], r = ring[(j + 1) % 5];
      const backwards = a.fromArray(l).sub(b.fromArray(r)).cross(c.fromArray(tip).sub(b)).dot(b) < 0;
      positions.push(...backwards ? r : l, ...backwards ? l : r, ...tip);
    }
  const geo = new T6.BufferGeometry();
  geo.setAttribute("position", new T6.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const ages = new T6.InstancedBufferAttribute(new Float32Array(80), 1);
  geo.setAttribute("chipAge", ages);
  const mat = new T6.NodeMaterial();
  mat.name = "Blade | Talus";
  mat.side = T6.DoubleSide;
  mat.fragmentNode = chipColor(
    positionLocal,
    normalWorld,
    attribute4("chipAge", "float"),
    ...bindings(bank.maps.Grain)
  );
  const mesh = new T6.InstancedMesh(geo, mat, 80);
  mesh.name = mat.name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T6.DynamicDrawUsage);
  root.add(mesh);
  return {
    mesh,
    ages,
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    }
  };
}
function trajectory(s, t, floor, p2, v) {
  const age = t - s.t;
  p2.copy(s.p).addScaledVector(s.v, age);
  p2.y -= 4.905 * age * age;
  if (p2.y >= floor) {
    if (v) {
      v.copy(s.v);
      v.y -= 9.81 * age;
    }
    return s.clock + age;
  }
  const hit = (s.v.y + Math.sqrt(Math.max(0, s.v.y * s.v.y + 19.62 * (s.p.y - floor)))) / 9.81;
  const dt = Math.max(0, age - hit);
  p2.copy(s.p).addScaledVector(s.v, hit + 0.12 * (1 - Math.exp(-2 * dt)));
  p2.y = floor + 0.14 * Math.abs(Math.sin(dt * 15)) * Math.exp(-dt * 6);
  if (v)
    v.copy(s.v).setY(0).multiplyScalar(0.24 * Math.exp(-2 * dt));
  return s.clock + hit + 0.05 * (1 - Math.exp(-5 * dt));
}
function debrisPath(m) {
  const up = new T6.Vector3(0, 1, 0);
  const events = m.hits.filter((x) => x.t > m.cut + 5e-3).map((x) => {
    const d = new T6.Vector3(0, 0, -1).applyQuaternion(x.q).addScaledVector(up, 0.35).normalize();
    return { t: x.t, p: m.target, r: m.radius * 0.9, d, power: 9 * 0.42 };
  });
  events.push({ t: m.burst, p: m.target, r: m.wave.r * 0.45, d: up, power: 7 });
  events.push({ t: m.burst, p: m.target, r: m.radius * 0.9 * 1.7, d: up, power: 7 });
  events.sort((a, b) => a.t - b.t);
  return (t, p2, v, floor) => {
    const segments = [{ t, p: p2, v, clock: 0 }];
    for (const event of events) {
      if (event.t - t < 0.1) continue;
      const now = new T6.Vector3(), vel = new T6.Vector3();
      const clock = trajectory(segments.at(-1), event.t, floor, now, vel);
      const radial = now.clone().sub(event.p);
      if (radial.lengthSq() > (event.r + 0.25) ** 2) continue;
      radial.normalize().add(event.d).addScaledVector(up, 0.54).normalize();
      vel.addScaledVector(radial, event.power);
      segments.push({ t: event.t, p: now, v: vel, clock });
    }
    return segments;
  };
}
function impacts(root, bank, m, pulses, depth) {
  const path = debrisPath(m);
  const air = front(root, pulses, depth);
  const dust = quads(root, 72, true, depth);
  const chips = splinter(root, bank);
  let seed = 427;
  const rng = () => hash(++seed);
  const sphere = () => {
    const y2 = 2 * rng() - 1, angle2 = TAU * rng(), r = Math.sqrt(1 - y2 * y2);
    return new T6.Vector3(Math.cos(angle2) * r, y2, -Math.sin(angle2) * r).multiplyScalar(Math.cbrt(rng()));
  };
  const up = new T6.Vector3(0, 1, 0);
  const chipExpiry = [], dustExpiry = [];
  function slots(expiry, birth, max) {
    for (let i = expiry.length - 1; i >= 0; i--) if (expiry[i] <= birth) expiry.splice(i, 1);
    return max - expiry.length;
  }
  const cloud = bank.contacts.filter((h) => h.kind !== "Strike").map((h) => {
    const source = new T6.Vector3().fromArray(h.p);
    const normal = new T6.Vector3().fromArray(h.n);
    const r = Math.sqrt(T6.MathUtils.clamp(0.23 * h.size, 0.7, 5));
    const freeGusts = slots(dustExpiry, h.t, 72);
    const freeShards = slots(chipExpiry, h.t, 80);
    const gusts = Array.from({ length: 7 }, (_, i) => {
      const v = sphere();
      v.y *= 0.56;
      return {
        p: source.clone().addScaledVector(normal, 0.42).addScaledVector(v, 0.52 * r),
        v: v.multiplyScalar(1.6).addScaledVector(normal, 0.61).addScaledVector(up, 0.49).multiplyScalar(r),
        birth: h.t + i * 0.019,
        life: mix(1.07, 2.3, rng()),
        radius: r * mix(0.85, 1.82, rng()),
        seed: rng() * 27
      };
    });
    gusts.length = Math.min(freeGusts, gusts.length);
    for (const g of gusts) dustExpiry.push(g.birth + g.life);
    const shards = Array.from({ length: 10 }, (_, i) => {
      const scatter = sphere();
      const dir = normal.clone().multiplyScalar(0.88).addScaledVector(scatter, 1.15).addScaledVector(up, 0.45).normalize();
      const scale2 = r * mix(0.075, 0.29, rng()) * (i < 2 ? 1.42 : 1);
      const p3 = source.clone().addScaledVector(normal, 0.32 + scale2).addScaledVector(scatter, r * 0.45);
      const v = dir.multiplyScalar(mix(2.2, 6.8, rng())).addScaledVector(up, mix(1.1, 3.4, rng()));
      const spin = sphere().multiplyScalar(8), seed2 = rng() * TAU;
      const size = new T6.Vector3(1, mix(0.42, 1.1, rng()), mix(0.48, 1.08, rng())).multiplyScalar(scale2);
      return { spin, seed: seed2, birth: h.t, scale: size, segments: path(h.t, p3, v, 0.25 * size.y) };
    });
    shards.length = Math.min(freeShards, shards.length);
    for (const s of shards) chipExpiry.push(s.birth + 4.3);
    return { gusts, shards };
  });
  const x = new T6.Vector3(), y = new T6.Vector3(), p2 = new T6.Vector3(), right = new T6.Vector3(), rise = new T6.Vector3();
  const drift = new T6.Vector3(1.1, 0.59, -0.23);
  const matrix2 = new T6.Matrix4(), rot = new T6.Quaternion(), euler2 = new T6.Euler();
  return {
    draw(f) {
      air.draw(f);
      right.setFromMatrixColumn(f.camera.matrixWorld, 0);
      rise.setFromMatrixColumn(f.camera.matrixWorld, 1);
      dust.begin();
      let n = 0;
      for (const group of cloud) {
        for (const s of group.gusts) {
          const age = (f.t - s.birth) / s.life;
          if (age <= 0 || age >= 1) continue;
          p2.copy(s.p).addScaledVector(s.v, 1 - Math.exp(-3 * age)).addScaledVector(drift, age * s.life);
          const r = s.radius * (0.27 + 0.86 * Math.sqrt(age));
          dust.quad(p2, x.copy(right).multiplyScalar(r), y.copy(rise).multiplyScalar(r * 0.86), age, s.seed);
        }
        for (const s of group.shards) {
          const age = f.t - s.birth;
          if (age < 0 || age >= 4.3 || n >= 80) continue;
          let j = s.segments.length - 1;
          while (j > 0 && s.segments[j].t > f.t) j--;
          const clock = trajectory(s.segments[j], f.t, 0.25 * s.scale.y, p2);
          rot.setFromEuler(euler2.set(s.seed + s.spin.x * clock, s.spin.y * clock, s.spin.z * clock));
          chips.mesh.setMatrixAt(n, matrix2.compose(p2, rot, s.scale));
          chips.ages.setX(n++, clamp((age - 3.65) / 0.65));
        }
      }
      chips.mesh.visible = n > 0;
      chips.mesh.count = n;
      if (n) {
        chips.mesh.instanceMatrix.needsUpdate = true;
        chips.ages.needsUpdate = true;
      }
      dust.end();
    },
    dispose() {
      air.dispose();
      dust.dispose();
      chips.dispose();
    }
  };
}

// gallery:metal.ts
import * as T7 from "three/webgpu";
import { attribute as attribute5, cameraPosition as cameraPosition2, modelWorldMatrix, uniform as uniform4, wgslFn as wgslFn5 } from "three/tsl";
function bladeGeometry(source, bend) {
  const p2 = Array.from(source.getAttribute("position").array);
  const uv = Array.from(source.getAttribute("uv").array);
  const channel = Array.from(source.getAttribute("channel").array);
  const ix = Array.from(source.getIndex().array);
  function band(r0, y0, r1, y1, count, fill, steps, finish) {
    for (const face of [-1, 1])
      for (let id = 0; id < count; id++)
        for (let i = 0; i <= steps; i++) {
          const u = i / steps, a = (id + 0.5 + (u - 0.5) * fill) * TAU / count;
          const x = Math.cos(a), z = -Math.sin(a), k = p2.length / 3;
          p2.push(x * r0, y0 * face, z * r0, x * r1, y1 * face, z * r1);
          uv.push(2 + u, 0, 2 + u, 1);
          const gap = +(fill < 0.999);
          channel.push(0, 0, finish, gap, 0, 0, finish, gap);
          if (i < steps) ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        }
  }
  band(0.039, 0.067, 0.055, 0.079, 1, 1, 96, 0.68);
  band(0.055, 0.079, 0.069, 0.074, 1, 1, 96, 0);
  band(0.069, 0.074, 0.081, 0.045, 1, 1, 96, 0);
  band(0.079, 0.044, 0.093, 0.038, 1, 1, 96, 0.28);
  band(0.093, 0.038, 0.103, 0.036, 1, 1, 96, 0);
  band(0.111, 0.032, 0.153, 0.043, 24, 0.57, 4, 0);
  band(0.115, 0.034, 0.142, 0.042, 24, 0.125, 2, 0.58);
  band(0.148, 0.033, 0.167, 0.054, 1, 1, 128, 0);
  band(0.167, 0.054, 0.178, 0.056, 1, 1, 128, 0.61);
  band(0.178, 0.056, 0.187, 0.051, 1, 1, 128, 0);
  band(0.187, 0.051, 0.214, 0.053, 48, 0.76, 3, 0);
  band(0.214, 0.053, 0.225, 0.041, 1, 1, 128, 0);
  band(0.225, 0.041, 0.244, 0.041, 12, 0.83, 10, 0.91);
  band(0.244, 0.041, 0.255, 0.057, 1, 1, 128, 0);
  band(0.255, 0.057, 0.279, 0.058, 16, 0.94, 8, 0);
  band(0.279, 0.058, 0.293, 0.049, 16, 0.94, 8, 0);
  band(0.293, 0.049, 0.306, 0.027, 1, 1, 128, 0);
  const g = new T7.BufferGeometry();
  g.setAttribute("uv", new T7.Float32BufferAttribute(uv, 2));
  g.setAttribute("channel", new T7.Float32BufferAttribute(channel, 4));
  const position = new T7.Float32BufferAttribute(p2, 3);
  g.setAttribute("position", position);
  g.setIndex(ix);
  g.computeVertexNormals();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const u = clamp((Math.hypot(x, z) - 0.26) / 0.71);
    const s = Math.sin(bend * u * u), c = Math.cos(bend * u * u), k = 1 + 0.035 * u * u;
    position.setX(i, (x * c + z * s) * k);
    position.setZ(i, (z * c - x * s) * k);
  }
  return g;
}
var shader = wgslFn5(`
fn bladeMetal(p:vec3f,n0:vec3f,uv0:vec2f,ch:vec4f,world:mat4x4f,camera:vec3f,
              clock:vec3f,cell:texture_2d<f32>,cs:sampler,panelMap:texture_2d<f32>,ps:sampler)->vec4f {
  let t=clock.x;
  let dissolve=clock.y;
  let boost=clock.z;
  let local=p.xz;
  let radius=length(local);
  let noise=textureSample(cell,cs,local*1.6+p.y*3.1).x;
  let dv=mix(noise,saturate(radius)*.85+noise*.15,.6)-mix(-.02,1.09,dissolve);
  if(dv<0.){discard;}
  let q=vec3f(1.,1.,-1.);
  let ws=(world*vec4f(p,1.)).xyz*q;
  let v=normalize(camera*q-ws);
  let u=uv0.x;
  let y=uv0.y;
  let dial=u>1.5;
  var n=normalize(cross(dpdy(ws),dpdx(ws))+vec3f(1e-12));
  if(dial){n=normalize((world*vec4f(n0,0.)).xyz*q);}
  if(dot(n,v)<0.){n=-n;}
  let nv=saturate(dot(n,v));
  let dl=normalize(vec3f(.0891,.2356,.9678));
  let light=vec3f(1.886,2.375,2.8);
  let h=normalize(dl+v);
  let nl=saturate(dot(n,dl));
  let nh=saturate(dot(n,h));
  let refl=reflect(-v,n);
  let env=mix(vec3f(.072,.083,.10),vec3f(.36,.54,.74),smoothstep(-.4,.65,refl.y));
  let fres=pow(1.-nv,4.);
  let seam=1.-.55*(1.-smoothstep(0.,.035,abs(fract(u*6.+.5)-.5)))*step(ch.x,.01);
  let machining=1.-smoothstep(.008,.038,fwidth(y));
  let grain=.86+machining*(.11*sin(y*147.)+.07*sin(y*239.+u*5.1));
  let tangent=normalize(cross(n,vec3f(.02,.999,.027))+vec3f(1e-5));
  let brush=pow(saturate(1.-abs(dot(h,tangent))),16.)*pow(nh,5.);
  let spec=pow(nh,314.64)*12.9056*nl+brush*(.42+.56*fres);
  var rgb=vec3f(.0017,.002,.0026)*(.35+.9*nl*light)*seam;
  rgb+=(env*.55*mix(.18,1.,fres)+spec*light)*vec3f(.3424,.448,.604)*seam*grain;
  rgb+=vec3f(.03,.16,.30)*pow(1.-nv,4.5);
  let radial=normalize((world*vec4f(local.x,0.,local.y,0.)).xyz*q+vec3f(1e-6));
  let arm=smoothstep(.35,.44,radius);
  let strip=dot(radial,normalize(vec3f(.92,.27,.47)))+.26*sin(6.*y+u*3.);
  let hot=exp2(-95.*strip*strip);
  let bounce=exp2(-18.*(strip-.24)*(strip-.24));
  let key=dot(refl,vec3f(.62,.69,.37))+.24*dot(radial,v);
  let streak=exp2(-134.*(key-.31)*(key-.31));
  let skyBand=exp2(-30.*(key+.32)*(key+.32));
  var steel=(vec3f(.014,.027,.058)+vec3f(.17,.28,.47)*bounce+vec3f(1.38,1.59,1.92)*hot)*grain;
  steel+=vec3f(.52,.69,.97)*(streak+.28*skyBand);
  let foil=exp2(-110.*(strip+.43)*(strip+.43));
  rgb+=arm*(vec3f(.47,.61,.87)*foil*(.26+fres)+vec3f(.02,.042,.086)*grain)*seam;
  let band=(1.-smoothstep(0.,.07,dv))*step(.001,dissolve);
  if(dial){
    let x=u-2.;
    let seamD=min(min(x,1.-x)+(1.-ch.w),min(y,1.-y));
    let bevel=exp2(-abs(seamD-.063)*41.);
    let ringGrain=1.+.074*sin(1530.*radius)*(1.-smoothstep(.001,.004,fwidth(radius)));
    let run=.77+.23*sin(t*7.9-radius*46.);
    let lit=ch.z*(.15+.85*smoothstep(.01,.27,seamD))*run;
    let specSweep=exp2(-abs(key-.066+radial.x*.42)*21.);
    rgb=rgb*.28+steel*(.19+.18*nv)*ringGrain+vec3f(.52,.62,.78)*bevel*(.18+streak+.54*hot);
    rgb+=vec3f(.62,.77,.94)*specSweep*ringGrain;
    rgb+=vec3f(.061,.61,1.3)*lit*2.74*boost;
    rgb+=vec3f(.63,.9,1.)*lit*lit*1.35;
    let spill=exp2(-abs(radius-.234)*94.)+exp2(-abs(radius-.17)*123.)+exp2(-abs(radius-.071)*53.);
    rgb+=vec3f(.012,.134,.32)*spill;
    return vec4f(rgb+vec3f(.6,2.4,3.4)*band,1.);
  }
  let glint=exp2(-abs(y-.093)*85.)+.56*exp2(-abs(y-.607)*138.);
  rgb+=arm*(steel*(.32+.64*y)+glint*vec3f(.53,.88,1.52)*(.25+.82*hot));
  let theta=atan2(local.y,local.x+.00001);
  let track=exp2(-abs(radius-.182)*420.)+exp2(-abs(radius-.285)*370.);
  let tick=smoothstep(.8,.97,cos(theta*56.))*smoothstep(.195,.202,radius)*(1.-smoothstep(.212,.22,radius));
  rgb+=(1.-arm)*(steel*.18+vec3f(.23,.7,1.15)*(.57*track+.35*tick));
  let pulse=.45+.55*(.5+.5*sin(u*9.-t*1.4*6.2832));
  let edge=pow(saturate(ch.x),2.2);
  let lane=ch.x;
  let drift=u*.93-t*1.47;
  let silk=textureSample(cell,cs,vec2f(drift,.92*lane+.083*sin(6.*u))).r;
  let vein=exp2(-abs(lane-.53-.09*sin(drift*6.+silk*2.))*33.);
  var glow=vec3f(.1,.8,1.25)*1.8*edge*(.17+.27*pulse+.39*silk+.27*hot);
  glow+=vec3f(.036,.18,.61)*lane*(.42+silk)+vec3f(.19,.61,.78)*vein;
  glow+=vec3f(1.28,1.69,1.94)*smoothstep(.89,.997,lane)*(.68+hot);
  let litTrack=.78+.22*pulse;
  glow+=vec3f(.08,.72,1.1)*1.9*(1.07*ch.y+.82*ch.z)*litTrack;
  let led=exp2(-abs(y-.325)*19.)*arm;
  glow+=vec3f(.033,.43,.92)*led*litTrack;
  glow+=vec3f(.34,.58,.9)*ch.y*litTrack;
  let catchLight=exp2(-abs(key+.11-.28*radial.z)*16.);
  rgb+=vec3f(.56,.71,.88)*catchLight*grain*(.22+.64*arm);
  rgb*=1.-.37*arm*(1.-smoothstep(.29,.63,y));
  glow+=vec3f(2.3,2.8,3.6)*(1.-smoothstep(.032,.055,radius));
  let panel=textureSample(panelMap,ps,uv0).r*ch.w;
  glow+=vec3f(.08,.72,1.1)*1.4*panel*pulse;
  return vec4f(rgb+glow*boost+vec3f(.6,2.4,3.4)*band*band,1.);
}`);
function metal(parent, bank, bend, edgeGlow) {
  const clock = uniform4(new T7.Vector3(0, 1, 1));
  const mat = new T7.NodeMaterial();
  mat.name = "Blade | metal and dial";
  mat.side = T7.DoubleSide;
  mat.fog = false;
  mat.fragmentNode = bladeLight(
    shader(
      attribute5("position", "vec3"),
      attribute5("normal", "vec3"),
      attribute5("uv", "vec2"),
      attribute5("channel", "vec4"),
      modelWorldMatrix,
      cameraPosition2,
      clock,
      ...bindings(bank.maps.NoiseCell),
      ...bindings(bank.maps.ShurikenPanel)
    ),
    0.42,
    0.81
  );
  const mesh = new T7.Mesh(bladeGeometry(bank.meshes.Shuriken, bend), mat);
  mesh.name = mat.name;
  mesh.renderOrder = 2450;
  parent.add(mesh);
  return {
    draw(t, dissolve, glow) {
      mesh.visible = dissolve < 0.999;
      clock.value.set(t, dissolve, edgeGlow * (glow + 2.5 * Math.sin(Math.PI * clamp(dissolve))));
    },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
    }
  };
}

// gallery:motes.ts
import * as T8 from "three/webgpu";
import {
  attribute as attribute6,
  cameraViewMatrix,
  cameraProjectionMatrix as cameraProjectionMatrix2,
  Fn as Fn2,
  texture as texture2,
  uniform as uniform5,
  varyingProperty as varyingProperty2,
  vec4 as vec44,
  wgslFn as wgslFn6
} from "three/tsl";
function seeds(count) {
  const max = 2147483647;
  const state = new Float64Array(56);
  let prev = 161803398 - 12345, next = 1;
  state[55] = prev;
  for (let i = 1; i < 55; i++) {
    const j = 21 * i % 55;
    state[j] = next;
    next = prev - next;
    if (next < 0) next += max;
    prev = state[j];
  }
  for (let i = 0; i < 4; i++)
    for (let j = 1; j <= 55; j++) {
      state[j] -= state[1 + (j + 30) % 55];
      if (state[j] < 0) state[j] += max;
    }
  const result = new Float32Array(count * 4);
  let a = 0, b = 21;
  for (let i = 0; i < result.length; i++) {
    a = a % 55 + 1;
    b = b % 55 + 1;
    let value = state[a] - state[b];
    if (value === max) value--;
    if (value < 0) value += max;
    state[a] = value;
    result[i] = value / max;
  }
  return result;
}
var vertex2 = wgslFn6(`
fn bladeMotes(corner:vec3f,seed:vec4f,clock:vec4f,emitter:vec3f,view:mat4x4f,
              projection:mat4x4f,hist:texture_2d<f32>)->mat4x4f{
  let trail=clock.w>.5;
  let limits=select(vec4f(.6,1.2,.008,.024),vec4f(.3,.8,.02,.06),trail);
  let life=mix(limits.x,limits.y,seed.w);
  let age=fract((clock.x+seed.z*life*7.+seed.x*life)/life);
  let born=clock.x-age*life;
  if(born<clock.y || born>clock.z){return mat4x4f(vec4f(0.,0.,-1.,1.),vec4f(0.),vec4f(0.),vec4f(0.));}
  let position=windMote(seed,age,life,emitter,trail,hist);
  let prev=windMote(seed,max(0.,age-.03),life,emitter,trail,hist);
  let size=mix(limits.z,limits.w,fract(seed.y*7.31+seed.z))
    *saturate(age/select(.1,.05,trail))*saturate((1.-age)/select(.4,.7,trail));
  var eye=(view*vec4f(position,1.)).xyz;
  let vel=(view*vec4f(position-prev,0.)).xy;
  let speed=length(vel);
  let len=size+select(.4,.25,trail)*speed;
  let axis=select(vec2f(1.,0.),vel/max(speed,1e-5),speed>1e-5);
  eye+=vec3f(axis*corner.x*len+vec2f(-axis.y,axis.x)*corner.y*size,0.);
  let fade=saturate(age/select(.25,.05,trail))*saturate((1.-age)/select(.15,.6,trail));
  let flicker=.75-.25*sin(clock.x*(20.+seed.x*30.)+seed.y*50.);
  let col=mix(vec3f(.22,.86,1.),vec3f(.86,.98,1.),seed.x)*select(2.6,2.4,trail)*flicker;
  return mat4x4f(projection*vec4f(eye,1.),vec4f(col,fade),vec4f(0.),vec4f(0.));
}
fn windMote(seed:vec4f,age:f32,life:f32,emitter:vec3f,trail:bool,hist:texture_2d<f32>)->vec3f{
  let h=seed.x*2.-1.;
  let a=seed.y*6.28318530718;
  let r=sqrt(saturate(1.-h*h));
  let dir=vec3f(r*cos(a),h,r*sin(a));
  let t=age*life;
  let wobble=sin(t*(vec3f(3.1,2.3,2.7)+seed.xzy*4.)+seed.ywx*40.);
  let flip=vec3f(1.,1.,-1.);
  if(!trail){
    let theta=1.3*6.28318530718*age*age*(seed.w*.8+.6);
    let k=mix(2.,6.5,seed.z)*pow(1.-age,2.2);
    let cs=cos(theta);
    let sn=sin(theta);
    let point=vec3f(dir.x*cs+dir.z*sn,dir.y,-dir.x*sn+dir.z*cs);
    return emitter+flip*(k*point+wobble*.25*age);
  }
  let f=clamp(t*30.,0.,30.999);
  let i=i32(f);
  let p=mix(textureLoad(hist,vec2i(i,0),0).xyz,textureLoad(hist,vec2i(i+1,0),0).xyz,fract(f));
  let radius=mix(.4,4.2,seed.z)*(.25+.75*age)+.8*t;
  return p+flip*(dir*radius+wobble*.5*age)-vec3f(0.,.30*t*t,0.);
}`);
var fragment2 = wgslFn6(`
fn dotShade(u:vec2f,c:vec4f,tex:texture_2d<f32>,s:sampler)->vec4f{
  let alpha=saturate(textureSample(tex,s,u).x*c.a);
  return vec4f(c.rgb*alpha,alpha);
}`);
function motes(root, bank, m, density) {
  if (density <= 0) return { draw() {
  }, dispose() {
  } };
  const path = new Float32Array(32 * 4);
  const history = new T8.DataTexture(path, 32, 1, T8.RGBAFormat, T8.FloatType);
  history.needsUpdate = true;
  const points = Array.from({ length: 32 }, (_, i) => m.sample(Math.min(m.cut, m.launch + i / 30)).p);
  const from = m.sample(m.launch - 1 / 60).p;
  const centre = uniform5(new T8.Vector3());
  const base = m.first.marks.game?.x ?? m.first.marks.bladeClock?.x ?? 0;
  function field(count, start, stop, isTrail) {
    const geometry = new T8.InstancedBufferGeometry();
    geometry.setAttribute("position", bank.meshes.Quad.getAttribute("position"));
    geometry.setAttribute("uv", bank.meshes.Quad.getAttribute("uv"));
    geometry.setIndex(bank.meshes.Quad.getIndex());
    geometry.setAttribute("spawn", new T8.InstancedBufferAttribute(seeds(count), 4));
    geometry.instanceCount = count;
    const material = transparent(isTrail ? "fly trail" : "convergence", true);
    const clock = uniform5(new T8.Vector4(0, base + start, base + stop, +isTrail));
    const colour = varyingProperty2("vec4");
    const tex = texture2(history);
    material.vertexNode = Fn2(() => {
      const out = vertex2(
        attribute6("position", "vec3"),
        attribute6("spawn", "vec4"),
        clock,
        centre,
        cameraViewMatrix,
        cameraProjectionMatrix2,
        tex
      ).toVar();
      colour.assign(out.mul(vec44(0, 1, 0, 0)));
      return out.mul(vec44(1, 0, 0, 0));
    })();
    material.fragmentNode = fragment2(attribute6("uv", "vec2"), colour, ...bindings(bank.maps.Glow));
    const mesh = new T8.Mesh(geometry, material);
    mesh.name = material.name;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3110;
    root.add(mesh);
    return { mesh, clock: clock.value };
  }
  const charge = field(Math.round(1800 * density), m.convergeStart, m.launch, false);
  const trail = field(Math.round(2200 * density), m.launch, m.cut, true);
  return {
    draw(t, rotor) {
      charge.mesh.visible = t >= m.convergeStart && t < m.launch + 1.2;
      trail.mesh.visible = t >= m.launch && t < m.cut + 0.8;
      if (charge.mesh.visible) {
        centre.value.copy(t < m.launch ? rotor.p : from);
        charge.clock.x = rotor.time;
      }
      if (trail.mesh.visible) {
        trail.clock.x = rotor.time;
        const k = Math.max(0, Math.floor((t - m.launch - 1 / 60) * 30 + 1e-5));
        rotor.p.toArray(path, 0);
        for (let i = 1; i < 32; i++) points[Math.min(31, Math.max(0, k - i + 1))].toArray(path, i * 4);
        history.needsUpdate = true;
      }
    },
    dispose() {
      history.dispose();
      for (const f of [charge, trail]) {
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
      }
    }
  };
}

// gallery:motion.ts
import * as T9 from "three/webgpu";
var UP = new T9.Vector3(0, 1, 0);
var FLIP = new T9.Vector3(1, 1, -1);
function facing(forward, up = UP) {
  return new T9.Quaternion().setFromRotationMatrix(new T9.Matrix4().lookAt(new T9.Vector3(), forward, up));
}
function eulerZXY(x, y, z) {
  return new T9.Quaternion().setFromEuler(new T9.Euler(-x * DEG, -y * DEG, z * DEG, "YXZ"));
}
function worldPoint(pose, v) {
  return v.multiply(FLIP).multiplyScalar(pose.r).applyQuaternion(pose.q).add(pose.p);
}
function wind(t) {
  const g = smooth(0.525, 2.2, t);
  const k = mix(0.12, 1, g) * clamp(smooth(0.35, 0.7, t) * 2);
  return k * Math.max(0.4, 1 - Math.max(0, t - 2.2) * 1.5);
}
function motion(h) {
  const bladeScale = T9.MathUtils.clamp(h.params.bladeScale ?? 1, 0.65, 1.45);
  const spinRate = T9.MathUtils.clamp(h.params.spinRate ?? 1, 0.1, 1.5);
  const slashReach = T9.MathUtils.clamp(h.params.slashReach ?? 1, 0.4, 1.6);
  const first = h.at(0);
  const samples = h.samples;
  const full = samples.find((s) => s.marks.bladeClock?.z > 0.5)?.t ?? 2.2;
  const launch = samples.find((s) => s.marks.bladeState?.y > 0.5)?.t ?? Math.max(full, h.release) + 0.2;
  const arrived = samples.find((s) => s.marks.bladeState?.z > 0.5);
  const cut = arrived?.t ?? launch + 0.416;
  const burst = samples.find((s) => s.marks.bladeState?.z > 1.5)?.t ?? cut + 1.8;
  const groundStart = samples.find((s) => s.marks.bladeGround)?.t ?? 1.307;
  const vortexStart = samples.find((s) => s.marks.bladeState?.x > 0.9 + 4.3 * 0.12)?.t ?? 0.887;
  const convergeStart = samples.find((s) => s.marks.bladeState?.x > 0.9 + 4.3 * 0.08)?.t ?? 0.816;
  const launchFrame = h.at(launch);
  const forward = (first.marks.fxDirSummon ?? first.forward).clone().setY(0).normalize();
  const source = launchFrame.marks.blade?.clone() ?? launchFrame.hero.clone().addScaledVector(UP, 1.96).addScaledVector(forward, 1);
  const target = arrived?.marks.blade?.clone() ?? source.clone().addScaledVector(forward, 42);
  const direction = target.clone().sub(source).normalize();
  const cutQ = arrived?.marks.bladeCutFwd ? facing(arrived.marks.bladeCutFwd, arrived.marks.bladeCutUp) : facing(direction.clone().setY(0).normalize()).multiply(eulerZXY(4.8, 0, 0));
  const sourceRadius = arrived?.marks.bladeState?.x ?? 6.76;
  const radius = sourceRadius * bladeScale;
  const wave = { p: target, q: cutQ.clone().multiply(eulerZXY(-14, 0, 9)), r: 70 * slashReach };
  const lastAnchor = samples.filter((s) => s.marks.blade).at(-1);
  const epoch = first.marks.game?.x ?? first.marks.bladeClock?.x ?? 0;
  const dir = (name) => samples.find((s) => s.marks["fxDir" + name])?.marks["fxDir" + name]?.clone();
  const pos = (name) => samples.find((s) => s.marks["fxAt" + name])?.marks["fxAt" + name]?.clone();
  const summon = {
    p: pos("Summon") ?? first.hero.clone().addScaledVector(forward, 1.3).addScaledVector(UP, 0.35),
    q: facing(forward),
    r: 1
  };
  const throwing = { p: pos("Throw") ?? source, q: facing(dir("Throw") ?? direction), r: 1 };
  const finish = { p: target, q: new T9.Quaternion(), r: 1.625 };
  function poseFor(frame) {
    const t = frame.t;
    const m = lastAnchor && t > lastAnchor.t ? lastAnchor.marks : frame.marks;
    const raise = smooth(0.35, 0.7, t), g = smooth(0.525, 2.2, t);
    const r = (m.bladeState?.x ?? mix(mix(0.9, 5.2, g), sourceRadius, smooth(launch, launch + 0.14, t))) * bladeScale;
    const p2 = new T9.Vector3();
    const q2 = new T9.Quaternion();
    if (m.blade && m.bladeForward && m.bladeUp) {
      p2.copy(m.blade);
      q2.copy(facing(m.bladeForward, m.bladeUp));
    } else if (t < launch) {
      const f = frame.forward.clone().setY(0).normalize();
      const right = new T9.Vector3().crossVectors(f, UP).normalize();
      p2.copy(frame.bones.RightHand ?? frame.hero).addScaledVector(right, 0.15 * (1 - raise));
      p2.y += mix(0.2, mix(0.18, 0.55, g), raise);
      p2.addScaledVector(direction, 0.6 * clamp((t - launch + 0.2) / 0.2));
      q2.copy(facing(UP, f.clone().negate())).slerp(
        facing(f).multiply(eulerZXY(-6 * (1 - g), 0, 4 * (1 - g))),
        raise
      );
    } else {
      const dt = t - launch;
      const k = clamp(dt / 0.25);
      const travel = dt < 0.08 ? 0.6 * dt + 2.5 * dt * dt : dt - 0.016;
      p2.copy(source).lerp(
        target,
        t >= cut ? 1 : clamp(105 * travel / Math.max(1e-3, target.distanceTo(source)))
      );
      q2.copy(facing(direction.clone().setY(0).normalize())).multiply(eulerZXY(16 * (1 - 0.7 * k), 0, 0));
      if (t >= cut) {
        const c = Math.min(t, burst) - cut;
        q2.copy(cutQ).multiply(eulerZXY(2.5 * Math.sin(c * 9), 0, 2 * Math.cos(c * 7)));
      }
    }
    let spin = 0;
    if (m.bladeSpin && m.bladeSpin.lengthSq() > 0.02) {
      const radial = m.bladeSpin.clone().applyQuaternion(q2.clone().invert());
      spin = Math.atan2(radial.z, radial.x);
    } else {
      const k = clamp((t - 0.525) / 1.675);
      const integral = 1.675 * (k * k * k - 0.5 * k * k * k * k) + Math.max(0, t - 2.2);
      spin = -(150 * t + 2350 * integral + 625 * Math.max(0, t - launch)) * DEG;
    }
    const dissolve = m.bladeFade?.x ?? Math.max(1 - clamp(t / 0.35), clamp((t - burst) / 0.16));
    const blur = m.bladeFade?.y ?? smooth(0.25, 0.8, g);
    const glow = m.bladeFade?.z ?? (t >= burst ? 3 : 1 + 1.2 * g);
    const age = m.bladeAge?.x ?? t;
    const time = frame.marks.game?.x ?? frame.marks.bladeClock?.x ?? epoch + t;
    return { p: p2, q: q2, r, spin, dissolve, blur, glow, age, time };
  }
  const poses = samples.map(poseFor);
  if (spinRate !== 1 && poses.length) {
    let previous = poses[0].spin;
    for (let i = 1; i < poses.length; i++) {
      const current = poses[i].spin;
      const travel = current - previous;
      poses[i].spin = poses[i - 1].spin + spinRate * Math.atan2(Math.sin(travel), Math.cos(travel));
      previous = current;
    }
  }
  function sample(t) {
    let lo = 0, hi = samples.length - 1;
    if (!poses.length) {
      const state = poseFor(h.at(t));
      state.spin *= spinRate;
      return state;
    }
    while (hi - lo > 1) {
      const mid = lo + hi >>> 1;
      if (samples[mid].t > t) hi = mid;
      else lo = mid;
    }
    const a = poses[lo], b = poses[hi], start = samples[lo].t, stop = samples[hi].t;
    if (t <= start || start === stop) return { ...a };
    if (t >= stop) return { ...b };
    const u = (t - start) / (stop - start);
    const angle2 = b.spin - a.spin;
    return {
      p: a.p.clone().lerp(b.p, u),
      q: a.q.clone().slerp(b.q, u),
      r: mix(a.r, b.r, u),
      spin: a.spin + Math.atan2(Math.sin(angle2), Math.cos(angle2)) * u,
      blur: mix(a.blur, b.blur, u),
      glow: mix(a.glow, b.glow, u),
      dissolve: mix(a.dissolve, b.dissolve, u),
      age: mix(a.age, b.age, u),
      time: mix(a.time, b.time, u)
    };
  }
  const held = sample(full - 1 / 60);
  const flash = { p: pos("FullBurst") ?? held.p, q: held.q, r: 1 };
  const hits = [];
  for (const s of samples) {
    if (s.t < launch || s.t > burst + 0.6) continue;
    for (let i = 0; i < 4; i++) {
      const p2 = s.marks["bite" + i], dir2 = s.marks["biteDir" + i], a = s.marks["biteAge" + i];
      if (!p2 || !dir2 || !a) continue;
      const t = s.t - a.x;
      if (hits.some((hit) => Math.abs(t - hit.t) < 0.04 && hit.p.distanceToSquared(p2) < 1e-4)) continue;
      hits.push({ p: p2.clone(), q: facing(dir2), r: a.y * bladeScale, t });
    }
  }
  if (hits.length < 2) {
    hits.length = 0;
    const scale2 = Math.max(1, radius / 3);
    let last = 0;
    for (const s of samples) {
      const n = s.marks.bladePhase?.z ?? 0;
      if (s.t < launch || s.t >= cut || n <= last) continue;
      last = n;
      const b = sample(s.t);
      hits.push({
        p: b.p.clone().addScaledVector(direction, 0.6 * b.r),
        q: facing(direction.clone().negate()),
        r: b.r / 3,
        t: s.t
      });
    }
    hits.push({ p: target, q: cutQ, r: scale2 * 2, t: cut });
    for (let j = 0; j <= 12; j++) {
      const event = samples.find((s) => s.t >= cut && s.marks.bladePhase?.y >= j + 1);
      const t = event?.t ?? cut + Math.max(1 / 60, j * 0.15);
      const q2 = sample(t).q;
      const a = TAU * ((0.61321 * j + 0.08183) % 1);
      const radial = new T9.Vector3(Math.cos(a), 0, -Math.sin(a)).applyQuaternion(q2);
      const tangent = new T9.Vector3().crossVectors(radial, UP.clone().applyQuaternion(q2));
      const p2 = target.clone().addScaledVector(radial, radius * (0.15 + 0.45 * ((j * 0.44722 + 0.21) % 1)));
      hits.push({ p: p2, q: facing(tangent), r: scale2, t });
    }
  }
  const windBirths = (rate) => {
    const result = [];
    let acc = 0;
    for (let i = 0; i < Math.ceil(launch * 600); i++) {
      acc += wind((i + 0.5) / 600) * rate / 600;
      if (acc >= 1) {
        result.push(i / 600);
        acc -= 1;
      }
    }
    return result;
  };
  const spinPose = (state) => ({
    p: state.p,
    q: state.q.clone().multiply(new T9.Quaternion().setFromAxisAngle(UP, -state.spin)),
    r: state.r
  });
  const gashes = Array.from({ length: 6 }, (_, j) => {
    const i = (j + 3) % 6;
    const random = (axis) => {
      const v = Math.sin(56.953 * (175 + i) + 79.281 * axis) * 12345.678;
      return v - Math.floor(v);
    };
    const a = TAU * (3 / 8 + i / 6 + (random(1) - 0.5) / 15);
    return {
      dx: Math.sin(a),
      dz: Math.cos(a),
      length: radius * Math.min((0.7 + 0.5 * random(2)) * 2.7, 3.4),
      life: 4 + 0.8 * random(3),
      seed: random(4)
    };
  });
  const groundFrame = h.at(Math.max(0, launch - 1 / 60));
  const ground2 = groundFrame.marks.bladeGround?.clone() ?? groundFrame.hero.clone().addScaledVector(UP, 0.04);
  return {
    first,
    full,
    launch,
    cut,
    burst,
    wave,
    groundStart,
    vortexStart,
    convergeStart,
    summon,
    throwing,
    finish,
    flash,
    hits,
    gashes,
    source,
    target,
    direction,
    cutQ,
    radius,
    ground: ground2,
    sample,
    spinPose,
    windBirths
  };
}

// gallery:wash.ts
import * as T10 from "three/webgpu";
import { attribute as attribute7, uniform as uniform6, wgslFn as wgslFn7 } from "three/tsl";
var wash = wgslFn7(`
fn bladeWash(uv:vec2f,brush:vec2f)->vec4f{
  let p=uv*2.-1.;
  let r=length(p);
  let t=brush.x;
  let drift=vec2f(.13,-.21)*t;
  let n=bladeGrain(p*4.6+drift)*.66+bladeGrain(p*12.5-drift)*.34-.5;
  let phase=atan2(p.y,p.x+.00001)*4.+r*13.+t;
  let lobe=.5+.5*cos(phase+n*1.4);
  let d=r*(1.1-.3*lobe)+.045*sin(phase*2.+r*6.+n*3.)-n*.24;
  let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
  let pool=1.-smoothstep(.34,.75,d);
  let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
  let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
  let haze=max(0.,mix(r,d,.27));
  let falloff=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
  let alpha=brush.y*falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n);
  let c=mix(vec3f(.003,.027,.065),vec3f(.005,.18,.23),saturate(.24+.21*lip+.12*vein+.13*n));
  return vec4f(c*alpha,alpha);
}
fn bladeGrain(p:vec2f)->f32{
  let i=floor(p);
  let q=fract(p);
  let f=q*q*(3.-2.*q);
  return mix(mix(bladeTintHash(i),bladeTintHash(i+vec2f(1.,0.)),f.x),
    mix(bladeTintHash(i+vec2f(0.,1.)),bladeTintHash(i+1.),f.x),f.y);
}
fn bladeTintHash(p:vec2f)->f32{
  var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}`);
function washLayer(root, anchor, m) {
  const plane = new T10.PlaneGeometry(2, 2);
  function layer(name, parent) {
    const mat = transparent(name);
    const brush = uniform6(new T10.Vector2());
    mat.fragmentNode = wash(attribute7("uv", "vec2"), brush);
    const mesh = new T10.Mesh(plane, mat);
    mesh.name = mat.name;
    mesh.renderOrder = 2905;
    mesh.layers.set(2);
    parent.add(mesh);
    return { mesh, brush };
  }
  const blade = layer("ChromaWash / rotor", anchor);
  const air = layer("ChromaWash / air", root);
  blade.mesh.rotation.x = Math.PI * 0.5;
  blade.mesh.scale.setScalar(1.58);
  const view = new T10.Vector3();
  return {
    draw(f, s) {
      const t = f.t + 1 / 60;
      const alpha = 0.385 * smooth(0.02, 0.35, t) * (1 - smooth(0, 0.28, t - m.burst));
      blade.mesh.visible = air.mesh.visible = alpha > 1e-3;
      if (!air.mesh.visible) return;
      const age = t < m.launch ? t : t - m.launch;
      blade.brush.value.set(-8 * age, alpha * 0.87);
      const cam = f.camera;
      const depth = -view.copy(s.p).applyMatrix4(cam.matrixWorldInverse).z;
      if (depth <= cam.near) {
        air.mesh.visible = false;
        return;
      }
      const w = s.r * 1.43 * 1.12, h = s.r * 0.4 * 0.99;
      const k = Math.min(
        1,
        depth * 1.16 / (cam.projectionMatrix.elements[5] * Math.max(1e-3, w * 0.62, h))
      );
      cam.getWorldDirection(view);
      air.mesh.position.copy(s.p).addScaledVector(view, 0.08 * h * k);
      air.mesh.quaternion.copy(cam.quaternion);
      air.mesh.scale.set(w * k, h * k, 1);
      air.brush.value.set(-8 * age, 0.5 * alpha * smooth(0.09, 0.48, k));
    },
    dispose() {
      blade.mesh.material.dispose();
      air.mesh.material.dispose();
      plane.dispose();
    }
  };
}

// gallery:particles.ts
import * as T12 from "three/webgpu";

// gallery:universal.ts
import * as T11 from "three/webgpu";
import {
  attribute as attribute8,
  float,
  cameraProjectionMatrix as cameraProjectionMatrix3,
  cameraViewMatrix as cameraViewMatrix2,
  Fn as Fn3,
  uniform as uniform7,
  varyingProperty as varyingProperty3,
  vec4 as vec45,
  wgslFn as wgslFn8
} from "three/tsl";
var project = wgslFn8(`
fn bladeProject(vertex:vec3f,localNormal:vec3f,r0:vec4f,r1:vec4f,r2:vec4f,
  view:mat4x4f,projection:mat4x4f,isQuad:f32)->mat4x4f{
  let centre=vec3f(r0.w,r1.w,r2.w);
  var eye=vec3f(0.);
  var normal=vec3f(0.,0.,1.);
  var world=centre;
  if(isQuad>.5) {
    eye=(view*vec4f(centre,1.)).xyz;
    var shift=vec3f(0.);
    let width=r0.x;
    if(r0.z>0.) {
      let vel=(view*vec4f(r2.xyz,0.)).xyz;
      let along=vel*inverseSqrt(max(1e-10,dot(vel,vel)));
      let tangent=cross(along,eye);
      let side=tangent*inverseSqrt(max(1e-10,dot(tangent,tangent)));
      let extent=width*r0.z+r0.y*length(vel);
      shift=side*width*vertex.y-along*extent*(vertex.x+.5);
    }else if(r0.z<0.){
      let a=r0.y;
      let pos=vec3f(cos(a)*vertex.x+sin(a)*vertex.y,0.,-sin(a)*vertex.x+cos(a)*vertex.y);
      shift=(view*vec4f(pos*width,0.)).xyz;
    }else{
      let cs=cos(r0.y);
      let sn=sin(r0.y);
      let xy=vertex.xy*vec2f(width,r1.x);
      shift=vec3f(cs*xy.x+sn*xy.y,-sn*xy.x+cs*xy.y,0.);
    }
    eye+=shift;
    world+=(transpose(view)*vec4f(shift,0.)).xyz;
  }else{
    world+=vec3f(dot(vertex,r0.xyz),dot(vertex,r1.xyz),dot(vertex,r2.xyz));
    eye=(view*vec4f(world,1.)).xyz;
    let n=vec3f(dot(localNormal,r0.xyz),dot(localNormal,r1.xyz),dot(localNormal,r2.xyz));
    normal=(view*vec4f(n,0.)).xyz;
  }
  return mat4x4f(projection*vec4f(eye,1.),vec4f(eye,world.y),vec4f(normal,0.),vec4f(0.));
}`);
var pixel = wgslFn8(`
fn bladeUniversal(uvRaw:vec2f,tint:vec4f,custom:vec4f,eye:vec4f,nrm:vec4f,t:f32,depth:f32,
  p:mat4x4f,q:mat4x4f,w:mat4x4f,
  tex:texture_2d<f32>,ts:sampler,cloud:texture_2d<f32>,cs:sampler,maskTex:texture_2d<f32>,ms:sampler)->vec4f{
  let facing=dot(normalize(nrm.xyz),normalize(-eye.xyz));
  if((w[3].z==1. && facing>=0.) || (w[3].z==2. && facing<0.)){discard;}
  let uv0=select(uvRaw,uvRaw*.5+vec2f(fract(custom.z*.5),floor(custom.z*.5)*.5),custom.z>=0.);
  var warp=vec2f(0.);
  if(q[2].z>0.){
    let duv=uv0*w[0].xy+t*w[0].zw;
    warp=(vec2f(textureSample(cloud,cs,duv).r,textureSample(cloud,cs,duv.yx+.37).r)-.5)*q[2].z;
  }
  let uvMain=vec2f(uv0.x,uv0.y+uv0.x*q[2].x)*q[0].xy+q[0].zw*t+vec2f(custom.y,0.)+warp;
  // Preserve the narrow white crest and tapered ends on the stretched sparks.
  let v=pow(max(textureSampleBias(tex,ts,uvMain,q[3].x).r,0.),q[2].y);
  var mask=1.;
  if(q[2].w>.5){mask=textureSample(maskTex,ms,uv0+warp*.5).r;}
  let widths=q[1];
  let distance=vec4f(uv0.x,1.-uv0.x,uv0.y,1.-uv0.y);
  let fade=select(vec4f(1.),saturate(distance/max(widths,vec4f(1e-4))),widths>vec4f(1e-4));
  mask*=fade.x*fade.y*fade.z*fade.w;
  let intensity=p[0].w*custom.w;
  var rgb=mix(p[1].xyz,p[0].xyz,smoothstep(p[3].x,p[3].y,v))*intensity*tint.rgb;
  var alpha=saturate(v*p[3].z)*mask*p[3].w;
  if(w[2].x>0.){
    let soft=w[2].x;
    let amount=saturate(custom.x+w[2].z*(1.-tint.a));
    let suv=uv0*w[1].xy+t*w[1].zw+warp;
    var d=textureSample(cloud,cs,suv).r;
    d=mix(d,saturate(uv0.x*.8+d*.2),w[2].y);
    let thr=mix(-soft,1.+soft,amount);
    let keep=smoothstep(thr-soft,thr+soft,d);
    let band=keep*(1.-smoothstep(thr+soft,thr+soft+max(p[2].w,1e-3),d))*step(.002,amount);
    rgb+=p[2].xyz*band*intensity;
    alpha*=keep*mix(tint.a,1.,w[2].z);
  }else{
    alpha*=tint.a;
  }
  if(w[3].x>0.){
    alpha*=mix(1.,pow(saturate(abs(facing)),w[3].x),w[3].y);
  }
  if(w[3].w>0.){alpha*=saturate((depth+eye.z)/w[3].w);}
  alpha=saturate(alpha);
  return vec4f(rgb*alpha,alpha);
}`);
function columns(...data) {
  const result = new T11.Matrix4();
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) result.elements[i * 4 + j] = data[i]?.[j] ?? 0;
  return uniform7(result);
}
function batch(root, bank, geoName, matName, capacity, depth) {
  const s = bank.surfaces[matName];
  const base = bank.meshes[geoName];
  const geometry = new T11.InstancedBufferGeometry();
  for (const [key, value] of Object.entries(base.attributes)) geometry.setAttribute(key, value);
  geometry.setIndex(base.getIndex());
  const buf = new T11.InstancedInterleavedBuffer(new Float32Array(capacity * 20), 20);
  buf.setUsage(T11.DynamicDrawUsage);
  const keys = ["rowA", "rowB", "rowC", "shade", "customData"];
  keys.forEach((name, i) => geometry.setAttribute(name, new T11.InterleavedBufferAttribute(buf, 4, i * 4)));
  geometry.instanceCount = 0;
  const mat = transparent(matName, s.DstBlend === 1);
  const isQuad = uniform7(+(geoName === "Quad"));
  const eye = varyingProperty3("vec4"), normal = varyingProperty3("vec4");
  const clock = uniform7(0);
  mat.vertexNode = Fn3(() => {
    const data2 = project(
      attribute8("position", "vec3"),
      attribute8("normal", "vec3"),
      attribute8("rowA", "vec4"),
      attribute8("rowB", "vec4"),
      attribute8("rowC", "vec4"),
      cameraViewMatrix2,
      cameraProjectionMatrix3,
      isQuad
    ).toVar();
    eye.assign(data2.mul(vec45(0, 1, 0, 0)));
    normal.assign(data2.mul(vec45(0, 0, 1, 0)));
    return data2.mul(vec45(1, 0, 0, 0));
  })();
  const scroll = (st, off) => [st?.[0] ?? 1, st?.[1] ?? 1, off[0], off[1]];
  const p2 = columns(
    [...s.Color.slice(0, 3), s.Intensity],
    s.ColorDark,
    [...s.EdgeColor.slice(0, 3), s.EdgeWidth],
    [s.RampLow, s.RampHigh, s.AlphaBoost, s.Alpha * s.Color[3]]
  );
  const q2 = columns(
    scroll(s.MainTexST, s.MainScroll),
    [s.FadeU[0], s.FadeU[1], s.FadeV[0], s.FadeV[1]],
    [s.MainSkew, s.MainPower, s.UseDistort * s.Distort, +!!s.MaskTex],
    [s.MainTex === "Spark" ? -1.55 : 0]
  );
  const w = columns(
    scroll(s.DistortTexST, s.DistortScroll),
    scroll(s.DissolveTexST, s.DissolveScroll),
    [s.UseDissolve * s.DissolveSoft, s.DissolveDir, s.DissolveByAlpha],
    [s.UseFresnel * s.FresnelPower, s.FresnelAlpha, s.Cull, s.UseSoft * s.SoftDistance]
  );
  mat.fragmentNode = bladeLight(
    pixel(
      attribute8("uv", "vec2"),
      attribute8("shade", "vec4"),
      attribute8("customData", "vec4"),
      eye,
      normal,
      clock,
      s.UseSoft && depth ? depth : float(1e5),
      p2,
      q2,
      w,
      ...bindings(bank.maps[s.MainTex]),
      ...bindings(bank.maps.NoiseCloud),
      ...bindings(bank.maps.GlowSoft)
    )
  );
  const mesh = new T11.Mesh(geometry, mat);
  mesh.name = "Blade | " + geoName + " " + matName;
  mesh.frustumCulled = false;
  mesh.renderOrder = s.Queue;
  root.add(mesh);
  const data = buf.array;
  let count = 0;
  function begin() {
    count = 0;
  }
  function instance() {
    if (count >= capacity) throw Error("Blade instance buffer overrun at " + mesh.name);
    return count++ * 20;
  }
  function end(t) {
    mesh.visible = count > 0;
    if (!mesh.visible) return;
    clock.value = t;
    geometry.instanceCount = count;
    buf.clearUpdateRanges();
    buf.addUpdateRange(0, count * 20);
    buf.needsUpdate = true;
  }
  return {
    data,
    begin,
    instance,
    end,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      mat.dispose();
    }
  };
}

// gallery:particles.ts
function curve(keys, u) {
  if (keys.length === 0) return 0;
  let i = 4;
  while (i < keys.length && u > keys[i]) i += 4;
  if (i >= keys.length) return keys[i - 3];
  const dt = keys[i] - keys[i - 4], t = clamp((u - keys[i - 4]) / dt), s = 1 - t;
  return keys[i - 3] * s * s * (1 + 2 * t) + keys[i + 1] * t * t * (1 + 2 * s) + dt * (t * s * s * keys[i - 1] - t * t * s * keys[i + 2]);
}
function grad(keys, u) {
  let i = 2;
  while (i < keys.length && u > keys[i]) i += 2;
  if (i >= keys.length) return keys[i - 1];
  return mix(keys[i - 1], keys[i + 1], clamp((u - keys[i - 2]) / (keys[i] - keys[i - 2])));
}
var tone = {
  WindRing: 0.48,
  RimBowl: 0.86,
  Torn: 0.49,
  Swirl: 0.62,
  Shed: 0.31,
  Whirl: 0.115,
  WhirlInner: 0.096,
  Glow: 0.32,
  Cuts: 0.78,
  CutsWide: 0.83,
  WaveHard: 0.054,
  WaveRing: 0.05,
  WaveInner: 0.11,
  WaveSoft: 0.087,
  Wall: 0.038,
  Line: 0.16,
  LineB: 0.14,
  Star: 0.14,
  Core: 0.094,
  Arcs: 0.22,
  Shell: 0.065,
  ShellOuter: 0.046,
  Flash: 0.44,
  Flare: 0.19,
  Rays: 0.52,
  Shards: 0.54,
  GroundRing: 0.42,
  Needles: 0.53
};
var toned = /* @__PURE__ */ new Set(["Vortex", "Throw", "FlyTrail", "Slash", "FullBurst", "FinalSlash", "FinalBurst"]);
var identity = new T12.Quaternion();
var p = new T12.Vector3();
var velocity = new T12.Vector3();
var angle = new T12.Vector3();
var q = new T12.Quaternion();
var euler = new T12.Euler();
var matrix = new T12.Matrix4();
var scale = new T12.Vector3();
var local = (a, pose) => a.setZ(-a.z).multiplyScalar(pose.r).applyQuaternion(pose.q);
function writeMesh(b, i, pos, orientation, s) {
  const m = matrix.compose(pos, orientation, s).elements;
  const d = b.data;
  for (let j = 0; j < 3; j++) {
    d[i + j * 4] = m[j];
    d[i + j * 4 + 1] = m[j + 4];
    d[i + j * 4 + 2] = m[j + 8];
    d[i + j * 4 + 3] = m[j + 12];
  }
}
function writeTint(b, i, c, alpha, custom, u, tile, k) {
  const d = b.data;
  d[i + 12] = c.x;
  d[i + 13] = c.y;
  d[i + 14] = c.z;
  d[i + 15] = alpha;
  d[i + 16] = custom;
  d[i + 17] = u;
  d[i + 18] = tile;
  d[i + 19] = k;
}
function randomSource(value = 395201, advance) {
  return () => {
    advance?.();
    value = Math.imul(value, 1664525) + 1013904223 >>> 0;
    return value / 4294967296;
  };
}
function makeParticle(cfg, unit, birth, random, m) {
  const choose = (range) => mix(range[0], range[1], random());
  const direction = TAU * random();
  const { radius, thickness, colour } = cfg;
  const offset = new T12.Vector3(), velocity2 = new T12.Vector3();
  const speed = choose(cfg.speed);
  let distance = 0;
  switch (cfg.shape) {
    case 0: {
      const y = random() * 2 - 1, r = Math.sqrt(1 - y * y);
      velocity2.set(Math.cos(direction) * r, y, Math.sin(direction) * r);
      offset.copy(velocity2).multiplyScalar(radius * Math.cbrt(mix((1 - thickness) ** 3, 1, random())));
      break;
    }
    case 4: {
      const k = Math.sqrt(random()), a = k * cfg.angle * DEG;
      offset.set(Math.cos(direction) * radius * k, Math.sin(direction) * radius * k, 0);
      velocity2.set(Math.cos(direction) * Math.sin(a), Math.sin(direction) * Math.sin(a), Math.cos(a));
      break;
    }
    case 5:
      offset.set(
        (random() - 0.5) * cfg.box[0] + cfg.offset[0],
        (random() - 0.5) * cfg.box[1] + cfg.offset[1],
        (random() - 0.5) * cfg.box[2] + cfg.offset[2]
      );
      break;
    case 10:
      distance = radius * Math.sqrt(mix((1 - thickness) ** 2, 1, random()));
      velocity2.set(Math.cos(direction), Math.sin(direction), 0);
      offset.copy(velocity2).multiplyScalar(distance);
      break;
  }
  velocity2.multiplyScalar(speed);
  const rotation = new T12.Vector3().fromArray(cfg.rotation.map(choose));
  const spin = cfg.spin ? new T12.Vector3().fromArray(cfg.spin.map(choose)) : new T12.Vector3();
  const c = new T12.Vector3().fromArray(colour).lerp(new T12.Vector3().fromArray(colour, 3), random());
  return {
    birth,
    life: choose(cfg.life),
    size: choose(cfg.size),
    colour: c,
    offset,
    velocity: velocity2,
    rotation,
    spin,
    direction,
    distance,
    speed,
    seed: random() * TAU,
    tile: cfg.tiles === 1 ? -1 : Math.floor(random() * cfg.tiles * cfg.tiles),
    pose: unit.name === "FlyTrail" && cfg.world ? m.sample(birth) : void 0
  };
}
function withSeed(item, seed, cfg) {
  item.life = seed.life;
  item.size = seed.size;
  item.offset.fromArray(seed.position);
  if (seed.rotation) {
    if (seed.spin) item.spin.fromArray(seed.spin).multiplyScalar(DEG);
    item.rotation.fromArray(seed.rotation).multiplyScalar(DEG).addScaledVector(item.spin, -seed.age);
  }
  if (seed.velocity) {
    item.advanced = seed.age;
    item.velocity.fromArray(seed.velocity);
    item.speed = item.velocity.length();
  }
  if (cfg.world && item.pose) {
    item.pose = { p: item.offset.clone().multiply(new T12.Vector3(1, 1, -1)), q: identity, r: item.pose.r };
    item.offset.set(0, 0, 0);
  }
  return item;
}
function makeSystem(unit, cfg, m, random, seeds2) {
  const list = [];
  const haze = unit.name === "FinalSlash" && cfg.name === "Dust";
  if (haze) random = randomSource(72480);
  if (unit.name === "FinalSlash" && cfg.name === "Shards") random = randomSource(360185, random);
  const start = unit.start + cfg.delay;
  const spawn = (t) => list.push(makeParticle(cfg, unit, t, random, m));
  if (seeds2) {
    for (const seed of seeds2) list.push(withSeed(makeParticle(cfg, unit, seed.birth, random, m), seed, cfg));
  } else if (unit.name === "ChargeWind") {
    for (const t of m.windBirths(cfg.rate)) spawn(t);
  } else if (cfg.rate > 0) {
    const begin = start - (cfg.prewarm ? cfg.duration : 0);
    for (let i = 1; begin + i / cfg.rate <= unit.stop + 1e-5; i++) spawn(begin + i / cfg.rate);
  }
  if (!seeds2) for (const [delay, n] of cfg.bursts) for (let j = 0; j < n; j++) spawn(start + delay - 1 / 60);
  if (unit.name === "FinalSlash" && cfg.name === "Star") for (const item of list) item.rotation.z = 3.1 * DEG;
  let factor = toned.has(unit.name) ? tone[cfg.name] ?? 1 : 1;
  if (unit.name === "Summon" && cfg.name === "Core") factor = 1.28;
  if (unit.name === "FinalSlash" || unit.name === "FinalBurst") factor *= 0.87;
  const at = new T12.Vector3().fromArray(cfg.p);
  const orient = new T12.Quaternion().fromArray(cfg.q);
  const key = cfg.mesh + "/" + cfg.material;
  return { unit, cfg, list, at, orient, key, factor, opacity: haze ? 1.28 : 1 };
}
function simulate(s, b, pose, t) {
  const { cfg: c, unit, orient, at, factor } = s;
  if (t < unit.start || t >= unit.stop + unit.fade) return;
  for (const item of s.list) {
    const dt = t - item.birth, life = dt / item.life;
    if (life < 0 || life >= 1) continue;
    const other = item.pose ?? pose;
    if (item.pose && c.mode === 4) {
      other.q = pose.q;
      other.r = pose.r;
    }
    const alpha = grad(c.alpha, life) * s.opacity;
    if (alpha < 1e-4 && c.material !== "Dust") continue;
    const drag = c.drag * Math.PI * 0.25 * item.size * item.size * item.speed;
    const elapsed = dt - (item.advanced ?? 0);
    let path = elapsed, ratio = 1;
    if (drag > 1e-7 && elapsed > 0) {
      const count = Math.floor(elapsed * 60 + 1e-5);
      path = 0;
      for (let j = 0; j < count; j++) {
        ratio *= Math.max(0, 1 - drag * ratio / 60);
        path += ratio / 60;
      }
      const tail = elapsed - count / 60;
      ratio *= Math.max(0, 1 - tail * drag * ratio);
      path += ratio * tail;
    }
    p.copy(item.offset).addScaledVector(item.velocity, path);
    velocity.copy(item.velocity).multiplyScalar(ratio);
    if (c.velocity) {
      const v2 = c.velocity, theta = item.direction + v2[3] * dt;
      const radius = item.distance + v2[4] * dt;
      const x = Math.cos(theta), y = Math.sin(theta);
      p.set(x * radius + v2[0] * dt, y * radius + v2[1] * dt, v2[2] * dt);
      velocity.set(x * v2[4] - y * radius * v2[3] + v2[0], y * v2[4] + x * radius * v2[3] + v2[1], v2[2]);
    }
    if (c.noise) {
      const f = dt * (2 + c.noise[1]) * 3, r = item.seed, a = c.noise[0] * 0.23;
      p.x += a * (Math.sin(f + r) - Math.sin(r));
      p.y += a * (Math.cos(f * 1.2 + r) - Math.cos(r));
      p.z += a * (Math.sin(f * 0.7 - r) + Math.sin(r));
    }
    p.applyQuaternion(orient).add(at);
    worldPoint(other, p);
    local(velocity.applyQuaternion(orient), other);
    p.y -= c.gravity * 4.905 * dt * dt;
    velocity.y -= c.gravity * 9.81 * dt;
    const u = c.scale ? curve(c.scale[0], life) : 1;
    const v = c.scale && c.scale.length > 1 ? curve(c.scale[1], life) : u;
    const w = c.scale && c.scale.length > 1 ? curve(c.scale[2], life) : u;
    scale.set(item.size * u, (c.sizeYZ?.[0] ?? item.size) * v, -(c.sizeYZ?.[1] ?? item.size) * w).multiplyScalar(other.r);
    angle.copy(item.rotation).addScaledVector(item.spin, dt);
    const i = b.instance();
    if (c.mode === 4) {
      q.setFromEuler(euler.set(angle.x, angle.y, angle.z, "YXZ")).premultiply(orient);
      q.set(-q.x, -q.y, q.z, q.w).premultiply(other.q);
      writeMesh(b, i, p, q, scale);
    } else if (c.mode === 2) {
      const d = b.data;
      d[i] = scale.x;
      d[i + 1] = angle.z;
      d[i + 2] = -1;
      d[i + 3] = p.x;
      d[i + 4] = scale.y;
      d[i + 7] = p.y;
      d[i + 11] = p.z;
    } else {
      const d = b.data;
      d[i] = scale.x;
      d[i + 1] = c.mode === 1 ? c.stretch : angle.z;
      d[i + 2] = c.mode === 1 ? c.length : 0;
      d[i + 3] = p.x;
      d[i + 4] = scale.y;
      d[i + 7] = p.y;
      d[i + 8] = velocity.x;
      d[i + 9] = velocity.y;
      d[i + 10] = velocity.z;
      d[i + 11] = p.z;
    }
    const dissolve = c.custom ? curve(c.custom[0], life) : 0;
    const offset = c.custom ? curve(c.custom[1], life) : 0;
    writeTint(b, i, item.colour, alpha, dissolve, offset, item.tile, factor);
  }
}
function particles(root, bank, m, depth) {
  const random = randomSource();
  const systems = [];
  const capacity = /* @__PURE__ */ new Map();
  function add(name, start, stop, fade, fixed) {
    const unit = { name, start, stop, fade, fixed };
    for (const cfg of bank.emitters[name]) {
      const s = makeSystem(unit, cfg, m, random, bank.starts[name + ":" + cfg.name]);
      if (name === "Hit_Debris" && cfg.name.startsWith("Glow")) {
        for (const item of s.list) item.colour.set(0.734, 0.965, 1);
      }
      if (name === "Scar_Spark") {
        for (const item of s.list) item.colour.set(0.289, 0.378, 0.468);
      }
      systems.push(s);
      const max = cfg.rate > 0 ? Math.ceil(cfg.rate * cfg.life[1]) + 3 : s.list.length;
      capacity.set(s.key, (capacity.get(s.key) ?? 0) + max);
    }
  }
  add("Summon", 0, 1.2, 0, m.summon);
  add("Blade", 0.175, m.burst + 0.08, 0);
  add("ChargeWind", 0, m.launch, 0.8);
  add("Vortex", m.vortexStart, m.burst, 0.6);
  add("GroundArc", m.groundStart, m.launch, 0.5);
  add("FullBurst", m.full, m.full + 1.4, 0, m.flash);
  add("Throw", m.launch, m.launch + 1.2, 0, m.throwing);
  add("FlyTrail", m.launch, m.cut, 0.5);
  add("Slash", m.cut, m.burst, 0.45);
  for (const hit of m.hits) add("HitSpark", hit.t, hit.t + 0.7, 0, hit);
  add("FinalBurst", m.burst, m.burst + 2.4, 0, m.finish);
  add("FinalSlash", m.burst, m.burst + 2, 0, m.wave);
  for (const hit of bank.contacts) {
    if (hit.kind === "Strike") continue;
    const p2 = new T12.Vector3().fromArray(hit.p);
    const q2 = facing(new T12.Vector3().fromArray(hit.n));
    const crush = hit.kind === "Break_Stone", giant = hit.kind === "GiantCut";
    const r = crush ? T12.MathUtils.clamp(hit.size * 0.22, 0.8, 5) : giant ? T12.MathUtils.clamp(hit.size * 0.26, 1.5, 4) : T12.MathUtils.clamp(hit.size * 0.3, 0.6, 2.6);
    add(crush ? "Break_Stone" : "Hit_Debris", hit.t, hit.t + 2.01, 0, { p: p2, q: q2, r });
  }
  const { dx, dz } = m.gashes[0];
  const scarPoint = m.target.clone().setY(0.08).addScaledVector(new T12.Vector3(dx, 0, -dz), 4 * m.radius);
  const tangent = new T12.Vector3(dz, 1.2, dx).normalize();
  add("Scar_Spark", m.burst, m.burst + 0.61, 0, { p: scarPoint, q: facing(tangent), r: 4 });
  const banks = /* @__PURE__ */ new Map();
  for (const [key, n] of capacity) {
    const [geo, mat] = key.split("/");
    banks.set(key, batch(root, bank, geo, mat, n, depth));
  }
  const body = batch(root, bank, "ShurikenDisc", "SmearBody", 1);
  const edge = batch(root, bank, "ShurikenDisc", "SmearEdge", 1);
  const all = [...banks.values(), body, edge];
  const emitters = systems.map((system) => ({ system, batch: banks.get(system.key) }));
  const white = new T12.Vector3(1, 1, 1);
  function smear(b, spin, h, r, alpha) {
    if (alpha <= 5e-3) return;
    const i = b.instance();
    worldPoint(spin, p.set(0, h, 0));
    writeMesh(b, i, p, spin.q, scale.set(1, 1, -1).multiplyScalar(r * spin.r));
    writeTint(b, i, white, alpha, 0, 0, -1, 1);
  }
  const wind2 = { p: m.first.hero, q: identity, r: 1 };
  const ground2 = { p: m.ground, q: identity, r: 1 };
  return {
    draw(f, current) {
      for (const b of all) b.begin();
      wind2.p = f.t < m.launch ? f.hero : m.first.hero;
      ground2.p = f.marks.bladeGround ?? m.ground;
      for (const x of emitters) {
        const { unit } = x.system;
        const pose = unit.fixed ?? (unit.name === "ChargeWind" ? wind2 : unit.name === "GroundArc" ? ground2 : current);
        simulate(x.system, x.batch, pose, f.t);
      }
      const spin = m.spinPose(current);
      const w = current.blur * (1 - current.dissolve);
      smear(body, spin, 0.012, 1.02, 0.85 * 0.62 * w);
      smear(edge, spin, 0.02, 1.03, 0.37 * w);
      for (const b of all) b.end(current.time);
    },
    dispose() {
      for (const b of all) b.dispose();
    }
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "bladeScale",
    label: "Blade radius",
    min: 0.65,
    max: 1.45,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "tipBend",
    label: "Extra tip bend",
    min: -40,
    max: 45,
    step: 1,
    value: 0,
    unit: "°",
    previewAt: 0.55
  },
  {
    id: "spinRate",
    label: "Spin speed",
    min: 0.1,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "edgeGlow",
    label: "Edge glow",
    min: 0,
    max: 2.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "sweepLength",
    label: "Afterimage length",
    min: 0,
    max: 1.6,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.05
  },
  {
    id: "vortexLift",
    label: "Wind ribbon height",
    min: 0.1,
    max: 2.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "moteDensity",
    label: "Mote density",
    min: 0,
    max: 2.5,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 2.1
  },
  {
    id: "slashReach",
    label: "Final slash reach",
    min: 0.4,
    max: 1.6,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 5.08
  },
  {
    id: "pressure",
    label: "Impact distortion",
    min: 0,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.875
  },
  ...castControls
];
async function create(h) {
  const bank = await load();
  const m = motion(h);
  const root = new T13.Group(), anchor = new T13.Group(), spin = new T13.Group(), wave = new T13.Group();
  root.name = "SkillShuriken";
  anchor.name = "ShurikenAnchor";
  spin.name = "Spin";
  wave.name = "FinalSlash";
  root.add(anchor, wave);
  anchor.add(spin);
  applyFrame(wave, m.wave.p, m.wave.q, m.wave.r);
  const bend = 0.125 + T13.MathUtils.clamp(h.params.tipBend ?? 0, -40, 45) * DEG;
  const glow = T13.MathUtils.clamp(h.params.edgeGlow ?? 1, 0, 2.5);
  const sweep = T13.MathUtils.clamp(h.params.sweepLength ?? 1, 0, 1.6);
  const lift = T13.MathUtils.clamp(h.params.vortexLift ?? 1, 0.1, 2.5);
  const density = T13.MathUtils.clamp(h.params.moteDensity ?? 1, 0, 2.5);
  const model = metal(spin, bank, bend, glow);
  const flow = gale(spin, anchor, wave, bank, bend, sweep, lift);
  const depth = depthTexture();
  const emitters = particles(root, bank, m, depth.distance);
  const dots = motes(root, bank, m, density);
  const pulses = strikes(bank, m);
  const dust = impacts(root, bank, m, pulses, depth.distance);
  const feeling = feedback(root, m, h, pulses, depth.distance);
  const dye = washLayer(root, anchor, m);
  const bed = ground(root, bank, m);
  h.root.add(root);
  return {
    draw(f) {
      const key = h.at(f.t).t;
      if (key !== f.t && Math.abs(f.t - key) < 1e-6) f = { ...f, t: key };
      const t = f.t;
      const state = m.sample(t);
      const age = t - m.burst;
      applyFrame(anchor, state.p, state.q, state.r);
      spin.rotation.y = state.spin;
      anchor.visible = t >= 0 && age < 0.2;
      wave.visible = age >= 0 && age < 0.86;
      model.draw(state.time, state.dissolve, state.glow);
      flow.draw(
        state.age,
        state.blur * (1 - state.dissolve),
        t - m.launch,
        t < m.burst ? Math.max(0, t - m.cut) : 0,
        age
      );
      emitters.draw(f, state);
      dots.draw(t, state);
      dust.draw(f);
      feeling.draw(f, state);
      dye.draw(f, state);
      bed.draw(t, state.time);
    },
    dispose() {
      root.removeFromParent();
      model.dispose();
      flow.dispose();
      emitters.dispose();
      dots.dispose();
      dust.dispose();
      feeling.dispose();
      dye.dispose();
      bed.dispose();
      depth.dispose();
      bank.dispose();
      root.clear();
    }
  };
}
export {
  create,
  parameters
};
