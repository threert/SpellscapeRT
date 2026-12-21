// ThreeRT VFX · Solar Cannon · https://vfx.threert.dev/solar-cannon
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

// gallery:inlay.ts
import { fetchAsset as fetch3 } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "qi/" + name;

// gallery:inlay.ts
import * as T3 from "three/webgpu";
import * as K3 from "three/tsl";

// gallery:seam.ts
import { fetchAsset as fetch2 } from "../../src/fx/media.ts";
import * as T2 from "three/webgpu";
import * as K2 from "three/tsl";

// gallery:mesh.ts
import { fetchAsset as fetch } from "../../src/fx/media.ts";
import * as T from "three/webgpu";
import * as K from "three/tsl";

// gallery:clock.ts
var weaveTime = (
  /* wgsl */
  `
const TAU_S = 6.2831853;
var<private> AGE:f32;
var<private> POWER:f32;
var<private> FIRE:f32;
var<private> PUSH:f32;
var<private> RISE:f32;
var<private> TAIL:f32;
fn solarTime(clock:vec4f, span:vec4f){
    AGE=clock.x;
    POWER=clock.y;
    FIRE=clock.z;
    PUSH=clock.w;
    TAIL=span.z;
    RISE=span.w;
}
fn sqrS(x:f32) -> f32 { return x*x; }
fn gauss(x:f32) -> f32 { return exp2(-x*x); }
fn hashS(i:f32) -> f32 {
    var q=fract(i*.1031);
    q*=q+33.33;
    q*=q+q;
    return fract(q);
}
fn rotS(p:vec2f,a:f32) -> vec2f {
    let s=sin(a);
    let c=cos(a);
    return vec2f(p.x*c-p.y*s,p.x*s+p.y*c);
}
fn driveS() -> f32 {
    let r=min(AGE,2.4);
    return 1.46*AGE+1.34*r*(AGE-.5*r)/2.4+.18*PUSH;
}
fn beatS() -> f32 {
    let phase=fract(driveS()+.07);
    return gauss((phase-.923)*7.2)+gauss((phase+.077)*7.2);
}
fn packetS(t:f32,j:f32) -> f32 {
    let x=fract(driveS()+.82*t+.32*t*t+j*.112);
    return gauss((x-.86)*9.7)+gauss((x+.14)*9.7);
}
fn onsetS() -> f32 {return AGE*1.55;}
fn launchS(j:f32) -> f32 {return .014+.083*j;}
fn leadS(j:f32) -> f32 {
    let q=saturate((AGE-launchS(j))/.211);
    return .797*(1.-q*(.57+.43*q))-.066;
}
fn wakeS(u:f32,j:f32) -> f32 {
    let d=u-leadS(j);
    return smoothstep(0.,.042,AGE-launchS(j))*smoothstep(-.033,.039,d);
}
fn bowS(u:f32,j:f32) -> f32 {
    let d=u-leadS(j);
    return gauss(d*select(8.2,29.,d<0.))*(1.-smoothstep(.184,.235,AGE-launchS(j)));
}
fn arrivalS() -> f32 {
    return .51*gauss((AGE-.214)*21.)+gauss((AGE-.299)*20.)+.76*gauss((AGE-.38)*24.);
}
fn nucleusS() -> f32 {return .15+.85*smoothstep(.325,.48,onsetS())+.67*arrivalS();}
fn gustClockS() -> f32 {
    let elapsed=max(0.,AGE-.39);
    let accel=min(elapsed,2.01);
    return elapsed*1.32+.36*accel*(elapsed-.5*accel)/2.01;
}
`
);

// gallery:surface.ts
var surface = (
  /* wgsl */
  `
fn solarVertex(param:vec3f, id:vec2f, clock:vec4f, span:vec4f, pivot:vec3f, basis:mat3x3f,
               eye:mat4x4f, under:f32, intake:vec3f, shotShape:vec4f) -> mat4x4f {
    solarTime(clock,span);
    wS=pivot;
    frameS=basis;
    screenS=mat3x3f(eye[0].xyz,eye[1].xyz,-eye[2].xyz);
    cameraS=eye[3].xyz;
    velvetS=under>.5;
    let kind=param.z;
    let j=id.x;
    let u=param.x;
    let y=2.*param.y-1.;
    let xy=vec2f(u*2.-1.,y);
    // Scale the intake paths about the palm without moving the emitter.
    // Undo that scale for ribbon widths, so both controls remain independent.
    if(FIRE<0.){frameS=basis*intake.y;}
    let widthScale=intake.z/max(.001,intake.y);
    let orbSize=mix(intake.x,1.,PUSH);
    if(kind==11.){blastVertex(j,u,y,id.y,shotShape.w);}
    else if(kind==10.){gustVertex(j,u,y,widthScale);}
    else if(kind==9.){firstRay(j,u,y,id.y);}
    else if(kind==8.){intakeVertex(j,u,y);}
    else if(kind==7.){
        let depth=max(.2,distance(wS,cameraS));
        let pinch=smoothstep(.28,.93,PUSH);
        let scale=(.21+.093*POWER)*(1.-.46*pinch)+.372*sin(3.14159*PUSH);
        wS+=normalize(cameraS-wS+vec3f(1.e-6))*min(.31,depth*.3)+eyeQuad(xy*scale*orbSize);
        uvS=vec4f(xy,0.,0.);
    } else if(kind==1.){
        let size=(.29+.44*POWER)*(.5+.5*RISE)*(.93+.127*beatS())*(.51+.49*smoothstep(.29,.473,onsetS())+.33*arrivalS());
        var scale=select(.79,mix(size,.218+.059*POWER,smoothstep(.32,.94,PUSH)),FIRE<0.);
        scale*=select(orbSize,shotShape.x,FIRE>=0.);
        if(velvetS){scale*=1.89;}
        if(FIRE>=0.){
            wS+=frameS[2]*.17;
            let centerVS=transpose(screenS)*(wS-cameraS);
            let beamVS=transpose(screenS)*frameS[2];
            auxS=beamVS.xy-centerVS.xy*(beamVS.z/max(.01,centerVS.z));
            scale*=.62+.38*TAIL;
        }
        wS+=eyeQuad(xy*scale);
        uvS=vec4f(xy,0.,0.);
    } else if(kind<4.){gatherVertex(kind,j,u,y,widthScale);}
    else{pressureVertex(kind,j,u,y,span.x,shotShape);}
    let z=dot(wS-cameraS,screenS[2]);
    return mat4x4f(vec4f(wS,1.),uvS,vec4f(auxS,0.,z),vec4f(kind,j,0.,0.));
}
${weaveTime}
var<private> wS:vec3f;
var<private> uvS:vec4f;
var<private> auxS:vec2f;
var<private> cameraS:vec3f;
var<private> frameS:mat3x3f;
var<private> screenS:mat3x3f;
var<private> velvetS:bool;
fn eyeQuad(p:vec2f) -> vec3f {return p.x*screenS[0]+p.y*screenS[1];}
fn inflow(u:f32,j:f32) -> vec3f {
    let t=AGE*1.57+2.6*j;
    let v=1.-u;
    var b:vec3f;
    var c:vec3f;
    var d:vec3f;
    if(j<.5){
        b=vec3f(-1.61,.33,.43);
        c=vec3f(-1.86,1.24,-.36);
        d=vec3f(.52,2.35,.11);
    }else if(j<1.5){
        b=vec3f(.18,2.21,.32);
        c=vec3f(2.59,-1.09,.19);
        d=vec3f(4.46,1.81,-.62);
    }else{
        b=vec3f(1.3,-.16,1.03);
        c=vec3f(1.02,-.93,-.25);
        d=vec3f(-1.96,-1.38,-.32);
    }
    var p=u*(3.*v*(b*v+c*u)+d*u*u);
    let amp=smoothstep(.02,.49,u);
    let phase=driveS()*2.16+3.4*u+j*2.24;
    p+=amp*vec3f(.136*sin(t+u*3.4),.161*sin(t+3.94*u),.19*cos(u*3.5+t));
    let bend=rotS(p.xy,.108*sin(phase)*smoothstep(.02,.62,u));
    return vec3f(bend*(1.+.105*(1.-smoothstep(.08,.47,onsetS()))-.062*arrivalS()),p.z);
}
fn firstRay(j:f32,u:f32,y:f32,seed:f32){
    if(AGE>.48){return;}
    let lane=floor(j/8.);
    let loose=lane>=3.;
    let k=j-lane*8.;
    let birth=select(max(0.,launchS(lane)-.048)+.044*seed,.036*seed,loose);
    let dur=select(.167+.044*hashS(j+10.),.113+.054*seed,loose);
    let q=saturate((AGE-birth)/dur);
    let a=j*2.39996+.51;
    let head=select(.75+.18*seed,.91,loose)*(1.-q*(.77+.23*q));
    let t=head+u*(.32+.22*hashS(j+1.));
    var rayPos:vec3f;
    var tangent:vec3f;
    if(loose){
        let angle=a+t*.21;
        tangent=vec3f(cos(angle),sin(angle),.31*seed-.13);
        rayPos=tangent*t*(1.65+1.29*seed);
    }else{
        let arc=min(t,1.04);
        let offset=vec3f(cos(a),sin(a),.34*cos(2.*a))*(.19+.36*seed);
        rayPos=inflow(arc,lane)+arc*offset;
        tangent=inflow(arc+.002,lane)-inflow(arc-.002,lane)+.004*offset;
    }
    let side=normalize(vec2f(-tangent.y,tangent.x)+vec2f(1.e-6));
    let radius=select(.027+.021*hashS(j+24.),.016,loose)*(1.-.76*u);
    wS+=frameS*(rayPos+vec3f(side*y*radius,0.));
    let gate=smoothstep(.0,.095,q)*(1.-smoothstep(.79,1.,q))*(1.-smoothstep(.78,1.02,t));
    uvS=vec4f(u,y,gate*select(1.,.61,loose)*(.69+.63*seed),k);
}

fn mote(u:f32,j:f32) -> vec3f {
    let a=j*2.39996;
    let seed=hashS(j+2.17);
    let r=(.75+2.88*seed)*u;
    let phi=a+(u-.1)*(.35+.61*hashS(j+7.6))+.11*u*sin(u*4.+AGE*1.3+a);
    var p=vec3f(cos(phi),sin(phi),.85*hashS(j+12.7)-.28)*r;
    if(j<18.){p=inflow(u,j-3.*floor(j/3.))+u*vec3f(sin(a),cos(a),0.)*.48;}
    if(j>=177.){
        let arc=a+(.48+.32*seed)*u+.09*sin(3.7*u+a);
        let dist=(1.28+1.93*seed)*u*(1.-.91*PUSH);
        return vec3f(cos(arc),sin(arc),.56*hashS(j+5.2)-.1)*dist;
    }
    if(j>=57.){
        let group=floor((j-57.)/10.);
        let side=group-3.*floor(group/3.);
        let angle=2.39*j+1.4*driveS()+u*1.8;
        let radius=(.18+.55*seed)*smoothstep(.004,.71,u);
        p=inflow(min(1.1,u),side)+vec3f(cos(angle),sin(angle),.44*sin(angle))*radius;
    }
    return p;
}
fn gatherVertex(kind:f32,j:f32,u:f32,y:f32,widthScale:f32){
    if(kind<.5){
        let k=1.-.94*PUSH;
        let t=u*k;
        var p=inflow(t,j);
        let tangent=normalize(inflow(t+.001,j)-inflow(t-.001,j));
        let side=normalize(vec3f(-tangent.y,tangent.x,0.));
        let binorm=cross(tangent,side);
        var f=.67*sin(t*5.2+driveS()*2.4+j*3.07)+.23*cos(t*3.8-AGE+j);
        var width=(.018+.45*pow(saturate(t*1.81),.71))*(.96+.123*sin(t*5.1+AGE*2.6+j*4.1))*(.82+.18*POWER)*(1.-.57*PUSH);
        width*=.92+.24*packetS(t,j)+.32*bowS(t,j);
        width*=mix(.41+.59*smoothstep(-.018,.155,u-leadS(j)),1.,smoothstep(.41,.6,onsetS()));
        if(velvetS){width=width*2.04+.082; f*=.72;}
        width*=widthScale;
        p+=width*y*(side*cos(f)+binorm*(sin(f)+.23*y));
        wS+=frameS*p;
        uvS=vec4f(u,y,t,f);
        auxS.x=k;
    }else{
        let seed=hashS(j+17.34);
        let speed=.44+seed*.4;
        var x=fract(speed*driveS()+hashS(j+3.97));
        let freeSpark=j>=177.;
        if(freeSpark){x=fract((.45+seed*.39)*driveS()+hashS(j+6.71));}
        else if(j>=57.){let group=floor((j-57.)/10.); x=fract(driveS()+group*.269+.17*seed);}
        var r=(1.-x)*(1.+.46*x);
        let v=select(u,0.,kind<2.5);
        let groupID=max(0.,floor((j-57.)/10.));
        let laneID=groupID-3.*floor(groupID/3.);
        let front=leadS(laneID);
        let laneAge=AGE-launchS(laneID);
        let train=j>=57. && !freeSpark && laneAge<.264;
        let tip=front+.136*seed+.047*hashS(j+3.)-max(0.,laneAge-.192)*1.67;
        r=select(r,max(0.,tip),train);
        let q=r+select(select(.14,.053,j>=57.)+.173*hashS(j+5.6),.064+.096*seed,freeSpark)*v;
        let p=mote(q,j);
        let axis=normalize(mote(q+.001,j).xy-p.xy+vec2f(1.e-6));
        var life=smoothstep(0.,.18,x)*smoothstep(.001,.087,r)*(1.-PUSH);
        if(freeSpark){ life*=smoothstep(.295,.518,AGE)*(.72+.28*cos(18.*AGE+6.28*seed)); }
        else if(j>=57.){
            life=select(life*smoothstep(.264,.322,laneAge),smoothstep(.0,.076,laneAge)*smoothstep(.007,.158,r)*(1.-smoothstep(.218,.264,laneAge)),train);
        }
        if(j<57.){life*=smoothstep(.015,.165,r-leadS(0.)+.11);}
        var scale=(.38+.61*seed)*(.51+.54*smoothstep(.05,.61,r))*select(1.,.53,j>=57.);
        if(freeSpark){scale=(.46+.49*seed)*(.6+.43*smoothstep(.03,.5,r));}
        wS+=frameS*p;
        if(kind<2.5){wS+=eyeQuad(vec2f(2.*u-1.,y)*(.068*scale));}
        else{wS+=eyeQuad(vec2f(-axis.y,axis.x)*y*.009*scale*(1.-.83*u));}
        uvS=vec4f(u,y,life,seed);
    }
}

// Pulsed paired gusts and two contracting, tilted intake wavefronts.
fn gustVertex(j:f32,u:f32,y:f32,widthScale:f32){
    let last=j>=6.;
    let lane=select(floor(j*.5),j-6.,last);
    let twin=select(j-2.*lane,0.,last);
    let wave=gustClockS();
    let cycle=select(floor(wave),7.,last);
    let key=cycle*4.+lane;
    let seed=hashS(key+13.76);
    let spread=hashS(key+2.14);
    let delay=.079*lane+.024*twin+.027*seed;
    let age=select(fract(wave)-delay,PUSH-.049*lane,last);
    let travel=select(.335+.053*spread,.68,last);
    let trail=select(.145+.032*seed,.246,last);
    if(age<=0. || age>=travel+trail || (!last && (PUSH>.73 || (lane>1.5 && seed<.38)))){return;}
    let q=saturate((age-u*trail)/travel);
    let v=(1.-q)*(1.+.44*q);
    let chirality=select(1.,-1.,hashS(key+5.7)<.5);
    let sweep=chirality*(.53+.55*seed);
    var az=select(select(select(5.18,1.72,spread>.5),3.42,lane<1.5),-.16,lane<.5);
    az+=(hashS(key+9.73)-.5)*select(1.07,.83,lane<.5)+chirality*.094*twin;
    let angle=az+sweep*(1.-v)*(1.-.31*v);
    let ray=vec2f(cos(angle),sin(angle));
    let perp=vec2f(-ray.y,ray.x);
    let normal=normalize(perp+ray*(sweep*v*(1.31-.62*v)));
    let reach=select(2.45,3.28,lane<.5)*(.84+.28*spread);
    let r=v*reach*select(1.-.84*PUSH,1.13,last);
    let taper=sqrt(saturate(4.*u*(1.-u)))*(1.-.54*u);
    let width=(.173+.075*seed)*taper*smoothstep(.0,.21,r)*(1.-.71*twin)*widthScale;
    let xy=ray*r+normal*y*width;
    let depth=r*(.15+.33*spread)+.061*sin(3.14*v)*y;
    wS+=frameS*vec3f(xy,depth);
    var envelope=smoothstep(.01,.16,q)*(1.-smoothstep(.902,1.,q))*smoothstep(.086,.328,r);
    envelope*=select(1.-smoothstep(.15,.73,PUSH),1.-smoothstep(.885,1.,PUSH),last);
    uvS=vec4f(u,y,envelope*(1.-.35*twin),seed);
    auxS=vec2f(q,chirality);
}
fn intakeVertex(j:f32,u:f32,y:f32){
    let wave=driveS();
    var x=fract(wave+.47*j);
    let draw=saturate((onsetS()-.024)/.485);
    if(j<.5 && wave<1.){x=draw*.988;}
    let seed=floor(wave+.47*j);
    let a=TAU_S*u;
    let ray=vec2f(cos(a),sin(a));
    let phase=seed*2.4+j*2.71;
    let reach=1.-x*x*.61-x*.39;
    let r=.075+(1.32+.73*POWER+.94*(1.-smoothstep(.20,.58,onsetS())))*reach;
    let ripple=.055*cos(3.*a+phase+x*2.)+.034*sin(a*5.-4.*x+phase)+.013*sin(a*12.+5.*x);
    var b=ray*r*(1.+.27*y+ripple);
    if(velvetS){b+=ray*.27*y*r;}
    let angle=phase+(.41+.45*j)*x;
    let disk=rotS(b*vec2f(1.,.68+.12*sin(phase)),angle);
    let pos=vec3f(disk,r*(.22+ray.y*.49-.16*y));
    wS+=frameS*(pos*(1.-PUSH));
    uvS=vec4f(u,y,x,phase);
    auxS=rotS(ray,angle);
}

// The discharge uses separate grids for the first blades, nine along-beam sheets,
// a pressure wave, and outward travelling sparks.
fn blastVertex(j:f32,u:f32,y:f32,seed:f32,scale:f32){
    let travel=.16+.104*seed;
    let q=(FIRE-.036*hashS(4.71+j))/travel;
    if(q<=0. || q>=1.){return;}
    let x=saturate(q-u*(.27+.13*seed));
    let reach=(.91+1.68*hashS(j+7.33))*(1.-sqrS(1.-x))*scale;
    let az=j*2.39996+.14*seed+(.093+.168*seed)*x;
    let ray=vec2f(cos(az),sin(az));
    let width=(.038+.086*seed)*sqrt(saturate(u*(1.-u)*4.))*(1.-q*.61);
    let pos=ray*(.183+reach)+vec2f(-ray.y,ray.x)*y*width;
    let z=.12+reach*(.11+.64*seed-.32*ray.y);
    wS+=frameS*vec3f(pos,z);
    uvS=vec4f(u,y,smoothstep(0.,.11,x)*(1.-smoothstep(.45,1.,q)),seed);
}
fn streamPoint(d:f32,j:f32,twist:f32) -> vec3f {
    let seed=j*2.394;
    let t=FIRE*1.13;
    let amp=(.39+.54*smoothstep(0.,5.,d))*mix(.42,1.,smoothstep(.08,1.32,d));
    let a=seed+d*.222*twist-2.86*t+.19*sin(d*.61-4.22*t+seed);
    var width=amp*(.72+.13*sin(.68*d-4.4*t+j)+.046*cos(1.28*d-6.72*t+seed));
    width*=select(.81,1.31,j>5.5);
    return vec3f(width*cos(a),width*sin(a),d);
}
fn pressureVertex(kind:f32,j:f32,u:f32,y:f32,spanX:f32,shape:vec4f){
    let t=max(0.,FIRE);
    if(kind<4.5){
        let reach=spanX*saturate(.013+t/.12);
        let d=(exp2(log2(1.+reach*.38)*u)-1.)/.38;
        let forward=frameS[2];
        // Reflection across world Z reverses the source cross product.
        let side=normalize(cross(cameraS-wS,forward)+vec3f(1.e-6,1.e-6,-1.e-6));
        let cone=smoothstep(.025,select(select(.51+.16*hashS(j),.64,j==1.),.32,j==0.),d);
        var baseWidth=(.36+.21*smoothstep(.03,2.7,d)+min(1.35,d*.004))*(.21+.79*TAIL);
        let front=gauss((d-54.*t)*.48)*exp(-t*7.8);
        let open=mix(.87,1.,smoothstep(.08,1.93,d));
        let punch=exp(-t*5.2)*smoothstep(.0,.046,t);
        var diameter=1.+(1.08+.31*front+.27*punch)*open;
        if(j<1.5){diameter*=1.+.095*open;}
        diameter*=shape.x;
        baseWidth*=mix(select(select(.31,.44,j==1.),.82,j==0.),1.,cone)*diameter;
        if(velvetS){baseWidth*=2.82;}
        if(j<1.5){
            wS+=forward*d+side*y*baseWidth*select(2.6,1.36,j==0.);
        }else{
            let p=streamPoint(d,j,shape.z);
            let scale=select(.71,.29,j>5.5)*baseWidth;
            wS+=frameS*vec3f(p.xy*(diameter*shape.y*(.19+.81*TAIL)),p.z)+side*scale*y;
        }
        uvS=vec4f(d,y,u,1.-smoothstep(.91,.997,u));
        auxS.x=front;
    }else if(kind<5.5){
        let a=u*TAU_S;
        let ray=vec2f(cos(a),sin(a));
        if(t>=.76){return;}
        let k=saturate(t/.86);
        let r=(.26+3.72*(1.-pow(abs(1.-k),2.14))+.76*(1.-exp(-t*28.))*exp(-t*5.1))*shape.w;
        let crinkle=.014*sin(9.*a+t*9.)+.017*sin(6.*a-t*7.)+.007*sin(24.*a+3.*t);
        var radius=r*(1.+y*.34+crinkle)+.027*sin(a*17.+y*4.-t*7.);
        if(velvetS){radius+=.297*y*r;}
        let plane=radius*ray;
        let z=.27+t*2.3-.64*plane.y+.30*plane.x-.22*y*r+.061*cos(5.*a+t*8.);
        wS+=frameS*vec3f(plane,z);
        uvS=vec4f(u,y,r,t);
        auxS=ray;
    }else{
        let a=j*2.39996;
        let h=hashS(j+1.22);
        let onset=hashS(j+13.5)*.16;
        let life=.21+.66*hashS(j+19.36);
        let x=saturate((t-onset)/life);
        let r=.15+(.46+hashS(j+37.14))*(1.-pow(abs(1.-x),2.2))*3.26*shape.w;
        let dir=vec2f(cos(a),sin(a));
        let z=.1+(hashS(j+4.78)-.32)*3.3*x;
        let len=.019+.158*h*h*(1.-x);
        wS+=frameS*vec3f(dir*(r+len*(2.*u-1.))+vec2f(-dir.y,dir.x)*y*.021,z);
        uvS=vec4f(u,y,smoothstep(.001,.15,x)*(1.-smoothstep(.26,1.,x)),h);
    }
}
`
);

// gallery:silk.ts
var heat = (
  /* wgsl */
  `
fn heatS(value:f32) -> vec3f {
    let v=max(0.,value);
    return v*vec3f(1.,.261,.038)+v*smoothstep(.42,5.,v)*vec3f(.04,.29,.175);
}
fn clipSolar(c:vec4f, distanceToEye:f32, near:f32, visibility:f32) -> vec4f {
    let fade=smoothstep(near+.04,near+.49,distanceToEye);
    // Compensate for the shared linear-sRGB filmic curve. Keep the low
    // copper shadow subdued while lifting the blue scatter of hot silk.
    let amber=max(c.r-c.b,0.);
    let crest=smoothstep(.04,.65,amber);
    let rgb=c.rgb+amber*vec3f(mix(-.22,-.012,crest),.023,mix(.060,.044,crest));
    let launch=select(0.,1.-smoothstep(.012,.27,FIRE),FIRE>=0.);
    let grade=vec3f(1.)-launch*vec3f(.111,.058,.121);
    let peak=smoothstep(.88,2.7,c.r);
    let adjusted=rgb*grade*mix(vec3f(1.),vec3f(.99,1.,.948),peak);
    return min(vec4f(adjusted*visibility,c.a)*fade,vec4f(26.,22.,18.,1.));
}
`
);
var velvet = (
  /* wgsl */
  `
fn copperFrag(tag:vec2f, coords:vec4f, aux:vec4f, clock:vec4f, span:vec4f, near:f32,
              visibility:f32, hazeTex:texture_2d<f32>, hazeSampler:sampler) -> vec4f {
    solarTime(clock,span);
    let k=tag.x;
    let j=tag.y;
    let u=coords.x;
    let y=coords.y;
    let x=coords.z;
    var uv:vec2f;
    var gate=1.;
    var falloff=0.;
    var glow=0.;
    var peak=0.;
    if(k<.5){
        uv=vec2f(x*.61+.41*AGE+.217*j,.37*y+.04*AGE);
        let haze=textureSample(hazeTex,hazeSampler,uv);
        let v=y+.12*(haze.r-.5);
        gate=RISE*(1.-PUSH)*(1.-smoothstep(.61,1.,u))*wakeS(u+.022,j);
        let rim=1.-smoothstep(.56,.98,abs(y));
        falloff=gauss(v*2.39)*rim*(.65+.47*haze.g);
        peak=packetS(x,j)+bowS(u,j);
        glow=gauss(v*2.08)*rim*(.68+.43*haze.r+.46*peak);
    }else if(k<1.5){
        let p=coords.xy;
        let r=length(p);
        uv=rotS(.58*p,AGE*.38)+vec2f(.024*AGE);
        let v=r+.06*(textureSample(hazeTex,hazeSampler,uv).r-.5);
        peak=select(beatS(),exp(-FIRE*6.),FIRE>=0.);
        gate=RISE*TAIL*(1.-smoothstep(.61,.997,r));
        if(FIRE<0.){gate*=min(1.,.18+nucleusS());}
        falloff=gauss(v*2.26);
        glow=gauss(v*2.42)*(.86+.38*peak);
    }else if(k<4.5){
        uv=vec2f(u*.053-.382*FIRE,y*.32);
        let h=y+.098*(textureSample(hazeTex,hazeSampler,uv).r-.5);
        gate=TAIL*coords.w*(1.-smoothstep(.6,.996,abs(y)))*smoothstep(.045,.87,u);
        falloff=gauss(h*2.21)*(1.+.16*gauss((abs(h)-.26)*6.1));
        glow=gauss(h*2.27)*(.54+.38*gauss((fract(.067*u-2.43*FIRE)-.61)*5.));
    }else{
        let intake=k>7.5;
        uv=vec2f(3.*u-.24*AGE,y*.37+.25*AGE);
        let v=y+.19*(textureSample(hazeTex,hazeSampler,uv).g-.48);
        gate=1.-smoothstep(.58,.986,abs(y));
        if(intake){gate*=RISE*(1.-PUSH)*smoothstep(.025,.23,x)*(1.-smoothstep(.78,.977,x))*.69;}
        else{gate*=1.-smoothstep(.2,.742,FIRE);}
        falloff=gauss(v*2.7)*.89;
        glow=gauss(v*2.23)*.76;
    }
    let dye=textureSample(hazeTex,hazeSampler,uv*.73+vec2f(.23));
    let soft=textureSample(hazeTex,hazeSampler,uv*1.7+.12*dye.rg);
    let low=saturate(.74*dye.r+.36*soft.g);
    let alpha=gate*falloff*(.68+.23*low);
    let wine=mix(vec3f(.052,.0017,.012),vec3f(.157,.009,.007),low);
    let copper=vec3f(.142,.014,.0025)*glow*gate*(.28+.75*low);
    return clipSolar(vec4f((wine*alpha+copper)*vec3f(.87,.95,.86),saturate(alpha)),aux.w,near,visibility);
}
${weaveTime}
${heat}
`
);
var gather = (
  /* wgsl */
  `
fn gatherFrag(coords:vec4f, j:f32, A:texture_2d<f32>, S:sampler, B:texture_2d<f32>, T:sampler) -> vec4f {
    let u=coords.x;
    let y=coords.y;
    let t=coords.z;
    let flow=driveS()*.69;
    var q=vec2f(t*.46+flow+j*.353,.5+y*.48);
    let jit=j*.414;
    let n=textureSample(A,S,vec2f(q.x*.52+jit,q.y*.175+.036*AGE));
    q.y+=.088*(n.r-.49)+.012*(n.g-.5);
    let texA=textureSampleBias(B,T,q,.76);
    let texB=textureSampleBias(B,T,vec2f(q.x*.69+jit+.126*AGE,1.-q.y+.04*n.r),1.15);
    let light=2.66*pow(abs(texA.r),3.42)+.46*pow(abs(texA.g),2.89)+.57*pow(abs(texB.a),3.72)+.046*texA.b;
    let glimmer=.58+.42*smoothstep(.19,.8,n.r);
    var a=heatS(light*glimmer*1.58)+vec3f(.031,.017,.004)*texB.b;
    let crest=packetS(t,j);
    let chase=packetS(t+.092,j);
    let phase=t*5.7+driveS()*3.08+j*4.4;
    let fold=.236*sin(phase)+.068*cos(t*3.71+AGE*3.45+j);
    let axis=y-fold;
    let fibre=textureSample(A,S,vec2f(t*.31+flow*.74,.14*y+j*.32));
    let lane=gauss((axis+.061*(fibre.r-.5))*27.)+.63*gauss((axis-.13-.075*cos(phase))*52.);
    let pilot=bowS(u,j);
    a+=heatS((.58+crest*1.65+pilot*2.18)*lane+.11*gauss(axis*5.3)*(.61+fibre.r));
    let gate=(1.-smoothstep(.68,1.,abs(y)))*(1.-smoothstep(.77,1.,u));
    var pulse=.82+.126*cos(AGE*8.1+u*5.2+j*3.7)+1.27*crest+.46*chase;
    pulse=mix(1.57+2.3*pilot,pulse,smoothstep(.185,.317,AGE-launchS(j)));
    let streak=gauss(axis*5.8)*crest+gauss((axis+.22)*14.)*chase;
    a+=heatS((.35+.69*fibre.r)*streak+pilot*(.43*gauss(y*3.6)+.69*gauss(axis*6.4)));
    let amp=(1.06+2.35*gauss(t*9.))*(.74+.66*POWER)*pulse*select(1.,.78,j>1.5);
    let edge=gauss((abs(y+.052*sin(phase))-.57-.088*cos(AGE*2.3+u*5.8))*57.);
    a+=heatS(edge*pow(abs(.5+.5*cos(6.*t+5.*AGE+j)),2.)*.58);
    let veil=gate*RISE*(1.-PUSH*.81)*wakeS(u,j);
    let ink=veil*gauss(y*1.55)*(.14+.14*fibre.r+.05*crest);
    let copper=vec3f(.182,.004,.011)*(.23+.63*fibre.g+fibre.b);
    var color=a*amp*veil;
    color/=1.+.064*color.r;
    color*=mix(vec3f(1.,.48,.42),vec3f(1.,.96,.91),smoothstep(.22,2.8,color.r));
    return vec4f(color+copper*ink,ink);
}
`
);
var core = (
  /* wgsl */
  `
fn heart(xy:vec2f,projectedAxis:vec2f,A:texture_2d<f32>,S:sampler,B:texture_2d<f32>,T:sampler) -> vec4f {
    let t=AGE*3.24;
    let r=length(xy);
    let a=atan2(xy.y,xy.x+1.e-6)/TAU_S+.5;
    var hot=heatS(9.*gauss(r*18.)+2.7*gauss(r*10.)+.31*gauss(r*4.6)+.056*gauss(r*1.65));
    hot+=vec3f(1.,.7,.38)*1.7*gauss(r*22.);
    if(FIRE>=0.){
        let blow=exp(-8.82*FIRE);
        let q=rotS(xy,-.09);
        let flare=gauss(q.y*81.)*gauss(q.x*2.34)+gauss(q.y*12.)*gauss(q.x*1.76)*.21;
        let size=.521+.058*blow+.011*sin(17.2*FIRE);
        let p=xy/size;
        let slope=length(projectedAxis);
        let axis=projectedAxis/max(.0001,slope);
        let along=dot(p,axis);
        let across=dot(p,vec2f(-axis.y,axis.x));
        let visible=smoothstep(.018,.17,slope);
        let join=visible*smoothstep(-.29,.69,along);
        let shellP=p-axis*max(0.,along)*join*.73;
        let d=length(shellP)+.19*join*smoothstep(.03,1.49,along);
        let h=sqrt(saturate(1.-d*d));
        let surface=shellP*(1.-.28*h)-axis*join*(FIRE*.83);
        let veins=textureSample(A,S,rotS(surface*.46,.94*FIRE)+vec2f(-.72,.37)*FIRE);
        let lens=textureSample(A,S,rotS(surface*.28,2.1*h-FIRE)+vec2f(.43,-.18)*FIRE+.087*veins.rg);
        let rim=d+.043*(veins.r-.5)+.036*(lens.g-.5);
        let body=1.-smoothstep(.86,1.04,rim);
        let facing=saturate(.51+.36*p.y-.28*p.x+.41*(veins.r-.5));
        let caustic=gauss((rim-.92-.048*sin(a*TAU_S*3.+FIRE*7.))*38.);
        let band=gauss((rim-.803+.19*(lens.r-.5))*18.);
        let glint=gauss((rim-.98)*17.)*(.27+3.*facing)+caustic*(.4+2.12*lens.r);
        var sphere=heatS(body*(.17+.35*h+.74*facing*veins.b+.96*band*veins.g)*(1.-.83*join)+glint*(1.-.69*join));
        let core=length(p-axis*max(0.,along)*join*.69);
        sphere+=(vec3f(1.,.74,.38)*gauss(core*2.6)*3.25+heatS(gauss(core*1.94)*3.15))*(1.-.83*join);
        sphere+=vec3f(.72,.159,.013)*gauss((d-1.)*3.63)*(.32+.87*facing)*(1.-.74*join);
        let lip=abs(across)+.054*(veins.g-.5)-mix(.91,.60,smoothstep(0.,1.46,along));
        sphere+=heatS(join*(.33+.89*lens.g)*gauss(lip*17.))*(1.-smoothstep(.84,1.47,along));
        hot=hot*(.56+.76*blow)+sphere*(.90+.22*blow)+heatS((.17+1.76*blow)*flare+blow*gauss(r*2.64)*.28);
        hot/=1.+.057*hot.r;
        let fade=1.-smoothstep(.74,1.,r);
        return vec4f(hot*TAIL*fade,.91*body*TAIL*(1.-.99*join)*fade);
    }
    var plasma=vec3f(0.);
    for(var k=0;k<2;k++){
        let j=f32(k);
        let p=rotS(xy,2.6*j+select(-1.13,.82,k==0)*t);
        let n=textureSample(A,S,.73*p+vec2f(.23*j+.05*t));
        let z=r+.088*(n.r-.5)+.028*(n.g-.47);
        let b=vec2f(a*(1.+j)+.31*t-z*(.46+.42*j),.5+z*.86+.18*n.r);
        let l=textureSampleGrad(B,T,b,dpdx(p)*.86,dpdy(p)*.86);
        var ridges=pow(abs(l.r),4.1)*12.9+1.84*pow(abs(l.a),4.6)+n.b*n.b*1.03;
        let coils=rotS(xy,select(-1.,1.,k==0)*r*8.+t*select(-1.1,.92,k==0));
        let flame=textureSample(A,S,.52*coils+vec2f(.17*n.r+.17*j));
        ridges+=gauss((z-.262-.088*sin(TAU_S*a*3.+t*3.+j*3.7))*147.)*(.36+n.r);
        ridges+=gauss((flame.r-.57)*94.)*1.86+flame.b*flame.b*.58+5.84*pow(abs(flame.a),4.77);
        let filament=.331+.071*sin(TAU_S*a*2.+t*1.34+2.3*j)+.035*cos(TAU_S*a*5.-t);
        ridges+=gauss((r-filament)*262.)*(1.26+3.4*flame.g);
        plasma+=heatS(ridges*(.34+.74*n.r))*(1.-smoothstep(.29,.54,z));
        plasma+=heatS((gauss((z-.412)*248.)*1.49+.21*gauss((z-.405)*43.))*saturate((n.r-.24)*2.8));
    }
    hot+=plasma*(.72+.45*POWER);
    hot+=heatS((.25+.36*POWER)*gauss(r*3.7)+.88*gauss((r-.46+.38*fract(AGE*2.52))*53.)*gauss((fract(AGE*2.52)-.51)*3.8));
    let pulse=beatS();
    let shell=gauss((r-.484)*6.26)*(.22+.11*cos(a*18.85+AGE*9.))*RISE;
    let shadow=vec3f(.16,.0034,.017)*shell;
    hot*=vec3f(1.,.72,.63)+vec3f(.47,.58,.46)*pulse;
    return vec4f(shadow+hot*RISE*nucleusS()*(1.+.58*PUSH)*(1.-smoothstep(.73,1.,r)),shell);
}
`
);
var pressure = (
  /* wgsl */
  `
fn streamFrag(coords:vec4f, front:f32, j:f32, A:texture_2d<f32>, S:sampler, B:texture_2d<f32>, T:sampler) -> vec4f {
    let t=FIRE;
    let z=coords.x;
    let y=coords.y;
    let s=z*.052-t*2.76;
    let rise=gauss((fract(.067*z-t*2.43)-.61)*4.84);
    let k=(1.01+.38*rise+.74*exp(-t*10.)+.41*front)*TAIL*coords.w;
    let n=textureSample(A,S,vec2f(s*.85,.5+.27*y+j*.23));
    let l=textureSampleBias(B,T,vec2f(s*.65+.091*j,.5+y*.46+.067*(n.r-.5)),.67);
    let v=y+.064*(n.r-.5)+.015*(n.g-.5);
    var col=vec3f(0.);
    if(j==0.){
        let body=gauss(v*3.85)*(.153+.65*n.a+1.31*l.g*l.g);
        let mouth=smoothstep(.10,.42,z)*(1.-smoothstep(1.18,7.65,z));
        let flare=mouth*mix(1.,.57,smoothstep(.36,2.74,z));
        let halfCore=1./18.2+.137*flare*(.96+.057*rise+.058*l.g);
        let core=gauss(v/halfCore)*(2.22+2.46*l.r);
        let shoulder=.103*flare;
        let inner=gauss((v-.165+.045*n.r-shoulder)*43.)+gauss((v+.135-.038*n.b+shoulder)*48.);
        let lanes=vec2f(.136*z-4.51*t,.23*y+.117*n.r);
        let streak=textureSample(A,S,lanes);
        let edge=abs(v)-.296+.093*streak.r-.097*front-.069*flare;
        var lineGlow=gauss(edge*38.)*(.11+1.94*streak.b+1.36*front);
        lineGlow+=gauss((edge-.107+.05*n.g)*61.)*(.27+2.41*streak.a)*rise;
        let crest=gauss((abs(v)-.385+.093*streak.g)*29.)*pow(saturate(streak.a+.25*l.g),3.);
        col=heatS(body+core+inner*(.56+2.63*l.a)+lineGlow+crest*(.41+1.42*rise+1.83*front))+vec3f(1.,.81,.55)*gauss(v*29.)*.63;
    }else if(j==1.){
        let haze=gauss(v*2.16)*(.021+.041*l.b+.037*n.a);
        col=heatS(haze+gauss(y*2.4)*2.68*pow(abs(l.a),4.));
    }else{
        var f=(3.01*pow(abs(l.r),4.2)+1.81*pow(abs(l.g),4.4)+.025*l.b+1.75*pow(abs(l.a),4.5))*(.29+1.4*n.r);
        f+=gauss((v+.107*sin(s*4.6+j))*31.)*(.39+1.35*n.a);
        col=heatS(f)*(.21+.79*smoothstep(.03,1.5,z))*(1.-smoothstep(16.,46.,z));
    }
    let root=select(select(smoothstep(.088,.48+.31*hashS(j),z),smoothstep(.09,.78,z),j==1.),smoothstep(.026,.235,z),j==0.);
    col*=k;
    col/=1.+.052*col.r;
    return vec4f(col*root*(1.-smoothstep(.75,1.,abs(y))),0.);
}
fn pressureFrag(coords:vec4f, aux:vec4f, screen:vec2f, gap:f32,
                A:texture_2d<f32>, S:sampler, B:texture_2d<f32>, T:sampler, scene:texture_2d<f32>, sceneS:sampler) -> vec4f {
    let x=coords.x;
    let y=coords.y;
    let t=FIRE;
    let life=1.-smoothstep(.19,.76,t);
    let q=vec2f(x*4.-.77*t,.386*y-1.08*t);
    let slow=textureSample(A,S,q*.5);
    let n=textureSample(A,S,q+slow.rg*.152);
    let curls=textureSample(A,S,vec2f(12.*x+.114*t,y*.71-t*1.31)+.12*n.rg);
    let v=y+(slow.r-.5)*.23+(n.r-.5)*.22+(curls.r-.5)*.091;
    let hot=textureSample(B,T,vec2f(x*5.+t*.96,.49+v*.87+.062*curls.a));
    let strands=(pow(abs(hot.r),3.8)*3.3+pow(abs(hot.a),3.7)*2.4+.074*hot.b)*gauss(v*3.3);
    var front=gauss((v+.085*(n.b-.5))*109.)*5.06+gauss(v*21.)*.31;
    front+=gauss((v+.086*(curls.r-.5))*154.)*2.86*curls.g;
    let breakup=saturate((n.r*.54+curls.g*.28+slow.g*.33-.31+.21*curls.b)*3.84-t*.91);
    var density=life*(1.-smoothstep(.68,.98,abs(y)));
    let filaments=(strands+front)*breakup*(.27+1.91*n.a+.58*curls.b);
    let mist=(.024+.46*curls.g*curls.g+.12*n.b)*gauss((v+.12)*2.2)*(.43+.78*slow.g);
    density*=smoothstep(.0,.22,gap);
    let bend=aux.xy*vec2f(.56,1.)*(.023*gauss(v*6.)+.019*mist)*(1.-t);
    let d=saturate(gauss(v*5.)*.55+mist*.62)*density;
    let back=textureSampleLevel(scene,sceneS,saturate(screen+bend),0.).rgb;
    let wisps=textureSample(A,S,vec2f(24.*x+v*.39+.14*n.a,v*.32-.84*t));
    let eject=gauss((v+.24)*2.4)*pow(abs(wisps.b),2.)*saturate(n.g+.3*curls.g-.32);
    let radial=gauss((v+.34)*2.8)*pow(abs(wisps.a),3.5)*smoothstep(.06,.24,t);
    let dust=gauss((wisps.r-.55)*68.)*pow(abs(curls.b),3.8)*gauss(v*2.86);
    var glow=heatS(1.44*filaments+eject*3.66+.46*radial+dust*9.)+vec3f(1.12,.79,.49)*mist;
    glow*=1.+.56*gauss((t-.16)*9.);
    return vec4f(glow*density+d*back,d);
}
`
);
var silk = (
  /* wgsl */
  `
fn solarFrag(tag:vec2f, coords:vec4f, aux:vec4f, clock:vec4f, span:vec4f, near:f32,
        visibility:f32, A:texture_2d<f32>, S:sampler, B:texture_2d<f32>, T:sampler,
        scene:texture_2d<f32>, sceneS:sampler, screen:vec2f, eyeDepth:f32) -> vec4f {
    solarTime(clock,span);
    let k=tag.x;
    let j=tag.y;
    let p=coords.xy;
    let u=p.x;
    let y=p.y;
    let x=coords.z;
    let seed=coords.w;
    var outC=vec4f(0.);
    if(k<.5){
        outC=gatherFrag(coords,j,A,S,B,T);
    }else if(k<1.5){
        outC=heart(p,aux.xy,A,S,B,T);
    }else if(k<3.5){
        let r=length(vec2f(u*2.-1.,y));
        var light:vec3f;
        if(k<2.5){
            light=heatS(9.*gauss(r*9.)+2.1*gauss(r*5.)+.28*gauss(r*2.5))+vec3f(1.,.77,.45)*3.*gauss(r*11.);
        }else{
            light=heatS(1.17*pow(abs(1.-saturate(u)),2.2)*gauss(y*2.1));
        }
        outC=vec4f(light*x*(.54+seed)*RISE,0.);
    }else if(k<4.5){
        outC=streamFrag(coords,aux.x,j,A,S,B,T);
    }else if(k<5.5){
        if(FIRE<.76){outC=pressureFrag(coords,aux,screen,eyeDepth-aux.w,A,S,B,T,scene,sceneS);}
    }else if(k<6.5){
        let b=gauss(y*4.4)*gauss((u-.6)*4.7)*x*1.06;
        outC=vec4f(heatS(b*(.48+5.4*pow(abs(seed),2.6))),0.);
    }else if(k<7.5){
        let r=length(p);
        let flare=gauss(y*51.)*gauss(u*2.1);
        var v=gauss(r*7.7)*9.4+gauss(r*3.8)*2.07+.177*gauss(r*1.7)+flare*1.44;
        v*=(.89+1.43*beatS()+PUSH*.91)*nucleusS();
        if(PUSH>0.){
            let pinch=smoothstep(.23,.97,PUSH);
            let arc=.68-.27*pinch+.074*sin(atan2(y,u+1.e-6)*3.+4.*PUSH);
            v+=smoothstep(.08,.55,PUSH)*(2.45*gauss((r-arc)*42.)+.62*gauss((r-arc)*9.)+3.4*pinch*flare);
        }
        outC=vec4f((heatS(v)+vec3f(1.,.91,.61)*gauss(r*10.)*2.09)*RISE*(.86+.2*POWER)*(1.-smoothstep(.71,1.,r)),0.);
    }else if(k<8.5){
        let a=u*TAU_S;
        let q=vec2f(u*2.+seed+.22*x,y*.29+.35*x);
        let n=textureSample(A,S,q);
        let vort=textureSample(A,S,2.*q+.24*n.rg);
        let v=y+.155*(n.r-.5)+.045*(vort.r-.5)+.026*(vort.g-.5);
        let membrane=textureSample(B,T,vec2f(u*2.+.18*seed+.37*x,.5+.74*v));
        let arc=saturate(.32+.44*cos(3.*a+seed-x*1.56)+.45*sin(2.*a+2.*seed+x*2.)+.71*(n.g-.5));
        var gate=smoothstep(.03,.25,x)*(1.-smoothstep(.81,.972,x))*(1.-smoothstep(.6,.99,abs(y)))*RISE*(1.-PUSH);
        gate*=1.+1.03*(1.-smoothstep(.36,.62,AGE));
        let rim=gauss(v*59.)*(.28+1.44*vort.b)+gauss((v-.142)*124.)*vort.a;
        let curl=pow(abs(membrane.r),3.)*2.4+pow(abs(membrane.a),4.)*3.1;
        let energy=(rim*1.91+curl*gauss(v*2.77)+.072*gauss(v*5.))*arc*(.28+1.47*x)*gate;
        let haze=gate*gauss((v-.17)*2.52)*(.047+.195*n.r+.14*arc)*(.76+.24*POWER);
        let bend=aux.xy*vec2f(.56,1.)*(.023*gauss(v*4.5)+.01*n.r)*(1.-x);
        let base=textureSampleLevel(scene,sceneS,saturate(screen-bend),0.).rgb;
        let dye=vec3f(.134,.005,.014)*(.45+vort.g*.68)+base*vec3f(.37,.092,.13);
        outC=vec4f(heatS(energy)+haze*dye,haze);
    }else if(k<9.5){
        let axis=gauss(y*6.3);
        let head=gauss((u-.088)*12.);
        let envelope=smoothstep(.0,.086,u)*sqrS(1.-u)*x;
        var filament=heatS(axis*(2.9+4.6*head)+gauss(y*2.19)*(.24+head*.83));
        filament+=vec3f(1.,.88,.59)*head*axis*3.;
        outC=vec4f(filament*envelope,0.);
    }else if(k<10.5){
        let q=aux.x;
        let n=textureSample(A,S,vec2f(.43*u+.21*q+seed,.18*y+.24*q));
        let v=y+.18*(n.r-.5)+.19*aux.y*sin(5.83*u+seed+q*2.6);
        let film=textureSample(B,T,vec2f(u*.53+q*.26+seed,.5+.45*v));
        let gate=x*smoothstep(.0,.103,u)*(1.-smoothstep(.48,1.,u))*(1.-smoothstep(.68,.99,abs(y)));
        let head=gauss((u-.21)*6.1);
        let edge=gauss((v-.29*aux.y)*24.)*(.25+1.25*n.g);
        let spine=gauss(v*9.4)*(1.08+2.84*head+1.22*film.b);
        let fibres=(4.35*pow(abs(film.r),3.3)+2.8*pow(abs(film.a),3.8)+.42)*gauss(v*2.47);
        let glow=heatS(spine+edge+fibres)*(.77+.34*POWER);
        let ink=.48*gate*gauss(y*1.58);
        outC=vec4f(gate*glow+ink*vec3f(.119,.007,.003),ink);
    }else{
        let gate=smoothstep(.0,.12,u)*(1.-smoothstep(.39,1.,u))*x;
        let tip=gauss((u-.17)*8.1);
        let v=y+.17*sin(7.*u+.54*j);
        let glow=gauss(v*8.7)*(.92+1.69*seed+tip*2.24)+.27*gauss(v*2.34);
        outC=vec4f(heatS(glow)*gate,0.);
    }
    return clipSolar(outC,aux.w,near,visibility);
}
${weaveTime}
${heat}
${gather}
${core}
${pressure}
`
);

// gallery:mesh.ts
function gridRandom() {
  const m = 2147483647, pool = new Int32Array(56);
  let a = 161803398 - 1548, b = 1;
  pool[55] = a;
  for (let i = 1; i < 55; i++) {
    const j = 21 * i % 55;
    pool[j] = b;
    b = (a - b + m) % m;
    a = pool[j];
  }
  for (let k = 0; k < 4; k++) {
    for (let i = 1; i <= 55; i++) pool[i] = (pool[i] - pool[1 + (i + 30) % 55] + m) % m;
  }
  let x = 0, y = 21;
  return () => {
    x = x % 55 + 1;
    y = y % 55 + 1;
    pool[x] = (pool[x] - pool[y] + m) % m;
    return pool[x] / m;
  };
}
function grid(fire, under) {
  const positions = [], ids = [], indices = [];
  const random = gridRandom();
  function sheet(kind, count2, nx, ny, first = 0) {
    for (let j = 0; j < count2; j++) {
      const seed = random();
      for (let x = 0; x <= nx; x++)
        for (let y = 0; y <= ny; y++) {
          const k = positions.length / 3;
          positions.push(x / nx, y / ny, kind);
          ids.push(first + j, seed);
          if (x > 0 && y > 0) indices.push(k - ny - 2, k - 1, k, k - ny - 2, k, k - ny - 1);
        }
    }
  }
  if (under) {
    if (!fire) {
      sheet(8, 2, 144, 6);
      sheet(0, 3, 160, 10);
    } else {
      sheet(5, 1, 172, 8);
      sheet(4, 1, 170, 4);
    }
    sheet(1, 1, 1, 1);
  } else if (!fire) {
    sheet(8, 2, 208, 10);
    sheet(0, 3, 160, 10);
    sheet(1, 1, 1, 1);
    sheet(7, 1, 1, 1);
    sheet(3, 177, 18, 1);
    sheet(2, 177, 1, 1);
    sheet(9, 32, 28, 1);
    sheet(10, 9, 48, 4);
    sheet(3, 78, 18, 1, 177);
    sheet(2, 78, 1, 1, 177);
  } else {
    sheet(5, 1, 320, 28);
    sheet(4, 9, 192, 3);
    sheet(11, 23, 16, 2);
    sheet(1, 1, 1, 1);
    sheet(6, 428, 1, 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("solarId", new T.Float32BufferAttribute(ids, 2));
  g.setIndex(indices);
  return g;
}
async function atlas(file, width) {
  const r = await fetch(assetUrl("fx/qi/") + file + ".bin");
  if (!r.ok) throw new Error("Missing SolarWeave atlas " + file);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length !== width * 512 * 4) throw new Error("Bad SolarWeave atlas " + file);
  return bytes;
}
function texture2(bytes, width) {
  const tex = new T.DataTexture(bytes, width, 512, T.RGBAFormat, T.UnsignedByteType);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
function layer(name) {
  const m = new T.NodeMaterial();
  m.name = name;
  m.transparent = true;
  m.depthWrite = false;
  m.side = T.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.blending = T.CustomBlending;
  m.blendSrc = T.OneFactor;
  m.blendDst = T.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = T.ZeroFactor;
  m.blendDstAlpha = T.OneFactor;
  return m;
}
async function solarMesh(h) {
  const [a, b] = await Promise.all([atlas("SolarFold", 512), atlas("SolarSilk", 2048)]);
  const folds = texture2(a, 512), weave = texture2(b, 2048);
  const A = K.texture(folds), B = K.texture(weave);
  const clock = K.uniform(new T.Vector4()), span = K.uniform(new T.Vector4());
  const basis = K.uniform(new T.Matrix3()), origin = K.uniform(new T.Vector3());
  const intake = K.uniform(
    new T.Vector3(h.params.chargeSize ?? 1, h.params.intakeReach ?? 1, h.params.ribbonWidth ?? 1)
  );
  const dischargeShape = K.uniform(
    new T.Vector4(
      h.params.beamWidth ?? 1,
      h.params.coilSpread ?? 1,
      h.params.coilTwist ?? 1,
      h.params.blastRadius ?? 1
    )
  );
  const visibility = K.cameraPosition.y.lessThan(-0.01).and(K.cameraPosition.y.lessThan(origin.y.sub(1))).select(0.22, 1);
  const color = K.viewportTexture();
  color.value.magFilter = color.value.minFilter = T.LinearFilter;
  const attached = /* @__PURE__ */ new Set();
  const depth = h.renderer.samples > 1 ? null : K.viewportDepthTexture();
  const eyeDepth = depth ? K.perspectiveDepthToViewZ(depth, K.cameraNear, K.cameraFar).negate() : K.float(1e5);
  const vertex = K.wgslFn(surface);
  function material(under) {
    const m = layer(under ? "Qigong | copper penumbra" : "Qigong | solar silk");
    const id = K.attribute("solarId", "vec2");
    const param = K.attribute("position", "vec3");
    const result = vertex(
      param,
      id,
      clock,
      span,
      origin,
      basis,
      K.cameraWorldMatrix,
      K.float(under ? 1 : 0),
      intake,
      dischargeShape
    ).toVar();
    const world = result.mul(K.vec4(1, 0, 0, 0));
    const coords = K.varying(result.mul(K.vec4(0, 1, 0, 0)));
    const aux = K.varying(result.mul(K.vec4(0, 0, 1, 0)));
    const tag = K.varying(result.mul(K.vec4(0, 0, 0, 1)).xy).setInterpolation("flat");
    m.vertexNode = K.cameraProjectionMatrix.mul(K.cameraViewMatrix.mul(world));
    const params = [tag, coords, aux, clock, span, K.cameraNear, visibility, A, K.sampler(A)];
    m.fragmentNode = under ? K.wgslFn(velvet)(...params) : K.wgslFn(silk)(...params, B, K.sampler(B), color, K.sampler(color), K.screenUV, eyeDepth);
    return m;
  }
  const copper = material(true), main = material(false);
  function make(fire, under) {
    const mesh = new T.Mesh(grid(fire, under), under ? copper : main);
    mesh.name = under ? fire ? "Solar | backlight out" : "Solar | backlight in" : fire ? "Solar | pressure front" : "Solar | inflow";
    mesh.frustumCulled = false;
    mesh.renderOrder = under ? 3050 : 3052;
    mesh.visible = false;
    if (!under)
      mesh.onAfterRender = () => {
        attached.add(color.value);
        if (depth) attached.add(depth.value);
      };
    h.root.add(mesh);
    return mesh;
  }
  const charge = [make(false, true), make(false, false)];
  const discharge = [make(true, true), make(true, false)];
  return {
    clock: clock.value,
    span: span.value,
    basis: basis.value,
    origin: origin.value,
    eyeDepth,
    show(active, fire) {
      for (const m of charge) m.visible = active && !fire;
      for (const m of discharge) m.visible = active && fire;
    },
    dispose() {
      for (const m of [...charge, ...discharge]) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      copper.dispose();
      main.dispose();
      folds.dispose();
      weave.dispose();
      for (const texture8 of attached) texture8.dispose();
      attached.clear();
    }
  };
}

// gallery:seam.ts
var incision = (
  /* wgsl */
  `
fn incision(data:vec3f,params:vec4f,dist:f32,tex:texture_2d<f32>,rep:sampler) -> vec4f {
    let age=params.x;
    let wrapped=params.y<0.;
    let a=saturate(age/select(2.6,2.4,wrapped));
    let seed=params.z;
    let angle=atan2(data.y,data.x);
    let uv=vec2f(.5+angle*abs(params.y),data.z);
    let depth=textureSample(tex,rep,select(vec2f(.5,data.z),uv,wrapped)).r;
    let nuv=1.7*uv+seed*vec2f(3.71,1.93);
    let n=textureSample(tex,rep,nuv).a;
    let n2=textureSample(tex,rep,nuv*2.3+vec2f(.37)).a;
    let flash=exp(-age*9.);
    let shrink=smoothstep(.30,.95,a);
    let th=mix(.2,.3,saturate(age/.25))+.56*shrink;
    let e=smoothstep(th,th+.10,depth+(n-.5)*(.10+.5*shrink))*(1.-smoothstep(.86,.97,a));
    let core=smoothstep(th+.16,th+.34,depth)*.85*mix(1.,.35,shrink);
    let breathe=1.-.3*(.5+.5*sin(params.w*(7.+5.*seed)+seed*40.+n2*9.))*saturate(age*3.);
    let hue=select(vec3f(1.,.52,.12),vec3f(1.,.58,.21),wrapped);
    let energy=mix(hue,vec3f(1.15),core);
    var light=energy*e*(5.44*mix(1.,.6,shrink)+5.*flash)*breathe;
    light+=hue*depth*(1.-smoothstep(.35,.92,a))*(.5+.5*n)*1.5*(1.+3.*flash);
    let bloom=saturate(1.-abs(uv.y-.5)*2.6)*.35*select(1.,sin(3.14159*saturate(uv.x)),wrapped);
    light+=hue*bloom*bloom*flash*.9;
    let gone=smoothstep(.8,1.,a)*1.05;
    let eat=.72*n+.28*depth;
    let left=smoothstep(gone-.06,gone+.02,eat)*step(.0001,1.05-gone);
    let inside=step(max(abs(uv.x-.5),abs(uv.y-.5)),.5);
    let fade=saturate((1.-dist/320.)*4.)*select(.69-.59*smoothstep(.33,.68,a),.98*inside,wrapped);
    let dark=.86*smoothstep(.03,.22,depth+(n2-.5)*.1)*left*fade;
    let ember=saturate(1.-abs(eat-gone-.03)/.05)*step(.02,gone)*smoothstep(.08,.30,depth);
    light+=hue*ember*.7*(1.-smoothstep(.9,1.,a));
    return vec4f(vec3f(.00093,.00093,.00124)*dark+light*fade*left,dark);
}
`
);
async function seams(h, source) {
  const response = await fetch2(assetUrl("fx/qi/Seam.bin"));
  if (!response.ok) throw Error("Missing incision geometry");
  const data = new Float32Array(await response.arrayBuffer());
  const tex = K2.texture(source);
  const fragmentNode = K2.wgslFn(incision);
  const flip = new T2.Matrix4().makeScale(1, 1, -1);
  let at = 1;
  const items = Array.from({ length: data[0] }, () => {
    const start = data[at++], end = data[at++], scale = data[at++], seed = data[at++];
    const frames = data[at++], vertices = data[at++];
    const point = new T2.Vector3().fromArray(data, at);
    at += 3;
    const site = { birth: start + 1 / 60, point, size: data[at++], seed };
    const poses = Array.from({ length: frames }, () => {
      const t = data[at++];
      const matrix = new T2.Matrix4().fromArray(data, at).premultiply(flip);
      at += 16;
      return { t, matrix };
    });
    const g = new T2.BufferGeometry();
    const buffer = new T2.InterleavedBuffer(data.subarray(at, at + vertices * 6), 6);
    at += vertices * 6;
    g.setAttribute("position", new T2.InterleavedBufferAttribute(buffer, 3, 0));
    g.setAttribute("seamData", new T2.InterleavedBufferAttribute(buffer, 3, 3));
    const mat = layer("Qigong | stone incision");
    const clock = K2.uniform(new T2.Vector4(0, scale, seed, 0));
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
    mat.fragmentNode = fragmentNode(
      K2.attribute("seamData", "vec3"),
      clock,
      K2.positionWorld.distance(K2.cameraPosition),
      tex,
      K2.sampler(tex)
    );
    const mesh = new T2.Mesh(g, mat);
    mesh.name = "Solar | cut lip";
    mesh.visible = false;
    mesh.renderOrder = 2910;
    mesh.matrixAutoUpdate = false;
    h.root.add(mesh);
    return { mesh, start, end, poses, clock: clock.value, site };
  });
  return {
    sites: items.map((item) => item.site),
    draw(f) {
      for (const { mesh, start, end, poses, clock } of items) {
        mesh.visible = f.t >= start - 1e-5 && f.t < end;
        if (!mesh.visible) continue;
        let i = 0;
        while (i + 1 < poses.length && poses[i + 1].t <= f.t + 1e-5) i++;
        mesh.matrix.copy(poses[i].matrix);
        mesh.matrixWorldNeedsUpdate = true;
        clock.x = f.t - start + 1 / 60;
        clock.w = f.marks.game?.x ?? f.t;
      }
    },
    dispose() {
      for (const { mesh } of items) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  };
}

// gallery:inlay.ts
var inlay = (
  /* wgsl */
  `
fn inlayFragment(st:vec3f,stamp:vec2f,clock:f32,grain:texture_2d<f32>,rep:sampler) -> vec4f {
    let age=max(0.,clock-stamp.x);
    let life=age/4.8;
    let lensP=st*vec3f(1.,.51,.92);
    let lens=dot(lensP,lensP);
    let uv=vec2f(st.x+.14*st.z,st.y*.26-.15*st.z);
    let a=textureSample(grain,rep,uv*.48);
    let b=textureSample(grain,rep,uv*vec2f(2.07,1.18));
    let grit=textureSample(grain,rep,uv*5.36);
    if(lens>1.08){discard;}
    let seam=st.y+.29*(a.a-.49)+.14*(b.a-.48)+.052*(grit.r-.5)+.11*sin(st.x*6.3);
    let taper=saturate(1.-lens+.21*(a.r-.5));
    let v=abs(seam)/max(.15,taper+.17);
    let energy=(1.-smoothstep(.2,1.,life))*smoothstep(0.,.47,taper)*(.31+.69*saturate(.66*b.a+.98*a.a));
    let hot=exp2(-13.*v)*(2.6+1.4*b.r)+.78*exp2(-4.1*v);
    let skin=abs(seam-.39*(a.r-.43)-.11-.17*sin(9.*st.x));
    let vein=exp2(-46.*skin)*saturate(1.9*b.a-.45)+exp2(-27.*abs(v-.46))*grit.a;
    let coals=smoothstep(.58,.84,grit.a+.22*b.r)*exp2(-1.86*v);
    var gold=vec3f(1.,.286,.028)*(hot+.94*vein+1.61*coals)+vec3f(1.,.72,.33)*exp2(-33.*v)*(1.+1.17*exp2(-age*4.));
    gold+=vec3f(.57,.055,.006)*exp2(-2.4*v);
    gold*=mix(vec3f(1.),vec3f(.85,.17,.055),smoothstep(.04,.86,life));
    let coverage=.66*smoothstep(0.,.6,taper)*exp2(-.83*v)*(1.-smoothstep(.48,.997,life));
    return vec4f(gold*energy*vec3f(.80,.81,1.),coverage)*stamp.y;
}
`
);
var gash = (
  /* wgsl */
  `
fn surfaceGash(st:vec3f,stamp:vec2f,clock:f32,grain:texture_2d<f32>,rep:sampler,dist:f32) -> vec4f {
    let params=vec4f(max(0.,clock-stamp.x)+1./60.,stamp.y,fract(stamp.x*9.23-stamp.y),clock);
    return incision(st,params,dist,grain,rep);
}
${incision}
`
);
async function loadInlay(h, grain, scar) {
  const src = await fetch3(assetUrl("fx/qi/Inlay.bin"));
  if (!src.ok) throw Error("Missing inlay receivers");
  const data = new Float32Array(await src.arrayBuffer());
  let at = 0;
  function take(count2) {
    at += count2;
    return data.subarray(at - count2, at);
  }
  const steps = data[at++], pieces = data[at++];
  const times = take(steps);
  const contacts = Array.from({ length: pieces }, () => {
    const n = data[at++], ni = data[at++], frames = data[at++], stamps = data[at++];
    const local = take(n * 3), ix = take(ni), poses = take(13 * frames);
    const patches = Array.from({ length: stamps }, () => {
      const end = data[at++], weight = data[at++], touches = take(data[at++]), st = take(n * 3);
      return { end, weight, touches, st };
    });
    return { n, ni, local, ix, poses, patches };
  });
  const sites = Array.from({ length: data[at++] }, (_, i) => {
    const birth = data[at++], point = new T3.Vector3().fromArray(take(3)), normal = new T3.Vector3().fromArray(take(3));
    const size = data[at++];
    return { birth, point, normal, size, seed: (i + 1) * 0.1745 };
  });
  if (at !== data.length) throw Error("Invalid inlay layout");
  const clock = K3.uniform(0);
  function batch(wrapped) {
    let verts = 0, indices = 0;
    const groups = contacts.map((c) => {
      const patches = c.patches.filter((p) => p.weight < 0 === wrapped);
      verts += c.n * patches.length;
      indices += c.ni * patches.length;
      return { ...c, patches };
    }).filter((c) => c.patches.length > 0);
    const geo = new T3.BufferGeometry();
    const pos = new T3.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(T3.DynamicDrawUsage);
    const coords = new T3.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(T3.DynamicDrawUsage);
    const age = new T3.BufferAttribute(new Float32Array(verts * 2), 2).setUsage(T3.DynamicDrawUsage);
    const index = new T3.BufferAttribute(
      verts > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
      1
    ).setUsage(T3.DynamicDrawUsage);
    geo.setAttribute("position", pos);
    geo.setAttribute("inlaySt", coords);
    geo.setAttribute("inlayBirth", age);
    geo.setIndex(index);
    const mat = layer(wrapped ? "Qigong | folded cuts" : "Qigong | incandescent incision");
    const map = K3.texture(wrapped ? scar : grain);
    const params = [
      K3.attribute("inlaySt", "vec3"),
      K3.attribute("inlayBirth", "vec2"),
      clock,
      map,
      K3.sampler(map)
    ];
    if (wrapped) {
      mat.fragmentNode = K3.wgslFn(gash)(...params, K3.positionWorld.distance(K3.cameraPosition));
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -1;
    } else {
      mat.fragmentNode = K3.wgslFn(inlay)(...params);
      mat.depthFunc = T3.EqualDepth;
    }
    const mesh = new T3.Mesh(geo, mat);
    mesh.name = wrapped ? "Solar | cleaved debris" : "Solar | incandescent incisions";
    mesh.renderOrder = wrapped ? 2910 : 2898;
    mesh.frustumCulled = false;
    mesh.visible = false;
    h.root.add(mesh);
    function upload(attr, n) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = true;
    }
    return {
      draw(t, frame) {
        let v = 0, i = 0;
        for (const { n, ni, local, ix, poses, patches } of groups) {
          if (poses[0] > times[frame]) continue;
          let m = 0;
          while (m + 13 < poses.length && poses[m + 13] <= times[frame]) m += 13;
          for (const { end, weight, touches, st } of patches) {
            if (t + 1e-6 < touches[0] || t >= end) continue;
            let birth = touches[0];
            for (let j = 1; j < touches.length && touches[j] <= t + 1e-6; j++) birth = touches[j];
            if (t >= birth + 4.8) continue;
            for (let j = 0; j < n; j++) {
              const x = local[3 * j], y = local[3 * j + 1], z = -local[3 * j + 2];
              pos.setXYZ(
                v + j,
                poses[m + 1] * x + poses[m + 4] * y + poses[m + 7] * z + poses[m + 10],
                poses[m + 2] * x + poses[m + 5] * y + poses[m + 8] * z + poses[m + 11],
                poses[m + 3] * x + poses[m + 6] * y + poses[m + 9] * z + poses[m + 12]
              );
            }
            coords.array.set(st, v * 3);
            for (let j = v; j < v + n; j++) age.setXY(j, birth, weight);
            for (let j = 0; j < ni; j += 3) {
              index.array[i++] = v + ix[j];
              index.array[i++] = v + ix[j + 2];
              index.array[i++] = v + ix[j + 1];
            }
            v += n;
          }
        }
        mesh.visible = i > 0;
        if (!i) return;
        geo.setDrawRange(0, i);
        upload(index, i);
        upload(pos, v);
        upload(coords, v);
        upload(age, v);
      },
      dispose() {
        mesh.removeFromParent();
        geo.dispose();
        mat.dispose();
      }
    };
  }
  const film = batch(false), cuts = batch(true);
  let last = -1;
  return {
    sites,
    draw(t) {
      clock.value = t;
      let lo = 0, hi = steps - 1;
      while (hi - lo > 1) {
        const mid = lo + hi >>> 1;
        if (times[mid] <= t) lo = mid;
        else hi = mid;
      }
      const frame = t - times[lo] < times[hi] - t ? lo : hi;
      const tick = Math.floor(t * 60 + 6e-5) * steps + frame;
      if (tick === last) return;
      last = tick;
      const eventTime = Math.floor(t * 60 + 6e-5) / 60;
      film.draw(eventTime, frame);
      cuts.draw(eventTime, frame);
    },
    dispose() {
      film.dispose();
      cuts.dispose();
    }
  };
}

// gallery:spall.ts
import * as T5 from "three/webgpu";
import * as K4 from "three/tsl";

// gallery:state.ts
import * as T4 from "three/webgpu";
var life = 1.7;
var V = T4.Vector3;
var up = new V(0, 1, 0);
var saturate = (v) => Math.min(1, Math.max(0, v));
var smooth = (a, b, v) => T4.MathUtils.smoothstep(v, a, b);
var fraction = (v) => v - Math.floor(v);
var distanceAlong = (p, o, d) => (p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z;
var sq = (x) => x * x;
var continuous = ["clock", "span", "cameraForward", "cameraUp", "solar", "axis", "right", "anchor"];
var SolarState = class {
  axis = new V();
  right = new V();
  vertical = new V();
  cameraRight = new V();
  cameraUp = new V();
  cameraDir = new V();
  emitter = new V();
  anchor = new V();
  clock = new T4.Vector4();
  span = new T4.Vector4();
  basis = new T4.Matrix3();
  launch;
  recovery;
  pushStart;
  firstShot;
  lastHold;
  scratch = new V();
  between = Object.fromEntries(continuous.map((key2) => [key2, new V()]));
  host;
  fire = false;
  active = false;
  energy = 0;
  pulse = 0;
  intake = 0;
  constructor(h) {
    this.host = h;
    const first = h.samples.find((s) => s.marks.clock?.z >= 0);
    this.firstShot = first;
    this.pushStart = Math.max(0.9, h.release);
    this.launch = first ? first.t - first.marks.clock.z : this.pushStart + 0.22;
    this.recovery = h.samples.find((s) => s.t > this.launch + 0.75 && s.marks.alive?.x === 0)?.t ?? this.launch + life;
    if (first) this.lastHold = h.samples[h.samples.indexOf(first) - 1];
  }
  // Follow the interpolated skeleton even at high refresh or reduced
  // playback speed. Never blend across the single-frame fire event.
  tracked(f) {
    const a = this.host.at(f.t), dt = f.t - a.t;
    if (Math.abs(dt) < 1e-6) return f.marks;
    const b = this.host.at(a.t + Math.sign(dt) / 60);
    if (a === b || !a.marks.clock || !b.marks.clock || a.marks.clock.z < 0 !== b.marks.clock.z < 0)
      return f.marks;
    const u = saturate(dt / (b.t - a.t));
    for (const name of continuous) {
      const p = a.marks[name], q = b.marks[name];
      if (!p || !q) return f.marks;
      this.between[name].lerpVectors(p, q, u);
    }
    return this.between;
  }
  update(f) {
    const t = f.t, m = this.tracked(f);
    this.active = t >= 0 && t < this.recovery && t < this.launch + life;
    this.fire = t >= this.launch - 1e-6;
    if (!this.active) {
      this.energy = this.pulse = 0;
      return;
    }
    const crossing = this.firstShot && this.lastHold && t >= this.lastHold.t && t < this.firstShot.t;
    const pose = crossing ? (this.fire ? this.firstShot : this.lastHold).marks : m;
    const age = m.clock?.x ?? (m.timing ? m.timing.x + m.timing.y : t);
    const charge = m.clock?.y ?? saturate(Math.min(t, this.pushStart) / 2.4);
    const shot = this.fire ? Math.max(0, t - this.launch) : -1;
    const push = m.span?.y ?? smooth(this.pushStart, this.launch, t);
    const tail = this.fire ? 1 - smooth(0.72, 1, shot / life) : 1;
    const rise = smooth(0, 0.068, age);
    const length = pose.span?.x ?? 1600;
    this.clock.set(age, charge, shot, push);
    this.span.set(length, life, tail, rise);
    this.cameraDir.copy(m.cameraForward ?? f.forward).normalize();
    this.cameraRight.crossVectors(this.cameraDir, m.cameraUp ?? up).normalize();
    this.cameraUp.crossVectors(this.cameraRight, this.cameraDir).normalize();
    if (pose.solar) {
      this.emitter.copy(pose.solar);
      this.axis.copy(pose.axis ?? this.cameraDir).normalize();
    } else {
      const { LeftHand: l, RightHand: r } = f.bones;
      if (l && r) this.emitter.addVectors(l, r).multiplyScalar(0.5);
      else this.emitter.copy(f.hero).addScaledVector(up, 0.3);
      this.emitter.addScaledVector(f.forward, this.fire ? 0.45 : 0.12);
      if (this.fire) {
        this.axis.subVectors(f.aim, this.emitter).normalize();
        this.emitter.addScaledVector(this.axis, -0.385);
      } else {
        this.axis.copy(this.cameraDir);
        this.emitter.add(this.cameraBias(push));
      }
    }
    if (pose.right) this.right.copy(pose.right).normalize();
    else this.right.crossVectors(this.axis, up).normalize();
    this.vertical.crossVectors(this.right, this.axis).normalize();
    this.right.crossVectors(this.axis, this.vertical).normalize();
    const x = this.right, y = this.vertical, z = this.axis;
    this.basis.set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
    this.anchor.copy(this.emitter);
    if (pose.anchor) this.anchor.copy(pose.anchor);
    else if (this.fire) this.anchor.addScaledVector(this.axis, 0.385);
    else this.anchor.sub(this.cameraBias(push));
    const ramp = Math.min(age, 2.4);
    const phase = fraction(1.46 * age + 1.34 * ramp * (age - 0.5 * ramp) / 2.4 + 0.18 * push + 0.147 + 0.5) - 0.5;
    const intake = this.intake = Math.exp(-phase * phase * 36);
    const pulse = this.pulse = this.fire ? Math.exp(-shot * 7.2) : 0;
    let e = rise * (this.fire ? 1.38 + pulse * 1.82 : 0.46 + charge * 0.76 + push * 0.55 + intake * (0.33 + 0.61 * charge)) * tail;
    if (!this.fire) {
      const firstLight = 0.54 * Math.exp(-sq(age - 0.214) * 316) + 1.21 * Math.exp(-sq(age - 0.299) * 288) + 0.81 * Math.exp(-sq(age - 0.38) * 391);
      e = e * (0.32 + 0.68 * smooth(0.24, 0.46, age * 1.55)) + firstLight + 0.38 * rise * Math.exp(-age * 7);
      e *= 1 - 0.42 * smooth(0.48, 0.94, push);
    }
    this.energy = m.span?.z ?? e;
  }
  cameraBias(push) {
    return this.scratch.copy(this.cameraRight).multiplyScalar(-0.088).addScaledVector(this.cameraUp, 0.036).addScaledVector(this.cameraDir, -0.042).multiplyScalar(1 - push);
  }
};

// gallery:spall.ts
var hash = K4.wgsl(
  /* wgsl */
  `
fn quarryHash(q:vec2f) -> f32 {
    let p=fract(vec3f(q,7.3)*.3183099+vec3f(.1))*17.;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}`
);
var noise = K4.wgsl(
  /* wgsl */
  `
fn quarryNoise(q:vec2f) -> f32 {
    let i=floor(q);
    let r=fract(q);
    let f=r*r*(vec2f(3.)-2.*r);
    return mix(mix(quarryHash(i),quarryHash(i+vec2f(1.,0.)),f.x),
               mix(quarryHash(i+vec2f(0.,1.)),quarryHash(i+vec2f(1.)),f.x),f.y);
}`,
  [hash]
);
var dust = K4.wgsl(
  /* wgsl */
  `
fn quarryDust(q:vec2f,seed:f32,age:f32,gap:f32,eyeZ:f32) -> vec4f {
    let p=q*2.79+vec2f(seed)+vec2f(.21,-.39)*age;
    let n=quarryNoise(p);
    let k=vec2f(p.x*.81-p.y*.59,p.x*.59+p.y*.81);
    let m=quarryNoise(k*2.18+vec2f(n+age*.73));
    let h=quarryNoise(p*5.1+vec2f(m-.37*age));
    let field=.53*n+.32*m+.15*h;
    let shape=saturate(1.-dot(q,q));
    var a=smoothstep(.01,.29,shape)*smoothstep(.01,.11,age)*(1.-smoothstep(.21,.98,age));
    a*=smoothstep(.16,.76,field+shape*.41-.22*age)*shape;
    a*=saturate(gap*1.45)*smoothstep(.65,3.1,eyeZ)*.57;
    let c=vec3f(.139,.151,.17)*(.52+.67*field+.31*q.y);
    return vec4f(c*a,a);
}`,
  [noise]
);
var chip = K4.wgslFn(
  /* wgsl */
  `
fn quarryChip(p:vec3f,n:vec3f,fade:f32,grit:texture_2d<f32>,rep:sampler) -> vec4f {
    let uv=p.xy-p.z*vec2f(.527,.33);
    let r=textureSample(grit,rep,uv).ba;
    let a=.64*r.g+.36*quarryNoise(uv*8.);
    if(a+.15<fade*1.31){discard;}
    let l=.23+.81*saturate(dot(n,vec3f(.58,.69,-.43)))+.11*n.y;
    return vec4f(vec3f(.12,.14,.17)*l*(.39+.94*r.r+.17*a),1.);
}`,
  [noise]
);
function talus() {
  const ring = [
    new V(-0.61, 0.04, 0.17),
    new V(-0.21, -0.035, 0.51),
    new V(0.46, -0.08, 0.32),
    new V(0.53, 0.01, -0.24),
    new V(-0.15, 0.12, -0.47)
  ];
  const positions = [];
  for (let i = 0; i < 5; i++) {
    const p = ring[i], q = ring[(i + 1) % 5];
    for (const end of [new V(-0.18, 0.38, -0.02), new V(0.18, -0.27, -0.05)]) {
      const facing = new V().crossVectors(q.clone().sub(p), end.clone().sub(p)).dot(p);
      for (const v of facing < 0 ? [p, end, q] : [p, q, end]) positions.push(v.x, v.y, v.z);
    }
  }
  const g = new T5.BufferGeometry();
  g.setAttribute("position", new T5.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}
function burst(site) {
  const { birth, point, size } = site;
  const big = !site.normal;
  const normal = site.normal ?? up;
  const rotation = new T5.Quaternion().setFromUnitVectors(up, normal);
  const r = Math.sqrt(T5.MathUtils.clamp(0.23 * size, 0.7, 5));
  let seed = 513 + Math.round(site.seed * 23341);
  const rnd = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  const range = (lo, hi) => lo + (hi - lo) * rnd();
  function sphere() {
    const z = 2 * rnd() - 1, t = rnd() * 2 * Math.PI, w = Math.sqrt(1 - z * z);
    return new V(Math.cos(t) * w, z, Math.sin(t) * w).multiplyScalar(Math.cbrt(rnd()));
  }
  const pieces = Array.from({ length: big ? 16 : 10 }, (_, i) => {
    const scatter = sphere();
    const scale2 = r * range(0.075, 0.29) * (i < 2 ? 1.42 : 1);
    const extent = new V(1, range(0.42, 1.1), range(0.48, 1.08)).multiplyScalar(scale2);
    const start = point.clone().addScaledVector(normal, 0.32 + scale2).addScaledVector(scatter, r * 0.45);
    const speed = scatter.multiplyScalar(1.15).addScaledVector(normal, 0.88).addScaledVector(up, 0.45).normalize().multiplyScalar(range(2.2, 6.8)).addScaledVector(up, range(1.1, 3.4));
    const pose = new T5.Quaternion().setFromAxisAngle(sphere().normalize(), rnd() * Math.PI * 2);
    const axis = sphere();
    const spin = axis.length() * 8;
    axis.normalize();
    const land = (speed.y + Math.sqrt(speed.y ** 2 + 19.62 * Math.max(0, start.y - (big ? point.y : 0)))) / 9.81;
    return { start, speed, extent, pose, axis, spin, land };
  });
  const clouds = Array.from({ length: big ? 11 : 7 }, (_, i) => {
    const v = sphere();
    v.y *= 0.56;
    const start = point.clone().addScaledVector(normal, 0.42).addScaledVector(v, r * 0.52);
    const speed = v.multiplyScalar(1.6).addScaledVector(normal, 0.61).addScaledVector(up, 0.49).multiplyScalar(r);
    return {
      start,
      speed,
      birth: birth + i * 0.019,
      life: range(1.07, 2.3) * (big ? 1.32 : 0.89),
      radius: r * range(0.85, 1.82) * (big ? 1.43 : 1),
      seed: rnd() * 27
    };
  });
  const mist = Array.from({ length: big ? 14 : 3 }, (_, i) => {
    const round = i >= 9;
    const life2 = !big ? range(0.6, 1) : round ? range(0.8, 1.4) : range(1.1, 2);
    const size2 = !big ? range(0.7, 1.3) : round ? range(1.2, 2.2) : range(1.6, 3.2);
    const dir = sphere();
    if (!round) dir.setY(1.28).normalize().applyQuaternion(rotation);
    return {
      round,
      life: life2,
      size: size2,
      dir,
      speed: !big ? range(0.6, 2.2) : round ? range(0.5, 2.5) : range(1.5, 6),
      angle: rnd() * Math.PI * 2,
      spin: round ? 0 : range(-0.35, 0.35)
    };
  });
  const flecks = Array.from({ length: big ? 12 : 11 }, () => {
    const dir = sphere().setY(1).normalize().applyQuaternion(rotation);
    return big ? { dir, speed: range(6, 16), life: range(0.2, 0.5), size: range(0.04, 0.09) } : { dir, speed: range(5, 14), life: range(0.18, 0.45), size: range(0.035, 0.08) };
  });
  const scale = big ? T5.MathUtils.clamp(size * 0.22, 1.5, 5) : T5.MathUtils.clamp(size * 0.3, 0.6, 2.6);
  return { birth, point, pieces, clouds, mist, flecks, scale, big };
}
function spall(h, sites, map) {
  const bursts = sites.map(burst);
  const count2 = Math.min(80, Math.max(1, 16 * sites.length));
  const fissure = new T5.InstancedBufferAttribute(new Float32Array(count2), 1).setUsage(T5.DynamicDrawUsage);
  const geo = talus();
  geo.setAttribute("quarryFade", fissure);
  const tex = K4.texture(map);
  const mat = new T5.MeshBasicNodeMaterial();
  mat.fragmentNode = chip(
    K4.varying(K4.positionGeometry),
    K4.normalWorld,
    K4.attribute("quarryFade", "float"),
    tex,
    K4.sampler(tex)
  );
  const chips = new T5.InstancedMesh(geo, mat, count2);
  chips.name = "Solar | fresh talus";
  chips.instanceMatrix.setUsage(T5.DynamicDrawUsage);
  chips.frustumCulled = false;
  chips.visible = false;
  h.root.add(chips);
  const p = new V(), x = new V(), y = new V(), v = new V();
  const q = new T5.Quaternion(), matrix = new T5.Matrix4();
  return {
    capacity: sites.length * 38,
    draw(t, right, above, look, quad) {
      let n = 0, puffs = 0;
      for (const b of bursts) {
        const age = t - b.birth;
        if (age < 0 || age > 4.3) continue;
        for (const c of b.pieces) {
          const fade = saturate((age - Math.max(0.75, c.land + 0.48)) / 0.82);
          if (fade >= 1 || n >= count2) continue;
          const s = Math.min(age, c.land);
          p.copy(c.start).addScaledVector(c.speed, s).addScaledVector(up, -4.905 * s * s);
          q.setFromAxisAngle(c.axis, s * c.spin).multiply(c.pose);
          chips.setMatrixAt(n, matrix.compose(p, q, c.extent));
          fissure.setX(n++, fade);
        }
        for (let i = b.clouds.length - 1; i >= 0; i--) {
          const g = b.clouds[i], a = (t - g.birth) / g.life;
          if (a <= 0 || a >= 1 || puffs >= 72) continue;
          puffs++;
          p.copy(g.start).addScaledVector(g.speed, 1 - Math.exp(-3 * a));
          p.x += (b.big ? 0.2 : 1.1) * a * g.life;
          p.y += (b.big ? 0.22 : 0.59) * a * g.life;
          p.z -= 0.23 * a * g.life;
          const r = g.radius * (0.27 + 0.86 * Math.sqrt(a));
          quad(
            p,
            x.copy(right).multiplyScalar(r),
            y.copy(above).multiplyScalar(0.86 * r),
            7,
            a,
            0,
            0,
            b.big ? 1 : 0.73,
            g.seed
          );
        }
        for (const m of b.mist) {
          const u = age / m.life;
          if (u >= 1) continue;
          const drag = !b.big ? 2 : m.round ? 1.5 : 2.2;
          const travel = (1 - Math.exp(-drag * age)) / drag;
          p.copy(b.point).addScaledVector(m.dir, (!b.big ? 0.3 : m.round ? 0.6 : 0.5) + travel * m.speed);
          const r = 0.5 * b.scale * m.size * (m.round || !b.big ? 0.5 + u : u < 0.3 ? 0.45 + 0.55 * u / 0.3 : 1 + 0.6 * (u - 0.3) / 0.7);
          const angle = m.angle + m.spin * age, dx = r * Math.cos(angle), dy = r * Math.sin(angle);
          const a = m.round || !b.big ? (b.big ? 0.4 : 0.35) * Math.min(u / 0.1, (1 - u) / 0.9) : Math.min(u / 0.08 * 0.55, 0.6 * (1 - u));
          quad(
            p,
            x.copy(right).multiplyScalar(dx).addScaledVector(above, dy),
            y.copy(above).multiplyScalar(dx).addScaledVector(right, -dy),
            8,
            0,
            0,
            0,
            a,
            Math.floor(4 * u)
          );
        }
        const flashLife = b.big ? 0.14 : 0.12;
        if (age < flashLife) {
          const a = age / flashLife;
          const size = (b.big ? 1.2 : 0.85) * b.scale * (a < 0.3 ? 0.4 + 2 * a : 1 - 0.3 * (a - 0.3) / 0.7);
          quad(
            b.point,
            x.copy(right).multiplyScalar(size),
            y.copy(above).multiplyScalar(size),
            9,
            b.big ? 0 : 1,
            0,
            0,
            0.8 * (1 - a)
          );
        }
        for (const f of b.flecks) {
          const u = age / f.life;
          if (u >= 1) continue;
          const s = 0.5 * (1 - Math.exp(-2 * age));
          p.copy(b.point).addScaledVector(f.dir, 0.3 + f.speed * s * b.scale * 0.57).addScaledVector(up, -2.943 * (age - s));
          v.copy(f.dir).multiplyScalar(f.speed * Math.exp(-2 * age)).addScaledVector(up, -5.886 * s);
          x.copy(v).addScaledVector(look, -v.dot(look)).normalize().multiplyScalar((f.size + 0.02 * v.length()) * b.scale * 0.77);
          y.crossVectors(x, look).normalize().multiplyScalar(f.size * 0.5 * b.scale);
          quad(p, x, y, 10, b.big ? 0 : 1, 0, 0, saturate(2 * (1 - u)));
        }
      }
      chips.visible = n > 0;
      chips.count = n;
      if (n > 0) {
        chips.instanceMatrix.needsUpdate = true;
        fissure.needsUpdate = true;
      }
    },
    dispose() {
      chips.removeFromParent();
      chips.dispose();
      geo.dispose();
      mat.dispose();
    }
  };
}

// gallery:flow.ts
import { fetchAsset as fetch4 } from "../../src/fx/media.ts";
import * as T6 from "three/webgpu";
async function loadFlow() {
  const r = await fetch4(assetUrl("fx/qi/GroundFlow.bin"));
  if (!r.ok) throw Error("Missing GroundFlow field");
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length !== 80 * 80 * 69) throw Error("Bad GroundFlow field");
  const field = new T6.Data3DTexture(bytes, 80, 80, 69);
  field.name = "Qigong | ground vapour";
  field.format = T6.RedFormat;
  field.magFilter = field.minFilter = T6.LinearFilter;
  field.needsUpdate = true;
  return field;
}
var vapour = (
  /* wgsl */
  `
fn solarVapour(eye:vec3f,dir:vec3f,dist:f32,pixel:vec2f,time:f32,flow:texture_3d<f32>,
    rep:sampler,lamps:mat4x4f,colors:mat4x4f) -> vec3f {
    if(eye.y<0. || abs(dir.y)<.0001){return vec3f(0.);}
    let a=-eye.y/dir.y;
    let b=(1.4-eye.y)/dir.y;
    let low=max(min(a,b),0.);
    let high=min(min(max(a,b),dist),320.);
    if(high<=low){return vec3f(0.);}
    let jitter=fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
    let span=(high-low)/64.;
    var total=0.;
    var weighted=0.;
    let phase=(time*15.+.5)/69.;
    for(var k=0;k<8;k++){
        let ds=span*(2.*f32(k)+1.);
        let s=f32(k)+jitter;
        let t=low+span*s*s;
        let p=eye+dir*t;
        let grid=vec2f(p.x,-p.z)/32.+vec2f(.5);
        let edge=1.-smoothstep(.405,.492,max(abs(grid.x-.5),abs(grid.y-.5)));
        let density=textureSampleLevel(flow,rep,vec3f(grid,phase),0.).r*edge;
        let h=.15+1.25*density;
        let rho=density*saturate((h-p.y)/(.4*h))*ds;
        total+=rho;
        weighted+=t*rho;
    }
    if(total<.0001){return vec3f(0.);}
    let at=eye+dir*(weighted/total);
    let optical=total*saturate(abs(dir.y)*6.+.12);
    let cover=min(1.-exp(-.7*optical),.75);
    var light=vec3f(0.);
    for(var j=0;j<4;j++){
        let delta=lamps[j].xyz-at;
        let d2=dot(delta,delta);
        let fall=saturate(1.-d2*lamps[j].w);
        light+=colors[j].rgb*(fall*fall/(1.+d2)*.35);
    }
    return light*cover*vec3f(.70,.86,1.52);
}
`
);

// gallery:strike.ts
import * as T7 from "three/webgpu";
import * as K5 from "three/tsl";
var fragment = (
  /* wgsl */
  `
fn impactFrag(at:vec4f,tint:vec4f,time:f32,gap:f32,eyeZ:f32,
    smoke:texture_2d<f32>,cloud:texture_2d<f32>,cell:texture_2d<f32>,
    soft:texture_2d<f32>,glow:texture_2d<f32>,spark:texture_2d<f32>,rep:sampler) -> vec4f {
    let p=at.xy;
    let k=at.z;
    let uv=p*.5+vec2f(.5);
    let dx=dpdx(uv);
    let dy=dpdy(uv);
    let hot=vec3f(1.,.95,.82);
    let amber=vec3f(1.,.56,.12);
    if(k<.5){
        let r=dot(p,p);
        return vec4f(tint.rgb*(exp2(-r*9.)+exp2(-r*69.)*3.4)*saturate(1.-r),0.);
    }
    if(k<1.5){
        return vec4f(tint.rgb*exp2(-p.y*p.y*9.)*saturate(1.-p.x*p.x),0.);
    }
    if(k<2.5){
        let q=(uv+vec2f(fract(at.w*.5)*2.,1.-floor(at.w*.5)))*.5;
        let v=textureSampleGrad(smoke,rep,q,dx*.5,dy*.5).r;
        let c=mix(vec3f(.10,.05,.04),vec3f(.16,.11,.09),smoothstep(0.,1.,v));
        let d=textureSampleGrad(cloud,rep,q*1.3+vec2f(.05,.1)*time,dx*.65,dy*.65).r;
        let cut=1.25-1.5*tint.w;
        let a=saturate(1.4*v)*smoothstep(cut-.25,cut+.25,d)*saturate(gap/.8);
        return vec4f(c*a,a);
    }
    if(k<3.5){
        let v=pow(textureSampleGrad(cloud,rep,uv*.7-vec2f(0.,time*.6),dx*.7,dy*.7).r,1.6);
        let mask=textureSampleGrad(soft,rep,uv,dx,dy).r;
        let d=textureSampleGrad(cell,rep,uv*1.2-vec2f(0.,time*.4),dx*1.2,dy*1.2).r;
        let cut=1.12-1.24*tint.a;
        let keep=smoothstep(cut-.12,cut+.12,d);
        let band=keep*(1.-smoothstep(cut+.12,cut+.22,d));
        let c=mix(vec3f(1.,.30,.05),hot,smoothstep(.3,.9,v))*tint.rgb+amber*(2.*band);
        return vec4f(c*3.2*saturate(1.8*v)*mask*keep,0.);
    }
    if(k<4.5){
        let v=textureSampleGrad(spark,rep,uv,dx,dy).r;
        return vec4f(mix(amber,hot,smoothstep(.2,.8,v))*5.*tint.rgb*(tint.w*v),0.);
    }
    if(k>6.5){
        if(k<7.5){ return quarryDust(p,at.w,tint.r,gap,eyeZ)*tint.w; }
        if(k<8.5){
            let q=(uv+vec2f(fract(at.w*.5)*2.,1.-floor(at.w*.5)))*.5;
            let v=textureSampleGrad(smoke,rep,q,dx*.5,dy*.5).r;
            let c=mix(vec3f(.05,.055,.065),vec3f(.22,.24,.27),smoothstep(0.,1.,v));
            let d=textureSampleGrad(cloud,rep,q*1.2+vec2f(.04,.08)*time,dx*.6,dy*.6).r;
            let cut=1.3-1.6*tint.w;
            let a=saturate(1.2*v)*smoothstep(cut-.3,cut+.3,d)*saturate(gap/1.2);
            return vec4f(c*a,a);
        }
        let s=textureSampleGrad(spark,rep,uv,dx,dy).r;
        let d=textureSampleGrad(soft,rep,uv,dx,dy).r;
        let v=select(s,d,k<9.5);
        let c=mix(vec3f(.46,.75,1.),vec3f(.86,.96,1.),smoothstep(.2,.8,v));
        let dye=select(c,vec3f(1.,.664,.384),tint.r>.5);
        return vec4f(dye*select(2.9,1.34,k<9.5)*(tint.a*v),0.);
    }
    let v=textureSampleGrad(glow,rep,uv,dx,dy).r;
    return vec4f(select(.96*amber,3.*hot,k>5.5)*tint.rgb*(v*tint.w),0.);
}
`
);
function hash2(seed) {
  let n = Math.imul(seed, 747796405) + 2891336453 >>> 0;
  n = Math.imul(n ^ n >>> 16, 2246822519);
  return (n & 65535) / 65536;
}
function impacts(h) {
  const hits = [];
  const frames = /* @__PURE__ */ new WeakMap();
  for (const { marks: m, t } of h.samples) {
    const waves = [];
    for (const k of Object.keys(m)) {
      if (k.startsWith("hit")) {
        const age = m["age" + k.slice(3)]?.x;
        if (age == null || age > 1e-3) continue;
        hits.push({ birth: t - age, position: m[k], seed: (hits.length + 1) * 571 });
      }
      if (k.startsWith("strike")) {
        const suffix = k.slice(6), wave = m["wave" + suffix];
        if (!wave) continue;
        waves.push({
          position: m[k],
          axis: m["dir" + suffix] ?? m.axis,
          age: wave.x,
          since: wave.y,
          radius: wave.z,
          seed: Number(suffix)
        });
      }
    }
    if (waves.length) frames.set(m, waves);
  }
  return { hits, frames };
}
function strike(h, tex, depth, trace, quarry) {
  const { hits, frames } = impacts(h);
  const impactSize = h.params.impactSize ?? 1;
  const count2 = 24 * 24 + hits.length * 96 + quarry.capacity;
  const g = new T7.BufferGeometry();
  const indices = [];
  for (let i = 0; i < count2 * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  g.setIndex(indices);
  function data(key2, size) {
    const attr = new T7.BufferAttribute(new Float32Array(count2 * 4 * size), size).setUsage(T7.DynamicDrawUsage);
    g.setAttribute(key2, attr);
    return attr;
  }
  const position = data("position", 3), style = data("impactStyle", 4), color = data("impactColor", 4);
  const mat = layer("Qigong | pressure fronts and impact plumes");
  const time = K5.uniform(0);
  const source = K5.texture(tex.Smoke);
  const frag = K5.wgslFn(fragment, [dust]);
  mat.fragmentNode = frag(
    K5.attribute("impactStyle", "vec4"),
    K5.attribute("impactColor", "vec4"),
    time,
    depth.add(K5.positionView.z),
    K5.positionView.z.negate(),
    source,
    K5.texture(tex.NoiseCloud),
    K5.texture(tex.NoiseCell),
    K5.texture(tex.GlowSoft),
    K5.texture(tex.Glow),
    K5.texture(tex.Spark),
    K5.sampler(source)
  );
  const mesh = new T7.Mesh(g, mat);
  mesh.name = "Solar | backscatter";
  mesh.renderOrder = 3007;
  mesh.frustumCulled = false;
  mesh.visible = false;
  h.root.add(mesh);
  const view = new V(), screenX = new V(), screenY = new V(), look = new V();
  const horiz = new V(), vert = new V(), o = new V(), p = new V(), v = new V(), x = new V(), y = new V();
  const lightColor = new T7.Color(1, 0.68, 0.36).convertSRGBToLinear();
  let n = 0;
  function quad(mid, dx, dy, kind, r, g2, b, a = 1, frame = 0) {
    const i = n;
    if (n >= count2 * 4) return;
    for (let j = 0; j < 4; j++) {
      const u = j === 1 || j === 2 ? 1 : -1, w = j >= 2 ? 1 : -1;
      position.setXYZ(
        i + j,
        mid.x + dx.x * u + dy.x * w,
        mid.y + dx.y * u + dy.y * w,
        mid.z + dx.z * u + dy.z * w
      );
      style.setXYZW(i + j, u, w, kind, frame);
      color.setXYZW(i + j, r, g2, b, a);
    }
    n += 4;
  }
  function blast(eye, w, dt) {
    const { seed, position: point, radius: r } = w;
    const age = w.age + dt, fade = 1 - saturate((w.since + dt) / 0.42);
    view.subVectors(eye, point);
    const dist = view.length();
    if (age < 0 || fade <= 0 || dist < 0.68 || view.dot(look) > r) return;
    view.divideScalar(dist);
    horiz.crossVectors(view, screenY).normalize();
    vert.crossVectors(horiz, view);
    const scale = T7.MathUtils.clamp(dist * 0.022, 0.83, 2.8);
    const phase = fraction(age * 5.3);
    const span = (0.23 + phase * (2 - phase)) * Math.max(r * 1.85, scale * 4) * impactSize;
    trace(point, point, span, 10.7 * fade, age * 22 + seed, 0.48 + 0.18 * phase);
    const flash = 1 - 0.55 * phase;
    const size = Math.max(1.7, scale * 1.7) * (0.51 + 0.49 * flash) * impactSize;
    o.copy(point).addScaledVector(view, Math.min(0.23, dist * 0.016));
    let c = flash * fade * 3.7;
    quad(
      o,
      x.copy(horiz).multiplyScalar(size),
      y.copy(vert).multiplyScalar(size),
      0,
      c,
      c * 0.8064,
      c * 0.6282
    );
    c = 7 * flash * fade;
    quad(o, x.multiplyScalar(2.42), y.multiplyScalar(0.074), 1, c, c * 0.56, c * 0.155);
    for (let j = 0; j < 22; j++) {
      const id = seed + j * 37, a = hash2(id), b = hash2(id + 1), q = hash2(id + 2);
      const angle = j * 2.4 + b * 0.71;
      const u = fraction(age * (2.8 + b) + a);
      const fire = (1.1 + b * 5.3) * (1 - u) * fade * 2.21;
      v.copy(horiz).multiplyScalar(Math.cos(angle)).addScaledVector(vert, Math.sin(angle)).addScaledVector(w.axis, -0.15 - 0.85 * b).normalize();
      const extent = Math.max(4.7, scale * 3.8) * (0.26 + 0.83 * q) * impactSize;
      const half = extent * 0.14 * (1 - 0.72 * u);
      p.copy(o).addScaledVector(v, extent * u * (1.68 - 0.68 * u) + half).addScaledVector(up, -0.63 * u * u);
      x.copy(v).multiplyScalar(half);
      y.crossVectors(x, view).normalize().multiplyScalar(scale * (0.037 + 0.104 * b));
      quad(p, x, y, 1, fire, fire * 0.56, fire * 0.155);
    }
  }
  function plume(hit, t, slot) {
    const age = t - hit.birth;
    if (age < 0 || age >= 1.7) return;
    if (age <= 0.45 && slot < 4) {
      const u = age / 0.45;
      const energy = 20 * (u < 0.1 ? 0.3 + 7 * u : (1 - u) / 0.9);
      const base = slot * 4;
      hit.position.toArray(h.state.lamps.value.elements, base);
      h.state.lamps.value.elements[base + 3] = 1 / 400;
      const colors = h.state.colors.value.elements;
      colors[base] = lightColor.r * energy;
      colors[base + 1] = lightColor.g * energy;
      colors[base + 2] = lightColor.b * energy;
    }
    for (let j = 0; j < 95; j++) {
      const smoke = j < 9, fire = j >= 9 && j < 19, spark = j >= 19 && j < 65;
      const seed = hit.seed + j * 13;
      const duration = smoke ? 1 + 0.6 * hash2(seed) : fire ? 0.35 + 0.25 * hash2(seed) : spark ? 0.3 + 0.4 * hash2(seed) : 0.9 + 0.8 * hash2(seed);
      const u = age / duration;
      if (u >= 1) continue;
      const h2 = hash2(seed + 1), k = hash2(seed + 2);
      const scale = (fire ? 0.54 : 1) * impactSize;
      const radius2 = (smoke ? 0.8 : fire ? 0.6 : spark ? 0.3 : 0.6) * Math.cbrt(hash2(seed + 3));
      const speed = smoke ? 1 + 3 * k : fire ? 1 + 4 * k : spark ? 8 + 16 * k : 2 + 5 * k;
      const a = Math.PI * 2 * hash2(seed + 4);
      const b = 2 * hash2(seed + 5) - 1;
      const r = Math.sqrt(1 - b * b);
      v.set(Math.cos(a) * r, b, Math.sin(a) * r);
      const drag = smoke ? 1.5 : fire ? 0 : spark ? 2 : 1.2;
      const gravity = smoke || fire ? 0 : spark ? -7.848 : 0.4905;
      const dt = drag ? (1 - Math.exp(-drag * age)) / drag : age;
      p.copy(hit.position).addScaledVector(v, (radius2 + speed * dt) * scale);
      if (gravity !== 0) p.y += gravity * (age - dt) / drag;
      if (smoke || fire) {
        const angle = hash2(seed + 6) * Math.PI * 2 + (smoke ? (hash2(seed + 7) - 0.5) * 0.87266 * age : 0);
        const size = smoke ? (2 + 1.4 * h2) * (0.5 + 1.2 * u) * impactSize : (1.8 + 1.4 * h2) * (0.5 + 0.8 * u) * scale * 0.64;
        const d = 0.5 * size * Math.cos(angle), e = 0.5 * size * Math.sin(angle);
        x.copy(screenX).multiplyScalar(d).addScaledVector(screenY, e);
        y.copy(screenY).multiplyScalar(d).addScaledVector(screenX, -e);
        if (smoke) quad(p, x, y, 2, 1, 1, 1, 0.6 * Math.min(u / 0.1, (1 - u) / 0.9), Math.floor(u * 4));
        else quad(p, x, y, 3, 1, 0.68, 0.4, 0.51 * (u < 0.2 ? 1 - 0.5 * u : 0.9 * (1 - u) / 0.8));
      } else if (spark) {
        const size = 0.05 + 0.08 * h2;
        v.multiplyScalar(speed * scale * Math.exp(-drag * age)).addScaledVector(up, gravity * dt);
        const len = size * 2.5 + v.length() * 0.05;
        x.copy(v).addScaledVector(look, -v.dot(look)).normalize().multiplyScalar(len * 0.5);
        y.crossVectors(x, look).normalize().multiplyScalar(size * 0.5);
        const heat2 = hash2(seed + 8);
        p.addScaledVector(x, -0.6);
        quad(p, x, y, 4, 1, 0.56 + 0.39 * heat2, 0.12 + 0.7 * heat2, saturate((1 - u) / 0.4));
      } else {
        const phase = hash2(seed + 9) * Math.PI * 2 + age * 3.14;
        p.x += Math.sin(phase) * dt * 1.5;
        p.y += Math.cos(phase + hash2(seed + 10) * 6.28) * dt * 1.5;
        p.z += Math.sin(phase + hash2(seed + 11) * 6.28) * dt * 1.5;
        const s = (0.05 + 0.07 * h2) * (0.5 - 0.4 * u);
        quad(
          p,
          x.copy(screenX).multiplyScalar(s),
          y.copy(screenY).multiplyScalar(s),
          5,
          1,
          1,
          1,
          saturate((1 - u) * 2)
        );
      }
    }
    if (age < 0.16) {
      const u = age / 0.16;
      const s = 2 * 0.29 * 0.64 * (u < 0.25 ? 0.3 + 2.8 * u : 1 - 0.6 * (u - 0.25) / 0.75) * impactSize;
      const a = 0.51 * (u < 0.4 ? 1 - 0.5 * u : 0.8 * (1 - u) / 0.6);
      quad(
        hit.position,
        x.copy(screenX).multiplyScalar(s),
        y.copy(screenY).multiplyScalar(s),
        6,
        1,
        0.68,
        0.4,
        a
      );
    }
  }
  return {
    draw(f) {
      n = 0;
      const s = h.at(f.t);
      time.value = f.marks.game?.x ?? f.t;
      screenX.setFromMatrixColumn(f.camera.matrixWorld, 0);
      screenY.setFromMatrixColumn(f.camera.matrixWorld, 1);
      f.camera.getWorldDirection(look);
      quarry.draw(f.t, screenX, screenY, look, quad);
      for (let i = 0; i < hits.length; i++) plume(hits[i], f.t, i + 2);
      const waves = frames.get(s.marks);
      if (waves) for (const w of waves) blast(f.camera.position, w, f.t - s.t);
      mesh.visible = n > 0;
      if (n > 0) {
        g.setDrawRange(0, n / 4 * 6);
        for (const attr of [position, style, color]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, n * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    },
    dispose() {
      mesh.removeFromParent();
      mat.dispose();
      g.dispose();
    }
  };
}

// gallery:trench.ts
import * as T8 from "three/webgpu";
import * as K6 from "three/tsl";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
var scored = (
  /* wgsl */
  `
fn beamGouge(uv:vec2f,parameters:vec4f,distance:f32,clock:f32,tex:texture_2d<f32>,rep:sampler) -> vec4f {
    let age=clock-parameters.x+1./60.;
    let life=4.5;
    let seed=parameters.y;
    let span=parameters.z;
    let t=max(saturate(age/life),select(0.,.87+(clock-parameters.w)/life,clock>=parameters.w));
    let q=2.*uv-vec2f(1.);
    let domain=vec2f(span*uv.x*.084,uv.y)+seed*vec2f(4.7,9.2);
    let n=textureSample(tex,rep,fract(domain)).a;
    let grit=textureSample(tex,rep,fract(domain*3.71+vec2f(.37))).a;
    let rough=(n-.5)*.14+(grit-.5)*.061;
    let s=abs(q.y+rough);
    let tip=smoothstep(0.,min(.72,span*.31),span*min(uv.x,1.-uv.x));
    let cover=1.-smoothstep(.48,.94,s+rough);
    let core=(1.-smoothstep(.026,.128,s))*(.34+.66*n);
    let edge=(1.-smoothstep(.022,.145,abs(s-.51+rough)))*smoothstep(.21,.74,grit);
    let gate=tip*smoothstep(0.,.12,age/.082-uv.x);
    let motion=.48+.34*sin(uv.x*span*1.21-age*11.+n*2.);
    let keep=(1.-smoothstep(.68,1.,t+.27*(.5-n)+.13*(.5-grit)))*(1.-smoothstep(.92,1.,t));
    let cool=1.-smoothstep(.14,.86,t+.23*(.5-grit));
    let visibility=gate*keep*saturate((1.-distance/320.)*4.);
    let opacity=saturate(cover*.86*(.82+.21*grit)+edge*.26);
    let pulse=exp2(-max(0.,age)*6.7);
    let energy=vec3f(.815,.476,.163);
    let glint=mix(energy,vec3f(1.,.95,.87),.26*pulse);
    var emission=glint*core*(.36+.58*motion+.43*pulse)*3.2+energy*edge*(.39+.61*motion);
    emission+=energy*cover*.43*(.16+.36*pulse)*n;
    let bed=vec3f(.00093,.00093,.00124)*opacity+vec3f(.061,.044,.036)*edge*(1.-cool);
    let scorch=mix(vec3f(.92,.91,.87),vec3f(1.),core);
    return vec4f((bed+emission*scorch*cool)*visibility,opacity*visibility);
}
`
);
var halfWidth = 4.4 * 0.69;
var radius = 4.4 * 0.55;
var key = (x, z) => x + 768 + (z + 768) * 1536;
function sample(depth, x, z) {
  const i = key(Math.floor(x), Math.floor(z));
  const u = fraction(x), v = fraction(z), du = depth.get(i + 1) ?? 0, dv = depth.get(i + 1536) ?? 0;
  return u + v <= 1 ? (depth.get(i) ?? 0) * (1 - u - v) + du * u + dv * v : (depth.get(i + 1537) ?? 0) * (u + v - 1) + du * (1 - v) + dv * (1 - u);
}
function scorer() {
  const noise2 = new ImprovedNoise();
  const rails = [];
  const patches = [];
  const depth = /* @__PURE__ */ new Map();
  const extent = radius * 1.09;
  function rail(cx, cz, dx, dz, half) {
    if (Math.max(Math.abs(cx), Math.abs(cz)) > 768 + half + radius + 1) return false;
    for (const r of rails) {
      if (Math.abs(r.half - half) > 0.65) continue;
      const diff = (r.cx - cx) ** 2 + (r.cz - cz) ** 2 + ((r.dx - dx) ** 2 + (r.dz - dz) ** 2) * half * half;
      if (diff <= radius * radius * 0.12) return false;
    }
    rails.push({ cx, cz, dx, dz, half });
    const hx = Math.abs(dx) * half + extent, hz = Math.abs(dz) * half + extent;
    for (let z = Math.ceil(cz - hz); z <= cz + hz; z++)
      for (let x = Math.ceil(cx - hx); x <= cx + hx; x++) {
        const ax = x - cx, az = z - cz;
        const u = Math.max(0, Math.abs(ax * dx + az * dz) - half), v = az * dx - ax * dz;
        const d = Math.hypot(u, v) / radius;
        if (d > 1.09) continue;
        const chip2 = (noise2.noise((x + 768) * 0.43, (z + 768) * 0.43, 0) + 0.69) / 1.483 - 0.5;
        const amount = 0.64 * smooth(0, 1, 1 - d + chip2 * 0.16) * (1 + chip2 * 0.29);
        const k = key(x, z), h = Math.round(amount * 255) * (-1.48 / 255);
        if (h < (depth.get(k) ?? 0)) depth.set(k, h);
      }
    return true;
  }
  return {
    patches,
    height(x, z) {
      return sample(depth, x, -z);
    },
    mark(t, cuts) {
      let changed = false;
      for (const { center, right, span } of cuts) {
        const dx = 2 * right.x / span, dz = -2 * right.z / span;
        for (let i = 0; i < span; i += 24) {
          const half = Math.min(24, span - i) * 0.5;
          const x = center.x - right.x + (i + half) * dx, z = -center.z + right.z + (i + half) * dz;
          if (rail(x, z, dx, dz, half)) changed = true;
        }
      }
      if (changed) patches.push({ t, depth: new Map(depth) });
    }
  };
}
function paths(h) {
  const all = [];
  const ground = scorer();
  let previous = 0, elapsed = 0;
  for (const { t, marks: m } of h.samples) {
    const shot = m.clock?.z;
    if (shot == null || shot < 0 || shot > life * 0.72 || !m.axis || !m.solar) continue;
    if (!previous) {
      previous = t;
      elapsed = 1;
      continue;
    }
    elapsed += t - previous;
    previous = t;
    if (elapsed < 0.07) continue;
    elapsed = 0;
    const dir = m.axis;
    const start = m.anchor?.clone() ?? m.solar.clone().addScaledVector(dir, 0.385);
    const length = 1600 * 0.85 * saturate(shot / 0.12);
    const horizontal = Math.hypot(dir.x, dir.z);
    const steps = Math.max(1, Math.ceil(horizontal * length / radius));
    const next = [];
    let before = start.y - ground.height(start.x, start.z), from = -1;
    for (let j = 1; j <= steps; j++) {
      const d = length * j / steps;
      const after = start.y + dir.y * d - ground.height(start.x + dir.x * d, start.z + dir.z * d);
      if (Math.max(before, after) >= -1.1 && Math.min(before, after) <= 4.5) {
        const delta = after - before;
        if (from < 0) {
          const enter = before < -1.1 ? (-1.1 - before) / delta : before > 4.5 ? (4.5 - before) / delta : 0;
          from = (j - 1 + enter) * length / steps;
        }
        if (j === steps || after < -1.1 || after > 4.5) {
          const leave = after < -1.1 ? (-1.1 - before) / delta : after > 4.5 ? (4.5 - before) / delta : 1;
          const to = (j - 1 + leave) * length / steps;
          const center = start.clone().addScaledVector(dir, (from + to) * 0.5).setY(0);
          const span = Math.max(4.4 * 0.74, horizontal * (to - from));
          const right = new V(dir.x, 0, dir.z).normalize().multiplyScalar(span * 0.5);
          const cut = {
            start: t,
            expire: 1e5,
            center,
            right,
            span,
            seed: fraction(center.x * 0.149 - center.z * 0.733)
          };
          next.push(cut);
          let recent = 0, duplicate = false;
          for (let i = all.length - 1; i >= 0; i--) {
            const c = all[i];
            if (c.expire <= t) continue;
            if (c.center.distanceToSquared(center) + c.right.distanceToSquared(right) < halfWidth * halfWidth * 0.35) {
              duplicate = true;
              break;
            }
            if (++recent >= 8) c.expire = t;
          }
          if (!duplicate) all.push(cut);
          from = -1;
        }
      }
      before = after;
    }
    ground.mark(t, next);
  }
  return { cuts: all, patches: ground.patches };
}
function bed(h, cuts, patches) {
  const floors = [];
  h.scene.traverse((o) => {
    if (o instanceof T8.Mesh && o.material.name === "ArenaFloor" && !(o instanceof T8.InstancedMesh))
      floors.push(o);
  });
  const floor = floors[0];
  if (!floor || !cuts.length) return null;
  floor.updateWorldMatrix(true, false);
  if (!floor.matrixWorld.equals(new T8.Matrix4())) return null;
  const flat = floor.geometry;
  if (!flat.boundingBox) flat.computeBoundingBox();
  const bounds = flat.boundingBox;
  if (bounds.max.y - bounds.min.y > 0.1 || bounds.min.x > -170 || bounds.max.x < 170) return null;
  const region = new T8.Box3();
  for (const cut of cuts) {
    region.expandByPoint(cut.center.clone().sub(cut.right));
    region.expandByPoint(cut.center.clone().add(cut.right));
  }
  const x0 = Math.max(-168, Math.floor(region.min.x) - 6);
  const x1 = Math.min(168, Math.ceil(region.max.x) + 6);
  const z0 = Math.max(-168, Math.floor(-region.max.z) - 6);
  const z1 = Math.min(168, Math.ceil(-region.min.z) + 6);
  const nx = x1 - x0 + 3, nz = z1 - z0 + 3;
  if (nx < 5 || nz < 5 || nx * nz > 32e3) return null;
  const coords = [], uv2 = [], idx = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = i === 0 ? bounds.min.x : i === nx - 1 ? bounds.max.x : x0 + i - 1;
      const z = j === 0 ? -bounds.max.z : j === nz - 1 ? -bounds.min.z : z0 + j - 1;
      const k = j * nx + i;
      coords.push(x, 0, -z);
      uv2.push(
        (x - bounds.min.x) / (bounds.max.x - bounds.min.x),
        (z + bounds.max.z) / (bounds.max.z - bounds.min.z)
      );
      if (i < nx - 1 && j < nz - 1) idx.push(k, k + 1, k + nx, k + nx + 1, k + nx, k + 1);
    }
  const g = new T8.BufferGeometry();
  const position = new T8.Float32BufferAttribute(coords, 3).setUsage(T8.DynamicDrawUsage);
  g.setAttribute("position", position);
  g.setAttribute("uv", new T8.Float32BufferAttribute(uv2, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeTangents();
  const levels = [new Float32Array(nx * nz)];
  for (const { depth } of patches) {
    const heights = new Float32Array(nx * nz);
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        heights[j * nx + i] = depth.get(key(x0 + i - 1, z0 + j - 1)) ?? 0;
      }
    levels.push(heights);
  }
  let current = 0;
  const before = h.scene.onBeforeRender;
  const prepare = (...args) => {
    before.apply(h.scene, args);
    if (floor.geometry === flat || floor.geometry === g) floor.geometry = current && h.root.visible ? g : flat;
  };
  h.scene.onBeforeRender = prepare;
  return {
    height(x, z) {
      const a = x - x0 + 1, b = -z - z0 + 1;
      if (a < 1 || a >= nx - 2 || b < 1 || b >= nz - 2) return 0;
      const u = fraction(a), v = fraction(b), k = Math.floor(a) + Math.floor(b) * nx;
      const heights = levels[current];
      return u + v <= 1 ? heights[k] * (1 - u - v) + heights[k + 1] * u + heights[k + nx] * v : heights[k + nx + 1] * (u + v - 1) + heights[k + 1] * (1 - v) + heights[k + nx] * (1 - u);
    },
    show(n) {
      if (floor.geometry === flat || floor.geometry === g) floor.geometry = n ? g : flat;
      if (current === n) return;
      current = n;
      const heights = levels[current];
      for (let i = 0; i < heights.length; i++) position.setY(i, heights[i]);
      position.needsUpdate = true;
    },
    dispose() {
      if (h.scene.onBeforeRender === prepare) h.scene.onBeforeRender = before;
      if (floor.geometry === g) floor.geometry = flat;
      g.dispose();
    }
  };
}
function trench(h, source) {
  const { cuts, patches } = paths(h);
  const ground = bed(h, cuts, patches);
  const params = [], coords = [], uv2 = [], idx = [], ends = [0];
  for (const { center, right, span, seed, start, expire } of cuts) {
    const n = Math.max(2, Math.ceil(Math.min(320, span) / 0.79));
    const m2 = 2 * Math.ceil(halfWidth / 0.79);
    const dx = right.z * 2 * halfWidth / span, dz = -right.x * 2 * halfWidth / span;
    for (let j = 0; j <= m2; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n * Math.min(1, 320 / span), v = j / m2;
        const k = coords.length / 3;
        coords.push(
          center.x + right.x * (2 * u - 1) + dx * (2 * v - 1),
          0.03,
          center.z + right.z * (2 * u - 1) + dz * (2 * v - 1)
        );
        uv2.push(u, v);
        params.push(start, seed, span, expire);
        if (i > 0 && j > 0) {
          const a = k - n - 2;
          idx.push(a, k, a + 1, a, k - 1, k);
        }
      }
    ends.push(idx.length);
  }
  const geometry = new T8.BufferGeometry();
  const pos = new T8.Float32BufferAttribute(coords, 3).setUsage(T8.DynamicDrawUsage);
  geometry.setAttribute("position", pos);
  geometry.setAttribute("uv", new T8.Float32BufferAttribute(uv2, 2));
  geometry.setAttribute("cutData", new T8.Float32BufferAttribute(params, 4));
  geometry.setIndex(idx);
  const time = K6.uniform(0), texture8 = K6.texture(source);
  const m = layer("Qigong | scored bed");
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -1;
  m.fragmentNode = K6.wgslFn(scored)(
    K6.uv(),
    K6.attribute("cutData", "vec4"),
    K6.positionWorld.distance(K6.cameraPosition),
    time,
    texture8,
    K6.sampler(texture8)
  );
  const mesh = new T8.Mesh(geometry, m);
  mesh.frustumCulled = false;
  mesh.name = "Solar | ground scar";
  mesh.renderOrder = 2910;
  mesh.visible = false;
  mesh.layers.set(2);
  h.root.add(mesh);
  let previous = 0;
  return {
    draw(t) {
      let n = 0;
      while (n < cuts.length && cuts[n].start <= t + 1e-5) n++;
      mesh.visible = n > 0 && t < cuts[n - 1].start + 4.5;
      time.value = t;
      geometry.setDrawRange(0, ends[n]);
      let p = 0;
      while (p < patches.length && patches[p].t <= t + 1e-5) p++;
      if (previous === p) return;
      previous = p;
      if (ground) {
        ground.show(p);
        for (let i = 0; i < pos.count; i++) pos.setY(i, ground.height(pos.getX(i), pos.getZ(i)) + 0.037);
        pos.needsUpdate = true;
      }
    },
    dispose() {
      ground?.dispose();
      mesh.removeFromParent();
      geometry.dispose();
      m.dispose();
    }
  };
}

// gallery:textures.ts
import { PackLoader as PackLoader5 } from "../../src/fx/media.ts";
import * as T9 from "three/webgpu";
var names = [
  "GroundScar",
  "Smoke",
  "GlowSoft",
  "Glow",
  "NoiseCloud",
  "NoiseCell",
  "Spark",
  "RiftGrain"
];
async function loadTextures() {
  const textures = {};
  const loader = new PackLoader5();
  await Promise.all(
    names.map(async (name) => {
      const tex = await loader.loadAsync(assetUrl("fx/qi/") + name + ".png");
      tex.name = "T_FX_" + name;
      tex.wrapS = tex.wrapT = T9.RepeatWrapping;
      tex.minFilter = T9.LinearMipmapNearestFilter;
      textures[name] = tex;
    })
  );
  return textures;
}

// gallery:optics.ts
import * as T10 from "three/webgpu";
import * as K7 from "three/tsl";
var lighting = (
  /* wgsl */
  `
fn solarLighting(screen:vec2f,eyeDepth:f32,cam:mat4x4f,projection:mat4x4f,far:f32,
                 source:texture_2d<f32>,sourceS:sampler,origin:vec4f,axis:vec4f,surge:vec4f,
                 coord:vec2f,time:f32,flow:texture_3d<f32>,rep:sampler,lamps:mat4x4f,colors:mat4x4f,cold:f32) -> vec4f {
    var c=textureSampleLevel(source,sourceS,screen,0.).rgb;
    if(origin.w<.001){return vec4f(c,1.);}
    let eye=cam[3].xyz;
    let eyeRay=vec3f((2.*screen.x-1.)/projection[0].x,(1.-2.*screen.y)/projection[1].y,-1.);
    let ray=(cam*vec4f(eyeRay*eyeDepth,0.)).xyz;
    let dist=length(ray);
    let dir=ray/max(.001,dist);
    let p=eye+ray;
    let sky=eyeDepth>.992*far;
    let pulse=surge.y;
    let compress=select(.115*axis.w+.21*pulse,.21*surge.z+.19*surge.w,surge.x<0.);
    c*=vec3f(1.)-vec3f(.85,.97,1.)*compress;
    let base=c;
    let toPalm=origin.xyz-eye;
    let alongEye=clamp(dot(toPalm,dir),0.,dist);
    let transverse=toPalm-dir*alongEye;
    let shaft=dot(transverse,transverse);
    let airspace=select(smoothstep(-.46,.51,dist-length(toPalm)),1.,sky);
    c+=vec3f(1.,.386,.079)*origin.w*(.068*exp2(-shaft*2.37)+pulse*.094*exp2(-shaft*.57))*(.19+.81*airspace);
    let dx=dpdx(p);
    let dy=dpdy(p);
    if(!sky){
        let offset=origin.xyz-p;
        let d2=dot(offset,offset);
        if(surge.x>=0. && surge.x<.63){
            let d=sqrt(d2);
            let wave=d-25.*surge.x;
            let flash=exp2(-wave*wave*.47)*(1.-smoothstep(.06,.61,surge.x))*smoothstep(1.15,2.7,d);
            c+=vec3f(1.,.43,.127)*flash*(.19+.73*min(c.r,1.));
        }
        let along=max(0.,dot(-offset,axis.xyz));
        let delta=offset+axis.xyz*along*axis.w;
        let amber=vec3f(1.,.366,.075);
        let dBeam=dot(delta,delta);
        c+=amber*origin.w*(.115*exp2(-.51*dBeam)+.028*exp2(-.068*dBeam))*smoothstep(.38,2.2,d2);
        if(d2<3.61 && dist<7.){
            var sn=cross(dx,dy);
            sn*=inverseSqrt(max(1.e-18,dot(sn,sn)));
            if(dot(sn,dir)>0.){sn=-sn;}
            let ndotl=saturate(.34+.72*dot(sn,normalize(offset+vec3f(.00001))));
            let fres=1.-saturate(dot(sn,-dir));
            let rim=fres*fres*fres*ndotl;
            let area=.21*origin.w*(1.-smoothstep(.36,3.61,d2));
            c+=area*amber*(1.96*rim+.034*ndotl);
        }
        if(abs(p.y)<.08 && dist<85.){
            let rayS=reflect(dir,vec3f(0.,1.,0.));
            let sideS=axis.xyz-rayS*dot(axis.xyz,rayS);
            let lineS=clamp(-dot(offset,sideS)/max(.001,dot(sideS,sideS)),0.,65.)*axis.w;
            let toS=offset+lineS*axis.xyz;
            let dirS=normalize(toS+vec3f(0.,.001,0.));
            let glintS=length((dirS-rayS)*vec3f(1.,.42,1.));
            let wetS=.38+.25*sin(p.x*2.3-p.z*.6)*cos(p.x*.7+p.z*1.43);
            c+=vec3f(.82,.44,.155)*origin.w*wetS*saturate(dirS.y*9.)*(2.46*exp2(-46.*glintS)+.31*exp2(-9.9*glintS))/(1.+.0018*dot(toS,toS));
        }
    }
    c+=solarVapour(eye,dir,dist,coord,time,flow,rep,lamps,colors);
    let glow=c-base;
    return vec4f(base+mix(glow,glow.bgr,cold),1.);
}
${vapour}
`
);
var count = 10;
var fields = Array.from({ length: count }, (_, i) => "pocket" + i);
var refraction = (
  /* wgsl */
  `
fn pressureLens(screen:vec2f,coord:vec2f,eyeDepth:f32,source:texture_2d<f32>,sourceS:sampler,
                shelter:vec4f,ripple:vec4f,pulse:vec4f,config:vec4f,
                ${fields.map((x) => x + ":mat4x4f").join(",")}) -> vec4f {
    let aspect=vec2f(config.x,1.);
    let p=screen*aspect;
    var offset=vec2f(0.);
    ${fields.map((x, i) => "if(config.y>" + i + ".){offset+=airPocket(p,eyeDepth," + x + ");}").join("\n    ")}
    var uv=screen;
    if(ripple.w>0.){
        let d=p-ripple.xy*aspect;
        let r=length(d)+.00001;
        let x=(r-ripple.z)/max(pulse.w,.0001);
        uv-=d/r/aspect*(x*exp(-x*x)*2.33*ripple.w);
        if(ripple.w>.004 && ripple.z>.02){
            let ratio=r/ripple.z;
            if(ratio<1.1 && ratio>.21){
                let n=d/r;
                let phase=17.*config.z;
                let curl=sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
                let edge=(ratio-.78+.057*curl)*6.;
                let fade=smoothstep(.004,.039,ripple.w)*smoothstep(.026,.135,ripple.z);
                offset+=(n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
            }
        }
    }
    let edgeDist=min(screen,vec2f(1.)-screen)*aspect;
    var gain=smoothstep(.001,.036,min(edgeDist.x,edgeDist.y));
    if(shelter.w>0.){
        let scale=vec2f(1.,.49)/max(.005,shelter.z);
        let actor=(p-shelter.xy)*scale;
        gain*=smoothstep(.61,1.26,min(length(actor),length(actor+offset*scale)));
    }
    uv+=(offset/aspect)*(gain*inverseSqrt(1.+dot(offset,offset)*2150.));
    if(pulse.z<.00001){return vec4f(textureSampleLevel(source,sourceS,uv,0.).rgb,1.);}
    let fromCenter=uv-pulse.xy;
    let s=pulse.z*saturate(length(fromCenter)/.4);
    let noise=fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
    let dither=noise*s*.1;
    let fringe=(uv-vec2f(.5))*(s*.05);
    let nearUV=uv+fromCenter*(dither-.2*s);
    let farUV=uv+fromCenter*(dither-.08*s);
    let a=vec3f(textureSampleLevel(source,sourceS,nearUV,0.).r,
                textureSampleLevel(source,sourceS,nearUV+fringe,0.).g,
                textureSampleLevel(source,sourceS,nearUV+fringe*2.,0.).b);
    let b=vec3f(textureSampleLevel(source,sourceS,farUV,0.).r,
                textureSampleLevel(source,sourceS,farUV+fringe,0.).g,
                textureSampleLevel(source,sourceS,farUV+fringe*2.,0.).b);
    return vec4f(mix(a,b,.75),1.);
}
fn airPocket(p:vec2f,depth:f32,pocket:mat4x4f) -> vec2f {
    let ab=pocket[0];
    let s=pocket[1];
    let d=pocket[2];
    let bound=max(s.x,s.y);
    if(any(abs(p-.5*(ab.xy+ab.zw))>.5*abs(ab.zw-ab.xy)+vec2f(bound))){return vec2f(0.);}
    let axis=ab.zw-ab.xy;
    let u=saturate(dot(p-ab.xy,axis)/max(1.e-7,dot(axis,axis)));
    let r=max(.002,mix(s.x,s.y,u));
    let v=(p-ab.xy-axis*u)/r;
    let rr=dot(v,v);
    if(rr>=1.){return vec2f(0.);}
    let front=1./mix(1./d.x,1./d.y,u)-d.z*.72;
    let exposed=smoothstep(front-.54,front+.23,depth);
    let radial=sqrt(max(1.e-7,rr));
    let n=v/radial;
    let clock=s.w;
    let swirl=sin(6.4*v.x+3.6*v.y+u*11.+clock*1.3)*cos(5.8*v.y-2.2*v.x+clock*.87);
    let wave=radial-d.w+.082*swirl;
    let compression=exp2(-wave*wave*36.)-.72*exp2(-52.*(wave-.225)*(wave-.225));
    let heat=sin(17.*v.y+u*31.+clock*1.84+swirl*2.)*.38+.62*swirl;
    let gate=smoothstep(.083,d.w*.71,radial)*(1.-smoothstep(.78,1.,radial));
    return (n*(compression+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*exposed*s.z*(1.-.28*u);
}
`
);
function optics(h, depth, flow) {
  const chargeSize = h.params.chargeSize ?? 1;
  const beamWidth = h.params.beamWidth ?? 1;
  const blastRadius = h.params.blastRadius ?? 1;
  const impactSize = h.params.impactSize ?? 1;
  const density = K7.texture3D(flow), time = K7.uniform(0);
  const geo = new T10.PlaneGeometry(2, 2);
  const background = K7.viewportTexture(), foreground = K7.viewportTexture();
  background.value.magFilter = background.value.minFilter = T10.LinearFilter;
  foreground.value.magFilter = foreground.value.minFilter = T10.LinearFilter;
  const origin = K7.uniform(new T10.Vector4()), axis = K7.uniform(new T10.Vector4()), surge = K7.uniform(new T10.Vector4());
  const shelter = K7.uniform(new T10.Vector4()), ripple = K7.uniform(new T10.Vector4());
  const pulse = K7.uniform(new T10.Vector4()), config = K7.uniform(new T10.Vector4());
  const uniforms = fields.map(() => K7.uniform(new T10.Matrix4()));
  function opticalPass(name, order, frag) {
    const m = layer(name);
    m.depthTest = false;
    m.vertexNode = K7.vec4(K7.positionGeometry.xy, 0.5, 1);
    m.userData.screenPass = true;
    m.fragmentNode = frag;
    const mesh = new T10.Mesh(geo, m);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = order;
    mesh.layers.set(2);
    mesh.name = name;
    h.root.add(mesh);
    return mesh;
  }
  const base = opticalPass(
    "Solar | incident light",
    2899,
    K7.wgslFn(lighting)(
      K7.screenUV,
      depth,
      K7.cameraWorldMatrix,
      K7.cameraProjectionMatrix,
      K7.cameraFar,
      background,
      K7.sampler(background),
      origin,
      axis,
      surge,
      K7.screenCoordinate,
      time,
      density,
      K7.sampler(density),
      h.state.lamps,
      h.state.colors,
      h.state.ice
    )
  );
  const lens = opticalPass(
    "Solar | air wake",
    3690,
    K7.wgslFn(refraction)(
      K7.screenUV,
      K7.screenCoordinate,
      depth,
      foreground,
      K7.sampler(foreground),
      shelter,
      ripple,
      pulse,
      config,
      ...uniforms
    )
  );
  const a = new V(), b = new V(), look = new V(), p = new V(), end = new V();
  let n = 0, focal = 1, eye = h.camera;
  function project(point, out) {
    const z = distanceAlong(point, eye.position, look);
    out.copy(point).project(eye);
    out.set((out.x * 0.5 + 0.5) * eye.aspect, 0.5 - out.y * 0.5, z);
  }
  const trace = (head, tail, r, power, phase, throat) => {
    if (power < 0.08 || r <= 0) return;
    project(head, a);
    project(tail, b);
    if (a.z < 0.65 || b.z < 0.45) return;
    const ra = Math.min(0.38, r * focal / a.z), rb = Math.min(0.38, r * focal / b.z);
    const bound = Math.max(ra, rb);
    if (bound < 4e-3 || Math.max(a.x, b.x) < -bound || Math.min(a.x, b.x) > eye.aspect + bound || Math.max(a.y, b.y) < -bound || Math.min(a.y, b.y) > 1 + bound)
      return;
    const strength = Math.min(0.024, 1.96 * power / 1080, 0.29 * bound) * saturate((a.z - 0.65) / 1.65);
    let i = n;
    if (n >= count) {
      i = 0;
      for (let j = 1; j < count; j++) if (uniforms[j].value.elements[6] < uniforms[i].value.elements[6]) i = j;
      if (strength <= uniforms[i].value.elements[6]) return;
    } else n++;
    uniforms[i].value.set(a.x, ra, a.z, 0, a.y, rb, b.z, 0, b.x, strength, r, 0, b.y, phase, throat, 0);
  };
  const release = h.samples.find((s) => s.marks.clock?.z >= 0);
  const anchor = release?.marks.anchor?.clone() ?? release?.marks.solar?.clone().addScaledVector(release.marks.axis, 0.385);
  const focus = anchor?.clone().addScaledVector(release.marks.axis, 40);
  const contactOn = h.samples.find((s) => s.marks.contact)?.t ?? 0;
  return {
    trace,
    draw(f, q) {
      n = 0;
      time.value = f.t;
      eye = f.camera;
      eye.getWorldDirection(look);
      focal = 0.5 * eye.projectionMatrix.elements[5];
      base.visible = q.active && q.energy > 1e-3;
      const { x: age, y: charge, z: shot, w: push } = q.clock;
      origin.value.set(q.emitter.x, q.emitter.y, q.emitter.z, q.energy);
      axis.value.set(q.axis.x, q.axis.y, q.axis.z, q.fire ? q.span.z : 0);
      surge.value.set(shot, q.pulse, charge, push);
      const m = f.marks;
      config.value.set(eye.aspect, 0, m.game?.x ?? f.t, 0);
      pulse.value.set(0.5, 0.5, 0, 0.05);
      ripple.value.set(0, 0, 0, 0);
      if (q.active && q.fire) {
        if (m.contact && m.spot) {
          const t = m.beat?.x ?? Math.max(0, f.t - contactOn);
          const u = fraction(t * 4.7);
          trace(
            m.contact,
            m.contact,
            m.spot.x * (0.32 + 0.33 * u) * impactSize,
            (m.beat?.y ?? 1) * 4.6 * (1 - u),
            t * 18,
            0.69
          );
        }
        p.copy(q.emitter).addScaledVector(q.axis, 0.7 + 2.1 * saturate(shot / 0.06));
        end.copy(q.emitter).addScaledVector(q.axis, Math.min(q.span.x, 24 + shot * 90));
        trace(p, end, 2.37 * beamWidth, (5.1 + 6.1 * q.pulse) * q.span.z, shot * 16, 0.61);
        trace(
          q.emitter,
          q.emitter,
          0.91 + 3.33 * (1 - Math.exp(-shot * 6.6)) * blastRadius,
          9.8 * Math.exp(-shot * 4.75) * q.span.z,
          shot * 24,
          0.68
        );
        const elapsed = Math.max(0, f.t - (release?.t ?? q.launch) + 1 / 60);
        if (elapsed < 0.45) {
          project(anchor ?? q.anchor, a);
          if (a.z > 0.3) {
            const u = saturate(elapsed / 0.45), rr = Math.min(1.6, 4.5 * blastRadius * focal / a.z);
            ripple.value.set(a.x / eye.aspect, a.y, rr * u * (2 - u), 0.014 * (1 - u) * (1 - u));
            pulse.value.w = Math.max(rr * 0.16, 0.012);
          }
          project(focus ?? end, a);
          pulse.value.x = T10.MathUtils.clamp(a.x / eye.aspect, -0.5, 1.5);
          pulse.value.y = T10.MathUtils.clamp(a.y, -0.5, 1.5);
          pulse.value.z = 0.55 * 0.28 * (1 - saturate(elapsed / 0.24)) ** 2;
        }
      } else if (q.active) {
        const radius2 = (0.57 + 0.37 * charge) * T10.MathUtils.lerp(chargeSize, 1, push);
        trace(
          q.emitter,
          q.emitter,
          radius2,
          q.span.w * (1.15 + 2.25 * charge + 1.96 * q.intake) * (1 - push),
          -age * 14,
          0.56
        );
      }
      project(p.copy(f.hero).addScaledVector(up, 0.74), a);
      shelter.value.set(a.x, a.y, Math.min(0.226, 0.57 * focal / a.z), a.z > 0.25 ? a.z : 0);
    },
    finish() {
      config.value.y = n;
      lens.visible = n > 0 || ripple.value.w > 0 || pulse.value.z > 1e-5;
    },
    dispose() {
      for (const m of [base, lens]) {
        m.removeFromParent();
        m.material.dispose();
      }
      geo.dispose();
      background.value.dispose();
      foreground.value.dispose();
    }
  };
}

// gallery:radiance.ts
import * as T11 from "three/webgpu";
import * as K8 from "three/tsl";
var amber = (
  /* wgsl */
  `
fn amberWash(p:vec2f,params:vec2f) -> vec4f {
    let r=length(p);
    let t=params.x*3.8;
    let drift=vec2f(.13,-.21)*t;
    let n=washGrain(p*4.6+drift)*.66+washGrain(p*12.5-drift)*.34-.5;
    let phi=atan2(p.y,p.x+.00001);
    let phase=phi*3.-r*10.+t;
    let lobe=.5+.5*cos(phase+n*1.4);
    let d=r*(1.10-.30*lobe)+.045*sin(phase*2.+r*6.+n*3.)-n*.24;
    let vein=.5+.5*cos(phase*2.+r*16.+n*5.);
    let pool=1.-smoothstep(.34,.75,d);
    let lip=smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
    let wisp=smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
    let haze=max(0.,mix(r,d,.27));
    let falloff=exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
    let mask=falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n);
    let c=mix(vec3f(.072,.008,.018),vec3f(.30,.045,.009),saturate(.24+.21*lip+.12*vein+.13*n));
    let alpha=mask*params.y*.385;
    return vec4f(c*alpha,alpha);
}
fn washHash(p:vec2f) -> f32 {
    var a=fract(p.xyx*vec3f(.1031,.11369,.13787));
    a+=vec3f(dot(a,a.yzx+vec3f(19.19)));
    return fract((a.x+a.y)*a.z);
}
fn washGrain(p:vec2f) -> f32 {
    let i=floor(p);
    var f=fract(p);
    f=f*f*(vec2f(3.)-2.*f);
    return mix(mix(washHash(i),washHash(i+vec2f(1.,0.)),f.x),
        mix(washHash(i+vec2f(0.,1.)),washHash(i+vec2f(1.)),f.x),f.y);
}
`
);
var contact = (
  /* wgsl */
  `
fn contactFrag(p:vec2f,beatParam:vec3f) -> vec4f {
    let t=beatParam.x;
    let gate=beatParam.y;
    let r=length(p);
    let n=p/max(.0001,r);
    let a=atan2(n.y,n.x+.00001);
    let lobe=.013*sin(5.*a+t*16.)+.009*sin(11.*a-t*25.)+.006*sin(17.*a+18.*t);
    let beat=.92+.058*sin(28.*t)+.032*sin(56.3*t);
    let d=r+lobe*smoothstep(.03,.17,r);
    let pin=1.-smoothstep(.042,.135,d);
    let amber=1.-smoothstep(.099,.165,d);
    let filament=exp2(-pow(abs(d-.147+.009*sin(a*9.-24.*t))*88.,2.));
    let rim=exp2(-pow(abs(d-.202-lobe*.72)*49.,2.));
    let heat=exp2(-r*r*23.);
    let eclipse=(1.-smoothstep(.227,.39,d))*.985;
    var rays=streak(p,.019,1.)*7.8+streak(vec2f(dot(p,vec2f(.36,.933)),dot(p,vec2f(-.933,.36))),.021,.77)*3.35;
    rays+=streak(vec2f(dot(p,vec2f(.72,-.694)),dot(p,vec2f(.694,.72))),.012,.54)*1.3;
    let splinter=pow(saturate(.5+.5*sin(19.*a+2.6*sin(7.*a)+t*4.8)),12.);
    let reach=.39+.15*sin(13.*a+t*13.)+.12*cos(8.*a-t*21.);
    rays+=splinter*4.3*saturate(1.-r/max(.22,reach*1.21));
    let u=fract(t*4.7);
    let front=.21+.53*u*(2.-u);
    let corona=exp2(-pow(abs(d-front)*34.,2.))*u*(1.-u)*(1.2+.88*sin(6.*a+t*21.));
    let gold=vec3f(1.,.325,.028);
    var energy=vec3f(5.8,3.1,.99)*pin+vec3f(2.26,.54,.025)*amber;
    energy+=gold*.88*(rim*(.42+.29*sin(a*3.+t*12.))+.12*heat+corona+.85*filament);
    let spark=.58+.42*smoothstep(.12,.36,r);
    energy+=mix(vec3f(.68,.265,.048),vec3f(.62,.135,.026),smoothstep(.19,.76,r))*spark*rays;
    energy+=vec3f(.104,.017,.001)*exp2(-r*r*5.3);
    return vec4f(energy*gate*(beat+.34*beatParam.z)*(1.-smoothstep(.83,1.,r)),eclipse*gate);
}
fn streak(p:vec2f,width:f32,span:f32) -> f32 {
    let d=abs(p.y)/max(.001,width*(1.-.72*saturate(abs(p.x)/span)));
    return exp2(-d*d)*pow(saturate(1.-abs(p.x)/span),1.55);
}
`
);
function radiance(h) {
  const chargeSize = h.params.chargeSize ?? 1;
  const beamWidth = h.params.beamWidth ?? 1;
  const impactSize = h.params.impactSize ?? 1;
  const quad = new T11.PlaneGeometry(2, 2);
  const local = K8.varying(K8.positionGeometry.xy);
  function panel(name, order, frag) {
    const m = layer(name);
    m.fragmentNode = frag;
    const mesh = new T11.Mesh(quad, m);
    mesh.name = name;
    mesh.renderOrder = order;
    mesh.visible = false;
    h.root.add(mesh);
    return mesh;
  }
  const wash = K8.wgslFn(amber);
  const low = K8.uniform(new T11.Vector2()), high = K8.uniform(new T11.Vector2()), beat = K8.uniform(new V());
  const inlet = panel("Amber | palm", 2905, wash(local, low));
  const outlet = panel("Amber | beam", 2905, wash(local, high));
  const spot = panel("Solar | impact nucleus", 3086, K8.wgslFn(contact)(local, beat));
  const key2 = new T11.PointLight(new T11.Color(1, 0.645, 0.324).convertSRGBToLinear(), 0, 5.5);
  const spill = new T11.PointLight(new T11.Color(1, 0.68, 0.38).convertSRGBToLinear(), 0, 11);
  key2.name = "Qigong | palm";
  spill.name = "Qigong | throw";
  h.root.add(key2, spill);
  const look = new V(), v = new V();
  const onset = h.samples.find((s) => s.marks.contact)?.t ?? 0;
  function air(f, mesh, params, pos, width, height, strength, age) {
    const c = f.camera;
    const depth = distanceAlong(pos, c.position, look);
    if (depth <= c.near) return;
    width *= 1.12;
    height *= 0.99;
    const limit = depth / c.projectionMatrix.elements[5];
    const k = Math.min(1, limit * 1.16 / Math.max(1e-3, width * 0.62, height));
    strength *= smooth(0.09, 0.48, k);
    if (strength < 5e-3) return;
    mesh.visible = true;
    mesh.position.copy(pos).addScaledVector(look, 0.08 * height * k);
    mesh.quaternion.copy(c.quaternion);
    mesh.scale.set(width * k, height * k, 1);
    params.set(age, strength);
  }
  function lamp(i, light) {
    const offset = 4 * i;
    light.position.toArray(h.state.lamps.value.elements, offset);
    h.state.lamps.value.elements[offset + 3] = 1 / (light.distance * light.distance);
    const c = h.state.colors.value.elements;
    c[offset] = light.intensity * light.color.r;
    c[offset + 1] = light.intensity * light.color.g;
    c[offset + 2] = light.intensity * light.color.b;
  }
  return {
    draw(f, q) {
      h.state.charge.value = q.active ? Math.min(1e-4, q.energy) : 0;
      if (q.active) h.state.target.value.copy(q.emitter);
      h.state.lamps.value.elements.fill(0);
      h.state.colors.value.elements.fill(0);
      inlet.visible = outlet.visible = spot.visible = false;
      if (!q.active) {
        key2.intensity = spill.intensity = 0;
        return;
      }
      const { camera: c, marks: m } = f;
      const { x: age, y: charge, z: shot } = q.clock;
      c.getWorldDirection(look);
      const flicker = 1 + 0.056 * Math.sin(age * 12) + 0.043 * Math.sin(age * 19.3);
      key2.position.copy(q.emitter).addScaledVector(q.cameraRight, 0.105).addScaledVector(up, 0.07);
      key2.intensity = (q.fire ? 2.87 : 1.66) * q.energy * flicker;
      spill.position.copy(q.emitter);
      if (q.fire) spill.position.addScaledVector(q.axis, 4.3);
      else spill.position.addScaledVector(q.cameraRight, -0.82).addScaledVector(q.cameraDir, 1.35);
      spill.intensity = (q.fire ? 26.5 + 7 * q.pulse : 6.2) * q.energy;
      lamp(0, key2);
      lamp(1, spill);
      const pushed = smooth(0, 0.12, shot);
      const scale = q.fire ? (1 + 0.45 * pushed) * beamWidth : (0.55 + 0.7 * smooth(0, 1, charge)) * T11.MathUtils.lerp(chargeSize, 1, q.clock.w);
      const tail = 1 - smooth(life * 0.6, life, shot);
      air(f, inlet, low.value, q.anchor, scale * 1.42, scale * 1.09, 0.87 * smooth(0, 0.19, age) * tail, age);
      if (pushed > 0)
        air(
          f,
          outlet,
          high.value,
          v.copy(q.anchor).addScaledVector(q.axis, 3.4),
          2.15 * beamWidth,
          1.45 * beamWidth,
          0.56 * pushed * tail,
          age
        );
      if (!q.fire || !m.contact) return;
      const z = distanceAlong(m.contact, c.position, look);
      if (z < 1.05) return;
      const offset = Math.min(1.42, 0.044 * z);
      const elapsed = Math.max(0, f.t - onset);
      if (m.beat) beat.value.copy(m.beat);
      else beat.value.set(elapsed, 1 - smooth(0.79, 1, shot / life), Math.exp(-elapsed * 13));
      const size = T11.MathUtils.lerp(0.365, 0.305, T11.MathUtils.clamp((z - 10) / 175, 0, 1));
      const radius2 = m.spot && f.source ? m.spot.x * 0.5 : size * (z - offset) / c.projectionMatrix.elements[5] * (1 + 0.105 * beat.value.z);
      spot.position.copy(m.contact).lerp(c.position, offset / z);
      spot.quaternion.copy(c.quaternion);
      spot.scale.set(radius2 * impactSize, radius2 * impactSize, 1);
      spot.visible = true;
    },
    dispose() {
      h.state.charge.value = 0;
      h.state.lamps.value.elements.fill(0);
      h.state.colors.value.elements.fill(0);
      for (const mesh of [inlet, outlet, spot]) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
      quad.dispose();
      for (const light of [key2, spill]) {
        light.removeFromParent();
        light.dispose();
      }
    }
  };
}

// gallery:index.ts
var parameters = [
  {
    id: "chargeSize",
    label: "Charge orb size",
    min: 0.55,
    max: 1.65,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.92
  },
  {
    id: "intakeReach",
    label: "Intake radius",
    min: 0.45,
    max: 1.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 0.64
  },
  {
    id: "ribbonWidth",
    label: "Intake ribbon width",
    min: 0.25,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 1.92
  },
  {
    id: "beamWidth",
    label: "Beam width",
    min: 0.5,
    max: 1.7,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.1
  },
  {
    id: "coilSpread",
    label: "Coil spread",
    min: 0,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.1
  },
  {
    id: "coilTwist",
    label: "Coil twist",
    min: 0,
    max: 3,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 3.95
  },
  {
    id: "blastRadius",
    label: "Launch wave radius",
    min: 0.4,
    max: 1.6,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 2.96
  },
  {
    id: "impactSize",
    label: "Impact size",
    min: 0.5,
    max: 1.7,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.1
  },
  ...castControls
];
async function create(h) {
  const q = new SolarState(h);
  const [stream, maps, flow] = await Promise.all([solarMesh(h), loadTextures(), loadFlow()]);
  const [scars, inlay2] = await Promise.all([
    seams(h, maps.GroundScar),
    loadInlay(h, maps.RiftGrain, maps.GroundScar)
  ]);
  const path = trench(h, maps.GroundScar);
  const lights = radiance(h);
  const lens = optics(h, stream.eyeDepth, flow);
  const quarry = spall(h, [...scars.sites, ...inlay2.sites], maps.RiftGrain);
  const hits = strike(h, maps, stream.eyeDepth, lens.trace, quarry);
  return {
    draw(f) {
      q.update(f);
      h.root.userData.bloom = q.active && !q.fire ? 0.072 : void 0;
      stream.show(q.active, q.fire);
      if (q.active) {
        stream.origin.copy(q.emitter);
        stream.basis.copy(q.basis);
        stream.clock.copy(q.clock);
        stream.span.copy(q.span);
      }
      lights.draw(f, q);
      lens.draw(f, q);
      hits.draw(f);
      inlay2.draw(f.t);
      scars.draw(f);
      path.draw(f.t);
      lens.finish();
    },
    dispose() {
      h.root.userData.bloom = void 0;
      path.dispose();
      scars.dispose();
      inlay2.dispose();
      hits.dispose();
      quarry.dispose();
      lens.dispose();
      lights.dispose();
      stream.dispose();
      flow.dispose();
      for (const t of Object.values(maps)) t.dispose();
    }
  };
}
export {
  create,
  parameters
};
