import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearMipmapNearestFilter,
  Matrix4,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  TextureLoader,
  Vector3,
} from 'three'
import { asset } from '../assets'
import pelagos from './skies/orbit-1.webp?inline'
import rings from './skies/orbit-2.webp?inline'
import citadel from './skies/orbit-3.webp?inline'
import eclipse from './skies/orbit-4.webp?inline'
import type { Level } from '../game/data'
import { random } from '../game/data'

// A small copy travels with the script so a failed multi-megabyte transfer
// still leaves the correct horizon, lighting and landmark for each sector.
const backup = [pelagos, rings, citadel, eclipse]

const bodies = [
  [
    [0.52, -0.82, -0.26, 0.91],
    [0.04, 0.245, -1, 0.06],
  ],
  [
    [-0.6, 0.25, -0.88, 0.56],
    [0.62, -0.28, -1, 0.2],
  ],
  [
    [0.42, -0.91, -0.45, 0.84],
    [-0.45, 0.22, -1, 0.15],
  ],
  [
    [0.4, 0.19, -1, 0.272],
    [-0.56, -0.24, -1, 0.125],
  ],
]

/** The baked sky is distant enough for a rotation-only transform.
 * Additional sub-pixel stars stay pin sharp at all fields of view. */
export class Space {
  readonly root = new Group()
  software = false
  private texture?: Texture
  private request = 0
  private current: Level | 0 = 0
  private sphere = new SphereGeometry(1, 80, 48)
  private coarse = new SphereGeometry(1, 24, 16)
  private sky = new Mesh(
    this.sphere,
    new ShaderMaterial({
      name: 'Celestial field',
      depthWrite: false,
      side: DoubleSide,
      uniforms: { stars: { value: null as Texture | null }, brightness: { value: 1 } },
      vertexShader: /* glsl */ `
      varying vec2 vUV;
      void main(){
        vUV=vec2(1.-uv.x,uv.y);
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*mat3(modelMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
      fragmentShader: /* glsl */ `
      varying vec2 vUV;
      uniform sampler2D stars;
      uniform float brightness;
      void main(){
        gl_FragColor=vec4(texture2D(stars,vUV).rgb*brightness,1.);
      }`,
    }),
  )
  private stars = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      name: 'Distant stars',
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, scale: { value: 1 } },
      vertexShader: /* glsl */ `
      attribute vec3 data;
      varying vec3 vColor;
      uniform float time;
      uniform float scale;
      void main(){
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*mat3(modelMatrix)*position,1.);
        gl_Position=p.xyww;
        float scintillation=1.+.16*sin(time*1.9+data.z*235.);
        vColor=mix(vec3(.43,.71,1.),vec3(1.,.81,.59),data.y)*data.x*scintillation;
        gl_PointSize=(1.65+data.x*3.55)*scale;
      }`,
      fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main(){
        vec2 r=gl_PointCoord-.5;
        float d=dot(r,r);
        gl_FragColor=vec4(vColor,exp(-d*34.)+.17*exp(-d*9.));
      }`,
    }),
  )
  constructor() {
    const basis = new Matrix4().makeRotationY(Math.PI / 2)
    this.sphere.applyMatrix4(basis)
    this.coarse.applyMatrix4(basis)
    this.stars.frustumCulled = this.sky.frustumCulled = false
    this.sky.renderOrder = 20
    this.stars.renderOrder = -10
    this.root.add(this.sky, this.stars)
    this.root.visible = false
  }
  async load(level: Level) {
    if (this.current === level && this.root.visible) {
      this.request++
      return
    }
    const version = ++this.request
    const loader = new TextureLoader()
    const tex = await loader.loadAsync(asset(`textures/orbit-${level}.jpg`)).catch(() => {
      console.warn('Using low-resolution sky in sector ' + level)
      return loader.loadAsync(backup[level - 1])
    })
    if (version !== this.request) {
      tex.dispose()
      return
    }
    this.current = level
    this.texture?.dispose()
    // A single bilinear mip sample is enough on CPU rasterizers. Retain
    // all mip levels so zooming still samples the appropriate detail.
    if (this.software) tex.minFilter = LinearMipmapNearestFilter
    this.texture = tex
    this.sky.material.uniforms.stars.value = tex
    const rng = random(7 + level)
    const pos: number[] = [],
      data: number[] = []
    const mask = bodies[level - 1].map(([x, y, z, r]) => ({
      axis: new Vector3(x, y, z).normalize(),
      min: Math.sqrt(1 - r * r),
    }))
    const dir = new Vector3()
    for (let i = 0; i < 16384; i++) {
      const h = rng() * 2 - 1,
        a = rng() * Math.PI * 2,
        r = Math.sqrt(1 - h * h)
      dir.set(r * Math.sin(a), h, r * Math.cos(a))
      if (mask.some((b) => b.axis.dot(dir) > b.min)) continue
      pos.push(dir.x, dir.y, dir.z)
      data.push(0.12 + rng() ** 4 * 1.34, rng(), rng())
    }
    this.stars.geometry.dispose()
    this.stars.geometry = new BufferGeometry()
    this.stars.geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
    this.stars.geometry.setAttribute('data', new Float32BufferAttribute(data, 3))
    this.root.visible = true
  }
  tick(t: number, ratio: number, brightness: number, lite = false) {
    this.sky.geometry = lite ? this.coarse : this.sphere
    this.stars.geometry.setDrawRange(0, lite ? 2200 : Infinity)
    this.stars.material.uniforms.time.value = t
    this.stars.material.uniforms.scale.value = ratio
    this.sky.material.uniforms.brightness.value = brightness
  }
}
