import { BufferAttribute, Mesh, TextureLoader, LinearFilter, type Texture } from 'three'
import type { ShipClass, Side } from '../game/data'
import { makeCraft, type Airframe, type Fidelity } from './fighters'
import { PaintShop } from './materials'

/** Geometry and materials persist across launches, view changes and missions. */
export class Airframes {
  private cache = new Map<string,Airframe>()
  private detailed = new Map<ShipClass,Promise<Mesh>>()
  constructor(readonly paint:PaintShop) {}
  get(kind:ShipClass,side:Side,lod:Fidelity) {
    const id=kind+side+lod
    let frame=this.cache.get(id)
    if(!frame) {
      frame=makeCraft(kind,side,lod)
      this.cache.set(id,frame)
    }
    return frame
  }
  async hero(kind:ShipClass) {
    let flight=this.detailed.get(kind)
    if(!flight) {
      flight=this.load(kind)
      this.detailed.set(kind,flight)
    }
    return flight
  }
  private async load(kind:ShipClass) {
    const path=`${import.meta.env.BASE_URL}textures/${kind}`
    const [uv,ao]=await Promise.all([
      fetch(path+'.uv').then(r=>r.arrayBuffer()),
      new TextureLoader().loadAsync(path+'-ao.webp'),
    ])
    const {mesh}=this.get(kind,0,2)
    if(uv.byteLength!==mesh.getAttribute('position').count*4) {
      throw Error('Rebake occlusion for '+kind+' with scripts/occlusion.ts')
    }
    mesh.setAttribute('coatUV',new BufferAttribute(new Uint16Array(uv),2,true))
    const surface=this.paint.make(true)
    ao.flipY=false
    ao.generateMipmaps=false
    ao.minFilter=LinearFilter
    surface.uniforms.occlusion.value=ao as Texture
    return new Mesh(mesh,surface)
  }
}
