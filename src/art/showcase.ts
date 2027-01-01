import { Group, Mesh, Scene, Vector3, type PerspectiveCamera, type ShaderMaterial } from 'three'
import { Airframes } from './library'
import { Space } from './space'
import { Lights } from './light'
import { smooth } from '../game/data'
import type { ShipClass, Level } from '../game/data'

const key=new Vector3(1.16,1.04,.92), rim=new Vector3(.35,.76,1.35)
const fill=new Vector3(.62,.78,1.05), fog=new Vector3(.17,.26,.44)
const sun=new Vector3(-.60,.79,.41)
const pt=new Vector3()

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
  private background:Level=1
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
  async backdrop(level:Level){
    if(level!==this.background){this.background=level;await this.sky.load(level)}
  }
  lightSet(){
    this.library.paint.light(sun,key,rim,fill,fog,1.07)
  }
  // The formations are camera-relative so ultrawide screens and narrow
  // aspect ratios retain the intended negative space beside the title.
  frame(camera:PerspectiveCamera,t:number,dt:number,mx:number,my:number,pixelRatio:number,height:number) {
    this.mx+=(mx-this.mx)*smooth(2.8,dt)
    this.my+=(my-this.my)*smooth(2.8,dt)
    const a=camera.aspect, portrait=a<1.05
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
    h.position.set((portrait?-.015:.174)*width*z+this.mx*.26,(portrait?.175:-.008)*z+sway*.14-this.my*.2,-z)
    h.rotation.set(.68+this.my*.051+sway*.019,2.405+shift*.031+this.mx*.05,-.112+sway*.041,'ZXY')
    h.updateMatrixWorld()
    ;(h.material as ShaderMaterial).uniforms.power.value=1.08
    this.light.engines(frame,h,t,1.12,false,true,42)
    for(const sign of [-1,1]){
      pt.set(sign*8.35,.18,1.65).applyMatrix4(h.matrixWorld)
      this.light.glow(pt,.69,0xff560e,1.37)
      this.light.flare(pt,1.6,0xff7918,1.05)
      pt.set(sign*2.56,.44,-1.76).applyMatrix4(h.matrixWorld)
      this.light.glow(pt,.93,0x18ccff,.8)
      pt.set(sign*3.92,-.11,-6.48).applyMatrix4(h.matrixWorld)
      this.light.glow(pt,.59,0x12baff,.67)
    }
    const wingFrame=this.library.get('strike',0,1)
    for(let i=0;i<this.wing.length;i++){
      const wing=this.wing[i]
      const d=(i?166:119)/factor
      const s=Math.sin(t*.29+2*i)
      wing.visible=!portrait
      if(portrait)continue
      wing.position.set(((i?-.074:.10)+.008*s)*width*d,((i?-.266:.272)+s*.009)*d,-d)
      wing.rotation.set(.50+s*.05,2.16+s*.10,.06+i*.18+.09*shift,'ZXY')
      wing.updateMatrixWorld()
      this.light.engines(wingFrame,wing,t,1.32,false,false,49)
    }
    this.light.endFrame(height)
  }
}
