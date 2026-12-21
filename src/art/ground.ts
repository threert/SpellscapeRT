import * as T from 'three/webgpu'
import {reflector,screenUV,texture,uv,uniform,vec2} from 'three/tsl'
import {ease,random,TAU,vec,type Terrain} from '../game/terrain.ts'
import {Form,Instances,flat,turn,xform,rgb,type Materials} from './form.ts'
import {climates,noise,type Grain} from './weather.ts'

// Strips of water follow the edited bed. Water never writes the land mesh,
// so a cut can be undone without retaining any hidden geometry or colliders.
export function ground(root:T.Group,world:number,tex:Grain,materials:Materials,planar:boolean){
  const climate=climates[world]
  const density=304,span=220
  const mesh=new T.PlaneGeometry(span,span,density,density).rotateX(-Math.PI/2)
  const data=mesh.attributes.position
  const baseColour=new T.Color(climate.soil)
  const rock=rgb(climate.rock)
  const colours=new T.BufferAttribute(new Float32Array(data.count*3),3)
  mesh.setAttribute('color',colours)
  const earth=new T.MeshStandardMaterial({vertexColors:true,map:tex.albedo,normalMap:tex.normal,normalScale:new T.Vector2(.65,.65),metalness:world===3?.29:.07,roughness:world===3?.42:.86})
  const land=new T.Mesh(mesh,earth)
  land.name='Editable basin';land.receiveShadow=true;root.add(land)
  const color=new T.Color()
  const shades:Float32Array=new Float32Array(data.count)
  for(let i=0;i<data.count;i++){
    // Concentrate road samples around the wet tarmac. The outer skirt can
    // cover the full walking area with the same vertex and index budget.
    const warp=(v:number,k:number)=>Math.sinh(v*2*k/span)*span/(2*Math.sinh(k))
    const x=world===3?warp(data.getX(i),3.74):data.getX(i)
    const z=world===3?warp(data.getZ(i),2.76):data.getZ(i)
    data.setX(i,x);data.setZ(i,z)
    mesh.attributes.uv.setXY(i,x*.16,z*.16)
    shades[i]=.62+.72*noise(x*.31,z*.31)+.39*(noise(x*.79,z*.95)-.5)
  }
  const ocean=new T.PlaneGeometry(460,460)
  const waterMaterial=new T.MeshStandardNodeMaterial({color:climate.water,metalness:planar?.16:.63,roughness:.18,normalMap:tex.wave,normalScale:new T.Vector2(.055,.105)})
  const water=new T.Mesh(ocean,waterMaterial)
  water.name='Tidal flats';water.rotation.x=-Math.PI/2
  water.position.y=world===3?.031:0
  water.receiveShadow=true
  root.add(water)
  const phase=uniform(0)
  const mirror=planar?reflector({resolutionScale:.52,bounces:false}):null
  const reflection=uniform(world===0?.38:world===1?.5:.42)
  const ripples=uniform(.008)
  if(mirror){
    water.add(mirror.target)
    const bump=texture(tex.wave,uv().mul(vec2(38,81)).add(vec2(phase,0)))
    mirror.uvNode=screenUV.flipX().add(bump.xy.sub(.5).mul(ripples))
    waterMaterial.emissiveNode=mirror.rgb.mul(reflection)
  }
  tex.wave.repeat.set(45,96)
  const streamMaterial=new T.MeshStandardMaterial({color:climate.water,roughness:.17,metalness:.61,normalMap:tex.wave,normalScale:new T.Vector2(.14,.19)})
  const streamForm=new Form().add(new T.CircleGeometry(1,36),'glass',0xffffff,vec(),vec(1,1,1),flat)
  const lakes=new Instances(root,streamForm,{...materials,glass:streamMaterial},800,false)
  const plate=new Form()
  plate.add(new T.CircleGeometry(1,36),'ice',0x8cdde9,vec(),vec(1,1,1),flat)
  const frozen=new Instances(root,plate,materials,480,false)
  const crystal=new Form().rod('ice',0xcbfbff,vec(),vec(0,1,0),.19,.001,5)
    .rod('light',0x669dbc,vec(),vec(.02,.86,.012),.032,.002,4)
  const icicles=new Instances(root,crystal,materials,1400,false)
  const blade=new Form().rod('leaf',0x63a35e,vec(),vec(0,.32,.06),.026,.006,3)
    .sphere('light',0xff83ae,vec(0,.29,.05),vec(.085,.05,.08),undefined,0)
  const flowers=new Instances(root,blade,materials,3300,false)
  const mark=new Form().add(new T.CircleGeometry(1,24),'soil',0x33262c,vec(),vec(1,1,1),flat)
  const scorched=new Instances(root,mark,materials,110,false)
  let version=-1,surface=-1
  function update(terrain:Terrain,time:number){
    phase.value=time*.014
    tex.wave.offset.set(.012*time,.018*time)
    const dirty=version!==terrain.revision
    if(dirty){
      version=terrain.revision
      for(let i=0;i<data.count;i++){
        const x=data.getX(i),z=data.getZ(i),y=terrain.height(x,z)
        data.setY(i,y)
        color.copy(baseColour).lerp(rock,ease(.4,4,y)*.69)
        if(world===2)color.lerp(rgbBank,ease(.23,-.03,y))
        if(world===3&&Math.abs(x)>6.65)color.lerp(cityCurb,.72)
        color.multiplyScalar(shades[i])
        colours.setXYZ(i,color.r,color.g,color.b)
      }
      data.needsUpdate=colours.needsUpdate=true
      mesh.computeVertexNormals();mesh.computeBoundingSphere()
    }
    if(surface===terrain.surfaceRevision&&!dirty)return
    surface=terrain.surfaceRevision
    for(const e of terrain.edits){
      if(e.kind!=='river')continue
      for(let i=0;i<=e.length;i+=.9){
        const at=e.at.clone().addScaledVector(e.axis,i);at.y=e.water+.002+i*.0001
        lakes.put(xform(at,turn(),vec(e.width,1,e.width)))
      }
    }
    for(const patch of terrain.patches){
      const {kind,radius:r,at}=patch
      const rnd=random(Math.floor(at.x*2653+at.z*134))
      const centre=terrain.surface(at.x,at.z)
      centre.y+=.039
      const scale=vec(r,1,r)
      if(kind==='ice'){
        frozen.put(xform(centre,turn(),scale))
        for(let i=0;i<Math.ceil(r*10);i++){
          const a=rnd()*TAU,d=(.5+.5*rnd())*r,s=(.1+rnd()**2)*Math.min(1.9,r*.25)
          const p=terrain.surface(at.x+d*Math.sin(a),at.z+d*Math.cos(a))
          icicles.put(xform(p,turn(rnd()*.8-.4,a,rnd()*.7-.35),vec(s,s,s)))
        }
      }else if(kind==='flowers'||kind==='meadow'){
        for(let i=0;i<r*125;i++){
          const a=rnd()*TAU,d=Math.sqrt(rnd())*r,s=.33+rnd()*.78
          const p=terrain.surface(at.x+d*Math.sin(a),at.z+d*Math.cos(a))
          flowers.put(xform(p,turn(0,a,rnd()*.8-.4),vec(s,s,s)),kind==='flowers'?pink:green)
        }
      }else if(kind==='puddle')lakes.put(xform(centre,turn(),scale))
      else if(kind==='ash')scorched.put(xform(centre,turn(),scale))
    }
    for(const batch of [lakes,frozen,icicles,flowers,scorched])batch.finish()
  }
  return {update,earth,water,waterMaterial,streamMaterial,reflection,ripples,invalidate(){version=surface=-1},
    dispose(){earth.dispose();waterMaterial.dispose();streamMaterial.dispose();mirror?.reflector.dispose()}
  }
}
const pink=rgb(0xffcede),green=rgb(0xcafa47),rgbBank=rgb(0x93754f),cityCurb=rgb(0x606568)
