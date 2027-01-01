import { Group, Mesh, Scene, Vector3, type PerspectiveCamera, type ShaderMaterial } from 'three'
import { Airframes } from './library'
import { Space } from './space'
import { Lights } from './light'
import { smooth } from '../game/data'
import type { ShipClass } from '../game/data'

const key=new Vector3(1.16,1.04,.92), rim=new Vector3(.35,.76,1.35)
const fill=new Vector3(.62,.78,1.05), fog=new Vector3(.17,.26,.44)
const sun=new Vector3(-.60,.79,.41)
const pt=new Vector3()
const scale:Record<ShipClass,number>={strike:1,interceptor:1.02,bomber:.87,gunship:.56}
const sunset=new Vector3(1.33,.59,.42)
const retreat=new Vector3(.76,.72,.79)
type Pose='title'|'return'|'loss'

export class Showcase {
  readonly scene=new Scene()
  readonly squad=new Group()
  readonly light=new Lights(256)
  readonly sky=new Space()
  private hero!: Mesh
  private wing:Mesh[]=[]
  private kind:ShipClass='strike'
  private mx=0
  private my=0
  private depth=0
  private pose:Pose='title'
  private seq=0
  constructor(readonly library:Airframes) {
    this.scene.add(this.sky.root,this.squad,this.light.mesh)
  }
  async init() {
    await Promise.all([this.setShip('strike'),this.sky.load(1)])
    const small=this.library.get('strike',0,1)
    for(let i=0;i<2;i++){
      const wing=new Mesh(small.mesh,this.library.paint.hull)
      this.wing.push(wing)
      this.squad.add(wing)
    }
  }
  async setShip(kind:ShipClass){
    const seq=++this.seq
    const next=await this.library.hero(kind)
    if(seq!==this.seq)return
    if(this.hero)this.squad.remove(this.hero)
    this.hero=next.clone()
    this.kind=kind
    this.squad.add(this.hero)
  }
  async present(pose:Pose,kind:ShipClass){
    this.pose=pose
    this.lightSet()
    await this.setShip(kind)
  }
  lightSet(){
    const loss=this.pose==='loss'
    this.library.paint.light(sun,loss?retreat:key,loss?sunset:rim,fill,fog,loss?.76:1.07)
  }
  // The formations are camera-relative so ultrawide screens and narrow
  // aspect ratios retain the intended negative space beside the title.
  frame(camera:PerspectiveCamera,t:number,dt:number,mx:number,my:number,pixelRatio:number,height:number) {
    this.mx+=(mx-this.mx)*smooth(2.8,dt)
    this.my+=(my-this.my)*smooth(2.8,dt)
    const a=camera.aspect, portrait=a<1.09
    const report=this.pose!=='title',loss=this.pose==='loss'
    const width=Math.tan(48*Math.PI/360)*2*a
    this.sky.root.rotation.set(.094+this.my*.009,.142-this.mx*.014,.011)
    this.sky.tick(t,pixelRatio,1)
    this.light.begin()
    const h=this.hero
    if(!h)return
    const frame=this.library.get(this.kind,0,2)
    const sway=Math.sin(t*.44)
    const shift=Math.sin(t*.33)
    const factor=Math.min(a,2.1)/1.78
    this.depth=Math.max(21.9,24.1/factor)
    const z=portrait?23.9/a:this.depth
    const size=scale[this.kind]*(report?portrait?.89:.86:1)
    const x=portrait?-.015:report?.218:.174
    const y=portrait?report?.226:.175:report?.033:-.008
    h.position.set(x*width*z+this.mx*.26,y*z+sway*.14-this.my*.2,-z)
    h.scale.setScalar(size)
    const pitch=loss?.31:report?.57:.68
    const bank=loss?-.47:report?.11:-.112
    h.rotation.set(pitch+this.my*.051+sway*.019,(report?2.26:2.405)+shift*.031+this.mx*.05,bank+sway*.041,'ZXY')
    h.updateMatrixWorld()
    const uniforms=(h.material as ShaderMaterial).uniforms
    uniforms.power.value=loss?.52:1.08
    uniforms.damage.value=0
    this.light.engines(frame,h,t,loss?.54:1.12,false,true,loss?15:42,size)
    if(this.kind==='strike')for(const sign of [-1,1]){
      pt.set(sign*8.35,.18,1.65).applyMatrix4(h.matrixWorld)
      this.light.glow(pt,.69,0xff560e,1.37)
      this.light.flare(pt,1.6,0xff7918,1.05)
      pt.set(sign*2.56,.44,-1.76).applyMatrix4(h.matrixWorld)
      this.light.glow(pt,.93,0x18ccff,.8)
    }
    for(const mount of frame.guns){
      pt.set(...mount).applyMatrix4(h.matrixWorld)
      this.light.glow(pt,.59*size,0x12baff,.67)
    }
    const wingFrame=this.library.get(report?'interceptor':'strike',0,1)
    for(let i=0;i<this.wing.length;i++){
      const wing=this.wing[i]
      const d=(i?166:119)/factor
      const s=Math.sin(t*.29+2*i)
      wing.visible=!portrait&&!loss
      if(!wing.visible)continue
      wing.geometry=wingFrame.mesh
      const wx=report?i?.029:.137:i?-.074:.10
      const wy=report?i?-.21:.281:i?-.266:.272
      wing.position.set((wx+.008*s)*width*d,(wy+s*.009)*d,-d)
      wing.rotation.set(.50+s*.05,2.16+s*.10,.06+i*.18+.09*shift,'ZXY')
      wing.updateMatrixWorld()
      this.light.engines(wingFrame,wing,t,1.32,false,false,49)
    }
    this.light.endFrame(height)
  }
}
