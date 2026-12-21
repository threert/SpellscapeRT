// ThreeRT VFX · Blade Formation · https://vfx.threert.dev/blade-formation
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
import * as T9 from "three/webgpu";

// gallery:geometry.ts
import { fetchAsset as fetch, PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "court/" + name;

// gallery:geometry.ts
import * as T2 from "three/webgpu";

// gallery:shaders.ts
import * as T from "three/webgpu";
import {
  attribute,
  cameraPosition,
  normalWorld,
  positionGeometry,
  positionView,
  positionWorld,
  tangentWorld,
  texture,
  uniform,
  uv,
  wgslFn
} from "three/tsl";
function surface(name, faces = T.DoubleSide, depthWrite = false) {
  const mat = new T.MeshBasicNodeMaterial();
  mat.name = "Court | " + name;
  mat.transparent = true;
  mat.fog = false;
  mat.toneMapped = false;
  mat.side = faces;
  mat.forceSinglePass = true;
  mat.depthWrite = depthWrite;
  mat.blending = T.CustomBlending;
  mat.blendSrc = T.OneFactor;
  mat.blendDst = T.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = T.ZeroFactor;
  mat.blendDstAlpha = T.OneFactor;
  return mat;
}
var clock = () => uniform(0);
var noise = (
  /* wgsl */
  `
fn courtHash(p:vec2f) -> f32 {
  let a=fract(p.xyx*vec3f(.1031,.1030,.0973));
  let b=a+vec3f(dot(a,a.yzx+vec3f(33.33)));
  return fract((b.x+b.y)*b.z);
}
fn courtN(p:vec2f) -> f32 {
  let a=floor(p);
  let f=fract(p);
  let u=f*f*(vec2f(3.)-2.*f);
  return mix(mix(courtHash(a),courtHash(a+vec2f(1.,0.)),u.x),
             mix(courtHash(a+vec2f(0.,1.)),courtHash(a+vec2f(1.)),u.x),u.y);
}
`
);
var air = wgslFn(
  /* wgsl */
  `
fn courtAir(tc:vec4f, fx:vec4f, eyeDepth:f32, t:f32, eyeY:f32) -> vec4f {
  let p=tc.xy;
  let x=abs(p.x);
  let y=abs(p.y);
  let r2=dot(p,p);
  let k=tc.z;
  let s=tc.w;
  var rgb=fx.rgb;
  var a=0.;
  var gain=1.;
  if(k<.5) {
    gain=(exp2(-5.7*r2)*.78+exp2(-19.*r2)*.22)*saturate(1.-r2);
  }else if(k<1.5) {
    let e=saturate(1.-r2);
    let rays=exp2(-56.*y-4.*x)+exp2(-51.*x-5.*y);
    let arms=exp2(-60.*abs(x-y)-11.*(x+y));
    gain=(1.07*rays+.5*arms+exp2(-176.*r2)+.137*exp2(-7.*r2))*e;
  }else if(k<2.5) {
    let v=saturate(.5+p.y*.5);
    let l=exp2(-7.7*x*x)+.94*exp2(-24.*x)+.3*exp2(-67.*abs(x-.29));
    gain=l*smoothstep(0.,.09,v)*(1.-v)*(1.-v)*saturate(1.-x);
  }else if(k<3.5) {
    let w=sin(saturate(p.y)*3.14159);
    let b=abs(p.x+.24*sin(8.*p.y+s*43.+t*5.));
    let q=.5+.5*sin(p.y*11.+s*12.-t*6.);
    let d=exp2(-12.*b*b)+(.9+q)*exp2(-29.*b)+.35*exp2(-48.*abs(b-.41));
    gain=w*w*d*(.34+.65*q)*saturate(1.-x*x);
  }else if(k<4.5) {
    let q=courtTurn(p,(s-.5)*1.8)+vec2f(s*74.,s*74.-.5*t);
    let h=courtFolds(q*2.6+vec2f(courtN(q*3.-vec2f(t*.39))*.84));
    let cloud=smoothstep(.1,.83,1.-r2*1.21+(h-.52)*1.52)*saturate(1.-r2);
    let rim=smoothstep(.42,.81,h)*(.6+.4*p.y);
    a=cloud; rgb=rgb*(.32+.49*h+rim*1.42+.14*p.y)*cloud;
  }else if(k<5.5) {
    let u=vec2f(sin(p.x),cos(p.x));
    let v=p.y;
    let q=courtTurn(u,v*.13-t*.24);
    let foam=courtFolds(q*9.+vec2f(v*2.,v*4.-t*6.));
    let jet=courtN(q*76.+vec2f(v*.46-t*.91));
    let m=saturate(.21+.95*foam+.27*jet-v);
    let sheet=smoothstep(.01,.18,m)*smoothstep(0.,.12,v)*(1.-smoothstep(.86,1.,v));
    let lip=exp2(-33.*abs(m-.09));
    let light=.26+.38*foam+.5*pow(jet,3.)+lip*1.24+.52*exp2(-7.*v);
    rgb=mix(rgb*.53,rgb*1.13+vec3f(.36,.53,.52),lip+.21*jet)*light*sheet;
    a=sheet*(.55+.35*foam);
  }else if(k<6.5) {
    let r=sqrt(r2);
    let q=courtTurn(p,5.6*r-.27*t);
    let h=courtFolds(7.*q+vec2f(1.2,t*.12));
    let sw=courtTurn(q,1.36*h+.56*r);
    let h2=courtFolds(sw*19.+vec2f(h*2.5-t*.11));
    let dist=r+.034*h2+.068*h;
    let band=.5+.5*sin(dist*66.+t*1.6);
    let layer=saturate(.88*h+.55*h2+.25*band-.42);
    let core=exp2(-17.*r);
    let shaft=exp2(-10.*r)*(.43+.57*h2);
    var sky=vec3f(.004,.008,.034)+vec3f(.042,.085,.221)*layer*layer;
    sky+=vec3f(.111,.167,.36)*layer*exp2(-6.*r)+vec3f(.20,.31,.82)*shaft;
    sky+=vec3f(.87,1.16,1.91)*core*core;
    a=.91*(1.-smoothstep(.34,1.,r));
    rgb*=sky*a;
  }else if(k<7.5) {
    let d=1.-abs(p.x-.25*p.y)-abs(p.y+.07*p.x);
    gain=smoothstep(0.,.13,d)*(.3+.61*step(p.x*.91,p.y)+.38*step(d,.22));
  }else if(k<8.5) {
    let v=p.y*.5+.5;
    let q=vec2f(p.x*3.9+s*70.,v*2.4-t*4.1);
    let m=courtN(q)+.44*courtN(q*3.13)+.23*courtN(q*6.27);
    let n=abs(p.x+.091*sin(v*7.+s*31.+t*2.));
    let cut=saturate((m-.55)*1.44+.92-1.18*v-n);
    gain=smoothstep(.0,.14,v)*saturate(1.-v)*saturate(1.-x)*cut*(.21+1.83*m*m);
    rgb=mix(rgb+vec3f(.28,.31,.22),rgb,saturate(v*2.7));
  }else{
    let r=sqrt(r2);
    let h=courtFolds(courtTurn(p*6.,r*2.-t*.4));
    let edge=abs(r-.76+.06*h);
    gain=exp2(-5.*r2)*(.28+h)+exp2(-44.*edge)*(.31+h)*smoothstep(.18,.6,h);
    gain*=1.-smoothstep(.81,1.,r);
  }
  let visibility=fx.w*smoothstep(.14,.72,eyeDepth);
  // The lake sees the emission through the submerged side of the night
  // veil. Tint the transmitted light separately from the primary surface.
  let transmission=select(.19,1.,eyeY>0.);
  let cold=mix(.039,.089,smoothstep(4.67,6.46,t));
  let energy=rgb*vec3f(1.02,1.014,.945)+vec3f(cold,.009,0.)*rgb.z;
  return vec4f(max(vec3f(0.),energy*gain)*visibility*transmission,saturate(a*visibility));
}
fn courtBend(p:vec2f) -> vec2f {
  return vec2f(p.x*1.72-p.y*1.36,p.x*1.36+p.y*1.72);
}
fn courtFolds(p:vec2f) -> f32 {
  let b=courtBend(p); let c=courtBend(b);
  return .51*courtN(p)+.267*courtN(b)+.15*courtN(c)+.073*courtN(courtBend(c));
}
fn courtTurn(p:vec2f,a:f32) -> vec2f {
  let v=sin(a); let u=cos(a);
  return vec2f(p.x*u-p.y*v,p.x*v+p.y*u);
}
` + noise
);
function airMaterial(t) {
  const mat = surface("Atmosphere & stars");
  mat.fragmentNode = air(
    attribute("courtUv", "vec4"),
    attribute("courtFx", "vec4"),
    positionView.z.negate(),
    t,
    cameraPosition.y
  );
  return mat;
}
var steel = wgslFn(
  /* wgsl */
  `
fn courtSteel(tc:vec4f, fx:vec4f, eye:vec3f, t:f32, eyeY:f32) -> vec4f {
  let rawX=tc.x; let y=tc.y; let id=tc.z; let s=fx.w;
  var opacity=fx.x*smoothstep(.17,.56,eye.z);
  let energy=fx.y; let gone=fx.z;
  let dN=cross(dpdx(eye),dpdy(eye));
  let normal=dN*inverseSqrt(max(dot(dN,dN),1e-22));
  let V=normalize(eye);
  let N=normal*select(1.,-1.,dot(normal,V)<0.);
  let grazing=1.-saturate(dot(N,V));
  let fres=grazing*grazing;
  let X=tc.w/max(.045,saturate(y/.088)); let x=abs(X);
  let aa=clamp(fwidth(X),.005,.9);
  let detail=1.-smoothstep(.12,.54,aa);
  let pulse=y*18.-t*4.+s*34.;
  let pearl=vec3f(1.13,1.42,1.66);
  let silver=vec3f(.49,.83,1.24);
  let rim=silver;
  var c=vec3f(0.); var density=.78;
  var phase=y*vec2f(29.,19.)-x*vec2f(1.65,.71)+vec2f(s*7.,s*13.);
  phase+=vec2f(.17,.24)*sin(y*vec2f(58.,81.)+vec2f(s*41.)+X*vec2f(.6,-.85));
  let fw=max(fwidth(phase),vec2f(.004));
  if(id<.5) {
    let bevel=smoothstep(.63-.14*aa,.92,x);
    let edge=smoothstep(.83-.31*aa,.99-.12*aa,x);
    let ridge=courtWire(X,.016,aa*.68);
    let wave=.5+.5*sin(pulse+X*2.3+sin(y*32.-s*9.));
    let sheen=pow(saturate(.5+.5*sin(pulse*.65+X*.69)),8.);
    let facetLight=saturate(.48+.76*N.x+.32*N.y);
    c=mix(vec3f(.019,.049,.102),vec3f(.093,.228,.36),facetLight)*(.74+.43*wave);
    c+=rim*(.044*sheen+.16*fres);
    let inner=detail*smoothstep(.03,.115,y)*(1.-smoothstep(.66,.72,y));
    phase.y+=dot(N.xy,vec2f(.19,-.11));
    let seam=abs(fract(phase+vec2f(.5))-vec2f(.5));
    let veins=(vec2f(1.)-smoothstep(vec2f(.008),vec2f(.052)+fw*.62,seam))*
              (vec2f(1.)-smoothstep(vec2f(.1),vec2f(.42),fw));
    let sheets=saturate(.5+seam.x-seam.y);
    let core=inner*(1.-smoothstep(.49,.69,x));
    c*=1.+core*(sheets-.5)*.63;
    c+=silver*core*(.33*veins.x+.19*veins.y)*(.53+.55*wave);
    let arc=abs(fract(y*13.32+.5)-.5)*2.;
    let engraving=courtWire(x-(.13+.43*arc*arc),.009,aa*.68);
    c+=rim*inner*(.115*engraving+.21*courtWire(x-.65,.012,aa*.74));
    c+=silver*ridge*(.22+.23*sheen+.41*fres);
    let coat=mix(grazing,1.,bevel);
    c+=rim*coat*coat*(.15+.30*facetLight+.34*fres);
    c+=pearl*edge*(1.03+.32*sheen+.54*fres);
    c+=pearl*(.49+.47*sheen)*exp2(-y*29.)+vec3f(.17,.27,.48)*(1.-detail);
    density=saturate(.5+.07*facetLight+.33*bevel+.11*fres+.07*core*sheets);
  }else if(id<1.5) {
    let wrap=abs(fract(y*49.+X*.18)-.5);
    c=vec3f(.018,.045,.092)+silver*(.06+.31*x*x+.47*fres)+pearl*detail*.21*courtWire(wrap,.046,.092);
    c+=pearl*.61*smoothstep(.79-.3*aa,1.,x);
    density=.73+.19*fres;
  }else if(id<2.5) {
    let glint=pow(saturate(.5+.5*cos(X*3.+pulse*1.6)),5.);
    c=vec3f(.024,.073,.134)+rim*(.21*step(X,0.)+.12*glint+.42*fres);
    c+=pearl*(smoothstep(.68-.22*aa,.98,x)*(.92+.42*glint+.42*fres)+.32*courtWire(X,.04,aa));
    c+=silver*.32*courtWire(x-.53,.022,aa)*detail;
    density=.68+.17*fres+.12*x;
  }else{
    c=rim*(.27+.14*sin(pulse)+.46*fres)+pearl*(.13+.76*courtWire(X,.09,aa)+.69*x*x); density=.87;
  }
  if(gone>.0001) {
    let p=vec2f(rawX*2.7,y*72.)+vec2f(s*113.);
    let n=courtN(p)*.63+courtN(p*3.41)*.37;
    let d=(1.-y)*.61+.39*n-gone;
    opacity*=smoothstep(-.031,.021,d);
    c+=rim*(1.-smoothstep(.0,.058,d))*1.43;
  }
  let transmitted=select(.18,1.,eyeY>0.);
  let tint=c*vec3f(1.17,1.08,1.)+vec3f(.064,.018,0.)*c.z;
  return vec4f(tint*energy*opacity*transmitted,saturate(density*opacity));
}
fn courtWire(d:f32,w:f32,aa:f32) -> f32 {
  return 1.-smoothstep(w-aa*.3,w+aa,abs(d));
}
` + noise
);
function steelMaterial(t) {
  const mat = surface("Frostwork", T.FrontSide);
  mat.fragmentNode = steel(
    attribute("courtUv", "vec4"),
    attribute("courtFx", "vec4"),
    positionView.negate(),
    t,
    cameraPosition.y
  );
  return mat;
}
var silver = wgslFn(
  /* wgsl */
  `
fn courtRime(alb:vec3f, bump:vec2f, finish:vec2f, pos:vec3f, nor:vec3f, tan:vec3f,
             signW:f32, view:vec3f, cue:vec4f) -> vec4f {
  let t=cue.x; let h=pos.y; let x=pos.x; let z= -pos.z;
  let N=normalize(nor); let T=normalize(tan); let B=cross(N,T)*signW;
  let mirrorZ=vec3f(1.,1.,-1.);
  let V=normalize(view)*mirrorZ;
  let xy=bump*2.-vec2f(1.);
  let tn=vec3f(.74*xy,sqrt(1.-saturate(dot(xy,xy))));
  let n=normalize(N*tn.z+T*tn.x+B*tn.y)*mirrorZ;
  let rim=pow(1.-saturate(abs(dot(n,V))),3.);
  let r=reflect(-V,n);
  let l=normalize(vec3f(-.41,.72,-.62));
  let fres=smoothstep(.19,.93,abs(r.y+.24*r.x));
  let bands=courtVein(r.x+.41*r.y-.34*sin(t*2.13)-.28,.043)+.7*courtVein(r.y+.38*r.z-.61,.11);
  let m=saturate(finish.y);
  let rough=clamp(finish.x,.14,.89);
  let spec=pow(saturate(dot(n,normalize(l+V))),mix(94.,11.,rough));
  let pearl=vec3f(.81,1.19,1.79); let polar=vec3f(.15,.67,1.89);
  var c=alb*(vec3f(.32,.43,.62)+vec3f(1.14,1.11,1.04)*saturate(dot(n,l))+vec3f(.45*fres));
  c+=pearl*(.037+.34*m+.085*rough)*(bands+.49*spec)+polar*rim*(.14+.31*m);
  let arrivalTime=6.53+.77*h+.86*abs(x);
  let pulse=courtVein(t-arrivalTime,.079)+.62*courtVein(t-arrivalTime-.29,.13);
  let fine=sin(113.*h-17.*t+147.*x+sin(279.*x+11.*t)+5.*r.y);
  let facets=saturate(.58+fine*.24+.48*r.x-.26*r.y);
  let ingress=courtVein(h+.6*abs(x)+.83*(t-6.47),.17);
  let chord=pow(.5+.5*cos(h*43.-t*6.5+sin(x*91.+h*53.)*1.54),5.);
  c+=polar*(.12+.35*chord)*facets*(1.-m)*(.33+.67*(1.-rough));
  c+=pearl*(facets+.23)*(pulse*.89+ingress*.57)*(vec3f(.34)+alb);
  c+=polar*(.14+.19*chord)*courtVein(length(vec2f(x,(h-.717)*1.12)),.018);
  c*=1.-.21*smoothstep(.57,.71,h);
  let edge=1.-h+.106*sin(78.*h+54.*x+2.7*t)*sin(227.*x+z*191.)+.088*(rough-.4)+.024*fine;
  let cut=.19+.76*edge-1.19*cue.w;
  if(cut<0. || cue.y<.004) { discard; }
  let ablating=1.-smoothstep(.001,.092,cut);
  c+=pearl*ablating*(1.17+facets*1.65);
  let a=saturate(cue.y)*(.91+.09*rim);
  let tint=c*vec3f(1.46,1.17,1.07)+vec3f(.032,.01,0.)*c.z;
  return vec4f(min(tint*(.95+.21*(cue.z-1.)),vec3f(6.))*a,a);
}
fn courtVein(x:f32,w:f32) -> f32 {
  return exp2(-abs(x)/max(.0001,w));
}
`
);
function silverMaterial(ice, bump, polish) {
  const mat = surface("Rime glass", T.FrontSide, true);
  const arrival = uniform(new T.Vector4());
  mat.fragmentNode = silver(
    texture(ice, uv()).rgb,
    texture(bump, uv()).rg,
    texture(polish, uv()).gb,
    positionGeometry,
    normalWorld,
    tangentWorld,
    attribute("tangent", "vec4").w,
    cameraPosition.sub(positionWorld),
    arrival
  );
  return { mat, arrival };
}

// gallery:geometry.ts
var Batch = class {
  mesh;
  vertices;
  indices;
  data;
  ids;
  count = 0;
  indexCount = 0;
  constructor(label, order, capacity, mat) {
    const geometry = new T2.BufferGeometry();
    this.data = new Float32Array(capacity * 11);
    this.ids = new Uint16Array(capacity * 6);
    this.vertices = new T2.InterleavedBuffer(this.data, 11).setUsage(T2.DynamicDrawUsage);
    this.indices = new T2.BufferAttribute(this.ids, 1).setUsage(T2.DynamicDrawUsage);
    geometry.setAttribute("position", new T2.InterleavedBufferAttribute(this.vertices, 3, 0));
    geometry.setAttribute("courtUv", new T2.InterleavedBufferAttribute(this.vertices, 4, 3));
    geometry.setAttribute("courtFx", new T2.InterleavedBufferAttribute(this.vertices, 4, 7));
    geometry.setIndex(this.indices);
    this.mesh = new T2.Mesh(geometry, mat);
    this.mesh.name = "Court | " + label;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  vertex(x, y, z, u, v, kind, seed, c, a) {
    const d = this.data;
    let k = this.count++ * 11;
    d[k++] = x;
    d[k++] = y;
    d[k++] = z;
    d[k++] = u;
    d[k++] = v;
    d[k++] = kind;
    d[k++] = seed;
    d[k++] = c.x;
    d[k++] = c.y;
    d[k++] = c.z;
    d[k] = a;
  }
  face(a, b, c, d) {
    const ids = this.ids;
    let k = this.indexCount;
    ids[k++] = a;
    ids[k++] = b;
    ids[k++] = c;
    ids[k++] = a;
    ids[k++] = c;
    ids[k++] = d;
    this.indexCount = k;
  }
  quad(p, x, y, kind, c, a, seed = 0) {
    if (a < 1e-4) return;
    const n = this.count;
    this.vertex(p.x - x.x - y.x, p.y - x.y - y.y, p.z - x.z - y.z, -1, -1, kind, seed, c, a);
    this.vertex(p.x + x.x - y.x, p.y + x.y - y.y, p.z + x.z - y.z, 1, -1, kind, seed, c, a);
    this.vertex(p.x + x.x + y.x, p.y + x.y + y.y, p.z + x.z + y.z, 1, 1, kind, seed, c, a);
    this.vertex(p.x - x.x + y.x, p.y - x.y + y.y, p.z - x.z + y.z, -1, 1, kind, seed, c, a);
    this.face(n, n + 1, n + 2, n + 3);
  }
  upload() {
    this.mesh.visible = this.indexCount !== 0;
    this.mesh.geometry.setDrawRange(0, this.indexCount);
    if (!this.mesh.visible) return;
    if (this.count * 11 > this.data.length || this.indexCount > this.ids.length)
      throw Error("Court batch overflow");
    this.vertices.clearUpdateRanges();
    this.vertices.addUpdateRange(0, this.count * 11);
    this.vertices.needsUpdate = true;
    this.indices.clearUpdateRanges();
    this.indices.addUpdateRange(0, this.indexCount);
    this.indices.needsUpdate = true;
    this.count = 0;
    this.indexCount = 0;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
};
function shape(ornate) {
  const pos = [], tex = [], idx = [];
  function row(part, y, w, z, join = true, wing = 0) {
    const n = pos.length / 3;
    for (let j = 0; j < 4; j++) {
      const a = j === 0 ? 1 : j === 2 ? -1 : 0;
      const b = j === 1 ? 1 : j === 3 ? -1 : 0;
      const h = wing === 0 ? y : y - Math.sign(wing) * a * w;
      pos.push(wing === 0 ? w * a : wing, h, -z * b);
      tex.push(a, h, part, a * Math.min(1, h / 0.088));
      if (!join) continue;
      const i = n + j, k = n + (j + 1) % 4;
      idx.push(i - 4, k, i, i - 4, k - 4, k);
    }
  }
  function gem(part, y, w, z, h) {
    row(part, y - h, 0, 0, false);
    row(part, y, w, z);
    row(part, y + h, 0, 0);
  }
  row(0, 0, 0, 0, false);
  row(0, 0.088, 0.017, 74e-4);
  if (ornate) {
    row(0, 0.57, 0.022, 85e-4);
    row(0, 0.631, 0.0195, 8e-3);
  }
  row(0, 0.685, 0.025, 9e-3);
  row(0, 0.724, 0.018, 8e-3);
  row(1, 0.71, 0.014, 0.012, false);
  row(1, 0.94, 0.01, 0.01);
  gem(2, 0.716, 0.055, 0.017, 0.057);
  gem(3, 0.712, 0.019, 0.023, 0.034);
  for (const sign of [-1, 1]) {
    row(2, 0.714, 0.017, 8e-3, false, 0.019 * sign);
    if (ornate) row(2, 0.711, 0.011, 7e-3, true, 0.041 * sign);
    row(2, 0.696, 0.01, 6e-3, true, 0.06 * sign);
    if (ornate) row(2, 0.684, 5e-3, 3e-3, true, 0.071 * sign);
    row(2, 0.662, 0, 0, true, 0.078 * sign);
    if (!ornate) continue;
    row(2, 0.72, 9e-3, 7e-3, false, 0.022 * sign);
    row(2, 0.73, 3e-3, 4e-3, true, 0.049 * sign);
    row(2, 0.719, 0, 0, true, 0.065 * sign);
    row(3, 0.645, 0.012, 2e-3, false, 0.026 * sign);
    row(3, 0.641, 0.022, 4e-3, true, 0.03 * sign);
    row(3, 0.632, 0, 0, true, 0.035 * sign);
  }
  if (ornate) {
    gem(2, 0.77, 0.021, 0.017, 0.016);
    gem(2, 0.904, 0.014, 0.014, 0.012);
    gem(2, 0.939, 0.025, 0.018, 0.024);
  }
  gem(3, 0.953, 0.017, 0.014, 0.047);
  const geometry = new T2.BufferGeometry();
  geometry.setAttribute("position", new T2.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("courtUv", new T2.Float32BufferAttribute(tex, 4));
  geometry.setIndex(idx);
  return geometry;
}
var Swords = class {
  mesh;
  fx;
  basis = new T2.Matrix4();
  count = 0;
  constructor(t, ornate, guardCount = 9) {
    const capacity = ornate ? 26 + guardCount : 430;
    const geometry = shape(ornate);
    this.fx = new T2.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.fx.setUsage(T2.DynamicDrawUsage);
    geometry.setAttribute("courtFx", this.fx);
    const mesh = this.mesh = new T2.InstancedMesh(geometry, steelMaterial(t), capacity);
    mesh.instanceMatrix.setUsage(T2.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = ornate ? 119.1 : 119;
    mesh.name = ornate ? "Court | guards" : "Court | sky ranks";
  }
  add(tip, x, y, z, alpha, power, decay, seed) {
    this.basis.makeBasis(x, y, z).setPosition(tip);
    this.mesh.setMatrixAt(this.count, this.basis);
    this.fx.setXYZW(this.count++, alpha, power, decay, seed);
  }
  upload() {
    this.mesh.visible = this.count > 0;
    this.mesh.count = this.count;
    this.fx.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.count = 0;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
};
async function loadRime() {
  const dir = assetUrl("fx/court/");
  const loader = new PackLoader();
  const [data, ice, bump, polish] = await Promise.all([
    fetch(dir + "Rime.bin").then((res) => {
      if (!res.ok) throw Error("Court Rime mesh " + res.status);
      return res.arrayBuffer();
    }),
    loader.loadAsync(dir + "Ice.png"),
    loader.loadAsync(dir + "Bump.png"),
    loader.loadAsync(dir + "Polish.png")
  ]);
  const [nv, ni] = new Uint32Array(data, 0, 2);
  const vertices = new T2.InterleavedBuffer(new Float32Array(data, 8, nv * 12), 12);
  const geometry = new T2.BufferGeometry();
  geometry.setAttribute("position", new T2.InterleavedBufferAttribute(vertices, 3, 0));
  geometry.setAttribute("normal", new T2.InterleavedBufferAttribute(vertices, 3, 3));
  geometry.setAttribute("tangent", new T2.InterleavedBufferAttribute(vertices, 4, 6));
  geometry.setAttribute("uv", new T2.InterleavedBufferAttribute(vertices, 2, 10));
  geometry.setIndex(new T2.BufferAttribute(new Uint16Array(data, 8 + nv * 48, ni), 1));
  ice.colorSpace = T2.SRGBColorSpace;
  for (const tex of [ice, bump, polish]) {
    tex.wrapS = T2.RepeatWrapping;
    tex.wrapT = T2.RepeatWrapping;
    tex.anisotropy = 4;
  }
  const { mat, arrival } = silverMaterial(ice, bump, polish);
  const mesh = new T2.Mesh(geometry, mat);
  mesh.name = "Court | Rime";
  mesh.renderOrder = 120;
  mesh.visible = false;
  function dispose() {
    geometry.dispose();
    mat.dispose();
    for (const tex of [ice, bump, polish]) tex.dispose();
    mesh.removeFromParent();
  }
  return { mesh, arrival, dispose };
}

// gallery:atmosphere.ts
import * as T3 from "three/webgpu";
import {
  attribute as attribute2,
  cameraFar,
  cameraNear,
  perspectiveDepthToViewZ,
  positionGeometry as positionGeometry2,
  screenCoordinate,
  screenSize,
  screenUV,
  vec4,
  viewportDepthTexture,
  wgslFn as wgslFn2
} from "three/tsl";
var veilFrag = wgslFn2(
  /* wgsl */
  `
fn courtVeil(uv:vec2f, pixel:vec2f, size:vec2f, dep:f32, t:f32) -> vec4f {
  let p=(uv-vec2f(.5))*vec2f(size.x/size.y,1.);
  let distant=smoothstep(2.,17.,dep);
  let rim=smoothstep(.19,1.03,length(p));
  let k=.65+.18*smoothstep(1.,2.,t)-.37*smoothstep(6.4,7.4,t);
  let a=saturate(k*(.37+.58*distant)+.25*rim)*smoothstep(0.,.35,t)*(1.-smoothstep(8.66,9.485,t));
  let q=fract(pixel.xyx*vec3f(.1031,.103,.0973));
  let u=q+vec3f(dot(q,q.yzx+vec3f(33.33)));
  let grain=fract((u.x+u.y)*u.z);
  let tint=vec3f(.004,.011,.037)*(1.08-rim)+vec3f(grain*.001);
  return vec4f(tint*a,a);
}
`
);
var frostWash = wgslFn2(
  /* wgsl */
  `
fn courtWash(p:vec2f, strength:f32, clock:f32) -> vec4f {
  let r=length(p);
  let t= -.9*clock;
  let drift=vec2f(.13,-.21)*t;
  let n=cwGrain(p*4.6+drift)*.66+cwGrain(p*12.5-drift)*.34-.5;
  let phi=atan2(p.y,p.x+.00001);
  let phase=phi*8.+r*.2+t;
  let lobe=.5+.5*cos(phase+n*1.4);
  let d=r*(1.13-.23*lobe)+.04*abs(sin(phase*1.5))-n*.24;
  let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
  let pool=1.-smoothstep(.34,.75,d);
  let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
  let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
  let haze=max(0.,mix(r,d,.27));
  let falloff=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
  let alpha=falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n)*saturate(strength)*.385;
  let c=mix(vec3f(.004,.021,.085),vec3f(.009,.134,.29),saturate(.24+.21*lip+.12*vein+.13*n));
  return vec4f(c*alpha,alpha);
}
fn cwHash(p:vec2f) -> f32 {
  let a=fract(p.xyx*vec3f(.1031,.11369,.13787));
  let b=a+vec3f(dot(a,a.yzx+vec3f(19.19)));
  return fract((b.x+b.y)*b.z);
}
fn cwGrain(p:vec2f) -> f32 {
  let a=floor(p); let f=fract(p); let u=f*f*(vec2f(3.)-2.*f);
  return mix(mix(cwHash(a),cwHash(a+vec2f(1.,0.)),u.x),
             mix(cwHash(a+vec2f(0.,1.)),cwHash(a+vec2f(1.)),u.x),u.y);
}
`
);
function underpaint(h, cue) {
  const backdrop = surface("Night veil");
  const depth = viewportDepthTexture();
  const eyeDepth = perspectiveDepthToViewZ(depth, cameraNear, cameraFar).negate();
  backdrop.vertexNode = vec4(positionGeometry2.xy, 0, 1);
  backdrop.fragmentNode = veilFrag(screenUV, screenCoordinate, screenSize, eyeDepth, cue);
  backdrop.depthTest = false;
  const veil = new T3.Mesh(new T3.PlaneGeometry(2, 2), backdrop);
  veil.name = "Court | night";
  veil.renderOrder = 10;
  veil.layers.set(2);
  veil.frustumCulled = false;
  const shader = surface("Frost wash");
  shader.fragmentNode = frostWash(attribute2("courtUv", "vec4").xy, attribute2("courtFx", "vec4").w, cue);
  const wash = new Batch("Frost wash", 65, 16, shader);
  const x = new T3.Vector3(), y = new T3.Vector3(), p = new T3.Vector3(), dir = new T3.Vector3();
  wash.mesh.layers.set(2);
  h.root.add(veil, wash.mesh);
  const S2 = T3.MathUtils.smoothstep;
  function draw(f, center) {
    const t = cue.value;
    veil.visible = t > 0 && t < 9.485;
    const cast = 0.75 * S2(t, 0.06, 0.54) * (1 - S2(t, 1.94, 2.64));
    const impact = S2(t, 6.48, 6.74);
    const rain = S2(t, 4.56, 5.04) * (1 - S2(t, 7.56, 9.16));
    if (cast >= 5e-3) {
      p.copy(f.hero).setY(center.y + 0.1);
      wash.quad(p, x.set(4.6, 0, 0), y.set(0, 0, -4.6), 0, dir, cast);
    }
    if (rain > 5e-3) {
      const r = 16 * (1.26 + 0.41 * impact);
      p.copy(center);
      p.y += 0.1;
      wash.quad(p, x.set(r, 0, 0), y.set(0, 0, -r), 0, dir, rain * (0.72 + 0.18 * impact));
    }
    if (impact * rain > 5e-3) {
      const cam = f.camera;
      dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
      p.copy(center);
      p.y += 4.1;
      const distance = dir.dot(p) - dir.dot(cam.position);
      if (distance > cam.near) {
        const width = 6.1 * 1.12, height = 10.2 * 0.99;
        const limit = distance * Math.tan(cam.fov * Math.PI / 360);
        const k = Math.min(1, limit * 1.16 / Math.max(width * 0.62, height));
        x.set(width * k, 0, 0).applyQuaternion(cam.quaternion);
        y.set(0, height * k, 0).applyQuaternion(cam.quaternion);
        p.addScaledVector(dir, 0.08 * height * k);
        wash.quad(p, x, y, 0, dir, 0.7 * impact * rain * S2(k, 0.09, 0.48));
      }
    }
    wash.upload();
  }
  function dispose() {
    depth.value.dispose();
    veil.geometry.dispose();
    veil.material.dispose();
    veil.removeFromParent();
    wash.dispose();
  }
  return { draw, dispose, eyeDepth };
}

// gallery:gesture.ts
import { fetchAsset as fetch2 } from "../../src/fx/media.ts";
import * as T4 from "three/webgpu";
async function seal(h) {
  const actor = h.scene?.getObjectByName("Nyx");
  if (!(actor instanceof T4.SkinnedMesh) || actor.geometry.getAttribute("position").count !== 35313) return;
  const response = await fetch2(assetUrl("fx/court/Seal.bin"));
  if (!response.ok) throw Error("Court seal " + response.status);
  const rows = new Float32Array(await response.arrayBuffer());
  const rest = actor.geometry;
  const shape2 = rest.clone();
  const attrs = ["position", "normal", "tangent"].map((name, stream) => {
    const attr = shape2.getAttribute(name);
    attr.setUsage(T4.DynamicDrawUsage);
    return { attr, base: rest.getAttribute(name).array, offset: 3 * stream };
  });
  let last = 0;
  actor.geometry = shape2;
  function draw(t) {
    const weight = 3 * T4.MathUtils.smoothstep(t, 0.24, 0.75) * (1 - T4.MathUtils.smoothstep(t, 6.58, 6.97));
    if (weight === last) return;
    const frame = Math.min(2, Math.floor(weight));
    const u = weight - frame;
    for (const { attr, base, offset: offset2 } of attrs) {
      for (let i = 0; i < rows.length; i += 28) {
        const vertex = rows[i] * attr.itemSize;
        for (let j = 0; j < 3; j++) {
          const k = i + 1 + 9 * frame + offset2 + j;
          const a = frame === 0 ? 0 : rows[k - 9];
          attr.array[vertex + j] = base[vertex + j] + a + (rows[k] - a) * u;
        }
      }
      attr.needsUpdate = true;
    }
    last = weight;
  }
  function dispose() {
    if (actor && actor instanceof T4.SkinnedMesh && actor.geometry === shape2) actor.geometry = rest;
    shape2.dispose();
  }
  return { draw, dispose };
}

// gallery:bed.ts
import * as T5 from "three/webgpu";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { cameraPosition as cameraPosition2, positionView as positionView2, positionWorld as positionWorld2, wgslFn as wgslFn3 } from "three/tsl";
var { abs, sqrt, floor, ceil, fround, min, max, round, sin, cos } = Math;
var side = 43;
var offset = (side - 1) / 2;
var drop = 1.48 / 255;
var stride = side * side;
var strataNoise = (
  /* wgsl */
  `
fn bedHash(p:vec2f) -> f32 {
  let q=17.*fract(vec3f(p,7.3)*.3183099+vec3f(.1));
  return fract(q.x*q.y*q.z*(q.x+q.y+q.z));
}
fn bedNoise(p:vec2f) -> f32 {
  let a=floor(p); let f=fract(p); let u=f*f*(vec2f(3.)-2.*f);
  return mix(mix(bedHash(a),bedHash(a+vec2f(1.,0.)),u.x),
             mix(bedHash(a+vec2f(0.,1.)),bedHash(a+vec2f(1.)),u.x),u.y);
}
`
);
var excavation = wgslFn3(
  /* wgsl */
  `
fn courtBed(p:vec3f,eye:vec3f,viewDepth:f32,sceneDepth:f32) -> vec4f {
  let depth=max(0.,(-p.y-.004)/1.48);
  let flat=viewDepth*eye.y/max(.00001,eye.y-p.y);
  let n=normalize(cross(dpdy(p),dpdx(p)));
  if(eye.y<=.01 || depth<.011 || sceneDepth<flat-.035) { discard; }
  let xz=vec2f(p.x,-p.z);
  let d=depth*1.35;
  let q=vec2f(dot(xz,vec2f(.813,.582)),dot(xz,vec2f(-.582,.813)));
  let strata=bedNoise(q*.83+vec2f(.43,2.13));
  let grit=bedNoise(q*4.23+vec2f(strata*2.4));
  let dust=bedNoise(xz*13.47+vec2f(grit*.53));
  let crack=1.56*(strata-.5)+1.17*(grit-.5)+.67*(dust-.5);
  let lip=(1.-smoothstep(.013,.108,abs(d-.144+.082*crack)))*smoothstep(-.43,.57,crack);
  let ash=vec3f(.009,.012,.022);
  let wall=ash*(.73+.28*crack)*(.66+.34*saturate(1.-d));
  let raw=vec3f(.24,.13,.081)*(.26+.53*grit+.32*dust);
  var soil=wall+vec3f(.067,.018,.009)*lip;
  soil*=.74+.61*saturate(dot(n,normalize(vec3f(-.41,.72,.62))));
  soil*=vec3f(.51)+raw*vec3f(1.95,2.75,4.61);
  soil+=raw*vec3f(.143,.058,.027)*smoothstep(.018,.19,depth)*(.53+.52*strata);
  let a=smoothstep(.011,.091,depth);
  return vec4f(soil*a,a);
}
` + strataNoise
);
function arenaBed(h, eyeDepth) {
  const perlin = new ImprovedNoise();
  const position = new T5.BufferAttribute(new Float32Array(3 * stride), 3);
  position.setUsage(T5.DynamicDrawUsage);
  const geometry = new T5.BufferGeometry();
  geometry.setAttribute("position", position);
  const indices = [];
  for (let z = 0; z < side - 1; z++) {
    for (let x = 0; x < side - 1; x++) {
      const a = z * side + x;
      indices.push(a, a + 1, a + side, a + side, a + 1, a + side + 1);
    }
  }
  geometry.setIndex(indices);
  const mat = surface("Exposed strata", T5.FrontSide, true);
  mat.fragmentNode = excavation(positionWorld2, cameraPosition2, positionView2.z.negate(), eyeDepth);
  mat.depthFunc = T5.AlwaysDepth;
  const mesh = new T5.Mesh(geometry, mat);
  mesh.name = "Court | scored bed";
  mesh.renderOrder = 55;
  mesh.layers.set(2);
  mesh.frustumCulled = false;
  mesh.visible = false;
  h.root.add(mesh);
  const snapshots = new Uint8Array(stride * 14);
  let startX = 0, startZ = 0;
  let current = 0;
  let targetX = NaN, targetZ = NaN;
  function add(slot, cx, cz, radius, force) {
    const r = radius * 0.87;
    const power = 0.128 + 0.022 * force + 0.015 * r;
    const base = slot * stride;
    snapshots.copyWithin(base, base - stride, base);
    for (let z = floor(cz - r * 1.19); z <= ceil(cz + r * 1.19); z++) {
      for (let x = floor(cx - r * 1.19); x <= ceil(cx + r * 1.19); x++) {
        const f = sqrt((x - cx) ** 2 + (z - cz) ** 2) / r;
        const n = perlin.noise(fround((x + 768) * 0.38), fround((z + 768) * 0.38), 0);
        const chip = (n + 0.69) / 1.483 - 0.5;
        const u = max(0, min(1, (1.02 - f + chip * 0.31) * 1.82));
        const shape2 = power * u * u * (3 - 2 * u) * (1 - 0.21 * f + 0.21 * chip);
        const i = base + (z - startZ) * side + (x - startX);
        snapshots[i] = max(snapshots[i], round(shape2 * 255));
      }
    }
  }
  function bake(center, front, right) {
    targetX = center.x;
    targetZ = -center.z;
    startX = floor(targetX) - offset;
    startZ = floor(targetZ) - offset;
    for (let i = 0; i < 12; i++) {
      const r = 16 * 0.84 * sqrt((i + 0.45) / 12), a = i * 2.39996;
      const x = targetX + (cos(a) * right.x + sin(a) * front.x) * r;
      const z = targetZ - (cos(a) * right.z + sin(a) * front.z) * r;
      add(i + 1, x, z, 3.4, 5);
    }
    add(13, targetX, targetZ, 16, 15);
    current = -1;
  }
  function draw(t, center, front, right) {
    if (t < 5) {
      current = 0;
      mesh.visible = false;
      return;
    }
    if (!(abs(targetX - center.x) < 1e-5 && abs(targetZ + center.z) < 1e-5)) bake(center, front, right);
    const at = 5 + floor((t - 5 + 1e-4) * 6) / 6;
    const slot = at >= 6.55 ? 13 : min(12, 1 + floor((at - 4.99) / 0.101));
    if (current === slot) return;
    current = slot;
    for (let z = 0; z < side; z++) {
      for (let x = 0; x < side; x++) {
        const i = z * side + x;
        position.setXYZ(i, startX + x, -snapshots[slot * stride + i] * drop - 4e-3, -startZ - z);
      }
    }
    position.needsUpdate = true;
    mesh.visible = true;
  }
  function height(x, z, visual = false) {
    if (current <= 0) return 0;
    const ix = floor(x), iz = floor(-z);
    if (ix < startX || ix >= startX + side - 1 || iz < startZ || iz >= startZ + side - 1) return 0;
    const i = current * stride + (iz - startZ) * side + (ix - startX);
    const u = x - ix, v = -z - iz;
    const px = snapshots;
    const d = u + v <= 1 ? px[i] * (1 - u - v) + px[i + 1] * u + px[i + side] * v : px[i + side + 1] * (u + v - 1) + px[i + 1] * (1 - v) + px[i + side] * (1 - u);
    return -d * drop - (visual ? 0 : 4e-3);
  }
  function dispose() {
    mesh.removeFromParent();
    geometry.dispose();
    mat.dispose();
  }
  return { draw, height, dispose };
}

// gallery:impacts.ts
import { PackLoader as PackLoader3 } from "../../src/fx/media.ts";
import * as T7 from "three/webgpu";
import { attribute as attribute3, texture as texture2, vec2, vec3, wgslFn as wgslFn5 } from "three/tsl";

// gallery:optics.ts
import * as T6 from "three/webgpu";
import {
  positionGeometry as positionGeometry3,
  sampler,
  screenCoordinate as screenCoordinate2,
  screenUV as screenUV2,
  uniform as uniform2,
  vec4 as vec42,
  viewportTexture,
  wgslFn as wgslFn4
} from "three/tsl";
var imagePass = wgslFn4(
  /* wgsl */
  `
fn courtLens(img:texture_2d<f32>, filt:sampler, uv:vec2f, frag:vec2f, depth:f32,
             info:vec4f, fieldA:vec4f, shapeA:vec4f, fieldB:vec4f, shapeB:vec4f,
             ripple:vec4f, blur:vec4f, actor:vec4f) -> vec4f {
  let aspect=vec2f(info.x,1.);
  let p=uv*aspect;
  var tap=uv;
  if(ripple.w>0.){
    let d=(uv-ripple.xy)*aspect;
    let r=length(d)+1e-5;
    let x=(r-ripple.z)/max(info.y,1e-4);
    tap-=d/r/aspect*(x*exp(-x*x)*2.33*ripple.w);
  }
  var offset=courtPressure(p,depth,fieldA,shapeA)+courtPressure(p,depth,fieldB,shapeB);
  if(ripple.w>.004 && ripple.z>.02){
    let delta=p-aspect*ripple.xy;
    let dist=length(delta);
    let ratio=dist/ripple.z;
    if(ratio<1.1 && ratio>.21){
      let n=delta/max(.0001,dist);
      let phase=17.*info.z;
      let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
      let edge=(ratio-.78+.057*curl)*6.;
      let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
      offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
    }
  }
  let edgeDist=min(uv,vec2f(1.)-uv)*aspect;
  var gain=smoothstep(.001,.036,min(edgeDist.x,edgeDist.y));
  if(actor.w>0.){
    let scale=vec2f(1.,.49)/max(.005,actor.z);
    let nearActor=(p-actor.xy)*scale;
    gain*=smoothstep(.61,1.26,min(length(nearActor),length(nearActor+offset*scale)));
  }
  tap+=(offset/aspect)*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
  if(blur.z<.00001) { return vec4f(textureSampleLevel(img,filt,tap,0.).rgb,1.); }
  let axis=tap-blur.xy;
  let strength=blur.z*saturate(length(axis)/.4);
  let noise=fract(52.9829189*fract(dot(frag,vec2f(.06711056,.00583715))));
  let first=tap+axis*strength*(-.2+noise*.1);
  let second=first+axis*(strength*.12);
  let fringe=(tap-vec2f(.5))*strength*.05;
  var c=vec3f(0.);
  for(var i=0u;i<3u;i++) {
    let d=fringe*f32(i);
    c[i]=.25*textureSampleLevel(img,filt,first+d,0.)[i]+.75*textureSampleLevel(img,filt,second+d,0.)[i];
  }
  return vec4f(c,1.);
}
fn courtPressure(p:vec2f, depth:f32, field:vec4f, shape:vec4f) -> vec2f {
  if(field.w<.000001) { return vec2f(0.); }
  let v=(p-field.xy)/max(.002,field.z);
  let rr=dot(v,v);
  if(rr>=1.) { return vec2f(0.); }
  let exposed=smoothstep(shape.x-.54,shape.x+.23,depth);
  let radial=sqrt(max(1.e-7,rr));
  let n=v/radial;
  let clock=shape.y;
  let swirl=sin(6.4*v.x+3.6*v.y+clock*1.3)*cos(5.8*v.y-2.2*v.x+clock*.87);
  let wave=radial-shape.z+.082*swirl;
  let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*(wave-.225)*(wave-.225));
  let heat=sin(17.*v.y+clock*1.84+swirl*2.)*.38+.62*swirl;
  let gate=smoothstep(.083,shape.z*.71,radial)*(1.-smoothstep(.78,1.,radial));
  return (n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*field.w;
}
`
);
function optics(h, cue, depth) {
  const framebuffer = viewportTexture();
  framebuffer.value.minFilter = T6.LinearFilter;
  framebuffer.value.magFilter = T6.LinearFilter;
  const material = surface("Air wake");
  const fields = [uniform2(new T6.Vector4()), uniform2(new T6.Vector4())];
  const shapes = [uniform2(new T6.Vector4()), uniform2(new T6.Vector4())];
  const info = uniform2(new T6.Vector4());
  const ripple = uniform2(new T6.Vector4());
  const blur = uniform2(new T6.Vector4());
  const actor = uniform2(new T6.Vector4());
  material.vertexNode = vec42(positionGeometry3.xy, 0, 1);
  material.fragmentNode = imagePass(
    framebuffer,
    sampler(framebuffer),
    screenUV2,
    screenCoordinate2,
    depth,
    info,
    fields[0],
    shapes[0],
    fields[1],
    shapes[1],
    ripple,
    blur,
    actor
  );
  material.depthTest = false;
  const screen = new T6.Mesh(new T6.PlaneGeometry(2, 2), material);
  screen.name = "Court | impact refraction";
  screen.frustumCulled = false;
  screen.renderOrder = 926;
  screen.layers.set(2);
  screen.visible = false;
  h.root.add(screen);
  const local = new T6.Vector3();
  const inverse = new T6.Quaternion();
  let count = 0, focal = 0, aspect = 1;
  const eye = new T6.Vector3();
  function begin(f) {
    count = 0;
    for (const field of fields) field.value.set(0, 0, 0, 0);
    screen.visible = false;
    const camera = f.camera;
    inverse.copy(camera.quaternion).invert();
    eye.copy(camera.position);
    aspect = camera.aspect;
    focal = 0.5 / Math.tan(camera.fov * Math.PI / 360);
  }
  function project(pos, height = 0) {
    local.subVectors(pos, eye);
    local.y += height;
    local.applyQuaternion(inverse);
    const dist = -local.z;
    const factor = focal / Math.max(1e-5, dist);
    local.set(0.5 * aspect + local.x * factor, 0.5 - local.y * factor, dist);
    return local;
  }
  function add(pos, r, age, serial) {
    const phase = Math.min(1, age / 0.65 * 1.16);
    const power = 7.4 * (1 - phase * phase);
    if (power < 0.08 || count === fields.length) return;
    const span = (0.23 + phase * (2 - phase)) * r * 1.58;
    const { x, y, z } = project(pos);
    if (z < 0.65) return;
    const radius = Math.min(0.38, span * focal / z);
    if (radius < 4e-3 || x < -radius || x > aspect + radius || y < -radius || y > 1 + radius) return;
    const strength = Math.min(0.024, 1.96 * power / 1080, 0.29 * radius) * T6.MathUtils.inverseLerp(0.65, 2.3, Math.min(z, 2.3));
    fields[count].value.set(x, y, radius, strength);
    shapes[count].value.set(z - span * 0.72, age * 22 + serial * 17, 0.48 + 0.18 * phase, 0);
    count++;
  }
  function finish(f, center) {
    const age = cue.value - 6.55 + 1 / 60;
    blur.value.set(0, 0, 0, 0);
    ripple.value.set(0, 0, 0, 0);
    let width = 0.05;
    if (age >= 1 / 60 && age < 0.45) {
      const { x, y, z } = project(center);
      if (z > 0.3) {
        const rr = Math.min(1.6, 19.2 * focal / z);
        const power = f.marks.scRipple4?.x ?? 0.05 * (1 - age / 0.45) ** 2;
        ripple.value.set(x / aspect, y, rr * (1 - power / 0.05), power);
        width = Math.max(rr * 0.16, 0.012);
      }
      if (age < 0.29) {
        const p2 = project(center, 1.5);
        if (p2.z > 0.3) blur.value.set(p2.x / aspect, p2.y, f.marks.scBlur?.x ?? 0.29 * (1 - age / 0.29) ** 2, 0);
      }
    }
    const p = project(f.hero, 0.74);
    if (p.z > 0.25) actor.value.set(p.x, p.y, Math.min(0.226, 0.57 * focal / p.z), p.z);
    else actor.value.set(0, 0, 0, 0);
    info.value.set(aspect, width, f.marks.game?.x ?? cue.value, 0);
    screen.visible = count > 0 || ripple.value.w > 1e-5 || blur.value.z > 1e-5;
  }
  function dispose() {
    framebuffer.value.dispose();
    material.dispose();
    screen.geometry.dispose();
    screen.removeFromParent();
  }
  return { begin, add, finish, dispose };
}

// gallery:impacts.ts
var { min: min2, exp, cos: cos2, sin: sin2, sqrt: sqrt2, imul } = Math;
var strikeFront = wgslFn5(
  /* wgsl */
  `
fn courtStrike(data:vec4f, fx:vec4f) -> vec4f {
  let p=data.xy; let r=dot(p,p); let k=data.z;
  var v=0.;
  if(k<.5) {
    v=(exp2(-r*9.)+exp2(-r*69.)*3.4)*saturate(1.-r);
  }else if(k<2.5) {
    let d=abs(p.y)+abs(p.x);
    v=saturate(1.-d)*(.36+step(p.y,.0)*.64);
  }else{
    v=saturate(1.-abs(p.y)*2.3)*(.31+.69*exp2(-p.y*p.y*48.));
  }
  return vec4f(fx.rgb*v*fx.w,0.);
}
`
);
var crater = wgslFn5(
  /* wgsl */
  `
fn courtCrater(uv:vec2f, data:vec3f, age:f32, seed:f32, clock:f32) -> vec4f {
  let a=saturate(age/7.);
  let n=data.y; let n2=data.z;
  let r=length(uv-vec2f(.5))*2.;
  let depth=data.x*smoothstep(0.,.2,age/.09*1.2-r);
  let flash=exp(-age*9.);
  let shrink=smoothstep(.3,.95,a);
  let th=mix(.2,.3,saturate(age/.25))+shrink*.56;
  let e=smoothstep(th,th+.10,depth+(n-.5)*(.10+.5*shrink))*(1.-smoothstep(.86,.97,a));
  let core=smoothstep(th+.16,th+.34,depth)*.85*mix(1.,.35,shrink);
  let breathe=1.-.3*(.5+.5*sin(clock*(7.+seed*5.)+seed*40.+n2*9.))*saturate(age*3.);
  let tint=vec3f(.39,.66,.93);
  let energy=mix(tint,vec3f(1.15),core);
  var light=energy*e*(3.2*1.46*mix(1.,.6,shrink)+5.*flash)*breathe;
  let warm=depth*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*3.;
  light+=tint*warm*.5*(1.+3.*flash);
  let bloom=saturate(1.-r);
  light+=tint*bloom*bloom*flash*.9;
  let gone=smoothstep(.8,1.,a)*1.05;
  let eat=n*.72+depth*.28;
  let left=smoothstep(gone-.06,gone+.02,eat)*step(1e-4,1.05-gone);
  let dark=smoothstep(.03,.22,depth+(n2-.5)*.10)*.86*left;
  let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.3,depth);
  light+=tint*ember*.7*(1.-smoothstep(.9,1.,a));
  return vec4f(vec3f(.000929,.000929,.001238)*dark+light*left,dark);
}
`
);
function hash(k) {
  const n = imul(k, 747796405) + 2891336453 >>> 0;
  return (imul(n ^ n >>> 16, 2246822519) & 65535) / 65536;
}
async function impacts(h, cue, eyeDepth, height) {
  const lens = optics(h, cue, eyeDepth);
  const mat = surface("Strike front");
  mat.fragmentNode = strikeFront(attribute3("courtUv", "vec4"), attribute3("courtFx", "vec4"));
  const sparks = new Batch("Strike front", 107, 4096, mat);
  const scarMat = surface("Scar");
  scarMat.polygonOffset = true;
  scarMat.polygonOffsetUnits = -1;
  scarMat.polygonOffsetFactor = -1;
  const scarTex = await new PackLoader3().loadAsync(assetUrl("fx/court/Scar.png"));
  scarTex.minFilter = T7.LinearMipmapLinearFilter;
  scarTex.anisotropy = 8;
  scarTex.wrapS = T7.RepeatWrapping;
  scarTex.wrapT = T7.RepeatWrapping;
  const uv3 = attribute3("courtUv", "vec4").xy.mul(0.5).add(0.5);
  const seed = attribute3("courtUv", "vec4").w;
  const nuv = uv3.mul(1.7).add(vec2(3.71, 1.93).mul(seed));
  const data = texture2(scarTex, uv3).g;
  const n = texture2(scarTex, nuv).a;
  const n2 = texture2(scarTex, nuv.mul(2.3).add(0.37)).a;
  scarMat.fragmentNode = crater(uv3, vec3(data, n, n2), cue.sub(6.55), seed, cue);
  const scar = new Batch("Crater", 70, 300, scarMat);
  sparks.mesh.layers.set(2);
  scar.mesh.layers.set(2);
  h.root.add(sparks.mesh, scar.mesh);
  const tint = new T7.Vector3(0.31, 0.76, 1);
  const white2 = new T7.Vector3(1, 1, 1);
  const p = new T7.Vector3(), view = new T7.Vector3(), right = new T7.Vector3(), up2 = new T7.Vector3();
  const origin = new T7.Vector3(), ray = new T7.Vector3(), perp = new T7.Vector3(), end = new T7.Vector3();
  const x = new T7.Vector3(), y = new T7.Vector3(), mid = new T7.Vector3(), axis = new T7.Vector3();
  const fire = new T7.Vector3(), q = new T7.Vector3(), camDir = new T7.Vector3();
  function line(a, b, width, style, strength) {
    x.subVectors(b, a).multiplyScalar(0.5);
    y.crossVectors(x, view).normalize().multiplyScalar(width);
    mid.copy(a).add(x);
    sparks.quad(mid, x, y, style, tint, strength);
  }
  function hit(f, pos, r, age, serial) {
    if (age < 0 || age >= 0.65) return;
    const cam = f.camera;
    view.subVectors(cam.position, pos);
    const dist = view.length();
    if (dist < 0.68 || view.dot(camDir) > r) return;
    lens.add(pos, r, age, serial);
    view.normalize();
    up2.set(0, 1, 0).applyQuaternion(cam.quaternion);
    right.crossVectors(view, up2).normalize();
    up2.crossVectors(right, view);
    const u = age / 0.65, fade = 1 - u, flash = exp(-u * 8.4);
    const size = min2(r * 0.56, 3.2) * (0.51 + 0.49 * flash);
    origin.copy(pos).addScaledVector(view, min2(0.23, dist * 0.016));
    fire.copy(tint).lerp(white2, 0.56);
    sparks.quad(
      origin,
      x.copy(right).multiplyScalar(size),
      y.copy(up2).multiplyScalar(size),
      0,
      fire,
      flash * fade * 3.7
    );
    for (let j = 0; j < 14; j++) {
      const id = serial * 17 + j * 37;
      const h2 = hash(id), g = hash(id + 1), b = hash(id + 2);
      const a = j * 2.4 + g * 0.71;
      ray.set(cos2(a), 0, -sin2(a));
      perp.set(ray.z, 0, -ray.x);
      const strength = (1.1 + g * 5.3) * fade * fade;
      q.copy(pos);
      q.y += 0.14;
      for (let l = 1; l <= 5; l++) {
        end.copy(pos).addScaledVector(ray, r * (0.32 + 0.68 * h2) * l * 0.19);
        end.addScaledVector(perp, (hash(id + l) - 0.5) * r * 0.17);
        end.y = height(end.x, end.z) + 0.12;
        line(q, end, 0.068, 4, strength);
        q.copy(end);
      }
      axis.copy(ray).setY(g * 1.3).normalize();
      const extent = r * (0.26 + 0.83 * b);
      q.copy(origin).addScaledVector(axis, extent * u * (1.68 - 0.68 * u));
      q.y -= u * u * 0.41;
      end.copy(q).addScaledVector(axis, extent * 0.26 * (1 - 0.72 * u));
      line(q, end, 0.142, 2, strength * 1.15);
    }
  }
  function draw(f, center, front, side2) {
    const t = cue.value;
    lens.begin(f);
    camDir.set(0, 0, -1).applyQuaternion(f.camera.quaternion);
    for (let i = 0; i < 12; i += 3) {
      const a = i * 2.39996;
      const r = 16 * sqrt2((i + 0.45) / 12) * 0.84;
      p.copy(center).addScaledVector(side2, cos2(a) * r).addScaledVector(front, sin2(a) * r);
      hit(f, p, 2.9, t - Math.ceil((4.99 + i * 0.101) * 60) / 60, 1 + i / 3);
    }
    hit(f, center, 16, t - 6.55, 5);
    if (t >= 6.55 && t < 13.55) {
      const angle = 2.725, r = 16 * 0.54;
      p.copy(center);
      p.y = 0.03;
      x.set(cos2(angle) * r, 0, sin2(angle) * r);
      y.set(sin2(angle) * r, 0, -cos2(angle) * r);
      for (let j = 0; j <= 16; j++) {
        for (let i = 0; i <= 16; i++) {
          const u = i / 8 - 1, v = j / 8 - 1;
          const xx = p.x + u * x.x + v * y.x, zz = p.z + u * x.z + v * y.z;
          const n3 = scar.count;
          scar.vertex(xx, height(xx, zz, true) + 0.03, zz, u, v, 0, 0.473, tint, 1);
          if (i > 0 && j > 0) scar.face(n3 - 18, n3 - 17, n3, n3 - 1);
        }
      }
    }
    lens.finish(f, center);
    scar.upload();
    sparks.upload();
  }
  function dispose() {
    lens.dispose();
    scarTex.dispose();
    scar.dispose();
    sparks.dispose();
  }
  return { draw, dispose };
}

// gallery:quarry.ts
import { PackLoader as PackLoader4 } from "../../src/fx/media.ts";
import * as T8 from "three/webgpu";
import { attribute as attribute4, normalWorld as normalWorld2, positionView as positionView3, texture as texture3, uniform as uniform3, uv as uv2, vec2 as vec22, wgslFn as wgslFn6 } from "three/tsl";
var V3 = T8.Vector3;
var { PI, cos: cos3, sin: sin3, sqrt: sqrt3, min: min3, max: max2, exp: exp2 } = Math;
var clamp = (x) => max2(0, min3(1, x));
var Y = new V3(0, 1, 0);
var contacts = [
  [299, 19.992, 4.49, -13.525, -0.83, 0.117, -0.546, 17.995],
  // Monolith 215
  [305, 15.514, 0.372, -18.97, 0.92, -0.115, -0.374, 5.393],
  [311, 13.625, 0.246, -14.241, 0.134, -0.08, 0.988, 3.778],
  [323, 12.439, -0.5, -23.812, -0.136, 0.159, 0.978, 17.113],
  // Stump 114
  [323, 11.306, -0.189, -20.631, 0.956, 0.256, -0.145, 4.932],
  [341, 9.242, 0.9, -14.933, -0.535, -0.383, 0.753, 7.602],
  [347, 27.878, 1.023, -9.931, 0.22, -0.975, 3e-3, 17.127],
  // loose stone
  [353, 15.376, 1.728, -27.076, -0.382, -0.917, 0.112, 17.703],
  [392, 15.397, 0.759, -17.301, 0.825, -0.252, 0.507, 5.918],
  [392, 21.733, 0.758, -14.707, -0.944, -0.245, -0.222, 17.144],
  [392, 14.695, 0.518, -15.115, 0.979, -0.176, -0.107, 3.794]
];
var dustShader = wgslFn6(
  /* wgsl */
  `
fn courtQuarry(tc:vec4f,fx:vec4f,z:f32,scene:f32,smoke:f32,noise:f32)->vec4f {
  let q=tc.xy;
  let age=tc.w;
  let soft=max(0.,scene-z);
  if(tc.z<.5) {
    let p=q*2.79+vec2f(fx.r)+vec2f(.21,-.39)*age;
    let n=bedNoise(p);
    let k=vec2f(p.x*.81-p.y*.59,p.x*.59+p.y*.81);
    let m=bedNoise(k*2.18+vec2f(n+age*.73));
    let h=bedNoise(p*5.1+vec2f(m-.37*age));
    let field=.53*n+.32*m+.15*h;
    let shape=saturate(1.-dot(q,q));
    var a=smoothstep(.01,.29,shape)*smoothstep(.01,.11,age)*(1.-smoothstep(.21,.98,age));
    a*=smoothstep(.16,.76,field+shape*.41-.22*age)*shape;
    a*=saturate(soft*1.45)*smoothstep(.65,3.1,z)*.57;
    let c=vec3f(.174,.187,.204)*(.52+.67*field+.31*q.y);
    return vec4f(c*a,a);
  }
  if(tc.z<1.5) {
    // FX_Break_Stone / M_FX_World_Dust. Particle alpha drives erosion.
    let amount=1.-fx.w;
    let threshold=mix(-.3,1.3,amount);
    let keep=smoothstep(threshold-.3,threshold+.3,noise);
    let c=mix(vec3f(.05,.055,.065),vec3f(.22,.24,.27),smoothstep(0.,1.,smoke));
    let alpha=saturate(smoke*1.2)*saturate(soft/1.2)*keep;
    return vec4f(c*alpha,alpha);
  }
  var a=exp2(-dot(q,q)*7.7);
  if(tc.z>2.5){a=exp2(-7.*q.x*q.x-3.*q.y*q.y)*saturate(1.-abs(q.y));}
  return vec4f(fx.rgb*fx.w*a,0.);
}
` + strataNoise
);
var shardShader = wgslFn6(
  /* wgsl */
  `
fn courtChip(n:vec3f,coord:vec2f,grain:vec4f,fade:f32)->vec4f{
  let a=.64*grain.a+.36*bedNoise(coord*8.);
  if(a+.15<fade*1.31){discard;}
  let l=.23+.81*saturate(dot(n,vec3f(.58,.69,-.43)))+.11*n.y;
  return vec4f(vec3f(.12,.14,.17)*l*(.39+.94*grain.b+.17*a),1.);
}
` + strataNoise
);
function stone(grain) {
  const ring = [
    [-0.61, 0.04, -0.17],
    [-0.21, -0.035, -0.51],
    [0.46, -0.08, -0.32],
    [0.53, 0.01, 0.24],
    [-0.15, 0.12, 0.47]
  ];
  const verts = [], coords = [];
  for (let j = 0; j < 5; j++) {
    for (const tip of [
      [-0.18, 0.38, 0.02],
      [0.18, -0.27, 0.05]
    ]) {
      const [a, b, c] = [ring[j], ring[(j + 1) % 5], tip].map((p) => new V3(p[0], p[1], -p[2]));
      const front = new V3().crossVectors(b.clone().sub(a), c.clone().sub(a)).dot(a) > 0;
      for (const p of front ? [a, b, c] : [a, c, b]) {
        verts.push(p.x, p.y, p.z);
        coords.push(p.x - 0.527 * p.z, p.y - 0.33 * p.z);
      }
    }
  }
  const geo = new T8.BufferGeometry();
  const fade = new T8.InstancedBufferAttribute(new Float32Array(80), 1);
  fade.setUsage(T8.DynamicDrawUsage);
  geo.setAttribute("position", new T8.Float32BufferAttribute(verts, 3));
  geo.setAttribute("uv", new T8.Float32BufferAttribute(coords, 2));
  geo.setAttribute("chipFade", fade);
  geo.computeVertexNormals();
  const mat = surface("Talus chips", T8.FrontSide, true);
  mat.transparent = false;
  mat.blending = T8.NoBlending;
  mat.fragmentNode = shardShader(normalWorld2, uv2(), texture3(grain, uv2()), attribute4("chipFade", "float"));
  const mesh = new T8.InstancedMesh(geo, mat, 80);
  mesh.name = mat.name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T8.DynamicDrawUsage);
  mesh.visible = false;
  return {
    mesh,
    fade,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      geo.dispose();
      mat.dispose();
    }
  };
}
function emit(h) {
  const dust = [], chips = [];
  const start = h.at(5), center = start.marks.Target ?? start.aim;
  const front = center.clone().sub(start.hero).setY(0).normalize();
  const side2 = front.clone().cross(Y);
  const pulses = Array.from({ length: 13 }, (_, i) => {
    const a = i * 2.39996, r = i === 12 ? 0 : 16 * 0.84 * sqrt3((i + 0.45) / 12);
    const origin = center.clone().addScaledVector(side2, r * cos3(a)).addScaledVector(front, r * sin3(a));
    return { origin, at: i === 12 ? 392 : Math.ceil((4.99 + i * 0.101) * 60) - 1, r: i === 12 ? 16 : 3.4 };
  });
  let state = 5496234;
  const rand = () => {
    state = Math.imul(state, 1664525) + 1013904223 >>> 0;
    return state / 4294967296;
  };
  const range = (a, b) => a + (b - a) * rand();
  function sphere() {
    const x = new V3();
    do {
      x.set(range(-1, 1), range(-1, 1), range(-1, 1));
    } while (x.lengthSq() > 1);
    return x;
  }
  const kick = new V3();
  let lastBurst = -1;
  for (const [tick, x, y, z, nx, ny, nz, size] of contacts) {
    const born = tick / 60, origin = new V3(x, y, z), n = new V3(nx, ny, nz).normalize();
    const r = sqrt3(max2(0.65, min3(6, size * 0.21)));
    const active = chips.filter((c) => c.fade + 0.82 > born).length;
    for (let j = 0; j < min3(10, 80 - active); j++) {
      const v = sphere(), s = r * range(0.075, 0.29) * (j < 2 ? 1.42 : 1);
      const p = origin.clone().addScaledVector(n, 0.32 + s).addScaledVector(v, r * 0.45);
      const velocity = v.multiplyScalar(1.15).addScaledVector(n, 0.88).addScaledVector(Y, 0.45).normalize().multiplyScalar(range(2.2, 6.8)).addScaledVector(Y, range(1.1, 3.4));
      const scale2 = new V3(s, s * range(0.42, 1.1), s * range(0.48, 1.08));
      const axis = sphere();
      const q = new T8.Quaternion().setFromAxisAngle(sphere().normalize(), 2 * PI * rand());
      const path = new Float32Array(260 * 3);
      let fade = born + 3.65, stop = 4.3;
      for (let t = 0; t < 260; t++) {
        const age = t / 60;
        if (t > 6) {
          for (const pulse of pulses)
            if (tick + t === pulse.at) {
              kick.subVectors(p, pulse.origin);
              if (kick.lengthSq() < (pulse.r + 0.25) ** 2) {
                const huge = pulse.r > 10;
                kick.normalize().addScaledVector(Y, huge ? 1.54 : -0.46).normalize();
                velocity.addScaledVector(kick, huge ? 6.3 : 2.1);
              }
            }
        }
        if (p.y < s * 0.25 && velocity.y <= 0) {
          p.y = s * 0.25;
          velocity.x *= 0.69;
          velocity.z *= 0.69;
          velocity.y = velocity.y < -0.55 ? -0.24 * velocity.y : 0;
          stop = min3(stop, age + 0.11);
          fade = min3(fade, born + max2(0.75, age + 0.48));
        }
        p.toArray(path, t * 3);
        velocity.y -= 9.81 / 60;
        p.addScaledVector(velocity, 1 / 60);
      }
      chips.push({ born, scale: scale2, axis, q, fade, path, stop });
    }
    for (let i = 0; i < 7; i++) {
      const s = sphere();
      s.y *= 0.56;
      const at = origin.clone().addScaledVector(n, 0.42).addScaledVector(s, 0.52 * r);
      const v = s.multiplyScalar(1.6).addScaledVector(n, 0.61).addScaledVector(Y, 0.49).multiplyScalar(r);
      dust.push({
        at,
        v,
        born: born + i * 0.019,
        kind: 0,
        life: range(1.07, 2.3),
        radius: r * range(0.85, 1.82),
        seed: rand() * 27,
        spin: 0
      });
    }
    if (born - lastBurst < 0.05) continue;
    lastBurst = born;
    const loose = tick >= 347, scale = loose ? min3(2.6, size * 0.3) : min3(5, max2(0.8, size * 0.22));
    const dir = loose ? n : new V3(0, -1, 0);
    const cone = (deg) => sphere().multiplyScalar(sin3(deg * PI / 180)).add(dir).normalize();
    for (let j = 0; j < (loose ? 3 : 14); j++) {
      const round2 = j >= 9;
      const ray = round2 ? sphere().normalize() : cone(loose ? 40 : 38);
      const at = origin.clone().addScaledVector(sphere(), scale * (round2 ? 0.6 : loose ? 0.3 : 0.5));
      const v = ray.multiplyScalar(loose ? range(0.6, 2.2) : round2 ? range(0.5, 2.5) : range(1.5, 6));
      const life = loose ? range(0.6, 1) : round2 ? range(0.8, 1.4) : range(1.1, 2);
      const radius = 0.5 * scale * (loose ? range(0.7, 1.3) : round2 ? range(1.2, 2.2) : range(1.6, 3.2));
      dust.push({
        at,
        v,
        kind: loose ? 3 : round2 ? 2 : 1,
        born,
        life,
        radius,
        seed: rand() * PI * 2,
        spin: range(-0.35, 0.35)
      });
    }
    dust.push({
      at: origin,
      v: n,
      kind: 4,
      born,
      life: loose ? 0.12 : 0.14,
      radius: scale * (loose ? 0.85 : 1.2),
      seed: 0,
      spin: 0
    });
    for (let j = 0; j < (loose ? 11 : 12); j++) {
      const v = cone(loose ? 50 : 45).multiplyScalar(loose ? range(5, 14) : range(6, 16));
      dust.push({
        at: origin,
        v,
        kind: 5,
        born,
        life: loose ? range(0.18, 0.45) : range(0.2, 0.5),
        radius: scale * range(0.02, 0.045),
        seed: 0,
        spin: 0
      });
    }
  }
  return { chips, dust: dust.reverse() };
}
async function quarry(h, depth) {
  const { chips, dust } = emit(h);
  const maps = await Promise.all(
    ["RiftGrain", "Smoke", "NoiseCloud"].map(
      (file) => new PackLoader4().loadAsync(assetUrl("fx/court/") + file + ".png")
    )
  );
  for (const map of maps) map.wrapS = map.wrapT = T8.RepeatWrapping;
  const solid = stone(maps[0]);
  const clock2 = uniform3(0);
  const mat = surface("Talus dust");
  const data = attribute4("courtUv", "vec4"), fx = attribute4("courtFx", "vec4");
  const coord = data.xy.mul(0.25).add(0.25).add(fx.yz);
  const drift = coord.mul(1.2).add(vec22(0.04, 0.08).mul(clock2));
  mat.fragmentNode = dustShader(
    data,
    fx,
    positionView3.z.negate(),
    depth,
    texture3(maps[1], coord).r,
    texture3(maps[2], drift).r
  );
  const clouds = new Batch("Spall", 90, 4 * dust.length, mat);
  clouds.mesh.layers.set(2);
  h.root.add(solid.mesh, clouds.mesh);
  const pos = new V3(), u = new V3(), v = new V3(), axis = new V3(), camX = new V3(), camY = new V3(), view = new V3(), color = new V3();
  const turn = new T8.Quaternion(), matrix = new T8.Matrix4();
  function draw(f) {
    const now = f.t;
    clock2.value = f.marks.game?.x ?? now;
    let k = 0;
    const { mesh, fade } = solid;
    for (const chip of chips) {
      const age = now - chip.born;
      if (age < 0 || age > 4.3) continue;
      const decay = max2((now - chip.fade) / 0.82, (age - 3.65) / 0.65);
      if (decay >= 1) continue;
      const i = Math.floor(age * 60);
      pos.fromArray(chip.path, 3 * i).lerp(u.fromArray(chip.path, 3 * (i + 1)), age * 60 - i);
      turn.setFromAxisAngle(axis.copy(chip.axis).normalize(), chip.axis.length() * 8 * min3(chip.stop, age)).multiply(chip.q);
      mesh.setMatrixAt(k, matrix.compose(pos, turn, chip.scale));
      fade.setX(k++, max2(0, decay));
    }
    mesh.visible = k > 0;
    mesh.count = k;
    if (k) {
      mesh.instanceMatrix.needsUpdate = true;
      fade.needsUpdate = true;
    }
    camX.set(1, 0, 0).applyQuaternion(f.camera.quaternion);
    camY.set(0, 1, 0).applyQuaternion(f.camera.quaternion);
    view.set(0, 0, 1).applyQuaternion(f.camera.quaternion);
    for (const puff of dust) {
      const age = now - puff.born, t = age / puff.life;
      if (t < 0 || t >= 1) continue;
      const { at, kind, radius, seed, spin } = puff;
      if (kind === 0) {
        pos.copy(at).addScaledVector(puff.v, 1 - exp2(-3 * t));
        pos.x += age * 1.1;
        pos.y += age * 0.59;
        pos.z -= age * 0.23;
        const r = radius * (0.27 + 0.86 * sqrt3(t));
        clouds.quad(
          pos,
          u.copy(camX).multiplyScalar(r),
          v.copy(camY).multiplyScalar(0.86 * r),
          0,
          color.set(seed, 0, 0),
          1,
          t
        );
      } else if (kind < 4) {
        const drag = kind === 1 ? 2.2 : kind === 2 ? 1.5 : 2;
        pos.copy(at).addScaledVector(puff.v, (1 - exp2(-age * drag)) / drag);
        const angle = seed + spin * age;
        const r = radius * (kind === 1 ? t < 0.3 ? 0.45 + 0.55 * t / 0.3 : 1 + 0.6 * (t - 0.3) / 0.7 : 0.5 + t);
        const alpha = kind === 1 ? t < 0.08 ? 0.55 * t / 0.08 : t < 0.5 ? 0.55 - 0.25 * (t - 0.08) / 0.42 : 0.6 * (1 - t) : (kind === 2 ? 0.4 : 0.35) * min3(t / 0.1, (1 - t) / 0.9);
        u.copy(camX).multiplyScalar(r * cos3(angle)).addScaledVector(camY, r * sin3(angle));
        v.copy(camY).multiplyScalar(r * cos3(angle)).addScaledVector(camX, -r * sin3(angle));
        const cell = Math.floor(4 * t);
        clouds.quad(pos, u, v, 1, color.set(seed, cell % 2 * 0.5, cell < 2 ? 0.5 : 0), alpha, t);
      } else if (kind === 4) {
        const r = radius * (t < 0.3 ? 0.4 + 2 * t : 1 - 0.3 * (t - 0.3) / 0.7);
        clouds.quad(
          at,
          u.copy(camX).multiplyScalar(r),
          v.copy(camY).multiplyScalar(r),
          2,
          color.set(0.79, 0.92, 1),
          0.88 * (1 - t),
          t
        );
      } else {
        pos.copy(at).addScaledVector(puff.v, (1 - exp2(-age * 2)) * 0.5);
        pos.y -= age * age * 2.94;
        v.copy(puff.v).multiplyScalar(exp2(-age * 2));
        v.y -= age * 5.88;
        u.crossVectors(view, v).normalize().multiplyScalar(radius);
        v.multiplyScalar(0.022 + radius * 1.25 / max2(1, v.length()));
        clouds.quad(pos, u, v, 3, color.set(0.59, 0.84, 1), 2.6 * clamp(2 * (1 - t)), t);
      }
    }
    clouds.upload();
  }
  function dispose() {
    solid.dispose();
    clouds.dispose();
    for (const map of maps) map.dispose();
  }
  return { draw, dispose };
}

// gallery:index.ts
var parameters = [
  {
    id: "guardCount",
    label: "Orbiting guards",
    min: 4,
    max: 15,
    step: 1,
    value: 9,
    previewAt: 1.47
  },
  {
    id: "rainCount",
    label: "Falling swords",
    min: 120,
    max: 456,
    step: 8,
    value: 456,
    previewAt: 3.8
  },
  {
    id: "rankRadius",
    label: "Sky formation radius",
    min: 0.55,
    max: 1.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.8
  },
  {
    id: "rankSpin",
    label: "Formation spin",
    min: -1.5,
    max: 1.5,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 3.88
  },
  {
    id: "trailLength",
    label: "Sword trail length",
    min: 0,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 5.14
  },
  {
    id: "rimeScale",
    label: "Greatsword size",
    min: 0.65,
    max: 1.35,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 7.15
  },
  {
    id: "surgeRadius",
    label: "Ice surge radius",
    min: 0.55,
    max: 1.5,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 7.1
  },
  ...castControls
];
var { sin: sin4, cos: cos4, PI: PI2, sqrt: sqrt4, pow, min: min4, max: max3, imul: imul2 } = Math;
var tau = PI2 * 2;
var crash = 6.55;
var up = new T9.Vector3(0, 1, 0);
var blue = new T9.Vector3(0.091, 0.31, 1.33);
var iris = new T9.Vector3(0.31, 0.385, 1.18);
var frost = new T9.Vector3(0.57, 0.85, 1.67);
var aqua = new T9.Vector3(0.065, 0.64, 1.55);
var pearl = new T9.Vector3(1.35, 1.79, 2.46);
var white = new T9.Vector3(1, 1, 1);
var sat = (v) => min4(1, max3(0, v));
var fract = (v) => v - Math.floor(v);
var bell = (v) => sat(v * (1 - v) * 4);
function S(lo, hi, t) {
  const q = sat((t - lo) / (hi - lo));
  return q * q * (3 - 2 * q);
}
function H(n) {
  const a = imul2(n, 747796405) + 2891336453 >>> 0;
  const b = imul2(a >>> (a >>> 28) + 4 ^ a, 277803737);
  return ((b >>> 22 ^ b) & 16777215) / 16777216;
}
async function create(h) {
  const guardCount = min4(15, max3(4, Math.round(h.params.guardCount ?? 9)));
  const rainCount = min4(456, max3(120, Math.round(h.params.rainCount ?? 456)));
  const rankRadius = h.params.rankRadius ?? 1;
  const rankSpin = h.params.rankSpin ?? 1;
  const trailLength = h.params.trailLength ?? 1;
  const rimeScale = h.params.rimeScale ?? 1;
  const surgeRadius = h.params.surgeRadius ?? 1;
  const [rime, handPose] = await Promise.all([loadRime(), seal(h)]);
  const cue = clock();
  const air2 = new Batch("Atmosphere", 115, 3e4, airMaterial(cue));
  const stars = new Batch("Stars", 122, 16e3, airMaterial(cue));
  const near = new Swords(cue, true, guardCount), far = new Swords(cue, false);
  const bounce = new T9.PointLight(new T9.Color().setRGB(0.34, 0.61, 1, T9.SRGBColorSpace), 0, 4.7, 2);
  bounce.name = "Court | bounce";
  const wash = underpaint(h, cue);
  const bed = arenaBed(h, wash.eyeDepth);
  const [hit, spall] = await Promise.all([
    impacts(h, cue, wash.eyeDepth, bed.height),
    quarry(h, wash.eyeDepth)
  ]);
  const queues = [air2, stars, near, far];
  h.root.add(air2.mesh, far.mesh, near.mesh, rime.mesh, stars.mesh, bounce);
  const scratch = [];
  let cursor = 0;
  function vec(x = 0, y = 0, z = 0) {
    const i = cursor++;
    return (scratch[i] ??= new T9.Vector3()).set(x, y, z);
  }
  function scale(p, w) {
    return vec(p.x * w, p.y * w, p.z * w);
  }
  function diff(p, q) {
    return vec().subVectors(p, q);
  }
  function offset2(p, axis, w) {
    return vec().copy(p).addScaledVector(axis, w);
  }
  function mix(p, q, u) {
    return vec().lerpVectors(p, q, u);
  }
  function cross(p, q) {
    return vec().crossVectors(q, p);
  }
  const front = new T9.Vector3(), side2 = new T9.Vector3(), center = new T9.Vector3();
  const eye = new T9.Vector3(), right = new T9.Vector3(), vertical = new T9.Vector3();
  const basis = new T9.Matrix4();
  let t = 0;
  function radial(a) {
    return scale(front, cos4(a)).addScaledVector(side2, sin4(a));
  }
  function glow(p, r, c, a) {
    if (a >= 1e-4) air2.quad(p, scale(right, r), scale(vertical, r), 0, c, a);
  }
  function star(p, r, c, a, stretch = 1) {
    if (a >= 1e-4) stars.quad(p, scale(right, r * stretch), scale(vertical, r), 1, c, a);
  }
  function beam(p, q, w, c, a, kind = 2, seed = 0) {
    if (a < 1e-4) return;
    const y = diff(q, p).multiplyScalar(0.5);
    const x = cross(y, diff(eye, p)).normalize().multiplyScalar(w);
    air2.quad(offset2(p, y, 1), x, y, kind, c, a, seed);
  }
  function chip(p, size, phase, c, a) {
    if (a < 1e-4) return;
    const x = scale(right, cos4(phase)).addScaledVector(vertical, sin4(phase));
    const y = scale(vertical, cos4(phase)).addScaledVector(right, -sin4(phase));
    stars.quad(p, x.multiplyScalar(size * 0.38), y.multiplyScalar(size), 7, c, a);
  }
  function sweep(p, r, start, span, rise, width, c, a, seed, steps = 30) {
    if (a < 1e-4) return;
    const mark = cursor;
    for (let j = 0; j <= steps; j++) {
      const u = j / steps, angle = start + u * span;
      const m = offset2(p, radial(angle), r * (1 + 0.035 * sin4(seed * 24 + 5 * u)));
      m.y += rise * (u - 0.5);
      const tangent = radial(angle + PI2 * 0.5).multiplyScalar(span * r);
      tangent.y += rise;
      const w = cross(tangent, diff(eye, m)).normalize().multiplyScalar(width);
      const n = air2.count;
      air2.vertex(m.x - w.x, m.y - w.y, m.z - w.z, -1, u, 3, seed, c, a);
      air2.vertex(m.x + w.x, m.y + w.y, m.z + w.z, 1, u, 3, seed, c, a);
      if (j > 0) air2.face(n - 2, n - 1, n + 1, n);
      cursor = mark;
    }
  }
  function sword(tip, axis, length, breadth, seed, alpha, power, decay, ornate, huge = false) {
    if (alpha < 2e-3 || decay >= 1) return;
    const y = vec().copy(axis).normalize();
    const x = cross(y, radial((seed - 0.5) * (huge ? 0.38 : 2.34))).normalize();
    const z = vec().crossVectors(x, y);
    const w = length * breadth;
    if (huge) {
      const yaw = -18 + 30 * S(5.69, 6.56, t) - 7 * S(6.55, 8.5, t);
      const obj = rime.mesh;
      obj.position.copy(tip);
      obj.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
      obj.rotateY(-yaw * PI2 / 180);
      obj.scale.setScalar(length);
      rime.arrival.value.set(t, alpha, power, decay);
      obj.visible = true;
    } else {
      const batch = ornate ? near : far;
      batch.add(tip, scale(x, w), scale(y, length), scale(z, w), alpha, power, decay, seed);
    }
    const lum = alpha * power * S(0.95, 0.13, decay);
    const band = 0.5 + 0.5 * sin4(seed * 103 - t * 4.4);
    beam(
      offset2(tip, y, -length * 0.18),
      offset2(tip, y, length),
      w * 0.185,
      blue,
      lum * (huge ? 0.28 : 0.2),
      0
    );
    glow(offset2(tip, y, length * 0.055), w * 0.16, iris, lum * 0.26);
    if (ornate || band > 0.89)
      star(offset2(tip, y, length * 0.053), w * 0.105, pearl, lum * (0.07 + 0.54 * pow(band, 7)));
    if (ornate)
      star(offset2(tip, y, length * 0.713), w * (huge ? 0.071 : 0.126), frost, lum * (0.12 + 0.26 * band));
    if (huge) {
      for (let k = 0; k < 2; k++) {
        const p = S(6.84 + 0.16 * k, 7.55 + 0.16 * k, t);
        const wing = vec((k * 2 - 1) * length * p * 0.178, 0, 0.75).applyQuaternion(rime.mesh.quaternion);
        wing.add(tip).addScaledVector(y, length * (0.719 - 0.026 * p));
        star(wing, 1.68 * rimeScale, pearl, lum * 0.56 * bell(p), 2.1);
      }
    }
  }
  function invocation(body, hand) {
    const breath = S(0.04, 0.5, t) * S(2.47, 1.78, t);
    const send = S(1.27, 1.78, t), release = send * S(2.28, 1.8, t);
    const finger = offset2(hand, mix(front, up, S(0.36, 0.93, t)), 0.106);
    glow(finger, 0.19 + 0.86 * send, blue, (0.32 + 0.24 * send) * breath);
    star(finger, 0.072 + 0.49 * release, pearl, breath * 0.65, 2.4);
    for (let i = 0; i < 39; i++) {
      const s = H(923 + i), v = fract(s - t * 0.89);
      const p = offset2(finger, radial(s * 36 + v * 2.6), 0.62 * v);
      p.y += (s - 0.48) * v * 1.36;
      chip(p, 0.024 * (0.47 + s), s * tau + t * 2, frost, bell(v) * breath);
    }
    for (let i = 0; i < guardCount; i++) {
      const u = i / guardCount, s = H(i + 386), b = 0.47 + u * 0.39;
      const climb = sat((t - 1.49 - s * 0.19) / 0.77);
      const appear = S(b + 0.23, b + 0.56, t), launch = climb * climb;
      const a = appear * S(1, 0.45, climb);
      const angle = tau * u + t * 1.57 + climb * 0.65;
      const h2 = -0.92 + 0.19 * sin4(t * 3 + 3 * angle) + 0.29 * send + launch * 33;
      const tip = offset2(body, radial(angle), 1.34 + 0.19 * appear + launch * 6);
      tip.y += h2;
      const len = 1.91 + 0.22 * s + 3 * climb;
      sword(tip, up, len, 1.16, s, a, 1.01 + launch, 1 - appear, true);
      if (climb > 0) beam(offset2(tip, up, len * 0.6), offset2(tip, up, -launch * 13), 0.4, iris, a * climb);
      if (i < 5)
        sweep(
          offset2(body, up, 0.26 * i - 0.58 + launch * 5),
          1.59 + launch * 2,
          angle + t,
          3.36,
          0.57,
          0.047 + s * 0.101,
          frost,
          a * 0.41,
          s
        );
    }
    if (release > 0) {
      beam(offset2(finger, up, -0.27), offset2(finger, up, 37 * release), 0.22, frost, release * 0.97);
      for (let i = 0; i < 36; i++) {
        const s = H(i + 233), v = fract(s + t * 1.36);
        const p = offset2(finger, radial(s * 34), 0.32 + 2 * v);
        p.y += v * 13;
        beam(p, offset2(p, up, -s * 3), 0.024 + s * 0.039, pearl, release * bell(v));
      }
    }
  }
  function firmament() {
    const sky = S(1.57, 2.59, t) * S(7.25, 5.5, t);
    if (sky > 0) {
      const crown = offset2(center, up, 76);
      air2.quad(crown, scale(side2, 172 * rankRadius), scale(front, 172 * rankRadius), 6, white, sky);
      glow(crown, 29, iris, sky * 0.35);
      star(offset2(crown, up, -2), 12, frost, sky * 0.88, 3.6);
      star(offset2(center, up, 33), 4.5, pearl, sky * S(4.94, 4.14, t) * 0.83, 4.9);
      for (let i = 0; i < 28; i++) {
        const s = H(i + 23), u = H(i + 927), h2 = 26 + s * 44;
        const ang = tau * u + t * (0.51 + s * 0.18) * rankSpin;
        sweep(
          offset2(center, up, h2),
          (52 - s * 38) * rankRadius,
          ang,
          1.6 + u * 2.98,
          4 + 7 * u,
          i % 3 === 0 ? 0.21 : 1.2 + u * 3,
          iris,
          sky * (i % 3 === 0 ? 0.26 : 0.042),
          s,
          40
        );
      }
      const mark2 = cursor;
      for (let i = 0; i < 430; i++) {
        const s = H(i + 58), u = H(i + 3723), b = H(i + 1631);
        const a = 0.43 * t * rankSpin + 74 * u;
        const p = offset2(center, radial(a), (7 + s * 55) * rankRadius);
        p.y += 8 + b * 61 + sin4(a * 4) * 3;
        const v = 0.5 + 0.5 * sin4(7 * t + 622 * s);
        if (i % 6 === 0) star(p, 0.37 + v * 1.08, frost, sky * v * 0.74);
        else chip(p, 0.07 + u * u * 0.27, s * tau + t * 1.89, frost, sky * (0.2 + v));
        cursor = mark2;
      }
    }
    const mark = cursor;
    for (let i = 0; i < rainCount; i++) {
      rain(Math.floor(i * 456 / rainCount));
      cursor = mark;
    }
  }
  function rain(i) {
    const s = H(i + 527), b = H(i + 1783), j = H(i + 7627);
    const low = i >= 430, outer = i >= 340 && !low;
    const u = low ? (i - 430) / 26 : outer ? (i - 340) / 90 : i / 340;
    const q = low || outer ? u : 0.72 * u + 0.28 * u * u;
    const born = low ? 1.84 + 0.69 * q : outer ? 2.21 + 1.18 * q : 1.63 + q * 1.53 + 0.065 * s;
    const fly = 4.48 + (low ? 0.073 : outer ? 0.34 : 0.79 * q) + 0.335 * s;
    const duration = 0.415 + 0.116 * j + 0.062 * q;
    const age = t - fly - duration;
    const linger = low ? 1.77 : 0.34 + b * b * 1.14;
    if (t <= born || age > linger + 0.53) return;
    const fade = S(born, born + 0.29, t), decay = S(linger * 0.57, linger + 0.23, age);
    const travel = sat((t - fly) / duration), fall = travel * (0.23 + 0.77 * travel);
    const clock2 = min4(t, fly), pulse = S(4.11, 4.42, clock2);
    const rank = i < 106 ? 0 : i < 198 ? 1 : i < 276 ? 2 : 3;
    const phase = i < 106 ? i / 106 : i < 198 ? (i - 106) / 92 : i < 276 ? (i - 198) / 78 : (i - 276) / 64;
    const row = rank / 3, spin = (rank % 2 === 0 ? 1 : -1) * (0.26 + 0.16 * row);
    const turn = clock2 * rankSpin;
    const angle = low ? tau * u + 0.41 * turn : outer ? tau * u - 0.21 * turn : tau * phase + spin * turn + rank * 0.387;
    const r = low ? 18.7 + 3.4 * sin4(angle * 2) : outer ? 55.5 : 46 - 32 * row + 1.7 * sin4(2 * angle + row * tau);
    const height = low ? 22.8 + 2.5 * sin4(3 * angle) : outer ? 42 + 5 * sin4(angle + 0.3) : 26 + row * 34 + 4.1 * sin4(angle * 2 + row * 4.1);
    let len = low ? 10.8 + 2.55 * b : outer ? 6.8 : 8.3 - 4 * q + 0.43 * b;
    const ray = radial(angle);
    const origin = offset2(center, ray, r * rankRadius);
    origin.y += height + 0.24 * sin4(t * 3 + s * tau) + 1.77 * pulse + 3 * (1 - fade);
    const landing = offset2(center, radial(angle + (b - 0.5) * 0.38), 2.25 + 13.96 * sqrt4(j));
    const floor2 = travel > 0 ? bed.height(landing.x, landing.z) : center.y;
    landing.y = floor2 - (0.29 + 0.45 * s);
    const tip = mix(origin, landing, fall);
    const lean = low ? 0.035 : outer ? -0.593 : -0.476 * (1 - q) - 0.086;
    const axis = mix(offset2(up, ray, lean).normalize(), diff(origin, landing).normalize(), S(0, 0.49, travel));
    axis.lerp(offset2(up, ray, 0.018 + 0.32 * b), S(0.58, 1, travel));
    len += ((low ? 4.9 + j * 1.3 : 2.24 + b * 1.65) - len) * fall;
    let energy = (low ? 1.03 : outer ? 0.53 : 0.76) * (0.82 + b * 0.24) + 0.52 * pulse + 0.49 * bell(travel);
    const fan = pow(0.5 + 0.5 * cos4(3 * angle - 3.6 * t + rank * 1.85), 12);
    energy *= (1 - 0.55 * S(0.04, 0.33, age)) * (0.81 + 0.52 * fan);
    if (!low && !outer && travel < 0.02) star(tip, 0.43 + 0.77 * fan, frost, fade * fan * 0.54);
    const vanish = max3(1 - fade, decay);
    sword(tip, axis, len, low ? 1.16 : 1, s, fade * S(1, 0.66, decay), energy, vanish, low);
    if (trailLength > 0 && travel > 0 && age < 0.17) {
      const v = max3(0, travel - 0.24 * trailLength * S(0.17, 0, age));
      const tail = mix(origin, landing, v * (0.23 + 0.77 * v)).addScaledVector(axis, len);
      const amp = S(0, 0.37, travel) * S(0.17, 0, age);
      beam(tip, tail, low ? 0.69 : 0.36, iris, amp * 0.58);
      beam(tip, tail, low ? 0.17 : 0.076, pearl, amp * 0.87);
    }
    if (age < 0) return;
    const anchor = vec(landing.x, floor2 + 0.085, landing.z);
    const blast = S(0.32, 0, age);
    if (blast > 0) {
      glow(anchor, 1.58, blue, blast * 0.73);
      star(anchor, 0.62, pearl, blast * 0.96, 2.3);
      air2.quad(anchor, scale(side2, 1.52), scale(front, 1.52), 0, iris, 0.45 * blast);
      for (let k = 0; k < 3; k++) {
        const f = H(i * 7 + k);
        const speed = radial(f * 32).multiplyScalar(3 + 3 * s);
        speed.y = 2 + 5 * f;
        const p = offset2(anchor, speed, age);
        p.y -= age * age * 11;
        beam(p, offset2(p, speed, -0.079), 0.056, frost, blast * 0.95);
      }
    }
    if (decay > 1e-3 && decay < 1) {
      for (let k = 0; k < 4; k++) {
        const f = H(i * 19 + k);
        const p = offset2(tip, axis, len * sat(1.16 - decay + (f - 0.5) * 0.69)).addScaledVector(
          radial(23 * f + t),
          0.78 * f
        );
        chip(p, 0.058 + j * 0.061, f * 89 + t * 3, frost, bell(decay) * 0.94);
      }
    }
  }
  function descent() {
    const grow = S(5.65, 6.14, t), v = sat((t - 6.1) / 0.45);
    const d = v * (0.155 + 0.845 * v), impact = S(6.38, crash, t) * S(7.4, crash, t);
    const decay = S(7.61, 9.15, t), a = grow * S(1, 0.68, decay);
    const axis = offset2(up, side2, 0.072).addScaledVector(front, 0.041).normalize();
    const tip = offset2(center, axis, 56 - (56 + 6.9 * rimeScale) * d);
    sword(tip, axis, 40.6 * rimeScale, 2.12, 0.39, a, 1 + 0.68 * impact, max3(1 - grow, decay), true, true);
    const mark = cursor;
    if (t < 7.42) {
      const stream = grow * S(7.42, 6.55, t);
      glow(tip, 10 * rimeScale, aqua, 0.71 * stream);
      star(tip, 6.4 * rimeScale, pearl, stream * 2.16, 2.72);
      for (let i = 0; i < 62; i++) {
        const f = H(532 + i), g = H(i + 174), u = fract(f - t * 0.94);
        const p = offset2(tip, axis, 34 * u * rimeScale).addScaledVector(
          radial(g * 32),
          (1.24 + 8 * g * g) * rimeScale
        );
        beam(
          p,
          offset2(p, axis, 12 + f * 22),
          0.06 + 0.21 * g,
          i % 3 === 0 ? pearl : aqua,
          stream * bell(u) * 0.88
        );
        cursor = mark;
      }
    }
    if (t < 7.59) return;
    for (let i = 0; i < 820; i++) {
      const s = H(i + 324), height = H(i + 6335), f = H(i + 2387);
      const u = (t - 7.67 - 0.99 * (1 - height) - 0.17 * s) / (0.58 + 0.3 * f);
      if (u < 0 || u > 1) continue;
      const p = offset2(center, axis, 35 * height * rimeScale + u * (2 + s * 7));
      p.addScaledVector(radial(s * 62 + u * 2), (0.39 + f * 1.58) * rimeScale + 6 * u * u);
      const l = bell(u) * S(9.49, 9.01, t);
      if (i % 13 === 0) star(p, 0.45 + s * 0.43, frost, l);
      else chip(p, 0.036 + 0.14 * f, s * 82 + u * 4, i % 3 === 0 ? aqua : pearl, l * 0.94);
      cursor = mark;
    }
  }
  function surge(dt) {
    const flash = S(0.39, 0.029, dt), haze = S(1.96, 0.22, dt), end = S(2.91, 1.25, dt);
    const foot = offset2(center, up, 0.14);
    glow(offset2(foot, up, 1.7), 16, aqua, 1.33 * flash + 0.15 * haze);
    star(offset2(foot, up, 1.7), 11, pearl, 1.67 * flash, 3.3);
    const pool = (4 + 13 * S(0, 0.74, dt)) * surgeRadius;
    air2.quad(foot, scale(side2, pool), scale(front, pool), 9, aqua, (0.57 * haze + flash) * end);
    wall(foot, dt, 1, 0.54);
    wall(foot, dt - 0.17, 0.72, 0.32);
    const mark = cursor;
    for (let i = 0; i < 53; i++) {
      const s = H(i + 138), f = H(i + 736), v = dt / (0.59 + 0.65 * f);
      if (v >= 1) continue;
      const ray = radial(tau * i / 53 + 0.08 * f);
      const r = (1 - (1 - v) * (1 - v)) * (8 + 22 * s) * surgeRadius;
      const p = offset2(foot, ray, r * 0.28);
      p.y += v * v * 5 * f;
      const q = offset2(foot, ray, r);
      q.y += (6 + f * 23) * S(0, 0.66, v);
      const strength = S(0, 0.17, v) * S(1, 0.18, v);
      beam(p, q, 0.59 + 2.16 * f, i % 4 === 0 ? frost : aqua, strength * 0.43, 8, f);
      beam(p, mix(p, q, 0.79), 0.072 + 0.22 * s, frost, strength);
      cursor = mark;
    }
    for (let i = 0; i < 84; i++) {
      const s = H(i + 443), f = H(i + 1381), b = H(3854 + i);
      const u = sat((dt - 0.19 * s) / (1.56 + 1.11 * b));
      if (u <= 0 || u >= 1) continue;
      const ray = radial(tau * i / 84 + 0.09 * f + 0.32 * u);
      const radius = (6 + 23 * s) * (1 - pow(1 - u, 4)) * surgeRadius;
      const p = offset2(foot, ray, radius);
      p.y += 0.52 + u * (1.1 + 5.8 * f);
      const size = (1.62 + 3.58 * b) * (0.56 + 0.8 * u);
      const l = S(0, 0.19, u) * S(1, 0.4, u) * end;
      const c = vec(0.027, 0.082, 0.205).lerp(vec(0.14, 0.306, 0.57), f).addScaledVector(aqua, 0.13 * haze);
      air2.quad(p, scale(right, size * 1.31), scale(vertical, size), 4, c, 0.59 * l, s);
      if (i < 16)
        sweep(
          offset2(p, ray, -radius),
          radius,
          tau * i / 16 + dt * 1.84,
          1.82 + s,
          1.45 + 3 * b,
          0.39 + f,
          aqua,
          0.18 * l,
          b
        );
      cursor = mark;
    }
    for (let i = 0; i < 520; i++) {
      const s = H(i + 187), f = H(i + 853), b = H(i + 7582), u = (dt - s * 0.33) / (0.55 + 1.79 * b);
      if (u < 0 || u >= 1) continue;
      const ray = radial(i * 2.399963);
      const r = (4 + 25 * f) * (1 - (1 - u) * (1 - u)) * surgeRadius;
      const p = offset2(foot, ray, r);
      p.y += (2 + 14 * s * s) * bell(u);
      const l = S(0, 0.065, u) * S(1, 0.43, u) * end;
      chip(p, 0.042 + 0.193 * s * s, b * 52 + dt * 6.45, i % 2 === 0 ? frost : aqua, l);
      if (u < 0.56) {
        const speed = scale(ray, (8 + 50 * f) * (1 - u) * surgeRadius);
        speed.y = (2 + 14 * s * s) * (4 - 8 * u);
        beam(p, offset2(p, speed, -0.072), 0.036 + 0.059 * f, pearl, l * S(0.56, 0.2, u));
      }
      cursor = mark;
    }
  }
  function wall(foot, dt, size, strength) {
    const u = dt / 1.38;
    if (u <= 0 || u >= 1) return;
    const r = (0.83 + 29 * (1 - pow(1 - u, 2.6))) * size * surgeRadius;
    const height = size * (2.86 + 3.46 * S(0, 0.31, u)) * S(1.33, 0.45, u);
    const alpha = S(0, 0.076, u) * S(1, 0.43, u) * strength;
    const mark = cursor;
    const steps = 128;
    for (let i = 0; i <= steps; i++) {
      const a = tau * i / steps;
      const outward = radial(a);
      const edge = r + 0.31 * sin4(a * 9 + dt * 4) + 0.19 * cos4(a * 22 - dt * 8);
      const high = height * (0.95 + 0.085 * sin4(a * 6 + dt * 5) + 0.14 * sin4(a * 14 - dt * 7));
      const baseEdge = offset2(foot, outward, edge);
      baseEdge.y = bed.height(baseEdge.x, baseEdge.z) + 0.14;
      for (let j = 0; j <= 6; j++) {
        const v = j / 6;
        const p = offset2(baseEdge, outward, height * (0.75 * v - 1.15 * v * v));
        const n = air2.count;
        air2.vertex(p.x, p.y + v * high - 0.29, p.z, a, v, 5, 0, aqua, alpha);
        if (i > 0 && j > 0) air2.face(n - 8, n - 7, n, n - 1);
      }
      cursor = mark;
    }
    for (let i = 0; i < 7; i++) {
      sweep(
        offset2(foot, up, height * (0.13 + i * 0.074)),
        r,
        i * 0.9 + dt * 1.73,
        2.1,
        0.96,
        0.46,
        frost,
        0.76 * alpha,
        H(i)
      );
    }
  }
  function draw(f) {
    cursor = 0;
    t = f.marks.Clock?.x ?? f.t;
    cue.value = t;
    handPose?.draw(t);
    rime.mesh.visible = false;
    eye.copy(f.camera.position);
    right.set(1, 0, 0).applyQuaternion(f.camera.quaternion);
    vertical.set(0, 1, 0).applyQuaternion(f.camera.quaternion);
    front.copy(f.forward).setY(0).normalize();
    if (front.lengthSq() < 0.5) front.set(0, 0, -1);
    const target = f.marks.Target;
    if (target) {
      center.copy(target);
      if (center.distanceToSquared(f.hero) > 1) front.subVectors(center, f.hero).setY(0).normalize();
    } else center.copy(f.hero).addScaledVector(front, 24).setY(0);
    side2.crossVectors(front, up);
    bed.draw(t, center, front, side2);
    bounce.intensity = 0;
    if (t > 0 && t < 9.5) {
      const body = offset2(f.bones.Head, up, -0.25);
      const hand = vec().copy(f.bones.RightHand);
      const arm = f.marks.RightForeArm ?? f.bones.RightForeArm;
      if (f.marks.Palm) hand.copy(f.marks.Palm);
      else if (arm) hand.addScaledVector(diff(hand, arm).normalize(), 0.059);
      if (t < 2.55) invocation(body, hand);
      if (t > 1.56 && t < 8.72) firmament();
      if (t > 5.65) descent();
      if (t > crash) surge(t - crash);
      if (t < 4.78) {
        bounce.distance = 4.7;
        bounce.position.copy(hand).addScaledVector(up, 0.27).addScaledVector(front, 0.32);
        bounce.intensity = S(0.06, 0.56, t) * (1.1 + 1.7 * S(1.34, 1.79, t)) * S(4.78, 4.34, t);
      } else {
        const contact = S(4.79, 5.3, t) * S(8.84, 6.85, t);
        const flash = S(6.3, crash, t) * S(7.41, crash, t);
        bounce.distance = 17 + flash * 13;
        bounce.position.copy(center).addScaledVector(up, 2.2 + flash * 2.2);
        bounce.intensity = 13 * contact + 146 * flash;
      }
    }
    if (h.state && bounce.intensity > 0) {
      const { lamps, colors, target: target2, charge, lightColor } = h.state;
      target2.value.copy(bounce.position);
      const gain = bounce.intensity;
      charge.value = t < 4.78 ? 0.026 * gain : 8e-3 * gain;
      lightColor.value.set(0.56, 0.89, 1.12);
      bounce.position.toArray(lamps.value.elements, 0);
      lamps.value.elements[3] = 1 / (bounce.distance * bounce.distance);
      colors.value.elements[0] = bounce.color.r * gain;
      colors.value.elements[1] = bounce.color.g * gain;
      colors.value.elements[2] = bounce.color.b * gain;
    }
    for (const q of queues) q.upload();
    wash.draw(f, center);
    hit.draw(f, center, front, side2);
    spall.draw(f);
  }
  function dispose() {
    for (const q of queues) q.dispose();
    handPose?.dispose();
    rime.dispose();
    bounce.removeFromParent();
    bounce.dispose();
    wash.dispose();
    hit.dispose();
    spall.dispose();
    bed.dispose();
    scratch.length = 0;
  }
  return { draw, dispose };
}
export {
  create,
  parameters
};
