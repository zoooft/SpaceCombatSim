import { BufferAttribute, Mesh, TextureLoader, LinearFilter, type Texture } from 'three'
import type { BufferGeometry } from 'three'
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
    const {mesh}=this.get(kind,0,2)
    const surface=await coating(this.paint,kind,[mesh])
    return new Mesh(mesh,surface)
  }
}

export async function coating(paint:PaintShop,kind:string,surfaces:BufferGeometry[]) {
    const path=`${import.meta.env.BASE_URL}textures/${kind}`
    const [uv,ao]=await Promise.all([
      fetch(path+'.uv').then(r=>r.arrayBuffer()),
      new TextureLoader().loadAsync(path+'-ao.webp'),
    ])
    let offset=0
    for(const mesh of surfaces) {
      const count=mesh.getAttribute('position').count*2
      mesh.setAttribute('coatUV',new BufferAttribute(new Uint16Array(uv,offset,count),2,true))
      offset+=count*2
    }
    if(uv.byteLength!==offset)throw Error('Rebake occlusion for '+kind+' with scripts/occlusion.ts')
    const surface=paint.make(true)
    ao.flipY=false
    ao.generateMipmaps=false
    ao.minFilter=LinearFilter
    surface.uniforms.occlusion.value=ao as Texture
    return surface
}
