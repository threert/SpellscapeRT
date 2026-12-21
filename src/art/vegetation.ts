import * as T from 'three/webgpu'
import {random,TAU,vec,type Terrain} from '../game/terrain.ts'
import {Form,Instances,rgb,turn,xform,type Materials,type V} from './form.ts'
import {noise} from './weather.ts'

export function tree(seed=579,low=false){
  const f=new Form(),rng=random(seed)
  const bark=0x504131
  function branch(p:V,d:V,r:number,level:number){
    const q=p.clone().add(d)
    f.rod('stone',bark,p,q,r,r*.58,level>1?7:4)
    if(level>0){
      const count=level===3?5:level===2?3:2
      for(let i=0;i<count;i++){
        const a=(i+rng()*.6)*TAU/count+level
        const rise=.28+rng()*.79
        const spread=level===3?.8:.55
        const dir=vec(Math.cos(a)*spread,rise,Math.sin(a)*spread)
        dir.addScaledVector(d,.32).normalize().multiplyScalar(d.length()*(.6+rng()*.28))
        branch(p.clone().lerp(q,.6+rng()*.4),dir,r*.52,level-1)
      }
    }else{
      // A branch terminates in hundreds of tapered leaves per crown. Thin
      // meshes cast detailed silhouettes on both raster and ray traced paths.
      const col=rgb(0x486b37,.55+rng()*.64)
      f.sphere('leaf',col,q,vec(.43,.365,.48),turn(rng(),rng(),rng()),1)
      const count=low?52:81
      for(let j=0;j<count;j++){
        const angle=rng()*TAU,h=rng()*2-1,s=Math.sqrt(1-h*h),w=.085+rng()*.125
        const tip=q.clone().add(vec(Math.cos(angle)*s*(.38+rng()*.41),h*(.3+rng()*.24),Math.sin(angle)*s*(.39+rng()*.4)))
        const tint=rgb(j%4===0?0x80a947:0x568a4c,.64+rng()*.88+h*.32)
        f.add(leaf,'leaf',tint,tip,vec(w,w*.65,w*1.45),turn(rng()*1.2-.5,angle,rng()*1.24-.62))
      }
    }
  }
  branch(vec(),vec(.11,2.25,0),.238,3)
  for(let i=0;i<6;i++){
    const a=TAU*i/6
    f.rod('rock',bark,vec(0,.75,0),vec(Math.cos(a)*.67,0,Math.sin(a)*.67),.16,.047,5)
  }
  return f
}
const leaf=new T.BufferGeometry()
leaf.setAttribute('position',new T.Float32BufferAttribute([0,0,-1,-.47,.11,.18,.48,.12,0,0,-.29,1.16],3))
leaf.setIndex([0,1,2,1,3,2]);leaf.computeVertexNormals()
function tuft(){
  const f=new Form(),rnd=random(453)
  const blade=new T.BufferGeometry()
  blade.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.28,.58,.16,.26,.61,.19,0,1,.56],3))
  blade.setAttribute('color',new T.Float32BufferAttribute([.24,.31,.33,.25,.29,.25,.83,.93,.8,.98,1,.88,1.5,1.53,1.27],3))
  blade.setIndex([0,1,2,1,3,2,2,3,4]);blade.computeVertexNormals()
  for(let i=0;i<16;i++){
    const x=(rnd()-.5)*.66,z=(rnd()-.5)*.66,h=.11+rnd()*.39
    f.add(blade,'leaf',rgb(i%3?0x619043:0x88a34c,.54+rnd()*.61),vec(x,-.034,z),
      vec(.027+rnd()*.038,h,h*.48),turn(rnd()*.5-.09,rnd()*TAU,rnd()*.69-.345))
  }
  return f
}
export function meadow(root:T.Group,land:Terrain,m:Materials){
  const rnd=random(7413),city=land.world===3
  const trees=new Instances(root,tree(17,true),m,44)
  const grass=new Instances(root,tuft(),m,6200,false)
  const clusters:V[]=[]
  for(let j=0;j<44;j++){
    const x=(j%2?1:-1)*(city?7.25+rnd()*2:9+rnd()*40),z=rnd()*101-70
    const p=land.surface(x,z),s=city?.62+rnd()*.71:.82+rnd()*1.22
    trees.put(xform(p,turn(0,rnd()*TAU),vec(s,s,s)),rgb(0xffffff,.56+rnd()*.64))
  }
  trees.finish()
  const shade=rgb(0xffffff)
  for(let i=0;i<6300;i++){
    const x=(rnd()-.5)*(city?18:44),z=18-rnd()*(city?47:43)
    if(city&&Math.abs(x)<5.35&&noise(x*.5,z*.39)*rnd()<.54)continue
    clusters.push(vec(x,rnd(),z))
  }
  let revision=-1
  return (terrain:Terrain)=>{
    if(revision===terrain.revision)return
    revision=terrain.revision
    for(const v of clusters){
      const p=terrain.surface(v.x,v.z)
      if(terrain.wet(p))continue
      const s=(.4+v.y*.88)*(city?.91:1.07)
      grass.put(xform(p,turn(0,v.y*TAU),vec(s,s,s)),shade.setScalar(.52+noise(v.x*.26,v.z*.23)*.84))
    }
    grass.finish()
  }
}
function facade(seed:number,width:number,floors:number){
  const f=new Form(),rng=random(seed)
  const wall=rgb(0x717169,.6+rng()*.56)
  const height=floors*3.5
  f.box('stone',wall,vec(0,height/2,-5.6),vec(width,height,11.1))
  const n=Math.floor(width/2.7)
  const pane=width/n
  for(let j=0;j<floors;j++){
    const y=j*3.5
    f.box('stone',0x49474b,vec(0,y+.07,.02),vec(width,.24,.74))
    for(let k=0;k<n;k++){
      const x=(k-(n-1)/2)*pane
      const broken=rng()<.23
      f.box(broken?'rubber':'metal',broken?0x101821:rgb(0x334759,.41+rng()*.74),vec(x,y+1.88,.055),vec(pane*.76,j===0?3:2.18,.25))
      f.box('stone',wall,vec(x,y+.68,.25),vec(pane*.87,.17,.6))
      if(!broken){
        f.box('metal',0x383739,vec(x,y+1.79,.2),vec(.087,2.18,.083))
        f.box('metal',0x303838,vec(x,y+2.32,.21),vec(pane*.79,.069,.088))
      }
      if(rng()<.18){
        const length=rng()*4.6+.8
        for(let a=0;a<11;a++){
          const r=.39+rng()*.53
          f.sphere('leaf',rgb(0x47602d,.56+rng()*.83),vec(x+rng()*1.3-.65,y+.8-length*rng(),.52),vec(.54*r,r,.47*r),turn(0,0,rng()),0)
        }
        f.rod('leaf',0x374b31,vec(x,y+.89,.55),vec(x+.16,y-length,.47),.16,.04,4)
      }
    }
  }
  for(let i=0;i<7;i++){
    const h=rng()*3,w=rng()*2+.8
    f.box('stone',wall,vec((rng()-.5)*width,height+h*.42,-rng()*7),vec(w,h,2.6))
  }
  return f
}
export function avenue(root:T.Group,land:Terrain,m:Materials){
  const f=new Form(),rnd=random(54)
  for(const sign of [-1,1]){
    for(let i=0;i<11;i++){
      const z=38-14.8*i
      const building=facade(i*112+sign,14.4,4+Math.floor(rnd()*10))
      const block=building.mesh(m)
      block.position.set(sign*(10.4+rnd()*3),-.24,z)
      block.rotation.set(0,-sign*Math.PI/2,(rnd()-.4)*.04)
      root.add(block)
      const x=sign*7.48
      const post=vec(x,0,z)
      const tip=vec(sign*(3.3+rnd()*1.1),5.28+rnd()*1.26,z+rnd()*1.25)
      f.pipe('metal',0x262c2b,[post,vec(x,5.3,z),vec(x-sign*.25,6.22,z),tip],.077,18,5)
      f.box('metal',0x22262d,tip,vec(1.35,.24,.59))
      f.box('light',i%3===0?0xffc575:0x27303b,tip.clone().add(vec(0,-.123,0)),vec(.79,.055,.42))
      if(i%3===0){
        f.box('stone',0x5d2523,vec(x+sign*.43,4,z),vec(.82,1.74,.05))
        f.ring('gold',0xbdb391,vec(x+sign*.43,4.34,z+.04),.22,.04)
      }
      for(let w=0;w<4;w++)f.box('stone',0x635c55,vec(sign*6.7,.145,z-w*3.7),vec(.41,.27,3.65))
      if(sign===1&&(i===3||i===7)){
        f.rod('metal',0x272a30,vec(7,0,z),vec(7,5.7,z),.11)
        f.rod('metal',0x21232a,vec(7,5.6,z),vec(-2.4,5.6,z),.095)
        for(const x2 of [-2.24,4.24]){
          f.box('metal',0x232932,vec(x2,4.88,z),vec(.5,1.43,.46))
          for(let k=0;k<3;k++)f.rod(k===0?'fire':'rubber',k===0?0xff3816:0x35363d,vec(x2,5.31-k*.43,z+.22),vec(x2,5.31-k*.43,z+.29),.16,.16,10)
        }
        for(let k=0;k<3;k++)f.pipe('rubber',0x15191c,[vec(-12,9+k,z+3),vec(-1,6.6+k*.33,z),vec(11,9.1+k*.67,z-1)],.028,16,4)
      }
    }
  }
  for(let i=-18;i<39;i++){
    const z=-i*3.2
    f.box('stone',0xcaa865,vec(0,land.height(0,z)+.022,z),vec(.15,.017,1.79))
    for(const side of [-1,1])f.box('stone',0x968f83,vec(side*4.3,.065,z),vec(.085,.022,3.21))
  }
  for(let i=0;i<6;i++)f.box('stone',0xadb0a4,vec((i-2.5)*1.22,.066,-4),vec(.69,.019,3.36))
  f.place(vec(0,13,-44),turn(.12,.17,-.16),()=>{
    f.box('stone',0x595953,vec(),vec(35,2.3,6))
    for(let i=0;i<12;i++)f.box('metal',0x664c33,vec(i*2.7-15,1.74,2.6),vec(.11,1.7,.13))
    f.box('metal',0x423938,vec(0,2.5,2.6),vec(35,.12,.2))
    for(const i of [-1,1])f.box('stone',0x63605a,vec(i*10,-8,0),vec(2.1,17,2.42))
  })
  root.add(f.mesh(m))
  // Broken concrete and fallen road signs collect at the verge.
  const damage=new Form()
  for(let i=0;i<31;i++){
    const s=i%2?1:-1
    const at=land.surface(s*(4.43+rnd()*2.8),23-rnd()*87)
    const size=.31+rnd()*1.6
    damage.place(at,turn((rnd()-.4)*.71,rnd()*TAU,(rnd()-.45)*.52),()=>{
      damage.box('rock',0x636359,vec(0,.07,0),vec(size,.18*size,.55*size))
      if(i%3===0)for(let j=0;j<4;j++)damage.rod('metal',0x7b4331,vec(j*.22-.36,.074,0),vec(j*.22-.38,rnd()*.37+.11,-size*.54),.013,.014,5)
    })
  }
  root.add(damage.mesh(m))
}
