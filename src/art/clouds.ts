import {
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  type Vector3,
  type WebGLRenderer,
} from 'three'
import { random } from '../game/data'

function turbulence() {
  const N = 256
  const out = new Uint8Array(N * N * 4)
  const rng = random(384)
  const temp = new Float32Array(N * N)
  const noise = new Float32Array(N * N)
  for (let channel = 0; channel < 4; channel++) {
    temp.fill(0)
    let sum = 0
    for (let s = 32; s >= 1; s >>= 1) {
      const m = N / s,
        amp = s ** 0.58
      sum += amp
      for (let i = 0; i < m * m; i++) noise[i] = rng()
      for (let y = 0; y < N; y++) {
        const j = Math.floor(y / s),
          d = y / s - j,
          q = d * d * (3 - 2 * d)
        const ja = j * m,
          jb = ((j + 1) % m) * m
        for (let x = 0; x < N; x++) {
          const a = Math.floor(x / s),
            b = (a + 1) % m,
            z = x / s - a,
            t = z * z * (3 - 2 * z)
          temp[x + y * N] +=
            amp *
            ((1 - q) * (noise[ja + a] * (1 - t) + noise[ja + b] * t) +
              q * (noise[jb + a] * (1 - t) + noise[jb + b] * t))
        }
      }
    }
    for (let i = 0; i < N * N; i++)
      out[i * 4 + channel] = Math.min(255, Math.max(0, (temp[i] / sum - 0.15) * 370))
  }
  const tex = new DataTexture(out, N, N)
  tex.magFilter = tex.minFilter = LinearFilter
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.needsUpdate = true
  return tex
}

const clouds = /* glsl */ `
  varying vec2 corner;
  varying vec4 info;
  uniform sampler2D noise;
  void main(){
    float phase=info.x;
    float seed=info.y;
    float burn=info.z;
    vec2 p=corner;
    vec2 shift=vec2(seed*.711,seed*.213);
    vec4 a=texture2D(noise,p*.51+shift+phase*.27);
    vec4 b=texture2D(noise,p*.88+shift+a.xy*.15-vec2(.2,.12)*phase);
    float n=dot(vec4(a.x,a.b,b.g,b.a),vec4(.42,.24,.21,.13));
    float d=dot(p,p)-.92*(n-.47);
    float mask=1.-smoothstep(.24,.87,d);
    float density=clamp((1.-d)*.56+(n-.47),0.,1.);
    float k=clamp((1.-phase)*1.82,0.,1.);
    float glow=clamp((density+.31)*burn*k,0.,1.);
    vec3 smoke=mix(vec3(.047,.042,.065),vec3(.37,.37,.43),n*.99+p.y*.13);
    vec3 coals=mix(smoke,vec3(.97,.14,.018),smoothstep(.13,.67,glow));
    coals=mix(coals,vec3(1.,.78,.23),smoothstep(.52,.82,glow));
    coals=mix(coals,vec3(1.,.993,.88),smoothstep(.78,.99,glow));
    gl_FragColor=vec4(coals,mask*info.w*min(1.,2.2*(1.-phase))*(.77+.23*glow));
  }`

let common: DataTexture
export class Clouds {
  private geometry = new InstancedBufferGeometry()
  private material: ShaderMaterial
  private first: InstancedBufferAttribute
  private second: InstancedBufferAttribute
  private count = 0
  readonly mesh: Mesh
  constructor(readonly capacity = 256) {
    this.first = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
    this.second = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
    this.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    )
    this.geometry.setIndex([0, 1, 2, 2, 3, 0])
    this.geometry.setAttribute('origin', this.first)
    this.geometry.setAttribute('state', this.second)
    this.material = new ShaderMaterial({
      name: 'Expanding gas',
      depthWrite: false,
      transparent: true,
      uniforms: { noise: { value: (common ??= turbulence()) } },
      vertexShader: /* glsl */ `
        attribute vec4 origin;
        attribute vec4 state;
        varying vec2 corner;
        varying vec4 info;
        void main(){
          vec4 p=viewMatrix*vec4(origin.xyz,1.);
          corner=position.xy;
          info=state;
          info.w*=smoothstep(.5,1.7,-p.z/origin.w);
          float a=state.y+state.x*.9;
          float c=cos(a),s=sin(a);
          p.xy+=mat2(c,s,-s,c)*corner*origin.w;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: clouds,
    })
    this.geometry.instanceCount = 0
    this.mesh = new Mesh(this.geometry, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
  }
  prime(renderer: WebGLRenderer) {
    renderer.initTexture(common)
  }
  begin() {
    this.count = 0
  }
  draw(p: Vector3, r: number, phase: number, seed: number, flame: number, strength: number) {
    if (this.count >= this.capacity) return
    const i = this.count++
    this.first.setXYZW(i, p.x, p.y, p.z, r)
    this.second.setXYZW(i, phase, seed, flame, strength)
  }
  end() {
    this.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (!this.count) return
    this.first.needsUpdate = this.second.needsUpdate = true
  }
  dispose() {
    this.material.dispose()
    this.geometry.dispose()
    this.mesh.removeFromParent()
  }
}
