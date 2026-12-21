import * as T from 'three/webgpu'
import {palette as pal,structures,tint} from '../game/catalog.ts'
import type {Effect,Shot} from '../game/entities.ts'
import type {View} from '../game/reel.ts'
import {clamp,ease,random,TAU,vec} from '../game/terrain.ts'
import {Brush,frame,white} from './brush.ts'
import {flat,turn,type V} from './form.ts'

function bolt(b:Brush,from:V,to:V,color:number,power:number,seed:number,width=.12){
  const rand=random(seed),n=21,d=from.distanceTo(to)
  const path=Array.from({length:n+1},(_,i)=>{
    const t=i/n,f=Math.sin(t*Math.PI)**.65*d*.085
    return from.clone().lerp(to,t).add(vec((rand()-.5)*f,(rand()-.5)*f*.83,(rand()-.5)*f))
  })
  b.line(path,width,color,power*5,false)
  b.line(path,width*4.7,color,power*.78)
  for(let i=2;i<n-2;i+=3){
    const dir=to.clone().sub(from).multiplyScalar(.1)
    dir.x+=d*.12*(rand()-.5);dir.z+=d*.11*(rand()-.5)
    const branch=[path[i]]
    for(let j=0;j<5;j++)branch.push(branch[j].clone().addScaledVector(dir,.44).add(vec(rand()-.5,rand()-.5,rand()-.5)))
    b.line(branch,width*.46,color,power*2)
  }
}
function implosion(b:Brush,p:V,s:number,t:number,col:number,seed:number){
  const rng=random(seed)
  const q=frame(b.camera.position.clone().sub(p)).q.multiply(turn(0,0,.27))
  const axis=q.clone().multiply(turn(1.43))
  b.cores.put(p,q,vec(s,s,s),0x080418,.48)
  for(let j=0;j<3;j++){
    b.ring(p,s*(1.008+j*.019),j===1?white:col,j===1?6:3,q)
    b.arc(p,q,s*(1.04+.044*j),1.75*t+j*1.98,1.75*t+j*1.98+5.52,.153*s,col,1.9)
  }
  b.glow(p,s*6,col,1.18)
  for(let i=0;i<24;i++){
    const r=(1.1+rng()*1.32)*s
    const a=2*t*(s/r)+i*2.84
    const end=a+2+rng()*4
    const path=Array.from({length:48},(_,j)=>{
      const th=a+(end-a)*j/47
      const y=Math.sin(a*2+th*5)*.023*s
      const radius=r*(1+.036*Math.sin(3*th+a))
      const v=vec(Math.cos(th)*radius,Math.sin(th)*radius,y)
      return v.applyQuaternion(axis).add(p)
    })
    b.line(path,(.02+.092*rng())*s,i%4===0?white:col,1.4*(s/r))
  }
  for(let i=0;i<92;i++){
    const a=i*2.4+t*(.48+rng())
    const r=s*(1.36+(1-(rng()+t*.26)%1)*2.12)
    const v=vec(r*Math.cos(a),r*Math.sin(a),Math.sin(3*a)*.23*s).applyQuaternion(axis).add(p)
    if(i%3===0)b.debris.put(v,turn(a,t,a),vec(.09,.14,.085).multiplyScalar(s*rng()),0x564764,.75)
    else b.spark(v,s*.013,col,1.42)
  }
}
function ribbonOrb(b:Brush,p:V,r:number,t:number,c:number,dir:V,strength:number){
  const axes=frame(dir),rand=random(791)
  b.flare(p,r*.58,c,2.5)
  b.seal(p,r*1.42,c,1.12,t,axes.q)
  for(let i=0;i<7;i++){
    const q=turn(t*.74+i,.61*i-t*.23,i*2.43)
    b.arc(p,q,r*(.9+.042*i),t*3,t*3+4.8,r*.18,c,3.6)
  }
  for(let j=0;j<8;j++){
    const points=[]
    const phase=t*.98+TAU*j/8
    for(let i=0;i<=48;i++){
      const u=i/48,a=phase+u*(5.1+.36*Math.sin(2*phase))+.53*Math.cos(u*9-t*3)
      const d=r*(.51+u*u*8.4)
      points.push(p.clone().addScaledVector(axes.right,Math.cos(a)*d).addScaledVector(axes.up,Math.sin(a)*d*.78).addScaledVector(dir,d*Math.cos(a*1.7)))
    }
    b.line(points,r*.093,c,1.7*strength)
    b.line(points,r*.39,c,.25*strength)
    for(let i=0;i<8;i++){
      const u=(rand()+t*-.5+1e4)%1
      const tip=points[Math.floor(u*48)].clone().add(vec(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(.25))
      b.spark(tip,r*.059,c,.92)
    }
  }
}
function helix(b:Brush,from:V,to:V,r:number,c:number,t:number,energy:number){
  const dir=to.clone().sub(from)
  const {right,up,q}=frame(dir)
  b.ray(from,to,r*.43,white,energy*4.3)
  b.ray(from,to,r*1.42,c,energy*2.6)
  b.ray(from,to,r*3.9,c,energy*.57)
  b.flare(from,r*.58,c,energy*2);b.flare(to,r*1.1,c,energy)
  for(let j=0;j<11;j++){
    const points=[]
    for(let i=0;i<=48;i++){
      const u=i/48,a=j*TAU/11+u*18-8*t,w=r*(.85+.29*Math.cos(t*8+u*29+j))*Math.sin(Math.PI*u)**.25
      points.push(from.clone().addScaledVector(dir,u).addScaledVector(right,Math.cos(a)*w).addScaledVector(up,Math.sin(a)*w))
    }
    b.line(points,r*(j%2?.1:.06),c,1.73*energy)
  }
  for(let i=0;i<8;i++){
    const u=(t*1.98+i/8)%1
    b.ring(from.clone().addScaledVector(dir,u),r*(1+u*.92),c,energy*1.73*(1-u),q)
  }
}
function meteor(b:Brush,s:Shot){
  const p=s.at,t=s.age,q=frame(s.v)
  const r=s.art==='meteor'?1.7:.58
  b.debris.put(p,turn(t,t*3,t*.4),vec(r,r,r),0x5b2011,2.15)
  b.glow(p,r*7,s.color,2)
  for(let i=0;i<12;i++){
    const a=i*TAU/12+t*1.37
    const tip=p.clone().addScaledVector(q.right,r*Math.cos(a)).addScaledVector(q.up,r*Math.sin(a))
    const tail=tip.clone().addScaledVector(q.forward,-r*(4.7+Math.sin(i*7+t*19)*1.34))
    const path=Array.from({length:12},(_,j)=>tip.clone().lerp(tail,j/11).addScaledVector(q.right,.25*r*Math.cos(j+i+7*t)))
    b.line(path,.39*r,i%4?s.color:0xff4930,1.52)
    b.glow(tip,r*1.6,s.color,2.52)
  }
}
function projectile(b:Brush,s:Shot,time:number){
  const a=s.at,c=s.color,t=s.age
  const {q,forward}=frame(s.v)
  const back=a.clone().addScaledVector(forward,-Math.min(5,s.v.length()*t))
  switch(s.art){
    case 'hole':implosion(b,a,.59,t,c,14);return
    case 'meteor':case 'shower':meteor(b,s);return
    case 'star':{
      b.ring(a,s.r*1.33,c,3)
      for(let i=0;i<4;i++){
        const angle=i*TAU/4+time*12
        b.arc(a,flat,1.17*s.r,angle,angle+1.97,s.r*.31,white,2)
      }
      break
    }
    case 'swords':case 'volley':{
      const tip=a.clone().addScaledVector(forward,-1.9)
      b.streak(a,tip,.125,c,5)
      const side=vec(.24,0,0).applyQuaternion(q)
      b.ray(tip.clone().add(side),tip.clone().sub(side),.073,c,3)
      b.ring(tip,.14,white,2,q)
      break
    }
    case 'ice':case 'water':case 'fuse':{
      const r=s.r*(1+.08*Math.sin(time*15))
      b.flare(a,r*.63,c,.76)
      for(let i=0;i<7;i++)b.arc(a,turn(time+i,i*4.1),r,t*5,4+t*5,.18*r,c,1.4)
      break
    }
    default:b.flare(a,s.r*.7,c,1.23)
  }
  if(t>.001){
    b.ray(a,back,Math.min(s.r,.18),c,2)
    b.ray(a,back,s.r*1.6,c,.34)
  }
}
function flower(b:Brush,p:V,q:T.Quaternion,size:number,t:number,power:number){
  const col=pal.rose
  for(let j=0;j<10;j++){
    const tilt=j*TAU/10+t*.79
    const r=size*(j%2===0?.68:1)
    const rot=q.clone().multiply(turn(0,0,tilt))
    for(let k=0;k<4;k++){
      const points=[]
      for(let i=0;i<=28;i++){
        const a=i*TAU/28
        const x=Math.sin(a)*(.3+.04*k)*r
        const y=(1-Math.cos(a))*.54*r
        const z=r*(Math.sin(a)*.184+.48*y*y/(r*r)+k*.052)
        points.push(vec(x,y,z).applyQuaternion(rot).add(p))
      }
      b.line(points,r*(k===0?.035:.013),k===0?white:col,power*(k===0?2.4:.94))
    }
    const petal=vec(0,.59*r,.22*r).applyQuaternion(rot).add(p)
    b.petals.put(petal,rot,vec(.41*r,.58*r,.053*r),col,power*.26)
  }
  b.flare(p,size*.124,white,power*2.5)
  b.glow(p,size*3,col,power*.57)
}
function wind(b:Brush,e:Effect){
  const p=e.at,s=e.radius,col=e.color
  const t=e.age,life=t/e.life,r=s*ease(0,.3,life)*ease(1,.68,life)
  const twister=e.art==='storm'
  const q=twister?turn():frame(e.to.clone().sub(p)).q.multiply(turn(Math.PI/2))
  const level=twister?24:18
  for(let i=0;i<16;i++){
    const pts=[]
    for(let j=0;j<=54;j++){
      const u=j/54,theta=i*2.4+t*5.36+10*u
      const rr=twister?r*(.064+u**2*.7+.13*Math.cos(theta*3+i))*(.71+.35*Math.cos(i)):r*.66
      const h=u*level+(twister?0:-3)
      pts.push(vec(Math.cos(theta)*rr,h,Math.sin(theta)*rr).applyQuaternion(q).add(p))
    }
    b.line(pts,.24+Math.sin(i)*.17,col,1.6)
    if(i%2===0)b.line(pts,1.15,col,.17)
  }
  if(twister){
    const eye=p.clone().add(vec(0,9,0))
    b.flare(eye,r*.18,pal.red,2.5)
    b.seal(eye,r*.72,col,1.95,-t*1.26,b.camera.quaternion)
    b.ring(eye,r*.41,white,2.2,b.camera.quaternion)
  }
}
function scatter(b:Brush,e:Effect,amount:number,rock=false){
  const u=e.age/e.life,p=e.at,c=e.color
  const rng=random(e.id*9381),r=e.radius,gain=ease(1,.51,u)
  for(let i=0;i<amount;i++){
    const elevation=rng()*1.34,a=rng()*TAU
    const speed=r*(.57+rng()*1.22)
    const dy=1.8*speed*Math.sin(elevation),d=speed*Math.cos(elevation)
    const v=vec(d*Math.cos(a),dy,d*Math.sin(a))
    const pos=p.clone().addScaledVector(v,u)
    pos.y-=1.4*speed*u*u
    const size=(.019+rng()**2*.067)*Math.min(r,4)
    if(rock&&i%3===0)b.debris.put(pos,turn(u*11,a,u*3),vec(size*.76,size*1.5,size).multiplyScalar(gain),0x7c6765,.89)
    else {
      b.streak(pos,pos.clone().addScaledVector(v,-.081),size*.26,c,gain*2.83)
      b.glow(pos,size*2.1,c,gain*1.76)
    }
  }
}
function fracture(b:Brush,e:Effect){
  const p=e.at,t=e.age,life=t/e.life
  const span=e.to.clone().sub(p),{right}=frame(span)
  const s=clamp(t/.92),top=p.clone().add(vec(0,24*s+2,0))
  const energy=ease(1,.52,life),a=pal.red
  if(t<1.47){
    b.ray(p,top,.37,white,energy*5)
    b.ray(p,top,1.25,a,energy*2.85)
    b.ray(p,top,6.5,a,energy*.49)
    b.flare(top,.97,a,1.95)
    for(let i=0;i<16;i++){
      const phi=i*TAU/16+t*6,radius=9*(1-s)+.58
      const start=p.clone().add(vec(radius*Math.cos(phi),.48,radius*Math.sin(phi)))
      const lines=Array.from({length:32},(_,j)=>{
        const u=j/31
        return start.clone().lerp(top,u).add(vec(Math.cos(phi+u*5),0,Math.sin(phi+u*5)).multiplyScalar(.85*radius*Math.sin(u*Math.PI)))
      })
      b.line(lines,.158,a,1.82)
    }
  }
  if(t>.76){
    const now=clamp((t-.76)*2.33)
    const end=p.clone().addScaledVector(span,now)
    b.ray(p,end,.38,white,energy*3);b.ray(p,end,3,a,energy*1.71)
    for(let i=0;i<56;i++){
      const step=(i+.5)/56
      const from=p.clone().lerp(end,step)
      const to=from.clone().addScaledVector(right,Math.sin(21*i)*step*13)
      to.y+=step*energy*(17+9*Math.sin(i*3))+.61
      b.ray(from,to,.95*step+.07,a,1.25*energy)
      b.streak(from,to,.14*step,white,energy)
      b.glow(to,step*9,a,energy*.47)
    }
  }
}
function effect(b:Brush,e:Effect){
  const p=e.at,target=e.to,c=e.color,t=e.age,r=e.radius,u=clamp(t/e.life)
  if(t<0||u>=1)return
  const fade=ease(1,.55,u),growth=ease(0,.38,u)
  const forward=frame(target.clone().sub(p)).q
  switch(e.art){
    case 'beam':helix(b,p,target,r,c,t,fade);break
    case 'hole':implosion(b,p,Math.max(.015,3.3*ease(0,.19,u)*fade),t,c,e.id);break
    case 'thunder':case 'lightning':{
      bolt(b,target,p,c,fade,e.id*7+Math.floor(t*16),r*.039)
      const rand=random(e.id)
      if(e.art==='thunder')for(let i=0;i<6;i++){
        const q=p.clone().add(vec((rand()-.5)*r,0,(rand()-.5)*r))
        bolt(b,target.clone().lerp(p,.37+rand()*.5),q,c,fade*.88,i*91+Math.floor(t*18),.053)
      }
      b.flare(p,r*.19,c,fade*3.55);b.ring(p,r*u,c,2*fade);scatter(b,e,44);break
    }
    case 'circle':case 'stop':case 'frost':case 'scan':case 'warp':case 'redirect':case 'sculpt':case 'lift':{
      const normal=e.art==='warp'?b.camera.quaternion:flat
      b.seal(p.clone().add(vec(0,.08,0)),r*growth,c,1.65*fade,t,normal)
      for(let j=0;j<4;j++)b.ring(p,r*ease(0,1,u+j*.055),c,2.4*fade,normal.clone().multiply(turn(.042*j)))
      if(e.art==='warp')scatter(b,e,43)
      break
    }
    case 'gust':case 'storm':wind(b,e);break
    case 'cleave':fracture(b,e);break
    case 'swords':case 'shower':{
      const center=p.clone().add(vec(0,14+Math.sin(t*2),0))
      b.seal(center,r*growth,c,1.74*fade,t*.26)
      for(let i=0;i<3;i++)b.ring(center,r*(.88+i*.07)*growth,c,2*fade,turn(Math.PI/2+.09*i,t))
      break
    }
    case 'sky':{
      const pos=p.clone().lerp(target,clamp((t-.68)*.77))
      b.seal(pos,r,c,2*fade,t,forward)
      b.flare(pos,r*.36,c,2*fade);break
    }
    case 'blast':case 'meteor':case 'eclipse':{
      const s=r*(.12+.88*growth)
      b.flare(p,s*.35,c,3*fade)
      for(let i=0;i<6;i++){
        const h=p.clone().add(vec(0,s*.44*i,0))
        const k=1-i*.102
        b.ring(h,s*k,c,2.32*fade)
        b.arc(h,turn(1.42+.29*Math.sin(i*2),t+i,0),s*k,-t*2,TAU-t*2,.28,c,4*fade)
        b.glow(h,s*k*3.1,c,.61*fade)
      }
      b.seal(p.clone().add(vec(0,.17,0)),s*1.48,c,1.8*fade,-t)
      b.ray(p,p.clone().add(vec(0,44,0)),s*.42,c,3*fade)
      scatter(b,e,124,true);break
    }
    case 'bloom':{
      const pos=p.clone().lerp(target,ease(.08,.54,t)),rng=random(e.id)
      flower(b,pos,b.camera.quaternion,r*growth*.65,t,fade)
      for(let i=0;i<104;i++){
        const a=rng()*TAU+t,dist=(.65+rng())*r*Math.sqrt(u)
        const tip=pos.clone().add(vec(Math.sin(a)*dist,(rng()+.42)*r*Math.sin(u*Math.PI),Math.cos(a)*dist))
        b.petals.put(tip,turn(t*i*.15,a,t*6),vec(.05,.14,.024),c,fade*1.47)
      }break
    }
    case 'shatter':case 'sparks':case 'impact':case 'ignite':case 'freeze':case 'water':case 'press':{
      b.glow(p,r*2.3,c,fade*1.46)
      b.ring(p.clone().add(vec(0,.07,0)),u**.55*r,c,2.63*fade)
      scatter(b,e,e.art==='shatter'?29:25,e.art==='shatter'||e.art==='press');break
    }
    case 'moon':case 'slash':case 'lunge':{
      const q=turn(e.art==='moon'?.35:1.24,Math.atan2(target.x-p.x,target.z-p.z),e.id%2?-.45:.56)
      for(let j=0;j<5;j++){
        b.arc(p,q,r*(.64+.053*j),u*3-1.4,u*3+1.6,r*(.06-j*.011),j===3?white:c,fade*2.42)
      }
      scatter(b,e,14);break
    }
    case 'echo':{
      const h=p.clone().add(vec(0,1.46,0))
      b.orbs.put(h,turn(),vec(.21,.42,.19),pal.lilac,.71*fade)
      b.flare(p.clone().add(vec(0,1.92,0)),.12,pal.lilac,fade)
      for(const sign of [-1,1])b.ray(h,p.clone().add(vec(sign*.24,.1,0)),.14,pal.lilac,fade)
      break
    }
    case 'river':case 'trail':case 'grab':case 'blink':case 'command':case 'orbit':{
      if(e.art==='river'){
        const {right}=frame(target.clone().sub(p))
        for(const s of [-1,1]){
          const pts=Array.from({length:30},(_,j)=>{
            const a=p.clone().lerp(target,j/29*ease(0,.73,u)).addScaledVector(right,s*r*.79)
            a.y+=.58*Math.sin(t*8+j*1.2)+.48;return a
          })
          b.line(pts,.4,c,fade*1.7)
        }
      }else b.ray(p,target,.33*r,c,1.48*fade)
      b.glow(p,r*2.65,c,fade);break
    }
    default:{
      b.glow(p,r*2,c,fade)
      for(let i=0;i<3;i++){
        const h=p.clone().add(vec(0,r*(u+i*.19),0))
        b.ring(h,r*(1-u*.55),c,fade*1.73)
      }
      scatter(b,e,21)
    }
  }
}
function prepare(b:Brush,g:View){
  const skill=g.cast?.art??g.marker
  if(!skill)return
  const color=tint(skill,g.ice),t=g.time,r=.16+g.charge*.34
  const p=g.hand.clone()
  const q=b.camera.quaternion
  if(g.marker||structures.has(skill)||skill==='sculpt'){
    const scale=g.cast?.scale??1,wide=g.marker?g.marker==='blast'?7:4.2:skill==='sculpt'?3.8*scale:2.42*scale
    const at=g.target.clone();at.y+=.15
    b.seal(at,wide,color,2,t*.29)
    for(let j=0;j<2;j++)b.ring(at,wide*(.81+.15*j),color,2.88)
    for(let i=0;i<12;i++){
      const a=i*TAU/12+t*.28
      const v=at.clone().add(vec(Math.sin(a)*wide,0,Math.cos(a)*wide))
      b.ray(v,v.clone().add(vec(0,.8+Math.sin(t*7+i)*.41,0)),.043,color,2)
    }
    b.ray(at,at.clone().add(vec(0,9,0)),.093,color,2.7)
    if(structures.has(skill)){
      const shape=skill==='tower'?[1.17,8,1.17]:skill==='bridge'?[1.22,2.54,3.85]:[2.54,4.1,2.54]
      const rot=turn(0,g.cast!.turn)
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>vec(x*shape[0],0,z*shape[2]).multiplyScalar(scale).applyQuaternion(rot).add(at))
      for(let j=0;j<4;j++){
        const up=vec(0,shape[1]*scale,0),a=corners[j],d=corners[(j+1)%4]
        b.ray(a,d,.085,color,2)
        b.ray(a,a.clone().add(up),.05,color,1.5)
        b.ray(a.clone().add(up),d.clone().add(up),.065,color,2)
      }
    }
  }else if(skill==='beam')ribbonOrb(b,p,r,t,color,g.direction,.65+g.charge*.35)
  else if(skill==='star'){
    p.copy(g.at);p.y+=2.54
    for(let i=0;i<4;i++){
      const a=t*9+i*TAU/4
      b.arc(p,flat,r*2.8,a,a+2.42,r*.48,color,3)
      b.streak(p,p.clone().add(vec(Math.sin(a),0,Math.cos(a)).multiplyScalar(r*2.7)),.088,white,3)
    }
    b.ring(p,r*3.5,color,2);b.glow(p,r*3,color,1)
  }else if(skill==='hole')implosion(b,p,r*.84,t,color,11)
  else if(skill==='sky'){
    const place=g.target.clone().add(vec(-3,12,-1))
    b.seal(place,5.8,color,2.32,t*.24,q)
    b.flare(place,2.8*g.charge,color,1.25)
    b.ray(place,g.target,.17,color,.68)
  }else if(skill==='scan'){
    for(const obj of g.objects){
      if(obj.state!=='rest'||obj.kind!=='sentinel'&&obj.kind!=='drone')continue
      const point=obj.at.clone().add(vec(0,obj.scale,0))
      b.ring(point,1.23*obj.scale,color,4,q);b.seal(point,1.6*obj.scale,color,.53,t,q)
    }
    b.seal(p,.55,color,3,t,q);b.flare(p,r*.25,color,1.8)
  }else if(g.cast?.body){
    const obj=g.cast.body
    b.ray(p,obj.at,.073,color,2.2)
    b.ring(obj.at,obj.scale*1.34,color,2.5);b.glow(obj.at,obj.scale*5,color,.54)
  }else ribbonOrb(b,p,r*.84,t,color,g.direction,.46)
}
function fire(b:Brush,p:V,r:number,t:number,amount:number){
  const rng=random(739)
  b.glow(p.clone().add(vec(0,.45*r,0)),r*3.88,pal.amber,.66)
  for(let i=0;i<amount;i++){
    const x=rng()-.5,z=rng()-.5
    const phase=(t*(.61+rng()*.96)+rng())%1
    const v=p.clone().add(vec(x*.91+.14*Math.sin(phase*6+i)*phase,phase*(1.14+rng()),z*.91).multiplyScalar(r))
    const size=rng()*.32+.4
    b.glow(v,size*(1.3-phase)*r*1.97,phase>.34?0xff400d:0xffaf23,(1-phase)*1.68,.48)
    if(i%3===0)b.spark(v.clone().add(vec(.1,phase*r,.14)),r*.019,pal.amber,1.4)
  }
}
export function magic(scene:T.Scene,camera:T.Camera){
  const b=new Brush(scene,camera)
  const rand=random(280)
  const flecks=Array.from({length:350},()=>vec(rand()*52-26,rand()*17,rand()*50-35))
  return (g:View,opening=false)=>{
    const t=g.clock
    if(opening){
      const p=vec(1.25,6+.12*Math.sin(t*.6),-3)
      implosion(b,p,3.52,t*.45,0xd3a3ff,56)
      b.glow(p,25,0xd8a3ff,.45)
    }
    for(const p of flecks){
      const pos=p.clone()
      pos.x+=Math.sin(.69*t+p.z)*1.25;pos.y+=Math.sin(t+p.x)*.57
      const gain=clamp(.38+.46*Math.sin(t*1.1+p.z))
      b.glow(pos,.083+gain*.057,[0xffbd67,0x8fc1fe,0xffea9d,0x9fc8ee,0xffcb75][g.world],gain*1.63)
    }
    if(g.trap){
      const p=g.land.surface(0,-2)
      p.y+=1.22+.14*Math.sin(t*2.5)
      b.flare(p,.098,pal.blue,.88)
      b.ring(p,.31,pal.blue,2,camera.quaternion)
      b.seal(p,.48,pal.blue,1.38,t,camera.quaternion)
    }
    for(const p of g.land.patches)if(p.kind==='fire'){
      for(let j=0;j<Math.ceil(p.radius*2);j++){
        const v=p.at.clone().add(vec(Math.sin(5*j)*.77,0,Math.cos(5*j)*.77).multiplyScalar(p.radius))
        fire(b,v,1.32,t+j,10)
      }
    }
    for(const obj of g.objects){
      if(obj.state==='gone'||obj.state==='petals')continue
      if(obj.fire>0)fire(b,obj.at.clone().add(vec(0,.73,0)),1.53*obj.scale,t+obj.id,26)
      if(obj.state==='orbit')b.glow(obj.at,obj.scale*5,pal.lilac,1)
      if(obj.cold>0)b.ring(obj.at.clone().add(vec(0,.42,0)),obj.scale*1.21,pal.blue,1)
    }
    if(g.stopped){
      b.seal(g.frozenAt.clone().add(vec(0,-.3,0)),7,pal.blue,1.32,g.time*.05)
      for(let i=0;i<4;i++)b.ring(g.frozenAt,6+i,pal.blue,1.08,turn(1.45+i*.05,i))
    }
    if(g.barrier>0)b.seal(g.hand,1.07,pal.lilac,g.barrier*2,t,camera.quaternion)
    if(g.redirect>0)b.ring(g.at.clone().add(vec(0,1.27,0)),2.1,pal.jade,1.67,turn(1.22,t))
    for(const [j,gate] of [...g.gates,g.waygate].entries()){
      if(!gate)continue
      const r=(gate.world!==undefined?2.8:1.86)*ease(0,.4,gate.age)
      const c=gate.world!==undefined?pal.jade:j?pal.gold:pal.blue,q=frame(gate.dir).q
      b.ring(gate.at,r,c,4,q);b.ring(gate.at,r*.866,c,2,q)
      b.seal(gate.at,r*1.2,c,1.27,t*.66,q)
      for(let i=0;i<8;i++)b.arc(gate.at,q,r*(.91+i*.024),t*3+i*1.6,t*3+i*1.6+2.7,.089,c,1.8)
      b.glow(gate.at,r*3.6,c,.58)
    }
    prepare(b,g)
    for(const s of g.shots)projectile(b,s,t)
    for(const e of g.effects)effect(b,e)
    b.finish()
  }
}
