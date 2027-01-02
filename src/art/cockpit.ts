import {
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Scene,
  type PerspectiveCamera,
} from 'three'
import type { Battle } from '../game/battle'
import type { ShipClass } from '../game/data'
import { Foundry, metal, lit, type Point } from './foundry'
import { buildEmplacement } from './emplacement'
import type { PaintShop } from './materials'

const black = metal(0x0a0f17),
  iron = metal(0x293846),
  nickel = metal(0x677b91),
  slate = metal(0x172531)
const tape = 0xc57336,
  ice = lit(0x6acbff),
  warning = lit(0xf7823a)
const glass = metal(0x0c1e32)
const apertures: Record<ShipClass, Point[]> = {
  // Width, height, optical depth for the inside edge of each canopy bow.
  interceptor: [
    [0.72, 1.16, 0.95],
    [1.03, 0.55, 0.88],
    [0.96, -0.24, 0.96],
    [0.81, -0.5, 1.25],
    [0.61, -0.66, 1.5],
    [0.42, -0.83, 1.77],
    [0.23, -0.93, 2.06],
  ],
  strike: [
    [0.64, 1.11, 1.2],
    [0.94, 0.58, 1],
    [0.91, -0.16, 1.1],
    [0.79, -0.4, 1.27],
    [0.56, -0.61, 1.53],
    [0.41, -0.79, 1.78],
    [0.22, -0.89, 1.95],
  ],
  bomber: [
    [0.67, 1.09, 1.37],
    [0.89, 0.48, 1.07],
    [0.89, -0.21, 1.07],
    [0.84, -0.38, 1.28],
    [0.56, -0.53, 1.57],
    [0.42, -0.78, 1.79],
    [0.19, -0.9, 1.83],
  ],
  gunship: [
    [0.54, 1.15, 1.49],
    [0.91, 0.53, 1.02],
    [0.86, -0.19, 1.08],
    [0.75, -0.41, 1.34],
    [0.53, -0.49, 1.6],
    [0.36, -0.74, 1.89],
    [0.21, -0.84, 1.96],
  ],
}

/** Camera-space, opaque metal. Each strut has real depth, bevelled shoulders,
 * a pressure gasket and a second row of service panels behind its lip. */
export function buildCanopy(kind: ShipClass) {
  const f = new Foundry(0.35)
  const rail = apertures[kind]
  const wide = kind === 'gunship' || kind === 'bomber'
  f.mirror(() => {
    for (let i = 1; i < rail.length; i++) {
      const [ax, ay, az] = rail[i - 1],
        [bx, by, bz] = rail[i]
      const dx = bx - ax,
        dy = by - ay
      const len = Math.hypot(dx * 1.77, dy)
      const width = (wide ? 0.089 : kind === 'interceptor' ? 0.05 : 0.068) * (i > 3 ? 1.52 : 1)
      const nx = (-width * dy) / len / 1.77,
        ny = (width * dx * 1.77) / len
      const at = (t: number, s: number, lip = 0): Point => {
        const z = az + (bz - az) * t + lip
        return [(ax + dx * t + nx * s) * z, (ay + dy * t + ny * s) * z, -z]
      }
      const patch = (a: number, b: number, j: number, k: number, l: number, h: number, color: number) => {
        f.face([at(a, j, l), at(a, k, h), at(b, k, h), at(b, j, l)], color, [0, 0, 1])
      }
      // Cap the near edge and carry the cutout around the corner.
      patch(-0.018, 1.018, -0.14, 0, 0.09, 0.067, black)
      patch(-0.018, 1.018, 0, 0.23, 0.067, -0.004, iron)
      patch(-0.02, 1.021, 0.23, 0.3, -0.004, -0.021, nickel)
      patch(-0.02, 1.021, 0.3, 0.89, -0.021, -0.021, slate)
      patch(-0.02, 1.021, 0.89, 1.03, -0.021, -0.002, iron)
      patch(-0.03, 1.03, 1.03, 1.37, -0.002, 0.079, black)
      if (i >= 3) patch(-0.06, 1.06, 1, 7, 0.1, 0.31, black)
      const bar = (a: number, b: number, l: number, h: number, color: number) => {
        patch(a, b, l, h, -0.027, -0.027, color)
      }
      bar(0.016, 0.082, 0.304, 0.89, i === 2 || i === 6 ? tape : nickel)
      bar(0.934, 0.987, 0.304, 0.89, iron)
      bar(0.102, 0.894, 0.45, 0.739, black)
      if (i === 2 || i === 4 || i === 6) {
        bar(0.113, 0.813, 0.499, 0.548, i === 6 ? warning : ice)
        bar(0.845, 0.88, 0.496, 0.71, ice)
      } else {
        for (let v = 0; v < 7; v++) {
          const t = 0.137 + v * 0.103
          bar(t, t + 0.081, 0.525, 0.717, i === 3 && v < 2 ? tape : iron)
        }
      }
      if (i === 2 || i === 5) {
        // Outer coolant conduit and retaining clips.
        f.pipe(at(0.07, 1.42, 0.052), at(0.926, 1.42, 0.052), 0.017, iron)
        for (let j = 0; j < 4; j++) {
          const t = 0.135 + j * 0.235
          f.pipe(at(t, 1.42, 0.052), at(t + 0.018, 1.42, 0.052), 0.022, nickel)
        }
      }
      // Hex socket fastener heads, with their recessed center.
      for (const loc of [0.04, 0.908]) {
        const [x, y, z] = at(loc, 0.61, -0.026)
        const r = Math.min(0.013, 0.099 * width * -z)
        f.lathe(
          x,
          y,
          [
            [z - 0.006, r],
            [z + 0.004, r],
            [z + 0.008, 0.8 * r],
            [z + 0.009, 0.45 * r],
            [z + 0.01, 0.26 * r],
          ],
          [black, iron, nickel, black],
          6,
        )
      }
    }
    for (let i = 1; i < rail.length - 1; i++) {
      const [x, y, z] = rail[i]
      const d = z - 0.024
      f.lathe(
        x * d * 1.025,
        y * d * 1.045,
        [
          [-d - 0.074, 0.057],
          [-d - 0.002, 0.054],
          [-d + 0.004, 0.042],
          [-d + 0.006, 0.031],
          [-d + 0.009, 0.016],
        ],
        [black, iron, slate, black],
        8,
      )
    }

    // Lower padded coaming, recessed display glass and knurled selectors.
    f.place([0.846, -1.184, -1.79], [0.14, -0.23, 0.41], () => {
      f.deck(0, -0.088, 0, 1.08, 0.453, 0.262, slate, black)
      f.deck(0, 0.132, -0.035, 1.12, 0.078, 0.235, iron, black)
      f.pipe([-0.541, 0.159, 0.073], [0.541, 0.159, 0.073], 0.024, black, 8)
      f.deck(0.074, 0.037, 0.147, 0.605, 0.138, 0.055, iron, glass)
      f.deck(0.074, 0.037, 0.18, 0.559, 0.092, 0.012, black)
      for (let j = 0; j < 12; j++) {
        f.deck(
          -0.166 + j * 0.043,
          0.035,
          0.192,
          0.028,
          j % 3 ? 0.034 : 0.062,
          0.016,
          j % 3 ? slate : j % 2 ? warning : ice,
          undefined,
          0,
        )
      }
      f.lathe(
        -0.344,
        0.031,
        [
          [0.135, 0.055],
          [0.214, 0.055],
          [0.223, 0.048],
          [0.226, 0.032],
          [0.23, 0.01],
        ],
        [iron, nickel, slate, black],
        12,
      )
      f.deck(-0.347, 0.032, 0.234, 0.008, 0.051, 0.007, ice)
    })
    if (wide) {
      // Emergency release handle on armored canopies.
      f.place([0.932, 0.04, -1.02], [0, -0.28, 0], () => {
        f.deck(0.039, 0, 0, 0.104, 0.462, 0.137, iron, slate)
        for (const sign of [-1, 1]) {
          f.pipe([-0.01, sign * 0.195, 0.024], [-0.012, sign * 0.117, 0.126], 0.018, black)
        }
        f.pipe([-0.012, -0.12, 0.126], [-0.012, 0.12, 0.126], 0.018, tape)
        for (let i = -3; i <= 3; i++)
          f.pipe([-0.012, i * 0.033, 0.126], [-0.012, i * 0.033 + 0.013, 0.126], 0.019, black)
      })
    }
  })
  const sill = kind === 'gunship' ? -0.882 : -0.936
  f.deck(0, sill * 1.64 - 0.13, -1.66, 1.55, 0.37, 0.17, slate, black)
  f.deck(0, sill * 1.64 + 0.037, -1.595, 1.43, 0.046, 0.107, iron, black)
  f.deck(0, sill * 1.64 + 0.049, -1.529, 0.793, 0.008, 0.004, ice)
  for (let i = -6; i <= 6; i++)
    f.deck(
      i * 0.087,
      sill * 1.64 - 0.038,
      -1.569,
      0.044,
      0.036,
      0.025,
      i === 0 ? warning : iron,
      undefined,
      0,
    )
  return f.compile()
}

// Project the near field in eye space. Adding centimetres to a 10 km world
// position in the vertex shader would make the cockpit shimmer under load.
export class Cockpit {
  private mesh: Mesh<BufferGeometry, ShaderMaterial>
  private kind?: ShipClass
  private canopy?: BufferGeometry
  private bow?: BufferGeometry
  private aft?: BufferGeometry
  private recoil = new Vector2()
  private offset = new Vector3()
  constructor(scene: Scene, paint: PaintShop) {
    const env = paint.hull.uniforms
    const mat = new ShaderMaterial({
      name: 'Canopy frame',
      uniforms: {
        sun: env.sun,
        key: env.key,
        plating: env.plating,
        time: env.time,
        motion: { value: this.offset },
        pressure: { value: 0 },
        recoil: { value: this.recoil },
        movement: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 paint;
        uniform vec3 motion;
        uniform vec3 sun;
        uniform vec3 key;
        uniform float pressure;
        uniform vec2 recoil;
        uniform float movement;
        varying vec3 vMetal;
        varying vec2 coord;
        varying float solid;
        void main(){
          vec3 p=position+motion;
          float tag=floor(paint.a*255.+.5);
          float kick=step(8.,tag)*(p.x>0.?recoil.x:recoil.y);
          p.z+=kick*.135*movement;
          vec3 N=normalize(normal);
          vec3 V=normalize(-position);
          vec3 light=(viewMatrix*vec4(sun,0.)).xyz;
          float daylight=max(0.,dot(light,N));
          float fres=pow(clamp(1.-abs(dot(V,N)),0.,1.),3.);
          float shine=pow(max(dot(reflect(-light,N),V),0.),33.);
          vec3 env=vec3(.39,.51,.67)+vec3(.16,.2,.27)*N.y;
          vec3 layer=paint.rgb*(env+key*daylight*.65)+key*min(.31,shine)+vec3(.07,.13,.18)*fres;
          float lamp=step(2.5,mod(tag,8.));
          vec3 lit=mix(paint.rgb,vec3(1.,.27,.04),pressure*.85);
          vMetal=mix(layer+vec3(.23,.025,.007)*pressure,lit,lamp)+kick*(lamp>.5?vec3(.7):vec3(.08,.24,.32));
          coord=uv;
          solid=1.-lamp;
          // Dynamic field of view changes the world behind the pressure glass.
          // Compensate magnification without flattening depth or head motion.
          p.xy/=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
          gl_Position=projectionMatrix*vec4(p,1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D plating;
        uniform float time;
        varying vec3 vMetal;
        varying vec2 coord;
        varying float solid;
        void main(){
          float grain=texture2D(plating,coord*.31).r;
          gl_FragColor=vec4(vMetal*mix(.94+.06*sin(time*7.),.7+.48*grain,solid),1.);
        }
      `,
    })
    this.mesh = new Mesh(undefined, mat)
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -3
    scene.add(this.mesh)
  }
  prepare(kind: ShipClass) {
    if (kind === this.kind) return
    if (!this.canopy) this.mesh.geometry.dispose()
    else this.canopy.dispose()
    this.canopy = this.mesh.geometry = buildCanopy(kind)
    if (kind === 'gunship') {
      this.bow ??= buildEmplacement(false)
      this.aft ??= buildEmplacement(true)
    }
    this.kind = kind
  }
  frame(b: Battle, c: PerspectiveCamera, visible: boolean) {
    const p = b.player
    this.mesh.visible = visible && b.controlsEnabled
    if (!this.mesh.visible) return
    this.mesh.material.uniforms.pressure.value = Math.max(
      p.flash * 0.79,
      b.flight.incoming ? 0.51 : 0,
      p.ratio < 0.27 ? 0.36 : 0,
    )
    const force = b.settings.reducedMotion ? 0 : b.settings.shake
    this.mesh.material.uniforms.movement.value = force
    const g = b.gunner
    this.mesh.position.copy(c.position)
    if (g.active) {
      this.mesh.geometry = (g.bow ? this.bow : this.aft)!
      this.offset.set(0, -0.009 * b.inputs.pitch * force, 0)
      const elapsed = b.time - g.shot
      const kick = g.shot >= 0 ? Math.exp(-elapsed * (g.bow ? 17 : 23)) : 0
      this.recoil.set(g.bow || p.shootIndex & 1 ? kick : 0, g.bow || !(p.shootIndex & 1) ? kick : 0)
      return
    }
    this.mesh.geometry = this.canopy!
    this.offset.set(
      p.bank * 0.066 * force,
      (-0.011 * b.inputs.pitch + p.flash * 0.013) * force,
      (p.boosting ? -0.014 : 0) * force,
    )
  }
  dispose() {
    if (this.canopy) this.canopy.dispose()
    else this.mesh.geometry.dispose()
    this.bow?.dispose()
    this.aft?.dispose()
    this.mesh.material.dispose()
  }
}
