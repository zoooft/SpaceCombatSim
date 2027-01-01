import {
  AdditiveBlending,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Object3D } from 'three'
import type { Airframe } from './fighters'

const vertex = /* glsl */ `
  attribute vec3 first;
  attribute vec3 last;
  attribute vec3 tint;
  attribute vec4 optics;
  varying vec2 pixel;
  varying vec3 color;
  flat varying float style;
  uniform float units;
  void main(){
    float kind=optics.z;
    vec3 a=(viewMatrix*vec4(first,1.)).xyz;
    vec2 corner=position.xy;
    float w=optics.x;
    float h=optics.y;
    float strength=optics.w;
    vec3 p=a;
    if(kind==2.||kind==3.||kind==4.||kind>=7.){
      vec3 b=(viewMatrix*vec4(last,1.)).xyz;
      // Clip a straddling streak at the near plane before constructing
      // its screen-facing normal to avoid full-screen beam flashes.
      if(max(a.z,b.z)>-.45){
        if(min(a.z,b.z)>-.45){
          gl_Position=vec4(2.,2.,2.,1.);return;
        }
        vec3 cut=mix(a,b,(-.45-a.z)/(b.z-a.z));
        if(a.z>-.45) a=cut; else b=cut;
      }
      vec2 delta=b.xy*(-a.z)-a.xy*(-b.z);
      vec2 line=delta*inversesqrt(max(.000001,dot(delta,delta)));
      float t=corner.x*.5+.5;
      p=mix(a,b,t);
      float radius=mix(w,h,t);
      float minSize=-p.z*units;
      strength*=clamp(radius/minSize,.28,1.);
      p.xy+=vec2(-line.y,line.x)*(max(radius,minSize)*corner.y);
      pixel=vec2(t,corner.y);
    } else {
      p.xy+=corner*vec2(w,h);
      pixel=corner;
    }
    gl_Position=projectionMatrix*vec4(p,1.);
    style=kind;
    color=tint*strength;
  }
`
const fragment = /* glsl */ `
  varying vec2 pixel;
  varying vec3 color;
  flat varying float style;
  float sat(float x){return clamp(x,0.,1.);}
  void main(){
    float d=dot(pixel,pixel);
    float x=pixel.x;
    float y=abs(pixel.y);
    float a=0.;
    vec3 k=color;
    if(style==0.){ // smooth halo
      a=exp(-d*7.2)*.39+exp(-d*33.)*.61;
    }else if(style==1.){ // anamorphic diffraction
      a=(exp(-y*4.)*.2+exp(-y*28.)*.8)*pow(sat(1.-abs(x)),2.3);
    }else if(style==2.){ // coherent beam
      a=(exp(-y*y*5.)*.41+exp(-y*y*32.)*.81)*smoothstep(0.,.12,x)*smoothstep(0.,.09,1.-x);
      k+=vec3(min(.39,.37*max(color.r,color.b))*exp(-y*y*66.));
    }else if(style==3.){ // exhaust plume
      a=(.42*exp(-y*y*6.)+.74*exp(-y*y*18.))*pow(1.-x,.92);
      k+=vec3(.76*exp(-x*6.)*exp(-y*y*9.));
    }else if(style==4.){ // fading trail
      a=pow(1.-x,.8)*exp(-y*y*7.);
    }else if(style==5.){ // expanding shell
      float r=sqrt(d);
      a=exp(-abs(r-.86)*62.)+.21*exp(-abs(r-.82)*16.);
    }else if(style==6.){ // hot core
      a=exp(-d*6.);
      k+=vec3(.9*exp(-d*17.));
    }else if(style==8.){ // curved engine ribbon
      a=exp(-y*y*5.8);
    }else { // sparks
      a=sin(x*3.14159)*sat((1.-y)*2.);
    }
    gl_FragColor=vec4(k,a);
  }
`

function dynamic(n: number, size: number) {
  return new InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(DynamicDrawUsage)
}

export class Lights {
  private first: InstancedBufferAttribute
  private last: InstancedBufferAttribute
  private tint: InstancedBufferAttribute
  private optics: InstancedBufferAttribute
  private attributes: InstancedBufferAttribute[]
  private windows = Array.from({ length: 4 }, () => ({ start: 0, count: 0 }))
  private geo = new InstancedBufferGeometry()
  private material = new ShaderMaterial({
    name: 'Ion light',
    vertexShader: vertex,
    fragmentShader: fragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    uniforms: { units: { value: 0.002 } },
  })
  private count = 0
  private readonly origin = new Vector3()
  private readonly end = new Vector3()
  readonly mesh = new Mesh(this.geo, this.material)
  constructor(readonly capacity = 4096) {
    this.geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    this.geo.setIndex([0, 1, 2, 2, 3, 0])
    this.first = dynamic(capacity, 3)
    this.last = dynamic(capacity, 3)
    this.tint = dynamic(capacity, 3)
    this.optics = dynamic(capacity, 4)
    this.geo.setAttribute('first', this.first)
    this.geo.setAttribute('last', this.last)
    this.geo.setAttribute('tint', this.tint)
    this.geo.setAttribute('optics', this.optics)
    this.attributes = [this.first, this.last, this.tint, this.optics]
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.geo.instanceCount = 0
  }
  begin() {
    this.count = 0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.geo.dispose()
    this.material.dispose()
  }
  endFrame(height: number) {
    this.geo.instanceCount = this.count
    this.material.uniforms.units.value = 1.6 / height
    if (!this.count) return
    for (let i = 0; i < this.attributes.length; i++) {
      const a = this.attributes[i],
        range = this.windows[i]
      range.count = this.count * a.itemSize
      a.updateRanges[0] = range
      a.needsUpdate = true
    }
  }
  draw(type: number, a: Vector3, b: Vector3, r: number, h: number, color: number, energy: number) {
    if (this.count >= this.capacity) return
    const i = this.count++
    this.first.setXYZ(i, a.x, a.y, a.z)
    this.last.setXYZ(i, b.x, b.y, b.z)
    this.tint.setXYZ(i, (color >> 16) / 255, ((color >>> 8) & 255) / 255, (color & 255) / 255)
    this.optics.setXYZW(i, r, h, type, energy)
  }
  glow(p: Vector3, r: number, color: number, power = 1) {
    this.draw(0, p, p, r, r, color, power)
  }
  flare(p: Vector3, r: number, color: number, power = 1) {
    this.draw(1, p, p, r, r * 0.046, color, power)
  }
  hot(p: Vector3, r: number, color: number, power = 1) {
    this.draw(6, p, p, r, r, color, power)
  }
  ring(p: Vector3, r: number, color: number, power = 1) {
    this.draw(5, p, p, r, r, color, power)
  }
  ray(p: Vector3, q: Vector3, r: number, color: number, power = 1) {
    this.draw(2, p, q, r, r, color, power)
  }
  engines(
    frame: Airframe,
    body: Object3D,
    t: number,
    thrust: number,
    foe: boolean,
    detail: boolean,
    trail = 0,
    scale = 1,
  ) {
    const color = foe ? 0xff223b : 0x19bbff
    const halo = foe ? 0xff091b : 0x0c7bff
    const start = this.origin,
      end = this.end
    const jets = frame.jets
    for (let i = 0; i < jets.length; i++) {
      const [x, y, z, r] = jets[i]
      const flicker = 1 + 0.06 * Math.cos(t * 23 + x * 5) + 0.08 * Math.sin(t * 54 + i)
      const span = (1.65 + thrust * 4.5) * r * flicker
      const w = r * scale
      start.set(x, y, z).applyMatrix4(body.matrixWorld)
      end.set(x, y, z + span).applyMatrix4(body.matrixWorld)
      const intensity = 0.32 + Math.min(thrust, 1.84) * 0.39
      this.draw(3, start, end, w * 1.47, w * (thrust > 1 ? 0.7 : 0.4), color, 0.92 * intensity)
      this.glow(start, w * 4.31, halo, 0.72 * intensity)
      if (detail) {
        this.hot(start, w * 0.96, color, 0.92 * intensity)
        this.flare(start, w * 6.9, color, 0.48 * intensity)
        end.set(x, y, z + r * 0.94).applyMatrix4(body.matrixWorld)
        this.glow(end, w * 4.87, halo, 0.49 * thrust)
      }
      if (trail) {
        end.set(x, y, z + trail).applyMatrix4(body.matrixWorld)
        this.draw(4, start, end, w * 1.34, w * 0.44, color, 0.79)
        this.draw(4, start, end, w * 3.9, w * 2.16, halo, 0.32)
      }
    }
  }
}
