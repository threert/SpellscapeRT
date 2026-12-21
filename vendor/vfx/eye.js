// ThreeRT VFX · Crimson Tempest · https://vfx.threert.dev/crimson-tempest
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:index.ts
import { fetchAsset as fetch, PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "eye/" + name;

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
import * as T5 from "three/webgpu";
import {
  cameraFar as cameraFar2,
  cameraNear,
  cameraPosition as cameraPosition4,
  perspectiveDepthToViewZ,
  positionView,
  positionWorld as positionWorld2,
  screenCoordinate,
  texture3D,
  uniform as uniform4,
  viewportDepthTexture,
  wgslFn as wgslFn4
} from "three/tsl";

// gallery:flow.ts
import * as T from "three/webgpu";

// gallery:constants.ts
var FALL = 1.68;
var FIRST = FALL + 0.34;
var INTERVAL = 0.39;
var END = 9.1;
var HZ = 45;
var GRID = [120, 96, 120];
var maxStep = Math.floor(END * HZ);
var times = new Float32Array(maxStep + 1);
for (let i = 1; i <= maxStep; i++) times[i] = times[i - 1] + Math.fround(1 / HZ);
function stepAt(t) {
  let i = Math.min(maxStep, Math.max(0, Math.floor(t * HZ)));
  const threshold = Math.fround(t + 1e-5);
  while (i > 0 && times[i] > threshold) i--;
  while (i < maxStep && times[i + 1] <= threshold) i++;
  return i;
}
function timeline(h) {
  const clock = h.samples.map((s) => s.marks.eyeTime?.x ?? s.t);
  function when(t) {
    const i = clock.findIndex((v) => v >= t);
    if (i <= 0 || clock[i] - t > 0.05) return { t, step: Math.ceil(t * HZ), dt: 1 / 60 };
    return { t: clock[i], step: stepAt(clock[i - 1]) + 1, dt: clock[i] - clock[i - 1] };
  }
  let next = Math.fround(FIRST);
  const hits = Array.from({ length: 14 }, (_, i) => {
    const event = when(next);
    next = Math.fround(next + Math.fround(INTERVAL));
    const phase = Math.fround(i * Math.fround(2.41));
    return {
      ...event,
      i,
      x: 2.65 * Math.cos(phase),
      y: 2.4 + Math.fround(i * Math.fround(3.86)) % 12.5,
      z: 2.65 * Math.sin(phase)
    };
  });
  const art = {
    funnelRadius: h.params.funnelRadius ?? 1,
    windSpeed: h.params.windSpeed ?? 1,
    cloudDensity: h.params.cloudDensity ?? 1,
    coreHeat: h.params.coreHeat ?? 1,
    cinderSize: h.params.cinderSize ?? 1,
    scarRadius: h.params.scarRadius ?? 1,
    airDistortion: h.params.airDistortion ?? 1
  };
  return { hits, land: when(FALL), art };
}
var common = (
  /* wgsl */
  `
fn sq(x:f32) -> f32 { return x*x; }
fn axis(y:f32,t:f32) -> vec2f {
  let u=saturate(y/30.);
  return vec2f(-3.05*u*u+1.13*u*sin(y*.31+2.1*t), u*(1.63*cos(t*1.9-y*.216)-.96));
}
fn windClock(t:f32) -> f32 {
  let x=max(0.,t-1.81);
  return t+.4*x*x/(x+.35);
}
fn dropPath(y:f32) -> vec2f {
  let u=saturate(y/25.);
  return vec2f(-3.14,-1.29)*u*u + vec2f(.98*sin(.386*y+.97),.87*sin(.394*y+.66))*smoothstep(1.,10.,y);
}
`
);

// gallery:flow.ts
var kernels = (
  /* wgsl */
  `
${common}
const dims = vec3i(${GRID.join(",")});
const cell = .5;
const X = vec3i(1,0,0);
const Y = vec3i(0,1,0);
const Z = vec3i(0,0,1);

struct FlowFrame {
  hit: vec4f, // time, local hit position
  art: vec4f, // funnel radius, wind speed, padding
}
@group(0) @binding(0) var<uniform> flowFrame: FlowFrame;
@group(0) @binding(1) var previous: texture_3d<f32>;
@group(0) @binding(2) var cloud: texture_3d<f32>; // mass, heat
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var clampSampler: sampler;
@group(0) @binding(5) var repeatSampler: sampler;
@group(0) @binding(6) var next: texture_storage_3d<rgba16float, write>;
@group(0) @binding(7) var<storage,read_write> hot: array<f32>;
@group(0) @binding(8) var<storage,read_write> divergence: array<f32>;
@group(0) @binding(9) var<storage,read> pressure: array<f32>;
@group(0) @binding(10) var<storage,read_write> outPressure: array<f32>;
@group(0) @binding(11) var outCloud: texture_storage_3d<rgba16float,write>;
@group(0) @binding(12) var<storage,read_write> checkpoint: array<u32>;

fn linear(i:vec3i) -> i32 {
  return (i.z*dims.y+i.y)*dims.x+i.x;
}
fn bound(i:vec3i) -> vec3i { return clamp(i,vec3i(0),dims-1); }
fn velAt(i:vec3i) -> vec3f { return textureLoad(previous,bound(i),0).xyz; }
fn press(i:vec3i) -> f32 { return pressure[linear(bound(i))]; }

@compute @workgroup_size(8,4,8)
fn seed(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  textureStore(next,i,vec4f(0));
  textureStore(outCloud,i,vec4f(0));
  outPressure[linear(i)]=0.;
}

@compute @workgroup_size(8,4,8)
fn transport(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  let clock=flowFrame.hit;
  let t=clock.x;
  let dt=1./${HZ}.;
  let uv=(vec3f(i)+.5)/vec3f(dims);
  let p=vec3f(-30.,-4.6,-30.)+(vec3f(i)+.5)*cell;
  let back=uv-dt*textureLoad(previous,i,0).xyz/(vec3f(dims)*cell);
  let flow=textureSampleLevel(previous,clampSampler,back,0.);
  var heat=textureSampleLevel(cloud,clampSampler,back,0.).g;
  var vel=flow.xyz;
  var den=flow.w;
  let nc=p*.044-vec3f(.021,.164,-.013)*t;
  let curl=vec3f(textureSampleLevel(grain,repeatSampler,nc,0.).rg,textureSampleLevel(grain,repeatSampler,nc.yzx+.35,0.).r)-.5;
  let y=p.y;
  let age=t-1.68;
  let x=max(0.,t-1.81);
  let wind=windClock(t)*flowFrame.art.y;
  let speed=(1.4-.4*sq(.35/(x+.35)))*flowFrame.art.y;
  let q=p.xz-axis(y,t);
  let r=length(q);
  let radial=q/max(.05,r);
  let tanV=vec2f(-radial.y,radial.x);
  let up=saturate(y/30.);
  let sky=smoothstep(18.,30.,y);
  let spin=smoothstep(.13,.55,age)*(1.-smoothstep(5.35,6.45,age));
  let foot=exp2(-sq(y*.32));
  let funnel=spin*smoothstep(y-4.,y+2.,(age-.12)*43.)*(1.-smoothstep(27.,34.,y));
  let surge=smoothstep(-.044,.015,age)*exp(-max(age,0.)*4.6);
  let rad=(1.68+up*3.52+sky*3.9+foot*2.04)*flowFrame.art.x;
  let phi=atan2(q.y,q.x);
  let spiral=phi+y*.64-.26*max(y-13.,0.)-wind*6.72;
  let lobe=.5+.5*sin(spiral*2.+1.85*curl.r+1.15*sin(y*.85-t*4.3));
  let collar=exp2(-sq((r-rad*(.83+.25*lobe))/(rad*.44)));
  let turn=speed*mix(6.4,1.38,sky)*min(r,3.8+sky*7.8);
  let wave=sin(2.*phi+.21*r-1.57*wind);
  let shelf=exp2(-sq((y-25.-.153*r-3.8*curl.y-1.33*wave)*.37));
  let anvil=exp2(-sq((y-34.3-.058*r-4.7*curl.x)*.278));
  let cloudSrc=(shelf+.77*anvil)*smoothstep(.05,.94,t)*smoothstep(1.,4.8,r)*(1.-smoothstep(19.,28.,r));
  let reach=1.-smoothstep(rad*1.09,rad*2.65,r);
  var g=tanV*turn*(max(sky*smoothstep(0.,.7,t),spin)*(.43+.57*reach))
        +radial*(foot*(surge*37.-spin*min(13.,r*2.1))+sky*3.-2.8*reach*spin);
  var rise=spin*reach*(9.7+2.7*lobe)*(1.-sky)+foot*surge*4.8;
  let roll=exp2(-sq((r-14.)*.091)-sq((y-28.)*.137))*smoothstep(.1,.85,t);
  g+=radial*(y-28.)*roll*2.7;
  rise+=(14.-r)*roll*1.46;
  vel=mix(vel,vec3f(g.x,rise,g.y),1.-exp(-dt*10.5))+curl*dt*45.;
  let tip=25.*(1.-saturate((t-1.14)/.54));
  let bolt=smoothstep(1.05,1.18,t)*smoothstep(tip-1.,tip+.6,y)*(1.-smoothstep(.1,.56,age))*exp2(-sq(r/(.97+up*.68)));
  let mist=funnel*collar*(.36+.93*lobe)*(.71+curl.g*1.75);
  let base=foot*(surge*exp2(-r*r*.019)+spin*exp2(-sq((r-5.1)*.31))*.46);
  den=den*exp(-dt*1.63)+dt*max(0.,cloudSrc*(2.04+3.7*curl.x)+mist*3.24+base*4.1+bolt*5.7);
  heat=heat*exp(-dt*4.7)+dt*max(0.,bolt*19.+mist*(.45+6.5*sq(sq(lobe)))*saturate(1.-sky*.5)+base*3.1+cloudSrc*exp2(-r*.28)*3.5);
  if(clock.z>0.) {
    let delta=(p-clock.yzw)/1.96;
    let wake=exp2(-dot(delta,delta)*2.1);
    vel+=wake*vec3f(6.*tanV.x,7.5,6.*tanV.y);
    den+=.45*wake;
    heat+=1.42*wake;
  }
  if(age>5.35) {
    vel+=dt*vec3f(radial.x*14.,6.,radial.y*14.);
    den*=exp(-dt*1.15);
  }
  let edge=min(uv,1.-uv);
  let edgeMask=saturate(min(edge.x,min(edge.y,edge.z))*31.);
  textureStore(next,i,vec4f(clamp(vel,vec3f(-45.),vec3f(45.)),clamp(den,0.,3.))*edgeMask);
  hot[linear(i)]=clamp(heat,0.,3.)*edgeMask;
}

@compute @workgroup_size(8,4,8)
fn diverge(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  divergence[linear(i)]=quantizeToF16(.5*(velAt(i+X).x-velAt(i-X).x+velAt(i+Y).y-velAt(i-Y).y+velAt(i+Z).z-velAt(i-Z).z));
}

@compute @workgroup_size(8,4,8)
fn jacobi(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  let k=linear(i);
  outPressure[k]=quantizeToF16((press(i-X)+press(i+X)+press(i-Y)+press(i+Y)+press(i-Z)+press(i+Z)-divergence[k])/6.);
}

@compute @workgroup_size(8,4,8)
fn project(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  let grad=.5*vec3f(press(i+X)-press(i-X),press(i+Y)-press(i-Y),press(i+Z)-press(i-Z));
  let a=textureLoad(previous,i,0);
  textureStore(next,i,vec4f(a.xyz-grad*.69,a.w));
  textureStore(outCloud,i,vec4f(a.w,hot[linear(i)],0.,0.));
}

// Timeline checkpoints only store the six half-precision simulation fields.
// A restored step resumes advection and pressure projection on the same grid.
@compute @workgroup_size(8,4,8)
fn save(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  let k=linear(i);
  let v=textureLoad(previous,i,0);
  checkpoint[3*k]=pack2x16float(v.xy);
  checkpoint[3*k+1]=pack2x16float(v.zw);
  checkpoint[3*k+2]=pack2x16float(vec2f(textureLoad(cloud,i,0).g,pressure[k]));
}
@compute @workgroup_size(8,4,8)
fn restore(@builtin(global_invocation_id) idx:vec3u) {
  let i=vec3i(idx);
  let k=linear(i);
  let v=vec4f(unpack2x16float(checkpoint[3*k]),unpack2x16float(checkpoint[3*k+1]));
  let hp=unpack2x16float(checkpoint[3*k+2]);
  textureStore(next,i,v);
  textureStore(outCloud,i,vec4f(v.w,hp.x,0.,0.));
  outPressure[k]=hp.y;
}
`
);
var cells = GRID[0] * GRID[1] * GRID[2];
var period = HZ;
function volume(name) {
  const t = new T.Storage3DTexture(...GRID);
  t.name = "Vesper " + name;
  t.type = T.HalfFloatType;
  t.generateMipmaps = false;
  return t;
}
async function createFlow(renderer, grain, timing) {
  const backend = renderer.backend;
  const device = backend.device;
  const shader = device.createShaderModule({ label: "VesperFlow", code: kernels });
  const cloud = volume("mass and heat");
  const flow = volume("velocity and mass");
  const scratch = volume("transport");
  function view(t) {
    renderer.initTexture(t);
    return backend.get(t).texture.createView();
  }
  const current = view(flow), advected = view(scratch), mass = view(cloud), noise = view(grain);
  const buffers = [];
  function storage(label, size = cells * 4) {
    const buffer = device.createBuffer({ label: "Vesper " + label, size, usage: GPUBufferUsage.STORAGE });
    buffers.push(buffer);
    return { buffer };
  }
  const hot = storage("advected heat"), div = storage("divergence");
  const a = storage("pressure A"), b = storage("pressure B");
  const stride = Math.max(32, device.limits.minUniformBufferOffsetAlignment);
  const clock = device.createBuffer({
    label: "Vesper fixed clock",
    size: stride * (maxStep + 1),
    usage: GPUBufferUsage.UNIFORM,
    mappedAtCreation: true
  });
  const clockData = new Float32Array(clock.getMappedRange());
  for (let i = 0; i <= maxStep; i++) {
    const offset = i * stride / 4;
    clockData[offset] = times[i];
    clockData[offset + 4] = timing.art.funnelRadius;
    clockData[offset + 5] = timing.art.windSpeed;
  }
  for (const hit of timing.hits) {
    clockData.set([hit.x, hit.y, hit.z], hit.step * stride / 4 + 1);
  }
  clock.unmap();
  const linear = { minFilter: "linear", magFilter: "linear" };
  const clamp = device.createSampler(linear);
  const repeat = device.createSampler({
    ...linear,
    addressModeU: "repeat",
    addressModeV: "repeat",
    addressModeW: "repeat"
  });
  const bindings = [
    { binding: 0, visibility: 4, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 32 } },
    ...[1, 2, 3].map((binding) => ({ binding, visibility: 4, texture: { viewDimension: "3d" } })),
    ...[4, 5].map((binding) => ({ binding, visibility: 4, sampler: {} })),
    { binding: 6, visibility: 4, storageTexture: { format: "rgba16float", viewDimension: "3d" } },
    { binding: 7, visibility: 4, buffer: { type: "storage" } }
  ];
  const transportLayout = device.createBindGroupLayout({ entries: bindings });
  function pipeline(entryPoint) {
    return device.createComputePipelineAsync({
      label: "Vesper " + entryPoint,
      layout: entryPoint === "transport" ? device.createPipelineLayout({ bindGroupLayouts: [transportLayout] }) : "auto",
      compute: { module: shader, entryPoint }
    });
  }
  const [seed, transport, diverge, jacobi, project, save, restore] = await Promise.all(
    ["seed", "transport", "diverge", "jacobi", "project", "save", "restore"].map(pipeline)
  ).catch((error) => {
    releaseStorage();
    throw error;
  });
  function bind(p, resources) {
    return device.createBindGroup({
      layout: p.getBindGroupLayout(0),
      entries: Object.entries(resources).map(([k, resource]) => ({ binding: Number(k), resource }))
    });
  }
  const gSeed = bind(seed, { 6: current, 10: a, 11: mass });
  const gAdv = bind(transport, {
    0: { buffer: clock, size: 32 },
    1: current,
    2: mass,
    3: noise,
    4: clamp,
    5: repeat,
    6: advected,
    7: hot
  });
  const gDiv = bind(diverge, { 1: advected, 8: div });
  const gJac = [bind(jacobi, { 8: div, 9: a, 10: b }), bind(jacobi, { 8: div, 9: b, 10: a })];
  const gProj = bind(project, { 1: advected, 6: current, 7: hot, 9: a, 11: mass });
  const snapshots = /* @__PURE__ */ new Map();
  let step = -1;
  function seek(time) {
    const end = stepAt(time);
    if (step === end) return;
    const encoder = device.createCommandEncoder({ label: "Vesper dynamics" });
    const pass = encoder.beginComputePass();
    function run(p, g, offset) {
      pass.setPipeline(p);
      if (offset === void 0) pass.setBindGroup(0, g);
      else pass.setBindGroup(0, g, [offset]);
      pass.dispatchWorkgroups(GRID[0] / 8, GRID[1] / 4, GRID[2] / 8);
    }
    let start = end - end % period;
    while (start > 0 && !snapshots.has(start)) start -= period;
    if (step > end || step < start) {
      step = start;
      if (step === 0) run(seed, gSeed);
      else run(restore, snapshots.get(step));
    }
    while (step < end) {
      step++;
      run(transport, gAdv, step * stride);
      run(diverge, gDiv);
      pass.setPipeline(jacobi);
      for (let j = 0; j < 6; j++) {
        pass.setBindGroup(0, gJac[j % 2]);
        pass.dispatchWorkgroups(GRID[0] / 8, GRID[1] / 4, GRID[2] / 8);
      }
      run(project, gProj);
      if (step % period === 0 && !snapshots.has(step)) {
        const state = storage("state " + step, cells * 12);
        run(save, bind(save, { 1: current, 2: mass, 9: a, 12: state }));
        snapshots.set(step, bind(restore, { 6: current, 10: a, 11: mass, 12: state }));
      }
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
  }
  function seekFrame(t) {
    const end = stepAt(t);
    if (step < 0) seek(0);
    let first = end - end % period;
    while (first > step && first > 0 && !snapshots.has(first)) first -= period;
    for (let i = first + period; i < end; i += period) seek(times[i]);
    seek(t);
  }
  function releaseStorage() {
    for (const b2 of buffers) b2.destroy();
    buffers.length = 0;
    clock.destroy();
    cloud.dispose();
    flow.dispose();
    scratch.dispose();
  }
  return {
    cloud,
    seek: seekFrame,
    dispose() {
      snapshots.clear();
      releaseStorage();
    }
  };
}

// gallery:air.ts
var descent = (
  /* wgsl */
  `
${common}
fn rotate2(q:vec2f, theta:f32) -> vec2f {
  let s=sin(theta);
  let c=cos(theta);
  return vec2f(q.x*c-q.y*s,q.x*s+q.y*c);
}

fn cylinder(ro:vec2f, rd:vec2f, radius:f32) -> vec2f {
  let a=dot(rd,rd);
  let b=dot(ro,rd);
  let c=dot(ro,ro)-radius*radius;
  if(a<1e-9) { return select(vec2f(1.,-1.),vec2f(-1e5,1e5),c<0.); }
  let disc=b*b-a*c;
  if(disc<0.) { return vec2f(1.,-1.); }
  let s=sqrt(disc);
  return vec2f(-b-s,-b+s)/a;
}

// The solid ellipsoid and the bent, turbulent wake use separate intersections.
// Both are attenuated later by the air between their own depth and the camera.
fn descent(ro:vec3f, rd:vec3f, startD:f32, endD:f32, t:f32, head:f32, gain:f32,
  grain:texture_3d<f32>, grainS:sampler, cover:ptr<function,f32>) -> vec4f {
  let hit=cylinder(ro.xz,rd.xz,7.9);
  var lo=max(startD,hit.x);
  var hi=min(endD,hit.y);
  let foot=max(0.,head);
  if(lo>=hi || max(ro.y+lo*rd.y,ro.y+hi*rd.y)<foot || min(ro.y+lo*rd.y,ro.y+hi*rd.y)>30.) {
    return vec4f(0.);
  }
  let beat=.64*sin(18.6*t)+.36*sin(29.1*t+1.3);
  let cy=head+1.98;
  let bend=dropPath(cy);
  let centre=vec3f(bend.x,cy,bend.y);
  let size=vec3f(1.92+.13*beat,1.98,1.86+.11*beat);
  let o=(ro-centre)/size;
  let v=rd/size;
  let vv=dot(v,v);
  let dc=-dot(o,v)/vv;
  let nearest=o+dc*v;
  let miss=length(nearest);
  let faceD=dc-sqrt(saturate(1.-miss*miss)/vv);
  var fire=vec3f(0.);
  var solid=0.;
  var depth=hi;
  if(miss<1.24 && faceD>lo && faceD<hi) {
    let n=o+v*faceD;
    let lava=textureSampleLevel(grain,grainS,vec3f(n.xz*.29,n.y*.26+t*.98),0.).rg;
    let flint=textureSampleLevel(grain,grainS,vec3f(n.zx*.67,n.y*.44+t*1.72)+lava.x*.19,0.).rg;
    let tear=(lava.x-.5)*.32+(flint.x-.5)*.136;
    let bottom=smoothstep(-.99,-.53,nearest.y);
    let rear=smoothstep(.04,.9,nearest.y);
    let r=miss+tear*bottom+rear*(.13+.24*(flint.y-.5));
    let y=ro.y+rd.y*faceD;
    solid=(1.-smoothstep(.934-.39*rear,1.,r))*smoothstep(foot,foot+.07,y)*smoothstep(0.,.27,hi-faceD)*smoothstep(.46,2.6,faceD);
    let split=smoothstep(.17,.69,lava.y+.51*flint.y-.31*n.y+.17*n.x-.33);
    var molten=nearest-vec3f(.054,-.09,.031);
    molten.x+=rear*(.26+.35*(lava.y-.5));
    molten.y*=1.-rear*.64;
    let seed=length(molten)+tear*.83;
    let coal=1.-smoothstep(.37,.62,seed+.09*split);
    let deep=1.-smoothstep(.09,.36,seed);
    let lip=smoothstep(.65,.805,r+.12*(flint.y-.48))*(1.-smoothstep(.88,1.,r));
    let gap=1.-smoothstep(.065,.159,abs(seed-.595-.084*n.x-.088*(flint.y-.5)));
    let fracture=gap*smoothstep(.07,.61,split+.42*lava.x-.24);
    let crust=(.19+2.47*saturate(lava.y+flint.x-.58))*(1.-fracture);
    let bow=lip*(.52+3.05*split)*(1.-.86*rear);
    fire=vec3f(1.,.004,.007)*(crust+bow);
    fire+=vec3f(7.8,.22,.046)*coal+vec3f(5.7,2.25,.74)*deep;
    fire*=solid;
    depth=faceD;
  }
  let lower=max(foot,head+1.43);
  if(abs(rd.y)>.0001) {
    let ends=(vec2f(lower,30.)-ro.y)/rd.y;
    lo=max(lo,min(ends.x,ends.y));
    hi=min(hi,max(ends.x,ends.y));
  }
  var through=1.;
  var wake=vec3f(0.);
  let stride=max(.122,(hi-lo)/72.);
  let shift=t-1.14;
  for(var j=0; j<72 && through>.018 && lo<hi; j++){
    let dl=min(hi-lo,stride);
    let d=lo+.5*dl;
    lo+=stride;
    let p=ro+rd*d;
    let y=p.y;
    let u=y-head;
    let q=p.xz-dropPath(y);
    if(dot(q,q)>10.24 || y<lower){ continue; }
    let z=y+32.7*shift;
    let fast=y+48.6*shift;
    let bill=textureSampleLevel(grain,grainS,vec3f(rotate2(q,-t*3.18)*.155,z*.076),0.).rg;
    let roll=textureSampleLevel(grain,grainS,vec3f(q.yx*.284,fast*.129)+bill.y*.16,0.).rg;
    let fold=textureSampleLevel(grain,grainS,vec3f(q*.471,z*.178)+roll.x*.16,0.).rg;
    let noise=1.2*(bill.x-.5)+.64*(roll.x-.5)+.35*(fold.y-.5);
    let phase=1.15*z+1.1*sin(z*.587+1.18)+noise*2.9;
    let hook=vec2f(cos(phase),sin(phase))*(.32+.45*bill.y);
    let flank=length(q-hook+.57*(roll-.5));
    let edge=length(q)-noise*.89;
    let pulse=smoothstep(-.43,.71,sin(.87*z+.72*sin(z*.63)+2.8*noise));
    let tongue=1.-smoothstep(.19,.63+.34*pulse,flank-.39*noise);
    let cuff=1.-smoothstep(.06,.29,abs(edge-1.12-.24*bill.x));
    let bank=1.-smoothstep(.55,1.65+.41*pulse,edge);
    let seam=sin(1.88*fast+1.48*q.x-.92*q.y+4.57*noise+1.19*bill.y);
    let ember=smoothstep(-.44,.31,seam+.47*(fold.x-.5));
    let ribs=smoothstep(.08,.76,noise+.48*bill.y+.22*roll.y);
    let flame=bank*(.11+.67*pulse+.92*noise)+tongue*(1.94+2.23*pulse)+cuff*ribs*1.47;
    let light=max(0.,flame)*(.042+.958*ember);
    var heat=vec3f(1.65,.007,.009)*light+vec3f(.71,.098,.014)*max(0.,light-1.74);
    heat+=vec3f(2.7,.076,.014)*ribs*cuff*ember*ember;
    let soot=1.-smoothstep(1.48,2.58,edge-.38*(roll.y-.5));
    let dens=.31*soot+1.38*bank+.95*tongue+.74*cuff*ribs;
    var fade=smoothstep(1.43,3.57,u)*smoothstep(0.,1.3,y)*(1.-smoothstep(22.5,29.6,y+noise*1.97));
    fade*=smoothstep(.38,2.7,d)*smoothstep(0.,.27,endD-d);
    let alpha=1.-exp(-dens*fade*dl);
    wake+=through*alpha*(heat+vec3f(.018,.006,.016));
    if(through>.68 && alpha>.001) { depth=min(depth,d); }
    through*=1.-alpha;
  }
  *cover=gain*(1.-(1.-solid)*through);
  return vec4f((fire+wake*(1.-solid))*gain,depth);
}

fn lipFlash(ro:vec3f,rd:vec3f,startD:f32,endD:f32,t:f32,gain:f32) -> vec4f {
  let hit=cylinder(ro.xz,rd.xz,10.6);
  let d=select(hit.y,hit.x,hit.x>=startD);
  if(hit.x>hit.y || d<startD || d>endD) {return vec4f(0.);}
  let p=ro+rd*d;
  if(p.y<16. || p.y>26.) {return vec4f(0.);}
  let sector=(atan2(p.z,p.x)+3.141593)*1.9098593;
  let key=floor(sector);
  let phase=t*(3.71+.44*sin(key*7.31))+key*.413;
  let seed=fract((key+1.7)*.618034+floor(phase)*.731);
  let x=(fract(sector)-.5)*5.55+(seed-.5)*1.23;
  let a=fract(phase);
  let spread=1.-smoothstep(.74,1.94,abs(x));
  let burst=smoothstep(0.,.09,a)*(1.-smoothstep(.31,.91,a))*(.31+.69*sq(cos(7.1*a)));
  let y=p.y-20.95-2.85*(seed-.5)-x*(1.37*seed-.66);
  let zig=.26*sin(2.67*x+key)+.114*sin(7.7*x+35.*seed)+.045*sin(16.7*x+key)+.064*abs(sin(12.*x+seed));
  let e=abs(y-zig);
  let corona=exp2(-sq(e/.39))+.31*exp2(-sq(e/1.17));
  let arc=exp2(-sq(e/.077))*smoothstep(.02,.38,spread);
  let light=vec3f(1.39,.19,.25)*arc+vec3f(.46,.021,.041)*corona;
  return vec4f(light*(gain*burst*spread*smoothstep(.3,3.,d)*smoothstep(0.,.42,endD-d)),d);
}
`
);
var air = (
  /* wgsl */
  `
fn vesperAir(roWS:vec3f, deltaWS:vec3f, viewZ:f32, sceneZ:f32, pixel:vec2f, t:f32, storm:vec4f,
  grain:texture_3d<f32>, grainS:sampler, grid:texture_3d<f32>, gridS:sampler) -> vec4f {
  let handedness=vec3f(1.,1.,-1.);
  let ro=roWS*handedness;
  let rd=normalize(deltaWS)*handedness;
  let surface=sceneZ*length(deltaWS)/max(.0001,-viewZ);
  // The capture integrates through distant debris inside the storm. Keep
  // ordinary depth clipping for the actor, nearby walls and close-up views.
  let hitPoint=ro+rd*surface;
  let inStorm=max(1.-smoothstep(19.,29.,length(hitPoint.xz)),smoothstep(1.,5.,hitPoint.y));
  let wall=surface+52.*inStorm*smoothstep(7.,16.,surface);
  let corner=vec3f(-30.,-4.6,-30.);
  let bounds=vec3f(60.,48.,60.);
  let inv=1./(rd+1e-7);
  let a=(corner-ro)*inv;
  let b=a+inv*bounds;
  let aa=min(a,b);
  let bb=max(a,b);
  var enter=max(.04,max(aa.x,max(aa.y,aa.z)));
  var leave=min(wall,min(bb.x,min(bb.y,bb.z)));
  if(leave<=enter) {return vec4f(0.);}
  let jitter=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let L=normalize(vec3f(-.49,.77,.47));
  let sun=pow(saturate(dot(rd,L)),5.);
  let age=t-1.68;
  let gate=saturate((9.1-t)*.81);
  let surge=smoothstep(-.035,.022,age)*exp(-max(0.,age)*5.4);
  let spin=smoothstep(.12,.46,age)*(1.-smoothstep(5.03,6.57,age));
  let mature=smoothstep(.89,1.48,age)*spin;
  let wind=windClock(t)*storm.y;
  let head=25.*(1.-max(0.,(t-1.14)/.54));
  let plunge=smoothstep(1.,1.18,t)*(1.-smoothstep(.05,.47,age));
  let nearEye=1.-smoothstep(2.,9.,length(ro.xz));
  let openEye=smoothstep(.45,1.03,t)*(1.-smoothstep(1.69,2.74,t));
  let onset=smoothstep(.04,.75,t);
  let breakup=smoothstep(7.,8.84,t);
  let irisGate=smoothstep(.21,1.,t)*(1.-smoothstep(1.25,2.18,t));
  let ringGate=smoothstep(-.03,.03,age)*(1.-smoothstep(.17,.54,age));
  let yMax=ro.y+max(rd.y*enter,rd.y*leave);
  let hull=cylinder(ro.xz,rd.xz,17.+13.*smoothstep(12.,20.,yMax));
  enter=max(enter,hull.x);
  leave=min(leave,hull.y);
  if(leave<=enter) {return vec4f(0.);}
  let detail=cylinder(ro.xz,rd.xz,10.);
  let fine=max(0.,min(leave,detail.y)-max(enter,detail.x));
  let scale=max(1.,(fine/.172+(leave-enter-fine)/.435)/145.);
  let vigil=1.-smoothstep(.055,.47,age);
  let cloudRise=smoothstep(.24,1.12,t)*(1.-smoothstep(.085,.62,age));
  var falling=vec4f(0.);
  var pulse=vec4f(0.);
  var cover=0.;
  if(plunge>0.) {falling=descent(ro,rd,enter,leave,t,head,plunge,grain,grainS,&cover);}
  if(irisGate*vigil>0.) {pulse=lipFlash(ro,rd,enter,leave,t,irisGate*vigil);}
  var trans=1.;
  var d=enter;
  var sum=vec3f(0.);
  for(var j=0;j<157 && d<leave && trans>.009;j++){
    let radius=length(ro.xz+rd.xz*d);
    var stride=scale*mix(.172,.435,smoothstep(7.5,12.5,radius));
    let y0=ro.y+rd.y*d;
    let lower=17.+13.*smoothstep(12.,20.,y0);
    if(radius>lower+1.){d+=max(stride,.25*(radius-lower));continue;}
    stride=min(stride,leave-d);
    let at=d+stride*jitter;
    d+=stride;
    let p=ro+rd*at;
    let uv=(p-corner)/bounds;
    let y=p.y;
    let h=saturate(y/30.);
    let sky=smoothstep(18.,30.,y);
    let q=p.xz-axis(y,t)*(1.-vigil);
    let r=length(q);
    let dens=textureSampleLevel(grid,gridS,uv,0.).r;
    if(dens<.001 && y<13. && r>15. && ringGate<.001) {continue;}
    if(dens<.001 && y<15. && t<.96 && cloudRise<.002) {continue;}
    let distToFloor=y;
    if(distToFloor<-.65) {continue;}
    let edge=17.+13.*smoothstep(12.,20.,y);
    var fade=(1.-smoothstep(edge-4.,edge,length(p.xz)))*smoothstep(.002,.088,min(uv.y,1.-uv.y));
    fade*=smoothstep(-.6,.03,distToFloor)*smoothstep(0.,.37,wall-at)*smoothstep(.14,1.4,at);
    fade*=mix(1.,smoothstep(2.62,5.6,at),nearEye);
    let coreWind=rotate2(q,-wind*3.36+y*.224);
    let highWind=rotate2(q,-wind*.73+.073*r);
    let under=textureSampleLevel(grain,grainS,vec3f(highWind*.033,y*.056-t*.049),0.).rg;
    let f=mix(textureSampleLevel(grain,grainS,vec3f(coreWind*.083,(y-4.87*t)*.094),0.).rg,under,sky);
    let g=textureSampleLevel(grain,grainS,vec3f(rotate2(q,-wind*1.65+y*.086)*.143,(y-2.92*t)*.167)+f.x*.16,0.).rg;
    let wisps=textureSampleLevel(grain,grainS,vec3f(highWind.yx*.31,y*.34-t*.78)+g.x*.21,0.).rg;
    let billow=(f.x-.49)*1.87+(g.y-.5)*.89+(wisps.x-.5)*.49;
    let offset=(vec3f(f.x-.5,g.x-.5,f.y-.5)+.4*(wisps.x-.5))*mix(2.25,5.65,sky)/bounds;
    let body=textureSampleLevel(grid,gridS,uv+offset,0.).r;
    var density=max(0.,mix(dens,body,.78)*(1.+billow*1.44)-.062);
    let foot=exp2(-sq(distToFloor*.27));
    let az=q/max(.01,r);
    let theta=atan2(az.y,az.x+.00001);
    let w=theta+.44*y-.18*max(y-12.,0.)-5.04*wind+1.12*(f.y-.5)+.41*sin(y*.77-t*3.2);
    let gust=sin(theta-.49*r+y*.27-3.48*wind+1.54*billow);
    let pocket=.5+.5*sin(2.*w+1.91*billow+1.06*sin(y*.63-t*3.1)+.46*gust);
    var band=saturate(pocket*(.69+.48*smoothstep(-.64,.91,gust))+.12*saturate(.57+1.38*(f.x-g.x)));
    band=mix(band,smoothstep(.21,.89,band+.23*(g.y-.5)+.13*(wisps.y-.5)),spin*.41);
    let rad=(1.66+h*3.76+sky*4.16+foot*2.04+.28*gust)*storm.x;
    let rag=sin(2.9*y+theta*3.-wind*11.+2.7*billow);
    let vapor=smoothstep(.03,.42,.24+billow*.44+.21*rag);
    let column=spin*smoothstep(y-3.,y+2.,(age-.13)*43.)*(1.-smoothstep(27.,34.,y));
    let coil=exp2(-sq((r-rad*(.76+.18*band+.31*billow+.065*rag))/(rad*.247)))*column;
    let mantle=exp2(-sq((r-rad*(1.27+.29*billow+.16*rag))/(rad*.51)))*column*vapor*(.74+.58*g.y);
    let wispy=smoothstep(.21,.67,billow+.47+.13*rag);
    var shroud=0.;
    var stormBank=0.;
    if(cloudRise>.001) {
      let baseY=mix(21.,.24,smoothstep(.29,1.54,t))+2.43*gust+3.25*billow;
      let veil=smoothstep(baseY-4.6,baseY+3.4,y)*(1.-smoothstep(20.,29.,y));
      let billows=smoothstep(-.38,.49,billow+.17*gust+.13*sin(2.1*theta+1.43*y+t*5.));
      let folds=exp2(-sq((r-7.4-1.3*gust-3.9*billow)*.219));
      stormBank=cloudRise*veil*folds*(.079+.334*billows)*smoothstep(2.3,4.6,r)*(1.-smoothstep(12.,16.,r));
    }
    if(plunge>0. && r<10.) {
      let droop=smoothstep(max(0.,head)+1.2,max(0.,head)+7.7,y+1.66*gust+1.33*billow);
      let side=2.18+2.53*h+.61*gust+1.42*billow;
      let bodyFog=exp2(-sq((r-side)/(1.03+.89*h)));
      shroud=plunge*droop*bodyFog*(.19+.94*wispy)*(.29+.71*band);
      shroud*=smoothstep(.97,2.14,r)*(1.-smoothstep(8.,10.,r))*(1.-smoothstep(23.,29.,y));
    }
    let blast=surge*exp2(-.049*r*r-.12*sq(y-1.));
    let ring=exp2(-sq((r-1.-max(0.,age)*31.)*.92)-sq(distToFloor*1.34))*ringGate;
    let iris=exp2(-sq((r-4.46-1.03*billow)*.58)-sq((y-24.32)*.57))*irisGate;
    var apron=exp2(-sq((r-5.2+1.6*billow)*.41)-sq(distToFloor*.76))*column;
    let scour=exp2(-sq((r-7.45+1.8*billow)*.29)-sq((distToFloor-.83-.67*billow)*.67))*column*saturate(.56+.61*rag+.26*billow);
    let lane=saturate(.5+.5*sin(2.*theta-.92*r-5.1*wind+1.54*billow));
    let inflow=exp2(-sq((r-7.8)*.312)-sq((distToFloor-.32-max(0.,8.-r)*.41-.55*billow)*1.08));
    apron+=scour*.81+inflow*sq(lane)*column*.79;
    var cap=0.;
    var wave=0.;
    if(y>15.) {
      wave=sin(theta*2.+.21*r-1.57*wind+1.31*(under.y-.5));
      let bank=25.+.153*r+1.33*wave+3.5*(under.y-.5)+1.75*billow;
      let shelf=exp2(-sq((y-bank)*.396))*(1.-smoothstep(18.,29.,r))*onset;
      let deck=exp2(-sq((y-34.3-.058*r-3.86*billow)*.295))*(1.-smoothstep(20.,30.,r))*onset;
      let lipR=15.2+2.4*wave+2.9*(under.x-.5);
      let roll=vec2f(r-lipR,y-bank+2.4);
      let curl=dot(roll,vec2f(cos(1.83*t),sin(1.83*t)));
      var lip=exp2(-sq(roll.x*.218)-sq((roll.y-.73*sin(curl*.9+2.1*billow))*.42));
      lip*=smoothstep(.13,.87,t)*(.26+1.42*wispy)*(.44+.56*spin);
      cap=(shelf*(.23+1.05*wispy)+deck*(.53+.71*wispy)+lip)*smoothstep(15.,18.,y);
    }
    let cut=1.-openEye*(1.-smoothstep(2.38,4.57,r+.64*billow))*smoothstep(20.,24.,y);
    let outside=smoothstep(rad*.97,rad*1.47,r);
    let tower=mantle*(.53+1.12*wispy+.2*gust)+apron*(.23+.96*wispy);
    let smoke=(tower+cap)*(1.-breakup)*saturate(1.-breakup*(.84-billow));
    density*=mix(1.,.053+.947*smoothstep(2.4,5.6,r)*smoothstep(14.,24.,y),vigil);
    density=(density*.83+coil*(.45+.63*band)+smoke+shroud+stormBank+blast*.94+ring*.71+iris*.66)*cut;
    density*=mix(1.,storm.z,smoothstep(16.,26.,y));
    if(density*fade<.0008){continue;}
    let hot=textureSampleLevel(grid,gridS,uv+offset*.65,0.).g*(1.-vigil);
    let shadow=textureSampleLevel(grid,gridS,uv+L*.029,0.).r+.61*textureSampleLevel(grid,gridS,uv+L*.072,0.).r;
    var radiance=hot*(.12+.41*band)+coil*(.22+2.41*band*band*band)+apron*sq(band)*1.31;
    radiance+=mantle*.53*sq(saturate(gust*.77+billow+.18))*wispy;
    radiance*=saturate(.39+f.y*.94+billow*.48)*(1.-sky*.59);
    radiance*=mix(1.,.085,outside*vapor)*(.42+1.34*wisps.y);
    radiance+=blast*3.7+ring*2.7+iris*(1.52+billow*1.2)*(1.-vigil);
    let back=exp2(-shadow*1.67)*(.43+.78*wispy);
    var soot=mix(vec3f(.008,.007,.014),vec3f(.084,.107,.138),back*(.57+.56*h))*(.7+.48*g.x);
    soot+=vec3f(.064,.076,.103)*sky*back*(1.+sun);
    let sculpt=normalize(vec3f(f.x-.5,billow*.92,f.y-.5)+.38*vec3f(az.x,.58,az.y));
    let ridge=saturate(.33+dot(sculpt,L)*.67)*(.49+.81*g.x);
    soot+=vec3f(.15,.174,.204)*ridge*(.4+sky+outside*.23)*saturate(smoke*2.4)*(.27+1.11*smoothstep(.33,.64,under.y));
    soot*=1.-.28*saturate(cap+shadow)*smoothstep(16.,26.,y);
    var lit=vec3f(1.55,.035,.006)*radiance+vec3f(1.53,.269,.038)*sq(max(0.,radiance-.54));
    lit+=vec3f(.93,.66,.34)*max(0.,radiance-2.35);
    lit+=vec3f(.37,.026,.012)*(hot+.56*column*exp2(-sq(r*.167))+.68*iris*(1.-vigil))*exp2(-body*1.1);
    lit+=vec3f(.39,.023,.018)*saturate(cap)*exp2(-sq((r-6.)*.179))*(irisGate*(1.-vigil)+column*.52)*(.5+.5*wave);
    if(vigil>0.) {
      let velvet=saturate(shroud*5.+iris+cap*.79+stormBank*6.);
      let cold=vec3f(.009,.006,.015)+vec3f(.062,.061,.095)*(.14+ridge)*(.25+.83*wispy);
      soot=mix(soot,cold,vigil*velvet*.88);
      let inner=exp2(-sq((r-2.75)*.72))*saturate(.17+.68*band+.56*billow);
      lit+=vigil*inner*vec3f(1.46,.008,.012)*(irisGate*saturate(iris*2.4)+plunge*shroud*1.9);
      lit+=vec3f(.56,.003,.007)*vigil*plunge*stormBank*exp2(-sq((r-4.1)*.31))*sq(band+.18);
      let flashFilter=1.-.954*vigil*saturate(blast*3.2+ring*3.1);
      lit*=vec3f(1.,flashFilter,flashFilter);
    }
    // Compensate for the shared stage's cooler shadows and per-channel
    // tonemapper. Preserve the blue-grey separation in the upper cloud deck.
    let deckFade=smoothstep(18.-.5*mature,27.-mature*3.5,y);
    soot*=mix(vec3f(1.06,1.125,1.063),vec3f(.78,.86,.78)-vec3f(.111,.107,.085)*mature,deckFade);
    lit*=1.-.24*deckFade*mature;
    let color=soot+min(lit*vec3f(1.06,.79,.76),vec3f(8.,3.7,1.65))*(1.-.67*nearEye)*storm.w;
    let alpha=1.-exp(-density*stride*.84*fade*gate);
    sum+=color*alpha*trans;
    trans*=1.-alpha;
    if(vigil>0.) {
      if(at<falling.w){falling*=vec4f(vec3f(1.-alpha*mix(.72,.141,saturate((stormBank+shroud)*9.))),1.);}
      if(at<pulse.w){pulse*=vec4f(vec3f(1.-alpha),1.);}
    }
  }
  let occlusion=cover*vigil*(1.-saturate(surge*1.2));
  var rgb=sum*(1.-.67*occlusion)+falling.rgb*storm.w+pulse.rgb;
  let red=clamp(rgb.r-.84*rgb.b,0.,1.45);
  let incandescent=smoothstep(.35,1.1,rgb.r);
  let redGain=-.04+.195*incandescent*(1.-vigil)-.11*vigil*(1.-incandescent)+.22*surge*incandescent;
  rgb+=red*vec3f(redGain,.065-.011*vigil,.05-.005*vigil);
  return vec4f(rgb,1.-trans*(1.-occlusion));
}
${descent}
`
);

// gallery:motes.ts
import * as T2 from "three/webgpu";
import {
  attribute,
  cameraPosition,
  Fn,
  positionGeometry,
  uniform,
  varyingProperty,
  vec3,
  wgslFn
} from "three/tsl";
function streamlines() {
  const state = new Int32Array(56);
  const max = 2147483647;
  let mj = 161803398 - 7359, mk = 1;
  state[55] = mj;
  for (let i = 1; i < 55; i++) {
    const k = 21 * i % 55;
    state[k] = mk;
    mk = mj - mk;
    if (mk < 0) mk += max;
    mj = state[k];
  }
  for (let k = 1; k < 5; k++) {
    for (let i = 1; i < 56; i++) {
      state[i] -= state[1 + (i + 30) % 55];
      if (state[i] < 0) state[i] += max;
    }
  }
  let n = 0, m = 21;
  function random() {
    if (++n >= 56) n = 1;
    if (++m >= 56) m = 1;
    let v = state[n] - state[m];
    if (v === max) v--;
    if (v < 0) v += max;
    state[n] = v;
    return v / max;
  }
  const count = 2020;
  const p = new Float32Array(12 * count);
  const seeds = new Float32Array(16 * count);
  const triangles = new Uint16Array(6 * count);
  for (let i = 0; i < count; i++) {
    const seed = [random(), random(), random(), random()];
    const lane = i < 390 ? 0 : i < 845 ? 1 : i < 1576 ? 2 : i < 1752 ? 3 : i < 1864 ? 4 + Math.floor((i - 1752) / 28) : 8;
    const k = i * 4;
    for (let j = 0; j < 4; j++) {
      p.set([j % 2, Math.floor(j / 2), lane], 3 * (k + j));
      seeds.set(seed, 4 * (k + j));
    }
    triangles.set([k, k + 1, k + 2, k + 2, k + 1, k + 3], i * 6);
  }
  const geo = new T2.BufferGeometry();
  geo.setAttribute("position", new T2.BufferAttribute(p, 3));
  geo.setAttribute("vesperSeed", new T2.BufferAttribute(seeds, 4));
  geo.setIndex(new T2.BufferAttribute(triangles, 1));
  geo.boundingSphere = new T2.Sphere(new T2.Vector3(0, 17, 0), 43);
  return geo;
}
var vertex = (
  /* wgsl */
  `
fn stream(p:vec3f,seed:vec4f,t:f32,cam:vec3f,art:vec3f,h0:vec4f,h1:vec4f,h2:vec4f,h3:vec4f) -> mat3x3f {
  let age=t-1.68;
  let a=seed.x*6.283;
  var fade=0.;
  var q=vec3f(0.);
  var vel=vec3f(0.);
  var heat=seed.z;
  var chip=p.z>2.5;
  if(p.z<.5) {
    let u=fract(seed.y+t*(.31+.14*seed.z));
    let r=4.+(1.-u)*15.;
    q=orbit(a+u*5.3,24.1+.17*r+1.5*cos(a+u*8.),r,t);
    vel=orbit(a+(u+.01)*5.3,24.1+.17*(r-.15)+1.5*cos(a+(u+.01)*8.),r-.15,t+.025)-q;
    fade=smoothstep(.22,1.09,t)*(1.-smoothstep(1.23,2.74,t))*sin(u*3.14159);
  } else if(p.z<1.5) {
    let s=clamp(age-.15*seed.z,0.,1.26);
    let e=exp(-s*2.45);
    let span=5.+12.*seed.y;
    let h=.24+s*(4.+14.*seed.z-13.*s);
    let r=1.+(1.-e)*span;
    let sn=sin(a+s*.68);
    let cs=cos(a+s*.68);
    q=vec3f(cs*r,h,sn*r);
    vel=vec3f(cs,0.,sn)*(2.45*e*span)+vec3f(-sn*r*.68,4.+14.*seed.z-26.*s,cs*r*.68);
    fade=smoothstep(0.,.055,s)*(1.-smoothstep(.37,1.25,s))*smoothstep(.24,.64,h);
  } else if(p.z<3.5) {
    let speed=select(.46+.18*seed.z,.39+.11*seed.z,chip);
    let u=fract(seed.y+age*speed);
    q=liftPath(seed,t,u,chip,art);
    vel=liftPath(seed,t+.015,u+.015*speed,chip,art)-q;
    fade=smoothstep(.07,.51,age)*(1.-smoothstep(5.17,6.79,age))*smoothstep(0.,.13,u)*(1.-smoothstep(.72,1.,u));
    fade*=smoothstep(q.y-3.,q.y+2.,(age-.13)*43.);
  } else if(p.z>7.5) {
    let y0=3.+seed.y*21.;
    let s=clamp(t-1.14-.54*(1.-y0/25.),0.,.42);
    q=shedPath(seed,y0,s);
    vel=shedPath(seed,y0,s+.012)-q;
    fade=smoothstep(0.,.052,s)*(1.-smoothstep(.11,.28+.12*seed.w,s))*smoothstep(.55,1.87,q.y);
    heat=.068+.31*seed.z;
    chip=false;
  } else {
    // Four slots, each re-used after the previous gust has expired.
    let hit=array<vec4f,4>(h0,h1,h2,h3)[u32(p.z)-4u];
    let s=clamp(t-hit.w,0.,1.4);
    q=blow(hit,seed,s,t,art);
    vel=blow(hit,seed,s+.015,t+.015,art)-q;
    fade=step(.01,hit.w)*smoothstep(0.,.056,s)*(1.-smoothstep(.53,1.35,s));
    chip=seed.w<.65;
    heat=1.-saturate(s*1.61);
  }
  let signZ=vec3f(1.,1.,-1.);
  let eye=cam*signZ-q;
  fade*=smoothstep(1.6,5.,length(eye));
  if(p.z>1.5) {
    let arm=q.xz-select(axis(q.y,t),dropPath(q.y),p.z>7.5);
    let facing=dot(arm,eye.xz+q.xz)/max(.01,length(arm)*length(eye.xz+q.xz));
    fade*=mix(.12,1.,smoothstep(-.81,-.04,facing));
  }
  var side=unit(cross(vel,eye));
  var along=unit(vel);
  var radius=.016+.046*seed.x*seed.x;
  var span=.071+seed.z*seed.z*.38;
  if(p.z>7.5) {
    radius=.032+.048*seed.w;
    span=.32+.97*seed.z*seed.z;
  }
  let roll=seed.y*60.+t*(5.+seed.z*6.);
  if(chip) {
    let sn=sin(roll);
    let cs=cos(roll);
    let face=unit(cross(eye,side));
    along=cs*face+sn*side;
    side=cs*side-sn*face;
    radius=(.04+.095*seed.x*seed.x)*(.54+.42*abs(sn));
    span=.105+seed.z*.27;
  }
  let lift=p.z>.5 && p.z<7.5;
  let footprint=select(select(1.03,1.27,lift),1.,chip)*select(art.z,1.,chip);
  let local=q+footprint*(side*((p.y*2.-1.)*radius)+along*((p.x-.5)*span));
  let uv=vec3f(p.xy*2.-1.,fade);
  let blink=(.37+1.48*seed.y)*(.74+.26*sin(seed.x*230.+t*17.))*select(.81,1.26,lift);
  let kind=vec3f(heat,select(0.,1.,chip),select(blink,.5+.5*sin(roll),chip));
  return mat3x3f(local*signZ,uv,kind);
}
${common}
fn unit(x:vec3f) -> vec3f {return x*inverseSqrt(max(dot(x,x),1e-16));}
fn orbit(a:f32,h:f32,r:f32,t:f32) -> vec3f {
  let q=axis(h,t)+vec2f(cos(a),sin(a))*r;
  return vec3f(q.x,h,q.y);
}
fn shedPath(seed:vec4f,y0:f32,s:f32) -> vec3f {
  let h=y0+1.61-s*(14.+14.*seed.z+9.*s);
  let a=seed.x*6.283+s*(4.86+seed.y*3.28);
  let r=1.22+seed.w*.79+s*(1.32+seed.w*4.11);
  let q=dropPath(h)+r*vec2f(cos(a),sin(a));
  return vec3f(q.x,h,q.y);
}
fn liftPath(seed:vec4f,t:f32,u:f32,chip:bool,art:vec3f) -> vec3f {
  let pull=smoothstep(0.,.47,u);
  let loft=smoothstep(.25,1.,u);
  let h=.19+u*(2.4+u*select(27.5,15.,chip))+seed.w*u*2.1;
  var r=mix(7.6+seed.w*3.2,2.2+seed.w*2.36,pull)+loft*select(6.7,3.8,chip);
  r+=.44*sin(12.*u+seed.y*15.);
  let speed=select(.46+.18*seed.z,.39+.11*seed.z,chip);
  let wind=windClock(t)*art.y;
  var a=seed.x*6.283+wind*.38+u*select(7.9,6.1,chip)+pull*1.14+seed.z*2.4*u;
  a+=(wind-t)*speed*(select(7.9,6.1,chip)+seed.z*2.4+.93);
  return orbit(a,h,r*art.x,t);
}
fn blow(hit:vec4f,seed:vec4f,s:f32,t:f32,art:vec3f) -> vec3f {
  let h=hit.y+s*(5.5+seed.z*8.6-3.4*s);
  let a=atan2(hit.z,hit.x+.00001)+(windClock(hit.w+s)-windClock(hit.w))*art.y*(2.85+2.35*seed.w+(.5-seed.x)*1.15);
  let r=2.65+(1.-exp(-4.6*s))*(1.8+seed.y*3.6)-s*1.96;
  let q=orbit(a,h,r+(r-2.65)*(art.x-1.),t);
  let off=axis(hit.y,hit.w)*(1.-smoothstep(0.,.48,s));
  return q-vec3f(off.x,0.,off.y);
}
`
);
var fragment = (
  /* wgsl */
  `
fn cinder(st:vec3f,kind:vec3f) -> vec4f {
  let q=st.xy;
  if(kind.y>.5) {
    let edge=max(abs(q.x+.18*q.y),abs(q.y-.15*q.x)+.24*abs(q.x));
    let alpha=(1.-smoothstep(.66,.99,edge))*st.z*.87;
    var rock=vec3f(.009,.01,.016)+vec3f(.051,.054,.067)*kind.z;
    rock+=vec3f(.78,.097,.03)*smoothstep(.41,.88,q.y-.27*q.x)*(.18+kind.x*kind.x);
    return vec4f(rock*alpha,alpha);
  }
  let c=mix(vec3f(2.4,.062,.014),vec3f(4.,1.08,.18),kind.x*kind.x);
  // Preserve the hot subpixel glints through the stage's FXAA and grade.
  let glint=c*vec3f(1.37,1.73,1.32)+vec3f(0.,.26,.21)*c.r;
  return vec4f(glint*exp2(-5.8*dot(q,q))*st.z*kind.z,0.);
}
`
);
function createMotes(mat, time, centre, timing) {
  mat.side = T2.DoubleSide;
  mat.forceSinglePass = true;
  const st = varyingProperty("vec3", "cinderUV");
  const kind = varyingProperty("vec3", "cinderKind");
  const point = wgslFn(vertex);
  const { funnelRadius, windSpeed, cinderSize } = timing.art;
  const art = uniform(new T2.Vector3(funnelRadius, windSpeed, cinderSize));
  const slots = Array.from({ length: 4 }, () => uniform(new T2.Vector4(0, 0, 0, 0)));
  mat.positionNode = Fn(() => {
    const data = point({
      p: positionGeometry,
      seed: attribute("vesperSeed", "vec4"),
      t: time,
      cam: cameraPosition.sub(centre),
      art,
      h0: slots[0],
      h1: slots[1],
      h2: slots[2],
      h3: slots[3]
    }).toVar();
    st.assign(data.mul(vec3(0, 1, 0)));
    kind.assign(data.mul(vec3(0, 0, 1)));
    return data.mul(vec3(1, 0, 0));
  })();
  mat.fragmentNode = wgslFn(fragment)({ st, kind });
  const mesh = new T2.Mesh(streamlines(), mat);
  mesh.name = "Vesper | cinders";
  mesh.renderOrder = 41;
  return {
    mesh,
    draw(t) {
      for (const slot of slots) slot.value.set(0, 0, 0, 0);
      for (const hit of timing.hits) {
        if (hit.t > t) break;
        slots[hit.i % 4].value.set(hit.x, hit.y, hit.z, hit.t);
      }
    }
  };
}

// gallery:surface.ts
import * as T3 from "three/webgpu";
import { attribute as attribute2, cameraPosition as cameraPosition2, positionWorld, texture, uniform as uniform2, uv, wgslFn as wgslFn2 } from "three/tsl";
var scored = (
  /* wgsl */
  `
fn vesperScore(st:vec2f,age:f32,distanceToEye:f32,origin:vec3f,noise:texture_2d<f32>,s:sampler) -> vec4f {
  let t=saturate(age/6.1);
  let q=2.*st-1.;
  let seed=fract(origin.x*.149-origin.z*.733);
  let domain=q*1.73+seed*vec2f(4.7,9.2);
  let n=textureSample(noise,s,fract(domain)).a;
  let grit=textureSample(noise,s,fract(domain*3.71+.37)).a;
  let rough=(n-.5)*.14+(grit-.5)*.061;
  let r=length(q);
  let phi=atan2(q.y,q.x+1e-6);
  let arm=1.-cos(5.*phi-7.1*r+rough*3.);
  let rim=1.-smoothstep(.74,.98,r+rough*.68);
  let heart=1.-smoothstep(.04,.28,r);
  let wall=1.-smoothstep(.01,.12,abs(r-.72+rough));
  let cover=max(.86*wall,max(heart,1.-smoothstep(.27,1.24,arm))*rim);
  let core=max(heart*.32,(1.-smoothstep(.002,.054,arm))*(.45+.46*n))*rim;
  let edge=max(wall*(.34+.62*grit),(1.-smoothstep(.03,.28,abs(arm-.54)))*rim*grit);
  let motion=.54+.46*sin(23.*r+age*12.+n*2.);
  let gate=smoothstep(0.,.16,age);
  let keep=(1.-smoothstep(.68,1.,t+.27*(.5-n)+.13*(.5-grit)))*(1.-smoothstep(.92,1.,t));
  let cool=1.-smoothstep(.14,.86,t+.23*(.5-grit));
  let visibility=gate*keep*saturate((1.-distanceToEye/320.)*4.);
  let opacity=saturate(cover*.86*(.82+.21*grit)+edge*.26);
  let pulse=exp2(-age*6.7);
  let energy=vec3f(1.,.075,.015);
  let glint=mix(energy,vec3f(1.,.95,.87),.26*pulse);
  var emission=glint*core*(.36+.58*motion+.43*pulse)*3.2 + energy*edge*(.39+.61*motion);
  emission+=energy*cover*.5*(.16+.36*pulse)*n;
  let bed=vec3f(.00093,.00093,.00124)*opacity+vec3f(.061,.044,.036)*edge*(1.-cool);
  return vec4f((bed+emission*cool)*visibility,opacity*visibility);
}
`
);
function createScar(mat, map, centre, timing) {
  const noise = texture(map);
  const age = uniform2(0);
  mat.side = T3.DoubleSide;
  mat.forceSinglePass = true;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = mat.polygonOffsetUnits = -1;
  mat.fragmentNode = wgslFn2(scored)({
    st: uv(),
    age,
    distanceToEye: positionWorld.sub(cameraPosition2).length(),
    origin: centre,
    noise,
    s: noise
  });
  const mesh = new T3.Mesh(
    new T3.PlaneGeometry(10.6 * timing.art.scarRadius, 10.6 * timing.art.scarRadius),
    mat
  );
  mesh.name = "Vesper | scored floor";
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  mesh.renderOrder = 2;
  mesh.layers.set(2);
  return {
    mesh,
    draw(t) {
      age.value = t - timing.land.t + timing.land.dt;
      mesh.visible = t >= timing.land.t && age.value < 6.1;
    }
  };
}
var splinter = (
  /* wgsl */
  `
fn splinter(st:vec2f, brightness:f32) -> vec4f {
  let p=st*2.-1.;
  let v=saturate(1.-abs(p.x)-abs(p.y))*(.36+step(p.y,0.)*.64);
  return vec4f(vec3f(1.,.12,.02)*brightness*v,0.);
}
`
);
function hash(k) {
  const n = Math.imul(k, 747796405) + 2891336453 >>> 0;
  return (Math.imul(n ^ n >>> 16, 2246822519) & 65535) / 65536;
}
function createFronts(mat, timing) {
  const geometry = new T3.BufferGeometry();
  const quadCount = 28;
  const positions = new T3.BufferAttribute(new Float32Array(12 * quadCount), 3).setUsage(T3.DynamicDrawUsage);
  const power = new T3.BufferAttribute(new Float32Array(4 * quadCount), 1).setUsage(T3.DynamicDrawUsage);
  const coords = new Float32Array(8 * quadCount);
  const index = new Uint16Array(6 * quadCount);
  for (let j = 0; j < quadCount; j++) {
    const k = j * 4;
    index.set([k, k + 1, k + 2, k, k + 2, k + 3], j * 6);
    coords.set([0, 0, 1, 0, 1, 1, 0, 1], j * 8);
  }
  geometry.setAttribute("position", positions);
  geometry.setAttribute("uv", new T3.BufferAttribute(coords, 2));
  geometry.setAttribute("frontPower", power);
  geometry.setIndex(new T3.BufferAttribute(index, 1));
  geometry.boundingSphere = new T3.Sphere(new T3.Vector3(0, 5, 0), 9);
  mat.forceSinglePass = true;
  mat.side = T3.DoubleSide;
  mat.fragmentNode = wgslFn2(splinter)({ st: uv(), brightness: attribute2("frontPower", "float") });
  const mesh = new T3.Mesh(geometry, mat);
  mesh.name = "Vesper | pressure fronts";
  mesh.renderOrder = 7;
  mesh.layers.set(2);
  const view = new T3.Vector3(), start = new T3.Vector3(), delta = new T3.Vector3(), across = new T3.Vector3();
  return {
    mesh,
    draw(t, camera, origin) {
      let count = 0;
      view.subVectors(camera.position, origin);
      mesh.visible = view.lengthSq() > 0.68 * 0.68;
      view.normalize();
      for (const hit of timing.hits) {
        const u = (t - hit.t) / 0.54;
        if (u < 0 || u >= 1) continue;
        const seed = (hit.i + 1) * 17 % 971;
        for (let j = 0; j < 14; j++) {
          const h = hash(seed + j * 37), g = hash(seed + j * 37 + 1);
          const spin = j * 2.4 + g * 0.71 + u * 5 * timing.art.windSpeed;
          const x = Math.cos(spin), z = Math.sin(spin);
          const r = (0.46 + 0.52 * h) * 0.42 * 8 * timing.art.funnelRadius;
          start.set(x * r, (g + u) * 5, -z * r);
          delta.set(-z - x, 0.5, z - x).multiplyScalar(0.3 + h);
          across.crossVectors(delta, view).normalize().multiplyScalar(0.084);
          const strength = (1.1 + g * 5.3) * (1 - u) * (1 - u);
          for (let k = 0; k < 4; k++) {
            const sign = k < 2 ? -1 : 1;
            const along = k === 1 || k === 2 ? 1 : 0;
            positions.setXYZ(
              count,
              start.x + along * delta.x + across.x * sign,
              start.y + along * delta.y + across.y * sign,
              start.z + along * delta.z + across.z * sign
            );
            power.setX(count++, strength);
          }
        }
      }
      geometry.setDrawRange(0, count * 1.5);
      positions.needsUpdate = power.needsUpdate = count > 0;
      mesh.visible &&= count > 0;
    }
  };
}

// gallery:optics.ts
import * as T4 from "three/webgpu";
import {
  cameraFar,
  cameraPosition as cameraPosition3,
  cameraProjectionMatrix,
  cameraProjectionMatrixInverse,
  cameraViewMatrix,
  cameraWorldMatrix,
  positionGeometry as positionGeometry2,
  screenSize,
  screenUV,
  uniform as uniform3,
  vec4,
  viewportTexture,
  wgslFn as wgslFn3
} from "three/tsl";
var arena = (
  /* wgsl */
  `
fn vesperFog(uv:vec2f,scene:vec3f,z:f32,far:f32,ro:vec3f,invProj:mat4x4f,invView:mat4x4f,t:f32) -> vec4f {
  let ray=invProj*vec4f(2.*uv.x-1.,1.-2.*uv.y,0.,1.);
  let q=(ro+(invView*vec4f(ray.xyz*(z/max(.00001,-ray.z)),0.)).xyz)*vec3f(1.,1.,-1.);
  let gate=smoothstep(0.,1.03,t)*(1.-smoothstep(6.88,8.96,t));
  let sky=z>=far*.999;
  let zone=select(mix(.44,1.,exp2(-dot(q,q)*.00046)),1.,sky);
  var c=scene*(1.-vec3f(.29,.345,.28)*gate*zone);
  if(!sky){
    let a=t-1.68;
    let r=length(q.xz);
    let d2=dot(q,q);
    let x=smoothstep(-.032,.006,a)*exp(-max(0.,a)*5.6);
    let core=exp2(-d2*.014)*smoothstep(-.28,.03,a)*gate;
    let h=exp2(-abs(q.y)*.68);
    let wave=exp2(-abs(r-max(a,0.)*31.)*1.92)*h*smoothstep(-.01,.01,a)*(1.-smoothstep(.19,.68,a));
    let theta=atan2(q.z,q.x)-t*7.45;
    let swirl=pow(saturate(.47+.53*sin(theta*3.+r*1.21+sin(r*4.+t*3.3))),3.);
    let glow=core*(.18+.34*swirl)+wave*1.26+x*exp2(-.005*d2)*1.47;
    // The shared wet floor already receives the reflected volume and the
    // point light. Restrict the additional glow to the affected surface.
    let contact=exp2(-abs(q.y)*1.52)*(1.-smoothstep(6.,12.,r));
    c+=(.39+min(vec3f(2.),c*4.))*vec3f(1.5,.122,.027)*glow*contact*.22;
  }
  return vec4f(c,1.);
}
`
);
var wake = (
  /* wgsl */
  `
fn vesperWake(uv:vec2f,depth:f32,res:vec2f,origin:vec3f,hero:vec3f,proj:mat4x4f,view:mat4x4f,
  t:f32,game:f32,impact:f32,distortion:f32,first:vec4f,second:vec4f,scene:texture_2d<f32>,sceneS:sampler) -> vec4f {
  let aspect=vec2f(res.x/res.y,1.);
  let p=uv*aspect;
  let matrix=proj*view;
  let focal=proj[1][1]*.5;
  let centre=projectEye(origin,matrix,aspect);
  var offset=vec2f(0.);
  if(t>1.1 && t<1.765){
    let h=1.98+25.*(1.-max(0.,(t-1.14)/.54));
    let path=dropPath(h);
    let head=origin+vec3f(path.x,h,-path.y);
    let power=6.4*saturate((t-1.1)/.12)*saturate((1.765-t)/.085);
    let a=projectEye(head,matrix,aspect);
    let b=projectEye(head+vec3f(0.,2.56,0.),matrix,aspect);
    offset+=current(p,depth,a,b,vec4f(3.63,power,t*20.,.71),focal);
  }
  if(first.y>.08) {offset+=current(p,depth,centre,centre,first,focal);}
  if(second.y>.08) {offset+=current(p,depth,centre,centre,second,focal);}
  var result=uv;
  if(impact>=0. && impact<.45 && centre.z>.3) {
    let u=saturate(impact/.45);
    let rr=min(1.6,13.5*focal/centre.z);
    let r=rr*(1.-sq(1.-u));
    let strength=.039*sq(1.-u);
    let delta=p-centre.xy;
    let dist=length(delta)+1e-5;
    let n=delta/dist;
    let x=(dist-r)/max(rr*.16,.012);
    result-=n/aspect*(x*exp(-x*x)*2.33*strength);
    if(strength>.004 && r>.02) {
      let ratio=dist/r;
      if(ratio<1.1 && ratio>.21) {
        let phase=17.*game;
        let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
        let edge=(ratio-.78+.057*curl)*6.;
        let fade=smoothstep(.004,.039,strength)*smoothstep(.026,.135,r);
        offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
      }
    }
  }
  let edgeDist=min(uv,1.-uv)*aspect;
  var gain=smoothstep(.001,.036,min(edgeDist.x,edgeDist.y));
  let actor=projectEye(hero+vec3f(0.,.74,0.),matrix,aspect);
  if(actor.z>.25){
    let scale=vec2f(1.,.49)/max(.005,min(.226,.57*focal/actor.z));
    let nearActor=(p-actor.xy)*scale;
    gain*=smoothstep(.61,1.26,min(length(nearActor),length(nearActor+offset*scale)));
  }
  result+=(offset/aspect)*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
  return textureSampleLevel(scene,sceneS,clamp(mix(uv,result,distortion),vec2f(0.),vec2f(1.)),0.);
}
${common}

fn projectEye(pos:vec3f,m:mat4x4f,aspect:vec2f) -> vec3f {
  let clip=m*vec4f(pos,1.);
  let xy=.5+vec2f(.5,-.5)*clip.xy/max(.00001,clip.w);
  return vec3f(xy*aspect,clip.w);
}
fn current(p:vec2f,depth:f32,a:vec3f,b:vec3f,shape:vec4f,focal:f32) -> vec2f {
  if(a.z<.65 || b.z<.45 || shape.y<.08){return vec2f(0.);}
  let ra=min(.38,shape.x*focal/a.z);
  let rb=min(.38,shape.x*focal/b.z);
  let bound=max(ra,rb);
  if(bound<.004 || any(abs(p-.5*(a.xy+b.xy))>.5*abs(a.xy-b.xy)+bound)){return vec2f(0.);}
  let strength=min(.024,min(1.96*shape.y/1080.,.29*bound))*saturate((a.z-.65)/1.65);
  let ab=b.xy-a.xy;
  let u=saturate(dot(p-a.xy,ab)/max(1e-7,dot(ab,ab)));
  let v=(p-a.xy-ab*u)/max(.002,mix(ra,rb,u));
  let rr=dot(v,v);
  if(rr>=1.){return vec2f(0.);}
  let front=1./mix(1./a.z,1./b.z,u)-shape.x*.72;
  let exposed=smoothstep(front-.54,front+.23,depth);
  let radial=sqrt(max(1e-7,rr));
  let n=v/radial;
  let clock=shape.z;
  let swirl=sin(6.4*v.x+3.6*v.y+u*11.+clock*1.3)*cos(5.8*v.y-2.2*v.x+clock*.87);
  let wave=radial-shape.w+.082*swirl;
  let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*sq(wave-.225));
  let heat=sin(17.*v.y+u*31.+clock*1.84+swirl*2.)*.38+.62*swirl;
  let gate=smoothstep(.083,shape.w*.71,radial)*(1.-smoothstep(.78,1.,radial));
  return (n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*strength*(1.-.28*u);
}
`
);
function screenPass(name, order, fragment2) {
  const material = new T4.MeshBasicNodeMaterial();
  material.vertexNode = vec4(positionGeometry2.xy, 0, 1);
  material.fragmentNode = fragment2;
  material.fog = false;
  material.transparent = true;
  material.depthWrite = material.depthTest = false;
  material.blending = T4.NoBlending;
  const mesh = new T4.Mesh(new T4.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.layers.set(2);
  mesh.name = "Vesper | " + name;
  return mesh;
}
function createOptics(centre, time, distanceZ, timing) {
  const before = viewportTexture();
  const after = viewportTexture();
  const hero = uniform3(new T4.Vector3());
  const game = uniform3(0);
  const impact = uniform3(-1);
  const first = uniform3(new T4.Vector4());
  const second = uniform3(new T4.Vector4());
  const environment = screenPass(
    "storm shadow",
    1,
    wgslFn3(arena)({
      uv: screenUV,
      scene: before.rgb,
      z: distanceZ,
      far: cameraFar,
      ro: cameraPosition3.sub(centre),
      invProj: cameraProjectionMatrixInverse,
      invView: cameraWorldMatrix,
      t: time
    })
  );
  const air2 = screenPass(
    "refraction",
    90,
    wgslFn3(wake)({
      uv: screenUV,
      depth: distanceZ,
      res: screenSize,
      origin: centre,
      hero,
      proj: cameraProjectionMatrix,
      view: cameraViewMatrix,
      t: time,
      game,
      impact,
      distortion: uniform3(timing.art.airDistortion),
      first,
      second,
      scene: after,
      sceneS: after
    })
  );
  return {
    environment,
    air: air2,
    before,
    after,
    draw(f, t) {
      hero.value.copy(f.hero);
      game.value = f.marks.game?.x ?? t;
      const sinceImpact = t - timing.land.t;
      impact.value = sinceImpact < 0 ? -1 : 9e-3 + sinceImpact + 0.32 * (1 - Math.exp(-48 * sinceImpact));
      first.value.set(0, 0, 0, 0);
      second.value.set(0, 0, 0, 0);
      for (const h of timing.hits) {
        const age = t - h.t;
        if (age < 0 || age > 0.54) continue;
        const phase = Math.min(1, age / 0.54 * 1.16);
        const span = (0.23 + phase * (2 - phase)) * 8 * 1.58;
        const shock = 7.4 * (1 - phase * phase);
        const slot = h.i % 2 === 0 ? first : second;
        slot.value.set(span, shock, (h.i + 1) * 17 % 971 + age * 22, 0.48 + 0.18 * phase);
      }
      air2.visible = timing.art.airDistortion > 0 && t > 1.1 && (impact.value < 0.45 || first.value.y > 0.08 || second.value.y > 0.08);
    }
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "funnelRadius",
    label: "Funnel radius",
    min: 0.7,
    max: 1.3,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.2
  },
  {
    id: "windSpeed",
    label: "Wind rotation",
    min: 0.6,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.2
  },
  {
    id: "cloudDensity",
    label: "Storm cloud density",
    min: 0.25,
    max: 1.75,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.2
  },
  {
    id: "coreHeat",
    label: "Flame intensity",
    min: 0.2,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.2
  },
  {
    id: "cinderSize",
    label: "Cinder size",
    min: 0,
    max: 2,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 2.2
  },
  {
    id: "scarRadius",
    label: "Scorch radius",
    min: 0.5,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.51
  },
  {
    id: "airDistortion",
    label: "Air refraction",
    min: 0,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.71
  },
  ...castControls
];
async function loadGrain() {
  const response = await fetch(assetUrl("fx/eye/VesperNoise.bytes"));
  if (!response.ok) throw new Error("VesperNoise " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length !== 112 ** 3 * 2) throw new Error("Invalid Vesper noise volume");
  const grain = new T5.Data3DTexture(bytes, 112, 112, 112);
  grain.name = "Vesper | billows";
  grain.format = T5.RGFormat;
  grain.wrapS = grain.wrapT = grain.wrapR = T5.RepeatWrapping;
  grain.minFilter = grain.magFilter = T5.LinearFilter;
  grain.needsUpdate = true;
  return grain;
}
function premultiplied() {
  const m = new T5.MeshBasicNodeMaterial();
  m.transparent = true;
  m.depthWrite = false;
  m.fog = false;
  m.blending = T5.CustomBlending;
  m.blendSrc = T5.OneFactor;
  m.blendDst = T5.OneMinusSrcAlphaFactor;
  return m;
}
async function create(h) {
  const renderer = h.renderer;
  const [grain, scoreMap] = await Promise.all([
    loadGrain(),
    new PackLoader().loadAsync(assetUrl("fx/eye/T_FX_GroundScar.png"))
  ]);
  scoreMap.wrapS = scoreMap.wrapT = T5.RepeatWrapping;
  scoreMap.minFilter = T5.LinearMipmapNearestFilter;
  const timing = timeline(h);
  const { funnelRadius, windSpeed, cloudDensity, coreHeat } = timing.art;
  const storm = uniform4(new T5.Vector4(funnelRadius, windSpeed, cloudDensity, coreHeat));
  const field = await createFlow(renderer, grain, timing).catch((error) => {
    grain.dispose();
    scoreMap.dispose();
    throw error;
  });
  const eye = new T5.Group();
  eye.name = "Vesper | Storm eye";
  const centre = uniform4(new T5.Vector3());
  const time = uniform4(0);
  const noise = texture3D(grain);
  const cloud = texture3D(field.cloud);
  const depth = viewportDepthTexture();
  const copies = /* @__PURE__ */ new Set();
  const distanceZ = perspectiveDepthToViewZ(depth.r, cameraNear, cameraFar2).negate();
  const airMat = premultiplied();
  airMat.depthTest = false;
  airMat.side = T5.BackSide;
  airMat.fragmentNode = wgslFn4(air)({
    roWS: cameraPosition4.sub(centre),
    deltaWS: positionWorld2.sub(cameraPosition4),
    viewZ: positionView.z,
    sceneZ: distanceZ,
    pixel: screenCoordinate,
    t: time,
    storm,
    grain: noise,
    grainS: noise,
    grid: cloud,
    gridS: cloud
  });
  const shell = new T5.Mesh(new T5.BoxGeometry(60, 48, 60), airMat);
  shell.name = "Vesper | storm eye";
  shell.position.y = 19.4;
  shell.renderOrder = 39;
  shell.onAfterRender = () => {
    copies.add(depth.value);
  };
  eye.add(shell);
  const motes = createMotes(premultiplied(), time, centre, timing);
  const scar = createScar(premultiplied(), scoreMap, centre, timing);
  const fronts = createFronts(premultiplied(), timing);
  const optics = createOptics(centre, time, distanceZ, timing);
  optics.environment.onAfterRender = () => {
    copies.add(depth.value).add(optics.before.value);
  };
  optics.air.onAfterRender = () => {
    copies.add(optics.after.value);
  };
  eye.add(motes.mesh, scar.mesh, fronts.mesh, optics.environment, optics.air);
  h.root.add(eye);
  const source = h.at(0.5);
  const origin = source.marks.eye ?? source.aim;
  eye.position.copy(origin);
  centre.value.copy(origin);
  const lamp = h.state.lamps.value.elements;
  const rgb = h.state.colors.value.elements;
  return {
    draw(f) {
      const t = f.marks.eyeTime ? f.marks.eyeTime.x + (f.t - h.at(f.t).t) : f.t;
      eye.visible = t > 0 && t < END;
      if (!eye.visible) {
        rgb[0] = rgb[1] = rgb[2] = 0;
        return;
      }
      time.value = t;
      field.seek(t);
      motes.draw(t);
      scar.draw(t);
      fronts.draw(t, f.camera, origin);
      optics.draw(f, t);
      const a = t - FALL;
      const release = T5.MathUtils.smoothstep(t, 1.11, FALL);
      lamp[0] = origin.x;
      lamp[1] = origin.y + 2.1 + 22.9 * (1 - release);
      lamp[2] = origin.z;
      lamp[3] = 1 / (19 * 19);
      const intensity = (8.1 + Math.sin(t * 16) * 1.09 + (a >= 0 ? 38 * Math.exp(-a * 6) : 0)) * T5.MathUtils.clamp((7.97 - t) / 1.1, 0, 1) * Math.min(1, t * 1.52);
      rgb[0] = intensity * coreHeat;
      rgb[1] = 0.155 * intensity * coreHeat;
      rgb[2] = 0.048 * intensity * coreHeat;
    },
    dispose() {
      eye.removeFromParent();
      for (const mesh of [shell, motes.mesh, scar.mesh, fronts.mesh, optics.air, optics.environment]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      scoreMap.dispose();
      for (const texture2 of copies) texture2.dispose();
      copies.clear();
      field.dispose();
      grain.dispose();
    }
  };
}
export {
  create,
  parameters
};
