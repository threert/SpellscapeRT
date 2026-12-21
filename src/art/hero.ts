import * as T from 'three/webgpu'
import type {View} from '../game/reel.ts'
import {clamp,ease,random,TAU,vec} from '../game/terrain.ts'
import {Form,turn,flat,rgb,type Materials,type Surface} from './form.ts'

const ink=0x141625,onyx=0x272a3e,plate=0x485269,ivory=0xf6f2ea,
  gilt=0xeab365,gold=0xffcd78,lit=0xffc466,pupil=0x63eaff,blue=0x303d64
function diamond(f:Form,y:number,z:number,w:number,h:number,r:number,col:number,mat:Surface='gold'){
  for(const s of [-1,1]){
    f.rod(mat,col,vec(0,y+h,z),vec(s*w,y,z),r,r,6)
    f.rod(mat,col,vec(s*w,y,z),vec(0,y-h,z),r,r,6)
  }
}
function core(silver:boolean){
  const f=new Form(),c=silver?ivory:0x242b40
  f.loft('silk',ink,[[-.07,.139,.098],[.012,.18,.122],[.1,.16,.093],[.16,.128,.089],[.24,.14,.091],[.38,.192,.112],[.44,.196,.109],[.5,.165,.086],[.555,.066,.064]])
  f.loft('ceramic',c,[[.248,.145,.099],[.3,.167,.112],[.37,.184,.129,0,-.01],[.446,.202,.118],[.487,.188,.097],[.54,.071,.07]],32,(v,a,j)=>{
    if(!j)v.y-=Math.max(0,Math.sin(a))**8*.12
    if(j===1)v.y-=Math.sin(a)**4*.05
    v.z*=.99+.035*Math.cos(6*a)
  })
  for(let i=0;i<4;i++)f.loft('metal',i%2?blue:onyx,[[.075+i*.042,.154-i*.006,.096],[.114+i*.042,.153-i*.006,.094]],22)
  f.loft('metal',ink,[[.47,.133,.098],[.51,.085,.075],[.62,.065,.064]])
  f.loft('gold',gilt,[[.515,.111,.098],[.532,.121,.109]])
  if(silver)f.loft('ceramic',ivory,[[.477,.097,.087],[.597,.142,.136]],24,(v,a,j)=>{if(j)v.y+=Math.sin(a)*.051})
  f.loft('gold',gilt,[[.05,.172,.109],[.071,.174,.106]])
  f.loft('silk',silver?blue:ink,[[.031,.175,.115],[.066,.175,.109]])
  for(const side of [-1,1]){
    for(let k=0;k<3;k++){
      const y=.43-k*.042
      f.pipe(k===0&& !silver?'light':'gold',k===0?lit:gilt,[vec(.048*side,y-.092,.121),vec(.118*side,y-.049,.107),vec(.192*side,y,.052)],.008-k*.001,9)
    }
    f.pipe('gold',gold,[vec(.025*side,.065,.112),vec(.036*side,.22,.101),vec(.047*side,.314,.126)],.0067,12)
    f.pipe('gold',gilt,[vec(side*.16,.29,-.043),vec(side*.104,.4,-.108),vec(0,.48,-.102)],.0058)
    f.sphere('ceramic',c,vec(.19*side,.465,0),vec(.089,.06,.096),turn(0,0,-side*.15))
    f.sphere('gold',gilt,vec(.193*side,.471,0),vec(.098,.042,.106),turn(0,0,-side*.21),1)
    f.rod('metal',c,vec(.201*side,.446,0),vec(.254*side,.477,0),.082,.024,5)
    f.box('gold',gold,vec(.162*side,.024,.048),vec(.034,.084,.066),turn(.21,.2,side*.14))
  }
  diamond(f,.37,.13,.091,.128,.009,gold)
  diamond(f,.37,.133,.049,.072,.005,silver?gilt:lit,'light')
  diamond(f,.37,-.136,.049,.065,.006,gold)
  if(silver){
    f.loft('silk',blue,[[.042,.178,.117],[.084,.169,.114],[.15,.141,.098],[.215,.143,.104],[.263,.156,.103]],30)
    for(const s of [-1,1]){
      for(let i=0;i<2;i++){
        f.pipe('gold',gilt,[vec(0,.077+i*.047,-.119),vec(s*.055,.102+i*.047,-.106),vec(s*.133,.18+i*.052,-.064)],.004)
      }
      f.pipe('gold',gold,[vec(0,.235,-.11),vec(s*.093,.29,-.106),vec(s*.172,.402,-.067),vec(s*.153,.481,-.065)],.005)
      f.loft('ceramic',ivory,[[-.202,.018,.017,s*.205,.052],[-.138,.052,.093,s*.18,.036],[-.015,.059,.11,s*.148,.01],[.062,.045,.087,s*.12,.007]],16)
      f.pipe('gold',gilt,[vec(s*.123,.042,-.071),vec(s*.142,-.077,-.079),vec(s*.205,-.202,.044)],.006)
      f.sphere('gold',gilt,vec(s*.122,.476,-.08),vec(.02,.017,.02),undefined,0)
      f.pipe('gold',gilt,[vec(s*.122,.477,-.083),vec(s*.054,.453,-.12),vec(0,.476,-.112)],.004)
    }
    f.sphere('gold',gilt,vec(0,.37,-.139),vec(.025,.044,.01),undefined,0)
    f.sphere('light',pupil,vec(0,.37,-.145),vec(.014,.027,.008),undefined,0)
  }
  f.sphere('light',silver?pupil:lit,vec(0,.37,.137),vec(.016,.034,.009),undefined,0)
  f.rod('gold',gold,vec(0,.133,.117),vec(0,.328,.129),.009,.003)
  f.sphere('metal',blue,vec(0,.05,.105),vec(.052,.038,.015))
  diamond(f,.056,.127,.034,.049,.005,gilt)
  return f
}
function head(silver:boolean){
  const f=new Form()
  if(!silver){
    f.loft('ceramic',0x30394c,[[-.112,.044,.06,0,-.024],[-.08,.079,.084,0,-.023],[-.022,.101,.108],[.057,.103,.11,0,.006],[.1,.084,.09,0,.009],[.127,.04,.055],[.133,.008,.01]],32)
    f.sphere('metal',0x141d31,vec(0,.004,-.073),vec(.102,.057,.054))
    for(const side of [-1,1]){
      f.pipe('light',pupil,[vec(0,.001,-.125),vec(.06*side,.009,-.117),vec(.09*side,.029,-.09)],.0045)
      f.rod('metal',gilt,vec(side*.09,0,0),vec(side*.113,0,0),.042,.034)
      f.rod('light',lit,vec(side*.112,0,0),vec(side*.116,0,0),.018)
      f.pipe('metal',plate,[vec(.034*side,-.086,.049),vec(.062*side,-.017,.085),vec(.064*side,.068,.08),vec(.044*side,.121,.034)],.016)
      f.pipe('gold',gilt,[vec(.018*side,-.064,.075),vec(.038*side,0,.11),vec(.033*side,.093,.079)],.004)
      f.rod('gold',gilt,vec(side*.1,.024,.024),vec(side*.111,.093,.084),.013,.001,6)
    }
    f.pipe('light',lit,[vec(0,-.056,.09),vec(0,-.011,.111),vec(0,.057,.119)],.003)
  }else{
    // A rounded brow and a narrow chin, with separate eyelids, irises and
    // catchlights. The longest locks flank the face and overlap the collar.
    f.loft('skin',0xf0bca9,[[-.111,.014,.024,0,-.067],[-.099,.046,.053,0,-.047],[-.077,.071,.076,0,-.032],[-.042,.093,.09,0,-.022],[.011,.105,.103,0,-.009],[.065,.101,.101],[.117,.055,.06]],38,
    (v,a,j,_i,c)=>{
      if(j>0&&j<4)v.z-=.003*Math.max(0,-Math.sin(a))**3
      if(j===3&&Math.sin(a)<-.5)c.setRGB(1,.88,.88)
    })
    f.sphere('silk',0xb6c4ea,vec(0,.041,.024),vec(.119,.125,.129))
    f.sphere('silk',0x6c739d,vec(0,-.035,.046),vec(.12,.105,.09))
    f.sphere('skin',0xeeb7a0,vec(0,-.049,-.112),vec(.009,.011,.008),turn(-.34))
    f.pipe('silk',0xb96765,[vec(-.015,-.072,-.109),vec(0,-.074,-.112),vec(.015,-.072,-.109)],.0015,10,4)
    for(const s of [-1,1]){
      const slant=turn(0,-.42*s,.12*s)
      f.sphere('skin',0xfff7f4,vec(s*.045,-.02,-.1025),vec(.024,.013,.0055),slant)
      f.sphere('silk',0x1b3056,vec(s*.044,-.02,-.108),vec(.012,.013,.0036),slant)
      f.sphere('ceramic',0x23a1db,vec(s*.044,-.021,-.109),vec(.011,.011,.004),slant)
      f.sphere('silk',0x161f40,vec(s*.044,-.018,-.112),vec(.005,.008,.002),slant)
      f.sphere('light',0xe4fbff,vec(s*.044-.002,-.014,-.114),vec(.003,.002,.0018),slant,1)
      f.pipe('silk',0x36293d,[vec(s*.021,-.017,-.111),vec(s*.036,-.008,-.112),vec(s*.055,-.007,-.105),vec(s*.071,-.009,-.092),vec(s*.079,-.004,-.085)],.0034,15,5)
      f.pipe('silk',0x877789,[vec(s*.023,.012,-.111),vec(s*.047,.018,-.108),vec(s*.064,.013,-.09)],.0023,12,5)
      f.rod('gold',gold,vec(s*.105,-.034,-.057),vec(s*.123,-.126,-.079),.0026)
      f.sphere('light',pupil,vec(s*.124,-.13,-.082),vec(.007,.016,.009),undefined,0)
    }
    const rand=random(317)
    for(let i=0;i<62;i++){
      const a=TAU*i/62-.6,s=Math.sin(a),c=Math.cos(a)
      const front=s<-.726,under=i%3===0
      const length=front?.14+rand()*.04+.025*(1-Math.abs(c)*1.43):.255+rand()*.078
      const shade=rgb(under?0x9da8d4:0xe3e7ff,.76+rand()*.34)
      const curve=.23+rand()*.32
      const profile:Parameters<Form['loft']>[2]=[]
      for(let j=12;j>=0;j--){
        const t=j/12
        const h=t**1.48
        const r=(.128+Number(!under)*.008)*Math.sin(1.72*t**.72)
        const spread=Math.max(.05,Math.sin((t+.075)*Math.PI/1.075)**.55)
        const w=(front?.026:.024)*spread
        const bend=curve*(1-t)+Math.sin(t*5.48)*.057
        const x=Math.cos(a+bend)*r+.018*(1-t)+.008*Math.sin(a*4+t*3)*t
        const z=Math.sin(a+bend)*r+.016-(front?.011:.002)*t
        profile.push([.171-length*h,w,w*.43,x,z])
      }
      f.loft('silk',shade,profile,8,(v,_angle,j,_i,col)=>{
        const pt=profile[j],x=v.x-pt[3]!,z=v.z-pt[4]!
        v.x=pt[3]!+x*s+z*c;v.z=pt[4]!-x*c+z*s
        const root=j/12
        col.setRGB(.28+.77*root,.28+.79*root,.56+.44*root)
        col.multiplyScalar(1-.14*Math.sin(j*.85))
      })
    }
    for(const s of [-1,1]){
      f.pipe('gold',gold,[vec(s*.137,-.031,-.023),vec(s*.142,.033,.015),vec(s*.1,.122,.042)],.005)
      f.rod('gold',gold,vec(s*.141,.024,.024),vec(s*.142,.127,.079),.014,.001,5)
      f.sphere('light',pupil,vec(s*.143,.023,.024),vec(.01,.019,.009),undefined,0)
    }
  }
  return f
}
function arm(silver:boolean,s:number){
  const a=new Form(),b=new Form(),palm=new Form(),c=silver?ivory:plate
  a.sphere('metal',ink,vec(),vec(.079,.083,.081))
    .loft('ceramic',c,[[-.301,.052,.052],[-.244,.053,.056],[-.134,.068,.073],[-.038,.079,.081],[.002,.071,.06]])
    .loft('gold',gilt,[[-.255,.059,.059],[-.238,.061,.061]])
    .pipe('gold',gold,[vec(.06*s,-.233,.013),vec(.055*s,-.171,.052),vec(.071*s,-.096,.045)],.0045)
  b.sphere('metal',onyx,vec(),vec(.055,.056,.057))
    .loft('ceramic',c,[[-.283,.036,.041],[-.231,.044,.047],[-.114,.059,.059],[-.064,.056,.064],[-.027,.046,.053]])
    .loft('metal',ink,[[-.278,.044,.043],[-.23,.051,.049]])
    .loft('gold',gold,[[-.262,.049,.05],[-.249,.049,.048]])
  for(const r of [-1,1]){
    b.pipe(silver?'gold':'light',lit,[vec(.04*s,-.233,r*.02),vec(.045*s,-.166,r*.033),vec(.06*s,-.098,r*.005)],.006)
  }
  b.rod('gold',gilt,vec(.055*s,-.11,0),vec(.063*s,-.015,.026),.014,.001,5)
  palm.sphere('metal',ink,vec(0,-.044,0),vec(.035,.067,.05))
  palm.sphere('light',lit,vec(.028*s,-.036,0),vec(.007,.024,.026),undefined,1)
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.021,a=vec(0,-.077,z),b=vec(.006*s,-.121+Math.abs(z)*.15,z*1.29)
    palm.rod('silk',ink,a,b,.011,.01,6).rod('metal',plate,b,vec(-.007*s,b.y-.029,b.z),.011,.007,6)
  }
  palm.rod('metal',onyx,vec(0,-.031,-.036),vec(-.027*s,-.088,-.061),.016,.01,6)
  return {upper:a,lower:b,palm}
}
function leg(silver:boolean,s:number){
  const upper=new Form(),lower=new Form(),boot=new Form()
  const metal=silver?ivory:plate
  upper.loft('silk',silver?blue:ink,[[-.466,.065,.07],[-.373,.077,.081],[-.229,.095,.106],[-.093,.111,.119,0,.008],[.012,.102,.102,0,.012],[.061,.077,.064]])
  upper.loft('ceramic',silver?ink:onyx,[[-.297,.086,.096],[-.212,.098,.11],[-.113,.113,.124]],22,(v,a,j)=>{v.y-=.055*Math.cos(a)*s*(1-j*.27)})
  for(const i of [-1,1]){
    upper.pipe('gold',gilt,[vec(.056*s,-.396,i*.058),vec(.089*s,-.28,i*.044),vec(.093*s,-.145,i*.079),vec(.084*s,-.055,i*.069)],.0043)
  }
  lower.sphere('metal',onyx,vec(),vec(.073,.075,.077))
    .loft('ceramic',silver?0x272d4b:0x1d2333,[[-.446,.044,.054],[-.37,.054,.058],[-.215,.069,.087,0,.015],[-.138,.075,.086,0,.019],[-.078,.065,.076,0,.006],[-.03,.062,.063]])
    .sphere('ceramic',metal,vec(0,-.006,-.059),vec(.069,.096,.037),turn(-.13,0,0),1)
    .loft('gold',gilt,[[-.091,.071,.083],[-.074,.072,.082]])
    .pipe('gold',gilt,[vec(.015*s,-.387,.059),vec(.033*s,-.228,.095),vec(.05*s,-.117,.087),vec(.059*s,-.08,.044)],.005)
    .rod('light',silver?pupil:lit,vec(0,-.286,.087),vec(0,-.179,.106),.005,.011,5)
  boot.sphere('ceramic',onyx,vec(0,-.036,-.052),vec(.064,.071,.14),turn(-.19,0),1)
    .box('rubber',ink,vec(0,-.097,-.11),vec(.107,.028,.141))
    .rod('metal',gilt,vec(0,-.105,.029),vec(0,-.01,.031),.028,.047,6)
  return {upper,lower,boot}
}

export function swordForm(){
  const f=new Form()
  f.rod('metal',ink,vec(0,-.18,0),vec(0,.19,0),.021,.024,8)
  for(let j=0;j<6;j++)f.ring('gold',gilt,vec(0,j*.049-.15,0),.023,.006,flat,10)
  f.box('gold',gold,vec(0,.16,0),vec(.34,.032,.045))
  f.loft('metal',0xc5caff,[[.166,.064,.019],[.34,.054,.022],[1.2,.035,.021],[1.43,.002,.003]],4)
  for(const sign of [-1,1]){
    f.rod('light',0xa395ff,vec(.058*sign,.21,0),vec(.035*sign,1.25,0),.008,.002,5)
    f.rod('gold',gold,vec(.072*sign,.15,0),vec(.168*sign,.265,0),.034,.003,5)
  }
  f.rod('fire',0x7872ff,vec(0,.2,.025),vec(0,1.43,.005),.012,.002,6)
  return f
}
function coat(side:number){
  const f=new Form()
  f.loft('ceramic',ivory,[[-.52,.014,.014,.05*side,.15],[-.39,.084,.033,.026*side,.116],[-.22,.106,.046,.03*side,.072],[-.08,.096,.06,0,.024],[0,.072,.04]],10,(v,a,j)=>{
    if(j===1)v.y-=.095*Math.cos(a)*side
  })
  for(const s of [-1,1]){
    f.pipe('gold',gilt,[vec(s*.061,-.025,.042),vec(.03*side+s*.095,-.24,.097),vec(.026*side+s*.081,-.38-.07*side*s,.138),vec(.05*side,-.518,.154)],.0054)
  }
  return f
}
function body(m:Materials,alternate:boolean){
  const root=new T.Group(),hips=new T.Group()
  root.name=alternate?'Ivory':'Ebon'
  root.add(hips)
  const torso=core(alternate).mesh(m)
  const helmet=head(alternate).mesh(m)
  helmet.position.y=.669
  hips.add(torso);torso.add(helmet)
  const sword=swordForm().mesh(m)
  const limbs=[-1,1].map(s=>{
    const a=arm(alternate,s),l=leg(alternate,s)
    const upper=a.upper.mesh(m),fore=a.lower.mesh(m),palm=a.palm.mesh(m)
    torso.add(upper);upper.add(fore);fore.add(palm)
    upper.position.set(s*.214,.433,0);upper.scale.set(.82,1,.85);fore.position.y=-.307;palm.position.y=-.282
    const thigh=l.upper.mesh(m),shin=l.lower.mesh(m),foot=l.boot.mesh(m)
    hips.add(thigh);thigh.add(shin);shin.add(foot)
    thigh.position.set(s*.101,0,0);shin.position.y=-.456;foot.position.y=-.443
    const tail=alternate?coat(s).mesh(m):new T.Group()
    tail.position.set(s*.114,.037,.082);hips.add(tail)
    if(s===1){palm.add(sword);sword.position.set(.012,-.061,0)}
    return {s,upper,fore,palm,thigh,shin,foot,tail}
  })
  function pose(g:View){
    const t=g.time
    const fly=ease(0,9,g.velocity.length()),fast=ease(9,19,g.velocity.length()),run=g.sword?fly:0
    const strafe=clamp(g.velocity.dot(g.right)/9,-1,1)
    const travel=clamp(g.velocity.dot(g.forward)/10,-1,1)
    const phase=t*(g.sword?10.6:3.7)
    const lift=g.sword?0:1
    const acting=g.pose?.art
    const slash=acting==='slash'||acting==='eclipse'||acting==='moon'||acting==='lunge'
    const f=g.pose?g.pose.age/g.pose.duration:0,swing=Math.sin(f*Math.PI)
    const thrust=acting==='beam'||acting==='bolt'||acting==='ice'||acting==='water'||acting==='star'||acting==='hole'||acting==='fuse'
    const aiming=g.cast!==undefined||g.marker!==undefined
    const overhead=g.cast?.art==='star'||g.cast?.art==='sky'||acting==='sky'||acting==='cleave'||acting==='shower'||acting==='swords'
    const crouch=g.sword?.105:0
    const windup=aiming?clamp((g.cast?.life??1)*5):0
    const twist=(g.combo%2===0?1:-1)*(slash?Math.sin((f-.15)*Math.PI*1.7):0)
    const strike=thrust?Math.sin(Math.PI*Math.min(1,f*1.5))*.35+.65*ease(1,.64,f):0
    root.position.copy(g.at)
    root.rotation.y=g.yaw
    hips.position.set(0,1.016-crouch+Math.sin(phase*2)*run*.04+lift*.055*Math.sin(t*2.35)-.078*swing,0)
    hips.rotation.set(-.24*travel*lift-.4*fast,.14*windup+.21*twist,-.17*strafe,'YXZ')
    torso.rotation.set(-.09*fly-.14*run+.062*windup+.035*Math.sin(t*2.4),.32*windup-.38*strike+.97*twist+(g.sword?-.47:0),-.082*strafe-.12*twist,'YXZ')
    helmet.rotation.set(g.pitch*.54+.18*travel+.23*fast,-.31*windup-.31*twist+(g.sword?.32:0),.035*Math.sin(t*2.2))
    sword.visible=g.sword
    sword.rotation.set(-1.66+.97*twist,.12-.95*twist,-.76+.84*twist,'YXZ')
    for(const {s,upper,fore,palm,thigh,shin,foot,tail} of limbs){
      const walk=s*Math.sin(phase)
      const rest=Math.sin(t*2.21+s)
      const step=walk*run
      thigh.rotation.set(.14+step*.67+.13*rest*lift+s*.118*lift+.11*fly*s+(g.sword?.23+s*.25:0)+.18*windup*s,0,s*(g.sword?.23:.038+.068*windup)+.13*strafe)
      shin.rotation.x=-.28-lift*(.12+.11*rest)-.4*fast-(g.sword?.38:0)-.39*Math.max(0,-step)
      foot.rotation.x=-.46*lift+.19-.11*walk
      let spread=.36+.081*rest+fly*.29+fast*.14
      let shoulder=-.13-.18*travel+.08*rest-step*.49
      let elbow=.27+.11*fly
      if(g.sword){
        spread=s===1?.41:.61
        shoulder=s===1?.54:.19
        elbow=s===1?.65:.5
        if(slash){shoulder+=s===1?1.32*swing:-.66*swing;spread+=.34*swing;elbow-=.43*swing}
      }else if(overhead){
        const weight=aiming?windup:ease(1,.53,f)
        shoulder+=weight*(s>0?2.88:1.46);spread+=.3*weight;elbow+=.29*weight
      }else if(aiming||thrust){
        shoulder+=s>0?.69*windup+1.52*strike:1.07*windup+.83*strike
        elbow+=s>0?1.28*windup:.42*windup+.27*strike
        spread*=1-.67*Math.max(windup,strike)
      }else if(acting){
        shoulder+=swing*1.42;spread+=.67*swing;elbow+=.34*swing
      }
      upper.rotation.set(shoulder,s*(.38*windup+.16*strike)-twist*.45,s*spread,'YXZ')
      fore.rotation.set(elbow,0,-s*(.08+windup*.24))
      palm.rotation.set(.07+.16*strike,0,s*.09)
      tail.rotation.set(-.21-.49*fly-.14*Math.cos(t*3.6+s)-.35*fast,0,s*(.105+.09*fly+.065*Math.sin(t*3)))
    }
    return root
  }
  return {root,pose}
}
export function hero(scene:T.Scene,m:Materials){
  const characters=[body(m,false),body(m,true)]
  for(const c of characters)scene.add(c.root)
  const seal=new Form()
  for(let i=0;i<30;i++){
    const a=i*TAU/30
    seal.box('light',i%5===0?lit:pupil,vec(Math.cos(a)*.46,0,Math.sin(a)*.46),vec(i%5===0?.084:.027,.009,.013),turn(0,-a))
  }
  seal.ring('light',0x559ed3,vec(),.466,.003,flat,64)
  const halo=seal.mesh(m,false)
  scene.add(halo)
  return (g:View)=>{
    const i=g.alternate?1:0
    characters[1-i].root.visible=false
    characters[i].pose(g).visible=true
    halo.position.copy(g.at).add(vec(0,1.46+Math.sin(g.time*2.79)*.074,0))
    halo.visible=!g.sword&&(g.cast!==undefined||g.flight>0||g.velocity.length()>7.1||g.transition>0)
    halo.rotation.set(.15,g.time*1.45,.013)
  }
}
