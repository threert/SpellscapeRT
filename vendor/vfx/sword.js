// ThreeRT VFX · Moonlit Blade · https://vfx.threert.dev/moonlit-blade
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

// gallery:wake.ts
import * as T3 from "three/webgpu";
import { attribute as attribute2, positionWorld, uniform as uniform2, wgslFn as wgslFn2 } from "three/tsl";

// gallery:stream.ts
import { PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "sword/" + name;

// gallery:stream.ts
import * as T from "three/webgpu";
var V3 = T.Vector3;
var Y = new V3(0, 1, 0);
var radians = Math.PI / 180;
var sat = (x) => Math.min(1, Math.max(0, x));
function ease(t) {
  t = sat(t);
  return t * t * (3 - 2 * t);
}
var brake = (t) => 1 - (1 - sat(t)) ** 3;
var lerp = (x, y, u) => x + (y - x) * u;
function frame(x, y, z, f, u = Y) {
  z.copy(f).normalize();
  x.crossVectors(z, u).normalize();
  y.crossVectors(x, z).normalize();
}
function turnY(d, a, out) {
  const c = Math.cos(a), s = Math.sin(a);
  return out.set(c * d.x - s * d.z, d.y, c * d.z + s * d.x);
}
function rotation(out, x, y, z) {
  return out.setFromEuler(spin.set(-x * radians, -y * radians, z * radians, "YXZ"));
}
var spin = new T.Euler();
function surface(name) {
  const m = new T.MeshBasicNodeMaterial();
  m.name = "Sword | " + name;
  m.fog = false;
  m.transparent = true;
  m.toneMapped = false;
  m.depthWrite = false;
  m.side = T.DoubleSide;
  m.forceSinglePass = true;
  m.blending = T.CustomBlending;
  m.blendSrc = T.OneFactor;
  m.blendDst = T.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = T.ZeroFactor;
  m.blendDstAlpha = T.OneFactor;
  return m;
}
async function map(name, srgb = true) {
  const t = await new PackLoader().loadAsync(assetUrl("fx/sword/") + name);
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
var Stream = class {
  mesh;
  data;
  vertices;
  index;
  triangles;
  sorted;
  patches = [];
  count = 0;
  nt = 0;
  start = 0;
  n = 0;
  constructor(mat, order, max) {
    const geo = new T.BufferGeometry();
    this.data = new Float32Array(max * 11);
    this.vertices = new T.InterleavedBuffer(this.data, 11).setUsage(T.DynamicDrawUsage);
    this.triangles = new Uint16Array(max * 6);
    this.sorted = new Uint16Array(max * 6);
    this.index = new T.BufferAttribute(this.sorted, 1).setUsage(T.DynamicDrawUsage);
    geo.setAttribute("position", new T.InterleavedBufferAttribute(this.vertices, 3, 0));
    geo.setAttribute("sUV", new T.InterleavedBufferAttribute(this.vertices, 4, 3));
    geo.setAttribute("sLit", new T.InterleavedBufferAttribute(this.vertices, 4, 7));
    geo.setIndex(this.index);
    this.mesh = new T.Mesh(geo, mat);
    this.mesh.name = mat.name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  add(p, u, v, z, w, r, g, b, a) {
    const d = this.data;
    let i = 11 * this.count++;
    d[i++] = p.x;
    d[i++] = p.y;
    d[i++] = p.z;
    d[i++] = u;
    d[i++] = v;
    d[i++] = z;
    d[i++] = w;
    d[i++] = r;
    d[i++] = g;
    d[i++] = b;
    d[i] = a;
  }
  triangle(a, b, c) {
    const d = this.triangles;
    d[this.nt++] = a;
    d[this.nt++] = b;
    d[this.nt++] = c;
  }
  grid(first, rows, cols) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = first + j * (cols + 1) + i, b = a + cols + 1;
        this.triangle(a, a + 1, b);
        this.triangle(b, a + 1, b + 1);
      }
  }
  patch(z) {
    let k = this.n++;
    const rec = this.patches[k] ?? { z, first: 0, end: 0 };
    rec.z = z;
    rec.first = this.start;
    rec.end = this.nt;
    while (k > 0 && this.patches[k - 1].z < z) {
      this.patches[k] = this.patches[k - 1];
      k--;
    }
    this.patches[k] = rec;
    this.start = this.nt;
  }
  flush() {
    if (this.nt > this.sorted.length || this.count * 11 > this.data.length)
      throw Error(this.mesh.name + " capacity exceeded");
    this.mesh.visible = this.nt !== 0;
    this.mesh.geometry.setDrawRange(0, this.nt);
    if (this.n) {
      let k = 0;
      for (let i = 0; i < this.n; i++) {
        const p = this.patches[i];
        for (let j = p.first; j < p.end; j++) this.sorted[k++] = this.triangles[j];
      }
      if (k !== this.nt) throw Error("Incomplete sword patch");
    } else this.sorted.set(this.triangles.subarray(0, this.nt));
    if (this.nt) {
      this.vertices.clearUpdateRanges();
      this.vertices.addUpdateRange(0, this.count * 11);
      this.vertices.needsUpdate = true;
      this.index.clearUpdateRanges();
      this.index.addUpdateRange(0, this.nt);
      this.index.needsUpdate = true;
    }
    this.n = this.start = this.nt = this.count = 0;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
};

// gallery:iris.ts
import * as T2 from "three/webgpu";
import {
  Fn,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  modelWorldMatrix,
  positionGeometry,
  sampler,
  screenSize,
  screenUV,
  uniform,
  varyingProperty,
  vec4,
  viewportTexture,
  wgslFn
} from "three/tsl";
var sweep = wgslFn(
  /* wgsl */
  `
fn irisSweep(grid:vec3f,span:vec2f,silk:vec4f,state:vec4f,shape:vec4f,
  mat:mat4x4f,cam:vec3f,viewMat:mat4x4f,proj:mat4x4f,res:vec2f) -> mat4x4f {
  let a=state.x;
  let kind=state.y;
  let seedAngle=state.z*6.283185;
  let signedAngle=state.w;
  let s=grid.x;
  let v=grid.y;
  let id=grid.z;
  let across=v*2.-1.;
  let width=shape.x;
  let radius=shape.y;
  let flight=shape.z;
  let moon=step(2.5,kind);
  let ult=step(1.5,kind);
  let sail=step(1.5,id)*(1.-step(11.5,id));
  let t=max(0.,a-sail*(.046+.008*id));
  let front=mix(.605+.395*smoothstep(0.,.25,t),1.,moon);
  let back=(1.-moon)*.81*smoothstep(.34,1.04,t);
  let k0=mix(span.x,span.y,s);
  let k=k0+sail*(.045*sin(id*2.31+seedAngle)+.15*(a-.24))*saturate(4.*k0*(1.-k0));
  let u=mix(back,front,k);
  let theta=(u-.5)*signedAngle;
  let sn=sin(theta);
  let cs=cos(theta);
  let radial=vec3f(sn,0.,cs);
  let tangent=vec3f(cs,0.,-sn);
  let axis=vec3f(0.,1.,0.);
  let tip=1.-smoothstep(.858,1.,k);
  let shoulder=.095+.97*pow(saturate(k),1.18)+.49*smoothstep(.63,.85,k);
  let bell=saturate(4.*k*(1.-k));
  let taper=mix(shoulder*tip*smoothstep(0.,.104,k),sqrt(bell),moon);
  let fan=width*taper*mix(1.,sqrt(bell),moon)*(1.-.66*smoothstep(mix(.38,.83,moon),1.,a));
  let ripple=sin(u*5.1+seedAngle-2.2*a);
  let drift=(.045+.092*a)*(1.-moon)+.022*moon*flight;
  let r=1.+drift+(1.-moon)*.032*(k-.5);
  var h=width*(.046*ripple+(.13+.056*ult)*(k-.5))*(1.-.62*moon);
  h+=moon*(.54*cs-.305+.085*flight)+(1.-moon)*(.175*cs-.054)*saturate(2.8-abs(signedAngle)*.52);
  let land=moon*smoothstep(.05,.99,flight);
  h=mix(h,.19*(cs-1.),land);
  var edge=radial*r+axis*h;
  edge.z=mix(edge.z,1.+(cs-1.)*.09,land);
  edge+=radial*(1.-moon)*(.076*smoothstep(.76,1.,k)-.04*(1.-k));
  let eye=irisUnit(cam-(mat*vec4f(edge,1.)).xyz);
  let wAxis=mat[1].xyz/radius;
  let wTan=(mat*vec4f(tangent,0.)).xyz/radius;
  let grazing=1.-smoothstep(.05,.48,abs(dot(eye,wAxis)));
  var gain=silk.w;
  var p=edge;
  var extrude=vec3f(0.);
  var bend=vec2f(0.);
  if(id<.5){
    let heel=max(.8-v,0.);
    p+=radial*((v-.8)*fan);
    p-=tangent*sign(signedAngle)*(1.-moon)*.164*fan*heel*smoothstep(.58,.9,k);
    p+=axis*land*(v-.8)*fan*.44;
    p+=axis*(fan*heel*(.16*ripple+.23*(k-.46)+.18*heel+.38*grazing+.12*moon));
    p.z-=moon*heel*heel*fan*.76;
  }else if(id<1.5){
    p+=axis*(across*fan*(.186+moon*.052+ult*.011));
    p-=radial*(across*across*fan*.044);
    gain*=.19+.81*grazing;
  }else if(id<11.5){
    let q=5.3*k-3.75*a+1.97*id+seedAngle;
    let curl=sin(q);
    let fold=sin(q*1.56+1.43);
    let bow=sqrt(saturate(4.*s*(1.-s)));
    let spread=width*(.34+.66*bow)*(.71+.81*a)*(1.+.22*ult);
    let lift=silk.y*(1.+.41*curl)+.072*fold;
    let off=silk.x+.113*curl+.037*fold;
    p+=spread*(radial*off+axis*lift);
    p.z-=moon*width*smoothstep(0.,.19,flight)*(.11+(.48+.13*curl)*(1.-bell)+.014*id);
    let halfSpan=width*silk.z*bow;
    if(id<3.5){
      let twist=q*.78+.61*fold;
      p+=across*halfSpan*(radial*cos(twist)+axis*sin(twist));
    }else{
      let crossView=irisUnit(cross(eye,wTan));
      let pixel=abs((proj*(viewMat*(mat*vec4f(p,1.)))).w)*2./max(1.,res.y*abs(proj[1].y));
      let halfWorld=halfSpan*radius;
      let padded=max(halfWorld,min(pixel*1.07,radius*.035));
      gain*=saturate(halfWorld/max(.00001,padded)*1.35);
      extrude=crossView*(padded*across);
    }
  }else{
    let screenNormal=irisUnit(cross(eye,wTan));
    p+=radial*((v-.52)*fan*1.78);
    extrude=wAxis*((v-.52)*radius*fan*.92*grazing);
    bend=(viewMat*vec4f(screenNormal,0.)).xy;
  }
  let world=(mat*vec4f(p,1.)).xyz+extrude;
  let clip=proj*(viewMat*vec4f(world,1.));
  return mat4x4f(clip,vec4f(s,v,u,id),
    vec4f(world.y,gain,smoothstep(-.34,.34,(u-.5)*sign(signedAngle)),grazing),vec4f(bend,0.,0.));
}
fn irisUnit(v:vec3f)->vec3f {
  return v*inverseSqrt(max(1e-7,dot(v,v)));
}
`
);
var cloth = wgslFn(
  /* wgsl */
  `
fn irisCloth(tc:vec4f,fx:vec4f,state:vec4f,shape:vec4f) -> vec4f {
  let s=tc.x;
  let v=tc.y;
  let u=tc.z;
  let id=tc.w;
  let a=state.x;
  let kind=state.y;
  let seed=state.z;
  let ult=step(1.5,kind);
  let moon=step(2.5,kind);
  let rich=step(.5,kind);
  let floorMask=smoothstep(0.,.105,fx.x-shape.w);
  let vv=abs(v*2.-1.);
  let aa=clamp(fwidth(v),.002,.16);
  let grad=fwidth(u);
  let fade=(1.-smoothstep(mix(.52,.82,moon),1.,a))*fx.y*floorMask;
  let ends=smoothstep(0.,.048,s)*smoothstep(0.,.029,1.-s);
  let lr=smoothstep(.09,.91,fx.z);
  var iris=mix(vec3f(.29,.105,.91),vec3f(.042,.39,1.09),lr);
  var ice=mix(vec3f(.87,.66,1.76),vec3f(.41,1.14,1.78),lr);
  var pearl=vec3f(2.65,3.30,3.85);
  if(kind>1.5){
    iris=mix(vec3f(.26,.042,1.26),vec3f(1.42,.028,.31),lr);
    ice=mix(vec3f(.61,.31,2.16),vec3f(2.12,.26,.67),lr);
    pearl=mix(vec3f(2.77,1.62,4.21),vec3f(4.65,1.54,2.7),lr);
  }
  let tail=smoothstep(.25,.98,a)*(1.-moon)+smoothstep(.8,1.,a)*moon;
  let pressure=.73+.27*smoothstep(.04,.68,s)+.23*exp2(-abs(s-.82)*13.);
  let ink=mix(vec3f(.012,.006,.063),vec3f(.057,.007,.087),ult);
  if(id>3.5){
    let w=1.-smoothstep(.04,1.,vv);
    let glint=.35+.65*irisSquare(saturate(4.*s*(1.-s)));
    let f=w*glint*ends*fade*(1.-.39*tail);
    let c=mix(ice,pearl,.19+.27*step(id,4.5));
    return vec4f(c*f,.71*f);
  }
  if(id>1.5){
    let fil=irisNoise(vec2f(4.*u-2.8*a+id,16.*v+sin(6.*u-3.*a)+seed*11.));
    let fold=abs(v-.70-.15*sin(5.*s-5.*a+id));
    let gleam=1.-smoothstep(.014,.038+aa,fold);
    let f=ends*fade*(1.-smoothstep(.47,1.,vv))*smoothstep(.08,.54,fil+.21-.43*tail);
    let c=mix(ink,iris,.10+.72*fil)*.86+ice*(.45*gleam+.095*fil);
    return vec4f(c*f,f*(.25+.28*fil+.12*gleam));
  }
  if(id>.5){
    let chatter=irisNoise(vec2f(181.*u-4.*a,seed*17.+1.8*v));
    let tooth=(chatter-.5)*(.066+.032*ult)*(1.-smoothstep(.003,.009,grad));
    let bevel=saturate(vv+tooth);
    let f=fade*ends*(1.-smoothstep(.75,.85+min(aa,.075),bevel))*(1.-.7*tail);
    let bevelInk=smoothstep(.43,.635,bevel);
    let core=1.-smoothstep(.02,.123+.035*ult+.015*moon+aa*.65,abs(2.*v-1.+tooth*.37));
    let satin=mix(iris*.36,iris*.78+ice*.35,1.-smoothstep(.03,.55,bevel));
    let c=mix(satin,ink,bevelInk)+pearl*core*.63;
    return vec4f(c*f*pressure,f*(.58+.31*max(core,bevelInk)));
  }
  let x=u*(3.2+abs(state.w)*.66)-a*2.85+31.*seed;
  let flow=v+(.067*sin(5.*u-4.*a+seed*9.)+.11*irisSquare(1.-s))*(1.-v);
  let cloud=irisNoise(vec2f(x,flow*6.));
  let warp=flow+.089*(cloud-.5)*(1.11-v);
  let brush=irisNoise(vec2f(x*1.13-.56*a,warp*21.+.53*cloud));
  let fibre=mix(irisNoise(vec2f(x*1.46,warp*65.+.72*brush)),.5,smoothstep(.008,.045,aa));
  let inside=.174+.35*(cloud-.5)+.18*(brush-.5)+.12*irisSquare(1.-s);
  let torn=smoothstep(inside-.031-aa,inside+.065+aa,warp);
  let dry=smoothstep(.09,.42,brush*.53+fibre*.18+.46*cloud+.33*v-.96*tail);
  let body=torn*dry*smoothstep(0.,.09,v)*(1.-smoothstep(.84,1.,v));
  let b=smoothstep(.15,.80,warp);
  let strand=smoothstep(.40,.84,brush+.24*(fibre-.5));
  let glass=(.08+.32*b+.46*b*b)*(.47+.48*strand+.33*cloud);
  var c=ink+iris*glass*(.68+.53*b)+ice*irisSquare(b)*(.08+.17*fibre);
  let groove=1.-smoothstep(.007,.021+aa,abs(warp-.697-.024*(brush-.5)));
  c*=1.-.58*groove;
  let grit=irisNoise(vec2f(u*129.-a*5.,v*4.+seed*19.));
  let split=.021*(brush-.5)+.022*(cloud-.5)+.010*(fibre-.5)+(.014+.021*ult)*(grit-.5);
  let y=v-.8+split;
  let width=.021+.004*rich+.005*ult+.007*moon;
  let hot=1.-smoothstep(width*.52,width*1.36+.62*aa,abs(y));
  let halo=exp2(-abs(y)*(31.-3.*ult));
  let edge=(1.-smoothstep(.86,1.,v))*smoothstep(.4,.68,v);
  let core=edge*(1.-smoothstep(.45,.99,tail))*(.82+.18*dry);
  let power=pressure*(1.-.17*fx.w);
  let glow=ice*halo*(.46+.1*rich)+pearl*hot*min(1.,width*2./aa);
  let aaLip=clamp(.54*aa,.003,.044);
  let lip=.838+(.012+.007*ult)*(brush-.5)-split;
  let outside=smoothstep(lip-aaLip,lip+aaLip,v);
  let rim=outside*(1.-smoothstep(.941-split-aaLip,.954-split+aaLip,v));
  let thread=1.-smoothstep(.002,.006+.42*aa,abs(v-lip-.064-.008*cloud));
  let f=fade*ends;
  let opacity=body*(.55+.31*b)+core*(.64*hot+.42*halo);
  let surface=(c*body+glow*core)*(1.-outside)+ink*rim*.68+ice*thread*.24;
  return vec4f(surface*f*power,saturate(opacity*(1.-outside)+rim*.96+thread*.32)*f);
}
fn irisSquare(x:f32)->f32{return x*x;}
fn irisHash(p:vec2f)->f32{
  let x=fract(p.xyx*vec3f(.1031,.1030,.0973));
  let y=x+vec3f(dot(x,x.yzx+vec3f(33.33)));
  return fract((y.x+y.y)*y.z);
}
fn irisNoise(p:vec2f)->f32{
  let lo=floor(p);
  let f=fract(p);
  let a=f*f*(vec2f(3.)-2.*f);
  return mix(mix(irisHash(lo),irisHash(lo+vec2f(1.,0.)),a.x),
    mix(irisHash(lo+vec2f(0.,1.)),irisHash(lo+vec2f(1.)),a.x),a.y);
}
`
);
var air = wgslFn(
  /* wgsl */
  `
fn irisLens(tc:vec4f,fx:vec4f,bend:vec4f,state:vec4f,shape:vec4f,buf:texture_2d<f32>,smp:sampler,uv:vec2f,res:vec2f)->vec4f {
  let y=(tc.y-.52)*2.;
  let a=state.x;
  let fade=(1.-smoothstep(.82,1.,a))*fx.y*smoothstep(0.,.105,fx.x-shape.w);
  let ends=smoothstep(0.,.048,tc.x)*smoothstep(0.,.029,1.-tc.x);
  let ice=mix(vec3f(.61,.31,2.16),vec3f(2.12,.26,.67),smoothstep(.09,.91,fx.z));
  let rip=sin(18.*y-11.*a+1.6*sin(tc.z*19.-8.*a));
  let lens=(1.-smoothstep(.07,.89,abs(y)))*ends*fade;
  let border=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
  let delta=bend.xy*vec2f(res.y/res.x,1.)*(.012*rip+.018*y)*smoothstep(0.,.035,border)*lens;
  let glass=textureSampleLevel(buf,smp,saturate(uv+delta),0.).rgb;
  let alpha=.77*lens;
  return vec4f((glass+ice*.009)*alpha,alpha);
}
`
);
function iris(pressure) {
  const state = uniform(new T2.Vector4()), shape = uniform(new T2.Vector4());
  const tc = varyingProperty("vec4", "silkUV"), fx = varyingProperty("vec4", "silkFX");
  const bend = varyingProperty("vec4", "silkBend");
  const material = surface(pressure ? "Lunar refraction" : "Iris silks");
  material.vertexNode = Fn(() => {
    const m = sweep(
      positionGeometry,
      attribute("span", "vec2"),
      attribute("silk", "vec4"),
      state,
      shape,
      modelWorldMatrix,
      cameraPosition,
      cameraViewMatrix,
      cameraProjectionMatrix,
      screenSize
    ).toVar();
    tc.assign(m.mul(vec4(0, 1, 0, 0)));
    fx.assign(m.mul(vec4(0, 0, 1, 0)));
    if (pressure) bend.assign(m.mul(vec4(0, 0, 0, 1)));
    return m.mul(vec4(1, 0, 0, 0));
  })();
  const image = pressure ? viewportTexture() : null;
  if (image) {
    image.value.magFilter = T2.LinearFilter;
    image.value.minFilter = T2.LinearFilter;
    material.fragmentNode = air(tc, fx, bend, state, shape, image, sampler(image), screenUV, screenSize);
  } else material.fragmentNode = cloth(tc, fx, state, shape);
  function dispose() {
    image?.value.dispose();
    material.dispose();
  }
  return { material, state, shape, dispose };
}

// gallery:wake.ts
function fan(pressure, silkWidth) {
  const p = [], span = [], silk = [], index = [];
  function strip(id, n, rows, start = 0, end = 1, offset = 0, lift = 0, width2 = 1, gain = 1) {
    if (pressure !== (id === 12)) return;
    if (id >= 2 && id <= 11) {
      if (silkWidth === 0) return;
      width2 *= silkWidth;
    }
    const stride = rows + 1;
    for (let x = 0; x <= n; x++)
      for (let y = 0; y <= rows; y++) {
        const i = p.length / 3;
        p.push(x / n, y / rows, id);
        span.push(start, end);
        silk.push(offset, lift, width2, gain);
        if (x !== n && y !== rows) index.push(i, i + 1, i + stride, i + stride, i + 1, i + stride + 1);
      }
  }
  strip(0, 128, 6);
  strip(1, 128, 2);
  strip(2, 96, 3, 0.01, 0.87, -0.3, 0.175, 0.129, 0.95);
  strip(3, 88, 3, 0.23, 0.99, 0.03, -0.144, 0.085, 0.84);
  strip(4, 90, 1, 0.06, 0.73, 0, 0.186, 0.014, 1);
  strip(5, 84, 1, 0.19, 0.87, -0.2, 0.145, 6e-3, 0.66);
  strip(6, 70, 1, 0.5, 0.99, 0.12, -0.079, 65e-4, 0.88);
  strip(7, 76, 1, 0.27, 0.94, -0.48, -0.17, 9e-3, 0.56);
  strip(8, 58, 1, 0.04, 0.41, 0.09, -0.116, 5e-3, 0.54);
  strip(9, 48, 1, 0.6, 0.91, 0.1, 0.094, 45e-4, 0.57);
  strip(10, 48, 1, 0.09, 0.34, -0.39, 0.101, 45e-4, 0.46);
  strip(11, 52, 1, 0.44, 0.73, -0.32, -0.22, 5e-3, 0.53);
  strip(12, 112, 2);
  const g = new T3.BufferGeometry();
  g.setAttribute("position", new T3.Float32BufferAttribute(p, 3));
  g.setAttribute("span", new T3.Float32BufferAttribute(span, 2));
  g.setAttribute("silk", new T3.Float32BufferAttribute(silk, 4));
  g.setIndex(index);
  return g;
}
function strikes(h) {
  const list = [];
  let scars2 = 0;
  for (const s of h.samples) {
    const m = s.marks;
    for (let i = 0; m["a" + i]; i++) {
      const key = "a" + i;
      const { x: kind, y: phase, z: sweep2 } = m[key + "K"];
      const { x: radius, y: endRadius, z: duration } = m[key + "R"];
      const x = new V3(), y = new V3(), z = new V3();
      frame(x, y, z, m[key + "F"], m[key + "U"]);
      list.push({
        t: s.t,
        origin: m[key],
        x,
        y,
        z,
        kind,
        phase,
        sweep: sweep2,
        radius,
        endRadius,
        duration,
        dest: m[key + "D"],
        scar: m.cadence.z > scars2,
        step: m.form.z,
        branch: m.cadence.x
      });
    }
    scars2 = m.cadence.z;
  }
  return list;
}
var point = wgslFn2(
  /* wgsl */
  `
fn irisPoint(uv:vec4f,y:f32,floorY:f32)->vec4f{
  let f=uv.x*(1.-smoothstep(.04,1.,abs(uv.y*2.-1.)))*smoothstep(0.,.105,y-floorY);
  return vec4f(mix(vec3f(.49,.69,1.36),vec3f(1.08,.47,1.13),uv.z)*f,.52*f);
}
`
);
function wake(h, cuts) {
  const reach = h.params.cutReach ?? 1;
  const sweep2 = h.params.sweepAngle ?? 1;
  const width2 = h.params.cutWidth ?? 1;
  const decay = h.params.trailLife ?? 1;
  const silkWidth = h.params.silkWidth ?? 1;
  const tipLife = 0.078 * decay;
  const face = fan(false, silkWidth), wave = fan(true, silkWidth);
  function ribbon(pressure2) {
    const shader = iris(pressure2);
    const mesh = new T3.Mesh(pressure2 ? wave : face, shader.material);
    mesh.name = shader.material.name;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    if (pressure2) mesh.layers.set(2);
    mesh.renderOrder = pressure2 ? 45 : 136;
    h.root.add(mesh);
    return { mesh, ...shader };
  }
  const lifetime = (c) => c.kind === 3 ? c.duration : c.duration * (0.25 + 0.75 * decay);
  const perFrame = Math.max(
    1,
    ...cuts.map((c) => cuts.filter((d) => d.t <= c.t && d.t + lifetime(d) > c.t - 1e-5).length)
  );
  const pool = Array.from({ length: perFrame }, () => ribbon(false));
  const pressure = ribbon(true);
  const m = surface("Post-IK hairline");
  const floor = uniform2(-1e4);
  m.fragmentNode = point(attribute2("sUV", "vec4"), positionWorld.y, floor);
  const trail = new Stream(m, 137, 122);
  h.root.add(trail.mesh);
  const tips = /* @__PURE__ */ new Map();
  let history = [];
  for (const s of h.samples) {
    const mark = s.marks;
    if (!mark.tip) {
      history = [];
      continue;
    }
    const dt = mark.clock.x;
    if (dt > 0) {
      history = history.filter((p2) => s.t - p2.at < tipLife);
      if (mark.flags.y && mark.tip.distanceToSquared(mark.pivot) > 0.12) {
        const d = history.length ? history[history.length - 1].point.distanceToSquared(mark.tip) : 0;
        if (d > 1.75 || d < 20 * dt * dt) history = [];
        if (history.length === 16) history.shift();
        history.push({ v: mark.tip.clone().sub(mark.pivot), p: mark.pivot, at: s.t, point: mark.tip });
      }
    }
    if (history.length > 1)
      tips.set(
        mark.tip,
        history.map(({ p: p2, v: v2, at }) => ({ p: p2, v: v2, age: s.t - at }))
      );
  }
  const origin = new V3(), scale2 = new V3(), edge = new V3(), p = new V3(), v = new V3();
  function show(c, b, age) {
    const travel = c.kind === 3 ? sat(age / 0.392) : 0;
    const k = travel * (1.24 - 0.24 * travel);
    const r = lerp(c.radius, c.endRadius, k) * reach;
    origin.copy(c.origin);
    if (c.kind === 3) origin.addScaledVector(c.z, c.radius).lerp(c.dest, k).addScaledVector(c.z, -r);
    b.mesh.visible = true;
    const progress = age / c.duration;
    const phase = c.kind === 3 || progress <= 0.25 || decay === 1 ? progress : 0.25 + (progress - 0.25) / decay;
    b.state.value.set(phase, c.kind, c.phase, c.sweep * sweep2);
    b.shape.value.set([0.8, 0.79, 0.67, 0.74][c.kind] * (1 - 0.32 * travel) * width2, r, travel, floor.value);
    b.mesh.matrix.makeBasis(c.x, c.y, c.z).scale(scale2.setScalar(r)).setPosition(origin);
    b.mesh.matrixWorldNeedsUpdate = true;
  }
  function tickTip(f) {
    const paths = silkWidth > 0 && tips.get(f.marks.tip);
    const ult = f.marks.form.x === 5 ? 1 : 0;
    if (paths)
      for (let i = 1; i < paths.length; i++) {
        const a = paths[i - 1], b = paths[i];
        const angle = a.v.angleTo(b.v), sa = Math.sin(angle);
        const aa = a.v.length(), ba = b.v.length();
        for (let j = i === 1 ? 0 : 1; j <= 4; j++) {
          const k = j / 4;
          const strength = (1 - lerp(a.age, b.age, k) / tipLife) * (i === 1 ? k : 1);
          if (Math.abs(sa) < 1e-5) v.copy(a.v).lerp(b.v, k);
          else {
            v.copy(a.v).multiplyScalar(Math.sin((1 - k) * angle) / aa).addScaledVector(b.v, Math.sin(k * angle) / ba);
            v.multiplyScalar(lerp(aa, ba, k) / sa);
          }
          p.copy(a.p).lerp(b.p, k).add(v);
          edge.copy(v).normalize().multiplyScalar(0.013 * strength * silkWidth);
          trail.add(p.sub(edge), strength, 0, ult, 0, 1, 1, 1, 1);
          trail.add(p.addScaledVector(edge, 2), strength, 1, ult, 0, 1, 1, 1, 1);
        }
      }
    if (trail.count > 2) trail.grid(0, trail.count / 2 - 1, 1);
    trail.flush();
  }
  function draw(f) {
    let count = 0;
    floor.value = f.marks.ground.y + 0.06;
    pressure.mesh.visible = false;
    for (const c of cuts) {
      const age = f.t - c.t;
      if (age < -1e-5 || age >= lifetime(c)) continue;
      show(c, pool[count++], Math.max(age, 0));
      if (c.kind === 3) show(c, pressure, Math.max(age, 0));
    }
    for (let i = count; i < pool.length; i++) pool[i].mesh.visible = false;
    tickTip(f);
  }
  function dispose() {
    for (const b of [...pool, pressure]) {
      b.mesh.removeFromParent();
      b.dispose();
    }
    face.dispose();
    wave.dispose();
    trail.dispose();
    tips.clear();
  }
  return { draw, dispose };
}

// gallery:floret.ts
import * as T4 from "three/webgpu";
import { attribute as attribute3, positionView, texture, wgslFn as wgslFn3 } from "three/tsl";
var shade = wgslFn3(
  /* wgsl */
  `
fn floret(tc:vec4f,lit:vec4f,depth:f32,img:vec4f)->vec4f{
  let fade=lit.w*smoothstep(.21,.74,depth);
  if(tc.z<0.){
    let p=tc.xy;
    let t=tc.w;
    let r=length(p);
    let a=atan2(p.y,p.x+.00001);
    let q=1.-smoothstep(.1,.53,t);
    let gap=1.-smoothstep(.13,.41,r);
    let ring=exp2(-pow(abs(r-(.15+.69*(1.-pow(1.-t,4.))))*54.,2.));
    let flash=1.-smoothstep(.043,.108+.069*q,r);
    let rays=pow(abs(cos(a*3.+.24)),18.)*exp2(-r*5.);
    var c=vec3f(.047,.038,.24)*gap+vec3f(.22,.69,1.65)*ring*(.44+.37*sin(a*4.+4.*t));
    c+=vec3f(1.15,2.15,3.95)*(rays*(1.1+q)+.72*exp2(-r*r*24.));
    c+=vec3f(4.8,4.05,2.12)*flash*(.66+.5*q);
    return vec4f(c,gap*.95+ring*.41)*fade*(1.-smoothstep(.85,1.,r));
  }
  let opacity=fade*smoothstep(tc.w,tc.w+.18,img.a);
  return vec4f(img.rgb*lit.rgb,img.a*tc.z)*opacity;
}
`
);
var width = [0.039, 0.157, 0.25, 0.303, 0.322, 0.271, 0.172];
function emissions(h) {
  const active = /* @__PURE__ */ new Map();
  const slots = [];
  for (const { marks: m } of h.samples) {
    if (!m.pollen) continue;
    const now = m.pollen.x;
    for (let i = 0; m["p" + i]; i++) {
      const id = "p" + i;
      const { x: index, y: age, z: life } = m[id + "K"];
      const { x: scale2, y: seed, z: curl } = m[id + "R"];
      slots[index] = {
        index,
        origin: m[id],
        v: m[id + "E"],
        scale: scale2,
        seed,
        curl,
        lift: m[id + "H"].x,
        birth: now - age,
        life
      };
    }
    active.set(
      m.pollen,
      slots.filter((p) => p && now - p.birth < p.life)
    );
  }
  return active;
}
async function floret(h) {
  const sparkSize = h.params.sparkSize ?? 1;
  const petalSize = h.params.petalSize ?? 1;
  const atlas = await map("Silk.png");
  const uv = attribute3("sUV", "vec4");
  const mat = surface("Iris pollen");
  mat.fragmentNode = shade(uv, attribute3("sLit", "vec4"), positionView.z.negate(), texture(atlas, uv.xy));
  const stream = new Stream(mat, 142, 8192);
  h.root.add(stream.mesh);
  const active = emissions(h);
  const p = new V3(), v = new V3(), dir = new V3(), cross = new V3(), ridge = new V3();
  const eye = new V3(), right = new V3(), up = new V3(), view = new V3();
  const a = new V3(), b = new V3(), c = new V3(), d = new V3(), e = new V3();
  const x = new V3(), y = new V3(), z = new V3();
  const span = new V3(), rib = new V3(), center = new V3();
  const rot = new T4.Quaternion(), delta = new T4.Quaternion(), basis = new T4.Matrix4();
  function pose(size) {
    x.set(size, 0, 0).applyQuaternion(rot);
    y.set(0, size, 0).applyQuaternion(rot);
    z.set(0, 0, -size).applyQuaternion(rot);
  }
  function add(point2, u, v2, r, g, b2, w, opacity, erode = -0.2) {
    stream.add(point2, u / 1024, 1 - v2 / 512, opacity, erode, r, g, b2, w);
  }
  function spark(at, hx, hy, k, r, g, blue, opacity) {
    const u = k === 1 ? 960 : 832, v2 = k === 2 ? 448 : 320;
    const first = stream.count;
    add(e.copy(at).sub(hx).add(hy), u - 58, v2 - 58, r, g, blue, opacity, 0.24);
    add(e.copy(at).add(hx).add(hy), u + 58, v2 - 58, r, g, blue, opacity, 0.24);
    add(e.copy(at).sub(hx).sub(hy), u - 58, v2 + 58, r, g, blue, opacity, 0.24);
    add(e.copy(at).add(hx).sub(hy), u + 58, v2 + 58, r, g, blue, opacity, 0.24);
    stream.grid(first, 1, 1);
  }
  function impact(o, axis, across, depth, k, m) {
    const u = k.y / k.z, glow = 1 - ease((u - 0.3) * 1.7), punch = 1 - ease((u - 0.12) * 2.13);
    const size = m.x * sparkSize, seed = m.y;
    const at = p.copy(eye).sub(o).normalize().multiplyScalar(0.115).add(o);
    const r0 = size * (0.32 + 0.22 * brake(u * 2.9));
    const first = stream.count;
    for (let j = 0; j < 4; j++) {
      const sx = (j & 1) * 2 - 1, sy = (j >> 1) * 2 - 1;
      stream.add(
        d.copy(at).addScaledVector(right, sx * r0).addScaledVector(up, sy * r0),
        sx,
        sy,
        -1,
        u,
        1,
        1,
        1,
        glow
      );
    }
    stream.grid(first, 1, 1);
    spark(
      o,
      a.copy(right).multiplyScalar(0.74 * size),
      b.copy(up).multiplyScalar(0.53 * size),
      0,
      0.52,
      0.62,
      1,
      0.58 * glow
    );
    for (let j = 0; j < 4 + k.x; j++) {
      const q = seed + j * 2.39, s = Math.sin(q), cs = Math.cos(q), side = (j & 1) === 0 ? 1 : -1, main = j < 2;
      const age = sat((u - (main ? 0 : 0.023 * j - 0.035)) * (main ? 1 : 1.37));
      if (age >= 1 || !main && age <= 0) continue;
      dir.copy(axis).multiplyScalar(side).addScaledVector(
        across,
        main ? 0.125 * s : side * (j === 2 ? 0.69 : j === 3 ? -0.79 : j === 4 ? 1.55 : -1.72) + 0.29 * s
      ).addScaledVector(depth, main ? 0.17 * cs : 0.52 * cs + 0.24 * side).normalize();
      cross.crossVectors(dir, d.copy(eye).sub(o)).normalize();
      ridge.crossVectors(cross, dir);
      const length = size * (main ? 1.04 + 0.21 * cs : 0.72 + 0.22 * s);
      const tail = ease((age - 0.18) * 1.28);
      const reach = (main ? 0.7 : 0.22) + (main ? 0.29 : 0.78) * brake(age * 4.7) + 0.12 * age;
      const width2 = (0.129 + 0.021 * s) * size * (main ? 1.15 : 0.77) * (1 - 0.73 * tail);
      const fade = (main ? 1 : 0.83) * (1 - ease((age - 0.38) * 1.61)), crop = -0.19 + 0.59 * tail;
      const first2 = stream.count;
      for (let l = 0; l < 3; l++) {
        const x2 = l * 0.5, v2 = (j + Math.floor(seed) & 1) * 128;
        a.copy(o).addScaledVector(dir, lerp(0.91 * tail, reach, x2) * length);
        b.copy(cross).addScaledVector(ridge, 0.39 * s + 0.16 * x2).multiplyScalar(width2 * side);
        add(
          c.copy(a).sub(b),
          8 + 1008 * x2,
          v2 + 6,
          1.08 + 0.22 * s,
          1.67 - 0.49 * x2,
          2.34 - 0.73 * x2,
          fade,
          0.94,
          crop
        );
        add(
          c.copy(a).add(b),
          8 + 1008 * x2,
          v2 + 122,
          1.08 + 0.22 * s,
          1.67 - 0.49 * x2,
          2.34 - 0.73 * x2,
          fade,
          0.94,
          crop
        );
      }
      stream.grid(first2, 2, 1);
    }
    const core = size * (0.35 - 0.18 * u) * (0.75 + 0.25 * punch);
    spark(
      o,
      a.copy(right).multiplyScalar(core),
      b.copy(up).multiplyScalar(core),
      0,
      0.63,
      1.02,
      1.84,
      0.88 * glow
    );
    spark(o, a, b.multiplyScalar(0.72), 1, 1.37, 1.73, 2.1, glow);
    stream.patch(o.dot(view));
  }
  function petal(size, q, age, fade) {
    const wave = Math.sin(7 * age + q), twist = 0.064 * wave;
    rotation(rot, 39 * wave + 21, q * 73 + age * 147, q * 132 + age * (176 + 81 * Math.sin(q)));
    pose(size);
    const first = stream.count;
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      for (let k = 0; k <= 4; k++) {
        const v2 = 0.5 * k - 1;
        const notch = j === 6 ? k === 2 ? 0.099 : 0.065 * v2 * v2 : 0;
        const bend = (0.52 + 0.15 * wave) * u * (1 - u) - 0.098 * u * v2 * v2 + twist * v2 * u;
        d.copy(p).addScaledVector(x, v2 * width[j] + twist * u * u).addScaledVector(y, u - 0.53 - notch).addScaledVector(z, bend);
        const silk = 1.03 + 0.22 * v2 * wave + 0.12 * u;
        add(
          d,
          640 + 99 * v2,
          484 - 200 * u,
          silk * (1 + 0.18 * Math.sin(q)),
          0.91 * silk,
          1.26 * silk,
          fade,
          0.89
        );
      }
    }
    stream.grid(first, 6, 4);
  }
  function butterfly(size, q, age, fade) {
    const beat = q + age * (32 + 5 * Math.cos(q)), bank = Math.sin(q + age * 5.2);
    frame(x, y, z, dir);
    rot.setFromRotationMatrix(basis.makeBasis(x, y, z.negate())).multiply(rotation(delta, -35 - 16 * bank, 0, 29 * bank));
    pose(size);
    spark(
      p,
      a.copy(right).multiplyScalar(size * 0.81),
      b.copy(up).multiplyScalar(size * 0.81),
      0,
      0.81,
      0.62,
      1.34,
      0.34 * fade
    );
    const far = x.dot(a.copy(eye).sub(p)) > 0 ? -1 : 1;
    for (let pass = 0; pass < 2; pass++) {
      const side = pass === 0 ? far : -far;
      for (let pair = 0; pair < 2; pair++) {
        const hind = pair === 0, first = stream.count;
        for (let j = 0; j <= 4; j++) {
          const u = j * 0.25, theta = 0.38 + 0.86 * Math.sin(beat - 0.57 * u - (hind ? 0.32 : 0)) + 0.12 * side * bank;
          span.copy(x).multiplyScalar(side * Math.cos(theta)).addScaledVector(y, Math.sin(theta));
          rib.copy(y).multiplyScalar(Math.cos(theta)).addScaledVector(x, -side * Math.sin(theta));
          const gleam = 0.9 + 0.22 * Math.cos(theta * 2 + bank) + 0.16 * u;
          for (let k2 = 0; k2 <= 3; k2++) {
            const v2 = k2 / 3, chord = hind ? (0.14 - v2) * 0.446 : (0.85 - v2) * 0.49;
            d.copy(p).addScaledVector(span, 0.012 + 0.52 * u).addScaledVector(z, chord).addScaledVector(rib, u * (0.062 - 0.23 * chord * chord - 0.043 * v2));
            add(
              d,
              (hind ? 256 : 0) + 3 + 250 * u,
              259 + 250 * v2,
              gleam * (1 + 0.34 * bank),
              gleam,
              1.45 * gleam,
              fade,
              0.87
            );
          }
        }
        stream.grid(first, 4, 3);
      }
      const k = stream.count;
      add(d.copy(p).addScaledVector(z, 0.092), 960, 448, 0.37, 0.28, 0.95, fade, 1);
      add(
        d.copy(p).addScaledVector(z, 0.09).addScaledVector(x, 0.014 * side),
        960,
        448,
        0.37,
        0.28,
        0.95,
        fade,
        1
      );
      add(
        d.copy(p).addScaledVector(z, 0.24).addScaledVector(x, 0.09 * side).addScaledVector(y, 0.033),
        960,
        448,
        1,
        0.87,
        1.72,
        fade,
        1
      );
      stream.triangle(k, k + 1, k + 2);
    }
    const body = stream.count;
    for (let j = 0; j < 3; j++) {
      center.copy(p).addScaledVector(z, j === 0 ? -0.237 : j === 1 ? 0.047 : 0.134);
      const w = j === 0 ? 4e-3 : j === 1 ? 0.029 : 0.012;
      for (let i = 0; i <= 4; i++) {
        d.copy(center).addScaledVector(i & 1 ? y : x, i === 2 || i === 3 ? -w : w);
        if (j === 2) add(d, 960, 448, 0.89, 0.74, 1.52, fade, 1);
        else add(d, 960, 448, 0.074, 0.029, 0.36, fade, 1);
      }
    }
    stream.grid(body, 2, 4);
  }
  function drifting(f, age) {
    const t = sat(age / f.life), q = f.seed;
    const mote = f.index >= 118, wing = f.index >= 88 && !mote;
    const fade = 1 - ease((t - 0.57) * 2.33), grow = mote ? 1 : 0.34 + 0.66 * ease(t * 8);
    const size = f.scale * grow * (0.41 + 0.59 * fade);
    turnY(f.v, f.curl * (0.38 * brake(t * 2) + 0.62 * t), v);
    p.copy(f.origin).addScaledVector(v, 0.8 * brake(t * (mote ? 1.09 : 1.56)) + 0.2 * t);
    if (mote) {
      p.y += f.lift * t * t;
      dir.copy(v).projectOnPlane(view).normalize();
      if (dir.lengthSq() < 0.1) dir.copy(up);
      cross.crossVectors(dir, view);
      const pulse = 0.8 + 0.2 * Math.sin(23 * t + q);
      spark(
        p,
        cross.multiplyScalar(size * 0.66),
        dir.multiplyScalar(size * (1 + 1.65 * (1 - brake(t * 2)))),
        2,
        1 + 0.33 * Math.sin(q),
        0.87,
        1.58,
        pulse * fade
      );
    } else if (wing) {
      p.y += f.lift * (0.61 * brake(t) + 0.39 * t) + 0.103 * Math.sin(q + 10 * t) + 0.028 * Math.sin(36 * age + q);
      turnY(v, f.curl * 0.51 + 0.34 * Math.sin(q + 6 * t), dir);
      butterfly(size, q, age, fade * grow);
    } else {
      p.y += 4 * t * (1 - t) * f.lift - 0.91 * t * t + 0.071 * Math.sin(q + 13 * t);
      petal(size * petalSize, q, age, fade * grow);
    }
    stream.patch(p.dot(view));
  }
  function draw(f) {
    const m = f.marks;
    if (!m.pollen) {
      stream.flush();
      return;
    }
    eye.copy(f.camera.position);
    right.set(1, 0, 0).applyQuaternion(f.camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(f.camera.quaternion);
    view.set(0, 0, -1).applyQuaternion(f.camera.quaternion);
    const time = m.pollen.x;
    for (let i = 0; i < 6; i++) {
      const k = "h" + i;
      if (m[k]) impact(m[k], m[k + "A"], m[k + "B"], m[k + "C"], m[k + "K"], m[k + "R"]);
    }
    const flights = active.get(m.pollen);
    if (flights) for (const fly of flights) drifting(fly, time - fly.birth);
    for (let i = 0; i < 3; i++) {
      const fade = ease((m.pollen.y - 0.41 - i * 0.22) * 7);
      if (fade <= 0) continue;
      const theta = time * (1.72 + 0.25 * i) + i * 2.09;
      p.set(Math.sin(theta), 0, -Math.cos(theta)).multiplyScalar(0.61 + 0.083 * Math.sin(4 * theta)).add(m.chest);
      p.y += -0.14 + 0.37 * Math.sin(1.94 * theta + i);
      dir.set(Math.cos(theta), 0, Math.sin(theta));
      butterfly(0.215 * fade, 2.3 * i, time, fade);
      stream.patch(p.dot(view));
    }
    stream.flush();
  }
  function dispose() {
    stream.dispose();
    atlas.dispose();
    active.clear();
  }
  return { draw, dispose };
}

// gallery:moon.ts
import { LinearMipmapNearestFilter } from "three/webgpu";
import {
  attribute as attribute4,
  cameraFar,
  cameraNear,
  perspectiveDepthToViewZ,
  texture as texture2,
  viewportDepthTexture,
  wgslFn as wgslFn4
} from "three/tsl";
var lunar = wgslFn4(
  /* wgsl */
  `
fn swordMoon(uv:vec4f,scene:f32,v:f32,halo:f32)->vec4f{
  let fade=smoothstep(7.,8.5,scene)*uv.w;
  if(uv.z<-.5){
    let rgb=mix(vec3f(.3,.1,.7),vec3f(.55,.36,1.),smoothstep(.25,.95,halo))*.5;
    return vec4f(rgb*fade*halo,0.);
  }
  let p=(uv.xy-vec2f(.5))*2.;
  let r=saturate(length(p));
  let light=smoothstep(.024,.815,v);
  let lunar=mix(vec3f(.055,.051,.164),vec3f(.842,.819,1.052),light);
  let rgb=lunar*(.97-.42*pow(r,13.)+.076*(p.y-p.x))+vec3f(.21,.24,.56)*pow(r,81.);
  let a=fade*(1.-smoothstep(.993,1.,r));
  return vec4f(rgb*a,a);
}
`
);
var slitLight = wgslFn4(
  /* wgsl */
  `
fn swordSeam(v:f32)->vec4f{
  let rgb=mix(vec3f(1.,.72,.96),vec3f(1.),smoothstep(.6,.85,v));
  return vec4f(rgb*9.*v*saturate(v*5.),0.);
}
`
);
async function moon(h) {
  const moonSize = h.params.moonSize ?? 1;
  const [disc, glow, slit] = await Promise.all([
    map("Lunar.png"),
    map("Glow.png", false),
    map("Slit.png", false)
  ]);
  disc.minFilter = LinearMipmapNearestFilter;
  disc.anisotropy = 1;
  const depth = viewportDepthTexture();
  const eyeDepth = perspectiveDepthToViewZ(depth, cameraNear, cameraFar).negate();
  const mat = surface("Lunar relief");
  mat.depthTest = false;
  const uv = attribute4("sUV", "vec4");
  mat.fragmentNode = lunar(uv, eyeDepth, texture2(disc, uv.xy).r, texture2(glow, uv.xy).r);
  const line = surface("Lunar seam");
  line.fragmentNode = slitLight(texture2(slit, uv.xy).r);
  const plate = new Stream(mat, 91, 12), seam = new Stream(line, 124, 4);
  h.root.add(plate.mesh, seam.mesh);
  const x = new V3(), y = new V3(), z = new V3(), d = new V3(), u = new V3(), p = new V3(), center = new V3();
  const remnant = /* @__PURE__ */ new Map();
  let retained, age = 0, vanish = 0;
  for (const { marks: m } of h.samples) {
    if (m.moon) {
      retained = m;
      age = vanish = 0;
    } else if (retained) {
      age += m.clock.x;
      vanish += m.clock.y / 0.25;
      if (age < 0.4) remnant.set(m.game.z, { marks: retained, vanish: sat(vanish) });
      else retained = void 0;
    }
  }
  function draw(f) {
    const tail = remnant.get(f.marks.game.z);
    const m = tail?.marks ?? f.marks;
    if (m.moon) {
      let quad = function(stream, part, width2, y0, y1, dz) {
        const n = stream.count;
        center.copy(m.moon).addScaledVector(z, dz);
        if (Math.abs(part) === 1)
          center.addScaledVector(x, part * 0.22 * split * m.split.z).addScaledVector(y, part * 0.07 * split);
        for (let j = 0; j < 4; j++) {
          const tx = j & 1, ty = j >> 1, py = ty ? y1 : y0;
          p.copy(center).addScaledVector(x, (tx * 2 - 1) * width2).addScaledVector(y, py);
          stream.add(
            p,
            tx,
            Math.abs(part) === 1 ? py * 0.5 + 0.5 : ty,
            part === -2 ? -1 : 0,
            alpha,
            1,
            1,
            1,
            1
          );
        }
        stream.grid(n, 1, 1);
      };
      const size = m.moonS.x * moonSize;
      const split = brake(m.split.x);
      const alpha = sat((1 - Math.cbrt(sat((m.lunar.y - m.moon.y) / (9.2 * 0.9)))) * 2.5) * (1 - (tail?.vanish ?? sat(m.split.y)));
      if (f.source && !tail) {
        x.copy(m.moonR);
        y.copy(m.moonU);
        z.copy(m.moonF);
      } else {
        frame(
          x,
          y,
          z,
          d.copy(m.lunar).sub(f.camera.position),
          u.set(0, 1, 0).applyQuaternion(f.camera.quaternion)
        );
        x.applyAxisAngle(z, -m.shade.z * radians);
        y.applyAxisAngle(z, -m.shade.z * radians);
      }
      x.multiplyScalar(size);
      y.multiplyScalar(size);
      z.multiplyScalar(size);
      if (alpha > 0) {
        quad(plate, -2, 2.3, -2.3, 2.3, 0.3);
        quad(plate, 1, 1, 0, 1, 0);
        quad(plate, -1, 1, -1, 0, 0);
      }
      if (m.split.x >= 0) quad(seam, 0, 2.3, -0.025, 0.025, -0.05);
    }
    plate.flush();
    seam.flush();
  }
  function dispose() {
    plate.dispose();
    seam.dispose();
    disc.dispose();
    glow.dispose();
    slit.dispose();
    remnant.clear();
    depth.value.dispose();
  }
  return { draw, dispose };
}

// gallery:scars.ts
import * as T5 from "three/webgpu";
import { attribute as attribute5, texture as texture3, uniform as uniform3, vec2, vec3, wgslFn as wgslFn5 } from "three/tsl";
var bladeArc = wgslFn5(
  /* wgsl */
  `
fn bladeArc(tc:vec4f,data:vec3f,clock:f32)->vec4f{
  let uv=tc.xy;
  let age=max(0.,tc.z);
  let seed=tc.w;
  let a=saturate(age/2.91);
  let n=data.y;
  let n2=data.z;
  let depth=data.x*smoothstep(0.,.2,age/.09*1.2-uv.x);
  let flash=exp(-age*9.);
  let shrink=smoothstep(.3,.95,a);
  let th=mix(.2,.3,saturate(age/.25))+shrink*.56;
  let e=smoothstep(th,th+.10,depth+(n-.5)*(.10+.5*shrink))*(1.-smoothstep(.86,.97,a));
  let core=smoothstep(th+.16,th+.34,depth)*.85*mix(1.,.35,shrink);
  let breathe=1.-.3*(.5+.5*sin(clock*(7.+seed*5.)+seed*40.+n2*9.))*saturate(age*3.);
  let tint=vec3f(.62*.49,.36*.53,1.6*.59);
  let energy=mix(tint,vec3f(1.15*tint.b),core);
  var light=energy*e*(3.2*1.7*mix(1.,.6,shrink)+5.*flash)*breathe;
  let warm=depth*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*3.;
  light+=tint*warm*.5*(1.+3.*flash);
  let bloom=saturate(1.-abs(uv.y-.5)*2.6)*sin(uv.x*3.14159);
  light+=tint*bloom*bloom*flash*.9;
  let gone=smoothstep(.8,1.,a)*1.05;
  let eat=n*.72+depth*.28;
  let left=smoothstep(gone-.06,gone+.02,eat)*step(1e-4,1.05-gone);
  let dark=smoothstep(.03,.22,depth+(n2-.5)*.10)*.86*left;
  let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,depth);
  light+=tint*ember*.7*(1.-smoothstep(.9,1.,a));
  return vec4f(vec3f(.000929,.000929,.001238)*dark+light*left,dark)*.68;
}
`
);
async function scars(h, cuts) {
  const reach = h.params.cutReach ?? 1;
  const sweepScale = h.params.sweepAngle ?? 1;
  const widthScale = h.params.scarWidth ?? 1;
  const atlas = await map("Scar.png", false);
  atlas.wrapS = atlas.wrapT = T5.RepeatWrapping;
  const mat = surface("GroundScar | BladeArc");
  const tc = attribute5("sUV", "vec4"), uv = tc.xy;
  const nuv = uv.mul(1.7).add(vec2(3.71, 1.93).mul(tc.w));
  const clock = uniform3(0);
  mat.fragmentNode = bladeArc(
    tc,
    vec3(texture3(atlas, uv).r, texture3(atlas, nuv).a, texture3(atlas, nuv.mul(2.3).add(0.37)).a),
    clock
  );
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  mat.polygonOffsetUnits = -1;
  const list = cuts.filter((c) => c.scar).map((c) => {
    const angle = Math.round(Math.abs(c.sweep) / radians);
    const spin2 = angle === 316, finish = angle === 207, echo = angle === 320;
    const ult = c.kind === 2, lunar2 = c.kind === 3;
    const sweep2 = ult ? 178 : lunar2 ? 146 : echo ? 216 : spin2 ? 208 : finish ? 134 : 88;
    const radius = (lunar2 ? 4.75 : c.radius * (ult ? 0.89 : echo ? 1 : 0.9)) * reach;
    const width2 = (ult ? 0.29 : lunar2 ? 0.4 : echo ? 0.26 : spin2 ? 0.21 : 0.145) * widthScale;
    const m = h.at(c.t).marks;
    const pivot = lunar2 ? m.chest : c.origin;
    const mid = (lunar2 ? m.dir : c.z).clone().setY(0).normalize();
    const right = new V3().crossVectors(mid, Y);
    const half = sweep2 * radians * 0.5 * sweepScale;
    const n = 2 * T5.MathUtils.clamp(Math.ceil(half * radius * 3.3), 9, 44);
    return { pivot, right, mid, radius, width: width2, half, n, t: c.t, seed: c.phase };
  });
  const capacity = Math.max(
    4,
    ...list.map(
      (c) => list.reduce((count, d) => count + (d.t <= c.t && c.t - d.t <= 2.91 ? 2 * (d.n + 1) : 0), 0)
    )
  );
  const stream = new Stream(mat, 71, capacity);
  stream.mesh.layers.set(2);
  h.root.add(stream.mesh);
  const p = new V3();
  function draw(f) {
    clock.value = f.marks.game.x;
    for (const c of list) {
      const t = f.t - c.t + 1 / 60;
      if (t < 1e-5 || t > 2.91) continue;
      const start = stream.count;
      for (let i = 0; i <= c.n; i++) {
        const u = i / c.n, angle = (2 * u - 1) * c.half;
        for (let j = 0; j < 2; j++) {
          const r = c.radius - c.width * (j - 0.5);
          p.copy(c.pivot).addScaledVector(c.right, Math.sin(angle) * r).addScaledVector(c.mid, Math.cos(angle) * r);
          p.y = 0.03;
          stream.add(p, u, j, t, c.seed, 1, 1, 1, 1);
        }
      }
      stream.grid(start, c.n, 1);
    }
    stream.flush();
  }
  function dispose() {
    stream.dispose();
    atlas.dispose();
  }
  return { draw, dispose };
}

// gallery:light.ts
import * as T6 from "three/webgpu";
import { cameraPosition as cameraPosition2, normalWorld, positionWorld as positionWorld2, texture as texture4, uniform as uniform4, wgslFn as wgslFn6 } from "three/tsl";
var bounce = wgslFn6(
  /* wgsl */
  `
fn swordLight(p:vec3f,n:vec3f,eye:vec3f,base:vec3f,lights:mat4x4f,color:mat4x4f,white:f32)->vec4f {
  if(white>.5){return vec4f(5.,5.,5.,1.);}
  var sum=vec3f(0.);
  let v=normalize(eye-p);
  for(var j=0u;j<2u;j++){
    let delta=lights[j].xyz-p;
    let dist=max(dot(delta,delta),.019);
    let l=normalize(delta);
    let fall=saturate(1.-dist*lights[j].w);
    let h=normalize(l+v);
    let spec=pow(saturate(dot(n,h)),67.);
    let diffuse=base*.72+vec3f(.014);
    let hot=(diffuse+vec3f(.32*spec))*saturate(dot(l,n));
    sum+=color[j].rgb*hot*fall*fall/dist;
  }
  return vec4f(sum,0.);
}
`
);
var activeLamps = /* @__PURE__ */ new WeakMap();
function lighting(h) {
  const original = h.scene.getObjectByName("Nyx");
  const m = surface("Guard light");
  m.side = T6.FrontSide;
  const white = uniform4(0);
  const { lamps, colors } = h.state;
  const power = uniform4(new T6.Matrix4());
  let overlay;
  if (original instanceof T6.SkinnedMesh && original.material.map) {
    m.fragmentNode = bounce(
      positionWorld2,
      normalWorld,
      cameraPosition2,
      texture4(original.material.map).rgb,
      lamps,
      power,
      white
    );
    overlay = new T6.SkinnedMesh(original.geometry, m);
    overlay.name = m.name;
    overlay.frustumCulled = false;
    overlay.bindMode = T6.DetachedBindMode;
    overlay.bind(original.skeleton, original.bindMatrix);
    overlay.matrixAutoUpdate = false;
    overlay.matrix.copy(original.matrixWorld);
    h.root.add(overlay);
  }
  const start = h.samples.find((s) => s.marks.blade?.x < 0.5)?.t ?? 0.22;
  const star = h.samples.findIndex((s) => s.marks.ult.y === 3);
  const ring = h.samples.find((s) => s.marks.ult.y === 7);
  const p = new V3();
  const violet = new T6.Color().setRGB(0.44, 0.38, 1, T6.SRGBColorSpace);
  const rose = new T6.Color().setRGB(1, 0.72, 0.96, T6.SRGBColorSpace);
  const magenta = new T6.Color().setRGB(0.74, 0.24, 1, T6.SRGBColorSpace);
  function emit(i, at, radius, color, strength) {
    const k = 4 * i;
    at.toArray(lamps.value.elements, k);
    lamps.value.elements[k + 3] = 1 / (radius * radius);
    const rgb = colors.value.elements;
    for (let j = 0; j < 3; j++) {
      const v = (j === 0 ? color.r : j === 1 ? color.g : color.b) * strength;
      power.value.elements[k + j] = v * (i === 0 ? 0.72 : 0.49);
      rgb[k + j] = v * 0.021;
    }
  }
  function draw(f) {
    activeLamps.set(lamps, power);
    const mark = f.marks, t = f.t;
    let lit = false;
    white.value = mark.shade.y;
    for (let i = 0; i < 8; i++)
      power.value.elements[i] = colors.value.elements[i] = lamps.value.elements[i] = 0;
    if (mark.blade && mark.blade.x < 0.5) {
      const u = (t - start) / 0.6 % 1;
      emit(
        0,
        p.copy(mark.katana).addScaledVector(mark.katanaF, 0.4),
        5,
        violet,
        2.2 * (1 - 0.2 * Math.abs(u * 2 - 1))
      );
      lit = true;
    }
    if (t < 0.35) {
      emit(1, f.bones.RightHand, 7, violet, 9 * 0.55 * sat(1 - t / 0.35));
      lit = true;
    } else if (star > 0 && t >= h.samples[star].t && t < h.samples[star].t + 0.35) {
      emit(1, h.samples[star - 1].marks.katana, 8, rose, 16 * 0.18 * sat(1 - (t - h.samples[star].t) / 0.35));
      lit = true;
    } else if (ring && t >= ring.t && t < ring.t + 0.8) {
      const u = (t - ring.t) / 0.8;
      emit(1, ring.marks.chest, 10, magenta, 9 * 0.55 * (u < 0.4 ? 1 - 0.75 * u : 0.7 * (1 - u) / 0.6));
      lit = true;
    }
    if (overlay) {
      overlay.visible = !!white.value || lit;
      overlay.renderOrder = white.value ? 150 : 12;
    }
  }
  function dispose() {
    if (activeLamps.get(lamps) === power) {
      lamps.value.elements.fill(0, 0, 8);
      colors.value.elements.fill(0, 0, 8);
      activeLamps.delete(lamps);
    }
    overlay?.removeFromParent();
    m.dispose();
  }
  return { draw, dispose };
}

// gallery:lens.ts
import * as T7 from "three/webgpu";
import {
  cameraFar as cameraFar2,
  cameraNear as cameraNear2,
  cameraPosition as cameraPosition3,
  perspectiveDepthToViewZ as perspectiveDepthToViewZ2,
  positionGeometry as positionGeometry2,
  sampler as sampler2,
  screenCoordinate,
  screenUV as screenUV2,
  texture as texture5,
  uniform as uniform5,
  vec4 as vec42,
  viewportDepthTexture as viewportDepthTexture2,
  viewportTexture as viewportTexture2,
  wgslFn as wgslFn7
} from "three/tsl";
function inkGrain() {
  const w = 256, h = 96, buf = { data: new Uint8ClampedArray(w * h * 4) };
  const F = Math.fround, tau = 2 * Math.PI;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const arg = F(F(x * F(127.1)) + y * F(311.7));
      const turns = arg * F(1 / tau);
      const step = 2 ** (Math.floor(Math.log2(turns || 1)) - 23);
      const angle = Math.floor(turns / step) * step;
      const v = F(F(Math.sin(angle * tau)) * F(43758.5453));
      const i = 4 * (x + y * w);
      buf.data[i] = (v - Math.floor(v)) * 255;
      buf.data[i + 3] = 255;
    }
  const grain = new T7.DataTexture(new Uint8Array(buf.data.buffer), w, h);
  grain.needsUpdate = true;
  grain.magFilter = T7.LinearFilter;
  grain.flipY = grain.generateMipmaps = false;
  grain.wrapS = grain.wrapT = T7.RepeatWrapping;
  grain.minFilter = T7.LinearFilter;
  return grain;
}
var optics = wgslFn7(
  /* wgsl */
  `
fn swordLens(img:texture_2d<f32>,filt:sampler,tile:texture_2d<f32>,rep:sampler,uv:vec2f,frag:vec2f,eye:f32,viewY:f32,
  cfg:vec4f,ripple:vec4f,blur:vec4f,focus:vec4f,ink:vec4f)->vec4f{
  let aspect=vec2f(cfg.x,1.);
  let mirror=viewY<0.;
  var tap=uv;
  if(ripple.w>0.){
    let d=(uv-ripple.xy)*aspect;
    let r=length(d)+1e-5;
    let x=(r-ripple.z)/max(cfg.y,1e-4);
    tap-=d/r/aspect*(x*exp(-x*x)*2.33*ripple.w);
    let ratio=r/max(ripple.z,.0001);
    if(ratio<1.1&&ratio>.21&&ripple.w>.004&&ripple.z>.02){
      let n=d/r;
      let phase=17.*cfg.z;
      let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
      let edge=(ratio-.78+.057*curl)*6.;
      let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
      let pressure=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
      let border=min(uv,vec2f(1.)-uv)*aspect;
      tap+=pressure/aspect*smoothstep(.001,.036,min(border.x,border.y))*inverseSqrt(1.+dot(pressure,pressure)*2150.);
    }
  }
  var c=textureSampleLevel(img,filt,tap,0.).rgb;
  if(blur.z>.00001){
    let axis=tap-blur.xy;
    let strength=blur.z*saturate(length(axis)/.4);
    let noise=fract(52.9829189*fract(dot(frag,vec2f(.06711056,.00583715))));
    let first=tap+axis*strength*(-.2+noise*.1);
    let second=first+axis*(strength*.12);
    let fringe=(tap-vec2f(.5))*strength*.05;
    for(var j=0u;j<3u;j++){
      let d=fringe*f32(j);
      c[j]=.25*textureSampleLevel(img,filt,first+d,0.)[j]+.75*textureSampleLevel(img,filt,second+d,0.)[j];
    }
  }
  if(!mirror&&focus.z+focus.w>.001){
    let delta=tap-focus.xy;
    let point=delta*aspect;
    let opening=smoothstep(.112,.36,length(point*vec2f(1.,.72)));
    let rack=focus.z;
    let prism=focus.w;
    if(blur.z>.00001){
      let protect=smoothstep(0.,.44,max(rack,prism))*(1.-.76*opening);
      c=mix(c,textureSampleLevel(img,filt,tap,0.).rgb,protect);
    }
    if(opening>.001){
      let r=length(point);
      let outer=smoothstep(.22,.72,r);
      let coc=smoothstep(.16,.66,abs(1.-cfg.w/max(.01,eye)));
      let amount=rack*opening*coc;
      if(amount>.005){
        let scale=((.74+1.63*amount)/1080.)/aspect;
        let a=vec2f(.91,.414)*scale;
        let b=vec2f(-.414,.91)*scale;
        let disk=(textureSampleLevel(img,filt,tap+a,0.).rgb+textureSampleLevel(img,filt,tap-a,0.).rgb+
          textureSampleLevel(img,filt,tap+b,0.).rgb+textureSampleLevel(img,filt,tap-b,0.).rgb)*.25;
        c=mix(c,disk,.81*smoothstep(0.,.77,amount));
      }
      let edge=abs(tap-vec2f(.5))*2.;
      let split=prism*opening*smoothstep(.36,1.,max(edge.x,edge.y))*(.42+.58*outer);
      if(split>.005){
        let off=delta/max(r,.001)*((.67+2.45*split)/1080.);
        let fringe=vec2f(textureSampleLevel(img,filt,tap+off,0.).r,textureSampleLevel(img,filt,tap-off,0.).b);
        let outRB=mix(c.rb,fringe,.69*smoothstep(0.,.79,split));
        c=vec3f(outRB.r,c.g,outRB.g);
      }
    }
  }
  if(ink.x+ink.y>.001){
    let p=tap*aspect;
    let n=inkNoise(tile,rep,p*90.)*.6+inkNoise(tile,rep,p*23.+vec2f(7.3))*.4;
    let blot=inkNoise(tile,rep,p*6.+vec2f(3.1));
    let lum=dot(c,vec3f(.299,.587,.114));
    let thr=.50;
    let rough=.55;
    let grain=textureSampleLevel(tile,rep,frag/vec2f(textureDimensions(tile)),0.).r;
    let x=lum+(n-.5)*thr*rough+(.5-grain)*.037;
    let solid=smoothstep(thr*.95,thr*1.05,x);
    let sky=smoothstep(22.,126.,eye)*ink.x;
    let lightness=mix(lum,lum*select(1.52,1.65,mirror),sky);
    let wash=smoothstep(thr*.22,thr*.8,lightness+(blot-.5)*thr*rough*1.6)*(.30+.25*n);
    // Match the linear range of the two stage passes. The reflected
    // image is filtered again by the wet stone before the main pass.
    let paper=vec3f(1.59,1.389,1.297)*(.97+.06*blot)*select(.88,.65,mirror);
    let washed=mix(paper,vec3f(.012,.012,.018),max(solid,wash*1.08*(1.-solid)));
    let white=vec3f(1.45,1.34,1.44)*select(1.,1.43,mirror);
    let invert=mix(vec3f(.003,.003,.009),white,max(solid,wash*.4*(1.-solid)));
    c=mix(mix(c,washed,ink.x),invert,ink.y);
  }
  // The flash shares the stage grade. Taper the lens exposure towards
  // the rim and roll off emissive peaks through the flash, leaving HDR
  // emission intact for the reflection camera.
  if(ink.z>.001){
    let offset=uv-vec2f(.5);
    let falloff=select(1.-dot(offset,offset)*(.84+.33*ink.z),1.,mirror);
    let gain=1.015+.318*smoothstep(.11,.72,ink.z)-.11*smoothstep(.81,1.,ink.z);
    let light=vec3f(1.58,1.368,1.355)*(gain*falloff);
    if(!mirror){c=mix(c,min(c,vec3f(1.65,1.54,1.49)),smoothstep(.01,.07,ink.z));}
    c=mix(c,light,ink.z);
  }
  return vec4f(c,1.);
}
fn inkNoise(tile:texture_2d<f32>,rep:sampler,p:vec2f)->f32{
  let i=floor(p);
  let a=fract(p);
  let f=a*a*(vec2f(3.)-2.*a);
  return textureSampleLevel(tile,rep,(i+f+vec2f(.5))/vec2f(textureDimensions(tile)),0.).r;
}
`
);
var activeLens = /* @__PURE__ */ new WeakMap();
function lens(h) {
  const waves = [], pulses = [];
  const ticks = /* @__PURE__ */ new Map();
  let prev = h.samples[0].marks, elapsed = 0;
  for (const s of h.samples) {
    const m = s.marks, n = elapsed;
    elapsed += m.clock.y * (m.game.z % 2 === 0 ? 2 : 1);
    ticks.set(m.game, elapsed);
    const pulse = (at, power, life) => pulses.push({ n, at, power, life, radius: 0 });
    const shock = (at, power, radius) => waves.push({ n, at, power, radius, life: 0.45 });
    const lastHit = () => [5, 4, 3, 2, 1, 0].map((i) => "h" + i).find((id) => m[id] && m[id + "K"].y <= 0.017) ?? "";
    if (m.a0 && m.a0K.x === 1 && m.form.z === 4) {
      const at = m[lastHit()] ?? m.a0;
      pulse(at, 0.55, 0.35);
      shock(at, 0.11, 9);
    }
    if (m.cadence.y && !prev.cadence.y)
      pulse(
        s.hero.clone().addScaledVector(m.dir, 3).add(new V3(0, 0.35, 0)),
        0.21,
        0.125
      );
    if (prev.flags.z > 0 && m.flags.z === 0) shock(m.cross, 0.11, 10);
    if (m.ult.y === 1 && prev.ult.y !== 1) {
      pulse(m.chest, 0.265, 0.24);
      shock(s.hero, 0.08, 10);
    }
    if (m.a0 && m.a0K.x === 2) {
      pulse(m.goal.clone().add(new V3(0, 1.18, 0)), 0.22, 0.17);
      shock(m[lastHit()] ?? m.goal, 0.07, 12);
    }
    if (m.ult.y === 7 && prev.ult.y !== 7) shock(s.hero, 0.07, 12);
    if (m.ult.y === 11 && prev.ult.y !== 11) {
      shock(m.goal, 0.16, 20);
      pulse(m.goal, 0.9, 0.6);
    }
    prev = m;
  }
  const image = viewportTexture2(), depth = viewportDepthTexture2();
  image.value.minFilter = T7.LinearFilter;
  image.value.magFilter = T7.LinearFilter;
  const eyeDepth = perspectiveDepthToViewZ2(depth, cameraNear2, cameraFar2).negate();
  const cfg = uniform5(new T7.Vector4()), ripple = uniform5(new T7.Vector4()), blur = uniform5(new T7.Vector4());
  const focus = uniform5(new T7.Vector4()), ink = uniform5(new T7.Vector4());
  const mat = surface("Ink wash");
  mat.vertexNode = vec42(positionGeometry2.xy, 0, 1);
  const grain = inkGrain(), tile = texture5(grain);
  mat.fragmentNode = optics(
    image,
    sampler2(image),
    tile,
    sampler2(tile),
    screenUV2,
    screenCoordinate,
    eyeDepth,
    cameraPosition3.y,
    cfg,
    ripple,
    blur,
    focus,
    ink
  );
  mat.depthTest = false;
  const quad = new T7.Mesh(new T7.PlaneGeometry(2, 2), mat);
  quad.renderOrder = 924;
  quad.frustumCulled = false;
  quad.layers.set(2);
  quad.name = mat.name;
  h.root.add(quad);
  const point2 = new V3(), local = new V3();
  const off = () => {
    if (activeLens.get(h.state.reflectivity) !== off) return;
    h.state.reflectivity.value = 1;
    activeLens.delete(h.state.reflectivity);
  };
  h.root.userData.off = off;
  function draw(f) {
    activeLens.set(h.state.reflectivity, off);
    const m = f.marks, t = m.ult.x, cam = f.camera;
    const n = ticks.get(m.game) ?? f.t, aspect = cam.aspect, focal = 0.5 / Math.tan(cam.fov * Math.PI / 360);
    function project(v) {
      local.copy(v).applyMatrix4(cam.matrixWorldInverse);
      const d = -local.z, k = focal / Math.max(1e-4, d);
      return local.set(0.5 + local.x * k / aspect, 0.5 - local.y * k, d);
    }
    let w = 0.01, dist = 0;
    ripple.value.set(0, 0, 0, 0);
    blur.value.set(0, 0, 0, 0);
    focus.value.set(0, 0, 0, 0);
    for (const wave of waves) {
      const k = (n - wave.n) / wave.life;
      if (n <= wave.n || k >= 1) continue;
      const { x, y, z } = project(wave.at);
      if (z < 0.3) continue;
      const radius = Math.min(1.6, wave.radius * focal / z);
      ripple.value.set(x, y, radius * (1 - (1 - k) ** 2), wave.power * (1 - k) ** 2);
      w = Math.max(0.012, radius * 0.16);
    }
    for (const pulse of pulses) {
      const k = (n - pulse.n) / pulse.life;
      if (n <= pulse.n || k >= 1) continue;
      const { x, y, z } = project(pulse.at);
      if (z < 0.03) continue;
      blur.value.set(x, y, pulse.power * (1 - k) ** 2, 0);
    }
    if (t >= 0 && t < 5.68 && !m.shade.y) {
      const intro = t < 1.6, dance = !intro && t < 3.4;
      point2.copy(m.chest);
      if (dance) {
        point2.lerp(m.goal, 0.4);
        point2.y += 0.4 * 1.18;
      }
      const peak = dance ? Math.exp(-11 * Math.abs(t - 1.6 - m.ult.z * 0.6 - 0.135)) : Math.exp(-7 * Math.abs(t - 4.34));
      const { x, y, z } = project(point2);
      const gain = z > cam.near ? (1 - ease((Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) - 0.5) / 0.12)) * (1 - ease((t - 5.3) / 0.38)) : 0;
      focus.value.set(x, y, gain * (intro ? 0.63 : dance ? 0.21 : 0.31), gain * (0.08 + 0.72 * peak));
      dist = z;
    }
    ink.value.set(m.shade.y && t < 4.95 ? 1 : 0, m.shade.y && t >= 4.95 ? 0.86 : 0, sat(m.shade.x) ** 4, 0);
    h.state.reflectivity.value = ink.value.y ? 0.45 : 1;
    h.root.userData.bloom = ink.value.x ? 4e-3 : ink.value.y ? 0.024 : ink.value.z ? 0.107 - 0.091 * ease(ink.value.z / 0.06) : void 0;
    const shared = ripple.value.w + blur.value.z + ink.value.x + ink.value.y + ink.value.z;
    quad.layers.set(2);
    if (shared > 1e-4) quad.layers.enable(0);
    cfg.value.set(aspect, w, m.game.x, dist);
    quad.visible = shared + focus.value.z + focus.value.w > 1e-4;
  }
  function dispose() {
    off();
    if (h.root.userData.off === off) {
      delete h.root.userData.off;
      delete h.root.userData.bloom;
    }
    ticks.clear();
    quad.removeFromParent();
    quad.geometry.dispose();
    mat.dispose();
    grain.dispose();
    image.value.dispose();
    depth.value.dispose();
  }
  return { draw, dispose };
}

// gallery:form.ts
import * as T8 from "three/webgpu";
import { attribute as attribute6, texture as texture6, vec4 as vec43, wgslFn as wgslFn8 } from "three/tsl";
var brush = wgslFn8(
  /* wgsl */
  `
fn swordBurst(tc:vec4f,light:vec4f,a:vec4f,b:vec4f,cloud:f32)->vec4f{
  let kind=tc.z;
  let pink=tc.w;
  let rose=vec3f(1.,.72,.96);
  let violet=vec3f(.44,.38,1.);
  let magenta=vec3f(.74,.24,1.);
  let hot=vec3f(.92,.94,1.);
  var rgb=vec3f(0.);
  var alpha=0.;
  var coverage=0.;
  if(kind<.5){
    rgb=mix(rose,vec3f(1.),smoothstep(.55,.85,a.x))*7.;
    alpha=saturate(4.*a.x);
  }else if(kind<1.5){
    rgb=mix(magenta,rose,smoothstep(.45,.95,a.y))*3.6;
    alpha=saturate(a.y*3.);
  }else if(kind<2.5){
    rgb=mix(violet,mix(hot,magenta,step(.5,pink)),saturate(pink+.5))*1.2;
    alpha=a.z;
  }else if(kind<3.5){
    rgb=mix(mix(violet,vec3f(1.,.46,.95),pink),vec3f(1.),smoothstep(.2,.8,a.w))*5.;
    alpha=a.w;
  }else if(kind<4.5){
    let k=step(.5,light.r);
    let edge=cloud-tc.w;
    let dissolve=smoothstep(-.10,.05,edge);
    let band=smoothstep(-.11,.04,edge)*(1.-smoothstep(.03,.17,edge));
    rgb=mix(mix(violet,magenta,k),mix(hot,rose,k),smoothstep(.1,.75,b.x))*3.;
    rgb+=mix(hot,vec3f(1.,.46,.95),k)*4.5*band;
    alpha=b.x*dissolve;
    return vec4f(rgb*alpha*light.w,0.);
  }else if(kind<5.5){
    rgb=mix(mix(violet,magenta,pink),mix(hot,rose,pink),smoothstep(.55,.9+.05*pink,b.y))*(3.4-.8*pink);
    alpha=saturate(b.y*4.);
  }else if(kind<6.5){
    rgb=mix(vec3f(.05,.05,.12),vec3f(.30,.30,.46),smoothstep(0.,1.,b.z));
    alpha=saturate(b.z*1.3)*smoothstep(-.15,.1,cloud-tc.w);
    coverage=alpha;
  }else{
    rgb=mix(vec3f(.45,.1,.95),vec3f(1.,.66,1.),smoothstep(.25,.9,b.w))*2.;
    alpha=saturate(b.w*1.8);
  }
  return vec4f(rgb*light.rgb*alpha,coverage)*light.w;
}
`
);
var hold = (t) => sat(4 * (1 - t));
var blink = (t) => sat(2 * (1 - t));
function scale(u, start, t, mid, end) {
  if (u < t) return lerp(start, mid, 1 - (1 - u / t) ** 1.55);
  return lerp(mid, end, 1 - (1 - sat((u - t) / (1 - t))) ** 2);
}
function rand(k, i) {
  let x = (Math.imul(k + 17831, 2654435761) ^ Math.imul(i + 413, 1597334677)) >>> 0;
  x = Math.imul(x ^ x >>> 16, 2146121005);
  x = Math.imul(x ^ x >>> 15, 2221713035);
  return ((x ^ x >>> 16) >>> 0) / 4294967296;
}
async function form(h) {
  const petalSize = h.params.petalSize ?? 1;
  const sparkSize = h.params.sparkSize ?? 1;
  const names = [
    "SwordStar",
    "SwordRing",
    "Glow",
    "Spark",
    "ShockRing",
    "SwordPetal",
    "Smoke",
    "SwordButterfly",
    "NoiseCloud"
  ];
  const tex = await Promise.all(names.map((name) => map(name + ".png", false)));
  tex[8].wrapS = tex[8].wrapT = T8.RepeatWrapping;
  const uv = attribute6("sUV", "vec4"), lit = attribute6("sLit", "vec4");
  const sample = (index) => texture6(tex[index], uv.xy).r;
  const color = brush(
    uv,
    lit,
    vec43(sample(0), sample(1), sample(2), sample(3)),
    vec43(sample(4), sample(5), sample(6), sample(7)),
    texture6(tex[8], uv.xy.mul(2)).r
  );
  const mat = surface("Sword | Cast");
  mat.fragmentNode = color;
  const starMat = surface("Sword | Guard star");
  starMat.fragmentNode = color;
  starMat.depthTest = false;
  const stream = new Stream(mat, 116, 768);
  const tops = new Stream(starMat, 204, 8);
  h.root.add(stream.mesh, tops.mesh);
  const land = h.samples.find((s) => s.marks.clock.z > 0);
  const shineIndex = h.samples.findIndex((s) => s.marks.ult.y === 3);
  const shine = h.samples[shineIndex];
  const rise = h.samples.find((s) => s.marks.ult.y === 7);
  const exitIndex = h.samples.findIndex((s) => s.marks.form.x === 6);
  const exit = h.samples[exitIndex];
  const sheath = h.samples[exitIndex - 1]?.marks;
  const off = sheath?.katana.clone().addScaledVector(sheath.katanaF, 0.35);
  const right = new V3(), up = new V3(), view = new V3(), x = new V3(), y = new V3();
  const p = new V3(), v = new V3(), q = new V3(), dir = new V3(), z = new V3();
  const origin = h.samples[0].bones.RightHand;
  const wings = h.at(0.05).bones.RightHand;
  const lateral = h.samples[0].forward.clone().cross(T8.Object3D.DEFAULT_UP).normalize();
  const splash = land?.marks.ground.clone().add(new V3(0, 0.03, 0));
  const riseDirection = rise?.marks.lunar.clone().sub(rise.marks.ground).setY(0).normalize() ?? new V3(0, 0, -1);
  const field = rise?.marks.chest.clone().add(new V3(0, -1.2, 0));
  const starAt = shine && h.samples[shineIndex - 1].marks.katana;
  let sceneTime = 0;
  function quad(o, hx, hy, kind, k, alpha, r = 1, g = 1, b = 1, flip = 0, spread = 1) {
    if (alpha <= 1e-5) return;
    const batch = kind === 0 ? tops : stream;
    const first = batch.count;
    const width2 = kind === 5 || kind === 6 ? 0.5 : 1;
    for (let i = 0; i < 4; i++) {
      const sx = i & 1, sy = i >> 1;
      q.copy(o).addScaledVector(hx, sx * 2 - 1).addScaledVector(hy, sy * 2 - 1);
      const u = (sx + (flip & 1)) * width2;
      const v2 = kind === 6 ? (sy + (flip >> 1)) * 0.5 : sy;
      const shade2 = 1 + (sx * 2 - 1) * (spread - 1);
      batch.add(q, u, v2, kind, k, r * shade2, g * shade2, b * shade2, alpha);
    }
    batch.grid(first, 1, 1);
  }
  function sprite(o, size, angle, kind, k, alpha, r = 1, g = 1, b = 1, flip = 0, fold = 1, shade2 = 1) {
    if (alpha <= 1e-5 || size < 1e-3) return;
    if (kind === 0) size *= sparkSize;
    const c = 0.5 * size * Math.cos(angle), s = 0.5 * size * Math.sin(angle);
    x.copy(right).multiplyScalar(c).addScaledVector(up, -s).multiplyScalar(fold);
    y.copy(up).multiplyScalar(c).addScaledVector(right, s);
    quad(o, x, y, kind, k, alpha, r, g, b, flip, shade2);
  }
  function jets(o, age, burst) {
    const end = burst === 2, star = burst === 1;
    const n = end ? 36 : star ? 20 : 26;
    const k = star ? 0.64 : 1;
    const drag = end ? 2 : 3;
    const damping = Math.exp(-age * drag);
    for (let i = 0; i < n; i++) {
      const key = burst * 61 + i;
      const t = age / lerp(end ? 0.3 : 0.2, end ? 0.7 : star ? 0.4 : 0.45, rand(key, 0));
      if (t > 1) continue;
      const a = rand(key, 1) * 2 * Math.PI, u = rand(key, 2) * 2 - 1, l = Math.sqrt(1 - u * u);
      dir.set(l * Math.cos(a), u, l * Math.sin(a));
      const velocity = k * lerp(end ? 0.5 : star ? 3 : 2, end ? 3 : star ? 9 : 7, rand(key, 3));
      p.copy(o);
      if (end) p.addScaledVector(sheath.katanaF, 0.9 * (rand(key, 4) - 0.5));
      else p.addScaledVector(dir, 0.1 * k * rand(key, 4));
      p.addScaledVector(dir, velocity * (1 - damping) / drag);
      if (end) p.y += 0.736 * age * age;
      const width2 = k * lerp(0.02, 0.05, rand(key, 5)) * sparkSize;
      const length = width2 * (end ? 3 : 4) + velocity * damping * (end ? 0.05 : 0.06) * sparkSize;
      x.copy(dir).projectOnPlane(view).normalize().multiplyScalar(0.5 * length);
      y.crossVectors(view, x).normalize().multiplyScalar(0.5 * width2);
      quad(p, x, y, 3, star ? 1 : 0, (end ? 1 : 0.63) * blink(t));
    }
  }
  function butterflies(o, age, count, exit2) {
    for (let i = 0; i < count; i++) {
      const key = i + (exit2 ? 277 : 246);
      const t = age / lerp(exit2 ? 0.9 : 0.8, exit2 ? 1.4 : 1.2, rand(key, 0));
      if (t >= 1) continue;
      const a = rand(key, 1) * 2 * Math.PI, u = rand(key, 2) * 2 - 1, l = Math.sqrt(1 - u * u);
      const speed = lerp(exit2 ? 0.5 : 0.6, exit2 ? 1.5 : 1.6, rand(key, 3));
      dir.set(l * Math.cos(a), u, l * Math.sin(a));
      if (!exit2 && i !== 0) dir.addScaledVector(lateral, -2 * dir.dot(lateral));
      p.copy(o).addScaledVector(dir, speed * age + (exit2 ? 0.3 : 0.25) * rand(key, 4));
      p.y += age * lerp(exit2 ? 0.8 : 0.4, exit2 ? 1.8 : 1.1, rand(key, 5));
      p.addScaledVector(lateral, 0.093 * Math.sin(11 * age + a));
      if (!exit2) p.y += age * [0, 0.09, 0.45, 0.15, 0.34][i];
      p.y += 0.064 * Math.sin(10 * age - a);
      const rnd = rand(key, 8);
      const phase = sceneTime * 2 * Math.PI * 7 * (0.75 + 0.5 * rnd) + rnd * 37;
      const open = ease(0.5 + 0.5 * Math.sin(phase));
      const size = lerp(exit2 ? 0.14 : 0.16, exit2 ? 0.26 : 0.3, rand(key, 6));
      const alpha = hold(t) * sat(t / 0.08) * (exit2 ? 1 : 0.72);
      const gain = (0.55 + 0.45 * open) * (exit2 ? 1 : 1.48);
      sprite(
        p,
        size,
        (-35 + 70 * rand(key, 7)) * radians,
        7,
        0,
        alpha,
        gain * lerp(0.75, 0.9, rnd),
        gain * lerp(0.8, 0.7, rnd),
        gain,
        0,
        0.14 + 0.86 * open,
        1 + 0.18 * Math.cos(phase)
      );
    }
  }
  function leaves(o, age, kind) {
    const end = kind === 2, moon2 = kind === 1;
    const n = moon2 ? 40 : end ? 14 : 10;
    for (let i = 0; i < n; i++) {
      const key = i + 345 + kind * 97;
      const life = lerp(moon2 ? 0.8 : end ? 0.5 : 0.4, moon2 ? 1.5 : end ? 1 : 0.8, rand(key, 0));
      const t = age / life;
      if (t >= 1) continue;
      const a = rand(key, 1) * Math.PI * 2;
      p.copy(o);
      if (moon2) {
        const arc = a + age * 1.37;
        const radius = 1.5 * (1 - 0.2 * rand(key, 2)) + age * lerp(0.2, 1, rand(key, 3));
        dir.copy(riseDirection);
        z.crossVectors(dir, T8.Object3D.DEFAULT_UP).normalize();
        p.addScaledVector(z, radius * Math.cos(arc)).addScaledVector(dir, age * (rand(key, 4) - 0.5) * 0.73);
        p.y += radius * Math.sin(arc) + 0.075 * Math.cos(age * 5 + a);
      } else {
        const u = end ? 2 * rand(key, 2) - 1 : Math.cos(50 * radians * rand(key, 2));
        const l = Math.sqrt(1 - u * u);
        dir.set(l * Math.cos(a), u, l * Math.sin(a));
        if (end) p.addScaledVector(sheath.katanaF, 0.9 * (rand(key, 4) - 0.5));
        else p.addScaledVector(z.set(Math.cos(a), 0, Math.sin(a)), 0.5 * rand(key, 4));
        p.addScaledVector(dir, age * lerp(end ? 0.5 : 1.5, end ? 2.5 : 4, rand(key, 3)));
        p.y += age * age * (end ? 0.49 : -1.962);
      }
      const size = lerp(moon2 ? 0.05 : end ? 0.05 : 0.06, moon2 ? 0.13 : end ? 0.12 : 0.14, rand(key, 5));
      const angle = rand(key, 6) * 6.28318 + lerp(-420, 420, rand(key, 7)) * radians * age;
      sprite(
        p,
        size * petalSize,
        angle,
        5,
        moon2 ? 1 : 0,
        sat(t / 0.06) * sat((1 - t) / 0.3) * (moon2 ? 0.72 : end ? 1 : 0.63),
        1,
        1,
        1,
        t > 0.5 ? 1 : 0
      );
    }
  }
  function shock(o, t, moon2) {
    if (t >= 1) return;
    const radius = (moon2 ? 7 : 3.2) * scale(t, moon2 ? 0.12 : 0.15, 0.35, moon2 ? 0.75 : 0.8, 1);
    const k = t < 0.4 ? t * 0.08 : 0.032 + (t - 0.4) * 1.36;
    if (moon2) {
      dir.copy(riseDirection);
      x.crossVectors(dir, T8.Object3D.DEFAULT_UP).multiplyScalar(radius);
      y.copy(dir).multiplyScalar(radius);
    } else {
      x.set(radius, 0, 0);
      y.set(0, 0, -radius);
    }
    quad(o, x, y, 4, k, hold(t) * (moon2 ? 0.17 : 0.35), moon2 ? 1 : 0);
  }
  function dust(o, age) {
    for (let i = 0; i < 10; i++) {
      const key = i + 883, t = age / lerp(0.6, 1, rand(key, 0));
      if (t >= 1) continue;
      const a = rand(key, 1) * Math.PI * 2;
      p.copy(o).addScaledVector(
        v.set(Math.cos(a), 0, Math.sin(a)),
        0.4 * (1 - 0.3 * rand(key, 2)) + lerp(1.2, 3, rand(key, 3)) * (1 - Math.exp(-3 * age)) / 3
      );
      const size = lerp(0.6, 1.1, rand(key, 4)) * (0.5 + t);
      sprite(
        p,
        size,
        rand(key, 5) * 6.2832,
        6,
        t,
        sat(t / 0.15) * sat((1 - t) / 0.85) * 0.24,
        1,
        1,
        1,
        Math.floor(4 * t)
      );
    }
  }
  function draw(f) {
    right.set(1, 0, 0).applyQuaternion(f.camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(f.camera.quaternion);
    view.set(0, 0, -1).applyQuaternion(f.camera.quaternion);
    sceneTime = f.marks.game.x;
    const time = f.t + 1 / 60;
    if (time < 1.25) {
      const hand = f.bones.RightHand, t = time / 0.28;
      const open = t < 0.2 ? lerp(0.2, 1, ease(t / 0.2)) : t < 0.45 ? 1.05 : lerp(1.05, 0.1, sat((t - 0.45) / 0.55));
      sprite(hand, 1.6, 0, 2, 0, 0.24 * blink(time / 0.16), 0.55, 0.48, 1.2);
      sprite(hand, 1.5 * open, 23 * radians, 0, 0, 0.24 * hold(t));
      sprite(hand, 1.8 * scale(time / 0.3, 0.1, 0.3, 0.9, 1), 0, 1, 0, 0.35 * hold(time / 0.3), 0.52, 0.54, 1);
      jets(origin, time, 0);
      if (time > 0.05) butterflies(wings, time - 0.05, 5, false);
    }
    if (land && splash && time > land.t && time < land.t + 1) {
      const age = time - land.t;
      shock(splash, age / 0.32, false);
      dust(splash, age);
      leaves(splash, age, 0);
    }
    if (shine && time > shine.t && time < shine.t + 0.46) {
      const age = time - shine.t, t = age / 0.3;
      const k = t < 0.18 ? lerp(0.15, 1, ease(t / 0.18)) : t < 0.6 ? lerp(1, 0.8, (t - 0.18) / 0.42) : lerp(0.8, 0.05, (t - 0.6) / 0.4);
      sprite(starAt, 1.15 * 0.72 * k, (18 + 60 * age) * radians, 0, 0, 0.24 * hold(t));
      sprite(starAt, 1.2 * 0.64, 0, 2, 0, 0.62 * blink(age / 0.2), 2.4, 2.4, 2.4);
      if (age > 0.04) {
        const u = (age - 0.04) / 0.36;
        sprite(starAt, 2.4 * 0.64 * scale(u, 0.08, 0.3, 0.85, 1), 0, 1, 0, 0.075 * hold(u));
      }
      jets(starAt, age, 1);
    }
    if (rise && field && time > rise.t && time < rise.t + 1.52) {
      const age = time - rise.t, t = age / 0.8, o = rise.marks.chest;
      sprite(o, 3.4 * scale(t, 0.12, 0.16, 0.94, 1.04), 0, 1, 0, 0.35 * hold(t));
      if (age > 0.07) {
        const u = (age - 0.081) / 0.55;
        sprite(
          o,
          4.5 * scale(u, 0.12, 0.16, 0.94, 1.04),
          0,
          1,
          0,
          0.17 * (u < 0.6 ? 0.6 - 0.1 * u / 0.6 : sat((1 - u) / 0.4) * 0.5)
        );
      }
      sprite(o, 3, 0, 2, 1, 0.24 * blink(age / 0.2));
      shock(field, age / 0.5, true);
      leaves(o, age, 1);
    }
    if (off && time > exit.t && time < exit.t + 1.4) {
      const age = time - exit.t;
      sprite(off, 1.4, 0, 2, 0, blink(age / 0.2), 0.55, 0.48, 1.2);
      jets(off, age, 2);
      leaves(off, age, 2);
      butterflies(off, age, 6, true);
    }
    stream.flush();
    tops.flush();
  }
  function dispose() {
    for (const t of tex) t.dispose();
    stream.dispose();
    tops.dispose();
  }
  return { draw, dispose };
}

// gallery:index.ts
var parameters = [
  {
    id: "cutReach",
    label: "Cut radius",
    min: 0.8,
    max: 1.3,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.16
  },
  {
    id: "sweepAngle",
    label: "Sweep angle",
    min: 0.55,
    max: 1.1,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.16
  },
  {
    id: "cutWidth",
    label: "Blade width",
    min: 0.55,
    max: 1.55,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.16
  },
  {
    id: "trailLife",
    label: "Trail lifetime",
    min: 0.5,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.28
  },
  {
    id: "silkWidth",
    label: "Ribbon width",
    min: 0,
    max: 2.5,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 1.15
  },
  {
    id: "sparkSize",
    label: "Spark size",
    min: 0.4,
    max: 1.7,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.1
  },
  {
    id: "scarWidth",
    label: "Ground cut width",
    min: 0.25,
    max: 2.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.5
  },
  {
    id: "petalSize",
    label: "Petal size",
    min: 0.4,
    max: 2.2,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 1.34
  },
  {
    id: "moonSize",
    label: "Moon diameter",
    min: 0.65,
    max: 1.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 10.45
  },
  ...castControls
];
async function create(h) {
  const arcs = strikes(h);
  const factories = [
    () => wake(h, arcs),
    () => floret(h),
    () => moon(h),
    () => scars(h, arcs),
    () => lighting(h),
    () => lens(h),
    () => form(h)
  ];
  const results = await Promise.allSettled(factories.map(async (make) => make()));
  const parts = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  function draw(f) {
    for (const p of parts) p.draw(f);
  }
  function dispose() {
    for (const p of parts.splice(0)) p.dispose();
  }
  for (const result of results)
    if (result.status === "rejected") {
      dispose();
      throw result.reason;
    }
  return { draw, dispose };
}
export {
  create,
  parameters
};
