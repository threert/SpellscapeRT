// ThreeRT VFX · Signal Barrage · https://vfx.threert.dev/signal-barrage
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:index.ts
import { PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "scan/" + name;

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
import * as T10 from "three/webgpu";

// gallery:filter.ts
import * as T2 from "three/webgpu";
import {
  cameraProjectionMatrixInverse,
  cameraWorldMatrix,
  positionLocal,
  screenUV as screenUV2,
  uniform,
  vec4,
  viewportTexture,
  wgslFn as wgslFn2
} from "three/tsl";

// gallery:landmark.ts
import * as T from "three/webgpu";
import { attribute, cameraPosition, normalWorld, positionWorld, screenUV, wgslFn } from "three/tsl";
function edgeDistances(g) {
  const vertices = g.getAttribute("position"), tris = g.index;
  if (!tris) return false;
  const data = new Float32Array(vertices.count * 8).fill(1e3);
  const a = new T.Vector3(), b = new T.Vector3(), r = new T.Vector3();
  const faces = [];
  for (let i = 0; i < tris.count; ) {
    const first = tris.getX(i);
    faces.length = 0;
    faces.push(first, tris.getX(i + 2));
    while (i < tris.count && tris.getX(i) === first) {
      faces.push(tris.getX(i + 1));
      i += 3;
    }
    for (let e = 0; e < Math.min(faces.length, 8); e++) {
      a.fromBufferAttribute(vertices, faces[e]);
      b.fromBufferAttribute(vertices, faces[(e + 1) % faces.length]).sub(a).normalize();
      for (const v of faces) {
        const d = r.fromBufferAttribute(vertices, v).sub(a).cross(b).length();
        data[4 * v + e % 4 + (e < 4 ? 0 : vertices.count * 4)] = d;
      }
    }
  }
  g.setAttribute("scPlaneA", new T.BufferAttribute(data.subarray(0, vertices.count * 4), 4));
  g.setAttribute("scPlaneB", new T.BufferAttribute(data.subarray(vertices.count * 4), 4));
  return true;
}
var landmark = wgslFn(`
fn scLandmark(p:vec3f,n:vec3f,eye:vec3f,e0:vec4f,e1:vec4f,st:vec2f,params:vec4f,sweep:f32,original:vec3f)->vec4f {
    let dl=st.y-sweep;
    let pulse=saturate(1.+dl/.28)*step(dl,0.);
    let e=min(e0/max(fwidth(e0),vec4f(.0001)),e1/max(fwidth(e1),vec4f(.0001)));
    let rim=min(min(e.x,e.y),min(e.z,e.w));
    let edge=1.-smoothstep(.12,1.33,rim)+.29*exp2(-rim*.56);
    let grid=p*vec3f(.1,.1,-.1);
    let footprint=max(fwidth(grid),vec3f(.0001));
    let d=abs(fract(grid+vec3f(.5))-vec3f(.5))/footprint;
    let wire=(vec3f(1.)-smoothstep(vec3f(.07),vec3f(.78),d))*
              smoothstep(vec3f(.004),vec3f(.027),footprint)*
              (vec3f(1.)-smoothstep(vec3f(.15),vec3f(.45),footprint))*(vec3f(1.)-n*n);
    let cell=max(wire.x,max(wire.y,wire.z));
    let pin=dot(wire,wire.yzx);
    let t=dot(grid,vec3f(.12,.065,.09))-params.y*.77;
    let signal=exp2(-fract(t)*24.);
    let toCore=vec3f(0.,185.,-834.4)-p;
    let lit=saturate(dot(n,normalize(toCore)))/(1.+dot(toCore,toCore)*.00002);
    let steel=vec3f(.003,.013,.035)+vec3f(.025,.093,.15)*(.18+lit+abs(dot(n,normalize(p-eye)))*.16);
    let data=vec3f(.33,1.,1.65)*(edge*(.53+.82*signal)+cell*(.135+.43*signal)+pin*.86);
    let beam=vec3f(.64,1.,1.54)*(exp(-abs(dl)*298.)+.136*exp(-abs(dl)*36.));
    return vec4f(mix(original,steel+data*(1.+2.3*pulse*pulse)+beam,params.x),1.);
}
`);
function makeLandmark(h, params, sweep, original) {
  const base = h.scene.children.find((o2) => o2 instanceof T.Mesh && o2.material.name === "Landmark");
  if (!(base instanceof T.Mesh)) return;
  const geo = base.geometry.clone();
  if (!edgeDistances(geo)) {
    geo.dispose();
    return;
  }
  const m = new T.NodeMaterial();
  m.name = "Scan • landmark";
  m.transparent = true;
  m.blending = T.NoBlending;
  m.depthWrite = false;
  m.fog = false;
  m.fragmentNode = landmark(
    positionWorld,
    normalWorld,
    cameraPosition,
    attribute("scPlaneA", "vec4"),
    attribute("scPlaneB", "vec4"),
    screenUV,
    params,
    sweep,
    original
  );
  const mesh = new T.Mesh(geo, m);
  mesh.name = "Scan | Landmark";
  mesh.renderOrder = -80;
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(base.matrixWorld);
  mesh.layers.set(2);
  mesh.frustumCulled = false;
  h.root.add(mesh);
  return {
    setVisible(active) {
      mesh.visible = active && base.visible;
      if (mesh.visible) mesh.matrix.copy(base.matrixWorld);
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      m.dispose();
    }
  };
}

// gallery:filter.ts
var scan = wgslFn2(`
fn scPostScan(source: texture_2d<f32>, bilinear: sampler, zTex: texture_depth_2d, st: vec2f,
              invProj: mat4x4f, eye: mat4x4f, params: vec4f, sweep: f32,
              marksA: mat4x4f, marksB: mat4x4f, gridGain: f32) -> vec4f {
    let strength = params.x;
    let clock = params.y;
    let jump = params.z * .36;
    let resolution = vec2f(textureDimensions(source));
    let resScale = resolution.y / 1080.;
    let original = textureSampleLevel(source, bilinear, st, 0.).rgb;
    let uv0 = vec2f(st.x, 1. - st.y);
    let pixel = uv0 * resolution;
    let block = max(26. * resScale, 2.);
    let tick = floor(clock * 22.);
    var coord = uv0;
    var src = original;
    if (jump > .001) {
        let slab = floor(pixel.y / block);
        let rs = scNoise(vec2f(slab, tick * 1.37));
        let slabOn = step(1.-jump*.85, scNoise(vec2f(slab*3.1+5.,tick)));
        coord.x += (rs-.5)*.24*jump*slabOn;
        let level = floor(3.*scNoise(floor(pixel / (block*vec2f(8.,4.))) + vec2f(tick*.71)));
        let size = block * vec2f(2.,1.) * exp2(level);
        let cell = floor(coord*resolution/size);
        let cellOn = step(1.-jump, scNoise(cell + vec2f(tick*13.7 + level*9.)));
        let mosaic = (cell+vec2f(.5))*size/resolution;
        let offset = vec2f(scNoise(cell.yx + vec2f(tick)),scNoise(cell + vec2f(3.3+tick))) - vec2f(.5);
        coord = mix(coord, mosaic+offset * (.12*jump) * vec2f(1.,.6), cellOn);
        let col = floor(pixel.x/(block*1.5));
        let smear = step(1. - jump*.35, scNoise(vec2f(col, tick*2.3)));
        let row = (floor(coord.y*resolution.y/(block*5.))+.5)*block*5./resolution.y;
        coord.y = mix(coord.y, row+(scNoise(vec2f(col,tick))-.5)*.24*jump, smear*.8);
        coord = saturate(coord);
        let split = vec2f(.008*jump,0.);
        let sampleUV = vec2f(coord.x,1.-coord.y);
        src = vec3f(textureSampleLevel(source,bilinear,sampleUV+split,0.).r,
                    textureSampleLevel(source,bilinear,sampleUV,0.).g,
                    textureSampleLevel(source,bilinear,sampleUV-split,0.).b);
    }
    let zUV = vec2f(coord.x,1.-coord.y);
    let raw = scRaw(zTex,zUV,resolution);
    let reversed = invProj[2][3] > 0.;
    let sky = select(raw >= .99999, raw <= .00001, reversed);
    let view = invProj * vec4f(coord * 2. - vec2f(1.), raw, 1.);
    let pos = (eye * vec4f(view.xyz/max(view.w,1.e-8), 1.)).xyz;
    let hand = vec3f(1.,1.,-1.);
    let p = pos*hand;
    let ray = p-eye[3].xyz*hand;
    let dist = length(ray);
    let dir = ray / max(dist, 1.e-4);
    let pixelAngle = 2.*abs(invProj[1][1])/resolution.y;
    let delta = st.y - sweep;
    let core = exp(-delta*delta/(.00155*.00155));
    let glow = exp(-abs(delta)/.035);
    let tail = select(0., saturate(1.+delta/.28), delta < 0.);
    let trail = tail*tail;
    let px = max(.91*resScale, .501);
    let o = vec2f(px)/resolution;
    let lin = vec2f(invProj[2][3],invProj[3][3]);
    let z0 = view.w;
    let z1 = scRaw(zTex,zUV+o,resolution)*lin.x + lin.y;
    let z2 = scRaw(zTex,zUV+vec2f(-o.x,o.y),resolution)*lin.x + lin.y;
    let z3 = scRaw(zTex,zUV-o,resolution)*lin.x + lin.y;
    let z4 = scRaw(zTex,zUV+vec2f(o.x,-o.y),resolution)*lin.x + lin.y;
    let zm = max(max(max(z1,z2),max(z3,z4)), max(z0,1.e-7));
    let foot = zm * max(px*pixelAngle,1.e-6);
    let crease = (abs(z1+z3-2.*z0)+abs(z2+z4-2.*z0))/foot;
    let jump2 = (abs(z1-z3)+abs(z2-z4))/foot;
    var edge = saturate(smoothstep(.42,1.26,crease) + smoothstep(5.,10.,jump2)*step(.21,crease));
    let nearest = 1./zm;
    let fade = saturate(nearest/6.3);
    edge *= (.85*saturate(1.-nearest/320.)+.15)*fade*fade;

    let footprint = fwidth(p);
    let n = normalize(cross(dpdy(p),dpdx(p))+vec3f(1.e-9));
    let weights = n*n*n*n;
    let tw = weights / dot(weights,vec3f(1.));
    var fine = 0.;
    if (!sky && dist < 139.5) {
        fine = tw.x * scSurface(p.yz,footprint.yz,clock) +
               tw.y * scSurface(p.xz,footprint.xz,clock) +
               tw.z * scSurface(p.xy,footprint.xy,clock);
        fine *= saturate(1.-dist/139.5)*smoothstep(2.9,5.4,dist)*(1.-saturate(jump*1.5));
    }

    let origin = eye[3].xyz*hand-vec3f(14.,.06,14.);
    // The source capture carries the lattice through the reflecting water and
    // distant rocks. The nearby actor still masks the field and catches its rim.
    let wet = 1.-smoothstep(.025,.24,abs(p.y));
    let close = (1.-smoothstep(6.,13.,dist))*(1.-wet);
    let occl = select(1.e6,dist-.05,!sky && close>.5);
    let lattice = max(scLattice(origin,dir,occl,pixelAngle,clock),
                  max(scLattice(origin.yzx,dir.yzx,occl,pixelAngle,clock),
                      scLattice(origin.zxy,dir.zxy,occl,pixelAngle,clock)));

    var exempt = 0.;
    if (!sky) {
        for (var i=0; i<4; i++) {
            let a = marksA[i];
            let b = marksB[i];
            exempt = max(exempt, max(a.w*(1.-smoothstep(3.15,4.2,distance(a.xyz,pos))),
                                     b.w*(1.-smoothstep(3.15,4.2,distance(b.xyz,pos)))));
        }
    }

    let lum = dot(src,vec3f(.2126,.7152,.0722))*1.35;
    let gray = pow(saturate(lum),1.15);
    let shadow = vec3f(.010,.045,.16);
    let mid = vec3f(.035,.19,.55);
    let high = vec3f(.36,.68,1.);
    var graded = select(mix(mid,high,gray*2.-1.),mix(shadow,mid,gray*2.),gray<.5);
    graded *= vec3f(.47,.79,.60);
    graded += vec3f(.063,.31,.44)*min(1.55,lum)+clamp(lum-1.,0.,1.7)*high*.58;
    graded = mix(graded,src*1.35*(mid+vec3f(.6)),.22);
    // The shared stage grades each channel separately. Match the cold near-
    // black floor and preserve the pale highlights of the scan palette.
    let exposure = mix(vec3f(.84,.80,.72),vec3f(1.12,1.04,.99),smoothstep(.05,.34,gray));
    var rgb = mix(src,graded*exposure,.92*strength);
    rgb = mix(rgb,src*1.7,exempt*.9*strength);
    let gap = max(abs(z1-z3),abs(z2-z4))/max(zm,1.e-6);
    let silhouette = smoothstep(.045,.21,gap);
    let crowd = saturate(1.-.5*fwidth(z0)/max(foot,.00001));
    let response = (.14+.24*smoothstep(1.2,6.,jump2)+.62*silhouette)*mix(.63,1.,max(crowd,silhouette));
    let run = .5+.5*sin(dot(p,vec3f(3.4,5.5,4.1))-clock*6.);
    let echo = smoothstep(.91,.99,run)*saturate(1.-dist*.012);
    let contour = edge*response*(.012+.72*(1.-smoothstep(5.2,9.,nearest)))*(.74+echo*.66+trail*1.36);
    let ice = vec3f(.45,.85,1.)*.95*vec3f(.26,.74,1.04);
    var add = mix(ice,vec3f(1.,.42,.08)*2.6*.24,exempt)*contour;
    add += vec3f(.25,.65,1.) * params.w * vec3f(.49,1.15,1.55)*fine*(.035+.16*close)*(1.+trail*3.66)*(1.-exempt);
    add += (vec3f(.54,.78,.94)*.7*lattice.x + vec3f(.87,.95,1.)*1.27*lattice.y)*gridGain;
    let dx = fract(uv0.x*83.);
    let ticks = (1.-smoothstep(.03,.12,abs(dx-.5)))*exp(-abs(delta)*103.);
    let edgeBar = exp(-abs(delta+.015)*1540.)*step(.45,dx);
    let beam = vec3f(.55,.9,1.)*3.2;
    add += beam*vec3f(.72,.85,.83)*(core*.60+glow*.137+ticks*.36+edgeBar*.42);
    rgb += add*strength;
    let vig = smoothstep(.55,1.4,length((uv0-vec2f(.5))*2.));
    rgb = mix(rgb,rgb*vec3f(.10,.22,.5),vig*.55*strength);
    let sl = .5+.5*sin(pixel.y*3.14159265/max(3.*resScale,1.));
    rgb *= 1.-.026*sl*strength;
    rgb += vec3f((scNoise(pixel+vec2f(fract(clock)*71.))-.5)*.008*strength);
    if (jump > .001) {
        let fl = step(1.-jump*.12, scNoise(floor(pixel/(vec2f(3.,1.)*block))+vec2f(tick*5.1)));
        rgb += beam*(.12*fl*strength);
    }
    return vec4f(mix(original,max(rgb,vec3f(0.)),saturate(strength*4.)),1.);
}

fn scNoise(p: vec2f) -> f32 {
    var v = fract(p.xyx*.1031);
    v += vec3f(dot(v,v.yzx+vec3f(33.33)));
    return fract((v.x+v.y)*v.z);
}

fn scRaw(tex: texture_depth_2d, uv: vec2f, size: vec2f) -> f32 {
    return textureLoad(tex,vec2i(clamp(uv*size,vec2f(0.),size-vec2f(1.))),0);
}

fn scSurface(q: vec2f, footprint: vec2f, clock: f32) -> f32 {
    let uv = q/1.5;
    let px = max(footprint/1.5,vec2f(.0001));
    let d = abs(fract(uv+vec2f(.5))-vec2f(.5))/px;
    let l = (vec2f(1.)-smoothstep(vec2f(.12),vec2f(.97),d))*(vec2f(1.)-smoothstep(vec2f(.048),vec2f(.23),px));
    let signal = fract(uv.yx*.11+floor(uv+vec2f(.5))*vec2f(.452,.317)-clock*vec2f(.64,.49));
    let tracer = exp2(-signal*51.);
    let ink = l*(vec2f(.31)+1.35*tracer)*min(vec2f(1.),vec2f(.41)+vec2f(.035)/max(footprint,vec2f(.0001)));
    let pin = exp2(-dot(d,d)*.66)*(1.-smoothstep(.036,.12,max(px.x,px.y)));
    return max(ink.x,ink.y) + pin*(.62+2.1*max(tracer.x,tracer.y));
}

fn scLattice(o: vec3f, d: vec3f, occl: f32, pixelAngle: f32, clock: f32) -> vec2f {
    var result = vec2f(0.);
    if (abs(d.x) < .0001) { return result; }
    let base = floor(o.x/28.);
    let lb = vec2f(d.x*d.x)+d.yz*d.yz;
    let scale = abs(d.x)*inverseSqrt(lb);
    for (var k=0; k<9; k++) {
        let plane = (base+select(-f32(k),f32(k)+1.,d.x>0.))*28.;
        let t = (plane-o.x)/d.x;
        if (t > 190.) { break; }
        let p = o+d*t;
        let dc = round(p.yz/28.)*28.-p.yz;
        let dist = abs(dc)*scale;
        let tt = vec2f(t)+dc*d.yz/lb;
        let px = max(tt,vec2f(.000001))*pixelAngle;
        let w = max(vec2f(.025),px*.6);
        let core = (vec2f(1.)-smoothstep(w,w+px,dist))*saturate(vec2f(.025)/w);
        let glow = exp(-dist/max(vec2f(.4),px*2.))*.05;
        let seen = step(vec2f(0.),tt)*step(tt,vec2f(occl))*saturate(vec2f(1.)-tt/190.);
        let phase = fract(p.zy/112.-clock*vec2f(.42,.28)+vec2f(plane*.177));
        let packet = exp2(-phase*53.);
        let line = (core*(vec2f(.23)+2.6*packet)+glow*.58)*seen*seen;
        result.x = max(result.x,max(line.x,line.y));

        let along = dot(dc,d.yz);
        let dn = sqrt(max(dot(dc,dc)-along*along,0.));
        let tn = t+along;
        let radius = max(.2,tn*pixelAngle*1.6);
        let node = exp(-dn*dn/(radius*radius))+.35*exp(-dn/(radius*2.5));
        let ns = step(0.,tn)*step(tn,occl)*saturate(1.-tn/190.);
        result.y = max(result.y, node*ns*(.6+.4*sin(dot(round(p/28.),vec3f(1.4,2.1,3.7))-clock*4.8)));
    }
    return result;
}
`);
var sat = (x) => Math.max(0, Math.min(1, x));
var smooth = (x) => sat(x) ** 2 * (3 - 2 * sat(x));
function scanFilter(h) {
  const strength = h.params.scanStrength ?? 1;
  const jump = h.params.glitchAmount ?? 1;
  const grid = h.params.gridIntensity ?? 1;
  const rate = h.params.sweepRate ?? 1;
  const src = viewportTexture();
  const depth = viewportTexture(screenUV2, null, new T2.DepthTexture(1, 1));
  const params = uniform(new T2.Vector4());
  const sweep = uniform(-1);
  const landmark2 = makeLandmark(h, params, sweep, src.rgb);
  const marksA = uniform(new T2.Matrix4());
  const marksB = uniform(new T2.Matrix4());
  const material = new T2.NodeMaterial();
  material.name = "Scan • opaque depth and colour";
  material.transparent = true;
  material.depthTest = material.depthWrite = material.fog = false;
  material.blending = T2.NoBlending;
  material.vertexNode = vec4(positionLocal.xy, 0, 1);
  material.fragmentNode = scan(
    src,
    src,
    depth,
    screenUV2,
    cameraProjectionMatrixInverse,
    cameraWorldMatrix,
    params,
    sweep,
    marksA,
    marksB,
    uniform(grid)
  );
  const screen = new T2.Mesh(new T2.PlaneGeometry(2, 2), material);
  screen.frustumCulled = false;
  screen.layers.set(2);
  screen.renderOrder = -85;
  screen.name = "Scan | Before transparents";
  h.root.add(screen);
  const sample0 = h.samples.find((s) => s.marks.sweep);
  const timeBias = sample0 ? sample0.marks.sweep.x - sample0.t : 0;
  return {
    src,
    depth,
    draw(f, marks) {
      const stamp = f.marks.sweep;
      const dt = f.t - h.at(f.t).t;
      const age = stamp ? stamp.x + dt : f.t + timeBias;
      const leave = f.t + 1e-6 >= h.release ? sat((f.t - h.release + 1 / 60) / 0.45) : 0;
      const weight = smooth(age / 0.22) * smooth(1 - leave) * strength;
      screen.visible = weight > 5e-4 && f.t >= 0;
      landmark2?.setVisible(screen.visible);
      if (!screen.visible) return;
      const k = age / 0.34;
      const glitch = Math.max(0.9 * sat(k / 0.15) * sat((1 - k) / 0.35), 0.18 * Math.sin(leave * Math.PI));
      const intro = 1 - smooth((age - 0.17) / 1.1);
      params.value.set(weight, age, glitch * jump, 0.16 * (1 + 1.65 * intro) * grid);
      const speed = 0.75 * rate;
      const line = -0.09 + (age - 0.32) % (1.18 / speed + 0.9) * speed;
      sweep.value = rate === 1 && stamp && stamp.y >= -0.09 && stamp.y <= 1.09 ? stamp.y + dt * 0.75 : age < 0.32 ? -1 : line <= 1.09 ? line : 2;
      for (let i = 0; i < 8; i++) {
        const m = marks[i], dst2 = (i < 4 ? marksA : marksB).value.elements, off = i % 4 * 4;
        if (m) m.toArray(dst2, off);
        dst2[off + 3] = m ? 1 : 0;
      }
    },
    dispose() {
      landmark2?.dispose();
      screen.removeFromParent();
      screen.geometry.dispose();
      material.dispose();
      src.value.dispose();
      depth.value.dispose();
    }
  };
}

// gallery:motion.ts
import * as T3 from "three/webgpu";
var V = T3.Vector3;
var tau = Math.PI * 2;
var rad = Math.PI / 180;
var clamp = (x, a, b) => Math.max(a, Math.min(x, b));
var sat2 = (x) => clamp(x, 0, 1);
var mix = (a, b, x) => a + (b - a) * x;
var smooth2 = (a, b, t) => {
  const u = sat2((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
function rand(seed) {
  return () => {
    seed = seed + 1831565813 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function anchor(s) {
  if (s.marks.anchor) return s.marks.anchor;
  const a = s.bones.RightHand, b = s.bones.LeftHand;
  return a && b ? new V().lerpVectors(a, b, 0.5).addScaledVector(s.forward, 0.1) : s.hero.clone().add(new V(0, 1.2, 0)).addScaledVector(s.forward, 0.35);
}
var Path = class {
  times = [];
  points = [];
  add(t, p2) {
    this.times.push(t);
    this.points.push(p2);
  }
  get start() {
    return this.times[0];
  }
  get stop() {
    return this.times[this.times.length - 1];
  }
  get first() {
    return this.points[0];
  }
  get last() {
    return this.points[this.points.length - 1];
  }
  sample(t, p2) {
    if (t <= this.start) return p2.copy(this.first);
    if (t >= this.stop) return p2.copy(this.last);
    let i = 0, j = this.times.length - 1;
    while (j > i + 1) {
      const k = i + j >>> 1;
      if (t < this.times[k]) j = k;
      else i = k;
    }
    const u = (t - this.times[i]) / (this.times[j] - this.times[i]);
    return p2.lerpVectors(this.points[i], this.points[j], u);
  }
};
var Lock = class extends Path {
  release = Infinity;
  hits = 0;
  id;
  constructor(id) {
    super();
    this.id = id;
  }
};
var up = new V(0, 1, 0);
var p0 = new V();
var p1 = new V();
var dst = new V();
var Shot = class {
  id;
  target;
  big = false;
  birth;
  hover;
  flight;
  start;
  control;
  seed;
  endScale;
  back;
  spin;
  hit = Infinity;
  impact = new V();
  wake = Infinity;
  path;
  scales;
  constructor(id, lock, t, start, control, hover, flight, seed, endScale, dest) {
    this.id = id;
    this.target = lock;
    this.birth = t;
    this.start = start;
    this.control = control;
    this.hover = hover;
    this.flight = flight;
    this.seed = seed;
    this.endScale = endScale;
    this.back = start.clone().sub(dest).normalize();
    this.spin = new T3.Quaternion().setFromRotationMatrix(new T3.Matrix4().lookAt(start, dest, up));
  }
  pose(t, out, dir2) {
    if (t >= this.hit) {
      out.copy(this.impact);
      return this.endScale * 1.25;
    }
    const age = Math.max(0, t - this.birth);
    if (this.path && this.scales) {
      this.path.sample(t, out);
      if (dir2) {
        this.path.sample(t - 9e-3, p0);
        this.path.sample(t + 9e-3, p1);
        dir2.subVectors(p1, p0);
      }
      return this.scales.sample(t, p0).x;
    }
    if (age < 1e-6) {
      out.copy(this.start);
      if (dir2) dir2.copy(this.back).negate();
      return 0;
    }
    if (age < this.hover) {
      const a = sat2(age / 0.12);
      const pull = sat2((age - this.hover + 0.14) / 0.14);
      out.copy(this.start).addScaledVector(this.back, pull * pull * 0.15);
      out.y += Math.sin((age + this.seed) * 7) * 0.036;
      if (dir2) dir2.copy(this.back).negate();
      return 0.3 * Math.sin(a * Math.PI * 0.5) * mix(1.5, 1, a);
    }
    const e = sat2((age - this.hover) / this.flight) ** 2.1;
    this.target.sample(t + 1 / 60, dst);
    p0.copy(this.start).addScaledVector(this.back, 0.15).lerp(this.control, e);
    p1.lerpVectors(this.control, dst, e);
    if (dir2) dir2.subVectors(p1, p0);
    out.lerpVectors(p0, p1, e);
    return mix(0.3, this.endScale, e) * mix(1, 1.25, e);
  }
  finalize(h, lastSeen) {
    const nominal = this.birth + this.hover + this.flight;
    this.hit = (lastSeen !== void 0 ? h.samples.find((s) => s.t > lastSeen) : h.samples.find((s) => s.t >= nominal))?.t ?? nominal;
    this.target.sample(this.hit + 1 / 60, this.impact);
    const p2 = new V();
    for (const s of h.samples) {
      if (s.t < this.birth + this.hover || s.t >= this.hit) continue;
      this.pose(s.t, p2);
      if (p2.distanceToSquared(this.start) > 0.24 * 0.24) {
        this.wake = s.t;
        break;
      }
    }
    this.target.hits++;
    this.target.release = Math.max(Number.isFinite(this.target.release) ? this.target.release : 0, this.hit);
  }
};
function distanceScale(scene, dest) {
  return 1 + 2.2 * sat2(((scene.marks.view ?? scene.hero).distanceTo(dest) - 18) / 102);
}
function generate(h, locks) {
  const rng = rand(20240611);
  const shots = [];
  for (const lock of locks) {
    const spin = rng() * tau;
    for (let j = 0; j < 5; j++) {
      const y = 1 - 2 * (j + 0.5) / 5, r = Math.sqrt(1 - y * y), a = j * 2.39996323 + spin;
      const scatter = new V();
      do
        scatter.set(2 * rng() - 1, 2 * rng() - 1, 2 * rng() - 1);
      while (scatter.lengthSq() > 1);
      const dir2 = new V(r * Math.cos(a), y, r * Math.sin(a)).addScaledVector(scatter, 0.25).normalize();
      const birth = h.release + 0.12 + lock.id * 0.1 + j * 0.11;
      const f = h.at(birth), centre = lock.sample(birth, new V());
      const fwd = centre.clone().sub(f.hero).setY(0);
      if (fwd.lengthSq() < 1e-4) fwd.copy(f.forward);
      else fwd.normalize();
      const right = new V().crossVectors(fwd, up);
      const yy = dir2.y * 0.5 + 0.5;
      const wing = (dir2.x >= 0 ? 1 : -1) * mix(0.45, 1, Math.abs(dir2.x));
      const start = f.hero.clone().addScaledVector(up, mix(1.5, 3.6, yy)).addScaledVector(right, wing * 2.8).addScaledVector(fwd, -0.6 - Math.abs(dir2.z) * 0.5);
      const side2 = right.multiplyScalar(dir2.x).addScaledVector(up, 0.35 + 0.65 * yy).normalize();
      const dist = start.distanceTo(centre);
      const control = start.clone().lerp(centre, 0.3).addScaledVector(side2, Math.min(dist * 0.55 * 0.4, 14));
      const shot = new Shot(
        shots.length,
        lock,
        birth,
        start,
        control,
        mix(0.28, 0.42, rng()),
        mix(0.42, 0.58, rng()) * clamp(dist / 25, 1, 1.5),
        10 * rng(),
        distanceScale(f, centre),
        centre
      );
      shot.big = j === 4;
      shot.finalize(h);
      shots.push(shot);
    }
  }
  return shots;
}
function collect(h) {
  const targets = /* @__PURE__ */ new Map();
  const bullets = /* @__PURE__ */ new Map();
  for (const sample of h.samples) {
    const marks = sample.marks;
    for (const [key, p2] of Object.entries(marks)) {
      if (/^target\d+$/.test(key)) {
        const id = Number(key.slice(6));
        if (!targets.has(id)) targets.set(id, new Lock(id));
        targets.get(id).add(sample.t, p2);
      } else if (/^bullet-?\d+$/.test(key)) {
        const id = key.slice(6);
        if (!bullets.has(id)) bullets.set(id, { initial: sample, path: new Path(), scales: new Path() });
        const entry = bullets.get(id);
        entry.path.add(sample.t, p2);
        const scale = marks["scale" + id];
        if (scale) entry.scales.add(sample.t, scale);
      }
    }
  }
  const locks = [...targets.values()].sort((a, b) => a.id - b.id);
  if (!locks.length || !bullets.size) return { locks, shots: generate(h, locks) };
  const shots = [];
  for (const [id, { initial, path, scales }] of bullets) {
    const marks = initial.marks;
    const start = marks["start" + id] ?? path.first;
    const control = marks["control" + id], dest = marks["dest" + id];
    const flight = marks["flight" + id], state = marks["state" + id];
    const eta = dest ? path.start : path.stop;
    const end = dest ?? path.last;
    let lock = locks[0], best = Infinity;
    const tmp = new V();
    for (const l of locks) {
      const d = l.sample(eta, tmp).distanceToSquared(end);
      if (d < best) {
        lock = l;
        best = d;
      }
    }
    const to = dest ?? lock.sample(path.start, new V());
    const bias = state?.x ?? 0;
    const hover = flight?.x ?? (scales.times.find((_, i) => scales.points[i].y > 0.5) ?? path.start + 0.35) - path.start;
    const shot = new Shot(
      shots.length,
      lock,
      path.start - bias,
      start,
      control ?? start.clone().lerp(to, 0.3),
      hover,
      flight?.y ?? Math.max(0.05, path.stop - path.start - hover),
      flight?.z ?? 0,
      state?.y ?? distanceScale(initial, to),
      to
    );
    shot.big = state ? state.z > 0.5 : lock.hits === 4;
    const lastSeen = path.stop;
    if ((!flight || !control) && scales.times.length > 0) {
      shot.path = path;
      shot.scales = scales;
      const next = h.samples.find((s) => s.t > path.stop);
      if (next) {
        path.add(next.t, lock.sample(next.t, new V()));
        scales.add(next.t, new V(shot.endScale * 1.25, 1, 0));
      }
    }
    shot.finalize(h, lastSeen);
    shots.push(shot);
  }
  return { locks, shots };
}

// gallery:wake.ts
import * as T4 from "three/webgpu";
import {
  attribute as attribute2,
  cameraPosition as cameraPosition2,
  cameraProjectionMatrix,
  cameraViewMatrix,
  instanceIndex,
  int,
  screenSize,
  texture,
  varying,
  wgslFn as wgslFn3
} from "three/tsl";
var seeds = [
  [0.066746935, 0.070159509, 0.774765135],
  [0.797490558, 0.827308291, 0.165958795],
  [0.260216365, 0.506004851, 0.230273722],
  [0.215980615, 0.020810885, 0.134833602],
  [0.195091068, 0.887039566, 0.861100614],
  [0.10370226, 0.529583052, 0.358755017],
  [0.580474832, 0.620548323, 0.732496632],
  [0.396251061, 0.24525724, 0.686345072],
  [0.517537587, 0.485390965, 0.252805453],
  [2578939e-9, 0.483912114, 0.447957903],
  [0.711577391, 0.451247726, 0.269952357],
  [0.635241387, 0.294778646, 0.369533596],
  [0.175665564, 0.852200558, 0.644354576],
  [0.441520835, 0.496696843, 0.030103535],
  [0.711404492, 0.067259654, 0.930664437],
  [0.094811659, 0.418076055, 0.339879563]
];
function particles() {
  const pos2 = [], norm = [], uv2 = [], attr = [], idx = [];
  const axes = [
    [0, 0, 1],
    [0, 0, -1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0]
  ];
  for (const [j, s] of seeds.entries()) {
    for (const axis2 of axes) {
      const n = new T4.Vector3().fromArray(axis2);
      const a = n.y !== 0 ? new T4.Vector3(1, 0, 0) : new T4.Vector3(0, 1, 0);
      const b = new T4.Vector3().crossVectors(n, a);
      const i = pos2.length / 3;
      for (let k = 0; k < 4; k++) {
        const x = k === 1 || k === 2 ? 0.5 : -0.5, y = k >= 2 ? 0.5 : -0.5;
        pos2.push(...n.clone().multiplyScalar(0.5).addScaledVector(a, x).addScaledVector(b, y).toArray());
        norm.push(...axis2);
        uv2.push(x + 0.5, y + 0.5);
        attr.push(...s, (j + 0.18 * Math.sin(j * 43)) / 16);
      }
      idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
    }
  }
  for (let k = 0; k <= 24; k++) {
    const i = pos2.length / 3;
    for (let edge = 0; edge < 2; edge++) {
      pos2.push(0, 0, 0);
      norm.push(0, 1, 0);
      uv2.push(k / 24, edge);
      attr.push(0, 0, 0, -1);
    }
    if (k < 24) idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  for (let j = 0; j <= 7; j++) {
    const i = pos2.length / 3;
    for (let k = 0; k < 4; k++) {
      pos2.push(0, 0, 0);
      norm.push(0, 0, 1);
      uv2.push(k & 1, k >> 1);
      attr.push(j / 7, (0.31 + j * 0.618034) % 1, (0.19 + j * 0.754878) % 1, j === 7 ? -3 : -2);
    }
    idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  const geo = new T4.InstancedBufferGeometry();
  geo.setAttribute("position", new T4.Float32BufferAttribute(pos2, 3));
  geo.setAttribute("normal", new T4.Float32BufferAttribute(norm, 3));
  geo.setAttribute("uv", new T4.Float32BufferAttribute(uv2, 2));
  geo.setAttribute("wakeSeed", new T4.Float32BufferAttribute(attr, 4));
  geo.setIndex(idx);
  return geo;
}
var vertex = wgslFn3(`
fn scWake(world: texture_2d<f32>, row: u32, vertex: vec3f, normal: vec3f, uv: vec2f, seed: vec4f,
          cam: vec3f, view: mat4x4f, proj: mat4x4f, viewport: vec2f) -> mat4x4f {
    let p0 = textureLoad(world,vec2i(12,i32(row)),0);
    let p1 = textureLoad(world,vec2i(13,i32(row)),0);
    let running=p0.x;
    let stop=p0.y;
    let scale=p0.z;
    let maxSize=.49*scale;
    var pos=vec4f(0.);
    var hue=vec4f(0.);
    var state=vec2f(0.);
    if (seed.w < -1.5) {
        let head=seed.w < -2.5;
        let phase=p1.x;
        let cycle=running/.228+seed.x+phase;
        let age=fract(cycle);
        let t=select(age*.228,0.,head);
        let centre=scHistory(world,row,t);
        let v=view*vec4f(centre,1.);
        let pixel=2.*abs(v.z)/max(1.,abs(proj[1][1])*viewport.y);
        let q=uv*2.-vec2f(1.);
        var delta=vec2f(0.);
        if (head) {
            let radius=max(.93*p0.w,12.*pixel);
            delta=q*radius;
            let gate=saturate(running*22.)*step(stop,-.0001);
            hue=vec4f(.16,.58,1.,gate);
            state=vec2f(3.,saturate(29.*pixel/max(radius,1.e-5)));
        } else {
            let vec=scHistory(world,row,t+.012)-scHistory(world,row,t-.012);
            let tangent=normalize((view*vec4f(vec,0.)).xy+vec2f(.00001,.00002));
            let side=vec2f(tangent.y,-tangent.x);
            let drift=sin((seed.y+phase+.23*floor(cycle))*6.283);
            let radius=clamp(maxSize*(.19+.14*seed.z),4.3*pixel,9.*pixel);
            delta=side*(.31+.99*age)*maxSize*drift+radius*(tangent*q.x*(1.18+.7*seed.y)+side*q.y);
            let flash=.55+.45*sin(age*10.+seed.z*21.+phase*6.28);
            let gate=step(t,running)*step(stop,t)*smoothstep(.07,.19,age)*(1.-smoothstep(.4,1.,age));
            hue=vec4f(.37,.85,1.,gate*(.46+flash*1.43));
            state=vec2f(2.,0.);
        }
        pos=proj*vec4f(v.xy+delta,v.zw);
    } else if (seed.w < 0.) {
        let t=min(.205*uv.x,max(0.,running));
        var p=scHistory(world,row,t);
        let tangent=scHistory(world,row,t+.005)-scHistory(world,row,t-.005);
        let side=cross(tangent,cam-p);
        let width=max(.156*maxSize,.0031*distance(p,cam));
        p+=side*inverseSqrt(max(dot(side,side),1.e-9))*width*(uv.y*2.-1.)*(1.-.74*uv.x);
        pos=proj*view*vec4f(p,1.);
        let gate=saturate(running*20.)*saturate(1.-stop*8.5)*(1.-uv.x);
        hue=vec4f(.38,1.64,3.5,gate);
        state=vec2f(1.,t);
    } else {
        let age=fract(running/.34-seed.w);
        let t=age*.34;
        let alive=step(t,running)*step(stop,t);
        let hand=vec3f(1.,1.,-1.);
        let axis=normalize(seed.xyz-vec3f(.499));
        var centre=scHistory(world,row,t);
        centre+=hand*(axis*(mix(.04,.21,seed.z)*(.25+.75*age)+.2*t)+sin(seed.zxy*37.+vec3f(t*5.))*.084*age)*scale;
        let angle=seed.x*6.28+t*(2.+seed.y*5.);
        let s=sin(angle);
        let c=cos(angle);
        let q=vertex*c+cross(axis,vertex)*s+axis*dot(axis,vertex)*(1.-c);
        let n=normal*c+cross(axis,normal)*s+axis*dot(axis,normal)*(1.-c);
        let size=mix(.32,.49,fract(seed.y*7.31+seed.z))*scale*saturate(age/.065)*saturate((1.-age)/.60);
        pos=proj*view*vec4f(centre+hand*q*size*alive,1.);
        let nv=abs(dot(n*hand,normalize(cam-centre)));
        let flash=pow(saturate(dot(n,vec3f(.35,.9,.25))),10.);
        let fade=alive*saturate(age*12.)*saturate((1.-age)/.86);
        hue=vec4f(mix(vec3f(.022,.123,.83),vec3f(.061,.46,1.),seed.x)*(.39+.44*nv),fade);
        state=vec2f(0.,flash);
    }
    return mat4x4f(pos,hue,vec4f(uv,state),vec4f(0.));
}

fn scHistory(world: texture_2d<f32>, row: u32, age: f32) -> vec3f {
    let t=clamp(age*30.,0.,10.999);
    let index=vec2i(i32(t),i32(row));
    let a=textureLoad(world,index,0).xyz;
    let b=textureLoad(world,index+vec2i(1,0),0).xyz;
    return mix(a,b,fract(t));
}
`);
var column = wgslFn3("fn scWakeColumn(m:mat4x4f, i:i32) -> vec4f { return m[i]; }");
var pixel = wgslFn3(`
fn scWakePixel(face:f32, hue:vec4f, attrs:vec4f) -> vec4f {
    let uv=attrs.xy;
    let state=attrs.zw;
    if (state.x>1.5) {
        let q=abs(uv*2.-vec2f(1.));
        let r2=dot(q,q);
        var light=vec3f(0.);
        if(state.x>2.5) {
            let corona=exp2(-r2*7.8)+.22*exp2(-r2*3.9);
            let spike=exp2(-q.x*5.-q.y*72.)+.59*exp2(-q.y*7.-q.x*66.);
            let core=exp2(-r2*93.);
            light=hue.rgb*(.52*corona+1.9*exp2(-r2*32.))+vec3f(.75,.97,1.)*(core*3.4+spike*2.85);
            light*=.76+.46*state.y;
        } else {
            let spark=exp2(-r2*22.);
            light=vec3f(2.9,3.4,3.8)*spark+hue.rgb*(.52*exp2(-r2*5.)+1.6*exp2(-q.x*4.-q.y*19.));
        }
        light=mix(light,vec3f(light.b),.18)*vec3f(1.08,.94,.88);
        return vec4f(light*(1.-smoothstep(.59,1.,r2))*hue.a,0.);
    }
    if (state.x>.5) {
        let y=abs(uv.y*2.-1.);
        let a=(.92*exp2(-y*y*19.)+.22*exp2(-y*y*4.8))*(1.-smoothstep(.85,1.,y))*hue.a;
        return vec4f(hue.rgb*vec3f(1.26,.94,.88)*a,a*.12);
    }
    let edge=min(uv,vec2f(1.)-uv);
    let border=1.-smoothstep(.012,.055,min(edge.x,edge.y));
    var rgb=hue.rgb*vec3f(.52,.54,.86)*(face*.67+.041)+vec3f(.014,.092,.28)*border;
    rgb+=vec3f(.37,.7,1.)*state.y*(.094+.39*border);
    return vec4f(mix(rgb,vec3f(rgb.b),.075)*hue.a,(.124+.19*border)*hue.a);
}
`);
function buildWake(h, shots, face2) {
  const trailLength = h.params.trailLength ?? 1;
  const rows = Math.max(1, shots.length);
  const samples = new Float32Array(rows * 14 * 4);
  const history = new T4.DataTexture(samples, 14, rows, T4.RGBAFormat, T4.FloatType);
  history.name = "Scan • 30Hz projectile history";
  history.needsUpdate = true;
  const geo = particles();
  const material = new T4.NodeMaterial();
  material.name = "Scan • turn history";
  material.transparent = true;
  material.blending = T4.CustomBlending;
  material.blendSrc = T4.OneFactor;
  material.blendDst = T4.OneMinusSrcAlphaFactor;
  material.depthWrite = false;
  material.side = T4.DoubleSide;
  material.forceSinglePass = true;
  material.fog = false;
  const out = vertex(
    texture(history),
    instanceIndex,
    attribute2("position", "vec3"),
    attribute2("normal", "vec3"),
    attribute2("uv", "vec2"),
    attribute2("wakeSeed", "vec4"),
    cameraPosition2,
    cameraViewMatrix,
    cameraProjectionMatrix,
    screenSize
  ).toVar("scWakeVertex");
  material.vertexNode = column(out, int(0));
  material.fragmentNode = pixel(texture(face2).r, varying(column(out, int(1))), varying(column(out, int(2))));
  const mesh = new T4.Mesh(geo, material);
  mesh.name = "Scan | Blue echo";
  mesh.renderOrder = 107;
  mesh.frustumCulled = false;
  h.root.add(mesh);
  const pos2 = new T4.Vector3();
  return {
    draw(t) {
      let count = 0;
      for (const shot of shots) {
        if (t < shot.wake || t > shot.hit + 0.34 * trailLength) continue;
        const offset = count++ * 14 * 4;
        const head = shot.pose(t, pos2);
        pos2.toArray(samples, offset);
        const last = shot.birth + Math.floor((t - shot.birth + 1 / 60 + 1e-6) * 30) / 30 - 1 / 30;
        for (let j = 1; j < 12; j++) {
          const tick = last - (j - 1) / 30;
          const sample = trailLength === 1 ? tick : t - (t - tick) * trailLength;
          shot.pose(Math.max(shot.wake, sample), pos2);
          pos2.toArray(samples, offset + j * 4);
        }
        samples[offset + 48] = (t - shot.wake) / trailLength;
        samples[offset + 49] = (t - shot.hit) / trailLength;
        samples[offset + 50] = Math.sqrt(0.3 * shot.endScale);
        samples[offset + 51] = head;
        samples[offset + 52] = (shot.wake + (h.samples[0].marks.game?.x ?? 1.25)) * 17.37 % 1;
      }
      mesh.visible = count > 0;
      geo.instanceCount = count;
      if (count) history.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      material.dispose();
      history.dispose();
    }
  };
}

// gallery:layers.ts
import * as T5 from "three/webgpu";
import {
  attribute as attribute3,
  cameraPosition as cameraPosition3,
  normalWorld as normalWorld2,
  positionWorld as positionWorld2,
  texture as texture2,
  uniform as uniform2,
  uv,
  vec3,
  vec4 as vec42,
  wgslFn as wgslFn5
} from "three/tsl";

// gallery:feedback-nodes.ts
import { wgslFn as wgslFn4 } from "three/tsl";
var reactor = wgslFn4(`
fn scReactor(mainTex:texture_2d<f32>,s:sampler,noise:texture_2d<f32>,nr:sampler,
             mask:texture_2d<f32>,mr:sampler,st:vec2f,tint:vec4f,t:f32,kind:f32) -> vec4f {
    let glow=textureSample(mask,mr,st).r;
    let fire=kind<.5;
    let ring=kind>1.5;
    let mainUV=select(st,st*.7+vec2f(0.,-.5*t),fire);
    let v=pow(textureSample(mainTex,s,mainUV).r,select(select(2.2,1.,ring),1.6,fire));
    let cold=vec3f(.30,.72,1.);
    let white=vec3f(.86,.96,1.);
    let orange=vec3f(1.,.42,.08);
    let hot=vec3f(1.,.93,.8);
    let ramp=select(vec2f(.35,.95),vec2f(.1,.7),ring);
    var rgb=select(mix(cold,white,smoothstep(ramp.x,ramp.y,v)),mix(orange,hot,smoothstep(.3,.9,v)),fire);
    var alpha=select(glow,1.,ring)*saturate(v*select(select(1.6,1.,ring),1.8,fire));
    let d=textureSample(noise,nr,select(st*2.,st*1.2+vec2f(0.,-.4*t),fire)).r;
    if(fire || ring) {
        let amount=select(1.-tint.a,tint.x,ring);
        let soft=select(.12,.15,ring);
        let th=mix(-soft,1.+soft,amount);
        let keep=smoothstep(th-soft,th+soft,d);
        let band=keep*(1.-smoothstep(th+soft,th+soft+.1,d))*step(.002,amount);
        rgb+=select(orange,cold,ring)*2.*band;
        alpha*=keep;
    }
    alpha*=select(tint.a,1.,fire);
    return vec4f(rgb*alpha*select(3.,2.6,fire),alpha);
}
`);
var strikeFront = wgslFn4(`
fn scFront(st:vec2f,tint:vec4f,kind:f32)->vec4f {
    let p=st*2.-vec2f(1.);
    let r=dot(p,p);
    let core=(exp2(-r*9.)+3.4*exp2(-r*69.))*saturate(1.-r);
    let radial=exp2(-p.y*p.y*9.)*saturate(1.-p.x*p.x);
    return vec4f(tint.xyz*select(core,radial,kind>.5)*tint.a,0.);
}
`);
var crater = wgslFn4(`
fn scCrater(map:texture_2d<f32>,s:sampler,uv:vec2f,tint:vec4f,t:f32)->vec4f {
    let age=tint.x;
    let seed=tint.y;
    let a=saturate(age/3.6);
    let r=length(uv-vec2f(.5))*2.;
    let depth=textureSample(map,s,uv).g*smoothstep(0.,.2,age/.09*1.2-r);
    let nuv=uv*1.7+seed*vec2f(3.71,1.93);
    let n=textureSample(map,s,nuv).a;
    let n2=textureSample(map,s,nuv*2.3+vec2f(.37)).a;
    let flash=exp(-age*9.);
    let shrink=smoothstep(.3,.95,a);
    let th=mix(.2,.3,saturate(age/.25))+shrink*.56;
    let e=smoothstep(th,th+.10,depth+(n-.5)*(.1+.5*shrink))*(1.-smoothstep(.86,.97,a));
    let core=smoothstep(th+.16,th+.34,depth)*.85*mix(1.,.35,shrink);
    let breathe=1.-.3*(.5+.5*sin(t*(7.+seed*5.)+seed*40.+n2*9.))*saturate(age*3.);
    let tintRGB=vec3f(.20,.72,1.);
    let energy=mix(tintRGB,vec3f(1.15),core);
    let warm=depth*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*3.;
    let b=saturate(1.-r);
    let gone=smoothstep(.8,1.,a)*1.05;
    let eat=n*.72+depth*.28;
    let left=smoothstep(gone-.06,gone+.02,eat)*step(.0001,1.05-gone);
    let dark=smoothstep(.03,.22,depth+(n2-.5)*.10)*.86*left;
    let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,depth);
    var light=energy*e*(3.2*1.7*mix(1.,.6,shrink)+5.*flash)*breathe;
    light+=tintRGB*(warm*.5*(1.+3.*flash)+b*b*flash*.9+ember*.7*(1.-smoothstep(.9,1.,a)));
    return vec4f((vec3f(.012,.012,.016)*dark+light*left)*tint.a,dark*tint.a);
}
`);

// gallery:layers.ts
var white = [0.88, 0.97, 1];
var cyan = [0.32, 0.78, 1];
var blue = [0.1, 0.4, 1];
var hot = [1, 0.6, 0.22];
var orange = [1, 0.3, 0.02];
var pure = [1, 1, 1];
var arcWhite = [0.86, 0.96, 1];
var arcBlue = [0.3, 0.72, 1];
var flame = [1, 0.93, 0.8];
var rust = [1, 0.42, 0.08];
var styles = {
  scar: { tex: "GroundScar", light: pure, intensity: 1, queue: -60, capacity: 18 },
  plate: {
    tex: "SquareSolid",
    light: [0.1, 0.11, 0.13],
    intensity: 1,
    queue: 2,
    shape: "cube",
    capacity: 280
  },
  wreck: { tex: "Smoke", light: [0.1, 0.11, 0.13], intensity: 1, queue: 3, capacity: 96 },
  fire: { tex: "NoiseCloud", light: flame, intensity: 1, capacity: 64 },
  arc: { tex: "NoiseRidge", light: arcWhite, intensity: 1, capacity: 48 },
  shock: { tex: "ShockRing", light: arcWhite, intensity: 1, capacity: 12 },
  warm: { tex: "Glow", light: flame, intensity: 2.6, capacity: 20 },
  flare: {
    tex: "Flare",
    light: flame,
    dark: rust,
    intensity: 4.5,
    curve: [0.05, 0.6, 1, 1],
    queue: 202,
    capacity: 12
  },
  kill: {
    tex: "Spark",
    light: flame,
    dark: rust,
    intensity: 6,
    curve: [0.25, 0.75, 1, 1],
    queue: 202,
    capacity: 32
  },
  cross: {
    tex: "Spark",
    light: arcWhite,
    dark: arcBlue,
    intensity: 5.5,
    curve: [0.25, 0.75, 1, 1],
    queue: 202,
    capacity: 64
  },
  pop: { tex: "Glow", light: arcWhite, intensity: 2.4, queue: 202, capacity: 24 },
  spark: {
    tex: "Spark",
    light: arcWhite,
    dark: arcBlue,
    intensity: 2.6,
    curve: [0.2, 0.8, 1, 1],
    capacity: 740
  },
  embers: { tex: "Spark", light: flame, dark: rust, intensity: 4, curve: [0.2, 0.8, 1, 1], capacity: 600 },
  ripple: {
    tex: "Ring",
    light: arcWhite,
    dark: arcBlue,
    intensity: 3,
    curve: [0.2, 0.9, 1, 1],
    capacity: 18
  },
  front: { tex: "Glow", light: pure, intensity: 1, capacity: 36 },
  streak: { tex: "Glow", light: pure, intensity: 1, capacity: 520 },
  wash: { tex: "Glow", light: pure, intensity: 1, queue: -55, capacity: 12 },
  shade: {
    tex: "GlowSoft",
    light: [0.02, 0.05, 0.16],
    dark: [5e-3, 0.012, 0.05],
    intensity: 1,
    queue: 0,
    capacity: 300
  },
  body: {
    tex: "SquareSolid",
    light: [0.03, 0.07, 0.2],
    dark: [0.01, 0.02, 0.07],
    intensity: 1,
    shape: "cube",
    queue: 1,
    capacity: 160
  },
  smoke: {
    tex: "Smoke",
    light: [0.5, 0.66, 0.92],
    dark: [0.1, 0.17, 0.34],
    intensity: 1,
    curve: [0, 1, 1, 1.4],
    queue: 2,
    capacity: 96
  },
  shell: {
    tex: "NoiseCloud",
    light: blue,
    dark: [0.02, 0.1, 0.42],
    intensity: 1.1,
    curve: [0.3, 0.9, 1, 2],
    shape: "sphere",
    queue: 3,
    capacity: 12
  },
  round: {
    tex: "Ring",
    light: white,
    dark: [0.2, 0.45, 1],
    intensity: 2.95,
    curve: [0.08, 0.71, 1, 1],
    capacity: 48
  },
  face: {
    tex: "InfoFace",
    light: white,
    dark: blue,
    intensity: 2.6,
    curve: [0.25, 0.95, 1.5, 1.2],
    shape: "cube",
    capacity: 520
  },
  bullet: {
    tex: "InfoFace",
    light: [0.48, 0.84, 1],
    dark: blue,
    intensity: 1.78,
    curve: [0.35, 1, 1.8, 1.2],
    shape: "cube",
    capacity: 160
  },
  core: {
    tex: "SquareSolid",
    light: pure,
    dark: cyan,
    intensity: 3.2,
    curve: [0.2, 0.9, 1, 1],
    shape: "cube",
    capacity: 100
  },
  bit: {
    tex: "SquareSolid",
    light: white,
    dark: cyan,
    intensity: 3.2,
    curve: [0.2, 0.9, 1, 1],
    capacity: 900
  },
  frame: {
    tex: "Square",
    light: white,
    dark: [0.16, 0.35, 0.8],
    intensity: 2.48,
    curve: [0.2, 0.9, 1.6, 1.3],
    capacity: 100
  },
  star: {
    tex: "InfoStar",
    light: white,
    dark: cyan,
    intensity: 2.6,
    curve: [0.05, 0.6, 1, 1],
    capacity: 180
  },
  hand: { tex: "Glow", light: cyan, intensity: 1.5, capacity: 16 },
  glaze: { tex: "Glow", light: blue, intensity: 1, capacity: 180 },
  glint: { tex: "Glow", light: white, intensity: 2.2, capacity: 300 },
  prism: { tex: "InfoEdge", light: pure, intensity: 3, shape: "cube", capacity: 74 },
  flash: {
    tex: "SquareSolid",
    light: white,
    dark: cyan,
    intensity: 2.8,
    curve: [0.3, 0.95, 1, 1],
    shape: "cube",
    capacity: 42
  },
  dot: { tex: "Glow", light: hot, dark: orange, intensity: 0.6, queue: 199, capacity: 10 },
  ring: {
    tex: "ScanRing",
    light: [1, 0.74, 0.44],
    dark: [1, 0.33, 0.09],
    intensity: 3.25,
    curve: [0.1, 0.84, 1, 1],
    queue: 200,
    capacity: 22
  },
  corners: {
    tex: "ScanBox",
    light: [1, 0.74, 0.44],
    dark: [1, 0.33, 0.09],
    intensity: 3.51,
    curve: [0.1, 0.84, 1, 1],
    queue: 200,
    capacity: 10
  },
  blink: {
    tex: "InfoStar",
    light: pure,
    dark: hot,
    intensity: 3.5,
    curve: [0.05, 0.6, 1, 1],
    queue: 201,
    capacity: 10
  },
  blip: { tex: "SquareSolid", light: hot, dark: orange, intensity: 3, queue: 200, capacity: 76 }
};
var universal = wgslFn5(`
fn scFx(value:f32, tint:vec4f, light:vec3f, dark:vec3f, curve:vec4f) -> vec4f {
    let v=pow(max(value,0.),curve.z);
    let rgb=mix(dark,light,smoothstep(curve.x,curve.y,v))*tint.rgb;
    let alpha=saturate(saturate(v*curve.w)*tint.a);
    return vec4f(rgb*alpha,alpha);
}
`);
var dissolve = wgslFn5(`
fn scDissolve(mainTex:texture_2d<f32>, samp:sampler, noise:texture_2d<f32>, nr:sampler,
              st:vec2f, tint:vec4f, clock:f32, n:vec3f, p:vec3f, eye:vec3f, kind:f32) -> vec4f {
    let amount=saturate(1.-tint.a);
    let smoke=kind>1.5;
    let shell=kind>.5 && !smoke;
    var uv=st;
    var tiling=vec2f(1.5);
    var maskUV=st*tiling;
    var softness=.04;
    var bandWidth=.1;
    if (shell) {
        uv=st*vec2f(1.5,1.)+clock*vec2f(.1,-.2);
        softness=.06;
        maskUV=st*vec2f(2.,1.5);
        bandWidth=.06;
    } else if (smoke) {
        uv=.5*(st+floor(tint.xy));
        maskUV=uv*1.3+clock*vec2f(.05,.1);
        softness=.25;
    }
    let v=textureSample(mainTex,samp,uv).r;
    let d=textureSample(noise,nr,maskUV).r;
    let threshold=mix(-softness,1.+softness,amount);
    let keep=smoothstep(threshold-softness,threshold+softness,d);
    let band=keep*(1.-smoothstep(threshold+softness,threshold+softness+bandWidth,d))*step(.002,amount);
    let nv=abs(dot(normalize(n),normalize(eye-p)));
    var rgb=vec3f(0.);
    var alpha=keep;
    if(smoke) {
        let ramp=smoothstep(0.,1.,v);
        rgb=select(mix(vec3f(.1,.17,.34),vec3f(.5,.66,.92),ramp),
                   mix(vec3f(.02,.02,.03),vec3f(.1,.11,.13),ramp),kind>2.5);
        alpha*=saturate(v*1.4);
    } else if(shell) {
        let fresnel=pow(saturate(1.-nv),1.6);
        rgb=mix(vec3f(.02,.1,.42),vec3f(.1,.4,1.),smoothstep(.3,.9,v));
        rgb=(rgb+vec3f(.48,1.17,1.5)*band)*tint.rgb+vec3f(.05,.2,.5)*fresnel;
        alpha*=saturate(v*2.)*fresnel;
    } else {
        let fresnel=pow(saturate(nv),1.6);
        rgb=mix(vec3f(.32,.78,1.),vec3f(.88,.97,1.),smoothstep(.3,.95,v));
        rgb=(rgb+vec3f(1.76,1.94,2.)*band)*tint.rgb;
        alpha*=saturate(v)*mix(1.,fresnel,.75);
    }
    return vec4f(rgb*alpha,alpha);
}
`);
var wash = wgslFn5(`
fn scWash(uv:vec2f, tint:vec4f) -> vec4f {
    let p=uv*2.-vec2f(1.);
    let r=length(p);
    let t=-.72*tint.x;
    let drift=vec2f(.13,-.21)*t;
    let n=scGrain(p*4.6+drift)*.66+scGrain(p*12.5-drift)*.34-.5;
    let phi=atan2(p.y,p.x+.00001);
    let phase=phi*4.+r*.2+t;
    let lobe=.5+.5*cos(phase+n*1.4);
    let d=r*(1.13-.23*lobe)+.04*abs(sin(phase*1.5))-n*.24;
    let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
    let pool=1.-smoothstep(.34,.75,d);
    let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
    let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
    let haze=max(0.,mix(r,d,.27));
    let falloff=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
    let alpha=falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n)*tint.a;
    let rgb=mix(vec3f(.006,.014,.084),vec3f(.015,.108,.24),saturate(.24+.21*lip+.12*vein+.13*n));
    return vec4f(rgb*alpha,alpha);
}
fn scInkHash(p:vec2f) -> f32 {
    var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
    a+=vec3f(dot(a,a.yzx+vec3f(19.19)));
    return fract((a.x+a.y)*a.z);
}
fn scGrain(p:vec2f) -> f32 {
    let i=floor(p);
    let x=fract(p);
    let f=x*x*(vec2f(3.)-2.*x);
    return mix(mix(scInkHash(i),scInkHash(i+vec2f(1.,0.)),f.x),
               mix(scInkHash(i+vec2f(0.,1.)),scInkHash(i+vec2f(1.)),f.x),f.y);
}
`);
var matrix = new T5.Matrix4();
var sizes = new T5.Vector3();
var shared = {
  hand: "glaze",
  glint: "glaze",
  warm: "glaze",
  ripple: "round",
  cross: "kill",
  embers: "spark",
  bullet: "face",
  streak: "front"
};
var defaultRamp = [0, 1, 1, 1];
var Batch = class {
  mesh;
  tint;
  material;
  attrs = [];
  light;
  dark;
  ramp;
  profile;
  constructor(root, key, masks, clock, capacity) {
    const s = styles[key];
    const geo = s.shape === "cube" ? new T5.BoxGeometry(1, 1, 1) : s.shape === "sphere" ? new T5.SphereGeometry(0.5, 24, 14) : new T5.PlaneGeometry(1, 1);
    const stream = (name, n) => {
      const values = new T5.InstancedBufferAttribute(new Float32Array(capacity * n), n);
      values.setUsage(T5.DynamicDrawUsage);
      geo.setAttribute(name, values);
      this.attrs.push(values);
      return values;
    };
    this.tint = stream("scTint", 4);
    const m = this.material = new T5.NodeMaterial();
    const order = s.queue ?? 100;
    m.name = "Scan • " + key;
    m.transparent = true;
    m.depthWrite = false;
    m.depthTest = order < 199;
    m.blending = T5.CustomBlending;
    m.blendSrc = T5.OneFactor;
    m.blendDst = order < 100 ? T5.OneMinusSrcAlphaFactor : T5.OneFactor;
    m.blendSrcAlpha = T5.ZeroFactor;
    m.blendDstAlpha = T5.OneFactor;
    m.side = key === "shell" ? T5.FrontSide : T5.DoubleSide;
    m.fog = false;
    m.forceSinglePass = true;
    const tex = texture2(masks[s.tex]), rgba = attribute3("scTint", "vec4");
    if (key === "wash") m.fragmentNode = wash(uv(), rgba);
    else if (key === "scar") m.fragmentNode = crater(tex, tex, uv(), rgba, clock);
    else if (key === "front") {
      this.profile = stream("scProfile", 1);
      m.fragmentNode = strikeFront(uv(), rgba, attribute3("scProfile", "float"));
    } else if (key === "fire" || key === "arc" || key === "shock") {
      const mask = texture2(masks.GlowSoft);
      const map = texture2(key === "fire" ? masks.NoiseCell : masks.NoiseCloud);
      m.fragmentNode = reactor(
        tex,
        tex,
        map,
        map,
        mask,
        mask,
        uv(),
        rgba,
        clock,
        key === "shock" ? 2 : key === "arc" ? 1 : 0
      );
    } else if (key === "flash" || key === "shell" || key === "smoke" || key === "wreck") {
      const kind = key === "wreck" ? 3 : key === "smoke" ? 2 : key === "shell" ? 1 : 0;
      const map = texture2(kind >= 2 ? masks.NoiseCloud : masks.Digital);
      m.fragmentNode = dissolve(
        tex,
        tex,
        map,
        map,
        uv(),
        rgba,
        clock,
        normalWorld2,
        positionWorld2,
        cameraPosition3,
        kind
      );
    } else if (capacity > s.capacity) {
      this.light = stream("scLight", 3);
      this.dark = stream("scDark", 3);
      this.ramp = stream("scRamp", 4);
      m.fragmentNode = universal(
        tex.r,
        rgba,
        attribute3("scLight", "vec3"),
        attribute3("scDark", "vec3"),
        attribute3("scRamp", "vec4")
      );
    } else {
      const ramp = s.curve ?? defaultRamp;
      const dark = s.dark ?? s.light;
      m.fragmentNode = universal(tex.r, rgba, vec3(...s.light), vec3(...dark), vec42(...ramp));
    }
    const mesh = this.mesh = new T5.InstancedMesh(geo, m, capacity);
    mesh.name = "Scan | " + key;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.instanceMatrix.setUsage(T5.DynamicDrawUsage);
    mesh.count = 0;
    root.add(mesh);
  }
  clear() {
    this.mesh.count = 0;
  }
  output(key) {
    const s = styles[key], dark = s.dark ?? s.light, curve2 = s.curve ?? defaultRamp;
    return {
      add: (p2, q3, size, alpha, gain = 1, c = pure, height = size, depth = size) => {
        const i = this.mesh.count;
        if (alpha <= 1e-3 || size <= 1e-5 || i >= this.tint.count) return;
        const value = gain * s.intensity;
        this.mesh.setMatrixAt(i, matrix.compose(p2, q3, sizes.set(size, height, depth)));
        this.tint.setXYZW(i, c[0] * value, c[1] * value, c[2] * value, alpha);
        this.light?.setXYZ(i, ...s.light);
        this.dark?.setXYZ(i, ...dark);
        this.ramp?.setXYZW(i, ...curve2);
        this.profile?.setX(i, key === "streak" ? 1 : 0);
        this.mesh.count++;
      }
    };
  }
  commit() {
    const n = this.mesh.count;
    this.mesh.visible = n > 0;
    if (!n) return;
    const transforms = this.mesh.instanceMatrix;
    transforms.clearUpdateRanges();
    transforms.addUpdateRange(0, n * 16);
    transforms.needsUpdate = true;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
};
var Layers = class {
  batch = {};
  clock = uniform2(0);
  batches = [];
  offset;
  constructor(h, masks) {
    this.offset = h.samples[0]?.marks.game?.x ?? 1.25;
    const groups = /* @__PURE__ */ new Map();
    for (const key of Object.keys(styles)) {
      const group = shared[key] ?? key;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(key);
    }
    for (const [group, keys] of groups) {
      const capacity = keys.reduce((n, k) => n + styles[k].capacity, 0);
      const batch = new Batch(h.root, group, masks, this.clock, capacity);
      for (const key of keys) this.batch[key] = batch.output(key);
      this.batches.push(batch);
    }
  }
  begin(t) {
    this.clock.value = t + this.offset;
    for (const b of this.batches) b.clear();
  }
  commit() {
    for (const b of this.batches) b.commit();
  }
  dispose() {
    for (const b of this.batches) b.dispose();
  }
};

// gallery:refraction.ts
import * as T6 from "three/webgpu";
import {
  cameraProjectionMatrixInverse as cameraProjectionMatrixInverse2,
  positionLocal as positionLocal2,
  screenUV as screenUV3,
  texture as texture3,
  uniform as uniform3,
  vec4 as vec43,
  wgslFn as wgslFn6
} from "three/tsl";
var warp = wgslFn6(`
fn scShock(src:texture_2d<f32>,s:sampler,depthMap:texture_depth_2d,fields:texture_2d<f32>,
           uv:vec2f,inv:mat4x4f,info:vec4f,ring:vec4f,actor:vec4f)->vec4f {
    let aspect=vec2f(info.x,1.);
    let p=uv*aspect;
    let d0=textureLoad(depthMap,vec2i(uv*vec2f(textureDimensions(depthMap))),0);
    let depth=1./max(.000001,d0*inv[2][3]+inv[3][3]);
    var offset=vec2f(0.);
    for(var k=0;k<i32(info.y);k++) {
        let field=textureLoad(fields,vec2i(0,k),0);
        let v=(p-field.xy)/field.z;
        let rr=dot(v,v);
        if(rr>=1.) {continue;}
        let shape=textureLoad(fields,vec2i(1,k),0);
        let exposed=smoothstep(shape.x-.54,shape.x+.23,depth);
        let r=sqrt(max(.0000001,rr));
        let n=v/r;
        let t=shape.z;
        let swirl=sin(6.4*v.x+3.6*v.y+t*1.3)*cos(5.8*v.y-2.2*v.x+t*.87);
        let wave=r-shape.y+.082*swirl;
        let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*(wave-.225)*(wave-.225));
        let heat=sin(17.*v.y+t*1.84+swirl*2.)*.38+.62*swirl;
        let gate=smoothstep(.083,shape.y*.71,r)*(1.-smoothstep(.78,1.,r));
        offset+=(n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*field.w;
    }
    var sampleUV=uv;
    if(ring.w>0.) {
        let d=p-ring.xy;
        let r=length(d)+.00001;
        let n=d/r;
        let x=(r-ring.z)/max(.0001,info.z);
        sampleUV-=n/aspect*(x*exp(-x*x)*2.33*ring.w);
        let ratio=r/max(.00001,ring.z);
        if(ring.w>.004 && ring.z>.02 && ratio<1.1 && ratio>.21) {
            let phase=17.*info.w;
            let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
            let edge=(ratio-.78+.057*curl)*6.;
            let fade=smoothstep(.004,.039,ring.w)*smoothstep(.026,.135,ring.z);
            offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
        }
    }
    let border=min(uv,vec2f(1.)-uv)*aspect;
    var gain=smoothstep(.001,.036,min(border.x,border.y));
    if(actor.w>0.){
        let scale=vec2f(1.,.49)/max(.005,actor.z);
        let dist=(p-actor.xy)*scale;
        gain*=smoothstep(.61,1.26,min(length(dist),length(dist+offset*scale)));
    }
    sampleUV+=offset/aspect*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
    return vec4f(textureSampleLevel(src,s,saturate(sampleUV),0.).rgb,1.);
}
`);
function refraction(h, capture, hits) {
  const burstScale = h.params.burstScale ?? 1;
  const data = new Float32Array(10 * 8);
  const fields = new T6.DataTexture(data, 2, 10, T6.RGBAFormat, T6.FloatType);
  fields.magFilter = fields.minFilter = T6.NearestFilter;
  fields.generateMipmaps = false;
  fields.name = "Scan | AirWake";
  fields.needsUpdate = true;
  const bounds = uniform3(new T6.Vector4());
  const info = uniform3(new T6.Vector4());
  const ring = uniform3(new T6.Vector4());
  const actor = uniform3(new T6.Vector4());
  const mat = new T6.NodeMaterial();
  mat.name = "Scan • compression fronts";
  mat.blending = T6.NoBlending;
  mat.transparent = true;
  mat.fog = mat.depthWrite = mat.depthTest = false;
  mat.vertexNode = vec43(positionLocal2.xy.mul(bounds.zw).add(bounds.xy), 0, 1);
  mat.fragmentNode = warp(
    capture.src,
    capture.src,
    capture.depth,
    texture3(fields),
    screenUV3,
    cameraProjectionMatrixInverse2,
    info,
    ring,
    actor
  );
  const screen = new T6.Mesh(new T6.PlaneGeometry(2, 2), mat);
  screen.name = "Scan | Air pressure";
  screen.frustumCulled = false;
  screen.layers.set(2);
  screen.renderOrder = 280;
  h.root.add(screen);
  const rel = new V(), centre = new V(), side2 = new V();
  const kills = hits.filter((e) => e.kind === "kill");
  const fronts = hits.filter((e) => e.front);
  const first = hits[0]?.time ?? Infinity, end = (hits[hits.length - 1]?.time ?? 0) + 0.54;
  return {
    draw(f) {
      const { t, camera, marks } = f;
      screen.visible = false;
      if (t < first - 1e-6 || t > end) return;
      const aspect = camera.aspect, focal = 0.5 / Math.tan(camera.getEffectiveFOV() * 0.5 * rad);
      let count = 0, x0 = aspect, x1 = 0, y0 = 1, y1 = 0;
      function encompass(x, y, r) {
        x0 = Math.min(x0, x - r);
        x1 = Math.max(x1, x + r);
        y0 = Math.min(y0, y - r);
        y1 = Math.max(y1, y + r);
      }
      function project(p2) {
        centre.copy(p2).applyMatrix4(camera.matrixWorldInverse);
        const depth2 = -centre.z;
        centre.set(aspect * 0.5 + centre.x * focal / depth2, 0.5 - centre.y * focal / depth2, depth2);
        return depth2;
      }
      for (const e of fronts) {
        const age = t - e.time;
        if (age < -1e-6 || age >= 0.54) continue;
        const phase = sat2(age * 1.16 / 0.54);
        const power = 7.4 * (1 - phase * phase);
        if (power < 0.08) continue;
        const depth2 = project(e.contact);
        if (depth2 < 0.65) continue;
        const world = (0.23 + phase * (2 - phase)) * 2.5 * 1.58 * burstScale;
        const size = Math.min(0.38, world * focal / depth2);
        const { x, y } = centre;
        if (size < 4e-3 || x < -size || x > aspect + size || y < -size || y > 1 + size) continue;
        const strength2 = Math.min(0.024, 1.96 * power / 1080, 0.29 * size) * sat2((depth2 - 0.65) / 1.65);
        let slot = count * 8;
        if (count < 10) count++;
        else {
          slot = 0;
          for (let j = 8; j < 80; j += 8) if (data[j + 3] < data[slot + 3]) slot = j;
          if (strength2 <= data[slot + 3]) continue;
        }
        data[slot] = x;
        data[slot + 1] = y;
        data[slot + 2] = size;
        data[slot + 3] = strength2;
        data[slot + 4] = depth2 - world * 0.72;
        data[slot + 5] = 0.48 + 0.18 * phase;
        data[slot + 6] = age * 22 + e.front;
        encompass(x, y, size);
      }
      ring.value.set(0, 0, 0, 0);
      const impulse = marks.scRipple, strength = marks.scRipple4?.x ?? 0;
      const view2 = marks.view, dir2 = marks.cameraForward, up3 = marks.cameraUp;
      let width = 0.012;
      if (impulse && strength > 1e-5 && view2 && dir2 && up3) {
        const ratio = marks.scWarp?.x ?? aspect;
        side2.crossVectors(dir2, up3).normalize();
        let best = Infinity, origin, dist = 0;
        for (const hit of kills) {
          if (hit.time > t + 0.01 || t - hit.time > 0.45) continue;
          rel.subVectors(hit.point, view2);
          const z = rel.dot(dir2);
          if (z <= 0.3) continue;
          const x = 0.5 + rel.dot(side2) * focal / z / ratio, y = 0.5 - rel.dot(up3) * focal / z;
          const err = (x - impulse.x) ** 2 + (y - impulse.y) ** 2;
          if (err < best) {
            best = err;
            origin = hit.point;
            dist = z;
          }
        }
        if (origin && project(origin) > 0.3) {
          const k = dist / centre.z * burstScale, radius = impulse.z * k;
          width = Math.max(0.012, (marks.scWarp?.y ?? 0.012) * k);
          ring.value.set(centre.x, centre.y, radius, strength);
          encompass(centre.x, centre.y, radius + width * 3);
        }
      }
      if (x0 >= x1 || y0 >= y1 || x0 >= aspect || y0 >= 1 || x1 <= 0 || y1 <= 0) return;
      x0 = clamp(x0 / aspect, 0, 1);
      x1 = clamp(x1 / aspect, 0, 1);
      y0 = sat2(y0);
      y1 = sat2(y1);
      bounds.value.set(x0 + x1 - 1, 1 - y0 - y1, x1 - x0, y1 - y0);
      info.value.set(aspect, count, width, marks.game?.x ?? t);
      const depth = project(rel.copy(f.hero).addScaledVector(T6.Object3D.DEFAULT_UP, 0.74));
      actor.value.set(
        centre.x,
        centre.y,
        Math.min(0.226, 0.57 * focal / depth),
        count && depth > 0.25 ? depth : 0
      );
      fields.needsUpdate = true;
      screen.visible = true;
    },
    dispose() {
      screen.removeFromParent();
      fields.dispose();
      mat.dispose();
      screen.geometry.dispose();
    }
  };
}

// gallery:cast.ts
import * as T9 from "three/webgpu";

// gallery:emitters.ts
import * as T7 from "three/webgpu";
var slope = (curve2, i) => (curve2[i + 3] - curve2[i + 1]) / (curve2[i + 2] - curve2[i]);
function curve(knots, t, smooth3 = false) {
  if (t <= knots[0]) return knots[1];
  for (let i = 0; i < knots.length - 2; i += 2) {
    if (t > knots[i + 2]) continue;
    const dt = knots[i + 2] - knots[i], x = (t - knots[i]) / dt;
    const a = knots[i + 1], b = knots[i + 3];
    if (!smooth3 || knots.length === 4) return mix(a, b, x);
    const s = slope(knots, i);
    const sa = i > 0 ? (s + slope(knots, i - 2)) * 0.5 : s;
    const sb = i + 4 < knots.length ? (s + slope(knots, i + 2)) * 0.5 : s;
    return mix(a, b, x * x * (3 - 2 * x)) + x * (1 - x) * dt * ((1 - x) * sa - x * sb);
  }
  return knots[knots.length - 1];
}
var axisZ = new V(0, 0, 1);
var axisY = new V(0, 1, 0);
var velocity = new V();
var inverse = new T7.Quaternion();
var pos = new V();
var q = new T7.Quaternion();
var temp = new T7.Quaternion();
var rotation = new T7.Euler();
var System = class {
  particles = [];
  end = 0;
  constructor(seed, emitters, duration = 0) {
    const random = rand(seed);
    const roll = (v) => v === void 0 ? 0 : typeof v === "number" ? v : mix(v[0], v[1], random());
    for (const e of emitters) {
      const delay = e.delay ?? 0;
      const count = e.rate ? Math.floor((duration - delay) * e.rate) : e.count ?? 1;
      for (let i = 0; i < count; i++) {
        const born = delay + (e.rate ? (i + 1) / e.rate : 0);
        const life = roll(e.life);
        const phase = tau * random();
        const y = random() * 2 - 1, r = Math.sqrt(1 - y * y);
        const axis2 = e.circle ? new V(Math.cos(phase), Math.sin(phase), 0) : new V(Math.cos(phase) * r, y, Math.sin(phase) * r);
        if (e.cone) {
          const angle = e.cone * rad * Math.sqrt(random());
          axis2.set(Math.cos(phase) * Math.sin(angle), Math.cos(angle), Math.sin(phase) * Math.sin(angle));
        }
        const inner = 1 - (e.thickness ?? 1);
        const radius = e.circle ? e.circle * Math.sqrt(mix(inner * inner, 1, random())) : (e.sphere ?? 0) * Math.cbrt(mix(inner ** 3, 1, random()));
        const c = random();
        const tint = e.kind === "smoke" || e.kind === "wreck" ? [Math.floor(random() * 2), Math.floor(random() * 2), 0] : e.color === "ice" ? [mix(white[0], cyan[0], c), mix(white[1], cyan[1], c), 1] : e.color ?? pure;
        const tumble = e.tumble ?? 0, max = tumble * rad;
        this.particles.push({
          emitter: e,
          born,
          life,
          size: roll(e.size),
          axis: axis2,
          radius,
          speed: roll(e.speed),
          tint,
          a: e.tilt ? e.tilt[2] * rad : tumble ? tau * random() : roll(e.angle) * rad,
          w: tumble ? (2 * random() - 1) * max : roll(e.spin) * rad,
          tiltX: e.tilt ? e.tilt[0] * rad : tau * random(),
          tiltY: e.tilt ? e.tilt[1] * rad : tau * random(),
          spinX: (2 * random() - 1) * max,
          spinY: (2 * random() - 1) * max
        });
        this.end = Math.max(this.end, born + life);
      }
    }
  }
  draw(layers, camera, time, point, orientation2, scale = 1) {
    if (time < 0 || time >= this.end || scale <= 0) return;
    for (const part of this.particles) {
      const age = time - part.born;
      if (age < 0 || age >= part.life) continue;
      const e = part.emitter, u = age / part.life;
      const alpha = sat2(curve(e.alpha, u));
      if (alpha < 1e-3) continue;
      const growth = e.grow ? curve(e.grow, u, true) : 1;
      let size = part.size * scale * growth;
      const height = e.height ? e.height * scale * (e.growY ? curve(e.growY, u, true) : growth) : size;
      const depth = e.depth ? e.depth * scale * growth : size;
      const angle = part.a + part.w * age;
      const elapsed = e.drag ? (1 - Math.exp(-e.drag * age)) / e.drag : age;
      pos.copy(part.axis).multiplyScalar(part.radius + part.speed * elapsed);
      if (e.orbit) {
        pos.applyAxisAngle(axisY, -1.5 * age);
        pos.y += 0.9 * age;
      }
      if (e.noise) {
        const f = age * 4.3;
        pos.x += 0.28 * Math.sin(part.a * 6 + f) * age;
        pos.y += 0.29 * Math.sin(part.tiltY * 6 - f) * age;
        pos.z += 0.22 * Math.sin(part.tiltX * 5 + f) * age;
      }
      pos.multiplyScalar(scale).applyQuaternion(orientation2).add(point);
      const gravity = (e.gravity ?? 0) * 9.81;
      pos.y -= gravity * 0.5 * age * age;
      if (e.stretch) {
        velocity.copy(part.axis).multiplyScalar(part.speed * scale * Math.exp(-(e.drag ?? 0) * age)).applyQuaternion(orientation2);
        velocity.y -= gravity * age;
        velocity.applyQuaternion(inverse.copy(camera).invert());
        const a = Math.atan2(velocity.y, velocity.x);
        q.copy(camera).multiply(temp.setFromAxisAngle(axisZ, a));
        size = size * e.stretch[0] + Math.hypot(velocity.x, velocity.y) * e.stretch[1];
      } else if (e.tilt || e.tumble) {
        rotation.set(-part.tiltX - age * part.spinX, -part.tiltY - age * part.spinY, angle, "YXZ");
        q.copy(orientation2).multiply(temp.setFromEuler(rotation));
      } else {
        q.copy(camera);
        if (angle) q.multiply(temp.setFromAxisAngle(axisZ, -angle));
      }
      const tint = e.custom ? [curve(e.custom, u, true), 0, 0] : part.tint;
      layers.batch[e.kind].add(pos, q, size, alpha, e.gain, tint, height, depth);
    }
  }
};
var pulse = [90, 0, 0];
var tilt = [22, 38, 12];
var blink = [0, 1, 0.5, 0.8, 1, 0];
var ice = [0, 0, 0.2, 1, 0.7, 1, 1, 0];
var steady = [0, 0, 0.2, 0.9, 0.7, 0.9, 1, 0];
var shrink = [0, 1, 1, 0];
var snap = [0, 1, 0.4, 0.9, 1, 0];
var swell = [0, 0.25, 0.35, 1, 1, 1.15];
var stretch = [0, 0.3, 0.35, 0.8, 1, 1];
var debris = [0, 1, 0.6, 0.7, 1, 0];
var dissipate = [0, 1, 0.7, 0.9, 1, 0];
var fracture = [0, 1, 0.5, 0.7, 1, 0];
var royal = [0.1, 0.25, 1];
function burst(seed, power) {
  return new System(seed, [
    {
      kind: "hand",
      life: 0.22,
      size: power,
      grow: [0, 0.3, 0.25, 1, 1, 0.7],
      alpha: [0, 1, 0.35, 0.7, 1, 0]
    },
    { kind: "star", life: 0.2, size: 2 * power, grow: [0, 0.3, 0.3, 1, 1, 0.8], alpha: blink },
    {
      kind: "round",
      life: 0.5,
      size: 2.6 * power,
      tilt: pulse,
      grow: [0, 0.08, 0.4, 0.7, 1, 1],
      alpha: [0, 1, 0.5, 0.6, 1, 0]
    },
    {
      kind: "frame",
      count: 2,
      life: [0.3, 0.42],
      size: [0.55 * power, 0.85 * power],
      angle: [0, 90],
      spin: [-140, 140],
      grow: [0, 0.15, 0.5, 0.85, 1, 1],
      alpha: blink
    },
    {
      kind: "bit",
      count: 22 * power,
      life: [0.3, 0.7],
      size: [0.03, 0.09],
      speed: [power, 3.5 * power],
      sphere: 0.1,
      drag: 3,
      grow: shrink,
      alpha: [0, 1, 0.7, 1, 1, 0],
      color: "ice"
    }
  ]);
}
function channel(seed, duration) {
  return new System(
    seed,
    [
      {
        kind: "hand",
        rate: 7,
        life: [0.35, 0.5],
        size: [0.4, 0.55],
        gain: 0.48,
        alpha: [0, 0, 0.3, 0.55, 1, 0]
      },
      {
        kind: "face",
        rate: 1.8,
        life: [1.1, 1.4],
        size: [0.2, 0.28],
        tumble: 160,
        grow: [0, 0.2, 0.2, 1, 0.8, 1, 1, 0.2],
        alpha: [0, 0, 0.15, 1, 0.8, 1, 1, 0]
      },
      { kind: "core", rate: 3, life: [0.4, 0.6], size: [0.08, 0.12], tumble: 260, gain: 0.48, alpha: ice },
      {
        kind: "round",
        rate: 2,
        life: 0.8,
        size: 2.4,
        tilt: pulse,
        grow: [0, 0.06, 0.5, 0.7, 1, 1],
        alpha: [0, 0, 0.1, 0.85, 1, 0]
      },
      {
        kind: "star",
        rate: 6,
        life: [0.14, 0.24],
        size: [0.8, 1.4],
        gain: 0.59,
        alpha: [0, 0, 0.3, 0.6, 1, 0]
      },
      {
        kind: "bit",
        rate: 20,
        life: [0.45, 0.9],
        size: [0.018, 0.045],
        sphere: 0.28,
        orbit: true,
        grow: [0, 1, 1, 0.2],
        alpha: ice,
        color: "ice"
      }
    ],
    duration
  );
}
function reticle(seed, duration) {
  return new System(
    seed,
    [
      { kind: "ring", delay: 0.32, life: 0.28, size: 1, grow: [0, 1, 1, 1.9], alpha: [0, 0.9, 1, 0] },
      { kind: "blink", delay: 0.32, life: 0.16, size: 2.2, grow: [0, 0.4, 0.3, 1, 1, 0.7], alpha: shrink },
      {
        kind: "blip",
        rate: 9,
        delay: 0.32,
        life: [0.25, 0.5],
        size: [0.02, 0.045],
        circle: 0.47,
        thickness: 0.1,
        alpha: [0, 0, 0.15, 1, 0.7, 1, 1, 0]
      }
    ],
    duration
  );
}
function spawn(seed) {
  return new System(seed, [
    { kind: "shade", life: 0.4, size: 4, grow: [0, 0.5, 1, 1], alpha: [0, 0, 0.2, 0.85, 1, 0] },
    {
      kind: "glaze",
      life: 0.2,
      size: 2.2,
      gain: 0.6,
      grow: [0, 0.4, 0.3, 1, 1, 0.6],
      alpha: [0, 1, 0.4, 0.7, 1, 0]
    },
    { kind: "star", life: 0.14, size: 3, grow: [0, 0.3, 0.3, 1, 1, 0.7], alpha: [0, 0.6, 1, 0] },
    {
      kind: "frame",
      count: 2,
      life: [0.2, 0.26],
      size: [1.8, 2.6],
      angle: [0, 90],
      spin: [160, 260],
      grow: [0, 1, 1, 0.12],
      alpha: [0, 0, 0.3, 1, 1, 0.6]
    },
    {
      kind: "bit",
      count: 12,
      life: [0.16, 0.26],
      size: [0.05, 0.11],
      speed: [-5, -8],
      sphere: 1.5,
      thickness: 0.2,
      alpha: [0, 0, 0.3, 1, 1, 0.5],
      color: "ice"
    }
  ]);
}
function bullet(seed, duration) {
  return new System(
    seed,
    [
      { kind: "shade", rate: 6, life: [0.4, 0.5], size: [2.4, 3], alpha: [0, 0, 0.25, 0.8, 0.7, 0.8, 1, 0] },
      {
        kind: "body",
        rate: 4,
        life: [0.4, 0.5],
        size: [0.46, 0.56],
        tumble: 200,
        alpha: [0, 0, 0.2, 0.95, 0.75, 0.95, 1, 0]
      },
      {
        kind: "bullet",
        rate: 5,
        life: [0.35, 0.5],
        size: [0.5, 0.66],
        tumble: 220,
        grow: [0, 0.5, 0.25, 1, 1, 0.8],
        alpha: [0, 0, 0.2, 0.8, 0.7, 0.8, 1, 0]
      },
      { kind: "core", rate: 5, life: [0.16, 0.24], size: [0.14, 0.2], tumble: 300, alpha: steady },
      {
        kind: "glaze",
        rate: 4,
        life: [0.25, 0.35],
        size: [1.5, 1.9],
        gain: 0.4,
        alpha: [0, 0, 0.3, 0.6, 1, 0]
      },
      { kind: "star", rate: 5, life: [0.1, 0.16], size: [1.6, 2.6], alpha: [0, 0, 0.3, 0.5, 1, 0] },
      {
        kind: "bit",
        rate: 9,
        life: [0.2, 0.4],
        size: [0.04, 0.09],
        sphere: 0.3,
        grow: [0, 1, 1, 0.3],
        alpha: [0, 0, 0.2, 1, 0.6, 1, 1, 0],
        color: "ice"
      }
    ],
    duration
  );
}
function impact(seed, big) {
  if (!big)
    return new System(seed, [
      { kind: "shade", life: 0.35, size: 4.5, grow: [0, 0.5, 1, 1], alpha: [0, 0.8, 0.4, 0.6, 1, 0] },
      { kind: "flash", life: 0.18, size: 0.9, tilt, grow: swell, gain: 0.23, alpha: snap },
      {
        kind: "prism",
        delay: 0.03,
        life: 0.3,
        size: 2.6,
        tilt,
        grow: stretch,
        gain: 0.45,
        alpha: fracture,
        color: royal
      },
      {
        kind: "star",
        life: 0.14,
        size: 4.5,
        grow: [0, 0.3, 0.25, 1, 1, 0.7],
        gain: 0.34,
        alpha: [0, 0.9, 0.4, 0.8, 1, 0]
      },
      {
        kind: "face",
        delay: 0.04,
        count: 7,
        life: [0.35, 0.7],
        size: [0.12, 0.3],
        speed: [4, 11],
        sphere: 0.4,
        drag: 3.2,
        tumble: 300,
        grow: debris,
        alpha: dissipate
      }
    ]);
  const chroma = [];
  const colors = [[1, 0.1, 0.06], [0.06, 1, 0.25], royal];
  for (let i = 0; i < 3; i++) {
    const scale = 1 + 0.12 * i;
    chroma.push({
      kind: "prism",
      delay: 0.03 + (scale - 1) * 0.17,
      life: 0.42,
      size: 3.6 * scale,
      tilt,
      grow: stretch,
      gain: 0.38,
      alpha: fracture,
      color: colors[i]
    });
  }
  return new System(seed, [
    {
      kind: "smoke",
      delay: 0.04,
      count: 9,
      life: [0.75, 1.2],
      size: [1.6, 2.6],
      speed: [0.6, 2.4],
      sphere: 0.5,
      drag: 1.8,
      angle: [0, 360],
      spin: [-30, 30],
      grow: [0, 0.5, 1, 1.6],
      alpha: [0, 0, 0.12, 0.72, 1, 0]
    },
    {
      kind: "shell",
      delay: 0.07,
      life: 0.5,
      size: 4.2,
      tilt: [0, 0, 0],
      grow: [0, 0.35, 0.4, 0.85, 1, 1],
      gain: 0.14,
      alpha: [0, 0.9, 0.3, 0.7, 1, 0]
    },
    {
      kind: "glaze",
      life: 0.6,
      size: 7.5,
      grow: [0, 0.4, 0.15, 1, 1, 0.75],
      gain: 2.4 * 0.17,
      alpha: [0, 1, 0.25, 0.6, 1, 0]
    },
    ...chroma,
    {
      kind: "round",
      delay: 0.06,
      life: 0.38,
      size: 6.4,
      grow: [0, 0.15, 0.4, 0.75, 1, 1],
      gain: 0.42,
      alpha: [0, 1, 0.5, 0.6, 1, 0]
    },
    {
      kind: "round",
      delay: 0.1,
      life: 0.45,
      size: 5.2,
      tilt: [75, 0, 0],
      grow: [0, 0.2, 0.4, 0.75, 1, 1],
      gain: 0.42,
      alpha: [0, 0.8, 0.5, 0.5, 1, 0]
    },
    { kind: "flash", life: 0.24, size: 1.3, tilt, grow: swell, gain: 0.23, alpha: snap },
    {
      kind: "bit",
      count: 8,
      life: [0.07, 0.15],
      size: [0.3, 0.75],
      sphere: 0.45,
      gain: 0.76,
      alpha: [0, 1, 0.6, 1, 1, 0]
    },
    { kind: "star", life: 0.17, size: 7, grow: [0, 0.3, 0.25, 1, 1, 0.7], gain: 0.34, alpha: snap },
    {
      kind: "face",
      delay: 0.06,
      count: 18,
      life: [0.45, 0.95],
      size: [0.14, 0.36],
      speed: [4, 12],
      sphere: 0.4,
      drag: 3.2,
      tumble: 300,
      grow: debris,
      alpha: dissipate
    },
    {
      kind: "glint",
      delay: 0.1,
      count: 30,
      life: [0.5, 1],
      size: [0.04, 0.09],
      speed: [0.5, 3],
      sphere: 1.2,
      drag: 2,
      noise: true,
      gain: 0.76,
      alpha: [0, 0, 0.1, 1, 0.3, 0.3, 0.5, 1, 0.75, 0.2, 1, 0]
    }
  ]);
}

// gallery:feedback.ts
import * as T8 from "three/webgpu";
var fade = [0, 1, 1, 0];
var flash = [0, 1, 0.5, 1, 1, 0];
var sparks = [0, 1, 0.6, 1, 1, 0];
var steady2 = [0, 1, 1, 1];
var shrink2 = [0, 1, 0.75, 1, 1, 0];
var thin = [0, 1, 1, 0.05];
var length = [0, 0.4, 0.3, 1, 1, 1.1];
var large = [0, 0.35, 0.25, 1, 1, 1.15];
var arcs = [0, 1, 0.7, 1, 1, 0];
var quick = [0, 1, 0.4, 0.8, 1, 0];
var lightning = [0.31, 0.84, 1];
var core = [0.6964, 0.9296, 1];
var ice2 = [0.2, 0.72, 1];
var warm = [1, 0.8, 0.6];
var cold = [0.3, 0.72, 1];
var burn = [0, 0.3, 0.08, 1, 1, 0];
var axisY2 = new V(0, 1, 0);
var axisX = new V(1, 0, 0);
var identity = new T8.Quaternion();
var ground = new T8.Quaternion().setFromAxisAngle(axisX, -Math.PI * 0.5);
var normal = new T8.Quaternion().setFromAxisAngle(axisX, Math.PI * 0.5);
function droneHit(seed) {
  return new System(seed, [
    {
      kind: "cross",
      life: 0.13,
      size: 0.3,
      height: 5.5,
      angle: [38, 52],
      grow: thin,
      growY: length,
      alpha: flash
    },
    {
      kind: "cross",
      life: 0.13,
      size: 0.3,
      height: 5.5,
      angle: [-52, -38],
      grow: thin,
      growY: length,
      alpha: flash
    },
    { kind: "pop", life: 0.08, size: 2.6, alpha: fade },
    { kind: "ripple", life: 0.2, size: 4.2, grow: [0, 0.15, 0.4, 0.8, 1, 1], alpha: [0, 1, 0.5, 0.7, 1, 0] },
    {
      kind: "spark",
      count: 20,
      life: [0.2, 0.42],
      size: [0.05, 0.11],
      speed: [10, 28],
      sphere: 0.25,
      drag: 3,
      gravity: 0.5,
      stretch: [3.5, 0.05],
      alpha: sparks
    },
    {
      kind: "plate",
      count: 4,
      life: [0.6, 1.1],
      size: 0.3,
      height: 0.08,
      depth: 0.2,
      speed: [4, 10],
      sphere: 0.4,
      gravity: 1.3,
      tumble: 420,
      grow: shrink2,
      alpha: steady2
    }
  ]);
}
function droneKill(seed) {
  return new System(seed, [
    {
      kind: "wreck",
      count: 8,
      life: [1, 1.8],
      size: [2.2, 3.6],
      speed: [0.8, 3],
      sphere: 0.8,
      drag: 1.5,
      angle: [0, 360],
      spin: [-25, 25],
      grow: [0, 0.5, 1, 1.6],
      alpha: [0, 0, 0.1, 0.6, 1, 0]
    },
    {
      kind: "fire",
      count: 7,
      life: [0.3, 0.55],
      size: [1.6, 2.8],
      speed: [0.5, 3],
      sphere: 0.5,
      angle: [0, 360],
      grow: [0, 0.5, 1, 1.3],
      alpha: [0, 1, 0.2, 0.9, 1, 0]
    },
    {
      kind: "shock",
      life: 0.4,
      size: 8,
      grow: [0, 0.1, 0.35, 0.75, 1, 1],
      alpha: [0, 1, 0.6, 0.8, 1, 0],
      custom: [0, 0, 0.4, 0.1, 1, 0.95]
    },
    { kind: "warm", life: 0.14, size: 4.5, grow: [0, 0.3, 0.25, 1, 1, 0.6], alpha: quick },
    {
      kind: "plate",
      count: 16,
      life: [1, 1.9],
      size: 0.5,
      height: 0.12,
      depth: 0.35,
      speed: [5, 15],
      sphere: 0.6,
      gravity: 1.3,
      drag: 0.3,
      tumble: 420,
      grow: shrink2,
      alpha: steady2
    },
    {
      kind: "embers",
      count: 40,
      life: [0.3, 0.8],
      size: [0.05, 0.12],
      speed: [8, 22],
      sphere: 0.3,
      drag: 2,
      gravity: 0.8,
      stretch: [2.5, 0.05],
      alpha: sparks
    },
    { kind: "arc", count: 3, life: [0.07, 0.13], size: [2.2, 3.4], angle: [0, 360], alpha: arcs },
    {
      kind: "arc",
      count: 3,
      life: [0.07, 0.13],
      size: [2.2, 3.4],
      angle: [0, 360],
      delay: 0.08,
      alpha: arcs
    },
    {
      kind: "kill",
      count: 2,
      life: 0.2,
      size: 0.5,
      height: 13,
      angle: [40, 50],
      grow: thin,
      growY: large,
      alpha: flash
    },
    {
      kind: "kill",
      count: 2,
      life: 0.2,
      size: 0.5,
      height: 13,
      angle: [-50, -40],
      grow: thin,
      growY: large,
      alpha: flash
    },
    { kind: "flare", life: 0.22, size: 9, grow: [0, 0.3, 0.2, 1, 1, 0.4], alpha: quick },
    { kind: "warm", life: 0.09, size: 7, alpha: fade },
    {
      kind: "embers",
      count: 34,
      life: [0.25, 0.5],
      size: [0.07, 0.16],
      speed: [22, 46],
      sphere: 0.3,
      drag: 3,
      stretch: [5, 0.06],
      alpha: sparks
    }
  ]);
}
function groundBurst(seed) {
  return new System(seed, [
    {
      kind: "spark",
      count: 9,
      life: [0.25, 0.6],
      size: [0.04, 0.09],
      speed: [4, 11],
      sphere: 0.35,
      cone: 38,
      drag: 1.5,
      gravity: 1.3,
      stretch: [2.2, 0.04],
      alpha: flash,
      color: ice2
    },
    {
      kind: "glint",
      life: 0.2,
      size: 3.2,
      tilt: [90, 0, 0],
      gain: 0.5,
      grow: [0, 0.4, 0.3, 1, 1, 1.2],
      alpha: [0, 0.55, 1, 0],
      color: ice2
    }
  ]);
}
function hash(k) {
  const n = Math.imul(k, 747796405) + 2891336453;
  return (Math.imul(n ^ n >>> 16, 2246822519) & 65535) / 65536;
}
var p = new V();
var o = new V();
var view = new V();
var dir = new V();
var side = new V();
var cross = new V();
var basis = new T8.Matrix4();
var q2 = new T8.Quaternion();
function front(layers, eye2, cam2, point, u, seed, scale) {
  if (u < 0 || u >= 1) return;
  view.subVectors(eye2, point);
  const d = view.length(), fade2 = 1 - u, flash2 = Math.exp(-u * 8.4);
  if (d < 0.68) return;
  view.divideScalar(d);
  o.copy(point).addScaledVector(view, Math.min(0.23, d * 0.016));
  layers.batch.front.add(o, cam2, 2.8 * (0.51 + 0.49 * flash2) * scale, 1, flash2 * fade2 * 3.7, core);
  for (let i = 0; i < 14; i++) {
    const k = seed + i * 37, h = hash(k), g = hash(k + 1), b = hash(k + 2);
    const a = i * 2.4 + g * 0.71;
    dir.set(Math.cos(a), g * 1.3, -Math.sin(a)).normalize();
    const extent = 2.5 * (0.26 + 0.83 * b) * scale;
    const len = extent * 0.17 * (1 - 0.72 * u);
    p.copy(o).addScaledVector(dir, extent * u * (1.68 - 0.68 * u) + len * 0.5);
    p.y -= 0.41 * u * u;
    side.crossVectors(view, dir).normalize();
    cross.crossVectors(dir, side);
    q2.setFromRotationMatrix(basis.makeBasis(dir, side, cross));
    layers.batch.streak.add(
      p,
      q2,
      len,
      1,
      (1.1 + g * 5.3) * fade2 * fade2 * 1.15,
      lightning,
      2 * (0.042 + 0.055 * h) * scale
    );
  }
}
function feedback(h, shots) {
  const burstScale = h.params.burstScale ?? 1;
  const hits = [], scars = [];
  const last = /* @__PURE__ */ new Map();
  const killed = /* @__PURE__ */ new Set();
  let serial = 0, sparkTime = -Infinity;
  const random = rand(71111);
  function scar(time, on, radius) {
    const point = on.clone().setY(0.04);
    if (scars.some((s) => time - s.time <= 0.35 && point.distanceToSquared(s.point) < (0.4 * radius) ** 2))
      return;
    const angle = new T8.Quaternion().setFromAxisAngle(axisY2, random() * tau).multiply(ground);
    const particles2 = time - sparkTime > 0.06 ? groundBurst(scars.length + 39518) : void 0;
    if (particles2) sparkTime = time;
    scars.push({ time, point, angle, radius, seed: random(), particles: particles2 });
  }
  const drones = Object.keys(h.samples[0].marks).filter((k) => /^drone\d+$/.test(k));
  const ordered = [...shots].sort((a, b) => a.hit - b.hit);
  const finished = /* @__PURE__ */ new Set();
  const baseScale = 1.35, reach = 2.5 + 1.7 * baseScale;
  for (const shot of ordered) {
    let drone = function(key, point, kill) {
      if (killed.has(key)) return;
      damaged = true;
      if (kill) killed.add(key);
      else if (time - (last.get(key) ?? -Infinity) < 0.07) return;
      last.set(key, time);
      const seed = shot.id + 127371 + key * 43;
      const particles2 = kill ? droneKill(seed) : droneHit(seed);
      const scale = baseScale * 0.48 * clamp(from.distanceTo(point) * 0.035, 1, 5);
      hits.push({ time, point, contact, kind: kill ? "kill" : "hit", particles: particles2, scale, front: 0 });
    };
    const time = shot.hit, id = shot.target.id;
    const contact = shot.target.sample(time, new V());
    const at = h.at(time), from = at.marks.view ?? at.hero;
    const prev = h.at(time - 1 / 60).marks, before = h.at(time - 2 / 60).marks;
    let damaged = false;
    if (!drones.length) drone(id, shot.impact, time === shot.target.release);
    for (const name of drones) {
      const current = at.marks[name], old = prev[name];
      const point = current ?? old;
      if (!point || point.distanceToSquared(contact) > reach * reach) continue;
      const key = Number(name.slice(5));
      if (current) drone(key, current, false);
      else {
        const where = point.distanceToSquared(contact) < 0.1 ? shot.impact : before[name] ? point.clone().multiplyScalar(2).sub(before[name]) : point;
        drone(key, where, true);
      }
    }
    const skip = hits.some((s) => s.front && time - s.time < 0.075 && s.contact.distanceToSquared(contact) < 1.25 ** 2) || hits.filter((s) => s.front && s.time === time).length >= 4;
    if (damaged && !skip)
      hits.push({ time, point: shot.impact, contact, kind: "pulse", scale: 1, front: ++serial * 17 % 971 });
    if (contact.y <= 5) scar(time, contact, 2.4);
    if (time === shot.target.release && !finished.has(id)) {
      if (contact.y <= 45) scar(time, contact, 4.6);
      finished.add(id);
    }
  }
  const draw = (layers, cam2, eye2, time, light) => {
    for (const event of hits) {
      const age = time - event.time;
      if (age < -1e-6 || age > 1.9) continue;
      const kill = event.kind === "kill";
      event.particles?.draw(layers, cam2, age + 1 / 60, event.point, normal, event.scale * burstScale);
      if (event.front)
        front(layers, eye2, cam2, event.contact, Math.max(age, 0) / 0.54, event.front, burstScale);
      if (kill) light(event.point, warm, 30 * 0.68 * curve(burn, sat2(age / 0.45), true), 26);
      else if (event.particles) light(event.point, cold, 12 * 0.68 * (1 - sat2(age / 0.16)), 12);
    }
    for (const s of scars) {
      const age = time - s.time;
      if (age < 0 || age >= 3.6) continue;
      layers.batch.scar.add(s.point, s.angle, s.radius * 2, 1, 1, [age, s.seed, 0]);
      s.particles?.draw(layers, cam2, age + 1 / 60, s.point, identity, clamp(s.radius * 0.45, 0.6, 4));
    }
  };
  return { draw, hits };
}

// gallery:cast.ts
var up2 = new V(0, 1, 0);
var zero = new V();
var axis = new V(0, 0, 1);
var turn = new T9.Quaternion();
var eye = new V();
var direction = new V();
var temp2 = new V();
var orientation = new T9.Quaternion();
var cam = new T9.Quaternion();
var rotation2 = new T9.Quaternion();
var basis2 = new T9.Matrix4();
var face = (a, b) => new T9.Quaternion().setFromRotationMatrix(basis2.lookAt(a, b, up2));
var ice3 = [0.3, 0.65, 1];
var hitColor = [0.3, 0.6, 1];
var ringLight = [0.35, 0.7, 1];
var glowIn = [0, 0.3, 0.12, 1, 1, 0];
var glowLoop = [0, 0.75, 0.3, 1, 0.6, 0.8, 1, 0.75];
var glowHit = [0, 0.4, 0.1, 1, 1, 0];
function cast(h, layers, locks, shots) {
  const reticleSize = h.params.reticleSize ?? 1;
  const burstScale = h.params.burstScale ?? 1;
  const first = h.at(0), last = h.at(h.release);
  const hands = new Path(), palm = new V();
  for (const sample of h.samples) hands.add(sample.t, anchor(sample));
  const initial = anchor(first), finale = anchor(last);
  const begin = burst(150156, 1), end = burst(132742, 1.5), hand = channel(602316, h.release * 0.5 - 1e-5);
  const startQ = face(zero, first.forward), endQ = face(zero, last.forward);
  const marks = locks.map((m) => ({
    lock: m,
    blips: reticle(4409 + m.id, Math.min(h.duration, m.release) - m.start),
    seed: rand(m.id + 912)() * 10,
    point: new V()
  }));
  const volley = shots.map((s) => {
    const assembly = 3598 + s.id * 28;
    const base = s.id * 247 + 767;
    const from = h.at(s.hit).marks.view ?? h.at(s.hit).hero;
    return {
      shot: s,
      pop: spawn(assembly),
      body: bullet(base + 1, s.hit - s.birth),
      strike: impact(base + 2, s.big),
      hitQ: face(s.impact, from)
    };
  });
  const world = feedback(h, shots);
  const batch = layers.batch;
  const lamps = h.state?.lamps.value.elements, colors = h.state?.colors.value.elements;
  const state = h.state;
  const original = state && {
    lamps: state.lamps.value.clone(),
    colors: state.colors.value.clone(),
    target: state.target.value.clone(),
    charge: state.charge.value
  };
  let lampIndex = 0, halfFov = 0, near = 0;
  const pos2 = new V(), velocity2 = new V(), airPos = new V();
  const fixed = new T9.Quaternion();
  function light(p2, c, power, range) {
    if (!lamps || !colors || lampIndex >= 4 || power < 1e-3) return;
    const base = lampIndex++ * 4;
    p2.toArray(lamps, base);
    lamps[base + 3] = 1 / (range * range);
    for (let i = 0; i < 3; i++) colors[base + i] = power * c[i] * c[i];
  }
  function air(p2, x, y, strength, t) {
    if (strength < 5e-3) return;
    const depth = temp2.subVectors(p2, eye).dot(direction);
    if (depth <= near) return;
    const width = x * 1.12, height = y * 0.99;
    const k = Math.min(1, depth * halfFov * 1.16 / Math.max(1e-3, width * 0.62, height));
    airPos.copy(p2).addScaledVector(direction, 0.08 * height * k);
    batch.wash.add(
      airPos,
      cam,
      2 * width * k,
      0.385 * sat2(strength) * smooth2(0.09, 0.48, k),
      1,
      [t, 0, 0],
      2 * height * k
    );
  }
  return {
    strikes: world.hits,
    draw(f) {
      const t = f.t, released = Math.abs(t - h.release) < 1e-6 ? 0 : t - h.release;
      const camera = f.camera;
      camera.getWorldPosition(eye);
      camera.getWorldQuaternion(cam);
      camera.getWorldDirection(direction);
      halfFov = Math.tan(camera.getEffectiveFOV() * rad * 0.5);
      near = camera.near;
      lampIndex = 0;
      if (state) {
        colors.fill(0);
        lamps.fill(0);
        state.charge.value = 0;
      }
      layers.begin(t);
      if (t > 0 && released < 0.7) {
        const p2 = hands.sample(t, palm);
        orientation.setFromRotationMatrix(basis2.lookAt(zero, f.forward, up2));
        const power = 4.5 * 0.68 * curve(glowLoop, t * 2 % 1, true) * (1 - sat2(released / 0.25));
        const onset = 9 * curve(glowIn, sat2(t / 0.4), true);
        const release = released >= 0 && locks.length ? 13.5 * curve(glowIn, sat2(released / 0.4), true) : 0;
        if (state) {
          state.target.value.copy(p2);
          state.charge.value = (onset + power + release) * 0.24;
        }
        light(initial, ringLight, onset, 9);
        light(p2, ice3, power, 7);
        light(finale, ringLight, release, 9);
        begin.draw(layers, cam, t, initial, startQ);
        if (released < 0.6) hand.draw(layers, cam, t * 0.5, p2, orientation);
        if (locks.length) end.draw(layers, cam, released, finale, endQ);
        air(p2, 0.95, 0.72, 0.74 * smooth2(0, 0.19, t) * (1 - smooth2(0, 0.24, released)), t);
      }
      for (const { lock, point, blips, seed } of marks) {
        const elapsed = t - lock.start, tail = t - lock.release;
        if (elapsed < -1e-6 || tail > 0.35) continue;
        const age = elapsed + 1 / 60, r = tail < 0 ? 0 : sat2((tail + 1 / 60) / 0.3);
        lock.sample(t + 1 / 60, point);
        const depth = Math.max(0.1, temp2.subVectors(point, eye).dot(direction));
        const height = 2 * depth * halfFov;
        const size = clamp(7 * 0.7, 0.085 * 0.79 * height, 0.45 * height) * reticleSize;
        const k = sat2(age / 0.32), u = (1 - k) ** 3, since = age - 0.32;
        const scale = mix(1, 2.12, u) * mix(1, 1.29, 1 - (1 - r) ** 2);
        const alpha = sat2(k * 2.5) * (1 - r);
        let bright = 1;
        if (since >= 0) {
          bright += 1.25 * Math.exp(-since / 0.28 * 3);
          bright *= 1 - 0.18 * (0.5 + 0.5 * Math.sin((age + seed) * 23)) * (0.5 + 0.5 * Math.sin((age + seed) * 7.3));
        }
        if (tail >= 0) bright *= mix(1.38, 1, r);
        const pulse2 = since < 0 ? 1 : 1 + 0.06 * Math.sin(since * 1.6 * tau);
        rotation2.copy(cam).multiply(turn.setFromAxisAngle(axis, (u * 200 + Math.max(since, 0) * 55) * rad));
        batch.ring.add(point, rotation2, size * scale, alpha, bright);
        rotation2.copy(cam).multiply(turn.setFromAxisAngle(axis, -u * 135 * rad));
        batch.corners.add(point, rotation2, size * 0.62 * mix(scale, 1, 0.35) * pulse2, alpha, bright);
        if (since >= 0) batch.dot.add(point, cam, size * 0.45 * sat2(since / 0.1 + 1e-3), alpha, bright);
        blips.draw(layers, cam, age, point, cam, size);
        air(point, 0.87 * size, 0.87 * size, 0.8 * smooth2(0, 0.32, age) * (1 - smooth2(0, 1, r)), age);
      }
      for (const { shot, pop, body, strike, hitQ } of volley) {
        const age = t - shot.birth, since = t - shot.hit;
        if (age < -1e-6 || since > 1.3) continue;
        pop.draw(layers, cam, age + 1 / 60, shot.start, fixed, 0.42);
        if (since < -1e-6) {
          const scale = shot.pose(t, pos2, velocity2);
          if (age >= shot.hover && velocity2.lengthSq() > 1e-6)
            rotation2.setFromRotationMatrix(basis2.lookAt(zero, velocity2, up2));
          else rotation2.copy(shot.spin);
          body.draw(layers, cam, (age + 1 / 60) * 0.5, pos2, rotation2, scale);
        } else {
          strike.draw(layers, cam, since + 1 / 60, shot.impact, hitQ, shot.endScale * 0.81 * burstScale);
          if (shot.big) light(shot.impact, hitColor, 0.68 * 16 * curve(glowHit, sat2(since / 0.4), true), 16);
        }
      }
      world.draw(layers, cam, eye, t, light);
      layers.commit();
    },
    dispose() {
      if (state && original) {
        state.lamps.value.copy(original.lamps);
        state.colors.value.copy(original.colors);
        state.target.value.copy(original.target);
        state.charge.value = original.charge;
      }
    }
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "scanStrength",
    label: "Scan overlay",
    min: 0,
    max: 1,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1
  },
  {
    id: "glitchAmount",
    label: "Glitch strength",
    min: 0,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 0.18
  },
  {
    id: "gridIntensity",
    label: "Grid brightness",
    min: 0,
    max: 3,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 1
  },
  {
    id: "sweepRate",
    label: "Sweep speed",
    min: 0.65,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1
  },
  {
    id: "reticleSize",
    label: "Lock ring size",
    min: 0.55,
    max: 1.45,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.3
  },
  {
    id: "trailLength",
    label: "Projectile trail length",
    min: 0.4,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.4
  },
  {
    id: "burstScale",
    label: "Impact size",
    min: 0.5,
    max: 1.6,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.88
  },
  ...castControls
];
var names = [
  "ScanRing",
  "ScanBox",
  "Glow",
  "GlowSoft",
  "Ring",
  "Square",
  "SquareSolid",
  "InfoFace",
  "InfoEdge",
  "InfoStar",
  "Smoke",
  "NoiseCloud",
  "Digital",
  "Spark",
  "Flare",
  "NoiseCell",
  "NoiseRidge",
  "ShockRing",
  "GroundScar"
];
async function create(h) {
  const loader = new PackLoader();
  const masks = {};
  await Promise.all(
    names.map(async (name) => {
      const map = await loader.loadAsync(assetUrl("fx/scan/T_FX_") + name + ".png");
      map.name = "Scan | " + name;
      map.colorSpace = T10.NoColorSpace;
      map.anisotropy = 8;
      if (name.startsWith("Noise") || name === "Digital" || name === "GroundScar")
        map.wrapS = map.wrapT = T10.RepeatWrapping;
      masks[name] = map;
    })
  );
  const { locks, shots } = collect(h);
  const wake = buildWake(h, shots, masks.InfoFace);
  const filter = scanFilter(h);
  const layers = new Layers(h, masks);
  const actions = cast(h, layers, locks, shots);
  const optics = refraction(h, filter, actions.strikes);
  const positions = locks.map(() => new T10.Vector3());
  return {
    draw(f) {
      const { t } = f;
      const visible = locks.filter((m) => m.start <= t + 1e-6 && t + 1e-6 < m.release);
      filter.draw(
        f,
        visible.map((m, i) => m.sample(Math.min(t, h.release), positions[i]))
      );
      wake.draw(t);
      actions.draw(f);
      optics.draw(f);
    },
    dispose() {
      optics.dispose();
      actions.dispose();
      layers.dispose();
      wake.dispose();
      filter.dispose();
      for (const mask of Object.values(masks)) mask.dispose();
    }
  };
}
export {
  create,
  parameters
};
