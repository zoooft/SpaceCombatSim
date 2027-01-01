import { Euler, Mesh, Quaternion, Vector3, WebGLRenderer } from 'three'
import { Battle } from '../src/game/battle'
import type { Level, ShipClass } from '../src/game/data'
import { BattleView } from '../src/art/battleview'
import { Effects } from '../src/art/effects'
import { Airframes } from '../src/art/library'
import { PaintShop } from '../src/art/materials'
import { Capitals } from '../src/art/capitals'
import { Space } from '../src/art/space'

const renderer=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
const paint=new PaintShop(),library=new Airframes(paint),sky=new Space(),yard=new Capitals(paint)
const w=680,h=1160
renderer.setSize(w,h)
document.body.appendChild(renderer.domElement)
const axis=new Quaternion()
const config=[
  {orientation:-.33,elevation:.34,distance:1310,bank:-.23,sky:[.27,.26,.11],lift:.05},
  {orientation:0,elevation:.33,distance:1810,bank:.19,sky:[-.075,-.052,-.31],lift:.04},
  {orientation:-.51,elevation:.79,distance:1630,bank:-.43,sky:[.12,.025,.31],lift:.009},
  {orientation:-.18,elevation:.29,distance:1380,bank:.31,sky:[.087,.32,.13],lift:.04},
]
async function compose(level:Level,overrides={}) {
  const setup={...config[level-1],...overrides}
  const b=new Battle(level),c=b.enemy,e=new Effects()
  const view=new BattleView(b,library,yard,sky,e)
  await view.init()
  view.enter()
  view.resize(w/h)
  const {camera:cam}=view
  const {orientation:yaw,elevation:el,distance:radius,bank}=setup
  const focus=level===2?new Vector3(0,0,-500):c.p
  cam.position.set(Math.cos(el)*Math.sin(yaw),Math.sin(el),Math.cos(el)*Math.cos(yaw)).multiplyScalar(radius).add(focus)
  cam.lookAt(focus.clone().add(new Vector3(0,setup.lift*radius,0)))
  cam.rotateZ(bank)
  cam.fov=65
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  axis.setFromEuler(new Euler(...setup.sky as [number,number,number]))
  sky.root.quaternion.copy(cam.quaternion).multiply(axis)
  sky.tick(2,1.5,1)
  view.projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  view.frustum.setFromProjectionMatrix(view.projection)
  b.atlas.visible=false
  for(const cap of b.caps)cap.shield=0
  if(level===1) {
    b.caps[2].p.set(-228,595,-1256)
    b.caps[2].yaw=1.07
    b.caps[2].recompute()
  }
  if(level===2){
    c.p.set(-193,-149,-234);c.yaw=2.21;c.recompute()
    const d=b.caps[2]
    d.p.set(197,135,-922);d.yaw=2.33;d.recompute()
  }
  if(level===4)b.caps[2].visible=false
  const lights=e.lights
  lights.begin()
  view.fleet.frame(2,view.frustum,lights)
  function flight(x:number,y:number,d:number,rot:number,roll:number,kind:ShipClass='strike',side:0|1=0) {
    const frame=library.get(kind,side,1)
    const mesh=new Mesh(frame.mesh,paint.hull)
    view.scene.add(mesh)
    mesh.position.set(x*d,y*d,-d).applyMatrix4(cam.matrixWorld)
    mesh.rotation.set(.22,rot,roll,'ZXY')
    mesh.quaternion.premultiply(cam.quaternion)
    mesh.updateMatrixWorld()
    lights.engines(frame,mesh,0,1.12,!!side,true,53)
  }
  if(level===1){
    flight(.062,-.23,77,.61,.21)
    flight(.21,-.198,141,.65,.19,'interceptor')
    flight(-.12,.23,155,-1.43,-.25,'interceptor',1)
  }else if(level===2){
    flight(-.106,.212,126,-1.2,-.38,'gunship')
    flight(.081,.228,204,-.99,-.34,'bomber')
  }else if(level===3){
    flight(-.139,-.146,92,-.27,-.71,'bomber')
    flight(-.191,-.023,167,-.33,-.65,'strike')
  }else{
    flight(.205,.18,124,1.01,.21,'interceptor',1)
    flight(.013,.214,215,.86,.26,'interceptor',1)
    flight(-.053,-.19,84,-.72,-.47,'strike')
  }
  lights.endFrame(h)
  renderer.render(view.scene,cam)
  const data=renderer.domElement.toDataURL('image/webp',.91)
  view.dispose()
  return data
}
Object.assign(window,{compose})

