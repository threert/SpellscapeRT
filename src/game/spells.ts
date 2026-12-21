import type {Vector3} from 'three/webgpu'
import type {Game} from './game.ts'
import {palette as colors,structures,tint,words as w,type Art} from './catalog.ts'
import {TAU,clamp,distance,editWeight,vec} from './terrain.ts'
import {center,height,isBuilding,portable,visible,type Body,type Casting} from './entities.ts'
import {line,radial} from './physics.ts'
import {create} from './creation.ts'

function nearest(g:Game,accept:(b:Body)=>boolean,limit:number){
  return g.objects.filter(b=>accept(b)&&distance(b.at,g.target)<limit)
    .sort((a,b)=>distance(a.at,g.target)-distance(b.at,g.target))[0]
}
function aimBody(g:Game,whole=false){
  const accept=(b:Body)=>portable(b)&&b.state!=='orbit'&&(!whole||isBuilding(b))
  return g.pick(accept,1.4)||nearest(g,accept,7)
}
export function beginHold(g:Game,art:Art,key:string){
  g.marker=undefined
  const c:Casting={art,key,life:0,scale:1,turn:g.yaw,dig:g.keys.has('RMB'),water:false}
  if(art==='grab'||art==='haul'){
    let b=aimBody(g,art==='haul')
    if(art==='grab'&&g.land.wet(g.target)&&!g.land.patches.some(p=>p.kind==='ice'&&distance(p.at,g.target)<p.radius)&&(!b||distance(b.at,g.target)>3)){
      c.art='water';c.water=true
      g.fx('water',g.target,2,colors.blue,.64,g.hand)
    }else{
      if(!b){
        g.message(art==='grab'?w('瞄准岩石、造物或水面','Aim at stone, water or a creation','岩や水を狙う'):w('瞄准塔、桥或神殿','Aim at a building','建物を狙う'))
        return
      }
      if(isBuilding(b)&&art==='grab'){
        b.hp=Math.max(1,b.hp-1)
        b=g.spawn('block',center(b),b.scale)
      }
      b.state='held';b.v.setScalar(0)
      c.body=b;c.turn=b.yaw
      g.mark('grab',b.at)
    }
  }
  if(art==='sculpt'){
    g.land.add('hill',g.target,3.8,c.dig?-.48:.48)
    if(!c.dig)g.mark('sculpt')
  }
  g.cast=c;g.play('circle',.66)
  g.fx('glow',g.hand,.68,tint(c.art,g.ice),.4)
}
export function interrupt(c:Casting){if(c.body)c.body.state='rest'}
export function updateHold(g:Game,c:Casting,dt:number){
  if(c.body){
    const b=c.body
    b.scale=b.baseScale*c.scale
    const want=g.hand.clone().addScaledVector(g.direction,3.35+b.scale*1.4)
    want.y=Math.max(g.land.floor(want.x,want.z)+.4,want.y+.92-height(b)*.28)
    b.at.lerp(want,1-Math.exp(-dt*10));b.yaw=c.turn
  }else if(c.art==='sculpt'){
    const edit=g.land.edits.at(-1)
    if(edit?.kind==='hill'){
      const next=clamp(edit.height+(c.dig?-1:1)*dt*4.6,-8,12)
      if(edit.height!==next||edit.width!==3.8*c.scale){edit.height=next;edit.width=3.8*c.scale;g.land.revision++}
    }
  }
}
export function releaseHold(g:Game,c:Casting){
  const power=.4+.6*clamp(c.life/1.28)
  if(c.body){
    const b=c.body
    b.state='flight';b.v.copy(g.direction).multiplyScalar(22+power*13);b.v.y+=3.25
    g.fx('grab',b.at,1.4,colors.lilac,.55,g.cursor)
    g.mark('throw',b.at);g.animate('grab',.43)
  }else if(c.art==='sculpt'){
    const edit=g.land.edits.at(-1)
    if(edit)g.fx('sculpt',edit.at,edit.width,colors.jade,.74)
    g.play('sculpt')
  }else if(structures.has(c.art)){
    const p=g.target.clone()
    if(distance(g.at,p)<2.25*c.scale||Math.abs(p.x)>90||Math.abs(p.z)>90){
      g.message(w('请瞄准开阔地面','Find space ahead','広い場所を狙う'));return
    }
    const b=g.spawn(c.art as 'tower'|'temple'|'bridge',p,c.scale)
    b.yaw=c.turn
    const made=g.objects.filter(isBuilding)
    if(made.length>28)g.remove(made[0])
    g.fx('circle',p,3.3*c.scale,colors.gold,1.12)
    g.animate(c.art,.56);g.mark('build',p)
  }else cast(g,c.art,power)
}
export function ignite(g:Game,p:Vector3,r=3.4){
  g.land.erase(p,r,'ice','puddle','meadow')
  g.land.patch('fire',p,r,10);g.land.patch('ash',p,r,35)
  for(const b of g.objects)if(visible(b)&&distance(b.at,p)<r+1){b.cold=0;b.fire=5+g.rng()*4}
  g.fx('ignite',p,r,colors.amber,1.2);g.mark('ignite',p)
}
export function freeze(g:Game,p:Vector3,r=3.8){
  const fires=g.land.erase(p,5,'fire')
  const ash=g.land.patches.find(a=>a.kind==='ash'&&distance(a.at,p)<=5)
  g.land.patch('ice',p,r,18)
  for(const b of g.objects)if(visible(b)&&distance(p,b.at)<r+1){b.fire=0;b.cold=6}
  g.fx('freeze',p,r,colors.blue,1.25);g.mark('freeze',p)
  if(g.land.edits.some(e=>e.kind==='river'&&editWeight(e,p.x,p.z)>.2)){
    g.mark('iceRiver',p)
    for(const e of g.land.edits)if(e.kind==='river'&&editWeight(e,p.x,p.z)>.2){
      for(let i=0;i<=e.length;i+=3){const a=e.at.clone().addScaledVector(e.axis,i);a.y=e.water;g.land.patch('ice',a,e.width,16)}
    }
  }
  if(ash||fires.length){
    const site=(ash??fires[0]).at
    g.mark('iceAsh',site)
    g.later(2.3,()=>{
      if(g.land.patches.some(a=>a.kind==='fire'&&distance(a.at,site)<3))return
      g.land.erase(site,5,'ice','ash')
      g.land.patch('meadow',site,3.65,48)
      g.fx('heal',site,3.4,colors.jade,1.55);g.mark('grow',site)
    })
  }
}
function slash(g:Game,skill:Art) {
  if(g.shotTimer>0&&skill==='slash')return
  const onBeat=g.beat<=.13&&g.beat>=-.14
  const p=g.at.clone().addScaledVector(g.forward,skill==='lunge'?6:2.3)
  p.y+=1
  g.combo=(g.combo%4)+1;g.comboTimer=.96;g.beat=.46;g.shotTimer=skill==='eclipse'?1.16:.26
  if(skill==='lunge'){
    const a=g.at.clone()
    g.at.copy(g.land.surface(p.x,p.z))
    line(g,a,p,1.5,3,skill);g.fx('lunge',a,1.9,colors.lilac,.62,p)
  }
  const r=skill==='eclipse'?12:skill==='moon'?3.8:2.48
  const n=radial(g,p,r,skill==='eclipse'?12:onBeat?2:1,skill)
  if(skill==='eclipse'){
    g.energy=0;g.fx('eclipse',p,r,colors.lilac,1.8);g.shake=.5
  }else{
    g.energy=clamp(g.energy+n*(onBeat?.22:.11))
    if(skill==='moon')for(const b of g.objects)if(portable(b)&&distance(b.at,p)<r){b.state='flight';b.v.y=11}
  }
  g.fx(skill==='moon'?'moon':'slash',p,r,onBeat?colors.gold:colors.lilac,.42,g.at)
  g.animate(skill,skill==='eclipse'?1.5:.43,p,onBeat?1.5:1)
}
function volley(g:Game){
  const targets=g.objects.filter(b=>visible(b)&&['drone','sentinel','dummy'].includes(b.kind)&&center(b).sub(g.at).dot(g.direction)>0)
  for(let i=0;i<12;i++){
    const a=TAU*i/12
    const from=g.hand.clone().addScaledVector(g.right,Math.cos(a)*2.7)
    from.y+=Math.sin(a)*1.2+1.2
    const target=targets[i%targets.length]
    g.projectile('volley',from,target?center(target):g.cursor,45,.23,2,target)
  }
  g.fx('volley',g.at,3,colors.blue,.62,g.cursor)
  g.mark('volley')
  if(g.stopped&&++g.stored>=3)g.mark('store')
}
function storm(g:Game,p:Vector3,skill:'storm'|'shower'|'swords'){
  const count=skill==='shower'?28:skill==='swords'?38:15
  const col=tint(skill)
  g.animate(skill,2.5,p)
  g.fx(skill,p,skill==='swords'?9:13,col,4.65)
  for(let i=0;i<count;i++){
    const angle=TAU*g.rng(),d=i?Math.sqrt(g.rng())*(skill==='shower'?17:10):0
    const to=g.land.surface(p.x+Math.cos(angle)*d,p.z+Math.sin(angle)*d)
    const from=to.clone().add(vec(skill==='shower'?11:1,17+g.rng()*14,skill==='shower'?-8:1))
    g.later(.3+i*(3.6/count),()=>{
      if(skill==='storm'){
        g.fx('thunder',to,2.55,col,.53,from)
        radial(g,to,5.1,5,'storm')
        if(i%4===0)g.play('thunder',.5)
      }else {
        const shot=g.projectile(skill,from,to,skill==='shower'?28:46,skill==='shower'?.51:.26,5)
        shot.life=from.distanceTo(to)/shot.v.length()
      }
    })
  }
  if(skill==='storm')g.mark('storm')
}
export function cast(g:Game,skill:Art,power=1){
  const c=tint(skill,g.ice),p=g.target.clone(),a=g.hand.clone(),aim=g.cursor.clone()
  switch(skill){
    case 'slash':case 'moon':case 'lunge':case 'eclipse':slash(g,skill);return
    case 'blink':{
      if(g.blinkTimer>0)return
      const dir=g.velocity.length()>1?g.velocity.clone().normalize():g.direction
      const from=g.at.clone()
      g.at.addScaledVector(dir,8.7)
      g.at.y=Math.max(g.at.y,g.land.floor(g.at.x,g.at.z)+.5)
      g.fx('blink',from,1.35,c,.63,g.at);g.fx('circle',g.at,1.55,c,.61)
      g.blinkTimer=.44;g.animate(skill,.27);g.updateAim();return
    }
    case 'bolt':{
      if(g.shotTimer>0)return
      g.combo=(g.combo%4)+1;g.comboTimer=.77;g.shotTimer=.23
      const hand=a.clone().addScaledVector(g.right,g.combo%2?0:-.58)
      const target=g.pick(visible,.68,77)
      g.projectile('bolt',hand,aim,41,.13,g.combo===4?3:1,target)
      g.animate('bolt',.32,aim);return
    }
    case 'beam':{
      const to=aim.clone().sub(a).normalize().multiplyScalar(62).add(a)
      if(aim.y<=p.y+.1&&g.pitch<0)to.copy(p)
      g.fx('beam',a,power*1.14,c,1.43,to)
      line(g,a,to,1.9*power,8*power,'beam')
      g.fx('impact',aim,3*power,c,.82);g.shake=.24
      g.animate(skill,1.4,to,power);return
    }
    case 'scan':{
      const targets=g.objects.filter(b=>visible(b)&&center(b).sub(g.eye).normalize().dot(g.direction)>.75)
        .sort((a,b)=>Number(b.kind==='drone')-Number(a.kind==='drone')||distance(g.at,a.at)-distance(g.at,b.at))
      for(let i=0;i<Math.ceil(16*power);i++){
        const body=targets[i%targets.length]
        g.later(i*.044,()=>{
          const s=g.projectile('scan',a,body?center(body):aim,35,.15,3,body)
          s.v.addScaledVector(g.right,(g.rng()-.5)*42);s.v.y+=g.rng()*24
        })
      }
      g.fx('scan',g.at,28,c,1.1);g.animate(skill,1.1,aim);return
    }
    case 'star':case 'hole':case 'water':case 'ice':{
      const from=skill==='star'?g.at.clone().add(vec(0,2.55,0)):a
      const target=skill==='water'||skill==='ice'?p:aim
      const s=g.projectile(skill,from,target,skill==='hole'?16:29,skill==='star'?power*.9:.48,skill==='star'?5:2)
      s.life=clamp(from.distanceTo(target)/s.v.length(),.14,skill==='hole'?1.35:3)
      g.animate(skill,.75,target,power)
      if(skill==='water'||skill==='ice')g.mark('water')
      return
    }
    case 'sky':case 'meteor':{
      const from=p.clone().add(vec(-12,38,-8))
      g.fx('sky',from,5.8,c,1.75,p)
      g.animate(skill,2,p,power)
      g.later(.68,()=>{const s=g.projectile('meteor',from,p,34,1.45,12);s.color=c})
      g.mark('meteor');return
    }
    case 'thunder':case 'blast':{
      const lightning=skill==='thunder'
      g.fx('circle',p,lightning?5:9,c,1.2)
      g.animate(skill,1.55,p)
      g.later(lightning?.19:.73,()=>{
        g.fx(skill,p,lightning?6.3:11.5,c,lightning?1.15:2.3,p.clone().add(vec(0,48,0)))
        radial(g,p,lightning?7:12,11,skill)
        g.land.add('crater',p,lightning?3.7:7,-1.7)
        g.play('impact',1.4)
        if(lightning)g.mark('bolt',p)
        else ignite(g,p,5)
      });return
    }
    case 'cleave':{
      const start=g.at.clone().addScaledVector(g.forward,2)
      const end=start.clone().addScaledVector(g.forward,58)
      g.fx('cleave',start,5,c,2.62,end);g.animate(skill,2.48,end)
      g.later(.82,()=>{
        line(g,start,end,5,15,'cleave')
        g.land.add('rift',start,2.85,-6.8,end.clone().sub(start),58)
        g.play('impact',1.75);g.shake=.65
      })
      return
    }
    case 'shower':case 'swords':case 'storm':storm(g,p,skill);return
    case 'bloom':{
      const b=aimBody(g)
      const to=b?center(b):p
      g.fx('bloom',a,2.1,c,1.56,to);g.animate(skill,1.4,to)
      g.later(.51,()=>{
        radial(g,to,5.4,3,skill)
        g.land.patch('flowers',g.land.surface(to.x,to.z),5.6,26);g.play('heal')
      });return
    }
    case 'volley':volley(g);g.animate(skill,.35);return
    default:create(g,skill,p)
  }
}
