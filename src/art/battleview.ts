import { Frustum, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three'
import type { Battle } from '../game/battle'
import type { Level } from '../game/data'
import type { Airframes } from './library'
import type { Space } from './space'
import { Capitals, Formation } from './capitals'
import { Squadrons } from './squadrons'
import { Chase } from './camera'
import { Debris } from './debris'
import { Effects } from './effects'
import { signals } from './signals'

const vec=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const light={
  1:[vec(-.65,.86,.31),vec(1.16,1.05,.90),vec(.29,.69,1.25),vec(.59,.78,1.07),vec(.14,.22,.34)],
  2:[vec(-.73,.45,-.23),vec(1.47,1.08,.71),vec(.9,.59,.44),vec(.59,.66,.98),vec(.19,.139,.138)],
  3:[vec(.14,.92,.35),vec(.91,1.04,1.23),vec(.78,.53,1.29),vec(.74,.70,1.03),vec(.16,.11,.26)],
  4:[vec(.69,.32,-.22),vec(1.73,.81,.54),vec(.39,.65,.92),vec(.76,.76,.99),vec(.25,.119,.129)],
} satisfies Record<Level,Vector3[]>
const horizon={
  1:[.086,-.025,.02,1],
  2:[.008,-.055,-.06,.93],
  3:[.176,.072,.11,.94],
  4:[-.01,-.07,.04,1],
}

export class BattleView {
  readonly scene=new Scene()
  readonly camera=new PerspectiveCamera(61,1,.32,12300)
  readonly chase:Chase
  readonly fleet:Formation
  readonly squadrons:Squadrons
  readonly debris:Debris
  readonly frustum=new Frustum()
  readonly projection=new Matrix4()
  constructor(readonly battle:Battle,readonly frames:Airframes,readonly yard:Capitals,readonly sky:Space,readonly effects:Effects){
    this.chase=new Chase(this.camera,effects)
    this.squadrons=new Squadrons(frames,this.scene)
    this.fleet=new Formation(yard,this.scene)
    this.debris=new Debris(battle.level,frames.paint,this.scene)
    this.scene.add(effects.gas.mesh,effects.lights.mesh)
  }
  async init(){
    await Promise.all([
      this.fleet.init(this.battle.caps),this.squadrons.prepare(this.battle.player.kind),this.sky.load(this.battle.level),
    ])
  }
  enter(){
    const level=this.battle.level
    const [sun,key,rim,fill,fog]=light[level]
    this.frames.paint.light(sun,key,rim,fill,fog,level===4?1.21:1.12)
    const [pitch,yaw,bank]=horizon[level]
    this.sky.root.rotation.set(pitch,yaw,bank)
    this.scene.add(this.sky.root)
    this.chase.reset()
  }
  resize(aspect:number){
    this.camera.aspect=aspect
    this.camera.updateProjectionMatrix()
  }
  frame(t:number,dt:number,alpha:number,height:number,ratio:number,lite:boolean){
    const b=this.battle,c=this.camera,e=this.effects,l=e.lights
    this.frames.paint.tick(t)
    this.sky.tick(t,ratio,horizon[b.level][3],lite)
    this.chase.frame(b,t,dt,alpha)
    this.projection.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projection)
    e.lite=lite
    l.begin()
    this.fleet.frame(t,this.frustum,l,lite,c.position,b.encounter.radius)
    signals(b,l,t,lite)
    this.squadrons.frame(b,c,this.chase,this.frustum,l,t,alpha,lite,height)
    this.debris.draw(b,l,lite,this.frustum)
    e.draw(this.frustum,c.position)
    l.endFrame(height)
  }
  dispose(){
    this.squadrons.dispose()
    this.fleet.dispose()
    this.debris.dispose()
    this.effects.dispose()
  }
}
